// Titik masuk app: menyimpan state sesi dan menghubungkan tombol ke aksi.
// Logika gacha ada di game/, akses data di services/, tampilan di ui/.

import { CHANGE_QUOTA, FALLBACK_LOCATION, RADIUS_OPTIONS_M } from "./config.js";
import { drawGacha } from "./game/gacha.js";
import { formatRadius } from "./lib/geo.js";
import { LANGUAGES, getLanguage, onLanguageChange, setLanguage, t } from "./lib/i18n.js";
import { timeAgo } from "./lib/text.js";
import {
  countHistory, onHistoryChange, readHistory, recordDraw, totalDraws, updateEntry,
} from "./services/history.js";
import { requestLocation } from "./services/location.js";
import { LoadStatus, loadPlaces } from "./services/places.js";
import {
  getManualLocation, getRadius, getSavedLanguage, getSoundEnabled, getTutorialSeen, saveLanguage, setManualLocation,
  setRadius, setSoundEnabled, setTutorialSeen,
} from "./services/settings.js";
import { byId, openExternal, scrollBottomIntoView, showScreen, showToast } from "./ui/dom.js";
import { applyStaticTranslations } from "./ui/i18n-dom.js";
import { bindHistoryView, renderHistory, setNearbyPlaces } from "./ui/history-view.js";
import { startQuips, stopQuips } from "./ui/loading-quips.js";
import { USE_DEVICE_LOCATION, bindLocationPicker, pickLocation, renderLocationPicker } from "./ui/location-picker.js";
import { googleMapsUrl } from "./ui/maps.js";
import { playTest, setSoundOn } from "./ui/sound.js";
import { bindTutorial, openTutorial, renderTutorial } from "./ui/tutorial.js";
import {
  clearTable, isResultShown, refreshNota, resetTable, revealNota, shakeCover,
} from "./ui/table.js";

/** State satu sesi. Riwayat dan preferensi permanen ada di services/. */
const session = {
  center: null,
  usingFallbackLocation: false,
  locationLabel: null, // nama lokasi pilihan sendiri; null jika memakai lokasi perangkat atau lokasi contoh
  radius: getRadius(),
  loadStatus: null,
  staleSince: null, // waktu data lama diambil, jika semua sumber gagal dan yang dipakai data tersimpan
  places: [],
  skippedIds: new Set(),
  current: null,
  changesLeft: CHANGE_QUOTA, // jatah Reroll + Skip di ronde ini
  busy: false,
  loaded: false,
  historyReturnTo: "start",
  loadingDetail: null, // {key, params} teks kecil di layar memuat, supaya bisa diterjemahkan ulang
};

/* ---------- Memuat data ---------- */

/**
 * Minta lokasi lalu muat tempat makan. Dipakai oleh "Mulai Gacha" dan "Cari ulang".
 * refresh: lewati cache perangkat, supaya "Cari ulang" benar-benar mengambil data baru.
 */
async function startSession({ refresh = false } = {}) {
  if (session.busy) return;
  session.busy = true;

  // "Cari ulang" saat memakai lokasi contoh: pakai lokasi yang sama, jangan tanya GPS dan buka
  // dialog pilih lokasi lagi. Untuk mencoba lokasi perangkat lagi, pengguna memakai tombol Ubah.
  const keepFallback = refresh && session.usingFallbackLocation && session.center;
  if (!keepFallback) {
    const { center, label, fallback } = await resolveCenter();
    Object.assign(session, { center, locationLabel: label, usingFallbackLocation: fallback });
  }

  showLoading(null);
  await loadPlacesIntoSession({ refresh });
}

/**
 * Titik pusat pencarian: lokasi pilihan sendiri jika ada, lalu lokasi perangkat.
 * Jika lokasi perangkat gagal (PC tanpa GPS, izin ditolak), pengguna ditawari memilih
 * lokasinya sendiri; jika dibatalkan, dipakai lokasi contoh.
 */
async function resolveCenter() {
  const manual = getManualLocation();
  if (manual) return { center: { lat: manual.lat, lon: manual.lon }, label: manual.label, fallback: false };

  showLoading("loading.permission");
  const device = await requestLocation();
  if (device) return { center: device, label: null, fallback: false };

  stopQuips();
  const picked = await pickLocation({ gpsFailed: true });
  if (picked && picked !== USE_DEVICE_LOCATION) {
    setManualLocation(picked);
    renderLocationRow();
    return { center: { lat: picked.lat, lon: picked.lon }, label: picked.label, fallback: false };
  }
  return { center: { lat: FALLBACK_LOCATION.lat, lon: FALLBACK_LOCATION.lon }, label: null, fallback: true };
}

