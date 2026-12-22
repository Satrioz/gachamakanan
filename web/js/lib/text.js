import { t } from "./i18n.js";

const HTML_ESCAPES = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Wajib dipakai untuk setiap teks dari luar (nama tempat OSM, isi localStorage) sebelum masuk innerHTML. */
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => HTML_ESCAPES[ch]);
}

/** Hash FNV-1a 32-bit. Dipakai agar satu tempat selalu mendapat tebakan menu yang sama. */
export function stableHash(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function pickStable(list, key) {
  return list[stableHash(key) % list.length];
}

/** "5 menit lalu" / "5 min ago", dan seterusnya. */
export function timeAgo(timestamp, now = Date.now()) {
  const seconds = Math.floor((now - timestamp) / 1000);
  if (seconds < 60) return t("time.justNow");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return t("time.minutes", { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return t("time.hours", { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 30) return t("time.days", { n: days });
  return t("time.months", { n: Math.floor(days / 30) });
}
