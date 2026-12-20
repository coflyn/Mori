// Toast Notifications & Download Progress Toast UI

import { translations, t } from "../i18n/index.ts";
import { triggerHaptic } from "./device.ts";

export let currentLang = "en";
export function setUtilsState(state: { currentLang?: string }) {
  if (state.currentLang) currentLang = state.currentLang;
}

export function autoClearInputBox() {
  if (localStorage.getItem("mori_auto_clear_input") === "true") {
    const urlInput = document.getElementById("urlInput") as HTMLInputElement | null;
    const batchUrlInput = document.getElementById("batchUrlInput") as HTMLTextAreaElement | null;
    const clearBtn = document.getElementById("clearBtn");
    const pasteBtn = document.getElementById("pasteBtn");
    if (urlInput) {
      urlInput.value = "";
      urlInput.dispatchEvent(new Event("input"));
    }
    if (batchUrlInput) {
      batchUrlInput.value = "";
      batchUrlInput.dispatchEvent(new Event("input"));
    }
    if (clearBtn) clearBtn.classList.add("hidden");
    if (pasteBtn) pasteBtn.classList.remove("hidden", "compact-fab");
  }
}

export async function showToast(message: string) {
  console.log("[TOAST]", message);
  triggerHaptic("light");

  const existingToasts = document.querySelectorAll(".custom-toast");
  existingToasts.forEach((t) => t.remove());

  const toastEl = document.createElement("div");
  toastEl.className = "custom-toast";
  toastEl.textContent = message;
  document.body.appendChild(toastEl);
  // A freshly inserted node is not reliably announced, so mirror it into a fixed live region.
  const live = document.getElementById("toastLive");
  if (live) live.textContent = message;

  requestAnimationFrame(() => {
    toastEl.classList.add("show");
  });

  const durSec = parseInt(localStorage.getItem("mori_toast_dur") || "3", 10);
  const durMs = durSec * 1000;
  setTimeout(() => {
    toastEl.classList.remove("show");
    setTimeout(() => toastEl.remove(), 300);
  }, durMs);
}
