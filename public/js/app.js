// app.js — entry point: boot, guide, nav, hardware back
import { translations } from "./i18n/index.js";
import {
  triggerHaptic,
  showToast,
  stopAllMedia,
  pauseAllMedia,
  cleanupOrphanedTempFiles,
  App,
} from "./utils/index.js";

import { setUIState, renderHistory, updateSliderUI } from "./ui.js";
import { hideModal, hideConfirm } from "./modules/modals.js";
import { initAuthListeners, verifyLock } from "./modules/authManager.js";
import {
  autoClearOldHistory,
  autoClearOldCache,
  onHistoryItemClick,
  onHistoryDeleteClick,
  refreshAllVideoThumbnails,
} from "./modules/history.js";
import { handlePasteFromClipboard } from "./modules/intents.js";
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
} from "./modules/core.js";

// imports for side effects (settings UI, history, modals, update, intents, download)
import "./modules/settings.js";
import "./modules/history.js";
import "./modules/modals.js";
import "./modules/update.js";
import "./modules/intents.js";
import "./modules/download.js";
import "./ui/downloadBubble.js";
import { initBgAnimation } from "./modules/bgAnimation.js";
import { refreshGalleryPage } from "./modules/gallery.js";
import {
  initTools,
  isInsideToolSubView,
  closeCurrentToolSubView,
  clearToolsTempCache,
} from "./modules/tools/index.js";

initBgAnimation();
initTools();

// Batch Mode Toggle
if (batchToggleBtn) {
  batchToggleBtn.addEventListener("click", () => {
    setBatchMode(!isBatchMode);
    const lang = translations[currentLang];
    if (isBatchMode) {
      batchToggleBtn.classList.add("active");
      inputWrapper?.classList.add("batch-active");
      urlInput.classList.add("hidden");
      batchUrlInput.classList.remove("hidden");
      downloadBtn.textContent = lang["btn-analyze-batch"] || "Analyze batch";
      const isEmpty = batchUrlInput ? batchUrlInput.value === "" : true;
      clearBtn.classList.toggle("hidden", isEmpty);
      pasteBtn.classList.remove("hidden");
      pasteBtn.classList.toggle("compact-fab", !isEmpty);
    } else {
      batchToggleBtn.classList.remove("active");
      inputWrapper?.classList.remove("batch-active");
      urlInput.classList.remove("hidden");
      batchUrlInput.classList.add("hidden");
      downloadBtn.textContent = lang["btn-analyze"] || "Analyze";
      const isEmpty = urlInput.value === "";
      clearBtn.classList.toggle("hidden", isEmpty);
      pasteBtn.classList.remove("hidden");
      pasteBtn.classList.toggle("compact-fab", !isEmpty);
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

// Run guide check on startup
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

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", initUserGuide);
} else {
  initUserGuide();
}

// Prevent native long-press context menu and text selection toolbar on non-inputs
document.addEventListener("contextmenu", (e) => {
  const isInput =
    e.target.tagName === "INPUT" ||
    e.target.tagName === "TEXTAREA" ||
    e.target.isContentEditable ||
    e.target.closest(".selectable");
  if (!isInput) {
    e.preventDefault();
  }
});

document.addEventListener("click", (e) => {
  document
    .querySelectorAll(".dropdown-menu")
    .forEach((m) => m.classList.add("hidden"));

  const interactive = e.target.closest(
    "button, .nav-item, .settings-item, .toggle-switch, .dropdown-item, .paste-btn, .clear-btn, .chip",
  );
  if (interactive) {
    triggerHaptic("medium");
  }
});

// Slider Navigation (Delegated to UI module)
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

// Initialize App
autoClearOldHistory();
autoClearOldCache();
cleanupOrphanedTempFiles();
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
  if (!getLockedPages().includes(document.body.dataset.page)) return;
  const galleryViewer = document.querySelector(".gallery-viewer");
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

async function switchPage(pageId) {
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

  // Refresh history if entering history page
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

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") {
    if (localStorage.getItem("mori_tools_auto_clean") !== "false") {
      clearToolsTempCache();
    }
  }
});

setTimeout(refreshAllVideoThumbnails, 5000);

// Global Event Delegation for Navigation Items & Left Dropup
document.body.dataset.page = "home";
document.addEventListener("click", (e) => {
  const dropupBtn = document.getElementById("navDropupBtn");
  const dropupMenu = document.getElementById("navDropupMenu");
  if (dropupBtn && dropupMenu) {
    if (e.target.closest("#navDropupBtn")) {
      e.stopPropagation();
      document.getElementById("downloadBubbleDropup")?.classList.remove("open");
      dropupMenu.classList.toggle("hidden");
      return;
    }
    const jumpBtn = e.target.closest(".mori-dropup-item");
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
    if (!e.target.closest("#moriLeftNav")) {
      dropupMenu.classList.add("hidden");
    }
  }

  const navItem = e.target.closest(".nav-item");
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
    const touchEndX = e.changedTouches[0].screenX;
    const touchEndY = e.changedTouches[0].screenY;

    const diffX = touchStartX - touchEndX;
    const diffY = touchStartY - touchEndY;

    if (Math.abs(diffY) > Math.abs(diffX)) return;

    if (Math.abs(diffX) < 100) return;

    const target = e.target;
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
    const currentIndex = activePages.indexOf(currentPage);

    if (diffX > 0 && currentIndex < activePages.length - 1) {
      switchPage(activePages[currentIndex + 1]);
    } else if (diffX < 0 && currentIndex > 0) {
      switchPage(activePages[currentIndex - 1]);
    }
  },
  { passive: true },
);

// Initial Auto-Paste & Auto-Download Check on App Open
setTimeout(() => {
  const autoPaste = localStorage.getItem("mori_auto_paste") !== "false";
  const autoDownload = localStorage.getItem("mori_auto_download") === "true";
  if (autoPaste || autoDownload) {
    if (typeof handlePasteFromClipboard === "function") {
      handlePasteFromClipboard(true);
    }
  }
}, 300);

// Hardware Back Button Handler for Mobile
let lastBackPressTime = 0;
if (
  window.Capacitor?.isNativePlatform?.() &&
  App &&
  typeof App.addListener === "function"
) {
  App.addListener("backButton", () => {
    const fsPlayer = document.querySelector(
      ".mori-player-container.mori-fullscreen",
    );
    if (fsPlayer && typeof fsPlayer._exitFullscreen === "function") {
      fsPlayer._exitFullscreen();
      return;
    }

    const galleryViewer = document.querySelector(".gallery-viewer");
    if (galleryViewer) {
      if (typeof galleryViewer._close === "function") {
        galleryViewer._close();
      } else {
        galleryViewer.remove();
      }
      return;
    }

    const openModal = document.querySelector(".modal-overlay:not(.hidden)");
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
      const lang = translations[currentLang] || translations.en;
      showToast(lang["toast-press-back-exit"] || "Press back again to exit");
    }
  });
}
