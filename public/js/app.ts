// app.js — entry point: boot, guide, nav, hardware back
import { translations } from "./i18n/index.ts";
import {
  triggerHaptic,
  showToast,
  stopAllMedia,
  pauseAllMedia,
  cleanupOrphanedTempFiles,
  App,
} from "./utils/index.ts";

import { setUIState, renderHistory, updateSliderUI } from "./ui.ts";
import { restoreDownloads } from "./ui/nativeDownload.ts";
import { hideModal, hideConfirm } from "./modules/modals.ts";
import { initAuthListeners, verifyLock } from "./modules/authManager.ts";
import {
  autoClearOldHistory,
  autoClearOldCache,
  onHistoryItemClick,
  onHistoryDeleteClick,
  refreshAllVideoThumbnails,
} from "./modules/history.ts";
import { handlePasteFromClipboard } from "./modules/intents.ts";
import {
  APP_VERSION,
  currentLang,
  isEditingHistory,
  isBatchMode,
  setBatchMode,
  batchToggleBtn,
  batchCloseBtn,
  batchModalOverlay,
  batchUrlInput,
  urlInput,
  inputWrapper,
  downloadBtn,
  clearBtn,
  pasteBtn,
  isHistoryUnlocked,
  isSettingsUnlocked,
  isGalleryUnlocked,
  setHistoryUnlocked,
  setSettingsUnlocked,
  setGalleryUnlocked,
  setCurrentSlideIndex,
  slideData,
  currentSlideIndex,
  slidePrevBtn,
  slideNextBtn,
  guideOverlay,
  hideGuideCheckbox,
  closeGuideBtn,
  guideToSettingsBtn,
  settingsMainMenu,
  settingsSubPages,
  openExternalUrl,
} from "./modules/core.ts";

// imports for side effects (settings UI, history, modals, update, intents, download)
import "./modules/settings.ts";
import "./modules/history.ts";
import "./modules/modals.ts";
import "./modules/update.ts";
import "./modules/intents.ts";
import "./modules/download.ts";
import "./ui/downloadBubble.ts";
import { initBgAnimation } from "./modules/bgAnimation.ts";
import { refreshGalleryPage } from "./modules/gallery.ts";
import {
  initTools,
  isInsideToolSubView,
  closeCurrentToolSubView,
  clearToolsTempCache,
} from "./modules/tools/index.ts";

initBgAnimation();
initTools();

if (batchToggleBtn) {
  batchToggleBtn.addEventListener("click", () => {
    setBatchMode(!isBatchMode);
    const lang = translations[currentLang as keyof typeof translations];
    if (isBatchMode) {
      batchToggleBtn!.classList.add("active");
      inputWrapper?.classList.add("batch-active");
      urlInput.classList.add("hidden");
      batchUrlInput.classList.remove("hidden");
      downloadBtn.textContent = lang["btn-analyze-batch"] || "Analyze batch";
      const isEmpty = batchUrlInput ? batchUrlInput.value === "" : true;
      clearBtn!.classList.toggle("hidden", isEmpty);
      pasteBtn!.classList.remove("hidden");
      pasteBtn!.classList.toggle("compact-fab", !isEmpty);
    } else {
      batchToggleBtn!.classList.remove("active");
      inputWrapper?.classList.remove("batch-active");
      urlInput.classList.remove("hidden");
      batchUrlInput.classList.add("hidden");
      downloadBtn.textContent = lang["btn-analyze"] || "Analyze";
      const isEmpty = urlInput.value === "";
      clearBtn!.classList.toggle("hidden", isEmpty);
      pasteBtn!.classList.remove("hidden");
      pasteBtn!.classList.toggle("compact-fab", !isEmpty);
    }
  });
}

if (batchCloseBtn) {
  batchCloseBtn.addEventListener("click", () => {
    batchModalOverlay?.classList.add("hidden");
  });
}

const appVersionVal = document.querySelector("#checkUpdateBtn .info-val");
if (appVersionVal) appVersionVal.textContent = " " + APP_VERSION;

function initUserGuide() {
  const isHidden = localStorage.getItem("mori_hide_guide") === "true";
  if (!isHidden) {
    guideOverlay?.classList.remove("hidden");
  }
}

closeGuideBtn?.addEventListener("click", () => {
  if (hideGuideCheckbox?.checked) {
    localStorage.setItem("mori_hide_guide", "true");
  }
  guideOverlay?.classList.add("hidden");
});

