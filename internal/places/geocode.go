package places

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"math"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

// DefaultNominatimURL adalah endpoint pencarian Nominatim (geocoding OpenStreetMap).
const DefaultNominatimURL = "https://nominatim.openstreetmap.org/search"

// Aturan pemakaian Nominatim publik: maksimal 1 request per detik untuk seluruh app,
// hasil di-cache, dan tidak dipakai untuk autocomplete (frontend hanya mencari saat
// tombol Cari ditekan). https://operations.osmfoundation.org/policies/nominatim/
const (
	geocodeMinInterval = time.Second
	geocodeMaxWait     = 4 * time.Second // antrean lebih panjang dari ini dijawab "sibuk"
	geocodeCacheTTL    = 24 * time.Hour
	geocodeMinQuery    = 3
	geocodeMaxQuery    = 100
	geocodeResultLimit = 6
	geocodeMaxBytes    = 1 << 20 // 1 MiB
)

// Batas kasar wilayah Indonesia, pengaman terakhir untuk koordinat yang aneh.
// Kotak ini juga mencakup Singapura, Malaysia, dan Timor Leste, jadi penyaring utamanya
// adalah countrycodes=id di request dan country_code di setiap hasil.
const (
	indonesiaMinLat, indonesiaMaxLat = -11.5, 6.5
	indonesiaMinLon, indonesiaMaxLon = 94.5, 141.5
)

var errGeocodeBusy = errors.New("antrean pencarian lokasi penuh")

// GeocodeResult adalah satu hasil pencarian. Frontend yang menyusun label dari name dan address.
type GeocodeResult struct {
	Lat         float64           `json:"lat"`
	Lon         float64           `json:"lon"`
	Name        string            `json:"name"`
	DisplayName string            `json:"display_name"`
	Type        string            `json:"addresstype,omitempty"`
	Address     map[string]string `json:"address,omitempty"`
}

// GeocodeHandler melayani GET /api/geocode?q=..&lang=..: mencari daerah, jalan, atau
// tempat di Indonesia lewat Nominatim, untuk pengguna yang tidak bisa memakai lokasi perangkat.
type GeocodeHandler struct {
	endpoint       string
	http           *http.Client
	userAgent      string
	cache          *Cache
	limiter        *RateLimiter
	clientIPHeader string
	logger         *slog.Logger

	mu   sync.Mutex
	next time.Time // waktu paling cepat request berikutnya boleh dikirim ke Nominatim
	now  func() time.Time
}

// NewGeocodeHandler membuat handler. limiter boleh nil (tanpa batas per IP);
// batas global 1 request per detik ke Nominatim selalu berlaku.
func NewGeocodeHandler(endpoint, userAgent string, httpClient *http.Client, limiter *RateLimiter, clientIPHeader string, logger *slog.Logger) *GeocodeHandler {
	return &GeocodeHandler{
		endpoint:       endpoint,
		http:           httpClient,
		userAgent:      userAgent,
		cache:          NewCache(geocodeCacheTTL, 0, 2000),
		limiter:        limiter,
		clientIPHeader: clientIPHeader,
		logger:         logger,
		now:            time.Now,
	}
}

