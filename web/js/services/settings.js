// Preferensi pengguna yang disimpan di localStorage: jarak, urutan album, bahasa, suara,
// lokasi yang dipilih sendiri, dan apakah tutorial sudah dilihat.

import { DEFAULT_RADIUS_M, RADIUS_OPTIONS_M, SETTINGS_STORAGE_KEY } from "../config.js";
import { DEFAULT_LANGUAGE, isSupportedLanguage } from "../lib/i18n.js";

export const AlbumSort = Object.freeze({ RECENT: "recent", RARITY: "rarity", COUNT: "count" });
const ALBUM_SORTS = Object.values(AlbumSort);

function readSettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(SETTINGS_STORAGE_KEY) || "{}");
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeSettings(patch) {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify({ ...readSettings(), ...patch }));
  } catch (error) {
    console.warn("[settings] gagal menyimpan:", error);
  }
}

/** Radius tersimpan, atau default jika belum pernah dipilih / nilainya tidak lagi tersedia. */
export function getRadius() {
  const saved = Number(readSettings().radius);
  return RADIUS_OPTIONS_M.includes(saved) ? saved : DEFAULT_RADIUS_M;
}

export function setRadius(radius) {
  if (!RADIUS_OPTIONS_M.includes(radius)) return false;
  writeSettings({ radius });
  return true;
}

export function getAlbumSort() {
  const saved = readSettings().albumSort;
  return ALBUM_SORTS.includes(saved) ? saved : AlbumSort.RECENT;
}

export function setAlbumSort(sort) {
  if (!ALBUM_SORTS.includes(sort)) return false;
  writeSettings({ albumSort: sort });
  return true;
}

/** Bahasa tersimpan; jika belum pernah dipilih, ikuti bahasa browser (id → Indonesia, selain itu English). */
export function getSavedLanguage() {
  const saved = readSettings().language;
  if (isSupportedLanguage(saved)) return saved;
  const browser = (navigator.language || "").toLowerCase();
  if (browser.startsWith("id") || browser.startsWith("ms")) return "id";
  return browser ? "en" : DEFAULT_LANGUAGE;
}

export function saveLanguage(code) {
  if (!isSupportedLanguage(code)) return false;
  writeSettings({ language: code });
  return true;
}

/** Suara menyala secara default. */
export function getSoundEnabled() {
  return readSettings().sound !== false;
}

export function setSoundEnabled(enabled) {
  writeSettings({ sound: Boolean(enabled) });
}

/**
 * Lokasi yang dipilih sendiri lewat pencarian (untuk perangkat tanpa GPS).
 * null berarti memakai lokasi perangkat.
 * @returns {{lat: number, lon: number, label: string} | null}
 */
export function getManualLocation() {
  const saved = readSettings().manualLocation;
  if (!saved || typeof saved !== "object") return null;
  const lat = Number(saved.lat);
  const lon = Number(saved.lon);
  const label = typeof saved.label === "string" ? saved.label.slice(0, 120) : "";
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180 || !label) return null;
  return { lat, lon, label };
}

/** Simpan lokasi pilihan, atau null untuk kembali memakai lokasi perangkat. */
export function setManualLocation(location) {
  writeSettings({ manualLocation: location ? { lat: location.lat, lon: location.lon, label: location.label } : null });
}

/** Tutorial "Cara main" sudah pernah dilihat (selesai atau dilewati). */
export function getTutorialSeen() {
  return readSettings().tutorialSeen === true;
}

export function setTutorialSeen() {
  writeSettings({ tutorialSeen: true });
}