guideToSettingsBtn?.addEventListener("click", () => {
  if (hideGuideCheckbox?.checked) {
    localStorage.setItem("mori_hide_guide", "true");
  }
  guideOverlay?.classList.add("hidden");
  switchPage("settings");
});

document.getElementById("guideWaChannelBtn")?.addEventListener("click", () => {
  openExternalUrl("https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A");
});

document.getElementById("guideDiscordBtn")?.addEventListener("click", () => {
  openExternalUrl("https://discord.gg/7e4zUg7z8x");
});

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initUserGuide);
} else {
  initUserGuide();
}

// Prevent native long-press context menu and text selection toolbar on non-inputs
document.addEventListener("contextmenu", (e) => {
  const isInput =
    (e.target as HTMLElement).tagName === "INPUT" ||
    (e.target as HTMLElement).tagName === "TEXTAREA" ||
    (e.target as HTMLElement).isContentEditable ||
    (e.target as Element).closest(".selectable");
  if (!isInput) {
    e.preventDefault();
  }
});

document.addEventListener("click", (e) => {
  document
    .querySelectorAll(".dropdown-menu")
    .forEach((m) => m.classList.add("hidden"));

  const interactive = (e.target as Element).closest(
    "button, .nav-item, .settings-item, .toggle-switch, .dropdown-item, .paste-btn, .clear-btn, .chip",
  );
  if (interactive) {
    triggerHaptic("medium");
  }
});

// Div controls with an ARIA role need the keys a native button gets.
document.addEventListener("keydown", (e) => {
  const el = e.target as HTMLElement;
  if (!el.matches?.('[role="button"], [role="option"], [role="combobox"]')) return;
  if (el.matches("button, a, input, textarea, select")) return;
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    el.click();
    // The option's menu closes on select, so keep focus on its select box.
    if (el.getAttribute("role") === "option") el.closest<HTMLElement>('[role="combobox"]')?.focus();
  } else if (e.key === "Escape") {
    const box = el.closest<HTMLElement>('[role="combobox"]');
    const menu = box?.querySelector('[role="listbox"]');
    if (box && menu && !menu.classList.contains("hidden")) {
      e.preventDefault();
      box.click();
      box.focus();
    }
  }
});

// Menus open by toggling "hidden"; screen readers learn that only from aria-expanded/aria-selected.
const syncListbox = (menu: Element) => {
  const box = menu.closest('[role="combobox"]');
  if (!box) return;
  const open = !menu.classList.contains("hidden");
  box.setAttribute("aria-expanded", String(open));
  if (!open) return;
  // The last aria-labelledby id is the element showing the current value.
  const valueId = box.getAttribute("aria-labelledby")?.split(" ").pop();
  const current = valueId ? document.getElementById(valueId)?.textContent?.trim() : "";
  menu.querySelectorAll('[role="option"]').forEach((o) => {
    o.setAttribute("aria-selected", String(o.classList.contains("active") || o.textContent?.trim() === current));
  });
};
const listboxObserver = new MutationObserver((records) => records.forEach((r) => syncListbox(r.target as Element)));
document.querySelectorAll('[role="listbox"]').forEach((menu) => {
  syncListbox(menu);
  listboxObserver.observe(menu, { attributes: true, attributeFilter: ["class"] });
});

// Escape goes through each dialog's own close button so its cleanup still runs.
const DIALOG_CLOSE: Record<string, string> = {
  modalOverlay: "closeModal",
  infoOverlay: "closeInfoModal",
  guideOverlay: "closeGuideBtn",
  confirmOverlay: "cancelConfirmBtn",
  pinModalOverlay: "pinCancelBtn",
  batchModalOverlay: "batchCloseBtn",
};
const isShown = (el: HTMLElement) => !el.classList.contains("hidden") && el.getClientRects().length > 0;
const topDialog = () =>
  Object.keys(DIALOG_CLOSE)
    .map((id) => document.getElementById(id))
    .filter((el): el is HTMLElement => !!el && isShown(el))
    .pop();
const focusablesIn = (root: HTMLElement) =>
  [...root.querySelectorAll<HTMLElement>(
    'button, a[href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
  )].filter((el) => !(el as HTMLButtonElement).disabled && el.getClientRects().length > 0);

