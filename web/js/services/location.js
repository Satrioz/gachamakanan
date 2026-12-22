import { GEOLOCATION_TIMEOUT_MS } from "../config.js";

/**
 * Minta lokasi pengguna.
 * Tidak pernah gagal: mengembalikan null jika izin ditolak, tidak didukung, atau terlalu lama.
 * @returns {Promise<{lat: number, lon: number} | null>}
 */
export function requestLocation() {
  if (!("geolocation" in navigator)) return Promise.resolve(null);

  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(guard);
      resolve(value);
    };
    // Beberapa browser tidak pernah memanggil callback jika dialog izin diabaikan.
    const guard = setTimeout(() => finish(null), GEOLOCATION_TIMEOUT_MS + 3000);

    navigator.geolocation.getCurrentPosition(
      (pos) => finish({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => finish(null),
      { enableHighAccuracy: false, timeout: GEOLOCATION_TIMEOUT_MS, maximumAge: 5 * 60 * 1000 },
    );
  });
}
