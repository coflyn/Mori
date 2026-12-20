// ui.js — history rendering + shared UI state + re-exports
import { truncate, triggerHaptic, escapeHtml } from "./utils/index.ts";
import { t } from "./i18n/index.ts";
import {
  currentLang,
  isEditingHistory,
  setIsEditingHistory,
  setCurrentLang,
  setCurrentSlideIndex,
  setSlideData,
} from "./modules/core.ts";

export const selectedHistoryUrls = new Set<string>();

export function updateDeleteSelectedBtn() {
  const btn = document.getElementById("deleteSelectedHistoryBtn");
  if (!btn) return;
  const count = selectedHistoryUrls.size;
  if (count > 0 && isEditingHistory) {
    btn.textContent = t("btn-delete-selected", { count });
    btn.classList.remove("hidden");
  } else {
    btn.classList.add("hidden");
  }
}

export function clearHistorySelection() {
  selectedHistoryUrls.clear();
  updateDeleteSelectedBtn();
}

// State lives in core.js (shared across modules)

type UIState = {
  currentLang?: string;
  isEditingHistory?: boolean;
  currentSlideIndex?: number;
  slideData?: unknown[];
};

// Parsed from localStorage "mori_history"
type HistoryLocalFile = { type?: string; path?: string; uri?: string; thumbnail?: string };
type HistoryItem = {
  id?: string | number;
  url: string;
  sourceUrl?: string;
  title: string;
  timestamp: number;
  favorite?: boolean;
  favTimestamp?: number;
  thumbnail?: string;
  localThumbnail?: string;
  localUri?: string;
  localFiles?: HistoryLocalFile[];
};

export function setUIState(state: UIState) {
  if (state.currentLang) setCurrentLang(state.currentLang);
  if (state.isEditingHistory !== undefined)
    setIsEditingHistory(state.isEditingHistory);
  if (state.currentSlideIndex !== undefined)
    setCurrentSlideIndex(state.currentSlideIndex);
  if (state.slideData !== undefined) setSlideData(state.slideData);
}

let historyObserver: IntersectionObserver | null = null;
const BATCH_SIZE = 25;