/** Buka dialog pilih lokasi dari layar awal atau layar gacha. */
async function changeLocation() {
  if (session.busy) return;
  // Tombol "Pakai lokasi perangkat" muncul jika sedang memakai lokasi pilihan atau lokasi contoh.
  const picked = await pickLocation({ hasManual: Boolean(getManualLocation()) || session.usingFallbackLocation });
  if (!picked) return;

  if (picked === USE_DEVICE_LOCATION) {
    setManualLocation(null);
    showToast(t("toast.locationDevice"));
  } else {
    setManualLocation(picked);
    showToast(t("toast.locationSet", { label: picked.label }));
  }
  renderLocationRow();
  // Di layar gacha, langsung muat tempat di lokasi baru. Di layar awal, tunggu "Mulai Gacha".
  if (session.loaded) startSession();
}

function renderLocationRow() {
  byId("startLocationLabel").textContent = getManualLocation()?.label || t("location.device");
}

/** Muat ulang tempat makan di lokasi yang sama, misalnya setelah radius diganti. */
async function reloadPlaces() {
  if (session.busy || !session.center) return;
  session.busy = true;
  showLoading(null);
  await loadPlacesIntoSession();
}

function showLoading(detailKey) {
  setLoadingDetail(detailKey);
  startQuips();
  showScreen("loading");
}

async function loadPlacesIntoSession({ refresh = false } = {}) {
  setLoadingDetail("loading.searching");

  const { places, status, staleSince } = await loadPlaces(session.center, session.radius, setLoadingDetail, { refresh });
  stopQuips();

  Object.assign(session, { places, loadStatus: status, staleSince, loaded: true, busy: false });
  setNearbyPlaces(places);
  startRound();
  renderSessionInfo();
  showScreen("gacha");
}

/** Simpan kunci teks (bukan teksnya) supaya bisa digambar ulang saat bahasa diganti. */
function setLoadingDetail(key) {
  session.loadingDetail = key;
  renderLoadingDetail();
}

function renderLoadingDetail() {
  const key = session.loadingDetail;
  let text = "";
  if (key === "loading.searching") {
    const where = t(session.usingFallbackLocation ? "loading.whereSample" : "loading.whereHere");
    text = t(key, { radius: formatRadius(session.radius), where });
  } else if (key) {
    text = t(key);
  }
  byId("loadingSub").textContent = text;
}

function renderSessionInfo() {
  const radiusText = formatRadius(session.radius);
  const isSampleData = session.loadStatus !== LoadStatus.OK;
  const canWiden = session.radius < Math.max(...RADIUS_OPTIONS_M);

  byId("poolInfo").textContent =
    t("pool.count", { n: session.places.length }) + (isSampleData ? t("pool.sampleSuffix") : "");
  // Lokasi yang benar-benar dipakai sesi ini (bisa lokasi contoh), bukan sekadar preferensi tersimpan.
  byId("gachaLocationLabel").textContent = session.usingFallbackLocation
    ? t("location.sampleChip", { label: FALLBACK_LOCATION.label })
    : session.locationLabel || t("location.device");

  // Teks pemberitahuan berasal dari kamus app sendiri (bukan data luar), jadi aman untuk innerHTML.
  const notices = [];
  if (session.usingFallbackLocation) notices.push(t("notice.location"));
  if (session.loadStatus === LoadStatus.EMPTY) {
    notices.push(t("notice.empty", { radius: radiusText }) + (canWiden ? t("notice.widen") : ""));
  } else if (session.loadStatus === LoadStatus.FAILED) {
    notices.push(t("notice.failed"));
  }
  if (session.staleSince) notices.push(t("notice.stale", { ago: timeAgo(session.staleSince) }));
  const notice = byId("notice");
  notice.innerHTML = notices.join("<br>");
  notice.hidden = notices.length === 0;

  renderRadiusPicker();
}

/* ---------- Jarak maksimal ---------- */

