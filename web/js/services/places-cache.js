// Cache hasil pencarian tempat di localStorage, supaya membuka app lagi di area
// yang sama tidak perlu menunggu Overpass.
// Satu entri per area (koordinat dibulatkan ~110 m) dan radius.

import { PLACES_CACHE_KEY, PLACES_CACHE_MAX_AREAS, PLACES_CACHE_TTL_MS, PLACES_STALE_MAX_AGE_MS } from "../config.js";

const areaKey = ({ lat, lon }) => `${lat.toFixed(3)},${lon.toFixed(3)}`;

function readAll() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PLACES_CACHE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAll(entries) {
  try {
    localStorage.setItem(PLACES_CACHE_KEY, JSON.stringify(entries));
  } catch {
    // Penyimpanan penuh: buang separuh entri tertua lalu coba sekali lagi.
    try {
      localStorage.setItem(PLACES_CACHE_KEY, JSON.stringify(entries.slice(0, Math.floor(entries.length / 2))));
    } catch {
      localStorage.removeItem(PLACES_CACHE_KEY);
    }
  }
}

/**
 * Cari hasil tersimpan untuk area ini dengan radius yang sama atau lebih besar
 * (hasil radius besar bisa disaring untuk radius kecil).
 * maxAgeMs: PLACES_CACHE_TTL_MS untuk pemakaian biasa, PLACES_STALE_MAX_AGE_MS saat semua sumber gagal.
 * @returns {{places: Array, savedAt: number} | null} daftar tempat tanpa properti `distance`
 */
export function getCachedPlaces(center, radius, { maxAgeMs = PLACES_CACHE_TTL_MS, now = Date.now() } = {}) {
  const key = areaKey(center);
  const match = readAll()
    .filter((e) => e.area === key && e.radius >= radius && now - e.savedAt < maxAgeMs)
    .sort((a, b) => b.savedAt - a.savedAt || a.radius - b.radius)[0];
  return match ? { places: match.places, savedAt: match.savedAt } : null;
}

/** savedAt: kapan data diambil dari OSM (untuk data lama dari backend, waktu aslinya). */
export function saveCachedPlaces(center, radius, places, { savedAt = Date.now(), now = Date.now() } = {}) {
  const key = areaKey(center);
  // Entri lama tetap disimpan sampai batas data lama, sebagai cadangan saat semua sumber gagal.
  const kept = readAll().filter(
    (e) => now - e.savedAt < PLACES_STALE_MAX_AGE_MS && !(e.area === key && e.radius === radius),
  );
  const stripped = places.map(({ distance, ...rest }) => rest);
  kept.unshift({ area: key, radius, savedAt, places: stripped });
  writeAll(kept.slice(0, PLACES_CACHE_MAX_AREAS));
}
