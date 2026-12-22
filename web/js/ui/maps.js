/**
 * Link Google Maps untuk sebuah tempat.
 * Tempat asli: rute jalan kaki ke koordinatnya.
 * Tempat contoh: pencarian nama, karena koordinatnya rekaan.
 */
export function googleMapsUrl({ name, lat, lon, sample }) {
  if (sample) {
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(name)}`;
  }
  const destination = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${destination}&travelmode=walking`;
}
