// Semua angka dan teks yang mungkin diubah dikumpulkan di sini,
// supaya penyesuaian tidak perlu menyentuh logika.

/**
 * Pilihan jarak maksimal yang bisa dipilih pengguna, dalam meter.
 * Batas backend ada di internal/places/handler.go (MinRadiusM dan MaxRadiusM).
 */
export const RADIUS_OPTIONS_M = Object.freeze([500, 1000, 1500, 3000, 5000]);
export const DEFAULT_RADIUS_M = 1500;

/**
 * Batas jumlah tempat per request Overpass. Overpass tidak mengurutkan hasil dari yang
 * terdekat, jadi di kota padat batas yang terlalu kecil bisa membuang tempat yang dekat.
 * Radius di atas OVERPASS_LARGE_RADIUS_M memakai batas yang lebih besar.
 * Ketiganya harus sama dengan nilai di internal/places/overpass.go.
 */
export const OVERPASS_RESULT_LIMIT = 600;
export const OVERPASS_RESULT_LIMIT_LARGE = 1500;
export const OVERPASS_LARGE_RADIUS_M = 3000;

/** Lokasi cadangan saat izin lokasi ditolak. */
export const FALLBACK_LOCATION = Object.freeze({
  lat: -6.1944,
  lon: 106.8229,
  label: "Bundaran HI, Jakarta",
});

/** Kunci localStorage. Naikkan versinya jika bentuk data berubah. */
export const HISTORY_STORAGE_KEY = "gachaMakanan.history.v1";
export const SETTINGS_STORAGE_KEY = "gachaMakanan.settings.v1";

/**
 * Sumber data tempat makan, dicoba berurutan.
 * Yang pertama adalah backend Go (perantara + cache). Jika app dihosting statis
 * tanpa backend, request itu gagal dan app langsung memakai server Overpass publik.
 * Backend diberi waktu lebih lama karena ia sendiri mencoba beberapa server Overpass.
 * Jika backend ada tapi gagal, server Overpass langsung TIDAK dicoba lagi
 * (backend sudah mencobanya), supaya pengguna tidak menunggu dua kali.
 */
export const PLACES_SOURCES = Object.freeze([
  // Backend mencoba 4 server x 8 detik; beri sedikit waktu lebih supaya tidak diputus duluan.
  { type: "backend", url: "/api/places", timeoutMs: 36000 },
  { type: "overpass", url: "https://overpass.openstreetmap.fr/api/interpreter", timeoutMs: 8000 },
  { type: "overpass", url: "https://overpass-api.de/api/interpreter", timeoutMs: 8000 },
  { type: "overpass", url: "https://maps.mail.ru/osm/tools/overpass/api/interpreter", timeoutMs: 8000 },
  { type: "overpass", url: "https://overpass.private.coffee/api/interpreter", timeoutMs: 8000 },
]);

/** Batas total menunggu data tempat. Lewat dari ini, app memakai daftar contoh. */
export const PLACES_LOAD_BUDGET_MS = 40000;

/** Cache hasil pencarian di perangkat. */
export const PLACES_CACHE_KEY = "gachaMakanan.placesCache.v1";
export const PLACES_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** Jika semua sumber gagal, hasil tersimpan selama ini masih dipakai (ditandai sebagai data lama). */
export const PLACES_STALE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const PLACES_CACHE_MAX_AREAS = 8;

export const GEOLOCATION_TIMEOUT_MS = 8000;

/** Pilih lokasi sendiri (perangkat tanpa GPS): pencarian lewat backend, atau Nominatim langsung jika tanpa backend. */
export const GEOCODE_BACKEND_URL = "/api/geocode";
export const NOMINATIM_URL = "https://nominatim.openstreetmap.org/search";
// Backend bisa butuh sampai 12 detik (antre 4 detik + Nominatim 8 detik); beri sedikit waktu lebih.
export const GEOCODE_TIMEOUT_MS = 15000;
export const GEOCODE_MIN_QUERY = 3; // sama dengan geocodeMinQuery di internal/places/geocode.go
export const GEOCODE_RESULT_LIMIT = 6;

/** Jenis amenity OSM yang dihitung sebagai tempat makan. */
export const FOOD_AMENITIES = Object.freeze(["restaurant", "fast_food", "cafe", "food_court"]);

/** Tingkat kelangkaan. Jumlah `weight` harus 100. */
export const RARITIES = Object.freeze({
  common: { label: "Common", stars: 1, weight: 60 },
  rare: { label: "Rare", stars: 2, weight: 25 },
  epic: { label: "Epic", stars: 3, weight: 12 },
  legendary: { label: "Legendary", stars: 4, weight: 3 },
});

export const RARITY_ORDER = Object.freeze(["common", "rare", "epic", "legendary"]);

/** Kecepatan rata-rata, meter per menit. */
export const WALKING_SPEED_M_PER_MIN = 80;
export const RIDING_SPEED_M_PER_MIN = 350; // motor di jalan kota, sekitar 21 km/jam

/**
 * Jarak di app adalah garis lurus; rute jalan biasanya 1,3–1,5 kali lebih panjang.
 * Perkiraan waktu tempuh memakai garis lurus dikali faktor ini.
 */
export const ROUTE_DETOUR_FACTOR = 1.4;

/**
 * Di atas jarak garis lurus ini, nota menampilkan perkiraan naik motor dan link Google Maps
 * memakai rute kendaraan. 1,2 km garis lurus kira-kira 1,7 km jalan kaki (± 21 menit).
 */
export const WALKING_LIMIT_M = 1200;

/** Jatah ganti (Reroll + Skip) per ronde. Setelah habis, nota terakhir yang dipakai. */
export const CHANGE_QUOTA = 3;

/** Kelangkaan yang memberi tanda lebih dulu: tudung terangkat sedikit dan cahaya bocor. */
export const TEASE_RARITIES = Object.freeze(["epic", "legendary"]);

/** Durasi animasi (ms). Harus sejalan dengan durasi di css/screens.css. */
export const ANIMATION_MS = Object.freeze({
  shake: 800,      // tudung bergetar
  lift: 450,       // tudung terangkat
  notaIn: 450,     // nota muncul
  notaOut: 350,    // nota disingkirkan
  drop: 350,       // tudung turun kembali
  toast: 2800,
  quip: 2400,      // ganti kalimat di layar memuat
  reducedMotionCap: 250,
});
