package server

import (
	"crypto/tls"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"
)

const testIndex = `<meta property="og:url" content="/"><meta property="og:image" content="/og-image.png">`

func testFS() fstest.MapFS {
	return fstest.MapFS{
		"index.html":  {Data: []byte(testIndex)},
		"favicon.svg": {Data: []byte("<svg/>")},
		"js/main.js":  {Data: []byte("// js")},
	}
}

func TestIndexOpenGraphURLs(t *testing.T) {
	tests := []struct {
		name      string
		publicURL string
		host      string
		proto     string
		tls       bool
		want      string
	}{
		{"PUBLIC_URL diutamakan", "https://gacha.example.com/", "lain.example", "", false, `content="https://gacha.example.com/og-image.png"`},
		{"ditebak dari Host", "", "localhost:8080", "", false, `content="http://localhost:8080/og-image.png"`},
		{"lewat proxy HTTPS", "", "abc.trycloudflare.com", "https", false, `content="https://abc.trycloudflare.com/og-image.png"`},
		{"TLS langsung", "", "gacha.example.com", "", true, `content="https://gacha.example.com/og-image.png"`},
		{"proto aneh diabaikan", "", "gacha.example.com", "javascript", false, `content="http://gacha.example.com/og-image.png"`},
		{"Host berisi tanda kutip tetap relatif", "", `evil.com"><script>`, "", false, `content="/og-image.png"`},
		{"Host berisi path tetap relatif", "", "evil.com/x", "", false, `content="/og-image.png"`},
	}
	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			h := newStaticHandler(testFS(), tc.publicURL)
			r := httptest.NewRequest("GET", "/", nil)
			r.Host = tc.host
			if tc.proto != "" {
				r.Header.Set("X-Forwarded-Proto", tc.proto)
			}
			if tc.tls {
				r.TLS = &tls.ConnectionState{}
			}
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			body := w.Body.String()
			if !strings.Contains(body, tc.want) {
				t.Fatalf("isi halaman tidak memuat %s:\n%s", tc.want, body)
			}
			if strings.Contains(body, "<script>") {
				t.Fatal("Host dari request tidak boleh masuk ke HTML tanpa disaring")
			}
			if got := w.Header().Get("Cache-Control"); got != "no-cache" {
				t.Fatalf("Cache-Control = %q", got)
			}
		})
	}
}

func TestNoDirectoryListing(t *testing.T) {
	h := newStaticHandler(testFS(), "")
	for _, target := range []string{"/js/", "/tidak-ada/"} {
		r := httptest.NewRequest("GET", target, nil)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 404 {
			t.Fatalf("%s: status %d, mau 404", target, w.Code)
		}
	}
	r := httptest.NewRequest("GET", "/js/main.js", nil)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 200 {
		t.Fatalf("file biasa harus tetap tersaji, status %d", w.Code)
	}
}

func TestFaviconICO(t *testing.T) {
	h := newStaticHandler(testFS(), "")
	r := httptest.NewRequest("GET", "/favicon.ico", nil)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	if w.Code != 200 || w.Header().Get("Content-Type") != "image/svg+xml" || w.Body.String() != "<svg/>" {
		t.Fatalf("favicon.ico: status %d, type %q", w.Code, w.Header().Get("Content-Type"))
	}
}

func TestStaticFilesAreRevalidated(t *testing.T) {
	h := newStaticHandler(testFS(), "")
	for _, target := range []string{"/js/main.js", "/favicon.ico"} {
		r := httptest.NewRequest("GET", target, nil)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 200 {
			t.Fatalf("%s: status %d", target, w.Code)
		}
		if got := w.Header().Get("Cache-Control"); got != "no-cache" {
			t.Fatalf("%s: Cache-Control = %q", target, got)
		}
	}
}
