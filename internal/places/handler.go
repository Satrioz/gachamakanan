package places

import (
	"context"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"strconv"
	"sync"
	"time"
)

// Koordinat dibulatkan ke 3 desimal (sekitar 110 m) supaya pengguna yang
// berdekatan memakai cache yang sama dan Overpass tidak dipanggil berulang.
const gridPrecision = 1000.0

// Batas radius yang diterima. Pilihan di frontend ada di RADIUS_OPTIONS_M (web/js/config.js).
const (
	MinRadiusM     = 300
	MaxRadiusM     = 5000
	DefaultRadiusM = 1500
	radiusStepM    = 100 // radius dibulatkan ke kelipatan ini supaya variasi kunci cache sedikit

	// failureCooldown: setelah Overpass gagal untuk satu area, request berikutnya ke area itu
	// langsung dijawab gagal (atau data lama) selama jangka ini, supaya server yang sedang penuh
	// tidak dibebani lagi. Dibuat pendek supaya "Cari ulang" dari pengguna cepat berguna lagi.
	failureCooldown = 15 * time.Second
)

// Handler melayani GET /api/places?lat=..&lon=..&radius=..
// Responsnya JSON berbentuk Overpass ({"elements": [...]}); frontend yang mengolahnya.
// Jika Overpass gagal tapi area itu pernah dimuat, yang dikirim data lama dengan header
// X-Cache: STALE dan X-Data-Saved-At (Unix milidetik).
type Handler struct {
	fetcher  Fetcher
	cache    *Cache
	failures *Cache // area yang baru saja gagal; isinya diabaikan, hanya keberadaannya
	logger   *slog.Logger

	// limiter membatasi request per IP yang sampai ke Overpass; nil berarti tanpa batas.
	limiter        *RateLimiter
	clientIPHeader string

	// inflight mencegah beberapa request untuk area yang sama memanggil Overpass bersamaan.
	mu       sync.Mutex
	inflight map[string]*call
}

type call struct {
	done chan struct{}
	body []byte
	err  error
}

// NewHandler membuat handler. limiter boleh nil (tanpa batas); clientIPHeader dijelaskan di ClientIP.
func NewHandler(fetcher Fetcher, cache *Cache, limiter *RateLimiter, clientIPHeader string, logger *slog.Logger) *Handler {
	return &Handler{
		fetcher:        fetcher,
		cache:          cache,
		failures:       NewCache(failureCooldown, 0, 500),
		logger:         logger,
		limiter:        limiter,
		clientIPHeader: clientIPHeader,
		inflight:       make(map[string]*call),
	}
}

func (h *Handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	lat, lon, err := parseCoordinates(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	radius, err := parseRadius(r)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	lat, lon = snapToGrid(lat), snapToGrid(lon)
	key := fmt.Sprintf("%.3f,%.3f,%d", lat, lon, radius)

	if body, ok := h.cache.Get(key); ok {
		writeJSON(w, body, "HIT")
		return
	}

	if _, recentlyFailed := h.failures.Get(key); recentlyFailed {
		if h.writeStale(w, key) {
			return
		}
		writeError(w, http.StatusBadGateway, "server data sedang sibuk, coba lagi sebentar lagi")
		return
	}

	// Dihitung hanya di sini: request yang dijawab dari cache di atas tidak membebani Overpass.
	ip := ClientIP(r, h.clientIPHeader)
	if ok, wait := h.limiter.Allow(ip); !ok {
		// Privasi: log tidak memuat IP, koordinat, atau kunci area (koordinat yang dibulatkan).
		h.logger.Warn("request dibatasi", "retry_after", wait.Round(time.Second).String())
		if h.writeStale(w, key) {
			return
		}
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "terlalu banyak pencarian, coba lagi sebentar lagi")
		return
	}

	body, err := h.fetchOnce(r.Context(), key, lat, lon, radius)
	if err != nil {
		h.logger.Warn("data tempat gagal dimuat", "radius", radius, "err", err)
		if h.writeStale(w, key) {
			return
		}
		writeError(w, http.StatusBadGateway, "data tempat makan gagal dimuat")
		return
	}
	writeJSON(w, body, "MISS")
}

// writeStale mengirim data lama untuk area ini jika ada. Browser tidak boleh menyimpannya
// (no-store), supaya begitu Overpass pulih, request berikutnya langsung mendapat data baru.
func (h *Handler) writeStale(w http.ResponseWriter, key string) bool {
	body, savedAt, ok := h.cache.GetStale(key)
	if !ok {
		return false
	}
	h.logger.Info("memakai data lama", "saved_at", savedAt.Format(time.RFC3339))
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Cache", "STALE")
	w.Header().Set("X-Data-Saved-At", strconv.FormatInt(savedAt.UnixMilli(), 10))
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(body)
	return true
}

func (h *Handler) fetchOnce(ctx context.Context, key string, lat, lon float64, radius int) ([]byte, error) {
	h.mu.Lock()
	if c, ok := h.inflight[key]; ok {
		h.mu.Unlock()
		select {
		case <-c.done:
			return c.body, c.err
		case <-ctx.Done():
			return nil, ctx.Err()
		}
	}
	c := &call{done: make(chan struct{})}
	h.inflight[key] = c
	h.mu.Unlock()

	// Tidak memakai ctx request: jika pengguna pertama menutup halaman,
	// request lain yang menunggu tetap mendapat hasil.
	fetchCtx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	c.body, c.err = h.fetcher.Fetch(fetchCtx, lat, lon, radius)
	if c.err == nil {
		h.cache.Set(key, c.body)
	} else {
		h.failures.Set(key, nil)
	}

	h.mu.Lock()
	delete(h.inflight, key)
	h.mu.Unlock()
	close(c.done)

	return c.body, c.err
}

func parseCoordinates(r *http.Request) (lat, lon float64, err error) {
	q := r.URL.Query()
	lat, errLat := strconv.ParseFloat(q.Get("lat"), 64)
	lon, errLon := strconv.ParseFloat(q.Get("lon"), 64)
	if errLat != nil || errLon != nil {
		return 0, 0, fmt.Errorf("parameter lat dan lon wajib berupa angka")
	}
	if lat < -90 || lat > 90 || lon < -180 || lon > 180 {
		return 0, 0, fmt.Errorf("koordinat di luar jangkauan")
	}
	return lat, lon, nil
}

// parseRadius membaca parameter radius (meter). Kosong berarti DefaultRadiusM.
func parseRadius(r *http.Request) (int, error) {
	raw := r.URL.Query().Get("radius")
	if raw == "" {
		return DefaultRadiusM, nil
	}
	radius, err := strconv.Atoi(raw)
	if err != nil {
		return 0, fmt.Errorf("parameter radius wajib berupa bilangan bulat (meter)")
	}
	if radius < MinRadiusM || radius > MaxRadiusM {
		return 0, fmt.Errorf("radius harus antara %d dan %d meter", MinRadiusM, MaxRadiusM)
	}
	return (radius + radiusStepM/2) / radiusStepM * radiusStepM, nil
}

func snapToGrid(v float64) float64 {
	return math.Round(v*gridPrecision) / gridPrecision
}

func writeJSON(w http.ResponseWriter, body []byte, cacheStatus string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Cache", cacheStatus)
	w.Header().Set("Cache-Control", "public, max-age=600")
	_, _ = w.Write(body)
}

func writeError(w http.ResponseWriter, status int, message string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_, _ = fmt.Fprintf(w, `{"error":%q}`, message)
}
