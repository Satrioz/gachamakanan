package places

import (
	"math"
	"net"
	"net/http"
	"net/netip"
	"strings"
	"sync"
	"time"
)

// RateLimiter membatasi berapa kali satu pengguna (per IP) boleh membuat backend
// memanggil Overpass. Request yang dijawab dari cache tidak dihitung.
//
// Memakai token bucket: setiap IP punya jatah `burst` request yang terisi kembali
// sebanyak `perMinute` per menit. Pemakaian normal (beberapa kali Cari ulang atau
// ganti jarak) tidak akan pernah menyentuh batas ini.
type RateLimiter struct {
	mu        sync.Mutex
	perSecond float64
	burst     float64
	buckets   map[string]*bucket
	lastSweep time.Time
	now       func() time.Time
}

type bucket struct {
	tokens float64
	last   time.Time
}

// maxBuckets membatasi memori jika ada banjir IP berbeda; lewat dari ini,
// bucket yang sudah penuh kembali (tidak aktif) dibuang lebih dulu.
const maxBuckets = 10000

// NewRateLimiter mengembalikan nil jika perMinute <= 0, artinya tanpa batas.
func NewRateLimiter(perMinute int) *RateLimiter {
	if perMinute <= 0 {
		return nil
	}
	return &RateLimiter{
		perSecond: float64(perMinute) / 60,
		burst:     float64(perMinute),
		buckets:   make(map[string]*bucket),
		now:       time.Now,
	}
}

// Allow memakai satu jatah milik key. Jika jatah habis, mengembalikan false
// beserta lama menunggu sampai satu jatah tersedia lagi.
func (l *RateLimiter) Allow(key string) (bool, time.Duration) {
	if l == nil {
		return true, 0
	}
	l.mu.Lock()
	defer l.mu.Unlock()

	now := l.now()
	if now.Sub(l.lastSweep) > time.Minute || len(l.buckets) >= maxBuckets {
		l.sweepLocked(now)
	}

	b, ok := l.buckets[key]
	if !ok {
		b = &bucket{tokens: l.burst, last: now}
		l.buckets[key] = b
	}
	b.tokens = math.Min(l.burst, b.tokens+now.Sub(b.last).Seconds()*l.perSecond)
	b.last = now

	if b.tokens < 1 {
		wait := time.Duration((1 - b.tokens) / l.perSecond * float64(time.Second))
		return false, wait
	}
	b.tokens--
	return true, 0
}

// sweepLocked membuang bucket yang sudah terisi penuh lagi: pemiliknya sudah lama
// tidak aktif, dan bucket baru untuknya akan sama persis.
func (l *RateLimiter) sweepLocked(now time.Time) {
	l.lastSweep = now
	refill := time.Duration(l.burst / l.perSecond * float64(time.Second))
	for key, b := range l.buckets {
		if now.Sub(b.last) >= refill {
			delete(l.buckets, key)
		}
	}
	if len(l.buckets) >= maxBuckets {
		// Masih penuh: banjir dari banyak IP sekaligus. Mulai dari awal daripada memori terus tumbuh.
		l.buckets = make(map[string]*bucket)
	}
}

// ClientIP menentukan IP pengguna untuk pembatasan.
//
// header kosong: memakai alamat koneksi langsung. Jika koneksi itu dari mesin
// sendiri (loopback), berarti request datang lewat proxy lokal seperti cloudflared,
// jadi CF-Connecting-IP atau X-Forwarded-For dipercaya. Header dari koneksi lain
// diabaikan karena bisa dipalsukan pengirimnya.
//
// header diisi (CLIENT_IP_HEADER): selalu memakai header itu. Untuk hosting yang
// meletakkan proxy-nya sendiri di depan app, misalnya "Fly-Client-IP" atau "X-Forwarded-For".
func ClientIP(r *http.Request, header string) string {
	remote := remoteIP(r.RemoteAddr)
	if header != "" {
		if ip, ok := ipFromHeader(r.Header.Get(header)); ok {
			return ipKey(ip)
		}
		return ipKey(remote)
	}
	if remote.IsLoopback() {
		for _, h := range []string{"CF-Connecting-IP", "X-Forwarded-For"} {
			if ip, ok := ipFromHeader(r.Header.Get(h)); ok {
				return ipKey(ip)
			}
		}
	}
	return ipKey(remote)
}

func remoteIP(addr string) netip.Addr {
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		host = addr
	}
	ip, _ := netip.ParseAddr(host)
	return ip
}

// ipFromHeader membaca satu IP. Untuk X-Forwarded-For dipakai entri terakhir:
// itu yang ditambahkan proxy terdekat, entri di depannya bisa dipalsukan pengirim.
func ipFromHeader(value string) (netip.Addr, bool) {
	if value == "" {
		return netip.Addr{}, false
	}
	parts := strings.Split(value, ",")
	ip, err := netip.ParseAddr(strings.TrimSpace(parts[len(parts)-1]))
	return ip, err == nil
}

// ipKey menyatukan satu pelanggan IPv6 (/64) ke satu kunci, karena satu perangkat
// bisa berganti alamat dalam rentang itu dengan mudah.
func ipKey(ip netip.Addr) string {
	ip = ip.Unmap()
	if !ip.IsValid() {
		return "unknown"
	}
	if ip.Is6() && !ip.IsLoopback() {
		prefix, _ := ip.Prefix(64)
		return prefix.String()
	}
	return ip.String()
}
