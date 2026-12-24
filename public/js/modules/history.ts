// history.js — history CRUD, callbacks, auto-clear
import { translations, t } from "../i18n/index.ts";
import {
  getVideoThumbnail,
  getNativeVideoThumbnail,
  Filesystem,
  cleanUrl,
  triggerHaptic,
  showToast,
  sharedStoragePath,
  statSavedFile,
} from "../utils/index.ts";
import { getJobs, getQueues } from "../downloader/jobs.ts";
import {
  showModal,
  renderHistory,
  setUIState,
  selectedHistoryUrls,
  clearHistorySelection,
} from "../ui.ts";
import { showConfirm } from "./modals.ts";
import {
  currentLang,
  downloadBtn,
  editHistoryBtn,
  doneEditBtn,
  clearAllBtn,
  setIsEditingHistory,
  switchToSingleMode,
} from "./core.ts";
import { clearCacheSilently, updateStorageInfo } from "./settings/storage.ts";

type LocalFile = { path?: string; uri?: string; name?: string; type?: string; title?: string; thumbnail?: string | null };
type HistoryDownload = { url?: string; localUrl?: string; localSrc?: string; localPath?: string; path?: string; uri?: string };
type HistoryItem = {
  id?: string | number;
  title?: string;
  url: string;
  sourceUrl?: string;
  thumbnail?: string | null;
  localThumbnail?: string | null;
  localFiles?: LocalFile[];
  localUri?: string | null;
  localPath?: string;
  downloads?: HistoryDownload[];
  favorite?: boolean;
  favTimestamp?: number;
  timestamp?: number;
  date?: string;
  thumbVersion?: number;
};
type ScrapeResult = { title?: string; thumbnail?: string | null; sourceUrl?: string; downloads?: HistoryDownload[] };

export function sanitizeHistoryStorage() {
  try {
    const raw = localStorage.getItem("mori_history");
    if (raw && (raw.includes("data:image/") || raw.length > 300000)) {
      const history = JSON.parse(raw);
      let changed = false;
      const cleaned = history.map((item: HistoryItem) => {
        const copy = { ...item };
        if (
          typeof copy.thumbnail === "string" &&
          copy.thumbnail.startsWith("data:") &&
          copy.thumbnail.length > 10000
        ) {
          copy.thumbnail = null;
          changed = true;
        }
        if (
          typeof copy.localThumbnail === "string" &&
          copy.localThumbnail.startsWith("data:") &&
          copy.localThumbnail.length > 10000
        ) {
          copy.localThumbnail = null;
          changed = true;
        }
        if (Array.isArray(copy.localFiles)) {
          copy.localFiles = copy.localFiles.map((f) => {
            if (
              typeof f.thumbnail === "string" &&
              f.thumbnail.startsWith("data:") &&
              f.thumbnail.length > 10000
            ) {
              changed = true;
              return { ...f, thumbnail: null };
            }
            return f;
          });
        }
        return copy;
      });
      if (changed) {
        localStorage.setItem("mori_history", JSON.stringify(cleaned));
      }
    }
  } catch (e) {
    console.warn("[Mori History] sanitizeHistoryStorage failed:", e);
  }
}
sanitizeHistoryStorage();

// Under quota pressure, older non-favorites drop remote download links (they expire) but keep saved-file ones
function compactOldDownloads(items: HistoryItem[]) {
  return items.map((item, idx) => {
    if (idx < 20 || item.favorite || !Array.isArray(item.downloads)) return item;
    return {
      ...item,
      downloads: item.downloads.filter(
        (d) => d && (d.localUrl || d.localSrc || d.localPath || d.path || d.uri),
      ),
    };
  });
}

function notifyHistoryTrimmed(before: number, after: number) {
  const removed = before - after;
  if (removed <= 0) return;
  const template =
    translations[currentLang as keyof typeof translations]?.["toast-history-trimmed"] ||
    "Storage full: removed ${count} oldest history entries";
  showToast(template.replace("${count}", removed as unknown as string));
}