document.addEventListener("keydown", (e) => {
  const dialog = topDialog();
  if (!dialog) return;
  if (e.key === "Escape") {
    // An open select inside the dialog closes first.
    const box = document.activeElement?.closest('[role="combobox"]');
    if (box?.getAttribute("aria-expanded") === "true") return;
    e.preventDefault();
    document.getElementById(DIALOG_CLOSE[dialog.id])?.click();
  } else if (e.key === "Tab") {
    const items = focusablesIn(dialog);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    if (!active || !items.includes(active)) {
      e.preventDefault();
      (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && active === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  }
});

// Move focus into a dialog when it opens and give it back when it closes.
const dialogOpener = new Map<HTMLElement, HTMLElement | null>();
const syncDialogFocus = (overlay: HTMLElement) => {
  const shown = isShown(overlay);
  if (shown && !dialogOpener.has(overlay)) {
    dialogOpener.set(overlay, document.activeElement as HTMLElement | null);
    // Focus the dialog box itself; focusing a text field would pop up the phone keyboard.
    const box = overlay.querySelector<HTMLElement>('[role="dialog"]');
    if (box) {
      box.tabIndex = -1;
      box.focus({ preventScroll: true });
    }
  } else if (!shown && dialogOpener.has(overlay)) {
    const opener = dialogOpener.get(overlay);
    dialogOpener.delete(overlay);
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  }
};
const dialogObserver = new MutationObserver((records) =>
  records.forEach((r) => syncDialogFocus(r.target as HTMLElement)),
);
Object.keys(DIALOG_CLOSE).forEach((id) => {
  const el = document.getElementById(id);
  if (!el) return;
  dialogObserver.observe(el, { attributes: true, attributeFilter: ["class", "style"] });
  syncDialogFocus(el);
});

slidePrevBtn?.addEventListener("click", () => {
  if (currentSlideIndex > 0) {
    setCurrentSlideIndex(currentSlideIndex - 1);
    setUIState({ currentSlideIndex });
    updateSliderUI();
  }
});

slideNextBtn?.addEventListener("click", () => {
  const sliderItems = slideData.filter((dl) => !dl.isMirror);
  if (currentSlideIndex < sliderItems.length - 1) {
    setCurrentSlideIndex(currentSlideIndex + 1);
    setUIState({ currentSlideIndex });
    updateSliderUI();
  }
});

autoClearOldHistory();
autoClearOldCache();
cleanupOrphanedTempFiles();
restoreDownloads();
initAuthListeners(currentLang);
setUIState({ currentLang, isEditingHistory });
renderHistory(onHistoryItemClick, onHistoryDeleteClick);

function refreshHistoryIfVisible() {
  const historyPage = document.getElementById("historyPage");
  if (historyPage && !historyPage.classList.contains("hidden")) {
    renderHistory(onHistoryItemClick, onHistoryDeleteClick);
  }
}
window.addEventListener("mori_download_started", refreshHistoryIfVisible);
window.addEventListener("mori_download_ended", refreshHistoryIfVisible);
window.addEventListener("mori_download_cancelled", refreshHistoryIfVisible);

const pages = ["home", "gallery", "tools", "history", "settings"];

// Leave a locked page when the app goes to background
window.addEventListener("mori_auto_locked", () => {
  if (!getLockedPages().includes(document.body.dataset.page as string)) return;
  const galleryViewer = document.querySelector<HTMLElement & { _close?: () => void }>(".gallery-viewer");
  if (galleryViewer) {
    if (typeof galleryViewer._close === "function") galleryViewer._close();
    else galleryViewer.remove();
  }
  const confirmOverlay = document.getElementById("confirmOverlay");
  if (confirmOverlay && !confirmOverlay.classList.contains("hidden")) hideConfirm();
  switchPage("home");
});

function getLockedPages() {
  const isPrivacyOn = localStorage.getItem("mori_privacy_lock") === "true";
  const lockType = localStorage.getItem("mori_lock_type") || "none";
  if (!isPrivacyOn || lockType === "none") return [];
  const lockScope = localStorage.getItem("mori_lock_scope") || "both";
  const locked = ["settings"];
  if (lockScope === "both" || lockScope === "gallery") locked.push("gallery");
  if (lockScope === "both" || lockScope === "history") locked.push("history");
  return locked;
}

async function switchPage(pageId: string) {
  const lockedPages = getLockedPages();

  if (pageId === "gallery" && !isGalleryUnlocked) {
    if (lockedPages.includes("gallery")) {
      const verified = await verifyLock("label-biometric-reason", currentLang);
      if (verified) {
        setGalleryUnlocked(true);
      } else {
        return;
      }
    } else {
      setGalleryUnlocked(true);
    }
  }

  if (pageId === "history") {
    document.body?.classList.remove("has-unread-history");
    localStorage.setItem("mori_unread_history", "false");
  }

  if (pageId === "history" && !isHistoryUnlocked) {
    if (lockedPages.includes("history")) {
      const verified = await verifyLock("label-biometric-reason", currentLang);
      if (verified) {
        setHistoryUnlocked(true);
      } else {
        return;
      }
    } else {
      setHistoryUnlocked(true);
    }
  }

  if (pageId === "settings" && !isSettingsUnlocked) {
    if (lockedPages.includes("settings")) {
      const verified = await verifyLock("label-biometric-reason", currentLang);
      if (verified) {
        setSettingsUnlocked(true);
      } else {
        return;
      }
    } else {
      setSettingsUnlocked(true);
    }
  }

  const currentNavItems = document.querySelectorAll(".nav-item");
  const item = Array.from(currentNavItems).find(
    (i) => i.getAttribute("data-page") === pageId,
  );
  if (!item) return;

  const targetPageId = pageId + "Page";
  currentNavItems.forEach((i) => i.classList.remove("active"));
  item.classList.add("active");

  document
    .querySelectorAll(".page-content")
    .forEach((page) => page.classList.add("hidden"));
  pauseAllMedia(document);

  const modalOverlay = document.getElementById("modalOverlay");
  if (modalOverlay && !modalOverlay.classList.contains("hidden")) {
    const modalSlidesWrapper = document.getElementById("modalSlidesWrapper");
    if (modalSlidesWrapper) {
      stopAllMedia(modalSlidesWrapper);
      modalSlidesWrapper.innerHTML = "";
    }
    modalOverlay.classList.add("hidden");
    modalOverlay.style.display = "none";
  }

  const targetPage = document.getElementById(targetPageId);
  if (targetPage) targetPage.classList.remove("hidden");
  if (pageId !== "history" && isEditingHistory) {
    setUIState({ isEditingHistory: false });
  }
  document.body.dataset.page = pageId;

  // Reset settings to main menu when entering settings page
  if (pageId === "settings") {
    settingsSubPages?.forEach((p) => p.classList.add("hidden"));
    if (settingsMainMenu) settingsMainMenu.classList.remove("hidden");
  }

  if (pageId === "history") {
    if (typeof window.checkAndMergePendingHistory === "function") {
      window.checkAndMergePendingHistory();
    } else {
      renderHistory(onHistoryItemClick, onHistoryDeleteClick);
    }
  }

  if (pageId === "gallery") {
    refreshGalleryPage();
  }

  if (pageId === "tools") {
    if (!isInsideToolSubView()) {
      closeCurrentToolSubView();
    }
  } else if (localStorage.getItem("mori_tools_auto_clean") !== "false") {
    clearToolsTempCache();
  }
}

setTimeout(refreshAllVideoThumbnails, 5000);

document.body.dataset.page = "home";
// Header shortcuts and back buttons go through the nav item, so its page logic runs.
document.querySelectorAll<HTMLElement>("[data-goto]").forEach((el) =>
  el.addEventListener("click", () =>
    document.querySelector<HTMLElement>(`.nav-item[data-page="${el.dataset.goto}"]`)?.click(),
  ),
);
document.addEventListener("click", (e) => {
  const dropupBtn = document.getElementById("navDropupBtn");
  const dropupMenu = document.getElementById("navDropupMenu");
  if (dropupBtn && dropupMenu) {
    if ((e.target as Element).closest("#navDropupBtn")) {
      e.stopPropagation();
      document.getElementById("downloadBubbleDropup")?.classList.remove("open");
      dropupMenu.classList.toggle("hidden");
      return;
    }
    const jumpBtn = (e.target as Element).closest(".mori-dropup-item");
    if (jumpBtn) {
      e.stopPropagation();
      const pageId = jumpBtn.getAttribute("data-jump");
      dropupMenu.classList.add("hidden");
      if (pageId === "bubble") {
        document.getElementById("downloadBubbleBtn")?.click();
        return;
      }
      if (pageId) {
        switchPage(pageId);
      }
      return;
    }
    if (!(e.target as Element).closest("#moriLeftNav")) {
      dropupMenu.classList.add("hidden");
    }
  }

  const navItem = (e.target as Element).closest(".nav-item");
  if (navItem) {
    e.preventDefault();
    const pageId = navItem.getAttribute("data-page");
    if (pageId) {
      switchPage(pageId);
    }
  }
});

let touchStartX = 0;
let touchStartY = 0;

document.addEventListener(
  "touchstart",
  (e) => {
    touchStartX = e.changedTouches[0].screenX;
    touchStartY = e.changedTouches[0].screenY;
  },
  { passive: true },
);

document.addEventListener(
  "touchend",
  (e) => {
    // Only the Classic navbar shows the page order that a swipe follows
    if (!document.body.classList.contains("nav-classic")) return;

    const touchEndX = e.changedTouches[0].screenX;
    const touchEndY = e.changedTouches[0].screenY;

    const diffX = touchStartX - touchEndX;
    const diffY = touchStartY - touchEndY;

    if (Math.abs(diffY) > Math.abs(diffX)) return;

    if (Math.abs(diffX) < 100) return;

    const target = e.target as Element;
    if (
      document.querySelector(".modal-overlay:not(.hidden), .gallery-viewer") ||
      target.closest("#slidesWrapper") ||
      target.closest(".slider-container") ||
      target.closest(".media-slide") ||
      target.closest(".slider-wrapper") ||
      target.closest(".mori-player-container") ||
      target.closest(".modal-overlay") ||
      target.closest(".history-item-actions") ||
      target.closest("input") ||
      target.closest("button")
    ) {
      return;
    }

    const activeNavItem = document.querySelector(".nav-item.active");
    if (!activeNavItem) return;

    const activePages = ["home", "gallery", "tools", "history", "settings"];

    const currentPage = activeNavItem.getAttribute("data-page");
    const currentIndex = activePages.indexOf(currentPage as string);

    if (diffX > 0 && currentIndex < activePages.length - 1) {
      switchPage(activePages[currentIndex + 1]);
    } else if (diffX < 0 && currentIndex > 0) {
      switchPage(activePages[currentIndex - 1]);
    }
  },
  { passive: true },
);

setTimeout(() => {
  const autoPaste = localStorage.getItem("mori_auto_paste") !== "false";
  const autoDownload = localStorage.getItem("mori_auto_download") === "true";
  if (autoPaste || autoDownload) {
    if (typeof handlePasteFromClipboard === "function") {
      handlePasteFromClipboard(true);
    }
  }
}, 300);

let lastBackPressTime = 0;
if (
  window.Capacitor?.isNativePlatform?.() &&
  App &&
  typeof App.addListener === "function"
) {
  App.addListener("backButton", () => {
    const fsPlayer = document.querySelector<HTMLElement & { _exitFullscreen?: () => void }>(
      ".mori-player-container.mori-fullscreen",
    );
    if (fsPlayer && typeof fsPlayer._exitFullscreen === "function") {
      fsPlayer._exitFullscreen();
      return;
    }

    const galleryViewer = document.querySelector<HTMLElement & { _close?: () => void }>(".gallery-viewer");
    if (galleryViewer) {
      if (typeof galleryViewer._close === "function") {
        galleryViewer._close();
      } else {
        galleryViewer.remove();
      }
      return;
    }

    const openModal = document.querySelector<
      HTMLElement & {
        _close?: (() => void) | null;
        _onDismissOutside?: (() => void) | null;
      }
    >(".modal-overlay:not(.hidden)");
    if (openModal) {
      if (openModal.id === "modalOverlay") {
        hideModal();
      } else if (openModal.id === "confirmOverlay") {
        if (typeof openModal._onDismissOutside === "function") {
          openModal._onDismissOutside();
        } else {
          hideConfirm();
        }
      } else if (typeof openModal._close === "function") {
        openModal._close();
      } else {
        stopAllMedia(openModal);
        openModal.classList.add("hidden");
      }
      return;
    }

    const activeSubPage = document.querySelector(
      ".settings-sub-page:not(.hidden)",
    );
    if (activeSubPage) {
      if (activeSubPage.id === "settingsLiveBg") {
        activeSubPage.classList.add("hidden");
        document
          .getElementById("settingsAppearance")
          ?.classList.remove("hidden");
        return;
      }
      activeSubPage.classList.add("hidden");
      document.getElementById("settingsMainMenu")?.classList.remove("hidden");
      return;
    }

    if (isInsideToolSubView()) {
      closeCurrentToolSubView();
      return;
    }

    const activeNavItem = document.querySelector(".nav-item.active");
    const currentPage = activeNavItem
      ? activeNavItem.getAttribute("data-page")
      : "home";
    if (currentPage !== "home") {
      switchPage("home");
      return;
    }

    const now = Date.now();
    if (now - lastBackPressTime < 2000) {
      App.exitApp();
    } else {
      lastBackPressTime = now;
      const lang = translations[currentLang as keyof typeof translations] || translations.en;
      showToast(lang["toast-press-back-exit"] || "Press back again to exit");
    }
  });
}
