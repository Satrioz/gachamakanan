// Command gachamakan menyajikan frontend Gacha Makanan dan API perantara data tempat
// (OpenStreetMap lewat Overpass).
//
// Konfigurasi lewat environment variable (semuanya opsional):
//
//	PORT                port HTTP (default 8080)
//	OVERPASS_URLS       daftar endpoint dipisah koma
//	CACHE_TTL           lama cache per area, format Go duration (default 6h)
//	WEB_DIR             sajikan frontend dari folder ini, bukan dari hasil embed (untuk development)
//	RATE_LIMIT_PER_MIN  pencarian baru (yang memanggil Overpass) per IP per menit (default 20, 0 = tanpa batas)
//	CLIENT_IP_HEADER    header berisi IP asli pengguna jika app di belakang proxy hosting (default kosong)
//	PUBLIC_URL          alamat publik app untuk preview link, misalnya https://gacha.example.com (default: ditebak)
//	NOMINATIM_URL       endpoint pencarian lokasi (default nominatim.openstreetmap.org)
package main

import (
	"context"
	"embed"
	"errors"
	"io/fs"
	"log/slog"
	"net/http"
	"net/url"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"gachamakan/internal/places"
	"gachamakan/internal/server"
)

//go:embed all:web
var embeddedWeb embed.FS

// staleCacheFor: setelah CACHE_TTL habis, data suatu area masih disimpan selama ini
// sebagai cadangan saat semua server Overpass gagal.
const staleCacheFor = 7 * 24 * time.Hour

var defaultOverpassURLs = []string{
	"https://overpass.openstreetmap.fr/api/interpreter",
	"https://overpass-api.de/api/interpreter",
	"https://maps.mail.ru/osm/tools/overpass/api/interpreter",
	"https://overpass.private.coffee/api/interpreter",
}

func main() {
	logger := slog.New(slog.NewTextHandler(os.Stdout, nil))
	slog.SetDefault(logger)

	if err := run(logger); err != nil {
		logger.Error("server berhenti dengan error", "err", err)
		os.Exit(1)
	}
}

func run(logger *slog.Logger) error {
	cfg, err := loadConfig()
	if err != nil {
		return err
	}

	webFS, err := frontendFS(cfg.webDir)
	if err != nil {
		return err
	}

	// 8 detik per server: server yang sehat menjawab dalam 1–2 detik, jadi server yang macet
	// tidak lama menahan pengguna sebelum server berikutnya dicoba. Tiga server tetap muat
	// dalam batas total 30 detik di handler.
	fetcher := places.NewOverpassClient(cfg.overpassURLs, &http.Client{Timeout: 8 * time.Second})
	cache := places.NewCache(cfg.cacheTTL, staleCacheFor, 1000)
	limiter := places.NewRateLimiter(cfg.rateLimitPerMin)
	placesHandler := places.NewHandler(fetcher, cache, limiter, cfg.clientIPHeader, logger)
	// Jatah per IP untuk pencarian lokasi terpisah dari jatah pencarian tempat makan.
	geocodeHandler := places.NewGeocodeHandler(cfg.nominatimURL, places.UserAgent,
		&http.Client{Timeout: 8 * time.Second}, places.NewRateLimiter(cfg.rateLimitPerMin), cfg.clientIPHeader, logger)

	srv := &http.Server{
		Addr:              ":" + cfg.port,
		Handler:           server.New(webFS, placesHandler, geocodeHandler, cfg.publicURL, logger),
		ReadHeaderTimeout: 5 * time.Second,
		WriteTimeout:      40 * time.Second, // lebih lama dari batas total fetch di handler (30 detik)
		IdleTimeout:       60 * time.Second,
	}

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	errCh := make(chan error, 1)
	go func() {
		logger.Info("server berjalan", "addr", "http://localhost:"+cfg.port, "cache_ttl", cfg.cacheTTL.String(),
			"rate_limit_per_min", cfg.rateLimitPerMin)
		errCh <- srv.ListenAndServe()
	}()

	select {
	case err := <-errCh:
		if !errors.Is(err, http.ErrServerClosed) {
			return err
		}
	case <-ctx.Done():
		logger.Info("mematikan server...")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(shutdownCtx)
	}
	return nil
}

type config struct {
	port         string
	overpassURLs []string
	cacheTTL     time.Duration
	webDir       string

	rateLimitPerMin int
	clientIPHeader  string
	publicURL       string
	nominatimURL    string
}

func loadConfig() (config, error) {
	cfg := config{
		port:         envOr("PORT", "8080"),
		overpassURLs: defaultOverpassURLs,
		cacheTTL:     6 * time.Hour,
		webDir:       os.Getenv("WEB_DIR"),

		rateLimitPerMin: 20,
		clientIPHeader:  strings.TrimSpace(os.Getenv("CLIENT_IP_HEADER")),
		publicURL:       strings.TrimSpace(os.Getenv("PUBLIC_URL")),
		nominatimURL:    envOr("NOMINATIM_URL", places.DefaultNominatimURL),
	}
	if cfg.publicURL != "" {
		u, err := url.Parse(cfg.publicURL)
		if err != nil || (u.Scheme != "https" && u.Scheme != "http") || u.Host == "" {
			return cfg, errors.New("PUBLIC_URL harus URL lengkap, contoh: https://gacha.example.com")
		}
	}
	if raw := os.Getenv("RATE_LIMIT_PER_MIN"); raw != "" {
		n, err := strconv.Atoi(raw)
		if err != nil || n < 0 {
			return cfg, errors.New("RATE_LIMIT_PER_MIN harus bilangan bulat 0 atau lebih")
		}
		cfg.rateLimitPerMin = n
	}
	if raw := os.Getenv("OVERPASS_URLS"); raw != "" {
		cfg.overpassURLs = splitAndTrim(raw)
	}
	if raw := os.Getenv("CACHE_TTL"); raw != "" {
		ttl, err := time.ParseDuration(raw)
		if err != nil {
			return cfg, errors.New("CACHE_TTL tidak valid, contoh: 6h atau 30m")
		}
		cfg.cacheTTL = ttl
	}
	return cfg, nil
}

// frontendFS memakai folder di disk saat WEB_DIR diisi (edit langsung terlihat),
// selain itu memakai salinan yang ikut ter-embed di binary.
func frontendFS(dir string) (fs.FS, error) {
	if dir != "" {
		return os.DirFS(dir), nil
	}
	return fs.Sub(embeddedWeb, "web")
}

func envOr(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func splitAndTrim(raw string) []string {
	var out []string
	for _, part := range strings.Split(raw, ",") {
		if p := strings.TrimSpace(part); p != "" {
			out = append(out, p)
		}
	}
	return out
}
