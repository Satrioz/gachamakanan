// Dialog konfirmasi di tengah layar, pengganti confirm() bawaan browser
// (yang di HP muncul di atas layar dan tidak bisa diberi gaya).

import { byId } from "./dom.js";

/**
 * @param {{title: string, message: string, confirmLabel: string}} options
 * @returns {Promise<boolean>} true jika pengguna menekan tombol konfirmasi
 */
export function confirmDialog({ title, message, confirmLabel }) {
  const dialog = byId("confirmDialog");
  if (typeof dialog.showModal !== "function") {
    return Promise.resolve(window.confirm(`${title}\n\n${message}`)); // browser lama
  }

  byId("confirmTitle").textContent = title;
  byId("confirmMessage").textContent = message;
  byId("confirmOk").textContent = confirmLabel;

  // Jawaban dibaca dari tombol yang ditekan, bukan dari event "close":
  // event close dikirim tertunda, sehingga bisa tertangkap oleh dialog berikutnya.
  return new Promise((resolve) => {
    const listeners = new AbortController();
    const finish = (answer) => {
      listeners.abort();
      if (dialog.open) dialog.close();
      resolve(answer);
    };
    const { signal } = listeners;
    byId("confirmOk").addEventListener("click", (e) => { e.preventDefault(); finish(true); }, { signal });
    byId("confirmCancel").addEventListener("click", (e) => { e.preventDefault(); finish(false); }, { signal });
    dialog.addEventListener("cancel", (e) => { e.preventDefault(); finish(false); }, { signal }); // tombol Esc

    dialog.showModal();
    byId("confirmCancel").focus(); // tombol aman difokuskan lebih dulu
  });
}
