# Panduan developer

Dokumen ini untuk yang ingin menjalankan, mengubah, atau men-deploy Gacha Makanan. Penjelasan app untuk pemakai ada di [README](../README.md).

- **Frontend:** HTML, CSS, dan JavaScript (ES modules) tanpa build step, di folder `web/`. Tema visual: warung (spanduk, tudung saji, nota tulisan tangan, cap stempel).
- **Backend (opsional):** Go, hanya standard library. Menyajikan frontend dan menjadi perantara data tempat dari Overpass API (OpenStreetMap), dengan cache, data lama sebagai cadangan, dan pembatas request.

## Daftar isi

- [Menjalankan](#menjalankan)
- [Konfigurasi backend](#konfigurasi-backend)
- [Struktur](#struktur)
- [Alur memuat data tempat](#alur-memuat-data-tempat)
- [Pembatas request](#pembatas-request)
- [Preview link](#preview-link)
- [Panduan perubahan umum](#panduan-perubahan-umum)
- [Konvensi kode](#konvensi-kode)
- [Test dan pengecekan](#test-dan-pengecekan)
- [Batasan yang diketahui](#batasan-yang-diketahui)

## Menjalankan

### Dengan backend Go (disarankan)

Butuh Go 1.22 atau lebih baru.

```bash
go run .
# buka http://localhost:8080
```

Saat development, pakai `WEB_DIR` supaya perubahan di `web/` langsung terlihat tanpa build ulang:

```bash
WEB_DIR=web go run .              # bash
$env:WEB_DIR="web"; go run .      # PowerShell
```

Build satu binary (frontend ikut ter-embed):

```bash
go build -o gachamakan .
```

### Tanpa backend (hosting statis)

Folder `web/` bisa langsung diunggah ke Cloudflare Pages, Netlify, Vercel, atau GitHub Pages. Request ke `/api/places` akan gagal, dan app otomatis memanggil Overpass publik secara langsung. Yang hilang tanpa backend: cache server, data lama dari server, pembatas request, header keamanan (CSP dan sebagainya), dan URL lengkap untuk preview link.

Untuk mencoba di laptop tanpa Go: `npx serve web`.

> **Jangan buka `index.html` dengan klik dua kali.** ES modules dan izin lokasi butuh `http://localhost` atau HTTPS. Di HP, app harus dibuka lewat HTTPS.

### Mencoba dari HP atau perangkat lain

Izin lokasi hanya diberikan browser lewat HTTPS (kecuali `localhost`), jadi membuka `http://<IP-laptop>:8080` dari HP akan selalu memakai lokasi contoh. Pakai tunnel HTTPS sementara:

```bash
go run .                                         # terminal 1
cloudflared tunnel --url http://localhost:8080   # terminal 2
```

Link `https://....trycloudflare.com` yang muncul bisa dibuka dari mana saja selama tunnel menyala. Siapa pun yang tahu link-nya bisa membuka app, jadi matikan tunnel jika sudah selesai.

## Konfigurasi backend

Semua lewat environment variable, semuanya opsional.

| Variabel | Default | Keterangan |
|---|---|---|
| `PORT` | `8080` | Port HTTP |
| `OVERPASS_URLS` | overpass.openstreetmap.fr, overpass-api.de, maps.mail.ru | Endpoint Overpass, dipisah koma, dicoba berurutan |
| `CACHE_TTL` | `6h` | Lama cache per area (format Go duration: `30m`, `12h`) |
| `WEB_DIR` | *(kosong = pakai hasil embed)* | Sajikan frontend dari folder di disk |
| `RATE_LIMIT_PER_MIN` | `20` | Pencarian baru per IP per menit, `0` = tanpa batas. Lihat [Pembatas request](#pembatas-request) |
| `CLIENT_IP_HEADER` | *(kosong)* | Header berisi IP asli pengguna, jika app di belakang proxy hosting (misalnya `Fly-Client-IP`, `X-Forwarded-For`) |
| `PUBLIC_URL` | *(kosong = ditebak dari request)* | Alamat publik app, misalnya `https://gacha.example.com`. Lihat [Preview link](#preview-link) |

Endpoint backend:

| Endpoint | Keterangan |
|---|---|
| `GET /api/places?lat=&lon=&radius=` | Tempat makan di sekitar titik, JSON berbentuk Overpass (`{"elements": [...]}`). Radius 300–5000 m |
| `GET /healthz` | Selalu `ok`, untuk pengecekan dari platform hosting |
| `GET /` | File frontend |

## Struktur

```
main.go                     konfigurasi, embed frontend, start/shutdown server
internal/
  places/
    overpass.go             client Overpass (mencoba beberapa endpoint), tipe Fetcher
    cache.go                cache di memori dengan masa berlaku, plus simpanan data lama sebagai cadangan
    ratelimit.go            pembatas request per IP dan penentuan IP pengguna (+ ratelimit_test.go)
    handler.go              GET /api/places?lat&lon&radius: validasi, cache, gabung request kembar,
                            jeda 15 detik untuk area yang baru gagal, data lama saat Overpass gagal
  server/
    server.go               rute + middleware (log, header keamanan, recover)
    static.go               file frontend: URL lengkap untuk preview link, tanpa daftar isi folder,
                            /favicon.ico (+ static_test.go)
web/
  index.html                markup keempat layar, plus meta tag preview link (Open Graph)
  favicon.svg               ikon tab (tudung saji)
  apple-touch-icon.png      ikon saat disimpan ke layar utama iPhone (180x180)
  og-image.png              gambar preview saat link dibagikan (1200x630), juga banner README
  css/
    tokens.css              warna, font (Shrikhand, Kalam, Libre Franklin), tekstur: ganti tema cukup di sini
    base.css                reset dan kerangka layar
    components.css          tombol, kartu gacha, chip, toast
    screens.css             tata letak per layar
  js/
    main.js                 titik masuk: state sesi + menghubungkan tombol ke aksi
    config.js               semua angka yang bisa diatur (radius, peluang, timeout)
    data/                   data statis: daftar contoh, aturan tebak menu,
                            kamus teks strings-id.js dan strings-en.js
    game/                   logika murni: undian kelangkaan, pilih tempat, tebak menu
    services/               akses luar: lokasi, data tempat (+ cache perangkat), riwayat,
                            preferensi (jarak, urutan album, bahasa, suara)
    lib/                    utilitas umum: jarak, teks, jam buka, i18n.js (t(), ganti bahasa)
    ui/                     DOM: table.js (tudung + nota), history-view.js (album: urutan,
                            kelompok raritas), confirm.js (dialog tengah), sound.js (efek suara Web Audio),
                            i18n-dom.js (terjemahan teks statis HTML), loading-quips.js, dom.js, maps.js
docs/
  DEVELOPMENT.md            dokumen ini
  screenshot-*.png          screenshot untuk README
```

### Aturan lapisan

Arah dependensi hanya satu: `main.js` → `ui` → `services` → `game` → `lib` / `data` / `config`. Modul tidak boleh mengimpor lapisan di atasnya.

- `game/` dan `lib/` **tidak boleh** menyentuh DOM, `fetch`, atau `localStorage`, supaya mudah diuji dan dipakai ulang (misalnya dipindah ke backend).
- Hanya `services/history.js` yang membaca/menulis riwayat di localStorage.
- Teks dari luar (nama tempat OSM, isi localStorage) **wajib** lewat `escapeHtml()` sebelum masuk `innerHTML`.

## Alur memuat data tempat

1. **Cache perangkat** (`services/places-cache.js`): hasil OSM 6 jam terakhir untuk area yang sama, dengan radius sama atau lebih besar, langsung dipakai. Tombol **Cari ulang** melewati cache ini.
2. **Backend Go** `/api/places`: OSM dengan cache backend dan beberapa server Overpass (masing-masing maksimal 8 detik). Respons berbentuk `{"elements": [...]}` ala Overpass.
3. **Overpass langsung dari browser**, hanya jika backend tidak ada (hosting statis). Jika backend ada tapi gagal, langkah ini dilewati karena backend sudah mencoba server yang sama.
4. **Data lama**, jika semua server gagal. Backend mengirim data area itu yang sudah lewat `CACHE_TTL` (sampai 7 hari, `staleCacheFor` di `main.go`) dengan header `X-Cache: STALE` dan `X-Data-Saved-At`. Tanpa backend, atau jika backend juga tidak punya, dipakai cache perangkat sampai 7 hari (`PLACES_STALE_MAX_AGE_MS`). App menampilkan pemberitahuan "memakai data tersimpan dari ...".
5. **Daftar contoh**, jika tidak ada data lama atau total waktu melewati `PLACES_LOAD_BUDGET_MS` (35 detik).

Setelah semua server gagal untuk satu area, backend menolak area itu selama 15 detik (`failureCooldown` di `handler.go`) supaya server Overpass yang sedang penuh tidak dibebani lagi. Selama jeda itu, data lama tetap dikirim jika ada.

Server Overpass publik dikelola sukarelawan dan kadang lambat atau mati. Jika app terus memakai daftar contoh, cek dulu servernya satu per satu, lalu atur ulang urutannya lewat `OVERPASS_URLS` (backend) dan `PLACES_SOURCES` (`config.js`).

## Pembatas request

Backend membatasi berapa kali satu IP boleh membuat backend memanggil Overpass: default 20 per menit, dengan jatah yang terisi kembali sedikit demi sedikit. Request yang dijawab dari cache **tidak dihitung**, dan menekan **Gacha!** tidak memanggil server sama sekali, jadi pengguna biasa tidak akan merasakannya. Yang terkena adalah spam koordinat acak, yang bisa membuat IP server diblokir Overpass.

Jika jatah habis, backend mengirim data lama area itu jika ada, selain itu HTTP 429 dengan header `Retry-After`.

IP pengguna ditentukan begini (`ClientIP` di `internal/places/ratelimit.go`):

- Koneksi langsung: alamat koneksinya. Header seperti `X-Forwarded-For` diabaikan karena bisa dipalsukan.
- Koneksi dari mesin sendiri (misalnya lewat `cloudflared`): `CF-Connecting-IP`, atau entri terakhir `X-Forwarded-For`.
- Di hosting yang punya proxy sendiri di depan app, isi `CLIENT_IP_HEADER` dengan header dari hosting itu. Tanpa itu, semua pengguna terlihat sebagai IP proxy dan berbagi satu jatah.
- Alamat IPv6 dihitung per `/64`, karena satu perangkat bisa berganti alamat dalam rentang itu.

## Preview link

Saat link dibagikan di WhatsApp, Telegram, dan sejenisnya, yang tampil adalah judul, deskripsi, dan `og-image.png` dari meta tag di `index.html`. Aplikasi chat mewajibkan URL gambar yang lengkap, jadi backend mengubah `og:url` dan `og:image` yang relatif menjadi URL lengkap. Isi `PUBLIC_URL` setelah punya domain tetap. Tanpa itu, alamat ditebak dari header `Host` dan `X-Forwarded-Proto`. Host yang berisi karakter selain nama domain, IP, dan port diabaikan, dan URL-nya dibiarkan relatif.

Di hosting statis tanpa backend, URL itu tetap relatif dan sebagian aplikasi chat tidak akan menampilkan gambarnya. Ganti manual dengan URL lengkap di `index.html` jika perlu.

## Panduan perubahan umum

| Ingin mengubah… | File |
|---|---|
| Peluang kelangkaan, pilihan jarak maksimal, timeout | `web/js/config.js` (`RADIUS_OPTIONS_M`, `DEFAULT_RADIUS_M`) |
| Lama menunggu data, umur cache perangkat | `PLACES_LOAD_BUDGET_MS`, `PLACES_CACHE_TTL_MS`, `PLACES_STALE_MAX_AGE_MS` di `web/js/config.js` |
| Batas radius yang diterima backend | `MinRadiusM` / `MaxRadiusM` di `internal/places/handler.go` |
| Cara memilih tempat per kelangkaan | `web/js/game/gacha.js` (objek `STRATEGIES`) |
| Seberapa sering tempat yang sama boleh keluar lagi | `RECENT_AVOID`, `REGULAR_CHANCE`, `COMMON_SHARE` di `web/js/game/gacha.js` |
| Daftar tebakan menu | `web/js/data/food-rules.js` |
| Daftar tempat contoh | `web/js/data/sample-places.js` |
| Warna dan font | `web/css/tokens.css` |
| Durasi animasi | `web/css/screens.css` **dan** `ANIMATION_MS` di `web/js/config.js` |
| Jatah ganti per ronde, kelangkaan yang memberi tanda | `CHANGE_QUOTA`, `TEASE_RARITIES` di `web/js/config.js` |
| Ilustrasi tudung saji dan piring | sprite SVG di awal `<body>` pada `web/index.html` |
| Ikon tab, ikon iPhone, gambar preview link | `web/favicon.svg`, `web/apple-touch-icon.png`, `web/og-image.png` |
| Judul dan deskripsi preview link | meta tag `og:*` di `<head>` pada `web/index.html` |
| Teks antarmuka (semua bahasa) | `web/js/data/strings-id.js` dan `strings-en.js`: kuncinya harus sama |
| Kalimat iseng layar memuat | kunci `loading.quips` di kedua kamus |
| Menambah bahasa | buat `data/strings-xx.js`, daftarkan di `DICTIONARIES` dan `LANGUAGES` (`web/js/lib/i18n.js`) |
| Efek suara | `web/js/ui/sound.js` (dibuat dengan Web Audio, tanpa file audio) |
| Endpoint Overpass | `config.js` (frontend), `main.go` atau `OVERPASS_URLS` (backend), dan `connect-src` di `internal/server/server.go` |
| Bentuk data riwayat | `web/js/services/history.js`, lalu naikkan versi `HISTORY_STORAGE_KEY` |

Nilai yang harus tetap sejalan antara frontend dan backend:

- Daftar amenity: `FOOD_AMENITIES` (`config.js`) dan `foodAmenities` (`overpass.go`).
- Radius: setiap nilai di `RADIUS_OPTIONS_M` harus berada di antara `MinRadiusM` dan `MaxRadiusM` (300–5000 m). Backend menambah 100 m ke query (`gridMarginM`) karena koordinat dibulatkan untuk cache.
- Batas hasil: `OVERPASS_RESULT_LIMIT` dan `resultLimit` (600).

## Konvensi kode

- **JavaScript:** ES modules, `const`/`let`, fungsi kecil dengan satu tugas, nama file `kebab-case.js`, konstanta `UPPER_SNAKE_CASE`, JSDoc pada fungsi publik. Format: 2 spasi, kutip ganda, titik koma.
- **Go:** `gofmt` dan `go vet` harus bersih. Hanya standard library. Error dibungkus dengan `fmt.Errorf("...: %w", err)`.
- **CSS:** pakai variabel dari `tokens.css`, jangan tulis warna langsung. Tombol hanya berubah warna saat disentuh, tidak bergerak (bayangan kerasnya diam). Jangan pakai atribut `style` atau `<script>` inline: CSP backend memblokirnya.
- **Konfirmasi:** pakai `confirmDialog()` dari `ui/confirm.js`, bukan `confirm()` bawaan browser.
- **Animasi:** tunggu dengan `waitForAnimation()`, bukan `requestAnimationFrame`, karena rAF berhenti di tab latar belakang dan membuat tombol macet.
- **Teks antarmuka:** jangan tulis teks langsung di JS. Tambahkan kunci ke **kedua** kamus (`strings-id.js` dan `strings-en.js`), lalu pakai `t("kunci", { param })`. Teks statis di HTML diberi `data-i18n="kunci"` (atau `data-i18n-aria` untuk aria-label). Teks yang digambar dari JS harus ikut digambar ulang di `rerenderForLanguage()` (`main.js`). Logika di `game/` mengembalikan kunci, bukan kalimat.
- **Suara:** panggil fungsi `play*()` dari `ui/sound.js`; fungsi itu diam sendiri jika suara dimatikan. AudioContext baru dibuat setelah ketukan pertama (aturan autoplay browser).
- **Line ending:** LF, sesuai `.editorconfig`.
- **Komentar kode:** Bahasa Indonesia, menjelaskan *kenapa*, bukan *apa*.

## Test dan pengecekan

Sebelum commit:

```bash
gofmt -l . && go vet ./... && go test ./... && go build ./...
for f in $(find web/js -name '*.js'); do node --check "$f"; done
```

Yang sudah punya unit test:

- `internal/places/ratelimit_test.go`: perhitungan jatah, pembersihan IP yang tidak aktif, dan penentuan IP (termasuk header palsu, IPv6, dan proxy lokal).
- `internal/server/static_test.go`: URL lengkap untuk preview link (termasuk Host yang aneh), tanpa daftar isi folder, dan `/favicon.ico`.

Frontend belum punya test otomatis. Logika murni di `game/` dan `lib/` paling mudah diuji lebih dulu karena tidak menyentuh DOM.

## Batasan yang diketahui

- **Nama menu** untuk tempat OSM ditebak dari nama tempat dan tag `cuisine`, karena OSM tidak menyimpan menu. Kartu memberi tahu hal ini.
- **Lokasi contoh** (Bundaran HI, Jakarta) dipakai jika izin lokasi ditolak.
- **12 tempat contoh** dipakai jika Overpass gagal dan tidak ada data lama. Namanya rekaan dan posisinya disebar di sekitar pengguna.
- **Jam buka** dari tag `opening_hours`. Format yang rumit ditampilkan apa adanya.
- **Waktu tempuh** adalah perkiraan kasar: jalan kaki 80 m/menit sampai 1,6 km, di atas itu naik motor sekitar 21 km/jam.
- **Radius 3 km di kota padat** bisa berisi lebih dari 600 tempat. Overpass hanya mengirim 600 yang pertama, jadi sebagian tempat tidak ikut diundi.
- **Riwayat** hanya ada di satu perangkat (localStorage), belum tersinkron antar pasangan.
- **Cache server ada di memori**, jadi kosong lagi setiap kali server restart atau deploy ulang. Cache di perangkat pengguna tetap ada.

## Lisensi

- **Kode:** [MIT](../LICENSE).
- **Data tempat:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), lisensi ODbL. Atribusinya tampil di layar gacha dan wajib dipertahankan, termasuk di versi app yang sudah diubah.
