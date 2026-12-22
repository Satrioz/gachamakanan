// Logika gacha murni: tidak menyentuh DOM maupun localStorage.
// Semua masukan diberikan lewat argumen, jadi mudah diuji dan diubah.

import { RARITIES, RARITY_ORDER } from "../config.js";

// Alasan dikembalikan sebagai { key, lastSeen? }: kunci teks di data/strings-*.js.
// Tampilan yang menerjemahkannya, supaya nota ikut berganti saat bahasa diganti.

// Ukuran kolam ikut besar daftar tempat: dengan 100+ tempat, "5 terdekat" terlalu sempit
// dan hasilnya terasa itu-itu saja.
const poolSize = (total, share, min) => Math.max(min, Math.ceil(total * share));
const COMMON_SHARE = 0.25; // seperempat tempat terdekat
const COMMON_MIN = 6;
const REGULAR_POOL_SIZE = 5;
const REGULAR_CHANCE = 0.5; // Common tidak selalu ke langganan, supaya langganan tidak mendominasi
const EPIC_POOL_SIZE = 5;
const LEGENDARY_SHARE = 0.1; // sepersepuluh tempat terjauh
const LEGENDARY_MIN = 3;

/** Berapa hasil terakhir (lintas ronde, dari riwayat) yang dihindari bila masih ada pilihan lain. */
const RECENT_AVOID = 8;

const randomItem = (list, random) => list[Math.floor(random() * list.length)];
const byDistance = (a, b) => a.distance - b.distance;
const isFavorite = (entry) => Boolean(entry && (entry.visited || entry.chosen));

/** Undian tingkat kelangkaan berdasarkan `weight` di config. */
export function rollRarity(random = Math.random) {
  const roll = random() * 100;
  let cumulative = 0;
  for (const key of RARITY_ORDER) {
    cumulative += RARITIES[key].weight;
    if (roll < cumulative) return key;
  }
  return RARITY_ORDER[0];
}

/** Setiap strategi memilih tempat sesuai makna tingkat kelangkaannya. */
const STRATEGIES = {
  // Common: warung langganan terdekat.
  common(candidates, history, random) {
    const sorted = [...candidates].sort(byDistance);
    const regulars = sorted.filter((p) => isFavorite(history[p.id]));
    if (regulars.length && random() < REGULAR_CHANCE) {
      return {
        place: randomItem(regulars.slice(0, REGULAR_POOL_SIZE), random),
        reason: { key: "reason.common.regular" },
      };
    }
    return {
      place: randomItem(sorted.slice(0, poolSize(sorted.length, COMMON_SHARE, COMMON_MIN)), random),
      reason: { key: "reason.common.near" },
    };
  },

  // Rare: tempat yang belum pernah dicoba.
  rare(candidates, history, random) {
    const neverSeen = candidates.filter((p) => !history[p.id]);
    if (neverSeen.length) {
      return { place: randomItem(neverSeen, random), reason: { key: "reason.rare.new" } };
    }
    const notVisited = candidates.filter((p) => !history[p.id].visited);
    if (notVisited.length) {
      return { place: randomItem(notVisited, random), reason: { key: "reason.rare.notVisited" } };
    }
    return { place: randomItem(candidates, random), reason: { key: "reason.rare.random" } };
  },

  // Epic: favorit yang sudah lama tidak dicari.
  epic(candidates, history, random) {
    const oldestFirst = (a, b) => history[a.id].lastSeen - history[b.id].lastSeen;
    const favorites = candidates.filter((p) => isFavorite(history[p.id])).sort(oldestFirst);
    const seen = candidates.filter((p) => history[p.id]).sort(oldestFirst);
    const pool = favorites.length ? favorites : seen;

    if (!pool.length) {
      return { place: randomItem(candidates, random), reason: { key: "reason.epic.none" } };
    }
    const place = randomItem(pool.slice(0, EPIC_POOL_SIZE), random);
    const key = favorites.length ? "reason.epic.favorite" : "reason.epic.seen";
    return { place, reason: { key, lastSeen: history[place.id].lastSeen } };
  },

  // Legendary: menu spesial dari tempat paling jauh.
  legendary(candidates, _history, random) {
    const size = poolSize(candidates.length, LEGENDARY_SHARE, LEGENDARY_MIN);
    const farthest = [...candidates].sort(byDistance).slice(-size);
    return { place: randomItem(farthest, random), reason: { key: "reason.legendary" } };
  },
};

/**
 * Singkirkan tempat yang baru saja keluar (menurut lastSeen di riwayat), tapi sisakan
 * minimal separuh kandidat supaya setiap strategi tetap punya pilihan.
 */
export function withoutRecent(candidates, history) {
  const limit = Math.min(RECENT_AVOID, Math.floor(candidates.length / 2));
  if (limit < 1) return candidates;
  const recent = new Set(
    candidates
      .filter((p) => history[p.id])
      .sort((a, b) => history[b.id].lastSeen - history[a.id].lastSeen)
      .slice(0, limit)
      .map((p) => p.id),
  );
  return candidates.filter((p) => !recent.has(p.id));
}

/**
 * Pilih satu hasil gacha.
 * @param {object} options
 * @param {Array} options.places   tempat dengan properti `distance`
 * @param {object} options.history riwayat, dikunci dengan id tempat
 * @param {Set<string>} options.excludedIds tempat yang di-skip atau sedang tampil
 * @returns {{place, rarity, food, reason: {key: string, lastSeen?: number}, poolReset: boolean}}
 */
export function drawGacha({ places, history, excludedIds, random = Math.random }) {
  let candidates = places.filter((p) => !excludedIds.has(p.id));
  const poolReset = candidates.length === 0;
  if (poolReset) candidates = places;

  const rarity = rollRarity(random);
  const { place, reason } = STRATEGIES[rarity](withoutRecent(candidates, history), history, random);

  let food = place.food;
  if (rarity === "legendary" && !/spesial/i.test(food)) food = `${food} Spesial`;

  return { place, rarity, food, reason, poolReset };
}
