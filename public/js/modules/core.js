// core.js — konstanta, DOM refs, state bersama
import { translations, getInitialLanguage } from "../i18n/index.js";

export const APP_VERSION = "4.8.0";
export const GITHUB_REPO = "coflyn/Mori";
export const UPDATE_CHECK_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const REPO_URL = `https://github.com/${GITHUB_REPO}`;


export const urlInput = document.getElementById("urlInput");
export const batchUrlInput = document.getElementById("batchUrlInput");
export const batchToggleBtn = document.getElementById("batchToggleBtn");
export const clearBtn = document.getElementById("clearBtn");
export const pasteBtn = document.getElementById("pasteBtn");
export const downloadBtn = document.getElementById("downloadBtn");

export const batchModalOverlay = document.getElementById("batchModalOverlay");
export const batchModalTitle = document.getElementById("batchModalTitle");
export const batchModalCounter = document.getElementById("batchModalCounter");
export const batchProgressList = document.getElementById("batchProgressList");
export const batchDownloadAllBtn = document.getElementById(
  "batchDownloadAllBtn",
);
export const batchCloseBtn = document.getElementById("batchCloseBtn");

export const inputWrapper = document.getElementById("inputWrapper");

export let isBatchMode = false;
export function setBatchMode(v) {
  isBatchMode = v;
}

export function decodeHtmlEntities(str) {
  if (!str || typeof str !== "string") return "";
  const txt = document.createElement("textarea");
  txt.innerHTML = str;
  return txt.value;
}

export const loader = document.getElementById("loader");
export const resultSection = document.getElementById("resultSection");
export const resultTitle = document.getElementById("resultTitle");
export const downloadList = document.getElementById("downloadList");
export const closeResult = document.getElementById("closeResult");
export const slidesWrapper = document.getElementById("slidesWrapper");
export const sliderNav = document.getElementById("sliderNav");
export const slidePrevBtn = document.getElementById("slidePrevBtn");
export const slideNextBtn = document.getElementById("slideNextBtn");
export const slideIndicator = document.getElementById("slideIndicator");
export let currentSlideIndex = 0;
export function setCurrentSlideIndex(v) {
  currentSlideIndex = v;
}
export let slideData = [];
export function setSlideData(v) {
  slideData = v;
}
export let lastHandledLinkTime = 0; // To prevent clipboard overwriting shared links
export let isIntentPending = false; // Flag to block auto-paste during resume share
export function setLastHandledLinkTime(v) {
  lastHandledLinkTime = v;
}
export function setIntentPending(v) {
  isIntentPending = v;
}

// Modal Elements
export const modalOverlay = document.getElementById("modalOverlay");
export const closeModal = document.getElementById("closeModal");
export const modalThumb = document.getElementById("modalThumb");
export const modalTitle = document.getElementById("modalTitle");
export const modalUrl = document.getElementById("modalUrl");
export const redownloadBtn = document.getElementById("redownloadBtn");

// Confirm Modal Elements
export const confirmOverlay = document.getElementById("confirmOverlay");
export const confirmTitle = document.getElementById("confirmTitle");
export const confirmMessage = document.getElementById("confirmMessage");
export const okConfirmBtn = document.getElementById("okConfirmBtn");
export const cancelConfirmBtn = document.getElementById("cancelConfirmBtn");

// Custom Info Modal Elements
export const infoOverlay = document.getElementById("infoOverlay");
export const infoTitle = document.getElementById("infoTitle");
export const infoMessage = document.getElementById("infoMessage");
export const closeInfoModal = document.getElementById("closeInfoModal");
export const infoDontShowAgain = document.getElementById("infoDontShowAgain");
export const infoDontShowCheckbox = document.getElementById(
  "infoDontShowCheckbox",
);
export const infoDontShowLabel = document.getElementById("infoDontShowLabel");

// History Edit Elements
export const editHistoryBtn = document.getElementById("editHistoryBtn");
export const clearAllBtn = document.getElementById("clearAllBtn");
export const doneEditBtn = document.getElementById("doneEditBtn");
export let isEditingHistory = false;
export function setIsEditingHistory(v) {
  isEditingHistory = v;
}