/** Pemilih jarak ada di layar awal dan layar gacha; keduanya digambar dari data yang sama. */
function renderRadiusPicker() {
  const html = RADIUS_OPTIONS_M.map((radius) => `
    <button type="button" data-radius="${radius}" aria-pressed="${radius === session.radius}">
      ${formatRadius(radius)}
    </button>`).join("");
  for (const picker of document.querySelectorAll("[data-radius-picker]")) picker.innerHTML = html;
}

function changeRadius(radius) {
  if (session.busy || radius === session.radius || !setRadius(radius)) return;
  session.radius = radius;
  renderRadiusPicker();
  if (session.loaded) reloadPlaces();
}

/* ---------- Ronde dan jatah ganti ---------- */

/** Ronde baru: tudung tertutup, jatah ganti penuh, daftar skip dikosongkan. */
function startRound() {
  session.current = null;
  session.skippedIds = new Set();
  session.changesLeft = CHANGE_QUOTA;
  resetTable();
  showGachaControls(true);
  renderChangeQuota();
}

function renderChangeQuota() {
  const left = session.changesLeft;
  byId("changeRow").hidden = left === 0;
  byId("changeOut").hidden = left > 0;
  byId("btnReroll").textContent = t("btn.reroll", { n: left });
  byId("btnSkip").textContent = t("btn.skip", { n: left });
  byId("newRoundNote").textContent = t("change.newRoundNote", { n: CHANGE_QUOTA });
  byId("changeHint").textContent = left > 0 ? t("change.hint", { n: left }) : "";
}

/** Pakai satu jatah ganti. Mengembalikan false jika jatah sudah habis. */
function spendChange() {
  if (session.changesLeft <= 0) return false;
  session.changesLeft -= 1;
  renderChangeQuota();
  return true;
}

async function newRound() {
  if (session.busy) return;
  session.busy = true;
  await clearTable();
  startRound();
  session.busy = false;
  showToast(t("toast.newRound", { n: CHANGE_QUOTA }));
  scrollBottomIntoView(byId("table"));
  byId("btnGacha").focus({ preventScroll: true });
}

/* ---------- Aksi gacha ---------- */

function showGachaControls(visible) {
  byId("gachaControls").hidden = !visible;
  byId("btnGacha").disabled = !visible;
}

async function runGacha() {
  if (session.busy || !session.places.length) return;
  session.busy = true;
  showGachaControls(false);

  if (isResultShown()) await clearTable();

  const excludedIds = new Set(session.skippedIds);
  if (session.current) excludedIds.add(session.current.place.id);

  const draw = drawGacha({ places: session.places, history: readHistory(), excludedIds });
  if (draw.poolReset) {
    session.skippedIds.clear();
    showToast(t("toast.poolReset"));
  }

  await shakeCover(draw.rarity);
  session.current = draw;
  recordDraw(draw);
  await revealNota(draw, totalDraws());

  session.busy = false;
  if (draw.rarity === "legendary") showToast(t("toast.legendary"));
  else if (session.changesLeft === 0) showToast(t("toast.lastNota"));
}

function reroll() {
  if (session.busy || !session.current) return;
  if (!spendChange()) return;
  runGacha();
}

async function skipCurrent() {
  if (session.busy || !session.current) return;
  if (!spendChange()) return;
  session.busy = true;
  const { place } = session.current;
  session.skippedIds.add(place.id);
  session.current = null;

  await clearTable();
  showGachaControls(true);
  session.busy = false;

  showToast(session.changesLeft === 0 ? t("toast.lastSkip") : t("toast.skipped", { name: place.name }));
  scrollBottomIntoView(byId("table"));
  byId("btnGacha").focus({ preventScroll: true });
}

function goToCurrent() {
  if (!session.current) return;
  const { place } = session.current;
  updateEntry(place.id, { chosen: true, chosenAt: Date.now() });
  openExternal(googleMapsUrl(place, routeOrigin()));
  showToast(t("toast.gas"));
}

/** Titik awal rute: hanya jika pencarian tidak berpusat di lokasi perangkat. */
function routeOrigin() {
  const notDevice = session.locationLabel || session.usingFallbackLocation;
  return notDevice ? session.center : null;
}

/* ---------- Navigasi ---------- */

function openHistory(returnTo) {
  session.historyReturnTo = returnTo;
  renderHistory();
  showScreen("history");
}

function leaveHistory() {
  if (session.historyReturnTo === "gacha" && session.loaded) showScreen("gacha");
  else showScreen("start");
}

