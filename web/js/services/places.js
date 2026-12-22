// Mengambil tempat makan di sekitar pengguna.
// Urutan: cache di perangkat → sumber di config.PLACES_SOURCES → daftar contoh.

import {
  FOOD_AMENITIES,
  OVERPASS_LARGE_RADIUS_M,
  OVERPASS_RESULT_LIMIT,
  OVERPASS_RESULT_LIMIT_LARGE,
  PLACES_LOAD_BUDGET_MS,
  PLACES_SOURCES,
  PLACES_STALE_MAX_AGE_MS,
} from "../config.js";
import { SAMPLE_PLACES } from "../data/sample-places.js";
import { guessFood } from "../game/menu.js";
import { haversineMeters, offsetCoordinate } from "../lib/geo.js";
import { getCachedPlaces, saveCachedPlaces } from "./places-cache.js";

/** "ok", "empty" (tidak ada data di OSM), atau "failed" (semua sumber gagal / terlalu lama). */
export const LoadStatus = Object.freeze({ OK: "ok", EMPTY: "empty", FAILED: "failed" });

/** Asal data tempat, untuk atribusi. */
export const PlacesSource = Object.freeze({ OSM: "osm", SAMPLE: "sample" });

/**
 * @typedef {object} Place
 * @property {string} id        "osm:node/123" atau "contoh:1"
 * @property {string} name
 * @property {number} lat
 * @property {number} lon
 * @property {string} amenity
 * @property {string} hours     tag opening_hours mentah
 * @property {string} food
 * @property {boolean} foodGuessed
 * @property {boolean} sample
 * @property {number} distance  meter dari pengguna
 */

/** Backend ada dan sudah mencoba semua server Overpass; jangan dicoba ulang dari browser. */
class BackendGaveUpError extends Error {}

/**
 * @param {{lat: number, lon: number}} center
 * @param {number} radius jarak maksimal dalam meter
 * @param {(messageKey: string) => void} [onProgress] kunci teks untuk layar memuat
 * @param {{refresh?: boolean}} [options] refresh: lewati cache perangkat ("Cari ulang")
 * @returns {Promise<{places: Place[], status: string, source: string, fromCache: boolean, staleSince: number | null}>}
 *   Selalu berisi minimal satu tempat: jika data asli tidak ada, dipakai daftar contoh.
 *   staleSince: jika semua sumber gagal dan yang dipakai data lama, kapan data itu diambil.
 */
export async function loadPlaces(center, radius, onProgress = () => {}, { refresh = false } = {}) {
  const cached = refresh ? null : getCachedPlaces(center, radius);
  if (cached) {
    const places = withinRadius(cached.places, center, radius).sort(byDistance);
    if (places.length) {
      return { places, status: LoadStatus.OK, source: PlacesSource.OSM, fromCache: true, staleSince: null };
    }
  }

  let status = LoadStatus.OK;
  let source = PlacesSource.OSM;
  let places = [];
  let staleSince = null;
  try {
    const { json, staleSavedAt } = await fetchPlacesJson(center, radius, onProgress);
    const elements = Array.isArray(json.elements) ? json.elements : [];
    places = dedupe(withinRadius(elements.map(fromElement).filter(Boolean), center, radius));
    if (!places.length) status = LoadStatus.EMPTY;
    else saveCachedPlaces(center, radius, places, { savedAt: staleSavedAt ?? Date.now() });
    staleSince = places.length ? staleSavedAt : null;
  } catch (error) {
    console.warn("[places] data gagal dimuat:", error);
    // Daftar tempat makan jarang berubah: data lama di perangkat lebih berguna daripada daftar contoh.
    const stale = getCachedPlaces(center, radius, { maxAgeMs: PLACES_STALE_MAX_AGE_MS });
    const stalePlaces = stale ? withinRadius(stale.places, center, radius) : [];
    if (stalePlaces.length) {
      places = stalePlaces;
      staleSince = stale.savedAt;
    } else {
      status = LoadStatus.FAILED;
    }
  }

  if (!places.length) {
    places = nearestSamples(center, radius);
    source = PlacesSource.SAMPLE;
  }
  return { places: places.sort(byDistance), status, source, fromCache: false, staleSince };
}

/** @returns {Promise<{json: object, staleSavedAt: number | null}>} staleSavedAt diisi jika backend membalas data lama. */
async function fetchPlacesJson(center, radius, onProgress) {
  const deadline = Date.now() + PLACES_LOAD_BUDGET_MS;
  const errors = [];

  for (const [index, source] of PLACES_SOURCES.entries()) {
    const remaining = deadline - Date.now();
    if (remaining <= 1000) throw new Error(`waktu habis | ${errors.join(" | ")}`);
    if (index > 0) onProgress("loading.busy");

    const timeoutMs = Math.min(source.timeoutMs, remaining);
    try {
      return source.type === "backend"
        ? await fetchFromBackend(source.url, center, radius, timeoutMs)
        : await fetchFromOverpass(source.url, center, radius, timeoutMs);
    } catch (error) {
      if (error instanceof BackendGaveUpError) throw error;
      errors.push(`${source.url}: ${error.message}`);
    }
  }
  throw new Error(errors.join(" | "));
}

