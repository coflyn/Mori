// download.js — main download flow (analyze + batch download)
import { translations, t } from "../i18n/index.js";
import { convertImagesToPdf } from "../utils/pdfHelper.js";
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
} from "../utils/index.js";
import { startNativeDownload, renderResult, escapeHtml } from "../ui.js";
import { showConfirm, hideConfirm } from "./modals.js";
import { saveToHistory, safeSetHistory } from "./history.js";
import { extractBatchUrls, analyzeUrlSilent } from "./batchManager.js";
import {
  setTikTokSource,
  scrapeTikTok,
  setInstagramSource,
  scrapeInstagram,
  setYouTubeSource,
  scrapeYouTube,
  setTwitterSource,
  scrapeTwitter,
  setSpotifySource,
  scrapeSpotify,
  scrapePinterest,
  scrapeAppleMusic,
  scrapeFacebook,
  scrapeRedNote,
  scrapeDouyin,
  scrapeBilibili,
  scrapeThreads,
  scrapeBandcamp,
  scrapePixiv,
  scrapeReddit,
  scrapeTeraBox,
  scrapeSoundCloud,
  scrapeWeibo,
} from "../scrapers/index.js";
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
  updateGreeting,
} from "./core.js";

let loaderTimeout = null;

function clearLoaderTimeout() {
  if (loaderTimeout) {
    clearTimeout(loaderTimeout);
    loaderTimeout = null;
  }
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
          translations[currentLang]["msg-cellular-warning"] ||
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
        translations[currentLang]["toast-no-batch-urls"] ||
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

      const batchResults = [];
      let failedIndices = [];
      let completedCount = 0;

      const updateBatchActionButtons = () => {
        if (batchDownloadAllBtn) {
          const selectedCount = batchResults.filter(
            (r) => r.selected !== false,
          ).length;
          if (batchResults.length > 0) {
            const dlAllText =
              translations[currentLang]["batch-download-all"] || "Download all";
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

      const attachBatchCheckbox = (itemEl, resultEntry) => {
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

      const analyzeBatchItem = async (i) => {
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
            const history = JSON.parse(
              localStorage.getItem("mori_history") || "[]",
            );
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
            if (typeof updateGreeting === "function") updateGreeting();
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

      // Render initial pending queue list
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
        batchProgressList.appendChild(itemEl);
      });

      let batchCancelled = false;
      for (let i = 0; i < batchUrls.length; i++) {
        if (batchModalOverlay.classList.contains("hidden")) {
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
            if (batchModalOverlay.classList.contains("hidden")) break;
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
            batchModalOverlay.classList.contains("hidden") ||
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

          // ── Setup batch cancel ──────────────────────────────────
          let batchDownloadCancelled = false;
          const batchCloseBtn = document.getElementById("batchCloseBtn");
          // Swap Close → Cancel Download button
          let cancelDlBtn = document.getElementById("batchCancelDownloadBtn");
          if (!cancelDlBtn) {
            cancelDlBtn = document.createElement("button");
            cancelDlBtn.id = "batchCancelDownloadBtn";
            cancelDlBtn.textContent =
              translations[currentLang]["btn-cancel-download"] ||
              "Cancel download";
          }
          if (batchCloseBtn) {
            batchCloseBtn.style.display = "none";
            batchCloseBtn.parentNode.insertBefore(cancelDlBtn, batchCloseBtn);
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

          // Helper to download a single batch item
          async function downloadBatchItem(item, idx) {
            // Skip if cancelled before we start this item
            if (batchDownloadCancelled) {
              const statusEl = document.querySelector(
                `#batchItem_${idx} .batch-item-status`,
              );
              if (statusEl) {
                statusEl.className = "batch-item-status cancelled";
                statusEl.textContent = t("status-cancelled");
              }
              return;
            }

            const statusEl = document.querySelector(
              `#batchItem_${idx} .batch-item-status`,
            );
            if (statusEl) {
              statusEl.className = "batch-item-status downloading";
              statusEl.textContent = t("status-downloading");
            }

            let itemFailed = false;
            const batchDl = async (url, type, title, btn, src, reset) => {
              const res = await startNativeDownload(url, type, title, btn, src, reset, {
                cancelToken: batchCancelToken,
              });
              if (!res?.success) itemFailed = true;
            };

            const downloadsList = item.data.result?.downloads || [];
            const itemTitle = decodeHtmlEntities(
              item.data.result?.title || "Media",
            );

            if (downloadsList.length > 0) {
              const batchFormat =
                localStorage.getItem("mori_batch_format") || "video";

              const photoItems = downloadsList.filter(
                (d) =>
                  /photo|image/i.test(d.type) ||
                  /\.(jpg|jpeg|png|webp)(\?|$)/i.test(d.url),
              );

              const isAudioPost = downloadsList.every(
                (d) =>
                  /audio|mp3|m4a|wav|flac/i.test(d.type) ||
                  /\.(mp3|m4a|wav|flac)(\?|$)/i.test(d.url),
              );

              const videoItems = downloadsList.filter(
                (d) =>
                  (/video/i.test(d.type) ||
                    /\.mp4/i.test(d.url) ||
                    d.type === "MP4" ||
                    /\d+p/i.test(d.type)) &&
                  !photoItems.includes(d),
              );

              const isResolutionTiers =
                photoItems.length === 0 &&
                downloadsList.length > 1 &&
                downloadsList.some(
                  (d) =>
                    /\b\d{3,4}p\b/i.test(d.type) ||
                    d.isMirror ||
                    /^(hd|sd)$/i.test(d.type),
                );

              if (isAudioPost) {
                for (let dIdx = 0; dIdx < downloadsList.length; dIdx++) {
                  if (batchDownloadCancelled) {
                    if (statusEl) {
                      statusEl.className = "batch-item-status cancelled";
                      statusEl.textContent = t("status-cancelled");
                    }
                    return;
                  }
                  const audioItem = downloadsList[dIdx];
                  const audioTitle =
                    downloadsList.length > 1
                      ? `${itemTitle}_${dIdx + 1}`
                      : itemTitle;
                  await batchDl(
                    audioItem.url,
                    audioItem.type,
                    audioTitle,
                    null,
                    item.url,
                    false,
                  );
                }
              } else if (isResolutionTiers) {
                if (batchDownloadCancelled) {
                  if (statusEl) {
                    statusEl.className = "batch-item-status cancelled";
                    statusEl.textContent = t("status-cancelled");
                  }
                  return;
                }

                const targetMedia =
                  batchFormat === "audio"
                    ? (downloadsList.find(
                        (d) =>
                          /audio|mp3/i.test(d.type) ||
                          /\.(mp3|m4a)(\?|$)/i.test(d.url),
                      ) || downloadsList[0])
                    : downloadsList[0];

                await batchDl(
                  targetMedia.url,
                  targetMedia.type,
                  itemTitle,
                  null,
                  item.url,
                  false,
                );
              } else {
                // Carousel / Multi-item post: download video items + photo items
                if (videoItems.length > 0) {
                  for (let vIdx = 0; vIdx < videoItems.length; vIdx++) {
                    if (batchDownloadCancelled) {
                      if (statusEl) {
                        statusEl.className = "batch-item-status cancelled";
                        statusEl.textContent = t("status-cancelled");
                      }
                      return;
                    }
                    const vObj = videoItems[vIdx];
                    const vTitle =
                      videoItems.length > 1 || photoItems.length > 0
                        ? `${itemTitle}_video_${vIdx + 1}`
                        : itemTitle;
                    await batchDl(
                      vObj.url,
                      vObj.type || "MP4",
                      vTitle,
                      null,
                      item.url,
                      false,
                    );
                  }
                }

                if (photoItems.length > 0) {
                  if (batchPhotoMode === "first") {
                    if (batchDownloadCancelled) {
                      if (statusEl) {
                        statusEl.className = "batch-item-status cancelled";
                        statusEl.textContent = t("status-cancelled");
                      }
                      return;
                    }
                    const dlObj = photoItems[0];
                    await batchDl(
                      dlObj.url,
                      dlObj.type || "PHOTO",
                      itemTitle,
                      null,
                      item.url,
                      false,
                    );
                  } else if (batchPhotoMode === "pdf") {
                    if (photoItems.length > 1) {
                      try {
                        const imageUrls = photoItems.map((img) => img.url);
                        const pdfBuffer = await convertImagesToPdf(imageUrls);

                        if (batchDownloadCancelled) {
                          if (statusEl) {
                            statusEl.className = "batch-item-status cancelled";
                            statusEl.textContent = t("status-cancelled");
                          }
                          return;
                        }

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
                              (acc, byte) => acc + String.fromCharCode(byte),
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
                      } catch (pdfErr) {
                        console.warn("PDF generation failed, fallback:", pdfErr);
                        for (let dIdx = 0; dIdx < photoItems.length; dIdx++) {
                          if (batchDownloadCancelled) {
                            if (statusEl) {
                              statusEl.className = "batch-item-status cancelled";
                              statusEl.textContent = t("status-cancelled");
                            }
                            return;
                          }
                          const dlObj = photoItems[dIdx];
                          const titleWithIdx =
                            photoItems.length > 1
                              ? `${itemTitle}_${dIdx + 1}`
                              : itemTitle;
                          await batchDl(
                            dlObj.url,
                            dlObj.type || "PHOTO",
                            titleWithIdx,
                            null,
                            item.url,
                            false,
                          );
                        }
                      }
                    } else {
                      if (batchDownloadCancelled) {
                        if (statusEl) {
                          statusEl.className = "batch-item-status cancelled";
                          statusEl.textContent = t("status-cancelled");
                        }
                        return;
                      }
                      const dlObj = photoItems[0];
                      await batchDl(
                        dlObj.url,
                        dlObj.type || "PHOTO",
                        itemTitle,
                        null,
                        item.url,
                        false,
                      );
                    }
                  } else {
                    // "all": download all carousel photos
                    for (let dIdx = 0; dIdx < photoItems.length; dIdx++) {
                      if (batchDownloadCancelled) {
                        if (statusEl) {
                          statusEl.className = "batch-item-status cancelled";
                          statusEl.textContent = t("status-cancelled");
                        }
                        return;
                      }
                      const dlObj = photoItems[dIdx];
                      const titleWithIdx =
                        photoItems.length > 1
                          ? `${itemTitle}_${dIdx + 1}`
                          : itemTitle;
                      await batchDl(
                        dlObj.url,
                        dlObj.type || "PHOTO",
                        titleWithIdx,
                        null,
                        item.url,
                        false,
                      );
                    }
                  }
                }
              }
            }

            if (batchDownloadCancelled) {
              if (statusEl) {
                statusEl.className = "batch-item-status cancelled";
                statusEl.textContent = t("status-cancelled");
              }
            } else if (statusEl && itemFailed) {
              statusEl.className = "batch-item-status error";
              statusEl.textContent = t("status-failed");
            } else if (statusEl) {
              statusEl.className = "batch-item-status completed";
              statusEl.textContent = t("status-saved");
            }
          }

          // Concurrent pool — run N downloads at a time
          for (let i = 0; i < selectedItems.length; i += concurrentLimit) {
            if (batchDownloadCancelled) {
              // Mark all remaining as cancelled
              for (let j = i; j < selectedItems.length; j++) {
                const idx = batchUrls.indexOf(selectedItems[j].url);
                const statusEl = document.querySelector(
                  `#batchItem_${idx} .batch-item-status`,
                );
                if (statusEl && !statusEl.classList.contains("completed")) {
                  statusEl.className = "batch-item-status cancelled";
                  statusEl.textContent = t("status-cancelled");
                }
              }
              break;
            }
            const chunk = selectedItems.slice(i, i + concurrentLimit);
            await Promise.all(
              chunk.map((item) => {
                const idx = batchUrls.indexOf(item.url);
                return downloadBatchItem(item, idx);
              }),
            );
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

  const phrases = translations[currentLang]["loader-phrases"];
  const randomPhrase = phrases[Math.floor(Math.random() * phrases.length)];
  const loaderText = loader.querySelector("p");
  if (loaderText) loaderText.textContent = randomPhrase;

  const supportedSection = document.querySelector(".supported-section");
  resultSection.classList.add("hidden");
  // Hide supportedSection when starting a download/preview
  if (supportedSection) supportedSection.classList.add("hidden");

  // Stop any previous media playing in background
  stopAllMedia(document);

  showLoader();
  downloadBtn.disabled = false; // Keep enabled so it acts as Cancel
  downloadBtn.classList.add("is-cancelling");
  downloadBtn.textContent = translations[currentLang]["btn-cancel"] || "Cancel";

  // Flag to detect if user cancelled analyze
  let analyzeCancelled = false;
  const originalOnClick = downloadBtn._analyzeClickHandler;
  const cancelAnalyzeHandler = () => {
    analyzeCancelled = true;
    downloadBtn.classList.remove("is-cancelling");
    downloadBtn.disabled = false;
    downloadBtn.textContent =
      translations[currentLang]["btn-analyze"] || "Analyze";
    hideLoader();
    if (supportedSection) supportedSection.classList.remove("hidden");
  };
  downloadBtn.addEventListener("click", cancelAnalyzeHandler, { once: true });

  try {
    let data;
    const preferServer = localStorage.getItem("mori_prefer_server") || "ask";
    if (analyzeCancelled)
      throw Object.assign(new Error("cancelled"), { _isCancelled: true });
    if (url.includes("tiktok.com") || url.includes("tt.site")) {
      if (preferServer === "server1") setTikTokSource("tiktokio");
      else if (preferServer === "server2") setTikTokSource("tikdownloader");
      else setTikTokSource(null);
      data = await scrapeTikTok(url);
      if (data && data.requireSource) {
        confirmTitle.textContent =
          translations[currentLang]["label-choose-server"] || "Choose server";
        confirmMessage.textContent = t("server-desc-tiktok");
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
        const chosen = await new Promise((resolve) => {
          confirmOverlay._onDismissOutside = () => {
            hideConfirm();
            resolve("tiktokio");
          };
          okConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("tiktokio");
          };
          cancelConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("tikdownloader");
          };
        });
        setTikTokSource(chosen);
        data = await scrapeTikTok(url);
      }
    } else if (
      url.includes("instagram.com") ||
      url.includes("instagr.am") ||
      url.includes("ddinstagram.com")
    ) {
      if (preferServer === "server1") await setInstagramSource("indown");
      else if (preferServer === "server2") await setInstagramSource("savevid");
      else await setInstagramSource(null);
      data = await scrapeInstagram(url);
      if (data && data.requireSource) {
        confirmTitle.textContent =
          translations[currentLang]["label-choose-server"] || "Choose server";
        confirmMessage.textContent = t("server-desc-instagram");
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
        const chosen = await new Promise((resolve) => {
          confirmOverlay._onDismissOutside = () => {
            hideConfirm();
            resolve("indown");
          };
          okConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("indown");
          };
          cancelConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("savevid");
          };
        });
        await setInstagramSource(chosen);
        data = await scrapeInstagram(url);
      }
    } else if (url.includes("youtube.com") || url.includes("youtu.be")) {
      const playlistMatch = url.match(/[?&]list=([^"&?\/\s]+)/i);
      const videoMatch = url.match(
        /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i,
      );
      const isPlaylist =
        !!playlistMatch?.[1] && (!videoMatch?.[1] || url.includes("/playlist"));
      const targetYouTubeUrl =
        !isPlaylist && videoMatch?.[1]
          ? `https://www.youtube.com/watch?v=${videoMatch[1]}`
          : url;
      if (isPlaylist) {
        setYouTubeSource("gg");
      } else {
        if (preferServer === "server1") setYouTubeSource("gg");
        else if (preferServer === "server2") setYouTubeSource("mobi");
        else setYouTubeSource(null);
      }
      data = await scrapeYouTube(targetYouTubeUrl);
      if (data && data.requireSource) {
        confirmTitle.textContent =
          translations[currentLang]["label-choose-server"] || "Choose server";
        confirmMessage.textContent = t("server-desc-youtube");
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
        const chosen = await new Promise((resolve) => {
          confirmOverlay._onDismissOutside = () => {
            hideConfirm();
            resolve("gg");
          };
          okConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("gg");
          };
          cancelConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("mobi");
          };
        });
        setYouTubeSource(chosen);
        data = await scrapeYouTube(targetYouTubeUrl);
      }
    } else if (
      url.includes("twitter.com") ||
      /(?:^|[/.])x\.com(?:[/?#:]|$)/i.test(url) ||
      url.includes("fixupx.com") ||
      url.includes("fxtwitter.com") ||
      url.includes("vxtwitter.com")
    ) {
      if (preferServer === "server1") setTwitterSource("tvd");
      else if (preferServer === "server2") setTwitterSource("savetwt");
      else setTwitterSource(null);
      data = await scrapeTwitter(url);
      if (data && data.requireSource) {
        confirmTitle.textContent =
          translations[currentLang]["label-choose-server"] || "Choose server";
        confirmMessage.textContent = t("server-desc-twitter");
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
        const chosen = await new Promise((resolve) => {
          confirmOverlay._onDismissOutside = () => {
            hideConfirm();
            resolve("tvd");
          };
          okConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("tvd");
          };
          cancelConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("savetwt");
          };
        });
        setTwitterSource(chosen);
        data = await scrapeTwitter(url);
      }
    } else if (url.includes("spotify.com")) {
      if (preferServer === "server1") setSpotifySource("spotidown");
      else if (preferServer === "server2") setSpotifySource("soundloaders");
      else setSpotifySource(null);
      data = await scrapeSpotify(url);
      if (data && data.requireSource) {
        confirmTitle.textContent =
          translations[currentLang]["label-choose-server"] || "Choose server";
        confirmMessage.textContent = t("server-desc-spotify");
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
        const chosen = await new Promise((resolve) => {
          confirmOverlay._onDismissOutside = () => {
            hideConfirm();
            resolve("spotidown");
          };
          okConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("spotidown");
          };
          cancelConfirmBtn.onclick = () => {
            confirmOverlay._onDismissOutside = null;
            hideConfirm();
            resolve("soundloaders");
          };
        });
        setSpotifySource(chosen);
        data = await scrapeSpotify(url);
      }
    } else if (url.includes("pinterest.com") || url.includes("pin.it")) {
      data = await scrapePinterest(url);
    } else if (url.includes("music.apple.com")) {
      data = await scrapeAppleMusic(url);
    } else if (url.includes("facebook.com") || url.includes("fb.watch")) {
      data = await scrapeFacebook(url);
    } else if (
      url.includes("xiaohongshu.com") ||
      url.includes("rednote.com") ||
      url.includes("xhslink.com") ||
      url.includes("xhslink.cn")
    ) {
      data = await scrapeRedNote(url);
    } else if (url.includes("douyin.com")) {
      data = await scrapeDouyin(url);
    } else if (
      url.includes("bilibili.com") ||
      url.includes("b23.tv") ||
      url.includes("bili.im") ||
      url.includes("bilibili.tv")
    ) {
      data = await scrapeBilibili(url);
    } else if (url.includes("threads.net") || url.includes("threads.com")) {
      data = await scrapeThreads(url);
    } else if (url.includes("bandcamp.com")) {
      data = await scrapeBandcamp(url);
    } else if (url.includes("pixiv.net")) {
      data = await scrapePixiv(url);
    } else if (url.includes("reddit.com") || url.includes("redd.it")) {
      data = await scrapeReddit(url);
    } else if (
      url.includes("terabox") ||
      url.includes("1024tera") ||
      url.includes("nephobox") ||
      url.includes("4funbox") ||
      url.includes("mirrobox") ||
      url.includes("momerybox") ||
      url.includes("tibibox")
    ) {
      data = await scrapeTeraBox(url);
    } else if (
      url.includes("soundcloud.com") ||
      url.includes("on.soundcloud.com")
    ) {
      data = await scrapeSoundCloud(url);
    } else if (
      url.includes("weibo.com") ||
      url.includes("weibo.cn")
    ) {
      data = await scrapeWeibo(url);
    } else {
      data = { status: false, message: "URL not supported yet." };
    }

    if (analyzeCancelled) {
      downloadBtn.removeEventListener("click", cancelAnalyzeHandler);
      return;
    }

    if (data && data.status) {
      downloadBtn.removeEventListener("click", cancelAnalyzeHandler);
      const history = JSON.parse(localStorage.getItem("mori_history") || "[]");
      const existing = history.find(
        (item) => cleanUrl(item.url) === cleanUrl(url),
      );
      if (existing && existing.localFiles && existing.localFiles.length > 0) {
        for (const dl of data.result.downloads) {
          const match = existing.localFiles.find((lf) => lf.type === dl.type);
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

      // Auto-Clear Input Box
      autoClearInputBox();

      // Auto Download Link if enabled
      if (localStorage.getItem("mori_auto_download") === "true") {
        setTimeout(() => {
          const dlBtn = document.querySelector(
            "#resultSection .dl-item, #resultSection .btn-download, #resultSection .dl-btn, #resultSection [data-url]",
          );
          if (dlBtn) dlBtn.click();
        }, 500);
      }
    } else {
      downloadBtn.removeEventListener("click", cancelAnalyzeHandler);
      const errMsg = data?.message || "Unknown error occurred.";
      handleScrapeError(data, data?.statusCode);
      if (loaderText)
        loaderText.textContent =
          translations[currentLang]["label-error"] + ": " + errMsg;
      hideLoader(3000);
      if (supportedSection) supportedSection.classList.remove("hidden");
      autoClearInputBox();
    }
  } catch (err) {
    downloadBtn.removeEventListener("click", cancelAnalyzeHandler);
    if (err._isCancelled) {
      // Silent cancel — already handled by cancelAnalyzeHandler
    } else {
      console.error("[CRITICAL] Download Flow Error:", err);
      if (loaderText)
        loaderText.textContent =
          translations[currentLang]["label-fatal"] + ": " + err.message;
      showToast(
        translations[currentLang]["label-fatal-error"] + ": " + err.message,
      );
      hideLoader(5000);
      if (supportedSection) supportedSection.classList.remove("hidden");
      autoClearInputBox();
    }
  }

  downloadBtn.classList.remove("is-cancelling");
  downloadBtn.disabled = false;
  downloadBtn.textContent = translations[currentLang]["btn-analyze"];
});
