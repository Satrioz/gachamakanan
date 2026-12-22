// Kalimat iseng yang berganti di layar memuat, supaya menunggu tidak terasa macet.
// Teks utama "Mencari makanan di sekitarmu..." tetap ada di index.html.

import { ANIMATION_MS } from "../config.js";
import { raw } from "../lib/i18n.js";
import { byId } from "./dom.js";

/** Daftar kalimat diambil dari kamus (kunci loading.quips) setiap kali dipakai, supaya ikut bahasa. */
const quips = () => raw("loading.quips");

let timer = null;

export function startQuips() {
  stopQuips();
  let index = Math.floor(Math.random() * quips().length);
  const el = byId("loadingQuip");
  el.textContent = quips()[index];
  timer = setInterval(() => {
    index = (index + 1) % quips().length;
    el.textContent = quips()[index];
  }, ANIMATION_MS.quip);
}

export function stopQuips() {
  clearInterval(timer);
  timer = null;
}
