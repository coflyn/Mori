// download.js — main download flow (analyze + batch download)
import { translations, t } from "../i18n/index.ts";
import { convertImagesToPdf } from "../utils/pdfHelper.ts";
import {
  Filesystem,
  showToast,
  cleanUrl,
  parseShareText,
  normalizeLooseUrl,
  handleScrapeError,
  checkWifiOnlyGuard,
  getNetworkStatus,
  autoClearInputBox,
  stopAllMedia,
} from "../utils/index.ts";
import { startNativeDownload, renderResult, escapeHtml } from "../ui.ts";
import { awakeHold } from "../ui/nativeDownload.ts";
import { saveQueue, removeQueue, removeQueuedFile, runPool } from "../downloader/jobs.ts";
import { showConfirm, hideConfirm } from "./modals.ts";
import { saveToHistory, safeSetHistory, getHistory } from "./history.ts";
import {
  extractBatchUrls,
  analyzeUrlSilent,
  batchFiles,
  SCRAPERS,
  SERVERS,
  youtubeTarget,
} from "./batchManager.ts";
import { detectPlatform } from "../utils/platform.ts";
import {
  decodeHtmlEntities,
  isBatchMode,
  batchUrlInput,
  batchModalOverlay,
  batchProgressList,
  batchModalCounter,
  batchDownloadAllBtn,
  resultSection,
  loader,
  downloadBtn,
  urlInput,
  currentLang,
  currentSlideIndex,
  slideData,
  setCurrentSlideIndex,
  setSlideData,
  confirmTitle,
  confirmMessage,
  confirmOverlay,
  okConfirmBtn,
  cancelConfirmBtn,
} from "./core.ts";

type BatchEntry = { url: string; data: Awaited<ReturnType<typeof analyzeUrlSilent>>; selected: boolean };

let loaderTimeout: ReturnType<typeof setTimeout> | null = null;

function clearLoaderTimeout() {
  if (loaderTimeout) {
    clearTimeout(loaderTimeout);
    loaderTimeout = null;
  }
}

// Server picker; tapping outside picks server 1
function askServer(descKey: string, server1: string, server2: string) {
  confirmTitle!.textContent =
    translations[currentLang as keyof typeof translations]["label-choose-server"] || "Choose server";
  confirmMessage!.textContent = t(descKey);
  if (cancelConfirmBtn) {
    cancelConfirmBtn.textContent = t("btn-server-2");
    cancelConfirmBtn.style.color = "";
  }
  if (okConfirmBtn) {
    okConfirmBtn.textContent = t("btn-server-1");
    okConfirmBtn.style.color = "";
    okConfirmBtn.classList.add("neutral-btn");
  }
  confirmOverlay.classList.remove("hidden");
  confirmOverlay.style.display = "flex";
  return new Promise<string>((resolve) => {
    const pick = (server: string) => {
      confirmOverlay._onDismissOutside = null;
      hideConfirm();
      resolve(server);
    };
    confirmOverlay._onDismissOutside = () => pick(server1);
    okConfirmBtn!.onclick = () => pick(server1);
    cancelConfirmBtn!.onclick = () => pick(server2);
  });
}

function showLoader() {
  clearLoaderTimeout();
  if (loader) loader.classList.remove("hidden");
}

function hideLoader(delay = 0) {
  clearLoaderTimeout();
  if (delay > 0) {
    loaderTimeout = setTimeout(() => {
      if (loader) loader.classList.add("hidden");
      loaderTimeout = null;
    }, delay);
  } else {
    if (loader) loader.classList.add("hidden");
  }
}

async function enforceNetworkGuards() {
  if (!(await checkWifiOnlyGuard())) return false;

  const isCellularWarning =
    localStorage.getItem("mori_cellular_warning") === "true";
  if (isCellularWarning) {
    const netStatus = await getNetworkStatus();
    if (netStatus.connectionType === "cellular") {
      const confirmed = await new Promise((resolve) => {
        showConfirm(
          t("title-cellular-warning"),
          translations[currentLang as keyof typeof translations]["msg-cellular-warning"] ||
            "You are connected to Cellular Data. Proceed with media download?",
          () => resolve(true),
          () => resolve(false),
        );
      });
      if (!confirmed) return false;
    }
  }
  return true;
}

