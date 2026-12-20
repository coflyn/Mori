// resultModal.js — media detail modal
import { translations } from "../i18n/index.ts";
import {
  showToast,
  stopAllMedia,
  truncate,
  copyToClipboard,
  openNativeFolder,
  Filesystem,
} from "../utils/index.ts";
import { currentLang } from "../modules/core.ts";
import { renderMediaSlides } from "./result.ts";
import type { MediaItem } from "./result.ts";

// History item as stored in localStorage "mori_history"
type ModalLocalFile = {
  path?: string;
  uri?: string;
  type?: string;
  title?: string;
  thumbnail?: string | null;
};
type ModalDownload = {
  url?: string;
  src?: string;
  type?: string;
  title?: string;
  thumbnail?: string;
  localUrl?: string;
  localSrc?: string;
  localPath?: string;
  localUri?: string;
  path?: string;
  uri?: string;
};
type ModalItem = {
  url: string;
  title?: string;
  type?: string;
  thumbnail?: string | null;
  localThumbnail?: string | null;
  localUri?: string | null;
  filePath?: string;
  favorite?: boolean;
  localFiles?: ModalLocalFile[];
  downloads?: ModalDownload[];
};

export function detectMediaType(
  pathOrUrl: string | null | undefined,
  explicitType?: string,
) {
  const upper = (explicitType || "").toUpperCase();
  if (upper.includes("PDF")) return "PDF";
  if (upper.includes("VIDEO") || upper.includes("MP4")) return "VIDEO";
  if (
    upper.includes("AUDIO") ||
    upper.includes("MP3") ||
    upper.includes("WAV") ||
    upper.includes("M4A")
  )
    return "MP3";
  if (upper.includes("IMAGE") || upper.includes("PHOTO")) return "IMAGE";

  const clean = String(pathOrUrl || "")
    .toLowerCase()
    .split("?")[0]
    .split("#")[0];
  if (/\.pdf$/i.test(clean)) return "PDF";
  if (/\.(mp4|webm|mov|mkv|m4v|3gp|flv)$/i.test(clean)) return "VIDEO";
  if (/\.(mp3|wav|m4a|aac|flac|ogg|opus|weba)$/i.test(clean)) return "MP3";
  if (/\.(jpe?g|png|webp|gif|svg|avif|bmp)$/i.test(clean)) return "IMAGE";
  return "IMAGE";
}