function goToGacha() {
  if (session.loaded) showScreen("gacha");
  else startSession();
}

function updateHistoryBadge() {
  byId("histCount").textContent = countHistory();
}

/* ---------- Pengaturan: bahasa dan suara ---------- */

function renderSettings() {
  byId("langOptions").innerHTML = LANGUAGES.map(({ code, label }) => `
    <button type="button" data-lang="${code}" lang="${code}" aria-pressed="${code === getLanguage()}">${label}</button>`).join("");
  const soundOn = getSoundEnabled();
  for (const button of document.querySelectorAll("[data-sound]")) {
    button.setAttribute("aria-pressed", String((button.dataset.sound === "on") === soundOn));
  }
  byId("btnSoundTest").disabled = !soundOn;
}

function openSettings() {
  renderSettings();
  const dialog = byId("settingsDialog");
  if (typeof dialog.showModal === "function") dialog.showModal();
  else dialog.setAttribute("open", "");
}

function changeLanguage(code) {
  if (setLanguage(code)) saveLanguage(code);
}

function changeSound(on) {
  setSoundEnabled(on);
  setSoundOn(on);
  renderSettings();
  if (on) playTest();
}

/** Gambar ulang semua teks yang dibuat dari JS setelah bahasa berganti. */
function rerenderForLanguage() {
  applyStaticTranslations();
  renderSettings();
  renderRadiusPicker();
  renderChangeQuota();
  renderLoadingDetail();
  renderLocationRow();
  renderLocationPicker();
  renderTutorial();
  if (session.loaded) renderSessionInfo();
  refreshNota();
  renderHistory();
}

/* ---------- Event ---------- */

function bindEvents() {
  byId("btnStart").addEventListener("click", () => startSession());
  byId("btnRefresh").addEventListener("click", () => startSession({ refresh: true }));
  byId("btnGacha").addEventListener("click", runGacha);
  byId("btnGas").addEventListener("click", goToCurrent);
  byId("btnReroll").addEventListener("click", reroll);
  byId("btnSkip").addEventListener("click", skipCurrent);
  byId("btnNewRound").addEventListener("click", newRound);
  byId("btnStartHistory").addEventListener("click", () => openHistory("start"));
  byId("btnToHistory").addEventListener("click", () => openHistory("gacha"));
  byId("btnHistBack").addEventListener("click", leaveHistory);
  byId("btnEmptyGacha").addEventListener("click", goToGacha);
  byId("btnStartLocation").addEventListener("click", changeLocation);
  byId("btnChangeLocation").addEventListener("click", changeLocation);
  bindLocationPicker();

  for (const picker of document.querySelectorAll("[data-radius-picker]")) {
    picker.addEventListener("click", (event) => {
      const radius = Number(event.target.closest("[data-radius]")?.dataset.radius);
      if (radius) changeRadius(radius);
    });
  }

  for (const button of document.querySelectorAll("[data-open-settings]")) {
    button.addEventListener("click", openSettings);
  }
  byId("langOptions").addEventListener("click", (event) => {
    const code = event.target.closest("[data-lang]")?.dataset.lang;
    if (code) changeLanguage(code);
  });
  byId("soundOptions").addEventListener("click", (event) => {
    const choice = event.target.closest("[data-sound]")?.dataset.sound;
    if (choice) changeSound(choice === "on");
  });
  byId("btnSoundTest").addEventListener("click", playTest);
  byId("btnOpenTutorial").addEventListener("click", () => {
    byId("settingsDialog").close();
    openTutorial();
  });
  bindTutorial();

  bindHistoryView();
  onHistoryChange(updateHistoryBadge);
  onLanguageChange(rerenderForLanguage);
}

// Preferensi dipasang sebelum apa pun digambar, supaya tidak berkedip dari bahasa default.
setLanguage(getSavedLanguage());
setSoundOn(getSoundEnabled());
applyStaticTranslations();

bindEvents();
renderLocationRow();
renderRadiusPicker();
renderChangeQuota();
updateHistoryBadge();
resetTable();

// Tutorial untuk pengguna baru. Pengguna yang sudah pernah gacha tidak diganggu.
if (!getTutorialSeen()) {
  if (totalDraws() > 0) setTutorialSeen();
  else openTutorial(setTutorialSeen);
}
