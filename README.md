<p align="center">
  <img src="web/og-image.png" alt="Gacha Makanan: tudung saji dan tulisan Gacha Makanan" width="720">
</p>

<p align="center">
  <strong>Bingung mau makan apa? Gacha dulu.</strong><br>
  Buka tudung sajinya, ikuti notanya. Satu tempat makan di sekitarmu, tanpa debat panjang.
</p>

---

**Gacha Makanan** adalah web app untuk kamu dan pasangan (atau teman) yang terlalu lama memutuskan mau makan di mana. Tekan **Gacha!**, tudung saji terangkat, lalu keluar nota berisi satu tempat makan sungguhan di dekatmu lengkap dengan saran menunya.

<p align="center">
  <img src="docs/screenshot-start.png" alt="Layar awal Gacha Makanan" width="240">
  &nbsp;
  <img src="docs/screenshot-nota.png" alt="Nota hasil gacha: Soto Ayam Kampung, 320 m" width="240">
  &nbsp;
  <img src="docs/screenshot-album.png" alt="Album riwayat berisi kartu tempat yang pernah keluar" width="240">
</p>

## Cara main

Saat pertama kali membuka app, tutorial singkat 4 langkah langsung muncul. Tutorial itu bisa dibuka lagi kapan saja dari **Pengaturan → Cara main**.

1. **Pilih jarak maksimal**: 500 m, 1 km, 1,5 km, 3 km, atau 5 km. Pakai 5 km kalau tempat makan di daerahmu jarang.
2. Tekan **Mulai Gacha** dan izinkan akses lokasi. App mencari tempat makan di sekitarmu.

   Pakai PC atau laptop tanpa GPS, atau tidak mau memberi izin lokasi? Tekan **Ubah** di baris **Lokasi**, ketik nama daerahmu (misalnya "Dago, Bandung" atau "Tebet"), lalu pilih hasilnya. Lokasi itu diingat untuk kunjungan berikutnya.
3. Tekan **Gacha!**. Tudung saji terangkat dan nota keluar: menu, nama tempat, jarak, perkiraan waktu tempuh, dan jam buka.
4. Cocok? Tekan **Gas!** untuk membuka rutenya di Google Maps.
5. Kurang sreg? Kamu punya **3 jatah ganti** per ronde:
   - **Reroll**: langsung gacha ulang.
   - **Skip**: coret tempat itu dari ronde ini, lalu gacha lagi.

   Jatahnya habis? Ya sudah, ikuti notanya.

## Tingkat kelangkaan

Setiap gacha mengundi kelangkaan dulu, baru memilih tempat yang sesuai.

| Kelangkaan | Peluang | Tempat yang keluar |
|---|---|---|
| **Common** | 60% | Salah satu yang paling dekat, atau warung langgananmu |
| **Rare** | 25% | Tempat yang belum pernah keluar, atau sudah keluar tapi belum kalian datangi |
| **Epic** | 12% | Favorit lama yang sudah lama tidak muncul |
| **Legendary** | 3% | Tempat yang jauh, tapi menu spesialnya layak diperjuangkan |

Saat yang keluar Epic atau Legendary, tudung saji memberi tanda lebih dulu: terangkat sedikit dan ada cahaya yang bocor.

## Album riwayat

Setiap tempat yang keluar ditempel sebagai kartu di **Album Riwayat**:

- Tekan **Mampir** setelah kalian makan di sana untuk memberi cap "sudah mampir".
- Urutkan berdasarkan yang terbaru, kelangkaan, atau yang paling sering keluar.
- Lihat berapa banyak tempat di sekitarmu yang sudah kalian temukan.

Riwayat dipakai untuk memilih tempat: tempat yang baru saja keluar dihindari, dan tempat yang belum pernah kalian coba lebih sering muncul sebagai Rare.

## Fitur lain

