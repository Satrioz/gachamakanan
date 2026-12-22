// Penyimpanan riwayat gacha di localStorage.
// Hanya modul ini yang boleh membaca/menulis kunci riwayat, supaya bentuk datanya terjaga.

import { HISTORY_STORAGE_KEY, RARITIES } from "../config.js";

/**
 * @typedef {object} HistoryEntry
 * @property {string} id
 * @property {string} name
 * @property {string} food
 * @property {number} lat
 * @property {number} lon
 * @property {number} distance
 * @property {boolean} sample
 * @property {string} rarity      kelangkaan terakhir
 * @property {string} best        kelangkaan tertinggi yang pernah didapat
 * @property {number} count
 * @property {number} firstSeen
 * @property {number} lastSeen
 * @property {boolean} visited    ditandai manual oleh pengguna
 * @property {boolean} chosen     pernah menekan "Gas!"
 */

const listeners = new Set();

/** @returns {Record<string, HistoryEntry>} */
export function readHistory() {
  try {
    const parsed = JSON.parse(localStorage.getItem(HISTORY_STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeHistory(history) {
  try {
    localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch (error) {
    console.warn("[history] gagal menyimpan:", error);
    return false;
  }
  listeners.forEach((fn) => fn(history));
  return true;
}

/** Daftar riwayat, terbaru di atas. */
export function listHistory() {
  return Object.values(readHistory()).sort((a, b) => b.lastSeen - a.lastSeen);
}

export function countHistory() {
  return Object.keys(readHistory()).length;
}

/** Jumlah total gacha yang pernah dibuka (dipakai sebagai nomor nota). */
export function totalDraws() {
  return Object.values(readHistory()).reduce((sum, e) => sum + (e.count || 0), 0);
}

/** Catat satu hasil gacha. */
export function recordDraw({ place, rarity, food }, now = Date.now()) {
  const history = readHistory();
  const previous = history[place.id];
  const best =
    previous && RARITIES[previous.best]?.stars >= RARITIES[rarity].stars ? previous.best : rarity;

  history[place.id] = {
    id: place.id,
    name: place.name,
    food,
    lat: place.lat,
    lon: place.lon,
    distance: place.distance,
    sample: place.sample,
    rarity,
    best,
    count: (previous?.count || 0) + 1,
    firstSeen: previous?.firstSeen || now,
    lastSeen: now,
    visited: previous?.visited || false,
    chosen: previous?.chosen || false,
  };
  return writeHistory(history);
}

export function updateEntry(id, patch) {
  const history = readHistory();
  if (!history[id]) return false;
  history[id] = { ...history[id], ...patch };
  return writeHistory(history);
}

export function toggleVisited(id) {
  const entry = readHistory()[id];
  if (!entry) return null;
  const visited = !entry.visited;
  updateEntry(id, { visited, visitedAt: Date.now() });
  return visited;
}

export function clearHistory() {
  return writeHistory({});
}

/** Dipanggil setiap kali riwayat berubah. Mengembalikan fungsi untuk berhenti mendengarkan. */
export function onHistoryChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