export function getCleanDirectoryPath(
  item: ModalItem,
  rawFile: string,
  itemType?: string,
) {
  let p = rawFile || "";
  if (!p) {
    if (item?.localFiles && item.localFiles.length > 0) {
      const match = itemType
        ? item.localFiles.find((f) => f.type === itemType)
        : null;
      const chosen = match || item.localFiles[0];
      p = chosen.path || chosen.uri || "";
    } else if (item?.localUri) {
      p = item.localUri;
    } else if (item?.filePath) {
      p = item.filePath;
    }
  }

  if (p) {
    let cleaned = String(p);
    try {
      cleaned = decodeURIComponent(cleaned);
    } catch (_) {}
    if (cleaned.includes("_capacitor_file_")) {
      cleaned = cleaned.substring(cleaned.indexOf("_capacitor_file_") + 16);
    }
    cleaned = cleaned.replace(/^file:\/\//i, "");
    cleaned = cleaned.replace(/^\/storage\/emulated\/0\//i, "");
    cleaned = cleaned.replace(/^\/sdcard\//i, "");

    const isWindowsDrive = /^[a-zA-Z]:[/\\]/.test(cleaned);
    const isUnixAbsolute = cleaned.startsWith("/");

    if (!isWindowsDrive && !isUnixAbsolute) {
      cleaned = cleaned.replace(/^\//, "");
    }

    const lastSlash = Math.max(
      cleaned.lastIndexOf("/"),
      cleaned.lastIndexOf("\\"),
    );
    if (lastSlash !== -1) {
      return cleaned.substring(0, lastSlash);
    }
    if (!cleaned.includes(".")) {
      return cleaned;
    }
  }

  // Fallback by format / category
  const type = (itemType || item?.type || "").toUpperCase();
  const title = (item?.title || item?.url || "").toLowerCase();
  const isPdf =
    type.includes("PDF") ||
    title.endsWith(".pdf") ||
    item?.type === "PDF" ||
    (item?.localFiles &&
      item.localFiles.some((f) =>
        (f?.path || f?.uri || "").toLowerCase().endsWith(".pdf"),
      )) ||
    (item?.downloads &&
      item.downloads.some((d) =>
        (d?.type || "").toUpperCase().includes("PDF"),
      ));

  if (isPdf) {
    return "Download/Mori";
  }

  const isAudio =
    type === "AUDIO" ||
    type === "MP3" ||
    item?.type === "AUDIO" ||
    item?.type === "MP3" ||
    title.endsWith(".mp3") ||
    title.endsWith(".m4a") ||
    (item?.url &&
      (item.url.includes("spotify") ||
        item.url.includes("soundcloud") ||
        item.url.includes("bandcamp") ||
        item.url.includes("music.apple")));

  if (isAudio) {
    return localStorage.getItem("mori_music_path") || "Music/Mori";
  }

  const isPhoto =
    type === "IMAGE" ||
    type === "PHOTO" ||
    item?.type === "IMAGE" ||
    item?.type === "PHOTO" ||
    title.endsWith(".jpg") ||
    title.endsWith(".png") ||
    title.endsWith(".webp") ||
    (item?.url && item.url.includes("pinterest"));

  if (isPhoto) {
    return "Pictures/Mori";
  }

  return (
    localStorage.getItem("mori_download_path") || "Download/Mori"
  );
}

let modalCurrentSlide = 0;

export async function showModal(
  item: ModalItem,
  onRedownload: (url: string) => void,
) {
  try {
    if (!item) return;
    window._moriIsModalOpen = true;

    const modalTitle = document.getElementById("modalTitle");
    const modalUrl = document.getElementById("modalUrl");
    const modalOverlay = document.getElementById("modalOverlay");
    const slidesWrapper = document.getElementById("modalSlidesWrapper");
    const sliderNav = document.getElementById("modalSliderNav");
    const redownloadBtn = document.getElementById("redownloadBtn");

    if (!modalOverlay || !slidesWrapper) {
      console.error("Modal elements not found!");
      return;
    }

    // Reset visibility and content
    modalOverlay.classList.remove("hidden");
    modalOverlay.style.display = "flex";

    if (modalTitle)
      modalTitle.textContent = truncate(item.title || "Detail", 100);
    stopAllMedia(slidesWrapper);
    slidesWrapper.innerHTML = "";
    modalCurrentSlide = 0;

    const localFiles = item.localFiles || [];
    const displayItems: MediaItem[] = [];

    const toRawFileUrl = (pathOrUri: string | undefined) => {
      if (!pathOrUri) return "";
      if (
        pathOrUri.startsWith("http://") ||
        pathOrUri.startsWith("https://") ||
        pathOrUri.startsWith("data:") ||
        pathOrUri.startsWith("blob:") ||
        pathOrUri.startsWith("content://")
      ) {
        return pathOrUri;
      }
      let full = String(pathOrUri);
      try {
        full = decodeURIComponent(full);
      } catch (_) {}
      if (full.includes("_capacitor_file_")) {
        full = full.substring(full.indexOf("_capacitor_file_") + 16);
      }
      if (full.startsWith("file://")) {
        return full;
      }
      const platform = window.Capacitor?.getPlatform?.();
      if (!full.startsWith("/")) {
        if (platform === "android") {
          full = "/storage/emulated/0/" + full.replace(/^\//, "");
        }
      }
      return full.startsWith("file://")
        ? full
        : "file://" + (full.startsWith("/") ? full : "/" + full);
    };

    const toCapacitorUrl = (pathOrUri: string | undefined) => {
      if (!pathOrUri) return "";
      if (
        pathOrUri.startsWith("http://") ||
        pathOrUri.startsWith("https://") ||
        pathOrUri.startsWith("data:") ||
        pathOrUri.startsWith("blob:") ||
        pathOrUri.startsWith("asset:")
      ) {
        return pathOrUri;
      }
      const rawFile = toRawFileUrl(pathOrUri);
      return window.Capacitor?.convertFileSrc(rawFile) || rawFile;
    };

    const hasDownloadedFiles =
      (localFiles && localFiles.length > 0) ||
      !!item.localUri ||
      (item.downloads &&
        item.downloads.some((dl) => dl && (dl.localUrl || dl.localSrc)));

    if (hasDownloadedFiles) {
      if (localFiles.length > 0) {
        localFiles.forEach((file) => {
          if (file && (file.path || file.uri)) {
            const fileSrc = file.uri || file.path;
            const mediaType = detectMediaType(fileSrc, file.type);

            const isImg = mediaType === "IMAGE";
            const thumb = isImg
              ? toCapacitorUrl(fileSrc)
              : file.thumbnail || item.localThumbnail || item.thumbnail;

            displayItems.push({
              url: toCapacitorUrl(fileSrc),
              remoteUrl: null,
              rawPath: file.path || file.uri,
              rawUri: file.uri || file.path,
              type: mediaType,
              thumbnail: thumb,
              title: file.title || item.title,
              isLocal: true,
              file: file,
            });
          }
        });
      } else if (item.localUri) {
        const fileSrc = item.localUri;
        const mediaType = detectMediaType(fileSrc, item.type);
        const isImg = mediaType === "IMAGE";
        displayItems.push({
          url: toCapacitorUrl(fileSrc),
          rawPath: item.localUri,
          rawUri: item.localUri,
          type: mediaType,
          thumbnail: isImg ? toCapacitorUrl(fileSrc) : (item.localThumbnail || item.thumbnail),
          title: item.title,
          isLocal: true,
        });
      } else if (item.downloads && item.downloads.length > 0) {
        item.downloads.forEach((dl) => {
          if (dl && (dl.localUrl || dl.localSrc)) {
            const localUrl = (dl.localUrl || dl.localSrc)!;
            const mediaType = detectMediaType(localUrl, dl.type);
            const isImg = mediaType === "IMAGE";
            displayItems.push({
              url: localUrl,
              remoteUrl: null,
              rawPath: dl.localPath || dl.path || localUrl,
              rawUri: dl.localUri || dl.uri || localUrl,
              type: mediaType,
              thumbnail: isImg ? localUrl : (dl.thumbnail || item.localThumbnail || item.thumbnail),
              title: dl.title || item.title,
              isLocal: true,
            });
          }
        });
      }
    } else {
      const photoDownloads = item.downloads
        ? item.downloads.filter((dl) => {
            const t = (dl?.type || "").toUpperCase();
            return t.includes("PHOTO") || t.includes("IMAGE");
          })
        : [];

      if (photoDownloads.length > 0) {
        photoDownloads.forEach((dl) => {
          const photoUrl = dl.url || dl.src;
          displayItems.push({
            url: photoUrl as string,
            type: "IMAGE",
            thumbnail: dl.thumbnail || photoUrl || item.thumbnail,
            title: dl.title || item.title,
            isLocal: false,
          });
        });
      } else {
        const firstDl = item.downloads?.[0];
        const mediaType = detectMediaType(
          firstDl?.url || item.url,
          firstDl?.type || item.type,
        );

        displayItems.push({
          url:
            (mediaType === "IMAGE" && (item.thumbnail || firstDl?.url)) ||
            firstDl?.url ||
            item.thumbnail ||
            item.url ||
            "",
          type: mediaType,
          thumbnail: item.thumbnail,
          title: item.title,
          isLocal: false,
        });
      }
    }

    renderMediaSlides(slidesWrapper, displayItems, item.thumbnail);

    const modalPath = document.getElementById("modalPath");
    const pathVal = modalPath ? modalPath.querySelector(".path-val") : null;
    const pathStatus = modalPath ? modalPath.querySelector(".path-status") : null;

    const showMissingStatus = () => {
      if (!modalPath) return;
      modalPath.classList.add("file-deleted");
      if (pathStatus) {
        const missingText =
          translations[currentLang]?.["label-file-missing"] ||
          translations["en"]?.["label-file-missing"] ||
          "File missing";
        pathStatus.textContent = `(${missingText})`;
        pathStatus.classList.remove("hidden");
      }
    };

    const clearMissingStatus = () => {
      if (!modalPath) return;
      modalPath.classList.remove("file-deleted");
      if (pathStatus) pathStatus.classList.add("hidden");
    };

    const updateModalSlider = () => {
      const slides = slidesWrapper.querySelectorAll(".preview-slide");
      slides.forEach((s, i) => {
        const isActive = i === modalCurrentSlide;
        s.classList.toggle("active", isActive);
        const media = s.querySelector<HTMLMediaElement>("video, audio");
        const playerContainer = s.querySelector<HTMLElement & { _tryAutoPlay?: () => void }>(
          ".mori-player-container",
        );
        if (isActive) {
          if (playerContainer && typeof playerContainer._tryAutoPlay === "function") {
            playerContainer._tryAutoPlay();
          } else if (media) {
            const isLoop = localStorage.getItem("mori_loop") !== "false";
            media.loop = isLoop;
            if (isLoop) media.setAttribute("loop", "");
            else media.removeAttribute("loop");
            if (localStorage.getItem("mori_autoplay") !== "false") {
              if (media.paused) {
                const playPromise = media.play();
                if (playPromise !== undefined) {
                  playPromise.catch((err) => {
                    if (
                      err &&
                      (err.name === "NotAllowedError" || err.name === "AbortError") &&
                      !media.muted &&
                      media.tagName === "VIDEO"
                    ) {
                      console.warn("Unmuted autoplay restricted, attempting muted:", err);
                      media.muted = true;
                      const pc = media.closest(".mori-player-container");
                      if (pc) {
                        const unmute = pc.querySelector(".unmute-icon");
                        const mute = pc.querySelector(".mute-icon");
                        if (unmute && mute) {
                          unmute.classList.add("hidden");
                          mute.classList.remove("hidden");
                        }
                      }
                      media.play().catch(() => {});
                    }
                  });
                }
              }
            }
          }
        } else {
          if (media) {
            media.pause();
            try {
              if (media.currentTime > 0.5) {
                media.currentTime = 0;
              }
            } catch (_) {}
          }
        }
      });

      const indicator = document.getElementById("modalSlideIndicator");
      if (indicator)
        indicator.textContent = `${modalCurrentSlide + 1} / ${displayItems.length}`;

      // Update Directory Path and open file action for the current active slide
      const currentSlide = displayItems[modalCurrentSlide];
      if (modalPath && currentSlide) {
        let rawPath =
          currentSlide.rawPath ||
          currentSlide.rawUri ||
          currentSlide.file?.path ||
          currentSlide.file?.uri ||
          "";

        if (!rawPath && item.localFiles && item.localFiles.length > 0) {
          const matched =
            item.localFiles.find((f) => f.type === currentSlide.type) ||
            item.localFiles[modalCurrentSlide] ||
            item.localFiles[0];
          rawPath = matched?.path || matched?.uri || "";
        }
        if (!rawPath) {
          rawPath = item.localUri || item.filePath || "";
        }

        const dirPath = getCleanDirectoryPath(item, rawPath, currentSlide.type);

        if (pathVal) {
          pathVal.textContent = dirPath;
        } else {
          modalPath.textContent = dirPath;
        }
        modalPath.title = dirPath;

        const hadDownloadedFiles =
          (item.localFiles && item.localFiles.length > 0) || !!item.localUri;

        if (hadDownloadedFiles && (!hasDownloadedFiles || !currentSlide.isLocal)) {
          showMissingStatus();
        } else {
          clearMissingStatus();
        }

        modalPath.onclick = async () => {
          if (rawPath) {
            const opened = await openNativeFolder(dirPath || rawPath);
            if (opened) return;

            if (window.MoriMainBridge?.openFile) {
              const fileOpened = window.MoriMainBridge.openFile(rawPath);
              if (fileOpened) return;
            }
          }
          copyToClipboard(dirPath);
        };
      }
    };

    if (displayItems.length > 1) {
      if (sliderNav) sliderNav.classList.remove("hidden");
      const prevBtn = document.getElementById("modalSlidePrevBtn");
      const nextBtn = document.getElementById("modalSlideNextBtn");
      if (prevBtn) {
        prevBtn.onclick = (e) => {
          e.stopPropagation();
          modalCurrentSlide =
            (modalCurrentSlide - 1 + displayItems.length) % displayItems.length;
          updateModalSlider();
        };
      }
      if (nextBtn) {
        nextBtn.onclick = (e) => {
          e.stopPropagation();
          modalCurrentSlide = (modalCurrentSlide + 1) % displayItems.length;
          updateModalSlider();
        };
      }

      // Horizontal Touch Swipe for modal slider
      let touchStartX = 0;
      let touchStartY = 0;

      slidesWrapper.ontouchstart = (e) => {
        if (e.touches && e.touches.length === 1) {
          touchStartX = e.touches[0].clientX;
          touchStartY = e.touches[0].clientY;
        }
      };

      slidesWrapper.ontouchend = (e) => {
        if (!e.changedTouches || e.changedTouches.length === 0) return;
        const target = e.target as Element;
        if (
          target.closest("input") ||
          target.closest("button") ||
          target.closest(".mori-player-controls") ||
          target.closest(".custom-controls") ||
          target.closest(".player-control-btn") ||
          target.closest(".timeline-container") ||
          target.closest(".scrubber-bar")
        ) {
          return;
        }

        const touchEndX = e.changedTouches[0].clientX;
        const touchEndY = e.changedTouches[0].clientY;
        const diffX = touchStartX - touchEndX;
        const diffY = touchStartY - touchEndY;

        if (Math.abs(diffX) > 40 && Math.abs(diffX) > Math.abs(diffY) * 1.3) {
          if (diffX > 0) {
            modalCurrentSlide = (modalCurrentSlide + 1) % displayItems.length;
            updateModalSlider();
          } else {
            modalCurrentSlide =
              (modalCurrentSlide - 1 + displayItems.length) % displayItems.length;
            updateModalSlider();
          }
        }
      };
    } else {
      if (sliderNav) sliderNav.classList.add("hidden");
      slidesWrapper.ontouchstart = null;
      slidesWrapper.ontouchend = null;
    }

    if (hasDownloadedFiles) {
      slidesWrapper.addEventListener(
        "error",
        (e) => {
          const target = e.target as HTMLElement;
          if (
            target &&
            (target.tagName === "VIDEO" ||
              target.tagName === "AUDIO" ||
              target.tagName === "IMG") &&
            !target.classList.contains("fallback-img") &&
            !target.classList.contains("poster-img") &&
            !target.classList.contains("audio-artwork-img")
          ) {
            const activeSlide = displayItems[modalCurrentSlide];
            // Artwork image in audio slide must never mark audio file as missing
            if (activeSlide?.type === "MP3" && target.tagName === "IMG") {
              return;
            }
            // For audio/video, dedicated fallback handles playback; only mori_media_load_error marks missing
            if (target.tagName === "AUDIO" || target.tagName === "VIDEO") {
              return;
            }
            if (activeSlide?.isLocal) {
              showMissingStatus();
            }
          }
        },
        true,
      );
      slidesWrapper.addEventListener("mori_media_load_error", showMissingStatus);
      slidesWrapper.addEventListener("mori_media_loaded", clearMissingStatus);
      slidesWrapper.addEventListener("loadeddata", clearMissingStatus, true);
      slidesWrapper.addEventListener("loadedmetadata", clearMissingStatus, true);
      slidesWrapper.addEventListener("canplay", clearMissingStatus, true);
      slidesWrapper.addEventListener("canplaythrough", clearMissingStatus, true);
      slidesWrapper.addEventListener("playing", clearMissingStatus, true);
      slidesWrapper.addEventListener("load", clearMissingStatus, true);
    }

    requestAnimationFrame(() => {
      updateModalSlider();
    });

    if (modalUrl) {
      const rawUrl = item.url || "";
      const displayUrl =
        rawUrl.length > 50 ? rawUrl.substring(0, 50) + "..." : rawUrl;
      modalUrl.textContent = displayUrl;
      modalUrl.title = rawUrl;
      modalUrl.onclick = () => copyToClipboard(rawUrl);
    }

    const modalFavBtn = document.getElementById("modalFavBtn");
    if (modalFavBtn) {
      let isFav = !!item.favorite;
      const hist = JSON.parse(localStorage.getItem("mori_history") || "[]");
      const found = hist.find((h: ModalItem) => h.url === item.url);
      if (found) isFav = !!found.favorite;

      const updateFavUI = (active: boolean) => {
        modalFavBtn.classList.toggle("active", active);
        const icon = modalFavBtn.querySelector(".heart-icon");
        if (icon) {
          icon.setAttribute("fill", active ? "#ff3b5c" : "none");
          icon.setAttribute("stroke", active ? "#ff3b5c" : "currentColor");
        }
      };
      updateFavUI(isFav);

      modalFavBtn.onclick = (e) => {
        e.stopPropagation();
        if (typeof window.toggleMoriFavorite === "function") {
          const newFavState = window.toggleMoriFavorite(item.url);
          updateFavUI(newFavState);
          item.favorite = newFavState;
        }
      };

      const onFavSync = (e: CustomEvent) => {
        if (
          e.detail &&
          (e.detail.url === item.url ||
            (e.detail.item && e.detail.item.url === item.url))
        ) {
          item.favorite = e.detail.favorite;
          updateFavUI(e.detail.favorite);
        }
      };
      window.addEventListener("mori_favorite_toggled", onFavSync as EventListener, {
        once: true,
      });
    }

    if (redownloadBtn) {
      const isLocalToolItem = typeof item.url === "string" && item.url.startsWith("mori-tool:");
      if (isLocalToolItem) {
        redownloadBtn.classList.add("hidden");
      } else {
        redownloadBtn.classList.remove("hidden");
      }

      redownloadBtn.onclick = (e) => {
        e.stopPropagation();
        window._moriIsModalOpen = false;
        stopAllMedia(slidesWrapper);
        slidesWrapper.innerHTML = "";
        modalOverlay.classList.add("hidden");
        modalOverlay.style.display = "none";
        onRedownload(item.url);
      };
    }
  } catch (err) {
    console.error("showModal error:", err);
    showToast(
      translations[currentLang]["label-modal-error"] + ": " + (err as Error).message,
    );
  }
}
