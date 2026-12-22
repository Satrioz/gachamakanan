// Layar album riwayat: progres koleksi, urutan, tab filter, dan grid kartu dengan stempel.

import { RARITIES, RARITY_ORDER } from "../config.js";
import { clearHistory, listHistory, readHistory, toggleVisited } from "../services/history.js";
import { AlbumSort, getAlbumSort, setAlbumSort } from "../services/settings.js";
import { t } from "../lib/i18n.js";
import { escapeHtml, timeAgo } from "../lib/text.js";
import { confirmDialog } from "./confirm.js";
import { byId, openExternal, showToast } from "./dom.js";
import { googleMapsUrl } from "./maps.js";
import { playStamp } from "./sound.js";

export const HistoryFilter = Object.freeze({ ALL: "all", VISITED: "visited", UNVISITED: "unvisited" });

const FILTER_TESTS = {
  [HistoryFilter.ALL]: () => true,
  [HistoryFilter.VISITED]: (e) => e.visited,
  [HistoryFilter.UNVISITED]: (e) => !e.visited,
};

const rarityOf = (entry) => (RARITIES[entry.best] ? entry.best : "common");
const rarityRank = (entry) => RARITIES[rarityOf(entry)].stars;

/** Urutan di dalam daftar. Untuk RARITY, kartu juga dikelompokkan per tingkat (lihat renderGroups). */
const SORTERS = {
  [AlbumSort.RECENT]: (a, b) => b.lastSeen - a.lastSeen,
  [AlbumSort.RARITY]: (a, b) => rarityRank(b) - rarityRank(a) || b.lastSeen - a.lastSeen,
  [AlbumSort.COUNT]: (a, b) => b.count - a.count || b.lastSeen - a.lastSeen,
};

const EMPTY_MESSAGES = {
  none: ["album.emptyTitle", "album.emptyText"],
  [HistoryFilter.VISITED]: ["album.emptyVisitedTitle", "album.emptyVisitedText"],
  [HistoryFilter.UNVISITED]: ["album.emptyUnvisitedTitle", "album.emptyUnvisitedText"],
};

let activeFilter = HistoryFilter.ALL;
let activeSort = getAlbumSort();
/** Id tempat di sekitar pengguna saat ini, untuk progres koleksi. Diisi oleh main.js. */
let nearbyIds = null;

export function setNearbyPlaces(places) {
  nearbyIds = places && places.length && !places[0].sample ? new Set(places.map((p) => p.id)) : null;
}

export function renderHistory() {
  const all = listHistory();
  const visible = all.filter(FILTER_TESTS[activeFilter]).sort(SORTERS[activeSort]);

  renderProgress(all);
  syncControls();

  byId("histList").innerHTML = activeSort === AlbumSort.RARITY
    ? renderGroups(visible)
    : `<ul class="album">${visible.map(renderCard).join("")}</ul>`;

  const empty = byId("histEmpty");
  empty.hidden = visible.length > 0;
  if (!visible.length) {
    const [title, text] = all.length ? EMPTY_MESSAGES[activeFilter] : EMPTY_MESSAGES.none;
    byId("emptyTitle").textContent = t(title);
    byId("emptyText").textContent = t(text);
  }

  byId("btnClearHist").disabled = all.length === 0;
}

function syncControls() {
  for (const tab of document.querySelectorAll("[data-filter]")) {
    tab.setAttribute("aria-selected", String(tab.dataset.filter === activeFilter));
  }
  for (const button of document.querySelectorAll("[data-sort]")) {
    button.setAttribute("aria-pressed", String(button.dataset.sort === activeSort));
  }
}

/** Kelompok per tingkat, dari yang paling langka. Tingkat tanpa kartu tidak ditampilkan. */
function renderGroups(entries) {
  return [...RARITY_ORDER].reverse().map((rarity) => {
    const group = entries.filter((e) => rarityOf(e) === rarity);
    if (!group.length) return "";
    return `
      <section class="album-group rarity-${rarity}" aria-label="${RARITIES[rarity].label}">
        <h3 class="album-group-title">${RARITIES[rarity].label} <small>${group.length}</small></h3>
        <ul class="album">${group.map(renderCard).join("")}</ul>
      </section>`;
  }).join("");
}

function renderProgress(all) {
  const visited = all.filter((e) => e.visited).length;
  const legendary = all.filter((e) => e.best === "legendary").length;
  const bar = byId("progressBar");

  if (nearbyIds) {
    const found = all.filter((e) => nearbyIds.has(e.id)).length;
    byId("progressText").textContent = t("album.progressNearby", { found, total: nearbyIds.size });
    byId("progressFill").style.width = `${Math.min(100, (found / nearbyIds.size) * 100)}%`;
    bar.hidden = false;
  } else {
    byId("progressText").textContent = t("album.progressAll", { n: all.length });
    bar.hidden = true;
  }
  byId("progressSub").textContent = t("album.progressSub", { visited, legendary });
}

function renderCard(entry) {
  const rarity = rarityOf(entry);
  const meta = [t("album.drawn", { n: entry.count }), timeAgo(entry.lastSeen)].join(" · ");
  const stamp = entry.visited ? `<div class="stamp album-stamp" aria-hidden="true">${t("album.stamp")}</div>` : "";

  return `
    <li class="album-card rarity-${rarity}" data-id="${escapeHtml(entry.id)}">
      ${stamp}
      <div class="album-tier">${RARITIES[rarity].label}</div>
      <div class="album-food">${escapeHtml(entry.food)}</div>
      <div class="album-place">${escapeHtml(entry.name)}${entry.sample ? `<span class="tag-sample">${t("tag.sample")}</span>` : ""}</div>
      <div class="album-meta">${meta}</div>
      <div class="album-actions">
        <button type="button" class="btn btn-sm btn-ghost btn-visit" data-action="visit" aria-pressed="${entry.visited}"
          aria-label="${t(entry.visited ? "album.visitUnmark" : "album.visitMark")}">${t("album.visit")}</button>
        <button type="button" class="btn btn-sm btn-ghost" data-action="maps">${t("album.maps")}</button>
      </div>
    </li>`;
}

async function askClearHistory() {
  const count = listHistory().length;
  if (!count) return;
  const confirmed = await confirmDialog({
    title: t("album.clearTitle"),
    message: t("album.clearMessage", { n: count }),
    confirmLabel: t("album.clearConfirm"),
  });
  if (!confirmed) return;
  clearHistory();
  renderHistory();
  showToast(t("album.toastCleared"));
}

/** Pasang event layar album. Dipanggil sekali saat app dimulai. */
export function bindHistoryView() {
  byId("histList").addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const id = button.closest(".album-card")?.dataset.id;
    const entry = id && readHistory()[id];
    if (!entry) return;

    if (button.dataset.action === "visit") {
      const visited = toggleVisited(id);
      if (visited) playStamp();
      showToast(t(visited ? "album.toastStamped" : "album.toastUnstamped"));
      renderHistory();
    } else if (button.dataset.action === "maps") {
      openExternal(googleMapsUrl(entry));
    }
  });

  for (const tab of document.querySelectorAll("[data-filter]")) {
    tab.addEventListener("click", () => {
      activeFilter = tab.dataset.filter;
      renderHistory();
    });
  }

  byId("sortOptions").addEventListener("click", (event) => {
    const sort = event.target.closest("[data-sort]")?.dataset.sort;
    if (!sort || sort === activeSort || !setAlbumSort(sort)) return;
    activeSort = sort;
    renderHistory();
  });

  byId("btnClearHist").addEventListener("click", askClearHistory);
}
