// intents.js — clipboard paste, share intent, app url open, app state
import { translations, t } from "../i18n/index.js";
import { cleanUrl } from "../utils/urlUtils.js";
import { normalizeLooseUrl, parseShareText } from "../utils/shareLink.js";
import {
  Clipboard,
  App,
  triggerHaptic,
  showToast,
  stopAllMedia,
  pauseAllMedia,
  checkWifiOnlyGuard,
} from "../utils/index.js";
import {
  isBatchMode,
  batchUrlInput,
  urlInput,
  clearBtn,
  pasteBtn,
  downloadBtn,
  closeResult,
  resultSection,
  currentLang,
  isIntentPending,
  lastHandledLinkTime,
  setIntentPending,
  setLastHandledLinkTime,
  setHistoryUnlocked,
  setSettingsUnlocked,
  updateGreeting,
} from "./core.js";
import { renderHistory } from "../ui.js";
import { safeSetHistory } from "./history.js";
import { onHistoryItemClick, onHistoryDeleteClick } from "./history.js";

export async function handlePasteFromClipboard(isSilent = false) {
  try {
    let text = "";
    if (window.Capacitor?.isNativePlatform?.() && Clipboard) {
      try {
        const result = await Clipboard.read();
        text = result.value;
      } catch (err) {
        text = await navigator.clipboard.readText();
      }
    } else {
      text = await navigator.clipboard.readText();
    }

    if (text && text.trim()) {
      const trimmed = text.trim();
      const normalized = normalizeLooseUrl(trimmed);
      const isUrl =
        Boolean(normalized) ||
        trimmed.startsWith("http") ||
        trimmed.includes(".com") ||
        trimmed.includes(".net") ||
        trimmed.includes("youtu.be");

      if (isUrl) {
        if (isBatchMode) {
          // Guard: Do not execute silent auto-paste on app open/resume in Batch Mode
          if (isSilent) return;

          const existing = batchUrlInput.value.trim();
          if (!existing) {
            batchUrlInput.value = trimmed;
          } else if (!existing.includes(trimmed)) {
            batchUrlInput.value = existing + "\n" + trimmed;
          }
          batchUrlInput.dispatchEvent(new Event("input"));
          triggerHaptic("light");
          return;
        } else {
          const valueToSet = normalized || trimmed;
          if (urlInput.value.trim() === valueToSet) return;
          urlInput.value = valueToSet;
          urlInput.dispatchEvent(new Event("input"));
          triggerHaptic("light");
        }

        const autoAnalyze =
          localStorage.getItem("mori_auto_analyze") === "true";
        if (autoAnalyze) {
          setTimeout(() => downloadBtn?.click(), 300);
        } else if (isSilent) {
          const autoDownload =
            localStorage.getItem("mori_auto_download") === "true";
          if (autoDownload) {
            // Wi-Fi check for auto-download
            const canAuto = await checkWifiOnlyGuard();
            if (canAuto) {
              setTimeout(() => downloadBtn.click(), 500);
            }
          }
        }
      } else if (!isSilent) {
        showToast(translations[currentLang]["toast-no-link"]);
      }
    } else if (!isSilent) {
      showToast(translations[currentLang]["toast-clipboard-empty"]);
    }
  } catch (e) {
    if (!isSilent)
      showToast(translations[currentLang]["toast-clipboard-empty"]);
  }
}

pasteBtn?.addEventListener("click", () => handlePasteFromClipboard());

urlInput.addEventListener("input", () => {
  if (!isBatchMode) {
    const isEmpty = urlInput.value === "";
    clearBtn.classList.toggle("hidden", isEmpty);
    pasteBtn.classList.remove("hidden");
    pasteBtn.classList.toggle("compact-fab", !isEmpty);
  }
});

