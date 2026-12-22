import { RIDING_SPEED_M_PER_MIN, ROUTE_DETOUR_FACTOR, WALKING_LIMIT_M, WALKING_SPEED_M_PER_MIN } from "../config.js";
import { formatDecimal, t } from "./i18n.js";

const EARTH_RADIUS_M = 6371000;
const METERS_PER_DEGREE_LAT = 111320;
const toRad = (deg) => (deg * Math.PI) / 180;

/** Jarak dua titik di permukaan bumi (rumus Haversine), dalam meter. */
export function haversineMeters(a, b) {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/** Geser titik sejauh dx meter ke timur dan dy meter ke utara. */
export function offsetCoordinate(center, dx, dy) {
  const metersPerDegreeLon = METERS_PER_DEGREE_LAT * Math.cos(toRad(center.lat));
  return {
    lat: center.lat + dy / METERS_PER_DEGREE_LAT,
    lon: center.lon + dx / metersPerDegreeLon,
  };
}

/** Jarak hasil hitung: "350 m" atau "1,2 km" (pemisah desimal mengikuti bahasa). */
export function formatDistance(meters) {
  if (meters < 1000) return `${Math.round(meters / 10) * 10} m`;
  return `${formatDecimal(Math.round(meters / 100) / 10)} km`;
}

/** Label pilihan radius: "500 m", "1 km", "1,5 km". */
export function formatRadius(meters) {
  if (meters < 1000) return `${meters} m`;
  return `${formatDecimal(meters / 1000)} km`;
}

/**
 * "± 8 menit jalan kaki", atau perkiraan naik motor untuk jarak jauh.
 * `meters` adalah jarak garis lurus; waktunya dihitung dari perkiraan panjang rute jalan.
 */
export function describeTravelTime(meters) {
  const routeMeters = meters * ROUTE_DETOUR_FACTOR;
  if (meters <= WALKING_LIMIT_M) {
    return t("travel.walk", { n: Math.max(1, Math.round(routeMeters / WALKING_SPEED_M_PER_MIN)) });
  }
  return t("travel.ride", { n: Math.max(1, Math.round(routeMeters / RIDING_SPEED_M_PER_MIN)) });
}
