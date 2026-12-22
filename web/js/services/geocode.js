// Mencari lokasi di Indonesia dari nama daerah, untuk perangkat tanpa GPS atau saat izin lokasi ditolak.
// Urutan: backend Go (/api/geocode, dengan cache dan batas pemakaian) → Nominatim langsung (hosting statis).
// Aturan Nominatim melarang autocomplete: fungsi ini hanya dipanggil saat pengguna menekan Cari.

import {
  GEOCODE_BACKEND_URL,
  GEOCODE_MIN_QUERY,
  GEOCODE_RESULT_LIMIT,
  GEOCODE_TIMEOUT_MS,
  NOMINATIM_URL,
} from "../config.js";

/** Alasan pencarian gagal, untuk memilih pesan yang tepat. */
export const GeocodeFailure = Object.freeze({ TOO_SHORT: "tooShort", BUSY: "busy", FAILED: "failed" });

export class GeocodeError extends Error {
  constructor(reason, message = reason) {
    super(message);
    this.reason = reason;
  }
}

/**
 * @typedef {object} FoundLocation
 * @property {number} lat
 * @property {number} lon
 * @property {string} name    nama utama, misalnya "Dago"
 * @property {string} detail  keterangan wilayah, misalnya "Coblong, Bandung, Jawa Barat"
 * @property {string} label   label singkat untuk disimpan dan ditampilkan, misalnya "Dago, Bandung"
 */

/**
 * @param {string} query
 * @param {string} lang "id" atau "en"
 * @returns {Promise<FoundLocation[]>}
 * @throws {GeocodeError}
 */
export async function searchLocation(query, lang) {
  const q = query.trim().replace(/\s+/g, " ");
  if (q.length < GEOCODE_MIN_QUERY) throw new GeocodeError(GeocodeFailure.TOO_SHORT);

  const items = await fetchItems(q, lang);
  const seen = new Set();
  const results = [];
  for (const item of items) {
    const found = toLocation(item);
    if (!found || seen.has(found.label)) continue;
    seen.add(found.label);
    results.push(found);
  }
  return results;
}

async function fetchItems(q, lang) {
  const backend = await request(`${GEOCODE_BACKEND_URL}?${new URLSearchParams({ q, lang })}`);
  if (backend.ok) return Array.isArray(backend.json?.results) ? backend.json.results : [];
  // Backend ada tapi menolak (sibuk, dibatasi, atau Nominatim gagal): jangan coba Nominatim langsung,
  // supaya batas pemakaiannya tidak terlewati.
  if (backend.isJson) {
    throw new GeocodeError(backend.status === 429 || backend.status === 503 ? GeocodeFailure.BUSY : GeocodeFailure.FAILED);
  }

  // Tanpa backend (hosting statis): panggil Nominatim langsung dengan parameter yang sama.
  const params = new URLSearchParams({
    q,
    format: "jsonv2",
    countrycodes: "id",
    addressdetails: "1",
    limit: String(GEOCODE_RESULT_LIMIT),
    "accept-language": lang,
    dedupe: "1",
  });
  const direct = await request(`${NOMINATIM_URL}?${params}`);
  if (!direct.ok || !Array.isArray(direct.json)) throw new GeocodeError(GeocodeFailure.FAILED);
  return direct.json.filter((item) => item.address?.country_code === "id");
}

/** @returns {Promise<{ok: boolean, status: number, isJson: boolean, json: any}>} tidak pernah melempar error jaringan */
async function request(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), GEOCODE_TIMEOUT_MS);
  try {
    const response = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
    const isJson = (response.headers.get("content-type") || "").includes("json");
    const json = isJson ? await response.json().catch(() => null) : null;
    return { ok: response.ok && isJson, status: response.status, isJson, json };
  } catch (error) {
    if (error.name === "AbortError") throw new GeocodeError(GeocodeFailure.FAILED, "waktu habis");
    return { ok: false, status: 0, isJson: false, json: null };
  } finally {
    clearTimeout(timer);
  }
}

// Bagian alamat dari yang paling sempit ke paling luas.
const AREA_KEYS = ["neighbourhood", "suburb", "village", "quarter", "city_district", "municipality", "town", "city", "county", "regency", "state"];
const CITY_KEYS = ["city", "town", "municipality", "county", "regency", "state"];

/** Ubah satu hasil Nominatim (dari backend atau langsung) menjadi FoundLocation. */
function toLocation(item) {
  const lat = Number(item.lat);
  const lon = Number(item.lon);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const address = item.address || {};
  const displayParts = String(item.display_name || "").split(",").map((p) => p.trim()).filter(Boolean);
  const name = item.name || displayParts[0];
  if (!name) return null;

  const areas = unique(AREA_KEYS.map((key) => address[key]).filter((part) => part && part !== name));
  const detail = areas.slice(-3).join(", ") || displayParts.slice(1, 4).join(", ");
  const city = CITY_KEYS.map((key) => address[key]).find((part) => part && part !== name);
  const label = city ? `${name}, ${city}` : name;

  return { lat, lon, name, detail, label };
}

function unique(list) {
  return [...new Set(list)];
}
