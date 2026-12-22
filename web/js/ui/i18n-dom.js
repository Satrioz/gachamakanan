// Menerapkan terjemahan ke teks statis di index.html.
//   data-i18n="kunci"        → textContent
//   data-i18n-aria="kunci"   → aria-label
//   data-i18n-placeholder="kunci" → placeholder (kolom isian)
// Teks yang dibuat oleh JavaScript diterjemahkan langsung di modulnya masing-masing.

import { getLanguage, t } from "../lib/i18n.js";

export function applyStaticTranslations(root = document) {
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll("[data-i18n-aria]")) el.setAttribute("aria-label", t(el.dataset.i18nAria));
  for (const el of root.querySelectorAll("[data-i18n-placeholder]")) el.setAttribute("placeholder", t(el.dataset.i18nPlaceholder));

  document.documentElement.lang = getLanguage();
  document.title = t("meta.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("meta.description"));
}