downloadBtn.addEventListener("click", async () => {
  if (downloadBtn.classList.contains("is-cancelling")) return;

  if (isBatchMode) {
    const rawBatchText = batchUrlInput ? batchUrlInput.value : "";
    const batchUrls = extractBatchUrls(rawBatchText);

    if (batchUrls.length === 0) {
      showToast(
        translations[currentLang as keyof typeof translations]["toast-no-batch-urls"] ||
          "No valid URLs found in text",
      );
      return;
    }

    if (!(await enforceNetworkGuards())) return;

    const preferServer = localStorage.getItem("mori_prefer_server") || "auto";

    if (batchModalOverlay && batchProgressList) {
      batchProgressList.innerHTML = "";
      const retryFailedBtn = document.getElementById("batchRetryFailedBtn");
      if (batchModalCounter) {
        batchModalCounter.textContent = `0 / ${batchUrls.length}`;
      }
      if (batchDownloadAllBtn) {
        batchDownloadAllBtn.classList.add("hidden");
        batchDownloadAllBtn.disabled = false;
      }
      if (retryFailedBtn) retryFailedBtn.classList.add("hidden");
      batchModalOverlay.classList.remove("hidden");

      const batchResults: BatchEntry[] = [];
      let failedIndices: number[] = [];
      let completedCount = 0;

      const updateBatchActionButtons = () => {
        if (batchDownloadAllBtn) {
          const selectedCount = batchResults.filter(
            (r) => r.selected !== false,
          ).length;
          if (batchResults.length > 0) {
            const dlAllText =
              translations[currentLang as keyof typeof translations]["batch-download-all"] || "Download all";
            batchDownloadAllBtn.textContent = `${dlAllText} (${selectedCount})`;
            batchDownloadAllBtn.disabled = selectedCount === 0;
            batchDownloadAllBtn.classList.remove("hidden");
          } else {
            batchDownloadAllBtn.classList.add("hidden");
          }
        }
        if (retryFailedBtn) {
          retryFailedBtn.classList.toggle("hidden", failedIndices.length === 0);
        }
      };

      const attachBatchCheckbox = (itemEl: HTMLElement | null, resultEntry: BatchEntry) => {
        if (!itemEl || itemEl.querySelector(".batch-item-check")) return;
        const check = document.createElement("span");
        check.className = "batch-item-check checked";
        itemEl.prepend(check);
        itemEl.classList.add("selectable");
        itemEl.onclick = (e) => {
          if (batchDownloadAllBtn?.disabled && resultEntry.selected !== false) {
            return;
          }
          e.stopPropagation();
          resultEntry.selected = !resultEntry.selected;
          check.classList.toggle("checked", resultEntry.selected);
          itemEl.classList.toggle("unselected", !resultEntry.selected);
          updateBatchActionButtons();
        };
      };

      const analyzeBatchItem = async (i: number) => {
        const bUrl = batchUrls[i];
        const itemEl = document.getElementById(`batchItem_${i}`);
        const statusEl = itemEl?.querySelector(".batch-item-status");
        const titleEl = itemEl?.querySelector(".batch-item-title");

        if (statusEl) {
          statusEl.className = "batch-item-status analyzing";
          statusEl.textContent = t("status-analyzing");
        }

        const data = await analyzeUrlSilent(bUrl, preferServer);
        completedCount++;
        if (batchModalCounter) {
          batchModalCounter.textContent = `${Math.min(completedCount, batchUrls.length)} / ${batchUrls.length}`;
        }

        if (data && data.status) {
          const decodedTitle = decodeHtmlEntities(
            data.result?.title || "Media File",
          );
          const resultEntry = { url: bUrl, data, selected: true };
          batchResults.push(resultEntry);
          if (titleEl) titleEl.textContent = decodedTitle;
          if (statusEl) {
            statusEl.className = "batch-item-status success";
            statusEl.textContent = t("status-ready");
          }
          attachBatchCheckbox(itemEl, resultEntry);

          if (localStorage.getItem("mori_incognito") !== "true") {
            const history = getHistory();
            const newHistoryItem = {
              id: Date.now() + i + Math.floor(Math.random() * 1000),
              url: bUrl,
              sourceUrl: data.result.sourceUrl || bUrl,
              title: decodedTitle,
              author: data.result.author || "Creator",
              thumbnail:
                typeof data.result.thumbnail === "string" &&
                data.result.thumbnail.startsWith("data:") &&
                data.result.thumbnail.length > 25000
                  ? ""
                  : data.result.thumbnail || "",
              downloads: data.result.downloads || [],
              date: new Date().toLocaleDateString("en-US", {
                month: "short",
                day: "numeric",
                year: "numeric",
              }),
              timestamp: Date.now() + i,
            };

            history.unshift(newHistoryItem);
            safeSetHistory(history);
          }
          return true;
        }

        if (statusEl) {
          if (data && data.isPlaylist) {
            statusEl.className = "batch-item-status skipped";
            statusEl.textContent = t("status-skipped-playlist");
          } else {
            statusEl.className = "batch-item-status error";
            statusEl.textContent = t("status-failed");
            failedIndices.push(i);
          }
        }
        return false;
      };

      batchUrls.forEach((bUrl, idx) => {
        const itemEl = document.createElement("div");
        itemEl.className = "batch-item";
        itemEl.id = `batchItem_${idx}`;
        itemEl.innerHTML = `
          <div class="batch-item-info">
            <div class="batch-item-title">Link ${idx + 1}</div>
            <div class="batch-item-url">${escapeHtml(bUrl)}</div>
          </div>
          <div class="batch-item-status pending">Pending</div>
        `;
        batchProgressList!.appendChild(itemEl);
      });

      let batchCancelled = false;
      for (let i = 0; i < batchUrls.length; i++) {
        if (batchModalOverlay!.classList.contains("hidden")) {
          batchCancelled = true;
          break;
        }
        await analyzeBatchItem(i);
      }

      if (!batchCancelled) {
        updateBatchActionButtons();
      }

      if (retryFailedBtn) {
        retryFailedBtn.onclick = async () => {
          if (failedIndices.length === 0) return;
          const toRetry = [...failedIndices];
          failedIndices = [];
          retryFailedBtn.classList.add("hidden");
          if (batchDownloadAllBtn) batchDownloadAllBtn.disabled = true;
          completedCount = Math.max(0, completedCount - toRetry.length);
          for (const idx of toRetry) {
            if (batchModalOverlay!.classList.contains("hidden")) break;
            await analyzeBatchItem(idx);
          }
          updateBatchActionButtons();
        };
      }

      if (!batchCancelled && batchDownloadAllBtn) {
        batchDownloadAllBtn.onclick = async () => {
          const selectedItems = batchResults.filter(
            (r) => r.selected !== false,
          );
          if (
            batchModalOverlay!.classList.contains("hidden") ||
            selectedItems.length === 0
          )
            return;
          batchDownloadAllBtn.disabled = true;
          if (retryFailedBtn) retryFailedBtn.classList.add("hidden");
          const batchPhotoMode =
            localStorage.getItem("mori_batch_photo_mode") || "all";
          const concurrentLimit = parseInt(
            localStorage.getItem("mori_concurrent") || "1",
            10,
          );

          // Batch cancel
          let batchDownloadCancelled = false;
          const batchCloseBtn = document.getElementById("batchCloseBtn");
          // Swap Close → Cancel Download button
          let cancelDlBtn = document.getElementById("batchCancelDownloadBtn");
          if (!cancelDlBtn) {
            cancelDlBtn = document.createElement("button");
            cancelDlBtn.id = "batchCancelDownloadBtn";
            cancelDlBtn.textContent =
              translations[currentLang as keyof typeof translations]["btn-cancel-download"] ||
              "Cancel download";
          }
          if (batchCloseBtn) {
            batchCloseBtn.style.display = "none";
            batchCloseBtn.parentNode!.insertBefore(cancelDlBtn, batchCloseBtn);
          }
          cancelDlBtn.onclick = () => {
            batchDownloadCancelled = true;
          };
          const batchCancelToken = {
            get cancelled() {
              return batchDownloadCancelled;
            },
          };
          window._moriDownloadCancelled = false;

          const filesOf = (item: BatchEntry) =>
            batchFiles(
              item.data.result?.downloads || [],
              decodeHtmlEntities(item.data.result?.title || "Media"),
              localStorage.getItem("mori_batch_format") || "video",
              batchPhotoMode,
            ).map((file) => ({ ...file, sourceUrl: item.url }));
          const allFiles = selectedItems.flatMap(filesOf);
          const queueId = saveQueue(t("batch-modal-title"), concurrentLimit, allFiles);

          async function downloadBatchItem(item: BatchEntry, onPause: (paused: boolean) => void) {
            const idx = batchUrls.indexOf(item.url);
            const setStatus = (kind: string, text: string) => {
              const statusEl = document.querySelector(`#batchItem_${idx} .batch-item-status`);
              if (!statusEl) return;
              statusEl.className = `batch-item-status ${kind}`;
              statusEl.textContent = text;
            };
            setStatus("downloading", t("status-downloading"));

            let itemFailed = false;
            const downloadFiles = async (files: ReturnType<typeof filesOf>) => {
              for (const file of files) {
                if (batchDownloadCancelled) return;
                const res = await startNativeDownload(file.url, file.type, file.title, null, item.url, false, {
                  cancelToken: batchCancelToken,
                  onPause,
                  oneOfMany: filesOf(item).length > 1,
                });
                if (res?.success) removeQueuedFile(queueId, file);
                else itemFailed = true;
              }
            };
            const savePdf = async (photos: ReturnType<typeof filesOf>) => {
              const itemTitle = decodeHtmlEntities(item.data.result?.title || "Media");
              try {
                const imageUrls = photos.map((img) => img.url);
                const pdfBuffer = await convertImagesToPdf(imageUrls);

                if (batchDownloadCancelled) return;

                const sanitizedTitle =
                  itemTitle
                    .replace(/[\\/:*?"<>|#%&{}\[\]@$^+=~`';,]/g, "")
                    .trim()
                    .substring(0, 60) || "Mori_Batch_Album";
                const pdfFileName = `${sanitizedTitle}.pdf`;
                let savedPdfPath = `Download/Mori/${pdfFileName}`;
                let pdfDir = "EXTERNAL_STORAGE";
                if (
                  window.Capacitor?.isNativePlatform?.() &&
                  Filesystem
                ) {
                  const base64Pdf = btoa(
                    pdfBuffer.reduce(
                      (acc: string, byte: number) => acc + String.fromCharCode(byte),
                      "",
                    ),
                  );
                  try {
                    await Filesystem.writeFile({
                      path: savedPdfPath,
                      directory: "EXTERNAL_STORAGE",
                      data: base64Pdf,
                      recursive: true,
                    });
                    pdfDir = "EXTERNAL_STORAGE";
                  } catch (_) {
                    await Filesystem.writeFile({
                      path: savedPdfPath,
                      directory: "DOCUMENTS",
                      data: base64Pdf,
                      recursive: true,
                    });
                    pdfDir = "DOCUMENTS";
                  }

                  let scanPdfTarget = savedPdfPath;
                  try {
                    const uriObj = await Filesystem.getUri({
                      path: savedPdfPath,
                      directory: pdfDir,
                    });
                    if (uriObj?.uri) scanPdfTarget = uriObj.uri;
                  } catch (_) {}

                  if (window.MoriMainBridge?.scanMediaFile) {
                    try {
                      window.MoriMainBridge.scanMediaFile(scanPdfTarget);
                    } catch (_) {}
                  }
                } else {
                  const blob = new Blob([pdfBuffer], {
                    type: "application/pdf",
                  });
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(blob);
                  a.download = pdfFileName;
                  a.click();
                  savedPdfPath = pdfFileName;
                  URL.revokeObjectURL(a.href);
                }

                window.dispatchEvent(
                  new CustomEvent("mori_file_saved", {
                    detail: {
                      url: item.url,
                      sourceUrl: item.url,
                      path: savedPdfPath,
                      uri: savedPdfPath,
                      title: `${sanitizedTitle} (PDF)`,
                      thumbnail: item.data?.result?.thumbnail || null,
                      type: "PDF",
                    },
                  }),
                );
                photos.forEach((file) => removeQueuedFile(queueId, file));
              } catch (pdfErr) {
                console.warn("PDF generation failed, fallback:", pdfErr);
                await downloadFiles(photos);
              }
            };

            const files = filesOf(item);
            const photos = files.filter((file) => file.isPhoto);
            if (batchPhotoMode === "pdf" && photos.length > 1) {
              await downloadFiles(files.filter((file) => !file.isPhoto));
              if (!batchDownloadCancelled) await savePdf(photos);
            } else {
              await downloadFiles(files);
            }

            if (batchDownloadCancelled) setStatus("cancelled", t("status-cancelled"));
            else if (itemFailed) setStatus("error", t("status-failed"));
            else setStatus("completed", t("status-saved"));
          }

          await runPool(
            selectedItems,
            concurrentLimit,
            (item, _index, onPause) => downloadBatchItem(item, onPause),
            () => batchDownloadCancelled,
            awakeHold(t("label-items-count", { count: allFiles.length })),
          );
          removeQueue(queueId);
          if (batchDownloadCancelled) {
            for (const item of selectedItems) {
              const statusEl = document.querySelector(`#batchItem_${batchUrls.indexOf(item.url)} .batch-item-status`);
              if (statusEl && !statusEl.classList.contains("completed")) {
                statusEl.className = "batch-item-status cancelled";
                statusEl.textContent = t("status-cancelled");
              }
            }
          }

          if (cancelDlBtn && cancelDlBtn.parentNode) cancelDlBtn.remove();
          if (batchCloseBtn) batchCloseBtn.style.display = "";
          updateBatchActionButtons();

          if (batchDownloadCancelled) {
            showToast(
              t("toast-download-cancelled"),
            );
          } else {
            showToast(
              t("batch-complete-toast"),
            );
          }
        };
      }
    }
    return;
  }

  const rawUrl = urlInput.value.trim();

  if (!rawUrl) return;

  const share = parseShareText(rawUrl);
  const normalized = share?.url || normalizeLooseUrl(rawUrl);
  const url = normalized || rawUrl;
  if (normalized && normalized !== rawUrl) {
    urlInput.value = url;
    urlInput.dispatchEvent(new Event("input"));
  }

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

  if (!(await enforceNetworkGuards())) return;

  const supportedSection = document.querySelector(".supported-section");
  resultSection!.classList.add("hidden");
  if (supportedSection) supportedSection.classList.add("hidden");

  stopAllMedia(document);

  showLoader();
  downloadBtn.disabled = false; // Keep enabled so it acts as Cancel
  downloadBtn.classList.add("is-cancelling");
  downloadBtn.textContent = translations[currentLang as keyof typeof translations]["btn-cancel"] || "Cancel";

  let analyzeCancelled = false;
  const cancelAnalyzeHandler = () => {
    analyzeCancelled = true;
    downloadBtn.classList.remove("is-cancelling");
    downloadBtn.disabled = false;
    downloadBtn.textContent =
      translations[currentLang as keyof typeof translations]["btn-analyze"] || "Analyze";
    hideLoader();
    if (supportedSection) supportedSection.classList.remove("hidden");
  };
  downloadBtn.addEventListener("click", cancelAnalyzeHandler, { once: true });

  try {
    let data;
    const preferServer = localStorage.getItem("mori_prefer_server") || "ask";
    const pickServer = (server1: string, server2: string) =>
      preferServer === "server1" ? server1 : preferServer === "server2" ? server2 : null;
    if (analyzeCancelled)
      throw Object.assign(new Error("cancelled"), { _isCancelled: true });
    const platform = detectPlatform(url);
    const scrape = SCRAPERS[platform as keyof typeof SCRAPERS];
    const servers = SERVERS[platform as keyof typeof SERVERS];
    if (!scrape) {
      data = { status: false, message: "URL not supported yet." };
    } else if (!servers) {
      data = await scrape(url);
    } else {
      const yt = platform === "youtube" ? youtubeTarget(url) : null;
      const target = yt ? yt.url : url;
      // Playlists only work on server 1
      data = await scrape(
        target,
        yt?.isPlaylist ? servers[0] : pickServer(servers[0], servers[1]),
      );
      if (data && data.requireSource) {
        const chosen = await askServer(
          `server-desc-${platform}`,
          servers[0],
          servers[1],
        );
        data = await scrape(target, chosen);
      }
    }

    if (analyzeCancelled) {
      downloadBtn.removeEventListener("click", cancelAnalyzeHandler);
      return;
    }

    if (data && data.status) {
      downloadBtn.removeEventListener("click", cancelAnalyzeHandler);
      const history = getHistory<{ url: string; localFiles?: { type?: string; path: string }[] }>();
      const existing = history.find(
        (item: { url: string }) => cleanUrl(item.url) === cleanUrl(url),
      );
      if (existing && existing.localFiles && existing.localFiles.length > 0) {
        for (const dl of data.result.downloads) {
          const match = existing.localFiles.find((lf: { type?: string; path: string }) => lf.type === dl.type);
          if (match && Filesystem) {
            try {
              const uriObj = await Filesystem.getUri({
                path: match.path,
                directory: "EXTERNAL_STORAGE",
              }).catch(() => null);
              if (uriObj && uriObj.uri) {
                dl.localUrl = window.Capacitor.convertFileSrc(uriObj.uri);
              }
            } catch (e) {
              console.warn(
                "Local file listed in history but not found on disk:",
                match.path,
              );
            }
          }
        }
      }

      saveToHistory(data.result, url);
      const state = renderResult(data.result, url);
      if (state) {
        setSlideData(state.slideData || []);
        setCurrentSlideIndex(state.currentSlideIndex || 0);
      }
      hideLoader();

      autoClearInputBox();

      if (localStorage.getItem("mori_auto_download") === "true") {
        setTimeout(() => {
          const dlBtn = document.querySelector<HTMLElement>(
            "#resultSection .dl-item, #resultSection .btn-download, #resultSection .dl-btn, #resultSection [data-url]",
          );
          if (dlBtn) dlBtn.click();
        }, 500);
      }
    } else {
      downloadBtn.removeEventListener("click", cancelAnalyzeHandler);
      handleScrapeError(data, data?.statusCode);
      hideLoader(3000);
      if (supportedSection) supportedSection.classList.remove("hidden");
      autoClearInputBox();
    }
  } catch (err) {
    downloadBtn.removeEventListener("click", cancelAnalyzeHandler);
    if ((err as { _isCancelled?: boolean })._isCancelled) {
      // Silent cancel — already handled by cancelAnalyzeHandler
    } else {
      console.error("[CRITICAL] Download Flow Error:", err);
      showToast(
        translations[currentLang as keyof typeof translations]["label-fatal-error"] + ": " + (err as Error).message,
      );
      hideLoader(5000);
      if (supportedSection) supportedSection.classList.remove("hidden");
      autoClearInputBox();
    }
  }

  downloadBtn.classList.remove("is-cancelling");
  downloadBtn.disabled = false;
  downloadBtn.textContent = translations[currentLang as keyof typeof translations]["btn-analyze"];
});