// A corrupt value reads as empty instead of breaking every history reader
export function getHistory<T = HistoryItem>(): T[] {
  try {
    const parsed = JSON.parse(localStorage.getItem("mori_history") || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (_) {
    return [];
  }
}

export function safeSetHistory(history: HistoryItem[]) {
  if (!Array.isArray(history)) return false;
  const sanitized = history.map((item) => {
    let copy = item;
    const hasBigThumb =
      (typeof copy.thumbnail === "string" &&
        copy.thumbnail.startsWith("data:") &&
        copy.thumbnail.length > 10000) ||
      (typeof copy.localThumbnail === "string" &&
        copy.localThumbnail.startsWith("data:") &&
        copy.localThumbnail.length > 10000);
    const hasBigFileThumb =
      Array.isArray(copy.localFiles) &&
      copy.localFiles.some(
        (f) =>
          typeof f.thumbnail === "string" &&
          f.thumbnail.startsWith("data:") &&
          f.thumbnail.length > 10000,
      );

    if (hasBigThumb || hasBigFileThumb) {
      copy = { ...copy };
      if (
        typeof copy.thumbnail === "string" &&
        copy.thumbnail.startsWith("data:") &&
        copy.thumbnail.length > 10000
      ) {
        copy.thumbnail = null;
      }
      if (
        typeof copy.localThumbnail === "string" &&
        copy.localThumbnail.startsWith("data:") &&
        copy.localThumbnail.length > 10000
      ) {
        copy.localThumbnail = null;
      }
      if (Array.isArray(copy.localFiles)) {
        copy.localFiles = copy.localFiles.map((f) => ({
          ...f,
          thumbnail:
            typeof f.thumbnail === "string" &&
            f.thumbnail.startsWith("data:") &&
            f.thumbnail.length > 10000
              ? null
              : f.thumbnail,
        }));
      }
    }
    return copy;
  });

  try {
    localStorage.setItem("mori_history", JSON.stringify(sanitized));
    return true;
  } catch (quotaErr) {
    console.warn(
      "[Mori History] LocalStorage quota exceeded, initiating progressive cleanup...",
      quotaErr,
    );

    try {
      const pruned = history.map((item, idx) => {
        const copy = { ...item };
        if (
          typeof copy.thumbnail === "string" &&
          copy.thumbnail.startsWith("data:") &&
          (idx > 5 || copy.thumbnail.length > 20000)
        ) {
          copy.thumbnail = null;
        }
        if (
          typeof copy.localThumbnail === "string" &&
          copy.localThumbnail.startsWith("data:") &&
          (idx > 5 || copy.localThumbnail.length > 20000)
        ) {
          copy.localThumbnail = null;
        }
        if (Array.isArray(copy.localFiles)) {
          copy.localFiles = copy.localFiles.map((f) => ({
            ...f,
            thumbnail:
              typeof f.thumbnail === "string" &&
              f.thumbnail.startsWith("data:") &&
              (idx > 5 || f.thumbnail.length > 20000)
                ? null
                : f.thumbnail,
          }));
        }
        return copy;
      });
      try {
        localStorage.setItem("mori_history", JSON.stringify(pruned));
      } catch (_) {
        localStorage.setItem(
          "mori_history",
          JSON.stringify(compactOldDownloads(pruned)),
        );
      }
      return true;
    } catch (e2) {
      console.warn(
        "[Mori History] Tier 2 cleanup: stripping all data URLs and compacting...",
        e2,
      );
      try {
        const stripped = compactOldDownloads(history).map((item) => {
          const copy = { ...item };
          if (
            typeof copy.thumbnail === "string" &&
            copy.thumbnail.startsWith("data:")
          )
            copy.thumbnail = null;
          if (
            typeof copy.localThumbnail === "string" &&
            copy.localThumbnail.startsWith("data:")
          )
            copy.localThumbnail = null;
          if (Array.isArray(copy.localFiles)) {
            copy.localFiles = copy.localFiles.map((f) => ({
              ...f,
              thumbnail:
                typeof f.thumbnail === "string" &&
                f.thumbnail.startsWith("data:")
                  ? null
                  : f.thumbnail,
            }));
          }
          if (Array.isArray(copy.downloads) && copy.downloads.length > 10) {
            copy.downloads = copy.downloads.slice(0, 10);
          }
          return copy;
        });

        const favs = stripped.filter((h) => h.favorite);
        const nonFavs = stripped.filter((h) => !h.favorite);
        const consolidated = [
          ...favs,
          ...nonFavs.slice(0, Math.max(10, 50 - favs.length)),
        ];
        localStorage.setItem("mori_history", JSON.stringify(consolidated));
        notifyHistoryTrimmed(history.length, consolidated.length);
        return true;
      } catch (e3) {
        console.error(
          "[Mori History] Tier 3 cleanup: preserving favorites only...",
          e3,
        );
        try {
          const favsOnly = history
            .filter((h) => h.favorite)
            .map((h) => ({
              title: h.title,
              url: h.url,
              sourceUrl: h.sourceUrl,
              favorite: true,
              timestamp: h.timestamp || Date.now(),
              favTimestamp: h.favTimestamp || Date.now(),
              localFiles: (h.localFiles || []).map((f) => ({
                path: f.path,
                uri: f.uri,
                type: f.type,
                title: f.title,
              })),
            }));
          localStorage.setItem(
            "mori_history",
            JSON.stringify(favsOnly.slice(0, 30)),
          );
          notifyHistoryTrimmed(history.length, Math.min(favsOnly.length, 30));
          return true;
        } catch (_) {
          return false;
        }
      }
    }
  }
}
window.safeSetMoriHistory = safeSetHistory;

async function deleteHistoryThumbs(items: HistoryItem[]) {
  if (!Filesystem) return;
  const thumbs = [];
  for (const item of items) {
    thumbs.push(item.thumbnail, item.localThumbnail);
    for (const f of item.localFiles || []) thumbs.push(f.thumbnail);
  }
  for (const thumb of thumbs) {
    if (thumb && thumb.startsWith("thumb_")) {
      try {
        await Filesystem.deleteFile({ path: thumb, directory: "CACHE" });
      } catch (e) {}
    }
  }
}

// History Edit Handlers
editHistoryBtn?.addEventListener("click", () => {
  clearHistorySelection();
  setIsEditingHistory(true);
  setUIState({ isEditingHistory: true });
  renderHistory(onHistoryItemClick, onHistoryDeleteClick);
});

doneEditBtn?.addEventListener("click", () => {
  clearHistorySelection();
  setIsEditingHistory(false);
  setUIState({ isEditingHistory: false });
  renderHistory(onHistoryItemClick, onHistoryDeleteClick);
});

document
  .getElementById("deleteSelectedHistoryBtn")
  ?.addEventListener("click", () => {
    const count = selectedHistoryUrls.size;
    if (count === 0) return;
    showConfirm(
      t("btn-delete-selected", { count }),
      t("msg-delete-selected-confirm", { count }),
      async () => {
        const history = getHistory();
        const keyOf = (h: HistoryItem) => String(h.id ?? h.url);
        const toDelete = history.filter((h: HistoryItem) =>
          selectedHistoryUrls.has(keyOf(h)),
        );
        await deleteHistoryThumbs(toDelete);
        const remaining = history.filter(
          (h: HistoryItem) => !selectedHistoryUrls.has(keyOf(h)),
        );
        safeSetHistory(remaining);
        clearHistorySelection();
        setIsEditingHistory(false);
        setUIState({ isEditingHistory: false });
        renderHistory(onHistoryItemClick, onHistoryDeleteClick);
      },
    );
  });

/** Entries with nothing on this device. Favorites, unfinished downloads and files Mori cannot check are left out. */
export async function findHistoryWithoutFiles() {
  const bridge = window.MoriMainBridge;
  const pending = new Set(
    [...getJobs(), ...getQueues().flatMap((q) => q.files)].map((f) => cleanUrl(f.sourceUrl || f.url)),
  );
  const neverSaved = new Set<HistoryItem>();
  const gone = new Set<HistoryItem>();
  const history: HistoryItem[] = getHistory();

  await Promise.all(
    history.map(async (item) => {
      if (item.favorite || pending.has(cleanUrl(item.url))) return;
      const files = (item.localFiles || []).map((f) => f.path || f.uri);
      if (!files.length && item.localUri) files.push(item.localUri);
      if (!files.length) {
        neverSaved.add(item);
        return;
      }
      if (!Filesystem) return;
      for (const file of files) {
        const path = sharedStoragePath(file);
        if (!path || (await statSavedFile(path))) return;
        // Android hides PDFs of an earlier install even with media access
        if (/\.pdf$/i.test(path) && bridge?.hasAllFilesPermission?.() === false) return;
      }
      gone.add(item);
    }),
  );

  // Without media access a hidden file looks deleted
  const needsAccess = gone.size > 0 && bridge?.requestMediaPermission?.() === false;
  return {
    items: history.filter((h) => neverSaved.has(h) || (!needsAccess && gone.has(h))),
    needsAccess,
  };
}

const cleanHistoryBtn = document.getElementById("cleanHistoryBtn") as HTMLButtonElement | null;
cleanHistoryBtn?.addEventListener("click", async () => {
  cleanHistoryBtn.disabled = true;
  const { items, needsAccess } = await findHistoryWithoutFiles().finally(() => {
    cleanHistoryBtn.disabled = false;
  });
  if (needsAccess) showToast(t("toast-clean-history-access"));
  if (items.length === 0) {
    if (!needsAccess) showToast(t("toast-clean-history-none"));
    return;
  }

  // The file count keeps an entry whose download finishes while the dialog is open
  const keyOf = (h: HistoryItem) => `${h.id ?? h.url} ${h.localFiles?.length || 0}`;
  const keys = new Set(items.map(keyOf));
  showConfirm(t("btn-clean-history"), t("msg-clean-history-confirm", { count: items.length }), async () => {
    await deleteHistoryThumbs(items);
    safeSetHistory(getHistory().filter((h: HistoryItem) => h.favorite || !keys.has(keyOf(h))));
    clearHistorySelection();
    setIsEditingHistory(false);
    setUIState({ isEditingHistory: false });
    renderHistory(onHistoryItemClick, onHistoryDeleteClick);
  });
});

clearAllBtn?.addEventListener("click", () => {
  showConfirm(
    translations[currentLang as keyof typeof translations]["btn-clear-all"] || "Clear all",
    translations[currentLang as keyof typeof translations]["msg-clear-all-confirm"] ||
      "Are you sure you want to delete all download history?",
    async () => {
      const history = getHistory();
      await deleteHistoryThumbs(history);

      localStorage.removeItem("mori_history");
      clearHistorySelection();
      setIsEditingHistory(false);
      setUIState({ isEditingHistory: false });
      renderHistory(onHistoryItemClick, onHistoryDeleteClick);
    },
  );
});

// History Callbacks
export function onHistoryItemClick(item: HistoryItem) {
  showModal(item, (url: string) => {
    switchToSingleMode(url);
    document.querySelector<HTMLElement>('.nav-item[data-page="home"]')?.click();
    downloadBtn.click();
  });
}

export async function onHistoryDeleteClick(itemKey: string) {
  showConfirm(
    translations[currentLang as keyof typeof translations]["btn-delete"] || "Delete",
    translations[currentLang as keyof typeof translations]["msg-delete-item-confirm"] ||
      "Remove this item from history?",
    async () => {
      let history = getHistory();
      const target = String(itemKey);
      const index = history.findIndex((h: HistoryItem) => String(h.id ?? h.url) === target);
      if (index === -1) return;
      const itemToDelete = history[index];

      await deleteHistoryThumbs([itemToDelete]);

      selectedHistoryUrls.delete(target);
      history.splice(index, 1);
      safeSetHistory(history);
      renderHistory(onHistoryItemClick, onHistoryDeleteClick);
    },
  );
}

export function toggleFavorite(url: string) {
  if (!url) return false;
  let history = getHistory();
  const target = cleanUrl(url);
  const index = history.findIndex(
    (h: HistoryItem) =>
      h.url === url ||
      (h.sourceUrl && h.sourceUrl === url) ||
      cleanUrl(h.url) === target ||
      (h.sourceUrl && cleanUrl(h.sourceUrl) === target),
  );
  if (index === -1) return false;

  const item = history[index];
  const isNowFav = !item.favorite;
  item.favorite = isNowFav;
  item.favTimestamp = isNowFav ? Date.now() : 0;

  history.splice(index, 1);

  if (isNowFav) {
    history.unshift(item);
  } else {
    const firstNonFavIdx = history.findIndex((h: HistoryItem) => !h.favorite);
    if (firstNonFavIdx === -1) {
      history.push(item);
    } else {
      history.splice(firstNonFavIdx, 0, item);
    }
  }

  safeSetHistory(history);
  renderHistory(onHistoryItemClick, onHistoryDeleteClick);
  triggerHaptic?.();

  window.dispatchEvent(
    new CustomEvent("mori_favorite_toggled", {
      detail: { url: item.url, favorite: isNowFav, item },
    }),
  );

  return isNowFav;
}
window.toggleMoriFavorite = toggleFavorite;

// Global Event for File Saved (Syncing UI and History)
if (localStorage.getItem("mori_unread_history") === "true") {
  document.body?.classList.add("has-unread-history");
}

window.addEventListener("mori_file_saved", async (e: Event) => {
  if (localStorage.getItem("mori_incognito") === "true") return;
  if (document.body?.dataset?.page !== "history") {
    document.body?.classList.add("has-unread-history");
    localStorage.setItem("mori_unread_history", "true");
  }
  const { url, path, uri } = (e as CustomEvent).detail;
  const target = cleanUrl(url);
  let history = getHistory();

  const isVideo = /\.(mp4|webm|mov|mkv|m4v|3gp|flv)(\?|#|$)/i.test(path);
  const isAudio = /\.(mp3|wav|m4a|aac|flac|ogg|opus|weba)(\?|#|$)/i.test(path);
  const isImage = /\.(jpe?g|png|webp|gif|svg|avif|bmp)(\?|#|$)/i.test(path);
  const isPdf = /\.pdf(\?|#|$)/i.test(path);
  const fileType =
    (e as CustomEvent).detail.type ||
    (isVideo ? "VIDEO" : isAudio ? "MP3" : isPdf ? "PDF" : isImage ? "IMAGE" : "FILE");
  const fileUri = uri || path;

  let itemThumb = (e as CustomEvent).detail.thumbnail || null;
  if (
    typeof itemThumb === "string" &&
    itemThumb.startsWith("data:") &&
    itemThumb.length > 25000
  ) {
    itemThumb = null;
  }
  const itemTitle =
    (e as CustomEvent).detail.title || (path ? path.split("/").pop() : "") || "Downloaded Media";

  let matched = false;
  history = history.map((item: HistoryItem, index: number) => {
    const itemClean = cleanUrl(item.url);
    const sourceClean = item.sourceUrl ? cleanUrl(item.sourceUrl) : "";
    const isUrlMatch =
      (itemClean && itemClean === target) ||
      (sourceClean && sourceClean === target) ||
      (item.url && item.url === url) ||
      (item.url && item.url.includes(url)) ||
      (url && url.includes(item.url)) ||
      (item.sourceUrl &&
        (item.sourceUrl.includes(url) || url.includes(item.sourceUrl)));

    if (!matched && isUrlMatch) {
      matched = true;
      const localFiles = item.localFiles || [];
      const trackTitle = (e as CustomEvent).detail.title;
      const thumb = item.thumbnail || item.localThumbnail || itemThumb;
      if (!localFiles.find((f: LocalFile) => f.path === path)) {
        localFiles.push({
          path,
          uri: fileUri,
          type: fileType,
          thumbnail: thumb,
          title: trackTitle || item.title,
        });
      }
      // Keep the playlist's own title and thumbnail
      return {
        ...item,
        thumbnail: item.thumbnail || itemThumb,
        localFiles,
        localUri: fileUri,
      };
    }
    return item;
  });

  if (!matched) {
    const fileItem = {
      path,
      uri: fileUri,
      type: fileType,
      thumbnail: itemThumb,
      title: itemTitle,
    };
    const newItem = {
      title: itemTitle,
      thumbnail: itemThumb,
      url: url,
      sourceUrl: (e as CustomEvent).detail.sourceUrl || url,
      timestamp: Date.now(),
      downloads: [],
      localFiles: [fileItem],
      localUri: fileUri,
      localThumbnail: itemThumb,
      favorite: false,
      favTimestamp: 0,
    };
    history.unshift(newItem);
  }

  const limitVal = localStorage.getItem("mori_history_limit") || "unlimited";
  if (limitVal !== "unlimited") {
    const maxItems = parseInt(limitVal, 10);
    if (!isNaN(maxItems) && history.length > maxItems) {
      history = history.slice(0, maxItems);
    }
  }

  safeSetHistory(history);
  renderHistory(onHistoryItemClick, onHistoryDeleteClick);

  if (isVideo) {
    try {
      let localThumbnail = null;
      if (window.MoriMainBridge?.getVideoThumbnailAsync) {
        localThumbnail = await getNativeVideoThumbnail(path || fileUri);
      }

      if (!localThumbnail && window.Capacitor) {
        const videoSrc = window.Capacitor.convertFileSrc(fileUri);
        localThumbnail = await getVideoThumbnail(videoSrc).catch(() => null);
      }

      const isValidThumb = (t: unknown) => typeof t === "string" && t.length > 0 && !t.startsWith("thumb_");

      if (!localThumbnail || !isValidThumb(localThumbnail)) {
        history = getHistory();
        const found = history.find(
          (h: HistoryItem) => (target && cleanUrl(h.url) === target) || h.url === url,
        );
        if (found?.thumbnail && isValidThumb(found.thumbnail)) {
          localThumbnail = found.thumbnail;
        }
      }

      if (localThumbnail && isValidThumb(localThumbnail)) {
        history = getHistory();
        history = history.map((item: HistoryItem) => {
          if ((target && cleanUrl(item.url) === target) || item.url === url) {
            const localFiles = item.localFiles || [];
            localFiles.forEach((f) => {
              if (f.path === path) f.thumbnail = localThumbnail;
            });
            const keepOriginalThumb = isValidThumb(item.thumbnail) ? item.thumbnail : localThumbnail;
            return {
              ...item,
              localFiles,
              localThumbnail: localThumbnail,
              thumbnail: keepOriginalThumb,
              thumbVersion: 5,
              versionCode: 26,
              versionName: "4.10.0",
              thumbRepaired: true,
            };
          }
          return item;
        });
        safeSetHistory(history);
        renderHistory(onHistoryItemClick, onHistoryDeleteClick);
      }
    } catch (err) {
      console.warn("Failed to generate video thumbnail", err);
    }
  }

  updateStorageInfo();
});

export function saveToHistory(result: ScrapeResult, url: string) {
  if (localStorage.getItem("mori_incognito") === "true") return;
  let history = getHistory();

  let cleanTitle = (result.title || "Content")
    .replace(/#[^\s#]+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();

  // Match existing entries by cleaned URL
  const targetUrl = cleanUrl(url);
  const existingIndex = history.findIndex((h: HistoryItem) => cleanUrl(h.url) === targetUrl);
  const existingItem = existingIndex !== -1 ? history[existingIndex] : null;

  let thumb = result.thumbnail;
  if (
    typeof thumb === "string" &&
    thumb.startsWith("data:") &&
    thumb.length > 25000
  ) {
    thumb = null;
  }

  const newItem = {
    title: cleanTitle,
    thumbnail: thumb,
    url: url, // Keep the latest URL version
    sourceUrl: result.sourceUrl || url,
    timestamp: Date.now(),
    downloads:
      result.downloads || (existingItem ? existingItem.downloads || [] : []),
    localFiles: existingItem ? existingItem.localFiles || [] : [],
    localUri: existingItem ? existingItem.localUri : null,
    localThumbnail: existingItem ? existingItem.localThumbnail : null,
    favorite: existingItem ? existingItem.favorite || false : false,
    favTimestamp: existingItem ? existingItem.favTimestamp || 0 : 0,
  };

  if (existingIndex !== -1) {
    history.splice(existingIndex, 1);
  }

  if (newItem.favorite) {
    history.unshift(newItem);
  } else {
    const firstNonFavIdx = history.findIndex((h: HistoryItem) => !h.favorite);
    if (firstNonFavIdx === -1) {
      history.unshift(newItem);
    } else {
      history.splice(firstNonFavIdx, 0, newItem);
    }
  }

  const limitVal = localStorage.getItem("mori_history_limit") || "unlimited";
  if (limitVal !== "unlimited") {
    let maxItems = 100;
    const parsed = parseInt(limitVal, 10);
    if (!isNaN(parsed) && parsed > 0) maxItems = parsed;
    history = history.slice(0, maxItems);
  }
  safeSetHistory(history);

  if (typeof renderHistory === "function") {
    renderHistory(onHistoryItemClick, onHistoryDeleteClick);
  }
  return newItem;
}

// Drops entries older than the configured days, favorites are kept
export async function autoClearOldHistory() {
  const daysVal = localStorage.getItem("mori_auto_clear_days") || "off";
  if (daysVal === "off") return;

  const days = parseInt(daysVal, 10);
  if (isNaN(days) || days <= 0) return;

  let history = getHistory();
  const cutoffTime = days * 24 * 60 * 60 * 1000;
  const now = Date.now();

  const filtered = history.filter((item: HistoryItem) => {
    if (item.favorite) return true;
    const time =
      item.timestamp || (item.date ? new Date(item.date).getTime() : 0);
    // Unknown age (no timestamp/date): keep it rather than guess
    if (!time || isNaN(time)) return true;
    return now - time < cutoffTime;
  });

  if (filtered.length !== history.length) {
    console.log(
      `[CLEANUP] Removed ${history.length - filtered.length} old history items older than ${days} days`,
    );
    safeSetHistory(filtered);
    renderHistory(onHistoryItemClick, onHistoryDeleteClick);

    // Delete orphaned thumbnail files to prevent storage bloat
    if (Filesystem) {
      const removed = history.filter((item: HistoryItem) => !filtered.includes(item));
      for (const item of removed) {
        const thumbs = [
          item.thumbnail,
          item.localThumbnail,
          ...(item.localFiles || []).map((f: LocalFile) => f.thumbnail),
        ];
        for (const t of thumbs) {
          if (t && t.startsWith("thumb_") && Filesystem) {
            try {
              await Filesystem.deleteFile({
                path: t,
                directory: "CACHE",
              });
            } catch (e) {}
          }
        }
      }
    }
  }
}

export function autoClearOldCache() {
  const cacheDaysVal =
    localStorage.getItem("mori_auto_clear_cache_days") || "off";
  if (cacheDaysVal === "off") return;

  const days = parseInt(cacheDaysVal, 10);
  if (isNaN(days) || days <= 0) return;

  const lastCleanup = parseInt(
    localStorage.getItem("mori_last_cache_cleanup_ts") || "0",
    10,
  );
  const cutoffTime = days * 24 * 60 * 60 * 1000;
  const now = Date.now();

  if (now - lastCleanup >= cutoffTime) {
    console.log(
      `[CLEANUP] Executing auto clear cache (retention: ${days} days)`,
    );
    clearCacheSilently();
    localStorage.setItem("mori_last_cache_cleanup_ts", String(now));
  }
}

let isRefreshingThumbnails = false;
export function refreshAllVideoThumbnails() {
  if (!window.MoriMainBridge?.getVideoThumbnailAsync || isRefreshingThumbnails)
    return;
  try {
    const modalOverlay = document.getElementById("modalOverlay");
    if (
      window._moriIsModalOpen ||
      (modalOverlay &&
        !modalOverlay.classList.contains("hidden") &&
        modalOverlay.style.display !== "none")
    ) {
      setTimeout(refreshAllVideoThumbnails, 3000);
      return;
    }

    const raw = localStorage.getItem("mori_history");
    if (!raw) return;
    let history = JSON.parse(raw);

    const pendingIndices: number[] = [];
    for (let i = 0; i < history.length; i++) {
      const item = history[i];
      const hasVideo =
        (item.localFiles &&
          item.localFiles.some(
            (f: LocalFile) =>
              f.type === "VIDEO" ||
              /\.(mp4|mov|mkv|webm)/i.test(f.path || f.name || ""),
          )) ||
        (item.localUri && /\.(mp4|mov|mkv|webm)/i.test(item.localUri));
      if (!hasVideo) {
        if (item.thumbVersion !== 5) item.thumbVersion = 5;
        continue;
      }
      const hasBadThumb =
        !item.localThumbnail ||
        (item.localThumbnail.startsWith("thumb_") &&
          !item.localThumbnail.includes("/")) ||
        (item.thumbnail?.startsWith("thumb_") &&
          !item.thumbnail.includes("/"));
      if (item.thumbVersion !== 5 && hasBadThumb) {
        pendingIndices.push(i);
        if (pendingIndices.length >= 6) break;
      }
    }

    if (pendingIndices.length === 0) return;

    isRefreshingThumbnails = true;

    const processNext = async (idxListIndex: number) => {
      const currentModal = document.getElementById("modalOverlay");
      if (
        window._moriIsModalOpen ||
        (currentModal &&
          !currentModal.classList.contains("hidden") &&
          currentModal.style.display !== "none")
      ) {
        setTimeout(() => processNext(idxListIndex), 3000);
        return;
      }

      if (idxListIndex >= pendingIndices.length) {
        isRefreshingThumbnails = false;
        return;
      }

      const itemIdx = pendingIndices[idxListIndex];
      const currentHistory = getHistory();
      if (!currentHistory[itemIdx]) {
        setTimeout(() => processNext(idxListIndex + 1), 300);
        return;
      }

      const item = currentHistory[itemIdx];
      let videoPath = null;
      if (item.localFiles && item.localFiles.length > 0) {
        const vf = item.localFiles.find(
          (f: LocalFile) =>
            f.type === "VIDEO" ||
            /\.(mp4|mov|mkv|webm)/i.test(f.path || f.name || ""),
        );
        if (vf) videoPath = vf.path || vf.uri;
      }
      if (
        !videoPath &&
        item.localUri &&
        /\.(mp4|mov|mkv|webm)/i.test(item.localUri)
      ) {
        videoPath = item.localUri;
      }

      if (videoPath) {
        try {
          let freshThumb: string | null = null;
          if (window.MoriMainBridge?.getVideoThumbnailAsync) {
            freshThumb = await getNativeVideoThumbnail(videoPath);
          }
          if (freshThumb && !freshThumb.startsWith("thumb_")) {
            item.localThumbnail = freshThumb;
            if (!item.thumbnail || item.thumbnail.startsWith("thumb_")) {
              item.thumbnail = freshThumb;
            }
            if (item.localFiles) {
              item.localFiles.forEach((f: LocalFile) => {
                if (f.path === videoPath || f.uri === videoPath)
                  f.thumbnail = freshThumb;
              });
            }
          }
        } catch (_) {}
      }
      item.thumbVersion = 5;
      safeSetHistory(currentHistory);

      const historyList = document.querySelector(".history-list");
      if (historyList) {
        const cards = historyList.querySelectorAll(".history-item");
        if (cards[itemIdx] && item.localThumbnail) {
          const img = cards[itemIdx].querySelector<HTMLImageElement>(".hist-img");
          if (img) img.src = item.localThumbnail;
        }
      }

      setTimeout(() => processNext(idxListIndex + 1), 400);
    };

    setTimeout(() => processNext(0), 500);
  } catch (err) {
    console.warn("Auto refresh thumbnails error:", err);
    isRefreshingThumbnails = false;
  }
}