func (h *GeocodeHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	query := strings.Join(strings.Fields(r.URL.Query().Get("q")), " ")
	if n := utf8.RuneCountInString(query); n < geocodeMinQuery || n > geocodeMaxQuery {
		writeError(w, http.StatusBadRequest, fmt.Sprintf("parameter q harus %d sampai %d huruf", geocodeMinQuery, geocodeMaxQuery))
		return
	}
	lang := "id"
	if r.URL.Query().Get("lang") == "en" {
		lang = "en"
	}
	key := lang + "|" + strings.ToLower(query)

	if body, ok := h.cache.Get(key); ok {
		writeGeocodeJSON(w, body, "HIT")
		return
	}

	ip := ClientIP(r, h.clientIPHeader)
	if ok, wait := h.limiter.Allow(ip); !ok {
		// Privasi: log tidak memuat IP maupun kata yang dicari.
		h.logger.Warn("pencarian lokasi dibatasi", "retry_after", wait.Round(time.Second).String())
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
		writeError(w, http.StatusTooManyRequests, "terlalu banyak pencarian, coba lagi sebentar lagi")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()
	results, err := h.search(ctx, query, lang)
	if err != nil {
		if errors.Is(err, errGeocodeBusy) {
			w.Header().Set("Retry-After", "2")
			writeError(w, http.StatusServiceUnavailable, "pencarian lokasi sedang ramai, coba lagi sebentar lagi")
			return
		}
		h.logger.Warn("pencarian lokasi gagal", "err", err)
		writeError(w, http.StatusBadGateway, "pencarian lokasi gagal")
		return
	}

	body, err := json.Marshal(struct {
		Results []GeocodeResult `json:"results"`
	}{results})
	if err != nil {
		writeError(w, http.StatusInternalServerError, "pencarian lokasi gagal")
		return
	}
	h.cache.Set(key, body)
	writeGeocodeJSON(w, body, "MISS")
}

// search menunggu giliran (1 request per detik untuk seluruh app) lalu memanggil Nominatim.
func (h *GeocodeHandler) search(ctx context.Context, query, lang string) ([]GeocodeResult, error) {
	if err := h.waitTurn(ctx); err != nil {
		return nil, err
	}

	params := url.Values{
		"q":               {query},
		"format":          {"jsonv2"},
		"countrycodes":    {"id"},
		"addressdetails":  {"1"},
		"limit":           {strconv.Itoa(geocodeResultLimit)},
		"accept-language": {lang},
		"dedupe":          {"1"},
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, h.endpoint+"?"+params.Encode(), nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", h.userAgent)
	req.Header.Set("Accept", "application/json")

	resp, err := h.http.Do(req)
	if err != nil {
		// Error dari http.Client memuat URL lengkap, termasuk kata yang dicari: buang URL-nya.
		var urlErr *url.Error
		if errors.As(err, &urlErr) {
			err = urlErr.Err
		}
		return nil, fmt.Errorf("nominatim: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("nominatim: HTTP %d", resp.StatusCode)
	}

	var raw []struct {
		Lat         string            `json:"lat"`
		Lon         string            `json:"lon"`
		Name        string            `json:"name"`
		DisplayName string            `json:"display_name"`
		AddressType string            `json:"addresstype"`
		Address     map[string]string `json:"address"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, geocodeMaxBytes)).Decode(&raw); err != nil {
		return nil, fmt.Errorf("respons Nominatim tidak terbaca: %w", err)
	}

	results := make([]GeocodeResult, 0, len(raw))
	for _, item := range raw {
		lat, errLat := strconv.ParseFloat(item.Lat, 64)
		lon, errLon := strconv.ParseFloat(item.Lon, 64)
		if errLat != nil || errLon != nil || !insideIndonesia(lat, lon) || item.Address["country_code"] != "id" {
			continue
		}
		results = append(results, GeocodeResult{
			Lat: lat, Lon: lon,
			Name: item.Name, DisplayName: item.DisplayName,
			Type: item.AddressType, Address: item.Address,
		})
	}
	return results, nil
}

// waitTurn memesan giliran berikutnya. Jika antrean sudah lebih dari geocodeMaxWait,
// langsung menyerah supaya pengguna tidak menunggu lama.
func (h *GeocodeHandler) waitTurn(ctx context.Context) error {
	h.mu.Lock()
	now := h.now()
	start := h.next
	if start.Before(now) {
		start = now
	}
	wait := start.Sub(now)
	if wait > geocodeMaxWait {
		h.mu.Unlock()
		return errGeocodeBusy
	}
	h.next = start.Add(geocodeMinInterval)
	h.mu.Unlock()

	if wait <= 0 {
		return nil
	}
	timer := time.NewTimer(wait)
	defer timer.Stop()
	select {
	case <-timer.C:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func insideIndonesia(lat, lon float64) bool {
	return lat >= indonesiaMinLat && lat <= indonesiaMaxLat && lon >= indonesiaMinLon && lon <= indonesiaMaxLon
}

func writeGeocodeJSON(w http.ResponseWriter, body []byte, cacheStatus string) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.Header().Set("X-Cache", cacheStatus)
	w.Header().Set("Cache-Control", "public, max-age=86400")
	_, _ = w.Write(body)
}
