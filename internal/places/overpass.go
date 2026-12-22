// Package places mengambil tempat makan dari OpenStreetMap (Overpass API)
// lalu menyimpannya di cache per area.
package places

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
)

// gridMarginM ditambahkan ke radius query karena titik pusat dibulatkan untuk cache
// (sampai sekitar 80 m dari posisi asli). Frontend tetap menyaring ulang
// berdasarkan posisi asli pengguna.
const gridMarginM = 100

// Batas jumlah tempat per request. Overpass tidak mengurutkan hasil dari yang terdekat,
// jadi radius besar di kota padat butuh batas lebih besar supaya tempat dekat tidak terbuang.
// Ketiganya harus sama dengan OVERPASS_RESULT_LIMIT, OVERPASS_RESULT_LIMIT_LARGE dan
// OVERPASS_LARGE_RADIUS_M di web/js/config.js.
const (
	resultLimit      = 600
	resultLimitLarge = 1500
	largeRadiusM     = 3000
)

// resultLimitFor memakai radius yang diminta pengguna, sebelum ditambah gridMarginM.
func resultLimitFor(radiusM int) int {
	if radiusM > largeRadiusM {
		return resultLimitLarge
	}
	return resultLimit
}

// foodAmenities harus sama dengan FOOD_AMENITIES di web/js/config.js.
var foodAmenities = []string{"restaurant", "fast_food", "cafe", "food_court"}

const maxResponseBytes = 8 << 20 // 8 MiB

// UserAgent dikirim ke Overpass dan Nominatim. Aturan pemakaian keduanya meminta app memperkenalkan diri.
const UserAgent = "gacha-makanan/1.0"

// Fetcher mengambil tempat makan di sekitar satu titik, sebagai JSON berbentuk Overpass ({"elements": [...]}).
type Fetcher interface {
	Fetch(ctx context.Context, lat, lon float64, radiusM int) ([]byte, error)
}

// OverpassClient mencoba setiap endpoint berurutan sampai ada yang berhasil.
type OverpassClient struct {
	endpoints []string
	http      *http.Client
}

func NewOverpassClient(endpoints []string, httpClient *http.Client) *OverpassClient {
	return &OverpassClient{endpoints: endpoints, http: httpClient}
}

func (c *OverpassClient) Fetch(ctx context.Context, lat, lon float64, radiusM int) ([]byte, error) {
	if len(c.endpoints) == 0 {
		return nil, errors.New("tidak ada endpoint Overpass")
	}
	form := url.Values{"data": {buildQuery(lat, lon, radiusM+gridMarginM, resultLimitFor(radiusM))}}.Encode()

	var errs []error
	for _, endpoint := range c.endpoints {
		body, err := c.post(ctx, endpoint, form)
		if err == nil {
			return body, nil
		}
		if ctx.Err() != nil {
			return nil, ctx.Err()
		}
		errs = append(errs, fmt.Errorf("%s: %w", endpoint, err))
	}
	return nil, errors.Join(errs...)
}

func (c *OverpassClient) post(ctx context.Context, endpoint, form string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, endpoint, strings.NewReader(form))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("User-Agent", UserAgent)

	resp, err := c.http.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("HTTP %d", resp.StatusCode)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxResponseBytes))
	if err != nil {
		return nil, err
	}
	if !strings.Contains(resp.Header.Get("Content-Type"), "json") {
		return nil, errors.New("respons bukan JSON")
	}
	return body, nil
}

func buildQuery(lat, lon float64, radiusM, limit int) string {
	return fmt.Sprintf(
		`[out:json][timeout:25];nwr["amenity"~"^(%s)$"](around:%d,%.5f,%.5f);out center tags %d;`,
		strings.Join(foodAmenities, "|"), radiusM, lat, lon, limit,
	)
}
