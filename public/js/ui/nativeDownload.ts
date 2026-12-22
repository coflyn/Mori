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
import { getHistory } from "../modules/history.ts";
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
import { saveToStorage, cleanupTempFiles } from "../downloader/storage.ts";
import type { ChunkResult } from "../downloader/storage.ts";
import { getJobs, saveJob, removeJob, isSameFile, getQueues, removeQueue, removeQueuedFile, runPool } from "../downloader/jobs.ts";
import type { DownloadJob, DownloadQueue } from "../downloader/jobs.ts";
import { analyzeUrlSilent } from "../modules/batchManager.ts";
import { handlePostDownload } from "../downloader/postProcess.ts";
import { downloadBubble } from "./downloadBubble.ts";
import { formatBytes, progressPercent } from "../downloader/size.ts";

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
  job?: DownloadJob;
  fromQueue?: boolean;
  /** The source link has several files, so the link alone does not make this one a duplicate */
  oneOfMany?: boolean;
  onPause?: (paused: boolean) => void;
};

const activeTempFiles = new Set<string>();
let awakeHolds = 0;

/** Wake lock and foreground service, kept while anyone holds them */
export function awakeHold(label: string, force = false) {
  let held = false;
  return {
    hold() {
      if (held) return;
      held = true;
      awakeHolds++;
      requestWakeLock(force);
      try {
        window.MoriMainBridge?.startDownloadService?.(`Downloading ${label}`);
      } catch (e) {
        console.warn("Foreground service start error", e);
      }
    },
    release() {
      if (!held) return;
      held = false;
      if (--awakeHolds > 0) return;
      releaseWakeLock();
      try {
        window.MoriMainBridge?.stopDownloadService?.();
      } catch (_) {}
    },
  };
}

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

// A saved link may have expired, so ask the source for the same quality again
async function freshDownloadUrl(url: string, type: string, sourceUrl: string | null | undefined, checkCancelled: () => boolean) {
  const resolve = async (link: string) =>
    needsAsyncResolving(link)
      ? (await resolveDownloadUrl({ url: link, btn: null, updateProgress: () => {}, checkCancelled })).url
      : link;
  try {
    if (needsAsyncResolving(url)) return await resolve(url);
    if (!sourceUrl || sourceUrl === url) return null;
    const downloads: { url: string; type?: string }[] = (await analyzeUrlSilent(sourceUrl))?.result?.downloads || [];
    const matches = downloads.filter((d) => d.type === type);
    // Several photos can share one type, and the wrong one must not be saved
    return matches.length === 1 ? await resolve(matches[0].url) : null;
  } catch (_) {
    return null;
  }
}

function showPausedJob(job: DownloadJob) {
  downloadBubble.addDownload({
    id: job.id,
    title: job.title || "Mori Media",
    platform: job.platform,
    type: job.type,
    onCancel: () => {
      removeJob(job.tempFileName);
      cleanupTempFiles(job.fullPath, job.tempFileName, [job.dir]);
    },
    onTogglePause: async () => {
      downloadBubble.removeItem(job.id);
      await startNativeDownload(job.url, job.type, job.title, null, job.sourceUrl, true, { ...job.meta, job });
      const left = getJobs().find((j) => j.tempFileName === job.tempFileName);
      if (left) showPausedJob(left);
    },
  });
  downloadBubble.updateProgress(job.id, progressPercent(job.bytes, job.total));
  downloadBubble.setPaused(job.id, true, `${formatBytes(job.bytes)} / ${formatBytes(job.total)}`);
}

function showPausedQueue(queue: DownloadQueue) {
  const count = queue.files.length;
  downloadBubble.addDownload({
    id: queue.id,
    title: queue.title,
    type: t("label-items-count", { count }),
    onCancel: () => {
      removeQueue(queue.id);
      for (const job of getJobs().filter((j) => queue.files.some((f) => isSameFile(f, j)))) {
        removeJob(job.tempFileName);
        cleanupTempFiles(job.fullPath, job.tempFileName, [job.dir]);
      }
    },
    onTogglePause: async () => {
      if (!(await checkWifiOnlyGuard())) return;
      downloadBubble.removeItem(queue.id);
      runQueue(queue);
    },
  });
  downloadBubble.setPaused(queue.id, true);
}