urlInput.addEventListener("paste", () => {
  if (isBatchMode) return;
  const autoAnalyze = localStorage.getItem("mori_auto_analyze") === "true";
  if (!autoAnalyze) return;

  setTimeout(() => {
    const trimmed = urlInput.value.trim();
    const isUrl =
      trimmed.startsWith("http") ||
      trimmed.includes(".com") ||
      trimmed.includes(".net") ||
      trimmed.includes("youtu.be");
    if (isUrl) {
      downloadBtn?.click();
    }
  }, 100);
});

batchUrlInput?.addEventListener("input", () => {
  if (isBatchMode) {
    const isEmpty = batchUrlInput.value === "";
    clearBtn.classList.toggle("hidden", isEmpty);
    pasteBtn.classList.remove("hidden");
    pasteBtn.classList.toggle("compact-fab", !isEmpty);
  }
});

clearBtn.addEventListener("click", () => {
  if (isBatchMode) {
    if (batchUrlInput) batchUrlInput.value = "";
  } else {
    urlInput.value = "";
  }
  clearBtn.classList.add("hidden");
  pasteBtn.classList.remove("hidden", "compact-fab");
  if (isBatchMode && batchUrlInput) {
    batchUrlInput.focus();
  } else {
    urlInput.focus();
  }
});

closeResult?.addEventListener("click", () => {
  const slidesWrapper = document.getElementById("slidesWrapper");
  if (slidesWrapper) {
    stopAllMedia(slidesWrapper);
  }
  resultSection.classList.add("hidden");
  const supportedSection = document.querySelector(".supported-section");
  if (supportedSection) supportedSection.classList.remove("hidden");
  updateGreeting();
});

// Function to process shared text
function processSharedText(text) {
  if (!text) return;
  setIntentPending(false);
  setLastHandledLinkTime(Date.now());
  const share = parseShareText(text);
  const finalUrl = share?.url || normalizeLooseUrl(text) || text;

  urlInput.value = finalUrl;
  urlInput.dispatchEvent(new Event("input"));

  // Highlight the input
  urlInput.focus();
  if (share) {
    const code = share.password
      ? t("toast-share-code", { code: share.password })
      : "";
    showToast(
      t("toast-share-kept", {
        platform: t(`share-platform-${share.platform}`),
        code,
      }),
    );
    return;
  }

  showToast(translations[currentLang]["toast-pasted-share"]);

  // Auto-download after a short delay
  setTimeout(() => {
    if (urlInput.value === finalUrl) {
      downloadBtn.click();
    }
  }, 800);
}

// Handle Shared Intent from Native Android
window.addEventListener("moriShareIntent", (e) => {
  try {
    let data = e.detail;
    if (typeof data === "string") {
      try {
        data = JSON.parse(data);
      } catch (e) {
        data = { text: data };
      }
    }
    const text = data?.text || data;
    if (typeof text === "string") processSharedText(text);
  } catch (err) {
    console.error("Share Intent Error:", err);
  }
});

// Startup check for shared text (fallback for cold starts)
setTimeout(() => {
  if (window.moriShareText) {
    processSharedText(window.moriShareText);
    window.moriShareText = null; // Clear it
  }
}, 1500);

