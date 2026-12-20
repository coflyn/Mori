import { translations, t } from "../i18n/index.ts";
import {
  showToast,
  Filesystem,
  requestWakeLock,
  releaseWakeLock,
  checkWifiOnlyGuard,
  normalizePathInput,
} from "../utils/index.ts";
import { currentLang } from "../modules/core.ts";
import {
  resolveExtension,
  sanitizeTitle,
  generateFileName,
  detectPlatformFolder,
  resolveUniqueFileName,
  releaseFileName,
} from "../downloader/filename.ts";
import { cleanDownloadUrl, buildDownloadHeaders } from "../downloader/headers.ts";
import { needsAsyncResolving, resolveDownloadUrl } from "../downloader/resolver.ts";
import { saveToStorage } from "../downloader/storage.ts";
import { handlePostDownload } from "../downloader/postProcess.ts";
import { downloadBubble } from "./downloadBubble.ts";
import { formatBytes } from "../downloader/size.ts";

export function cancelCurrentDownload() {
  window._moriDownloadCancelled = true;
  // Dispatch event so history spinner can be cleared
  window.dispatchEvent(new CustomEvent("mori_download_cancelled"));
}

// Expose globally so cancellation can be called from anywhere
window._moriCancelDownload = cancelCurrentDownload;

function handleCancelCleanup(
  btn: HTMLButtonElement | null,
  originalContent: string,
  progressContainer: HTMLElement | null,
) {
  if (btn) {
    btn.disabled = false;
    btn.innerHTML = originalContent;
  }
  if (progressContainer) progressContainer.classList.add("hidden");
}

type NativeDownloadMeta = {
  cancelToken?: { cancelled: boolean };
  headers?: Record<string, string>;
  title?: string;
  thumbnail?: string | null;
  type?: string;
};

type NativeDownloadArgs =
  Parameters<typeof runNativeDownload> extends [unknown, ...infer Rest] ? Rest : never;

export async function startNativeDownload(...args: NativeDownloadArgs) {
  // Holds the filename this download reserved, so it is freed however the download ends.
  const reservation: { key: string | null } = { key: null };
  try {
    return await runNativeDownload(reservation, ...args);
  } finally {
    releaseFileName(reservation.key);
  }
}