async function runQueue(queue: DownloadQueue) {
  const total = queue.files.length;
  const cancelToken = { cancelled: false };
  let finished = 0;
  window._moriDownloadCancelled = false;
  downloadBubble.addDownload({
    id: queue.id,
    title: queue.title,
    type: t("label-items-count", { count: total }),
    onCancel: () => {
      cancelToken.cancelled = true;
    },
  });
  const stopped = () => Boolean(cancelToken.cancelled || window._moriDownloadCancelled);
  await runPool(
    queue.files,
    queue.limit,
    async (file, _index, onPause) => {
      const res = await startNativeDownload(file.url, file.type, file.title, null, file.sourceUrl, false, {
        headers: file.headers, cancelToken, onPause, fromQueue: true,
      });
      if (res.success || ("error" in res && res.error === "Cancelled")) removeQueuedFile(queue.id, file);
      finished++;
      downloadBubble.updateProgress(queue.id, (finished / total) * 100, `${finished}/${total}`);
    },
    stopped,
    awakeHold(queue.title),
    () => 1000,
  );
  downloadBubble.removeItem(queue.id);
  if (stopped()) removeQueue(queue.id);
  const failed = getQueues().find((q) => q.id === queue.id);
  if (failed) showPausedQueue(failed);
}

export async function restoreDownloads() {
  const queues = getQueues();
  queues.forEach(showPausedQueue);
  for (const job of getJobs()) {
    // The native side keeps running when only the page reloads
    window.MoriMainBridge?.cancelChunkedDownload?.(job.id);
    const temp = await Filesystem?.stat({ path: `${job.fullPath}/${job.tempFileName}`, directory: job.dir }).catch(() => null);
    if (!temp) removeJob(job.tempFileName);
    // A queue continues its own half-finished files
    else if (!queues.some((q) => q.files.some((f) => isSameFile(f, job)))) showPausedJob(job);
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

  const job =
    meta.job || getJobs().find((j) => !activeTempFiles.has(j.tempFileName) && isSameFile(j, { sourceUrl, type, title }));
  if (!job && !meta.fromQueue && localStorage.getItem("mori_skip_duplicate") === "true") {
    try {
      const targetCheck = (sourceUrl || url).trim().replace(/\/+$/, "");
      const dup = getHistory().find(
        (h) =>
          typeof h?.url === "string" &&
          h.url.trim().replace(/\/+$/, "") === targetCheck,
      );
      if (dup) {
        let existsOnDisk = !Filesystem;
        const files = Array.isArray(dup.localFiles) ? dup.localFiles : [];
        const candidatePath = meta.oneOfMany
          ? files.find((f) => f.title === title)?.path
          : dup.localPath || files[0]?.path;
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

  const hideProgress = localStorage.getItem("mori_hide_progress") === "true";
  const isMultiDownload =
    window._moriPlaylistDownloading || (window._moriActiveDownloadsCount || 0) > 0;

  let effectiveTitle = title || "Mori Media";
  const dlId = `dl_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  let itemCancelled = false;
  let progressListener = null;
  let progressUrl = url;
  const tempFileName = job?.tempFileName || `${dlId}.tmp`;
  let resumable = Boolean(job);
  let paused = false;
  let keepPartial = false;
  let counted = false;

  const awake = awakeHold(`${platformLabel} ${type || ""}`);
  const setCounted = (value: boolean) => {
    if (value === counted) return;
    counted = value;
    window._moriActiveDownloadsCount = Math.max(0, (window._moriActiveDownloadsCount || 0) + (value ? 1 : -1));
    if (value) awake.hold();
    else awake.release();
  };
  const setPaused = (value: boolean, reason?: string) => {
    paused = value;
    downloadBubble.setPaused(dlId, value, reason);
    const badge = value && btn?.querySelector(".dl-badge");
    if (badge) badge.textContent = t("status-paused");
  };

  const onGlobalCancel = () => {
    itemCancelled = true;
    handleCancelCleanup(btn, originalContent, progressContainer);
  };
  window.addEventListener("mori_download_cancelled", onGlobalCancel, {
    once: true,
  });

  if (job) downloadBubble.removeItem(job.id);
  activeTempFiles.add(tempFileName);
  downloadBubble.addDownload({
    id: dlId,
    title: effectiveTitle,
    platform: platformLabel,
    type: type,
    onCancel: () => {
      itemCancelled = true;
    },
    onTogglePause: () => setPaused(!paused),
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

    setCounted(true);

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
    let startBytes = -1;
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
      if (isCancelled() || itemCancelled || paused) return;
      if (progress.url && progress.url !== progressUrl) return;
      const bytes = Number(progress.bytes ?? progress.bytesWritten ?? 0);
      const contentLength = Number(progress.contentLength ?? 0);

      if (bytes > 0 || contentLength > 0) {
        realProgressReceived = true;
      }

      const now = Date.now();
      // Bytes from before a pause must not count as speed
      if (startBytes < 0) {
        startBytes = lastBytes = resumable ? bytes : 0;
        downloadStartTime = lastTime = lastDataTime = now;
        currentSpeedBps = 0;
      }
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
      const speed = currentSpeedBps > 0 ? currentSpeedBps : (bytes - startBytes) / elapsedSec;

      const pct = progressPercent(bytes, contentLength);
      let statusText = "Downloading...";
      let badgeText: string | null = null;

      if (contentLength > 0) {
        statusText = `${formatBytes(bytes)} / ${formatBytes(contentLength)} (${formatBytes(speed)}/s)`;
        badgeText = `${pct}%`;
      } else if (bytes > 0) {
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
    let fileName = job?.fileName || generateFileName(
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

    let directoriesToTry = ["EXTERNAL_STORAGE", "DOCUMENTS", "EXTERNAL"];
    if (job) ({ fullPath, targetFolder } = job);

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
    if (!meta.job && needsAsyncResolving(url)) {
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

    const sourceFor = (link: string) => {
      const clean = cleanDownloadUrl(link);
      return { url: clean, headers: buildDownloadHeaders(clean, sourceUrl, url, meta?.headers) };
    };
    let source = meta.job ? { url: meta.job.downloadUrl, headers: meta.job.downloadHeaders } : sourceFor(actualDownloadUrl);
    progressUrl = source.url;
    if (job) directoriesToTry = [job.dir];

    let lastJobSave = 0;
    const rememberJob = (bytes: number, total: number, dir: string) => {
      if (Date.now() - lastJobSave < 2000) return;
      lastJobSave = Date.now();
      const { headers, title: metaTitle, thumbnail, type: metaType } = meta;
      saveJob({
        id: dlId, tempFileName, fileName, fullPath, targetFolder, dir,
        downloadUrl: source.url, downloadHeaders: source.headers,
        url, type, title, sourceUrl, platform: platformLabel,
        meta: { headers, title: metaTitle, thumbnail, type: metaType }, bytes, total,
      });
    };

    let refreshed = false;
    let restarted = false;
    const onInterrupted = async (res: ChunkResult) => {
      const error = res.error || "";
      const lostConnection = res.leftWifi || error === "Network connection lost";
      // A batch moves on to its next file instead of waiting for the user
      if (error === "Cancelled" || (resumable && lostConnection && !meta.cancelToken)) {
        if (error !== "Cancelled") {
          const reason = res.leftWifi ? error : t("toast-connection-lost");
          setPaused(true, reason);
          showToast(reason);
          if (localStorage.getItem("mori_notifications") !== "false") {
            window.MoriMainBridge?.showFailedNotification?.(effectiveTitle, reason);
          }
        }
        setCounted(false);
        if (paused) meta.onPause?.(true);
        while (paused && !checkCancelled()) await new Promise((r) => setTimeout(r, 250));
        meta.onPause?.(false);
        if (checkCancelled()) return null;
        setCounted(true);
        startBytes = -1;
        refreshed = false;
        return source;
      }
      if (resumable && lostConnection) {
        keepPartial = true;
        return null;
      }
      if (!resumable && !meta.fromQueue) return null;
      if (/^HTTP 4/.test(error) && !refreshed) {
        refreshed = true;
        const fresh = await freshDownloadUrl(url, type, sourceUrl, checkCancelled);
        if (fresh) {
          source = sourceFor(fresh);
          lastJobSave = 0;
          startBytes = -1;
          return source;
        }
      }
      if (/^HTTP (200|416)|^File changed/.test(error) && !restarted) {
        restarted = true;
        currentProgressVal = 0;
        startBytes = -1;
        return { ...source, restart: true };
      }
      return null;
    };

    const { savedFile, successfulDir, cancelled } = await saveToStorage({
      actualDownloadUrl: source.url,
      fileName,
      fullPath,
      targetFolder,
      downloadHeaders: source.headers,
      directoriesToTry,
      checkCancelled,
      requestId: dlId,
      tempFileName,
      shouldPause: () => paused,
      onInterrupted,
      keepPartial: () => keepPartial,
      onProgress: (pct: number) => updateProgress(pct),
      onBytes: (bytes, contentLength, canResume, dir) => {
        if (canResume) {
          resumable = true;
          rememberJob(bytes, contentLength, dir);
          downloadBubble.showPauseButton(dlId);
        }
        onRealProgress({ bytes, contentLength });
      },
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

    const partial = keepPartial && getJobs().find((j) => j.tempFileName === tempFileName);
    if (partial) {
      downloadBubble.removeItem(dlId);
      // A queue shows its failed files itself
      if (!meta.fromQueue) showPausedJob(partial);
    } else {
      downloadBubble.failDownload(dlId, errorMsg);
    }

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
    activeTempFiles.delete(tempFileName);
    if (!keepPartial) removeJob(tempFileName);
    window._moriActiveDownloadUrl = null;
    window.dispatchEvent(new CustomEvent("mori_download_ended"));
    setCounted(false);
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
