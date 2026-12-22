package places

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync/atomic"
	"testing"
	"time"
)

// fakeNominatim membalas satu tempat di Bandung dan satu di Singapura (harus disaring).
func fakeNominatim(t *testing.T, calls *atomic.Int32, lastQuery *atomic.Value) *httptest.Server {
	t.Helper()
	return httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		calls.Add(1)
		lastQuery.Store(r.URL.Query())
		if r.Header.Get("User-Agent") == "" {
			t.Error("User-Agent wajib dikirim ke Nominatim")
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, `[
			{"lat":"-6.8846","lon":"107.6132","name":"Dago","display_name":"Dago, Coblong, Bandung, Jawa Barat, Indonesia","addresstype":"suburb","address":{"suburb":"Dago","city":"Bandung","state":"Jawa Barat","country_code":"id"}},
			{"lat":"1.3521","lon":"103.8198","name":"Singapura","display_name":"Singapura","addresstype":"country","address":{"country_code":"sg"}},
			{"lat":"bukan-angka","lon":"107","name":"Rusak","display_name":"Rusak"}
		]`)
	}))
}

func newTestGeocoder(endpoint string, limiter *RateLimiter) *GeocodeHandler {
	return NewGeocodeHandler(endpoint, UserAgent, &http.Client{Timeout: 5 * time.Second}, limiter, "", slog.New(slog.NewTextHandler(io.Discard, nil)))
}

func geocodeRequest(h http.Handler, query string) *httptest.ResponseRecorder {
	r := httptest.NewRequest("GET", "/api/geocode?"+url.Values{"q": {query}, "lang": {"id"}}.Encode(), nil)
	r.RemoteAddr = "203.0.113.5:1234"
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func TestGeocodeIndonesiaOnlyAndCache(t *testing.T) {
	var calls atomic.Int32
	var last atomic.Value
	srv := fakeNominatim(t, &calls, &last)
	defer srv.Close()
	h := newTestGeocoder(srv.URL, nil)

	w := geocodeRequest(h, "  Dago   Bandung ")
	if w.Code != 200 {
		t.Fatalf("status %d: %s", w.Code, w.Body.String())
	}
	var body struct {
		Results []GeocodeResult `json:"results"`
	}
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil {
		t.Fatal(err)
	}
	if len(body.Results) != 1 || body.Results[0].Name != "Dago" || body.Results[0].Lat != -6.8846 {
		t.Fatalf("hanya Dago yang boleh lolos, dapat %+v", body.Results)
	}

	q := last.Load().(url.Values)
	if q.Get("countrycodes") != "id" || q.Get("q") != "Dago Bandung" || q.Get("format") != "jsonv2" {
		t.Fatalf("parameter ke Nominatim salah: %v", q)
	}

	// Kueri yang sama (beda huruf besar dan spasi) harus dari cache.
	w = geocodeRequest(h, "dago bandung")
	if w.Header().Get("X-Cache") != "HIT" || calls.Load() != 1 {
		t.Fatalf("harus dari cache: X-Cache=%q, panggilan=%d", w.Header().Get("X-Cache"), calls.Load())
	}
}

func TestGeocodeQueryValidation(t *testing.T) {
	h := newTestGeocoder("http://127.0.0.1:1", nil)
	for _, q := range []string{"", "ab", string(make([]byte, 101))} {
		if w := geocodeRequest(h, q); w.Code != 400 {
			t.Fatalf("q=%q: status %d, mau 400", q, w.Code)
		}
	}
}

func TestGeocodeGlobalThrottle(t *testing.T) {
	h := newTestGeocoder("http://127.0.0.1:1", nil)
	now := time.Unix(0, 0)
	h.now = func() time.Time { return now }

	// Context yang sudah dibatalkan: giliran tetap dipesan, tapi test tidak perlu menunggu.
	cancelled, cancel := context.WithCancel(context.Background())
	cancel()

	if err := h.waitTurn(cancelled); err != nil {
		t.Fatalf("giliran pertama langsung jalan tanpa menunggu, dapat %v", err)
	}
	// Giliran ke-2 sampai ke-5 menunggu 1 sampai 4 detik: masih dalam batas.
	for i := 2; i <= 5; i++ {
		if err := h.waitTurn(cancelled); err == errGeocodeBusy {
			t.Fatalf("giliran %d tidak boleh ditolak", i)
		}
	}
	// Giliran ke-6 harus menunggu 5 detik: lewat batas, ditolak.
	if err := h.waitTurn(cancelled); err != errGeocodeBusy {
		t.Fatalf("antrean penuh harus ditolak, dapat %v", err)
	}
	// Setelah waktu berjalan, antrean kosong lagi.
	now = now.Add(10 * time.Second)
	if err := h.waitTurn(cancelled); err != nil {
		t.Fatalf("setelah antrean kosong harus langsung jalan, dapat %v", err)
	}
}

func TestGeocodeRateLimited(t *testing.T) {
	var calls atomic.Int32
	var last atomic.Value
	srv := fakeNominatim(t, &calls, &last)
	defer srv.Close()
	h := newTestGeocoder(srv.URL, NewRateLimiter(1))

	if w := geocodeRequest(h, "Malioboro"); w.Code != 200 {
		t.Fatalf("pencarian pertama harus berhasil, status %d", w.Code)
	}
	if w := geocodeRequest(h, "Kuta Bali"); w.Code != 429 || w.Header().Get("Retry-After") == "" {
		t.Fatalf("pencarian kedua harus dibatasi, status %d", w.Code)
	}
	if w := geocodeRequest(h, "Malioboro"); w.Code != 200 {
		t.Fatalf("hasil dari cache tidak boleh dibatasi, status %d", w.Code)
	}
}

// Log tidak boleh memuat kata yang dicari pengguna maupun IP-nya, juga saat Nominatim tidak terjangkau
// (error dari http.Client biasanya memuat URL lengkap).
func TestGeocodeLogsWithoutQueryOrIP(t *testing.T) {
	srv := httptest.NewServer(http.NotFoundHandler())
	endpoint := srv.URL
	srv.Close() // koneksi ke endpoint ini pasti gagal

	var logs bytes.Buffer
	h := NewGeocodeHandler(endpoint, UserAgent, &http.Client{Timeout: 2 * time.Second}, NewRateLimiter(1), "",
		slog.New(slog.NewTextHandler(&logs, nil)))

	if w := geocodeRequest(h, "Jalan Rahasia Sekali"); w.Code != http.StatusBadGateway {
		t.Fatalf("status %d, harus 502", w.Code)
	}
	h.next = time.Time{} // lewati antrean 1 detik
	if w := geocodeRequest(h, "Jalan Rahasia Lain"); w.Code != http.StatusTooManyRequests {
		t.Fatalf("status %d, harus 429", w.Code)
	}
	out := logs.String()
	if out == "" {
		t.Fatal("tidak ada log sama sekali")
	}
	for _, secret := range []string{"Rahasia", "203.0.113.5"} {
		if strings.Contains(out, secret) {
			t.Fatalf("log memuat %q:\n%s", secret, out)
		}
	}
}
