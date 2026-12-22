// Semua angka dan teks yang mungkin diubah dikumpulkan di sini,
// supaya penyesuaian tidak perlu menyentuh logika.

/**
 * Pilihan jarak maksimal yang bisa dipilih pengguna, dalam meter.
 * Batas backend ada di internal/places/handler.go (MinRadiusM dan MaxRadiusM).
 */
export const RADIUS_OPTIONS_M = Object.freeze([500, 1000, 1500, 3000]);
export const DEFAULT_RADIUS_M = 1500;

/** Batas jumlah tempat per request Overpass. Radius besar di kota padat bisa melebihi ini. */
export const OVERPASS_RESULT_LIMIT = 600;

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
  { type: "backend", url: "/api/places", timeoutMs: 32000 },
  { type: "overpass", url: "https://overpass.openstreetmap.fr/api/interpreter", timeoutMs: 8000 },
  { type: "overpass", url: "https://overpass-api.de/api/interpreter", timeoutMs: 8000 },
  { type: "overpass", url: "https://maps.mail.ru/osm/tools/overpass/api/interpreter", timeoutMs: 8000 },
]);

/** Batas total menunggu data tempat. Lewat dari ini, app memakai daftar contoh. */
export const PLACES_LOAD_BUDGET_MS = 35000;

/** Cache hasil pencarian di perangkat. */
export const PLACES_CACHE_KEY = "gachaMakanan.placesCache.v1";
export const PLACES_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
/** Jika semua sumber gagal, hasil tersimpan selama ini masih dipakai (ditandai sebagai data lama). */
export const PLACES_STALE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
export const PLACES_CACHE_MAX_AREAS = 8;

export const GEOLOCATION_TIMEOUT_MS = 8000;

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

/** Di atas jarak ini, kartu menampilkan perkiraan naik motor, bukan jalan kaki. */
export const WALKING_LIMIT_M = 1600;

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
