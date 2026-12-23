import { ANIMATION_MS } from "../config.js";

export const prefersReducedMotion =
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** Ambil elemen berdasarkan id; langsung gagal jika id salah ketik di HTML. */
export function byId(id) {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemen #${id} tidak ditemukan`);
  return el;
}

/** Tunggu animasi CSS. Dipersingkat jika pengguna memilih gerakan minimal. */
export function waitForAnimation(ms) {
  const duration = prefersReducedMotion ? Math.min(ms, ANIMATION_MS.reducedMotionCap) : ms;
  return new Promise((resolve) => setTimeout(resolve, duration));
}

/** Jalankan ulang animasi CSS dari awal pada elemen yang sama. */
export function restartAnimation(el, className) {
  el.classList.remove(className);
  void el.offsetWidth; // paksa reflow
  el.classList.add(className);
}

const SCREENS = ["start", "loading", "gacha", "history"];

export function showScreen(id) {
  for (const name of SCREENS) byId(name).classList.toggle("active", name === id);
  window.scrollTo(0, 0);
}

/**
 * Geser halaman seperlunya supaya bagian bawah elemen terlihat (misalnya tombol di bawah nota),
 * agar di HP orang tidak perlu menggulir sendiri. Tidak menggeser jika sudah terlihat.
 * Ukur elemen yang tidak sedang dianimasikan dengan transform, supaya posisinya akurat.
 */
export function scrollBottomIntoView(el, margin = 12) {
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  const delta = el.getBoundingClientRect().bottom + margin - viewportHeight;
  if (delta <= 1) return;
  window.scrollBy({ top: delta, behavior: prefersReducedMotion ? "auto" : "smooth" });
}

let toastTimer;
export function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), ANIMATION_MS.toast);
}

/** Buka URL di tab baru; jika diblokir pop-up blocker, buka di tab ini. */
export function openExternal(url) {
  // Jangan pakai fitur "noopener" di window.open: dengan itu window.open selalu mengembalikan null,
  // sehingga tab app ikut pindah ke Maps. Putuskan opener secara manual.
  const win = window.open(url, "_blank");
  if (win) win.opener = null;
  else window.location.href = url; // popup diblokir
}