- **Pilih lokasi sendiri** untuk perangkat tanpa GPS: cari nama daerah, jalan, atau tempat di seluruh Indonesia. Bisa kembali ke lokasi perangkat kapan saja.
- **Dua bahasa**: Bahasa Indonesia dan English, bisa diganti di **Pengaturan**.
- **Efek suara** saat gacha dan memberi cap, bisa dimatikan.
- **Tetap jalan saat server data bermasalah**: app memakai data tersimpan dari pencarian sebelumnya, dan memberi tahu kalau datanya sudah lama.
- **Ringan**: tidak perlu install, tidak perlu daftar akun. Cukup buka di browser HP.

## Privasi

- **Lokasimu hanya dipakai untuk mencari tempat makan.** Untuk pencarian, koordinatmu dikirim ke server data OpenStreetMap (Overpass). Server app ini tidak mencatat lokasimu, kata pencarianmu, atau alamat IP-mu di log.
- **Hasil pencarian disimpan sementara per area**, dengan titik yang dibulatkan sekitar 100 m, tanpa identitas siapa pun. Gunanya supaya app tetap bisa menampilkan tempat makan saat server peta sedang mati. Hasil ini terhapus paling lama setelah 7 hari, atau saat server dijalankan ulang.
- **Lokasi yang kamu pilih sendiri** disimpan di perangkatmu supaya tidak perlu diketik ulang. Kata yang kamu ketik untuk mencarinya dikirim ke layanan pencarian OpenStreetMap (Nominatim).
- **Riwayat dan pengaturan disimpan di perangkatmu sendiri** (penyimpanan browser), tidak dikirim ke mana pun. Menghapus data browser juga akan menghapus riwayatmu.
- Tidak ada akun, iklan, atau analytics. Font dimuat dari Google Fonts.

## Yang perlu diketahui

- **Menu di nota adalah tebakan.** Data peta tidak mencatat menu, jadi menu ditebak dari nama dan jenis tempatnya. Nota selalu memberi tahu hal ini.
- **Data tempat berasal dari [OpenStreetMap](https://www.openstreetmap.org)**, peta yang diisi sukarelawan. Di beberapa daerah datanya belum lengkap, dan jam buka sering tidak tercatat. Kamu bisa ikut menambahkan tempat makan favoritmu di OpenStreetMap supaya ikut muncul.
- **Kalau lokasi perangkat tidak tersedia**, app menawarkan pilih lokasi sendiri. Jika dibatalkan, app memakai lokasi contoh di Jakarta. **Kalau data tidak tersedia sama sekali**, app memakai daftar tempat contoh yang diberi label "contoh".
- **Jarak di nota adalah jarak garis lurus**, bukan panjang rute jalan. Rute di Google Maps biasanya 1,3–1,5 kali lebih jauh, dan bisa sampai 2 kali lipat kalau harus memutar, misalnya menyeberang sungai lewat jembatan. Perkiraan waktu tempuh di nota sudah memperhitungkan jalan memutar ini. **Jarak maksimal** juga diukur garis lurus.
- **Riwayat belum tersinkron antar perangkat.** Album di HP-mu dan di HP pasanganmu terpisah.

## Menjalankan sendiri

Butuh [Go](https://go.dev/dl/) 1.22 atau lebih baru:

```bash
go run .
```

Lalu buka http://localhost:8080. Untuk konfigurasi, cara deploy, dan struktur kode, lihat **[panduan developer](docs/DEVELOPMENT.md)**.

## Pembuat

Dibuat oleh **Satrioz**. Lihat karya lainnya di [portfolio](https://satrioz.github.io/Portfolio2.github.io/) atau [GitHub](https://github.com/Satrioz).

## Lisensi

Kode app ini dirilis dengan [lisensi MIT](LICENSE): boleh dipakai, diubah, dan dibagikan, asal teks lisensinya tetap disertakan.

Data tempat © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), tersedia dengan lisensi [ODbL](https://opendatacommons.org/licenses/odbl/). Lisensi MIT hanya berlaku untuk kode, bukan untuk data OpenStreetMap.
