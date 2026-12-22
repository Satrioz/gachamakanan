// Package server merangkai rute HTTP dan middleware.
package server

import (
	"io/fs"
	"log/slog"
	"net/http"
	"time"
)

// New mengembalikan handler utama aplikasi.
//
//	GET /api/places   perantara + cache Overpass
//	GET /api/geocode  cari lokasi di Indonesia (Nominatim), untuk perangkat tanpa GPS
//	GET /healthz      pengecekan untuk platform hosting
//	GET /             file frontend (lihat staticHandler)
//
// publicURL (PUBLIC_URL) adalah alamat publik app, misalnya https://gacha.example.com,
// untuk URL lengkap di preview link. Kosong: ditebak dari request.
func New(web fs.FS, places, geocode http.Handler, publicURL string, logger *slog.Logger) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("GET /api/places", places)
	mux.Handle("GET /api/geocode", geocode)
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		_, _ = w.Write([]byte("ok"))
	})
	mux.Handle("GET /", newStaticHandler(web, publicURL))

	return recoverPanic(logger, logRequests(logger, securityHeaders(mux)))
}

func securityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "strict-origin-when-cross-origin")
		h.Set("Permissions-Policy", "geolocation=(self)")
		h.Set("Content-Security-Policy",
			"default-src 'self'; "+
				"style-src 'self' https://fonts.googleapis.com; "+
				"font-src https://fonts.gstatic.com; "+
				"connect-src 'self' https://overpass.openstreetmap.fr https://overpass-api.de https://maps.mail.ru https://overpass.private.coffee; "+
				"img-src 'self' data:; "+
				"frame-ancestors 'self'")
		next.ServeHTTP(w, r)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (s *statusRecorder) WriteHeader(code int) {
	s.status = code
	s.ResponseWriter.WriteHeader(code)
}

func logRequests(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		rec := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(rec, r)
		logger.Info("request", "method", r.Method, "path", r.URL.Path, "status", rec.status,
			"cache", rec.Header().Get("X-Cache"), "dur", time.Since(start).Round(time.Millisecond))
	})
}

func recoverPanic(logger *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		defer func() {
			if err := recover(); err != nil {
				logger.Error("panic", "err", err, "path", r.URL.Path)
				http.Error(w, "internal server error", http.StatusInternalServerError)
			}
		}()
		next.ServeHTTP(w, r)
	})
}