export function createHistoryCard(
  item: HistoryItem,
  activeUrl: string | null,
  isEditingHistory: boolean,
  onItemClick: (item: HistoryItem) => void,
  onDeleteClick: (key: string) => void,
) {
  const card = document.createElement("div");
  card.className = `history-item ${item.favorite ? "is-favorite" : ""}`;

  const isDownloading =
    activeUrl &&
    (item.url === activeUrl ||
      (item.sourceUrl && item.sourceUrl === activeUrl) ||
      activeUrl.includes(item.url) ||
      (item.url && activeUrl && item.url.includes(activeUrl)));

  const defaultPlaceholder =
    "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='%23888'%3E%3Cpath d='M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z'/%3E%3C/svg%3E";
  const isDataSaver = localStorage.getItem("mori_data_saver") === "true";
  let thumbSrc: string | null | undefined = isDataSaver ? defaultPlaceholder : null;

  if (!isDataSaver) {
    const isValidThumb = (t: unknown): t is string =>
      typeof t === "string" &&
      t.length > 0 &&
      (!t.startsWith("thumb_") || t.includes("/"));

    if (isValidThumb(item.localThumbnail)) {
      thumbSrc = item.localThumbnail;
    } else if (item.localFiles && item.localFiles.length > 0) {
      const first = item.localFiles[0];
      const isImg =
        first.type === "IMAGE" ||
        /\.(jpe?g|png|webp|gif|bmp)$/i.test(first.path || first.uri || "");
      if (isValidThumb(first.thumbnail)) {
        thumbSrc = first.thumbnail;
      } else if (isImg) {
        thumbSrc = first.uri || first.path;
      } else if (isValidThumb(item.thumbnail) && navigator.onLine) {
        thumbSrc = item.thumbnail;
      }
    } else if (item.localUri) {
      if (/\.(jpe?g|png|webp|gif|bmp)$/i.test(item.localUri)) {
        thumbSrc = item.localUri;
      } else if (isValidThumb(item.thumbnail) && navigator.onLine) {
        thumbSrc = item.thumbnail;
      }
    } else if (isValidThumb(item.thumbnail)) {
      thumbSrc = item.thumbnail;
    }

    if (
      thumbSrc &&
      !thumbSrc.startsWith("http") &&
      !thumbSrc.startsWith("data:") &&
      !thumbSrc.startsWith("blob:") &&
      !thumbSrc.startsWith("capacitor:")
    ) {
      if (window.Capacitor?.convertFileSrc) {
        let raw = thumbSrc;
        if (raw.includes("_capacitor_file_")) {
          raw = raw.substring(raw.indexOf("_capacitor_file_") + 16);
        }
        if (!raw.startsWith("file://")) {
          if (
            !raw.startsWith("/") &&
            window.Capacitor.getPlatform?.() === "android"
          ) {
            raw = "/storage/emulated/0/" + raw;
          }
          raw = "file://" + (raw.startsWith("/") ? raw : "/" + raw);
        }
        thumbSrc = window.Capacitor.convertFileSrc(raw);
      }
    }
  }

  if (!thumbSrc) thumbSrc = defaultPlaceholder;

  // Only trust image-like schemes for the fallback; scraped thumbnails are untrusted input.
  const fallbackUrl = /^(https?:|data:image\/|capacitor:)/i.test(item.thumbnail || "")
    ? item.thumbnail!
    : defaultPlaceholder;

  const itemKey = String(item.id ?? item.url);
  const isSelected = isEditingHistory && selectedHistoryUrls.has(itemKey);
  if (isSelected) card.classList.add("is-selected");

  card.innerHTML = `
    ${isEditingHistory ? `<span class="hist-select-check ${isSelected ? "checked" : ""}"></span>` : ""}
    <div class="history-thumb-container">
        <img src="${escapeHtml(thumbSrc)}" alt="" class="hist-img" referrerpolicy="no-referrer">
        ${item.localFiles && item.localFiles.length > 1 ? `<div class="multi-indicator">${item.localFiles.length}</div>` : ""}
        ${isDownloading ? `<div class="hist-downloading-overlay"><div class="hist-dl-spinner"></div></div>` : ""}
    </div>
    <div class="history-info">
        <h3>${truncate(escapeHtml(item.title), 60)}</h3>
        <p>${new Date(item.timestamp).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}</p>
    </div>
    ${
      isEditingHistory
        ? `<button class="delete-item-btn" data-key="${escapeHtml(itemKey)}">×</button>`
        : `<button class="hist-fav-btn ${item.favorite ? "active" : ""}" data-url="${escapeHtml(item.url)}" aria-label="Favorite" title="${item.favorite ? "Favorited" : "Favorite"}">
            <svg class="heart-icon" viewBox="0 0 24 24" width="18" height="18" fill="${item.favorite ? "#ff3b5c" : "none"}" stroke="${item.favorite ? "#ff3b5c" : "currentColor"}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>
            </svg>
          </button>`
    }
  `;

  // Set the fallback in JS, never as an inline onerror attribute: HTML entities are
  // decoded before inline JS runs, so escaping cannot stop a crafted URL from breaking out.
  const histImg = card.querySelector<HTMLImageElement>(".hist-img");
  if (histImg) {
    histImg.onerror = () => {
      histImg.onerror = null;
      histImg.src = fallbackUrl;
    };
  }

  const favBtn = card.querySelector(".hist-fav-btn");
  if (favBtn) {
    favBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      e.preventDefault();
      if (typeof window.toggleMoriFavorite === "function") {
        window.toggleMoriFavorite(item.url);
      }
    });
  }

  if (!isEditingHistory) {
    let pressTimer: ReturnType<typeof setTimeout> | null = null;
    let isLongPress = false;
    let startX = 0;
    let startY = 0;

    const startPress = (e: { target: EventTarget | null; touches?: TouchList }) => {
      if ((e.target as Element).closest(".hist-fav-btn, .delete-item-btn")) return;
      isLongPress = false;
      try {
        window.getSelection()?.removeAllRanges();
      } catch (_) {}
      if (e.touches && e.touches[0]) {
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
      }
      pressTimer = setTimeout(() => {
        isLongPress = true;
        try {
          window.getSelection()?.removeAllRanges();
        } catch (_) {}
        triggerHaptic();
        onDeleteClick(itemKey);
      }, 500);
    };

    const cancelPress = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    };

    const movePress = (e: TouchEvent) => {
      if (e.touches && e.touches[0]) {
        const dx = Math.abs(e.touches[0].clientX - startX);
        const dy = Math.abs(e.touches[0].clientY - startY);
        if (dx > 10 || dy > 10) {
          cancelPress();
        }
      }
    };

    card.addEventListener("touchstart", startPress, { passive: true });
    card.addEventListener("touchend", cancelPress);
    card.addEventListener("touchmove", movePress, { passive: true });
    card.addEventListener("touchcancel", cancelPress);

    card.addEventListener("mousedown", (e) => {
      if (e.button === 0) startPress(e);
    });
    card.addEventListener("mouseup", cancelPress);
    card.addEventListener("mouseleave", cancelPress);
    card.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    card.addEventListener("click", (e) => {
      if ((e.target as Element).closest(".hist-fav-btn, .delete-item-btn")) return;
      if (isLongPress) {
        e.preventDefault();
        e.stopPropagation();
        isLongPress = false;
        return;
      }
      onItemClick(item);
    });
  } else {
    card.style.cursor = "pointer";
    card.addEventListener("click", (e) => {
      e.stopPropagation();
      if (selectedHistoryUrls.has(itemKey)) {
        selectedHistoryUrls.delete(itemKey);
      } else {
        selectedHistoryUrls.add(itemKey);
      }
      const checked = selectedHistoryUrls.has(itemKey);
      card.classList.toggle("is-selected", checked);
      card.querySelector(".hist-select-check")?.classList.toggle("checked", checked);
      updateDeleteSelectedBtn();
    });
    const delBtn = card.querySelector(".delete-item-btn");
    if (delBtn) {
      delBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        onDeleteClick(itemKey);
      });
    }
  }

  return card;
}

