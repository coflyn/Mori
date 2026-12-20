// core.js — constants, DOM refs and shared state
import { translations, getInitialLanguage } from "../i18n/index.ts";

export const APP_VERSION = "4.9.0";
export const GITHUB_REPO = "coflyn/Mori";
export const UPDATE_CHECK_URL = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;
export const REPO_URL = `https://github.com/${GITHUB_REPO}`;


export const urlInput = document.getElementById("urlInput") as HTMLInputElement;
export const batchUrlInput = document.getElementById("batchUrlInput") as HTMLTextAreaElement;
export const batchToggleBtn = document.getElementById("batchToggleBtn");
export const clearBtn = document.getElementById("clearBtn");
export const pasteBtn = document.getElementById("pasteBtn");
export const downloadBtn = document.getElementById("downloadBtn") as HTMLButtonElement;

export const batchModalOverlay = document.getElementById("batchModalOverlay");
export const batchModalTitle = document.getElementById("batchModalTitle");
export const batchModalCounter = document.getElementById("batchModalCounter");
export const batchProgressList = document.getElementById("batchProgressList");
export const batchDownloadAllBtn = document.getElementById(
  "batchDownloadAllBtn",
) as HTMLButtonElement;
export const batchCloseBtn = document.getElementById("batchCloseBtn");

export const inputWrapper = document.getElementById("inputWrapper");

export let isBatchMode = false;
export function setBatchMode(v: boolean) {
  isBatchMode = v;
}

export function decodeHtmlEntities(str: unknown) {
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
export function setCurrentSlideIndex(v: number) {
  currentSlideIndex = v;
}
export let slideData: any[] = [];
export function setSlideData(v: any[]) {
  slideData = v;
}
export let lastHandledLinkTime = 0; // To prevent clipboard overwriting shared links
export let isIntentPending = false; // Flag to block auto-paste during resume share
export function setLastHandledLinkTime(v: number) {
  lastHandledLinkTime = v;
}
export function setIntentPending(v: boolean) {
  isIntentPending = v;
}

// Modal Elements
export const modalOverlay = document.getElementById("modalOverlay");
export const closeModal = document.getElementById("closeModal");
export const modalTitle = document.getElementById("modalTitle");
export const modalUrl = document.getElementById("modalUrl");
export const redownloadBtn = document.getElementById("redownloadBtn");

// Confirm Modal Elements
export const confirmOverlay = document.getElementById("confirmOverlay") as HTMLElement & {
  _onDismissOutside?: (() => void) | null;
};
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
) as HTMLInputElement;
export const infoDontShowLabel = document.getElementById("infoDontShowLabel");

// History Edit Elements
export const editHistoryBtn = document.getElementById("editHistoryBtn");
export const clearAllBtn = document.getElementById("clearAllBtn");
export const doneEditBtn = document.getElementById("doneEditBtn");
export let isEditingHistory = false;
export function setIsEditingHistory(v: boolean) {
  isEditingHistory = v;
}

export const lockTypeSelect = document.getElementById("lockTypeSelect");

export let isHistoryUnlocked = false; // Session-based unlock state
export let isSettingsUnlocked = false; // Session-based settings lock state
export let isGalleryUnlocked = false; // Session-based gallery lock state
export function setHistoryUnlocked(v: boolean) {
  isHistoryUnlocked = v;
}
export function setSettingsUnlocked(v: boolean) {
  isSettingsUnlocked = v;
}
export function setGalleryUnlocked(v: boolean) {
  isGalleryUnlocked = v;
}

// Settings Elements
export const clearCacheBtn = document.getElementById("clearCacheBtn");
export const wipeDataBtn = document.getElementById("wipeDataBtn");
export const reportBugBtn = document.getElementById("reportBugBtn");
export const checkUpdateBtn = document.getElementById("checkUpdateBtn");
export const platformVal = document.getElementById("platformVal");
export const currentLangDisplay = document.getElementById("currentLangDisplay");
export const darkModeToggle = document.getElementById("darkModeToggle") as HTMLInputElement;
export const howToUseBtn = document.getElementById("howToUseBtn");
export const aboutAppBtn = document.getElementById("aboutAppBtn");
export const incognitoToggle = document.getElementById("incognitoToggle") as HTMLInputElement;
export const autoPasteToggle = document.getElementById("autoPasteToggle") as HTMLInputElement;
export const dataSaverToggle = document.getElementById("dataSaverToggle") as HTMLInputElement;
export const shareAppBtn = document.getElementById("shareAppBtn");
export const changePathBtn = document.getElementById("changePathBtn");
export const pathVal = document.getElementById("pathVal");
export const changeMusicPathBtn = document.getElementById("changeMusicPathBtn");
export const musicPathVal = document.getElementById("musicPathVal");
export const wifiOnlyToggle = document.getElementById("wifiOnlyToggle") as HTMLInputElement;
export const autoDownloadToggle = document.getElementById("autoDownloadToggle") as HTMLInputElement;
export const filenameSelect = document.getElementById("filenameSelect");
export const fontSelect = document.getElementById("fontSelect");
export const autoPlayToggle = document.getElementById("autoPlayToggle") as HTMLInputElement;
export const autoLoopToggle = document.getElementById("autoLoopToggle") as HTMLInputElement;

export const settingsMainMenu = document.getElementById("settingsMainMenu");
export const settingsSubPages = document.querySelectorAll(".settings-sub-page");

export const loaderText = document.getElementById("loaderText");

export const guideOverlay = document.getElementById("guideOverlay");
export const hideGuideCheckbox = document.getElementById("hideGuideCheckbox") as HTMLInputElement;
export const closeGuideBtn = document.getElementById("closeGuideBtn");
export const guideToSettingsBtn = document.getElementById("guideToSettingsBtn");

export let currentLang = getInitialLanguage();
export function setCurrentLang(v: string) {
  currentLang = v;
}

export const t = (key: string) =>
  (translations[currentLang] || translations.en)[key] || key;

export function openExternalUrl(targetUrl: string) {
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

export function switchToSingleMode(url: string) {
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