if (App && typeof App.addListener === "function") {
  App.addListener("appUrlOpen", (data) => {
    if (data.url) {
      setIntentPending(false);
      setLastHandledLinkTime(Date.now());
      urlInput.value = data.url;
      urlInput.dispatchEvent(new Event("input"));
      setTimeout(() => downloadBtn.click(), 500);
    }
  });

  if (typeof App.getLaunchUrl === "function") {
    App.getLaunchUrl().then((data) => {
      if (data && data.url) {
        setLastHandledLinkTime(Date.now());
        urlInput.value = data.url;
        urlInput.dispatchEvent(new Event("input"));
        setTimeout(() => downloadBtn.click(), 500);
      }
    });
  }

  App.addListener("appStateChange", ({ isActive }) => {
    if (isActive) {
      try {
        checkAndMergePendingHistory();
        updateGreeting();
      } catch (_) {}

      const loopSetting = localStorage.getItem("mori_loop") !== "false";
      const autoPaste = localStorage.getItem("mori_auto_paste") !== "false";
      if (autoPaste) {
        setIntentPending(true); // Assume a share might be coming

        // Wait and see if an intent clears the flag
        setTimeout(() => {
          const timeSinceShared = Date.now() - lastHandledLinkTime;
          // Only paste if NO share intent arrived during this window
          if (isIntentPending && timeSinceShared > 1000) {
            handlePasteFromClipboard(true);
          }
          setIntentPending(false); // Reset for next time
        }, 300);
      }
    } else {
      // App going to background, pause active media, reset flags & re-lock sensitive areas
      pauseAllMedia(document);
      setIntentPending(false);
      setHistoryUnlocked(false);
      setSettingsUnlocked(false);
    }
  });
}

export function mergePendingHistorySync() {
  try {
    let raw = null;
    if (window.MoriMainBridge?.getPendingHistoryList) {
      raw = window.MoriMainBridge.getPendingHistoryList();
    } else if (window.MoriShareBridge?.getPendingHistoryList) {
      raw = window.MoriShareBridge.getPendingHistoryList();
    }

    if (!raw || raw === "[]") return false;

    const itemsRaw = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(itemsRaw) || itemsRaw.length === 0) return false;

    const items = itemsRaw.map((x) =>
      typeof x === "string" ? JSON.parse(x) : x,
    );
    let history = JSON.parse(localStorage.getItem("mori_history") || "[]");

    items.forEach((newItem) => {
      if (!newItem || !newItem.title) return;
      const targetClean = cleanUrl(newItem.url);
      const existingIdx = history.findIndex(
        (h) => cleanUrl(h.url) === targetClean,
      );
      if (existingIdx !== -1) {
        const existing = history[existingIdx];
        if (
          (!newItem.localFiles || newItem.localFiles.length === 0) &&
          existing.localFiles
        ) {
          newItem.localFiles = existing.localFiles;
        }
        if (!newItem.localUri && existing.localUri) {
          newItem.localUri = existing.localUri;
        }
        if (existing.favorite) { newItem.favorite = true; newItem.favTimestamp = existing.favTimestamp || 0; }
        history.splice(existingIdx, 1);
      }
      history.unshift(newItem);
    });

    const limitVal = localStorage.getItem("mori_history_limit") || "unlimited";
    if (limitVal !== "unlimited") {
      const parsed = parseInt(limitVal, 10);
      history = history.slice(0, !isNaN(parsed) && parsed > 0 ? parsed : 100);
    }
    safeSetHistory(history);

    if (window.MoriMainBridge?.clearPendingHistoryList) {
      window.MoriMainBridge.clearPendingHistoryList();
    } else if (window.MoriShareBridge?.clearPendingHistoryList) {
      window.MoriShareBridge.clearPendingHistoryList();
    }
    return true;
  } catch (e) {
    console.error("Merge pending history error", e);
    return false;
  }
}

export function checkAndMergePendingHistory() {
  const merged = mergePendingHistorySync();
  if (typeof renderHistory === "function") {
    renderHistory(onHistoryItemClick, onHistoryDeleteClick);
  }
  if (merged) {
    window.dispatchEvent(new CustomEvent("mori_download_ended"));
  }
}

window.checkAndMergePendingHistorySync = mergePendingHistorySync;
window.checkAndMergePendingHistory = checkAndMergePendingHistory;
window.moriMergeShareHistoryList = checkAndMergePendingHistory;

window.moriRefreshHistory = function () {
  checkAndMergePendingHistory();
};

window.addEventListener("focus", () => {
  checkAndMergePendingHistory();
});

// Run once immediately on intents.js module load
setTimeout(() => checkAndMergePendingHistory(), 100);
