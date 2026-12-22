package places

import (
	"net/http/httptest"
	"testing"
	"time"
)

func TestRateLimiterBurstAndRefill(t *testing.T) {
	now := time.Unix(0, 0)
	l := NewRateLimiter(3)
	l.now = func() time.Time { return now }

	for i := 0; i < 3; i++ {
		if ok, _ := l.Allow("a"); !ok {
			t.Fatalf("request %d harus diizinkan", i+1)
		}
	}
	ok, wait := l.Allow("a")
	if ok {
		t.Fatal("request ke-4 harus dibatasi")
	}
	if wait <= 0 || wait > 20*time.Second {
		t.Fatalf("lama tunggu tidak masuk akal: %v", wait)
	}
	if ok, _ := l.Allow("b"); !ok {
		t.Fatal("IP lain punya jatah sendiri")
	}

	now = now.Add(20 * time.Second) // 3 per menit = 1 jatah per 20 detik
	if ok, _ := l.Allow("a"); !ok {
		t.Fatal("setelah 20 detik satu jatah harus kembali")
	}
	if ok, _ := l.Allow("a"); ok {
		t.Fatal("hanya satu jatah yang kembali")
	}
}

func TestRateLimiterDisabled(t *testing.T) {
	var l *RateLimiter = NewRateLimiter(0)
	for i := 0; i < 1000; i++ {
		if ok, _ := l.Allow("a"); !ok {
			t.Fatal("tanpa batas harus selalu diizinkan")
		}
	}
}

func TestRateLimiterSweep(t *testing.T) {
	now := time.Unix(0, 0)
	l := NewRateLimiter(60)
	l.now = func() time.Time { return now }
	l.Allow("lama")
	now = now.Add(2 * time.Minute)
	l.Allow("baru")
	if _, exists := l.buckets["lama"]; exists {
		t.Fatal("bucket yang sudah lama tidak aktif harus dibuang")
	}
}

func TestClientIP(t *testing.T) {
	tests := []struct {
		name    string
		remote  string
		headers map[string]string
		config  string
		want    string
	}{
		{"koneksi langsung", "203.0.113.5:1234", nil, "", "203.0.113.5"},
		{"header palsu dari luar diabaikan", "203.0.113.5:1234", map[string]string{"CF-Connecting-IP": "1.1.1.1", "X-Forwarded-For": "1.1.1.1"}, "", "203.0.113.5"},
		{"lewat cloudflared lokal", "127.0.0.1:5555", map[string]string{"CF-Connecting-IP": "198.51.100.7"}, "", "198.51.100.7"},
		{"lewat proxy lokal, XFF entri terakhir", "[::1]:5555", map[string]string{"X-Forwarded-For": "6.6.6.6, 198.51.100.8"}, "", "198.51.100.8"},
		{"loopback tanpa header", "127.0.0.1:5555", nil, "", "127.0.0.1"},
		{"loopback IPv6 tanpa header", "[::1]:5555", nil, "", "::1"},
		{"header dari konfigurasi", "10.0.0.2:80", map[string]string{"Fly-Client-IP": "198.51.100.9"}, "Fly-Client-IP", "198.51.100.9"},
		{"header konfigurasi kosong", "10.0.0.2:80", nil, "Fly-Client-IP", "10.0.0.2"},
		{"IPv6 disatukan per /64", "[2001:db8:1:2:aaaa::1]:443", nil, "", "2001:db8:1:2::/64"},
		{"IPv4 dalam IPv6", "[::ffff:203.0.113.5]:443", nil, "", "203.0.113.5"},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			r := httptest.NewRequest("GET", "/api/places", nil)
			r.RemoteAddr = tc.remote
			for k, v := range tc.headers {
				r.Header.Set(k, v)
			}
			if got := ClientIP(r, tc.config); got != tc.want {
				t.Fatalf("ClientIP = %q, mau %q", got, tc.want)
			}
		})
	}
}