async function fetchFromBackend(url, { lat, lon }, radius, timeoutMs) {
  const params = new URLSearchParams({ lat: lat.toFixed(5), lon: lon.toFixed(5), radius: String(radius) });
  try {
    const { json, headers } = await fetchJson(`${url}?${params}`, { method: "GET" }, timeoutMs);
    // Backend membalas data lama (X-Cache: STALE) jika semua server Overpass sedang gagal.
    const savedAt = Number(headers.get("X-Data-Saved-At"));
    const staleSavedAt = headers.get("X-Cache") === "STALE" && savedAt > 0 ? savedAt : null;
    return { json, staleSavedAt };
  } catch (error) {
    // Backend Go membalas JSON saat Overpass gagal (502) atau input salah (400).
    // Hosting statis tanpa backend membalas 404/HTML, dan itu boleh lanjut ke Overpass langsung.
    if (error.status && error.isJson) throw new BackendGaveUpError(error.message);
    // Backend ada tapi terlalu lama: ia sedang mencoba server-server yang sama.
    if (error.name === "AbortError") throw new BackendGaveUpError("backend terlalu lama");
    throw error;
  }
}

async function fetchFromOverpass(url, center, radius, timeoutMs) {
  const { json } = await fetchJson(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: `data=${encodeURIComponent(buildOverpassQuery(center, radius))}`,
  }, timeoutMs);
  return { json, staleSavedAt: null };
}

/** Query yang sama dipakai backend Go (internal/places/overpass.go); jaga keduanya tetap sejalan. */
export function buildOverpassQuery({ lat, lon }, radius) {
  const amenities = FOOD_AMENITIES.join("|");
  return (
    "[out:json][timeout:25];" +
    `nwr["amenity"~"^(${amenities})$"](around:${radius},${lat},${lon});` +
    `out center tags ${radius > OVERPASS_LARGE_RADIUS_M ? OVERPASS_RESULT_LIMIT_LARGE : OVERPASS_RESULT_LIMIT};`
  );
}

async function fetchJson(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...options, signal: controller.signal });
    const isJson = (response.headers.get("content-type") || "").includes("json");
    if (!response.ok) {
      throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status, isJson });
    }
    if (!isJson) throw new Error("respons bukan JSON");
    return { json: await response.json(), headers: response.headers };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ubah elemen Overpass menjadi Place.
 * Elemen tanpa nama atau koordinat dibuang.
 */
function fromElement(element) {
  const tags = element.tags || {};
  const name = tags.name || tags["name:id"] || tags["name:en"];
  const lat = element.lat ?? element.center?.lat;
  const lon = element.lon ?? element.center?.lon;
  if (!name || lat == null || lon == null) return null;

  const place = {
    id: `osm:${element.type}/${element.id}`,
    name,
    lat,
    lon,
    amenity: tags.amenity || "restaurant",
    cuisine: tags.cuisine || "",
    hours: tags.opening_hours || "",
    foodGuessed: true,
    sample: false,
  };
  place.food = guessFood(place);
  return place;
}

function buildSamplePlaces(center) {
  return SAMPLE_PLACES.map((sample, index) => ({
    id: `contoh:${index + 1}`,
    name: sample.name,
    ...offsetCoordinate(center, sample.dx, sample.dy),
    amenity: sample.amenity,
    cuisine: "indonesian",
    hours: sample.hours,
    food: sample.food,
    foodGuessed: false,
    sample: true,
  }));
}

const byDistance = (a, b) => a.distance - b.distance;

function withinRadius(places, center, radius) {
  const tolerance = 50; // titik tengah gedung bisa sedikit di luar radius query
  return places
    .map((p) => ({ ...p, distance: haversineMeters(center, p) }))
    .filter((p) => p.distance <= radius + tolerance);
}

/** Tempat contoh dalam radius; minimal 3 terdekat supaya gacha tetap bisa dimainkan di radius kecil. */
function nearestSamples(center, radius) {
  const all = withinRadius(buildSamplePlaces(center), center, Infinity).sort(byDistance);
  const inside = all.filter((p) => p.distance <= radius);
  return inside.length >= 3 ? inside : all.slice(0, 3);
}

/** Satu tempat kadang tercatat dua kali (node dan way). */
function dedupe(places) {
  const seen = new Set();
  return places.filter((p) => {
    const key = `${p.name.toLowerCase()}|${p.lat.toFixed(3)}|${p.lon.toFixed(3)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
