// Meja gacha: tudung saji di atas piring, lalu nota hasil.
// Urutan animasi: getar → (tanda Epic/Legendary) → tudung terangkat → nota muncul.

import { ANIMATION_MS, RARITIES, RARITY_ORDER, TEASE_RARITIES } from "../config.js";
import { describeTravelTime, formatDistance } from "../lib/geo.js";
import { t } from "../lib/i18n.js";
import { describeOpeningHours } from "../lib/opening-hours.js";
import { escapeHtml, timeAgo } from "../lib/text.js";
import { byId, restartAnimation, scrollBottomIntoView, waitForAnimation } from "./dom.js";
import { playLift, playReveal, playShake, playSwish } from "./sound.js";

const STATE_CLASSES = ["is-shaking", "tease", "is-lifting", "is-open"];

const table = () => byId("table");
const result = () => byId("result");

/** Nota yang sedang tampil, supaya bisa digambar ulang saat bahasa diganti. */
let shown = null;

export function isResultShown() {
  return table().classList.contains("is-open");
}

function setRarityTheme(rarity) {
  const el = table();
  for (const key of RARITY_ORDER) el.classList.remove(`rarity-${key}`);
  if (rarity) el.classList.add(`rarity-${rarity}`);
}

/** Kembali ke tudung tertutup tanpa animasi. */
export function resetTable() {
  shown = null;
  table().classList.remove(...STATE_CLASSES);
  result().classList.remove("leaving");
  setRarityTheme(null);
}

/** Singkirkan nota, lalu tudung turun kembali menutup piring. */
export async function clearTable() {
  if (isResultShown()) {
    playSwish();
    result().classList.add("leaving");
    await waitForAnimation(ANIMATION_MS.notaOut);
    result().classList.remove("leaving");
  }
  shown = null;
  const el = table();
  el.classList.remove("is-open");
  setRarityTheme(null);
  // Adegan baru saja tampil lagi dengan tudung masih terangkat. Paksa reflow dulu supaya
  // transisi turun berjalan. (Bukan requestAnimationFrame: itu berhenti di tab latar belakang.)
  void el.offsetWidth;
  el.classList.remove("is-lifting");
  await waitForAnimation(ANIMATION_MS.drop);
}

/** Tudung bergetar. Untuk Epic/Legendary, tudung ikut terangkat sedikit dan cahaya bocor. */
export async function shakeCover(rarity) {
  const el = table();
  const tease = TEASE_RARITIES.includes(rarity);
  setRarityTheme(tease ? rarity : null);
  el.classList.toggle("tease", tease);
  restartAnimation(el, "is-shaking");
  scrollBottomIntoView(el); // tudung yang bergetar harus kelihatan
  playShake(tease);
  await waitForAnimation(ANIMATION_MS.shake);
  el.classList.remove("is-shaking", "tease");
}

/** Angkat tudung dan tampilkan nota. */
export async function revealNota(draw, notaNumber) {
  const el = table();
  shown = { draw, notaNumber };
  byId("nota").innerHTML = renderNota(draw, notaNumber);
  setRarityTheme(draw.rarity);

  el.classList.add("is-lifting");
  playLift();
  await waitForAnimation(ANIMATION_MS.lift);
  el.classList.add("is-open");
  // Bawa tombol Gas/Reroll/Skip ke layar. Ukur meja (bukan nota, yang sedang dianimasikan).
  scrollBottomIntoView(el);
  playReveal(draw.rarity);
  await waitForAnimation(ANIMATION_MS.notaIn);
  byId("btnGas").focus({ preventScroll: true });
}

/** Isian {ago} untuk kalimat alasan, jika tersedia. */
function reasonParams(reason) {
  return reason.lastSeen ? { ago: timeAgo(reason.lastSeen) } : {};
}

/** Gambar ulang nota yang sedang tampil (dipakai saat bahasa diganti). */
export function refreshNota() {
  if (shown) byId("nota").innerHTML = renderNota(shown.draw, shown.notaNumber);
}

function renderStamp(rarity) {
  const tier = RARITIES[rarity];
  const pips = Array.from({ length: RARITY_ORDER.length }, (_, i) => `<i class="${i < tier.stars ? "" : "off"}"></i>`);
  const label = escapeHtml(t("nota.rarityAria", { tier: tier.label }));
  return `<div class="stamp" role="img" aria-label="${label}">${tier.label}<span class="pips" aria-hidden="true">${pips.join("")}</span></div>`;
}

function formatNotaDate(date = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}/${pad(date.getMonth() + 1)}/${String(date.getFullYear()).slice(2)}`;
}

function renderNota({ place, rarity, food, reason }, notaNumber) {
  const hours = describeOpeningHours(place.hours);
  const sampleTag = place.sample ? `<span class="tag-sample">${t("tag.sample")}</span>` : "";
  const footnote = t(place.foodGuessed ? "nota.footGuessed" : "nota.footSample");
  const reasonText = t(reason.key, reasonParams(reason));

  return `
    <div class="nota-head">
      <span class="nota-title">${t("nota.title")}</span>
      <span class="nota-meta">${t("nota.number", { n: String(notaNumber).padStart(4, "0") })} · ${formatNotaDate()}</span>
    </div>
    <hr class="nota-cut">
    ${renderStamp(rarity)}
    <div class="nota-label">${t("nota.order")}</div>
    <h2 class="nota-food">${escapeHtml(food)}</h2>
    <div class="nota-place">${t("nota.at", { name: escapeHtml(place.name) })}${sampleTag}</div>
    <ul class="nota-rows">
      <li class="leader">
        <span class="k">${t("nota.distance")}</span><span class="dots"></span>
        <span class="v">${formatDistance(place.distance)}<small>${describeTravelTime(place.distance)}</small></span>
      </li>
      <li class="leader">
        <span class="k">${t("nota.hours")}</span><span class="dots"></span>
        <span class="v ${hours.tone}">${escapeHtml(hours.label)}<small>${escapeHtml(hours.detail)}</small></span>
      </li>
    </ul>
    <div class="nota-note"><b>${t("nota.note")}</b> ${escapeHtml(reasonText)}</div>
    <div class="nota-foot">${footnote}</div>`;
}
