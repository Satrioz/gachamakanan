import { AMENITY_FOODS, CUISINE_FOODS, NAME_KEYWORD_RULES } from "../data/food-rules.js";
import { pickStable } from "../lib/text.js";

/**
 * Tebak satu nama menu untuk sebuah tempat.
 * Hasilnya stabil: tempat yang sama selalu mendapat menu yang sama.
 */
export function guessFood({ id, name, cuisine, amenity }) {
  for (const [pattern, foods] of NAME_KEYWORD_RULES) {
    if (pattern.test(name)) return pickStable(foods, id);
  }

  for (const raw of (cuisine || "").toLowerCase().split(/[;,]/)) {
    const key = raw.trim().replace(/\s+/g, "_");
    if (CUISINE_FOODS[key]) return pickStable(CUISINE_FOODS[key], id);
  }

  return pickStable(AMENITY_FOODS[amenity] || AMENITY_FOODS.restaurant, id);
}
