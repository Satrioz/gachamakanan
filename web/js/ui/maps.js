import { WALKING_LIMIT_M } from "../config.js";

/**
 * Link Google Maps untuk sebuah tempat.
 * Tempat asli: rute ke koordinatnya. Jalan kaki jika dekat; kendaraan jika lebih dari
 * WALKING_LIMIT_M, sama seperti perkiraan waktu di nota ("naik motor"). Link Google Maps
 * tidak punya mode motor, jadi dipakai mode mobil.
 * Tempat contoh: cari makanannya di sekitar koordinat contoh (yang selalu dekat lokasi pengguna).
 *   Nama tempat contoh rekaan, jadi mencari namanya bisa mengarah ke warung sungguhan
 *   yang kebetulan bernama sama di kota lain.
 *
 * @param {{lat: number, lon: number} | null} [origin] titik awal rute. Isi jika pencarian
 *   tidak memakai lokasi perangkat (lokasi pilihan sendiri atau lokasi contoh), supaya rute
 *   dan jaraknya sama dengan yang tertulis di nota. Kosong: Google Maps memakai posisi perangkat.
 */
export function googleMapsUrl({ name, food, lat, lon, sample, distance }, origin = null) {
  if (sample) {
    const query = `${food || name} near ${lat.toFixed(4)},${lon.toFixed(4)}`;
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  }
  const destination = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  const mode = distance > WALKING_LIMIT_M ? "driving" : "walking";
  const from = origin ? `&origin=${origin.lat.toFixed(6)},${origin.lon.toFixed(6)}` : "";
  return `https://www.google.com/maps/dir/?api=1${from}&destination=${destination}&travelmode=${mode}`;
}