async function runNativeDownload(
  reservation: { key: string | null },
  url: string,
  type: string,
  title: string | null | undefined,
  btn: HTMLButtonElement | null,
  sourceUrl: string | null | undefined,
  resetCancelFlag = true,
  meta: NativeDownloadMeta = {},
) {
  if (!url || typeof url !== "string" || !url.trim()) {
    showToast(
      (translations[currentLang]?.["label-error"] || "Error") +
        ": Invalid download link",
    );
    return { success: false, error: "Invalid download link" };
  }

  if (!(await checkWifiOnlyGuard())) {
    return { success: false, error: "Wifi only guard" };
  }

  if (
    url.startsWith("file://") ||
    url.includes("_capacitor_file_") ||
    url.startsWith("content://")
  ) {
    showToast(t("toast-already-local"));
    return { success: true, skipped: true };
  }

  if (localStorage.getItem("mori_skip_duplicate") === "true") {
    try {
      const targetCheck = (sourceUrl || url).trim().replace(/\/+$/, "");
      const hist = JSON.parse(localStorage.getItem("mori_history") || "[]");
      const dup = Array.isArray(hist)
        ? hist.find(
            (h) =>
              typeof h?.url === "string" &&
              h.url.trim().replace(/\/+$/, "") === targetCheck,
          )
        : null;
      if (dup) {
        let existsOnDisk = !Filesystem;
        const candidatePath =
          dup.localPath ||
          (Array.isArray(dup.localFiles) && dup.localFiles[0]?.path) ||
          "";
        if (Filesystem && candidatePath) {
          const dirs = ["EXTERNAL_STORAGE", "DOCUMENTS", "EXTERNAL"];
          for (const d of dirs) {
            const st = await Filesystem.stat({
              path: candidatePath,
              directory: d,
            }).catch(() => null);
            if (st) {
              existsOnDisk = true;
              break;
            }
          }
        }
        if (existsOnDisk) {
          showToast(t("toast-duplicate-skipped"));
          return { success: true, skipped: true };
        }
      }
    } catch (_) {}
  }

  if (!Filesystem) {
    try {
      if (!url.startsWith("blob:") && !url.startsWith("data:")) {
        const blobRes = await fetch(url).catch(() => null);
        if (blobRes && blobRes.ok) {
          const blobData = await blobRes.blob();
          const blobUrl = URL.createObjectURL(blobData);
          const ext = resolveExtension(type, url);
          const sanitizedTitle = sanitizeTitle(title, type);
          const fileName = generateFileName(
            sanitizedTitle,
            ext,
            sourceUrl,
            url,
            type,
          );
          const a = document.createElement("a");
          a.href = blobUrl;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
          return { success: true };
        }
      }
    } catch (_) {}
    try {
      const a = document.createElement("a");
      a.href = url;
      a.download = "";
      a.target = "_blank";
      a.click();
    } catch (_) {
      window.open(url, "_blank");
    }
    return { success: true };
  }

  if (resetCancelFlag) {
    window._moriDownloadCancelled = false;
  }
  // meta.cancelToken lets a batch/playlist cancel only its own downloads
  const isCancelled = () =>
    Boolean(window._moriDownloadCancelled || meta?.cancelToken?.cancelled);
  if (isCancelled()) {
    return { success: false, error: "Cancelled" };
  }

  window._moriActiveDownloadUrl = sourceUrl || url;
  window.dispatchEvent(
    new CustomEvent("mori_download_started", {
      detail: { url: sourceUrl || url },
    }),
  );

  const progressBar = document.getElementById("progressBar");
  const progressContainer = document.getElementById("progressContainer");
  const originalContent = btn ? btn.innerHTML : "";

  if (window.Capacitor?.getPlatform?.() === "android") {
    try {
      const status = await Filesystem.checkPermissions();
      if (status.publicStorage !== "granted") {
        await Filesystem.requestPermissions().catch(() => {});
      }
    } catch (e) {
      console.warn("Permission check failed", e);
    }
  }

  // Show floating progress toast ONLY AFTER validation and permissions pass
  const platformLabel = (() => {
    const src = (sourceUrl || url || "").toLowerCase();
    if (src.includes("tiktok")) return "TikTok";
    if (src.includes("instagram")) return "Instagram";
    if (src.includes("youtube")) return "YouTube";
    if (src.includes("twitter") || /(?:^|[/.])x\.com(?:[/?#:]|$)/i.test(src))
      return "Twitter";
    if (src.includes("facebook")) return "Facebook";
    if (src.includes("pinterest")) return "Pinterest";
    if (src.includes("douyin")) return "Douyin";
    if (src.includes("bilibili") || src.includes("b23.tv")) return "Bilibili";
    if (src.includes("spotify")) return "Spotify";
    if (src.includes("bandcamp")) return "Bandcamp";
    if (src.includes("pixiv") || src.includes("pximg")) return "Pixiv";
    if (src.includes("xiaohongshu") || src.includes("rednote"))
      return "RedNote";
    if (src.includes("threads")) return "Threads";
    if (src.includes("reddit") || src.includes("redd.it")) return "Reddit";
    if (src.includes("soundcloud")) return "SoundCloud";
    if (src.includes("weibo")) return "Weibo";
    if (
      src.includes("terabox") ||
      src.includes("1024tera") ||
      src.includes("nephobox") ||
      src.includes("4funbox") ||
      src.includes("mirrobox") ||
      src.includes("momerybox") ||
      src.includes("tibibox")
    )
      return "TeraBox";
    if (src.includes("snapchat")) return "Snapchat";
    return "Media";
  })();

  if (window._moriActiveSimInterval) {
    clearInterval(window._moriActiveSimInterval);
    window._moriActiveSimInterval = null;
  }

  window._moriActiveDownloadsCount =
    (window._moriActiveDownloadsCount || 0) + 1;

  const hideProgress = localStorage.getItem("mori_hide_progress") === "true";
  const isMultiDownload =
    window._moriPlaylistDownloading || window._moriActiveDownloadsCount > 1;

  let effectiveTitle = title || "Mori Media";
  const dlId = `dl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let itemCancelled = false;
  let progressListener = null;
  let progressUrl = url;

  const onGlobalCancel = () => {
    itemCancelled = true;
    handleCancelCleanup(btn, originalContent, progressContainer);
  };
  window.addEventListener("mori_download_cancelled", onGlobalCancel, {
    once: true,
  });

  downloadBubble.addDownload({
    id: dlId,
    title: effectiveTitle,
    platform: platformLabel,
    type: type,
    onCancel: () => {
      itemCancelled = true;
    },
  });

  let currentProgressVal = 0;
  let lastNotifUpdate = 0;
  const updateProgress = (
    pct: number,
    statusText?: string,
    badgeText: string | null = null,
  ) => {
    if (typeof pct === "number" && !isNaN(pct)) {
      const maxCap = pct >= 100 ? 100 : 99;
      const targetPct = Math.min(
        maxCap,
        Math.max(currentProgressVal, Math.round(pct)),
      );
      currentProgressVal = targetPct;
    }

    if (
      window.MoriMainBridge?.updateDownloadProgress &&
      !isCancelled() &&
      !itemCancelled
    ) {
      const now = Date.now();
      if (currentProgressVal >= 100 || now - lastNotifUpdate >= 600) {
        lastNotifUpdate = now;
        try {
          const activeCount = window._moriActiveDownloadsCount || 1;
          const notifTitle =
            activeCount > 1
              ? `${effectiveTitle} (${activeCount})`
              : effectiveTitle;
          window.MoriMainBridge.updateDownloadProgress(
            notifTitle,
            currentProgressVal > 0 ? currentProgressVal : -1,
            statusText || `${currentProgressVal}%`,
          );
        } catch (_) {}
      }
    }

    if (hideProgress) return;
    if (progressBar) progressBar.style.width = `${currentProgressVal}%`;
    downloadBubble.updateProgress(
      dlId,
      currentProgressVal,
      statusText,
      badgeText,
    );
    if (btn) {
      const b = btn.querySelector<HTMLElement>(".dl-badge");
      if (b) {
        if (currentProgressVal >= 100) {
          b.textContent = t("status-saved");
        } else if (badgeText) {
          b.textContent = badgeText;
        } else {
          b.textContent = `${currentProgressVal}%`;
        }
      }
    }
  };

  try {
    if (btn) btn.disabled = true;
    if (progressContainer) progressContainer.classList.remove("hidden");
    updateProgress(0, "Downloading...");

    // Acquire Wake Lock & Start Native Foreground Service
    requestWakeLock();
    if (window.MoriMainBridge?.startDownloadService) {
      try {
        window.MoriMainBridge.startDownloadService(
          `Downloading ${platformLabel} ${type || ""}`,
        );
      } catch (e) {
        console.warn("Foreground service start error", e);
      }
    }

    const initialBadge = btn ? btn.querySelector(".dl-badge") : null;
    if (btn) {
      if (initialBadge) {
        initialBadge.textContent = "...";
      } else {
        btn.innerHTML =
          translations[currentLang]?.["btn-processing"] || "Processing...";
      }
    }
    console.log("Starting download for:", url);

    let downloadStartTime = Date.now();
    let lastBytes = 0;
    let lastTime = downloadStartTime;
    let currentSpeedBps = 0;
    let realProgressReceived = false;

    let lastDataTime = Date.now();

    const onRealProgress = (progress: {
      url?: string;
      bytes?: number;
      bytesWritten?: number;
      contentLength?: number;
    }) => {
      if (!progress) return;
      if (isCancelled() || itemCancelled) return;
      if (progress.url && progress.url !== progressUrl) return;
      const bytes = Number(progress.bytes ?? progress.bytesWritten ?? 0);
      const contentLength = Number(progress.contentLength ?? 0);

      if (bytes > 0 || contentLength > 0) {
        realProgressReceived = true;
      }

      const now = Date.now();
      const timeDiff = (now - lastTime) / 1000;
      if (timeDiff >= 0.25) {
        if (bytes > lastBytes) {
          currentSpeedBps = (bytes - lastBytes) / timeDiff;
          lastBytes = bytes;
          lastDataTime = now;
        }
        lastTime = now;
      }

      const elapsedSec = (now - downloadStartTime) / 1000 || 0.001;
      const speed = currentSpeedBps > 0 ? currentSpeedBps : bytes / elapsedSec;

      let pct = 0;
      let statusText = "Downloading...";
      let badgeText: string | null = null;

      if (contentLength > 0) {
        pct = Math.min(99, Math.floor((bytes / contentLength) * 100));
        statusText = `${formatBytes(bytes)} / ${formatBytes(contentLength)} (${formatBytes(speed)}/s)`;
        badgeText = `${pct}%`;
      } else if (bytes > 0) {
        // Unknown total (chunked streams): scaled progress that does not stall at 95%
        const mb = bytes / (1024 * 1024);
        pct = Math.min(94, Math.round(15 + 79 * (mb / (mb + 80))));
        statusText = `${formatBytes(bytes)} (${formatBytes(speed)}/s)`;
        badgeText = formatBytes(bytes);
      }

      if (bytes > 0 && now - lastDataTime > 12000) {
        statusText = `${formatBytes(bytes)} (Stalled...)`;
      }

      updateProgress(pct, statusText, badgeText);
    };

    // Listen for real progress if Filesystem exists
    if (Filesystem?.addListener) {
      try {
        progressListener = await Filesystem.addListener(
          "progress",
          onRealProgress,
        );
      } catch (e) {
        console.warn("Could not attach Filesystem progress listener:", e);
      }
    }

    const ext = resolveExtension(type, url);
    const cleanTypeLabel = (type || "")
      .replace(/\s*\[(MP3|MP4|JPG|PNG|WEBP)\]/gi, "")
      .trim();
    const isTrackType = /^\d+\.\s+/.test(cleanTypeLabel);
    if (isTrackType) {
      effectiveTitle =
        cleanTypeLabel.replace(/^\d+\.\s+/, "").trim() || cleanTypeLabel;
    }

    const sanitizedTitle = sanitizeTitle(title, type);
    let fileName = generateFileName(
      sanitizedTitle,
      ext,
      sourceUrl,
      url,
      type,
    );

    const isAudio = /mp3|audio|128k|48k|m4a|wav|flac/i.test(type);
    const rawVideoFolder = (localStorage.getItem("mori_download_path") || "").trim();
    const rawMusicFolder = (localStorage.getItem("mori_music_path") || "").trim();

    const isAndroid = window.Capacitor?.getPlatform?.() === "android";
    const hasAllFiles = isAndroid && window.MoriMainBridge?.hasAllFilesPermission
      ? window.MoriMainBridge.hasAllFilesPermission()
      : true;

    const defaultVideoFolder = "Download/Mori";
    const defaultMusicFolder = isAndroid ? "Download/Mori/Music" : "Music/Mori";

    let targetFolder = isAudio
      ? (rawMusicFolder || defaultMusicFolder)
      : (rawVideoFolder || defaultVideoFolder);

    if (targetFolder === "Mori") {
      targetFolder = defaultVideoFolder;
    } else if (targetFolder === "Mori/Music") {
      targetFolder = defaultMusicFolder;
    }

    targetFolder =
      normalizePathInput(targetFolder) ||
      (isAudio ? defaultMusicFolder : defaultVideoFolder);

    // Without All Files Access, save into Download/Mori
    if (isAndroid && !hasAllFiles) {
      if (!targetFolder.toLowerCase().startsWith("download")) {
        targetFolder = isAudio ? "Download/Mori/Music" : "Download/Mori";
      }
    }

    let fullPath = targetFolder;

    // Auto-Categorize Subfolder per Platform
    if (localStorage.getItem("mori_auto_folder") !== "false") {
      const platformFolder = detectPlatformFolder(sourceUrl, url);
      fullPath = `${fullPath}/${platformFolder}`;
    }

    const directoriesToTry = ["EXTERNAL_STORAGE", "DOCUMENTS", "EXTERNAL"];

    if (Filesystem) {
      for (const dir of directoriesToTry) {
        await Filesystem.mkdir({
          path: fullPath,
          directory: dir,
          recursive: true,
        }).catch((e: unknown) => {
          console.warn(`Mkdir on ${dir} failed or exists:`, e);
        });
      }

      const uniqueRes: {
        skipped: boolean;
        fileName: string;
        path?: string;
        reservedKey?: string;
      } = await resolveUniqueFileName(
        fullPath,
        fileName,
        ext,
        directoriesToTry,
        Filesystem,
        btn,
      );
      if (uniqueRes.skipped) {
        return {
          success: true,
          skipped: true,
          path: uniqueRes.path,
        };
      }
      fileName = uniqueRes.fileName;
      reservation.key = uniqueRes.reservedKey || null;
    }

    const checkCancelled = () => isCancelled() || itemCancelled;

    if (checkCancelled()) {
      downloadBubble.cancelDownload(dlId);
      handleCancelCleanup(btn, originalContent, progressContainer);
      return { success: false, error: "Cancelled" };
    }

    let actualDownloadUrl = url;
    if (needsAsyncResolving(url)) {
      const resolveRes = await resolveDownloadUrl({
        url,
        btn,
        updateProgress,
        checkCancelled,
      });
      if (resolveRes.cancelled || checkCancelled()) {
        downloadBubble.cancelDownload(dlId);
        handleCancelCleanup(btn, originalContent, progressContainer);
        return { success: false, error: "Cancelled" };
      }
      actualDownloadUrl = resolveRes.url;
    }

    actualDownloadUrl = cleanDownloadUrl(actualDownloadUrl);
    progressUrl = actualDownloadUrl;
    const downloadHeaders = buildDownloadHeaders(
      actualDownloadUrl,
      sourceUrl,
      url,
      meta?.headers,
    );

    const { savedFile, successfulDir, cancelled } = await saveToStorage({
      actualDownloadUrl,
      fileName,
      fullPath,
      targetFolder,
      downloadHeaders,
      directoriesToTry,
      checkCancelled,
      onProgress: (pct: number) => updateProgress(pct),
      onSaving: () => {
        const savingText =
          translations[currentLang]?.["label-saving"] || "Saving...";
        updateProgress(99, savingText, savingText);
      },
    });

    if (cancelled || checkCancelled()) {
      downloadBubble.cancelDownload(dlId);
      handleCancelCleanup(btn, originalContent, progressContainer);
      return { success: false, error: "Cancelled" };
    }

    if (window._moriActiveSimInterval) {
      clearInterval(window._moriActiveSimInterval);
      window._moriActiveSimInterval = null;
    }

    updateProgress(100, t("status-saved"));
    downloadBubble.completeDownload(dlId, t("status-saved"));

    if (btn) {
      const b = btn.querySelector<HTMLElement>(".dl-badge");
      if (b) {
        b.textContent = t("status-saved");
        b.style.backgroundColor = "";
        b.style.color = "";
      } else {
        btn.innerHTML = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" style="margin-right:8px"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg> ${t("status-saved")}`;
      }
    }

    const postRes = await handlePostDownload({
      savedFile,
      successfulDir,
      sourceUrl,
      url,
      effectiveTitle,
      fileName,
      targetFolder,
      btn,
      originalContent,
      progressContainer,
      meta,
    });
    return postRes;
  } catch (err) {
    console.error("Download failed", err);
    if (window._moriActiveSimInterval) {
      clearInterval(window._moriActiveSimInterval);
      window._moriActiveSimInterval = null;
    }

    let errorMsg = (err as Error)?.message || "Download failed";
    if (
      errorMsg.includes("Network") ||
      errorMsg.includes("timeout") ||
      errorMsg.includes("connection")
    ) {
      errorMsg =
        translations[currentLang]?.["toast-connection-lost"] ||
        "Network connection error";
    }

    downloadBubble.failDownload(dlId, errorMsg);

    // Trigger System Tray Notification when download fails
    if (
      !window._moriPlaylistDownloading &&
      localStorage.getItem("mori_notifications") !== "false" &&
      window.MoriMainBridge?.showFailedNotification
    ) {
      try {
        window.MoriMainBridge.showFailedNotification(
          effectiveTitle || "Media",
          errorMsg,
        );
      } catch (_) {}
    }

    if (btn) {
      btn.disabled = false;
      const b = btn.querySelector<HTMLElement>(".dl-badge");
      if (b) {
        if (window._moriPlaylistDownloading) {
          b.textContent = t("status-failed");
          b.style.backgroundColor = "var(--color-danger, #ef4444)";
          b.style.color = "#ffffff";
        } else {
          b.textContent =
            translations[currentLang]?.["label-download"] || "Download";
        }
      } else {
        btn.innerHTML = originalContent;
      }
    }
    if (!window._moriPlaylistDownloading && progressContainer) {
      progressContainer.classList.add("hidden");
    }

    return {
      success: false,
      error: errorMsg,
    };
  } finally {
    window._moriActiveDownloadsCount = Math.max(
      0,
      (window._moriActiveDownloadsCount || 1) - 1,
    );
    window._moriActiveDownloadUrl = null;
    window.dispatchEvent(new CustomEvent("mori_download_ended"));
    if (!window._moriPlaylistDownloading && window._moriActiveDownloadsCount === 0) {
      releaseWakeLock();
      if (window.MoriMainBridge?.stopDownloadService) {
        try {
          window.MoriMainBridge.stopDownloadService();
        } catch (_) {}
      }
    }
    if (window._moriActiveSimInterval) {
      clearInterval(window._moriActiveSimInterval);
      window._moriActiveSimInterval = null;
    }
    if (progressListener) {
      try {
        await progressListener.remove?.();
      } catch (_) {}
    }
    window.removeEventListener("mori_download_cancelled", onGlobalCancel);
  }
}
