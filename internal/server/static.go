package server

import (
	"bytes"
	"html"
	"io/fs"
	"net/http"
	"net/url"
	"path"
	"strings"
)

// staticHandler menyajikan file frontend dengan empat tambahan dari http.FileServerFS:
//
//   - "/" disajikan lewat serveIndex, yang melengkapi URL preview link (og:url, og:image).
//   - Folder tanpa index.html dijawab 404, bukan daftar isinya.
//   - /favicon.ico memakai favicon.svg, untuk aplikasi yang tidak membaca <link rel="icon">.
//   - Semua file memakai Cache-Control: no-cache. Nama file CSS dan JS tidak berubah antar versi,
//     jadi browser harus selalu mengecek ulang; tanpa ini, browser bisa mencampur CSS lama dengan
//     HTML baru setelah ada perubahan.
type staticHandler struct {
	web       fs.FS
	files     http.Handler
	publicURL string // kosong: ditebak dari request
}

func newStaticHandler(web fs.FS, publicURL string) *staticHandler {
	return &staticHandler{web: web, files: http.FileServerFS(web), publicURL: strings.TrimRight(publicURL, "/")}
}

func (h *staticHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	p := r.URL.Path
	w.Header().Set("Cache-Control", "no-cache")
	switch {
	case p == "/":
		h.serveIndex(w, r)
	case p == "/favicon.ico":
		h.serveFile(w, r, "favicon.svg", "image/svg+xml")
	case strings.HasSuffix(p, "/") && !h.exists(path.Join(strings.TrimPrefix(p, "/"), "index.html")):
		http.NotFound(w, r)
	default:
		h.files.ServeHTTP(w, r)
	}
}

// ogRelative adalah URL relatif di index.html yang harus dijadikan URL lengkap.
var ogRelative = []string{
	`property="og:url" content="/`,
	`property="og:image" content="/`,
}

func (h *staticHandler) serveIndex(w http.ResponseWriter, r *http.Request) {
	page, err := fs.ReadFile(h.web, "index.html")
	if err != nil {
		http.NotFound(w, r)
		return
	}
	if origin := h.origin(r); origin != "" {
		escaped := html.EscapeString(origin)
		for _, rel := range ogRelative {
			page = bytes.ReplaceAll(page, []byte(rel), []byte(strings.TrimSuffix(rel, "/")+escaped+"/"))
		}
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, _ = w.Write(page)
}

// origin memakai PUBLIC_URL jika diisi. Selain itu ditebak dari request: Host dari
// header Host, skema dari TLS atau X-Forwarded-Proto (dikirim proxy hosting dan cloudflared).
func (h *staticHandler) origin(r *http.Request) string {
	if h.publicURL != "" {
		return h.publicURL
	}
	scheme := "http"
	if r.TLS != nil {
		scheme = "https"
	}
	if proto := strings.TrimSpace(strings.Split(r.Header.Get("X-Forwarded-Proto"), ",")[0]); proto == "https" || proto == "http" {
		scheme = proto
	}
	// Host yang aneh (berisi path, tanda kutip, spasi, dan sebagainya) tidak dipakai; URL tetap relatif.
	if !validHost(r.Host) {
		return ""
	}
	return (&url.URL{Scheme: scheme, Host: r.Host}).String()
}

// validHost hanya menerima nama domain, IPv4, atau [IPv6], dengan port opsional.
func validHost(host string) bool {
	if host == "" || len(host) > 255 {
		return false
	}
	for _, c := range host {
		switch {
		case c >= 'a' && c <= 'z', c >= 'A' && c <= 'Z', c >= '0' && c <= '9':
		case c == '.', c == '-', c == ':', c == '[', c == ']':
		default:
			return false
		}
	}
	return true
}

func (h *staticHandler) serveFile(w http.ResponseWriter, r *http.Request, name, contentType string) {
	data, err := fs.ReadFile(h.web, name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	w.Header().Set("Content-Type", contentType)
	_, _ = w.Write(data)
}

func (h *staticHandler) exists(name string) bool {
	_, err := fs.Stat(h.web, name)
	return err == nil
}