export const lockTypeSelect = document.getElementById("lockTypeSelect");
export const setPinBtn = document.getElementById("setPinBtn");

export let isHistoryUnlocked = false; // Session-based unlock state
export let isSettingsUnlocked = false; // Session-based settings lock state
export let isGalleryUnlocked = false; // Session-based gallery lock state
export function setHistoryUnlocked(v) {
  isHistoryUnlocked = v;
}
export function setSettingsUnlocked(v) {
  isSettingsUnlocked = v;
}
export function setGalleryUnlocked(v) {
  isGalleryUnlocked = v;
}

// Settings Elements
export const clearCacheBtn = document.getElementById("clearCacheBtn");
export const wipeDataBtn = document.getElementById("wipeDataBtn");
export const reportBugBtn = document.getElementById("reportBugBtn");
export const checkUpdateBtn = document.getElementById("checkUpdateBtn");
export const platformVal = document.getElementById("platformVal");
export const currentLangDisplay = document.getElementById("currentLangDisplay");
export const darkModeToggle = document.getElementById("darkModeToggle");
export const howToUseBtn = document.getElementById("howToUseBtn");
export const aboutAppBtn = document.getElementById("aboutAppBtn");
export const incognitoToggle = document.getElementById("incognitoToggle");
export const autoPasteToggle = document.getElementById("autoPasteToggle");
export const dataSaverToggle = document.getElementById("dataSaverToggle");
export const shareAppBtn = document.getElementById("shareAppBtn");
export const changePathBtn = document.getElementById("changePathBtn");
export const pathVal = document.getElementById("pathVal");
export const changeMusicPathBtn = document.getElementById("changeMusicPathBtn");
export const musicPathVal = document.getElementById("musicPathVal");
export const wifiOnlyToggle = document.getElementById("wifiOnlyToggle");
export const autoDownloadToggle = document.getElementById("autoDownloadToggle");
export const filenameSelect = document.getElementById("filenameSelect");
export const colorAccentSelect = document.getElementById("colorAccentSelect");
export const fontSelect = document.getElementById("fontSelect");
export const autoPlayToggle = document.getElementById("autoPlayToggle");
export const autoLoopToggle = document.getElementById("autoLoopToggle");

export const settingsMainMenu = document.getElementById("settingsMainMenu");
export const settingsSubPages = document.querySelectorAll(".settings-sub-page");
export const settingsMenuItems = document.querySelectorAll(
  ".settings-menu-item",
);
export const settingsBackBtns = document.querySelectorAll(".back-btn-settings");

export const loaderText = document.getElementById("loaderText");

export const guideOverlay = document.getElementById("guideOverlay");
export const hideGuideCheckbox = document.getElementById("hideGuideCheckbox");
export const closeGuideBtn = document.getElementById("closeGuideBtn");
export const guideToSettingsBtn = document.getElementById("guideToSettingsBtn");

export let currentLang = getInitialLanguage();
export function setCurrentLang(v) {
  currentLang = v;
}

export const isNative = () => window.Capacitor?.isNativePlatform?.();
export const t = (key) =>
  (translations[currentLang] || translations.en)[key] || key;

export function openExternalUrl(targetUrl) {
  try {
    if (window.Capacitor?.isNativePlatform?.()) {
      window.open(targetUrl, "_system");
    } else {
      const a = document.createElement("a");
      a.href = targetUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  } catch (e) {
    window.open(targetUrl, "_blank");
  }
}

export function switchToSingleMode(url) {
  if (isBatchMode) {
    setBatchMode(false);
    batchToggleBtn?.classList.remove("active");
    inputWrapper?.classList.remove("batch-active");
    urlInput?.classList.remove("hidden");
    batchUrlInput?.classList.add("hidden");
    const lang = translations[currentLang];
    downloadBtn.textContent = lang["btn-analyze"] || "Analyze";
  }
  if (url && urlInput) {
    urlInput.value = url;
    urlInput.dispatchEvent(new Event("input"));
  }
}