export function renderHistory(
  onItemClick: (item: HistoryItem) => void,
  onDeleteClick: (key: string) => void,
) {
  if (typeof window.checkAndMergePendingHistorySync === "function") {
    window.checkAndMergePendingHistorySync();
  }
  const rawHistory = JSON.parse(localStorage.getItem("mori_history") || "[]");
  // Sort favorites to the top (most recently favorited first), then non-favorites
  const history = [...rawHistory].sort((a: HistoryItem, b: HistoryItem) => {
    if (a.favorite && !b.favorite) return -1;
    if (!a.favorite && b.favorite) return 1;
    if (a.favorite && b.favorite) {
      return (
        (b.favTimestamp || b.timestamp || 0) -
        (a.favTimestamp || a.timestamp || 0)
      );
    }
    return 0;
  });

  const historyPage = document.getElementById("historyPage");
  const editHistoryBtn = document.getElementById("editHistoryBtn");
  const historyActions = document.getElementById("historyActions");
  if (!historyPage) return;
  const activeUrl = window._moriActiveDownloadUrl || null;

  const dlStatsEl = document.getElementById("historyDlStatsVal");
  const historyStatsEl = document.getElementById("historyItemsCountVal");
  if (dlStatsEl) {
    const storedCount = parseInt(
      localStorage.getItem("mori_dl_count") || "0",
      10,
    );
    const count = Math.max(storedCount, history.length);
    dlStatsEl.textContent = count.toLocaleString();
  }
  if (historyStatsEl) {
    historyStatsEl.textContent = history.length.toLocaleString();
  }

  const emptyState = historyPage.querySelector(".empty-state");
  let list = historyPage.querySelector(".history-list");
  if (list) list.remove();

  if (historyObserver) {
    historyObserver.disconnect();
    historyObserver = null;
  }

  if (history.length === 0) {
    setIsEditingHistory(false);
    clearHistorySelection();
    emptyState?.classList.remove("hidden");
    editHistoryBtn?.classList.add("hidden");
    historyActions?.classList.add("hidden");
    return;
  }

  emptyState?.classList.add("hidden");
  if (isEditingHistory) {
    editHistoryBtn?.classList.add("hidden");
    historyActions?.classList.remove("hidden");
    updateDeleteSelectedBtn();
  } else {
    clearHistorySelection();
    editHistoryBtn?.classList.remove("hidden");
    historyActions?.classList.add("hidden");
  }

  list = document.createElement("div");
  list.className = "history-list";

  let renderedIndex = 0;
  let sentinel: HTMLDivElement | null = null;

  const renderBatch = () => {
    const end = Math.min(renderedIndex + BATCH_SIZE, history.length);
    for (let i = renderedIndex; i < end; i++) {
      list.appendChild(
        createHistoryCard(
          history[i],
          activeUrl,
          isEditingHistory,
          onItemClick,
          onDeleteClick,
        ),
      );
    }
    renderedIndex = end;

    if (renderedIndex < history.length) {
      if (!sentinel) {
        sentinel = document.createElement("div");
        sentinel.className = "history-sentinel";
        sentinel.style.height = "20px";
        if (typeof IntersectionObserver !== "undefined") {
          historyObserver = new IntersectionObserver(
            (entries) => {
              if (entries[0]?.isIntersecting) {
                renderBatch();
              }
            },
            { rootMargin: "800px" },
          );
          historyObserver.observe(sentinel);
        }
      }
      list.appendChild(sentinel);
    } else if (sentinel) {
      sentinel.remove();
      if (historyObserver) {
        historyObserver.disconnect();
        historyObserver = null;
      }
    }
  };

  renderBatch();
  historyPage.appendChild(list);
}

// Re-exports for backward compatibility with importers
export {
  setCurrentLang,
  setCurrentSlideIndex,
  setSlideData,
} from "./modules/core.ts";
export {
  updateSliderUI,
  renderResult,
  renderMediaSlides,
} from "./ui/result.ts";
export { showModal } from "./ui/resultModal.ts";
export { escapeHtml };
export {
  startNativeDownload,
  cancelCurrentDownload,
} from "./ui/nativeDownload.ts";
