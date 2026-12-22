// Tutorial "Cara main": beberapa kartu singkat yang muncul saat pengguna pertama kali membuka app,
// dan bisa dibuka lagi dari Pengaturan. Semua teks berasal dari kamus app sendiri (bukan data luar),
// jadi aman untuk innerHTML.

import { CHANGE_QUOTA, RARITIES, RARITY_ORDER } from "../config.js";
import { t } from "../lib/i18n.js";
import { byId } from "./dom.js";

const PIN = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-6.5-6.2-6.5-11.2a6.5 6.5 0 0 1 13 0C18.5 14.8 12 21 12 21z"/><circle cx="12" cy="9.8" r="2.3"/></svg>`;
const REROLL = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5"/></svg>`;
const TUDUNG = `<svg viewBox="0 0 240 150" aria-hidden="true"><use href="#art-tudung"/></svg>`;

/** Urutan kartu. `art` adalah gambar kecil di atas kartu; `extra` isi tambahan di bawah teks. */
const STEPS = [
  { key: "setup", art: PIN, artClass: "is-icon" },
  { key: "gacha", art: TUDUNG, artClass: "is-tudung" },
  { key: "change", art: REROLL, artClass: "is-icon" },
  { key: "rarity", art: null, extra: renderRarityList },
];

let index = 0;
let onDone = () => {};

/**
 * Buka tutorial dari kartu pertama.
 * @param {() => void} [done] dipanggil saat tutorial ditutup (selesai, dilewati, atau Esc)
 */
export function openTutorial(done = () => {}) {
  index = 0;
  onDone = done;
  renderTutorial();
  const dialog = byId("tutorialDialog");
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  byId("btnTutorialNext").focus();
}

/** Gambar ulang kartu yang sedang tampil (juga dipanggil saat bahasa diganti). */
export function renderTutorial() {
  const step = STEPS[index];
  const last = index === STEPS.length - 1;

  byId("tutorialProgress").textContent = t("tutorial.progress", { n: index + 1, total: STEPS.length });
  byId("tutorialArt").className = `tutorial-art ${step.artClass || ""}`;
  byId("tutorialArt").innerHTML = step.art || "";
  byId("tutorialArt").hidden = !step.art;
  byId("tutorialTitle").textContent = t(`tutorial.${step.key}.title`);
  byId("tutorialBody").innerHTML = t(`tutorial.${step.key}.body`, { n: CHANGE_QUOTA }) + (step.extra ? step.extra() : "");
  byId("tutorialDots").innerHTML = STEPS.map((_, i) => `<span class="${i === index ? "is-active" : ""}"></span>`).join("");

  byId("btnTutorialBack").hidden = index === 0;
  byId("btnTutorialSkip").hidden = last;
  byId("btnTutorialNext").textContent = t(last ? "tutorial.finish" : "tutorial.next");
}

export function bindTutorial() {
  byId("btnTutorialNext").addEventListener("click", () => {
    if (index < STEPS.length - 1) {
      index += 1;
      renderTutorial();
      byId("btnTutorialNext").focus();
    } else {
      close();
    }
  });
  byId("btnTutorialBack").addEventListener("click", () => {
    index = Math.max(0, index - 1);
    renderTutorial();
    (index === 0 ? byId("btnTutorialNext") : byId("btnTutorialBack")).focus();
  });
  byId("btnTutorialSkip").addEventListener("click", close);
  // Esc dan cara tutup lain dihitung sebagai selesai juga, supaya tutorial tidak muncul terus.
  byId("tutorialDialog").addEventListener("close", () => {
    const done = onDone;
    onDone = () => {};
    done();
  });
}

function close() {
  const dialog = byId("tutorialDialog");
  if (dialog.open) dialog.close();
}

function renderRarityList() {
  return `<ul class="tutorial-rarity">${RARITY_ORDER.map((tier) => `
    <li class="tier-${tier}">
      <span class="tutorial-tier">${RARITIES[tier].label} <span aria-hidden="true">${"★".repeat(RARITIES[tier].stars)}</span></span>
      <span class="tutorial-tier-desc">${t(`tutorial.rarity.${tier}`, { p: RARITIES[tier].weight })}</span>
    </li>`).join("")}</ul>`;
}
