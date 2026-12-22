// Dialog "Pilih lokasi": cari nama daerah di Indonesia, lalu pilih salah satu hasilnya.
// Dipakai saat lokasi perangkat tidak tersedia (PC tanpa GPS, izin ditolak) atau untuk mengganti lokasi.

import { getLanguage, t } from "../lib/i18n.js";
import { escapeHtml } from "../lib/text.js";
import { GeocodeError, GeocodeFailure, searchLocation } from "../services/geocode.js";
import { byId } from "./dom.js";

/** Pilihan "kembali ke lokasi perangkat". */
export const USE_DEVICE_LOCATION = "device";

let resolvePick = null;
let results = [];
let searching = false;
let mode = { gpsFailed: false, hasManual: false };
let statusKey = null; // kunci teks status, supaya ikut berganti saat bahasa diganti
// Naik setiap kali dialog dibuka. Pencarian yang selesai setelah dialog ditutup atau dibuka
// ulang dibuang, supaya hasil lama tidak muncul di dialog baru.
let generation = 0;

/**
 * Buka dialog dan tunggu pilihan pengguna.
 * @param {{gpsFailed?: boolean, hasManual?: boolean}} options
 *   gpsFailed: lokasi perangkat baru saja gagal (tombol lokasi perangkat disembunyikan)
 *   hasManual: sedang memakai lokasi pilihan atau lokasi contoh (tombol lokasi perangkat ditampilkan)
 * @returns {Promise<import("../services/geocode.js").FoundLocation | "device" | null>} null jika dibatalkan
 */
export function pickLocation({ gpsFailed = false, hasManual = false } = {}) {
  resolvePick?.(null);
  generation += 1;
  mode = { gpsFailed, hasManual };
  results = [];
  searching = false;
  statusKey = null;
  byId("locationInput").value = "";
  renderLocationPicker();

  const dialog = byId("locationDialog");
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
  byId("locationInput").focus();

  return new Promise((resolve) => {
    resolvePick = resolve;
  });
}

/** Gambar ulang isi dialog (juga dipanggil saat bahasa diganti). */
export function renderLocationPicker() {
  byId("locationLead").textContent = t(mode.gpsFailed ? "location.leadGpsFailed" : "location.lead");
  byId("btnUseDevice").hidden = !mode.hasManual || mode.gpsFailed;
  byId("btnLocationSearch").disabled = searching;

  const status = byId("locationStatus");
  status.textContent = statusKey ? t(statusKey) : "";
  status.hidden = !statusKey;

  byId("locationResults").innerHTML = results
    .map((place, index) => `
      <li>
        <button type="button" class="location-result" data-index="${index}">
          <span class="location-result-name">${escapeHtml(place.name)}</span>
          <span class="location-result-detail">${escapeHtml(place.detail)}</span>
        </button>
      </li>`)
    .join("");
}

export function bindLocationPicker() {
  byId("locationForm").addEventListener("submit", (event) => {
    event.preventDefault();
    runSearch();
  });
  byId("locationResults").addEventListener("click", (event) => {
    const index = Number(event.target.closest("[data-index]")?.dataset.index);
    if (Number.isInteger(index) && results[index]) finish(results[index]);
  });
  byId("btnUseDevice").addEventListener("click", () => finish(USE_DEVICE_LOCATION));
  byId("btnLocationCancel").addEventListener("click", () => finish(null));
  // Tombol Esc atau tutup dialog dengan cara lain sama dengan Batal.
  byId("locationDialog").addEventListener("close", () => finish(null));
}

async function runSearch() {
  if (searching || !resolvePick) return;
  const mine = generation;
  searching = true;
  statusKey = "location.searching";
  results = [];
  renderLocationPicker();

  let found = [];
  let nextStatus = null;
  try {
    found = await searchLocation(byId("locationInput").value, getLanguage());
    nextStatus = found.length ? null : "location.noResults";
  } catch (error) {
    const reason = error instanceof GeocodeError ? error.reason : GeocodeFailure.FAILED;
    nextStatus = { [GeocodeFailure.TOO_SHORT]: "location.tooShort", [GeocodeFailure.BUSY]: "location.busy" }[reason] || "location.failed";
    if (!(error instanceof GeocodeError)) console.warn("[location] pencarian gagal:", error);
  }
  if (mine !== generation) return; // dialog sudah ditutup atau dibuka ulang

  searching = false;
  results = found;
  statusKey = nextStatus;
  renderLocationPicker();
  if (results.length) byId("locationResults").querySelector("button")?.focus();
}

function finish(value) {
  if (!resolvePick) return;
  const resolve = resolvePick;
  resolvePick = null;
  generation += 1;
  searching = false;
  const dialog = byId("locationDialog");
  if (dialog.open) dialog.close();
  resolve(value);
}
