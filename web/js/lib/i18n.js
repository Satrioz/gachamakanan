// Terjemahan antarmuka. Murni: tidak menyentuh DOM atau localStorage.
// Penyimpanan pilihan bahasa ada di services/settings.js; penerapan ke DOM di ui/i18n-dom.js.

import en from "../data/strings-en.js";
import id from "../data/strings-id.js";

const DICTIONARIES = { id, en };
export const LANGUAGES = Object.freeze([
  { code: "id", label: "Indonesia" },
  { code: "en", label: "English" },
]);
export const DEFAULT_LANGUAGE = "id";

let current = DEFAULT_LANGUAGE;
const listeners = new Set();

export function isSupportedLanguage(code) {
  return code in DICTIONARIES;
}

export function getLanguage() {
  return current;
}

export function setLanguage(code) {
  if (!isSupportedLanguage(code) || code === current) return false;
  current = code;
  listeners.forEach((fn) => fn(code));
  return true;
}

/** Dipanggil setiap kali bahasa berganti. */
export function onLanguageChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Nilai mentah (bisa string, array, atau objek). Jatuh ke Bahasa Indonesia jika kunci belum diterjemahkan. */
export function raw(key) {
  return DICTIONARIES[current][key] ?? DICTIONARIES[DEFAULT_LANGUAGE][key] ?? key;
}

/** Teks terjemahan dengan {param} diganti. */
export function t(key, params = {}) {
  const template = raw(key);
  if (typeof template !== "string") return key;
  return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match));
}

const LOCALES = { id: "id-ID", en: "en-US" };

/** Angka dengan jumlah desimal tetap dan pemisah ribuan sesuai bahasa: "4,5" / "1.234" (id), "4.5" / "1,234" (en). */
export function formatNumber(value, digits = 0) {
  return new Intl.NumberFormat(LOCALES[current] || current, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Angka desimal sesuai bahasa: "1,5" (id) atau "1.5" (en). */
export function formatDecimal(value, digits = 1) {
  const text = Number.isInteger(value) ? String(value) : value.toFixed(digits);
  return current === "id" ? text.replace(".", ",") : text;
}
