// result.js — result section rendering, slider UI, PDF gallery export
import { translations, t } from "../i18n/index.ts";
import { createVideoPlayer } from "../components/player.ts";
import type { PlayerSource } from "../components/player.ts";
import {
  truncate,
  showToast,
  stopAllMedia,
  requestWakeLock,
  releaseWakeLock,
  playCompletionSound,
  Filesystem,
  CapacitorHttp,
  CHROME_UA,
  copyToClipboard,
} from "../utils/index.ts";
import {
  currentLang,
  currentSlideIndex,
  slideData,
  setCurrentSlideIndex,
  setSlideData,
} from "../modules/core.ts";
import { startNativeDownload } from "./nativeDownload.ts";
import { getRemoteSizeLabel } from "../downloader/size.ts";
import { downloadBubble } from "./downloadBubble.ts";
import { escapeHtml } from "../ui.ts";
import { saveToHistory } from "../modules/history.ts";
import { ensurePdfLib } from "../utils/pdfHelper.ts";

// One preview or download entry from a scraper result or a history item
export type MediaItem = PlayerSource & {
  url: string;
  quality?: string;
  isMirror?: boolean;
  isLive?: boolean;
  file?: { path?: string; uri?: string };
};

type ScraperResult = {
  title?: string;
  thumbnail?: string;
  sourceUrl?: string;
  downloads: MediaItem[];
};

type PlayerContainer = HTMLElement & {
  _tryAutoPlay?: () => void;
  _cleanup?: () => void;
};

export function renderMediaSlides(
  container: HTMLElement,
  items: MediaItem[],
  resultThumbnail?: string | null,
) {
  if (!container) return;

  // Cleanup old players before clearing
  container.querySelectorAll<PlayerContainer>(".mori-player-container").forEach((pc) => {
    if (pc._cleanup) pc._cleanup();
  });
  container.innerHTML = "";

  const isDataSaver = localStorage.getItem("mori_data_saver") === "true";

  items.forEach((dl, index) => {
    const slide = document.createElement("div");
    slide.className = `preview-slide ${index === 0 ? "active" : ""}`;

    const rawUrl =
      typeof dl.url === "string"
        ? dl.url
        : (dl.url as { url?: string; src?: string } | undefined)?.url ||
          (dl.url as { url?: string; src?: string } | undefined)?.src ||
          String(dl.url || "");
    const lowerUrl = rawUrl.toLowerCase();
    const upperType = dl.type ? dl.type.toUpperCase() : "";

    const isPdf =
      lowerUrl.includes(".pdf") ||
      upperType.includes("PDF");

    const isAudio =
      !isPdf &&
      (lowerUrl.endsWith(".mp3") ||
        lowerUrl.includes(".mp3?") ||
        lowerUrl.includes(".m4a") ||
        lowerUrl.includes(".wav") ||
        lowerUrl.includes(".flac") ||
        lowerUrl.includes(".aac") ||
        lowerUrl.includes(".ogg") ||
        lowerUrl.includes(".opus") ||
        lowerUrl.includes("audio") ||
        upperType.includes("MP3") ||
        upperType.includes("WAV") ||
        upperType.includes("AUDIO"));

    const isImage =
      !isPdf &&
      !isAudio &&
      (lowerUrl.includes(".jpg") ||
        lowerUrl.includes(".jpeg") ||
        lowerUrl.includes(".png") ||
        lowerUrl.includes(".webp") ||
        lowerUrl.includes(".gif") ||
        /\.(jpg|jpeg|png|webp|gif)/i.test(lowerUrl) ||
        upperType.includes("IMAGE") ||
        upperType.includes("GIF") ||
        upperType.includes("PHOTO"));

    const isVideo =
      !isImage &&
      !isAudio &&
      !isPdf &&
      (lowerUrl.includes(".mp4") ||
        lowerUrl.includes(".m3u8") ||
        lowerUrl.includes("video") ||
        upperType.includes("VIDEO") ||
        upperType.includes("MP4") ||
        /\d+p/i.test(upperType));

    const isLocal =
      dl.url.includes("_capacitor_file_") ||
      dl.url.startsWith("file://") ||
      dl.url.startsWith("content://");

    if (isVideo) {
      if (isDataSaver && !isLocal) {
        const placeholder = document.createElement("div");
        placeholder.className = "data-saver-placeholder";
        placeholder.innerHTML = `
          <svg viewBox="0 0 24 24" width="48" height="48" fill="currentColor">
            <path d="M21 19V5c0-1.1-.9-2-2-2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2zM8.5 13.5l2.5 3.01L14.5 12l4.5 6H5l3.5-4.5z"/>
          </svg>
          <p>${translations[currentLang]["label-datasaver"]}</p>
        `;
        placeholder.style.cursor = "pointer";
        placeholder.onclick = () => {
          slide.removeChild(placeholder);
          const playerContainer = createVideoPlayer(dl, index, resultThumbnail);
          slide.appendChild(playerContainer);
        };
        slide.appendChild(placeholder);
      } else {
        const playerContainer = createVideoPlayer(dl, index, resultThumbnail);
        slide.appendChild(playerContainer);
      }
    } else if (isAudio) {
      const thumbSrc = dl.thumbnail || resultThumbnail || "";
      if (thumbSrc) {
        if (isDataSaver && !isLocal) {
          const placeholder = document.createElement("div");
          placeholder.className = "data-saver-placeholder";
          placeholder.style.cursor = "pointer";
          placeholder.innerHTML = `<p>${translations[currentLang]["label-datasaver"]}</p>`;
          placeholder.onclick = () => {
            slide.removeChild(placeholder);
            const img = document.createElement("img");
            img.className = "audio-artwork-img";
            img.style.width = "100%";
            img.style.maxHeight = "300px";
            img.style.objectFit = "cover";
            img.style.borderRadius = "8px";
            img.style.marginBottom = "15px";

            setupImageLoading(
              img,
              thumbSrc,
              resultThumbnail,
            );
            slide.appendChild(img);
          };
          slide.appendChild(placeholder);
        } else {
          const img = document.createElement("img");
          img.className = "audio-artwork-img";
          img.style.width = "100%";
          img.style.maxHeight = "300px";
          img.style.objectFit = "cover";
          img.style.borderRadius = "8px";
          img.style.marginBottom = "15px";

          setupImageLoading(
            img,
            thumbSrc,
            resultThumbnail,
          );
          slide.appendChild(img);
        }
      } else {
        const audioPlaceholder = document.createElement("div");
        audioPlaceholder.className = "mori-player-audio-placeholder";
        audioPlaceholder.style.width = "100%";
        audioPlaceholder.style.height = "160px";
        audioPlaceholder.style.display = "flex";
        audioPlaceholder.style.justifyContent = "center";
        audioPlaceholder.style.alignItems = "center";
        audioPlaceholder.style.background = "var(--surface, rgba(0,0,0,0.03))";
        audioPlaceholder.style.borderRadius = "12px";
        audioPlaceholder.style.marginBottom = "14px";
        audioPlaceholder.innerHTML = `
          <div style="width:64px;height:64px;border-radius:50%;background:rgba(217,119,138,0.12);display:flex;align-items:center;justify-content:center;color:#d9778a;">
            <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor">
              <path d="M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z"/>
            </svg>
          </div>
        `;
        slide.appendChild(audioPlaceholder);
      }

      const audio: HTMLAudioElement & { _isStopped?: boolean } =
        document.createElement("audio");
      audio.controls = true;
      audio.style.width = "100%";
      const autoPlaySetting = localStorage.getItem("mori_autoplay") !== "false";
      const loopSetting = localStorage.getItem("mori_loop") !== "false";
      audio.autoplay = false;
      audio.loop = loopSetting;
      if (loopSetting) audio.setAttribute("loop", "");
      audio.addEventListener("ended", () => {
        if (localStorage.getItem("mori_loop") !== "false") {
          audio.currentTime = 0;
          audio.play().catch(() => {});
        }
      });

      let cleanPath = dl.rawUri || dl.rawPath || dl.url || "";
      if (cleanPath.includes("_capacitor_file_")) {
        cleanPath = cleanPath.substring(
          cleanPath.indexOf("_capacitor_file_") + 16,
        );
      }
      if (cleanPath.startsWith("file://")) {
        cleanPath = cleanPath.replace(/^file:\/\//, "");
      }
      try {
        cleanPath = decodeURIComponent(cleanPath);
      } catch (_) {}

      audio.src = dl.url;

      let audioRetried = false;
      let audioRemoteRetried = false;
      audio.onerror = async () => {
        if (
          !audioRetried &&
          (dl.url.includes("_capacitor_file_") ||
            dl.url.startsWith("file://")) &&
          window.Capacitor?.isNativePlatform?.() &&
          Filesystem
        ) {
          audioRetried = true;
          console.warn("Attempting local blob fallback for audio...");
          try {
            const rawTarget = dl.rawPath || cleanPath;
            let relPath = rawTarget
              .replace(/^.*\/storage\/emulated\/0\//, "")
              .replace(/^\//, "");
            try {
              relPath = decodeURIComponent(relPath);
            } catch (_) {}

            let res;
            const dirsToTry = ["EXTERNAL_STORAGE", "DOCUMENTS", "EXTERNAL"];
            for (const d of dirsToTry) {
              try {
                res = await Filesystem.readFile({
                  path: relPath,
                  directory: d,
                });
                if (res && res.data) break;
              } catch (_) {}
            }

            if (!res && dl.rawPath) {
              let directRaw = dl.rawPath;
              try {
                directRaw = decodeURIComponent(directRaw);
              } catch (_) {}
              for (const d of dirsToTry) {
                try {
                  res = await Filesystem.readFile({
                    path: directRaw,
                    directory: d,
                  });
                  if (res && res.data) break;
                } catch (_) {}
              }
            }

            if (!res) {
              let absP = cleanPath;
              try {
                absP = decodeURIComponent(absP);
              } catch (_) {}
              try {
                res = await Filesystem.readFile({ path: absP });
              } catch (_) {}
            }

            if (res && res.data) {
              if (audio._isStopped || !audio.isConnected) return;
              const byteChars = atob(res.data);
              const byteArr = new Uint8Array(byteChars.length);
              for (let i = 0; i < byteChars.length; i++) {
                byteArr[i] = byteChars.charCodeAt(i);
              }
              const rawTarget = dl.rawPath || cleanPath || "";
              const ext = rawTarget.split(".").pop()!.toLowerCase();
              const mimeMap = {
                wav: "audio/wav",
                mp3: "audio/mpeg",
                m4a: "audio/mp4",
                aac: "audio/aac",
                flac: "audio/flac",
                ogg: "audio/ogg",
                opus: "audio/opus",
                weba: "audio/webm",
              };
              const audioMime = mimeMap[ext as keyof typeof mimeMap] || "audio/mpeg";
              const blob = new Blob([byteArr], { type: audioMime });
              audio.src = URL.createObjectURL(blob);
              audio.load();
              slide.dispatchEvent(
                new CustomEvent("mori_media_loaded", { bubbles: true }),
              );
              if (
                autoPlaySetting &&
                (index === 0 || slide.classList.contains("active"))
              ) {
                audio.play().catch(() => {});
              }
              return;
            }
          } catch (e) {
            console.warn("Audio blob fallback failed:", e);
          }
        }

        if (
          !isLocal &&
          !audioRemoteRetried &&
          dl.remoteUrl &&
          audio.src !== dl.remoteUrl &&
          navigator.onLine
        ) {
          if (audio._isStopped || !audio.isConnected) return;
          audioRemoteRetried = true;
          audio.src = dl.remoteUrl;
          audio.load();
          return;
        }

        audio.style.display = "none";
        slide.dispatchEvent(
          new CustomEvent("mori_media_load_error", { bubbles: true }),
        );
      };

      slide.appendChild(audio);
    } else if (isPdf) {
      const pdfBox = document.createElement("div");
      pdfBox.className = "pdf-slide-preview";
      pdfBox.style.display = "flex";
      pdfBox.style.flexDirection = "column";
      pdfBox.style.alignItems = "center";
      pdfBox.style.justifyContent = "center";
      pdfBox.style.padding = "48px 16px";
      pdfBox.style.textAlign = "center";
      pdfBox.innerHTML = `
        <svg viewBox="0 0 24 24" width="56" height="56" fill="var(--color-danger, #ef4444)" style="margin-bottom:12px">
          <path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v2h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm10 5.5h1v-3h-1v3z"/>
        </svg>
        <h4 style="margin:0 0 6px 0; font-size:15px; font-weight:600; word-break:break-all;">${escapeHtml(dl.title || "PDF Document")}</h4>
        <span style="font-size:12px; opacity:0.7;">PDF Document</span>
      `;
      slide.appendChild(pdfBox);
    } else {
      if (isDataSaver && !isLocal) {
        const placeholder = document.createElement("div");
        placeholder.className = "data-saver-placeholder";
        placeholder.innerHTML = `<p>${translations[currentLang]["label-datasaver"]}</p>`;
        slide.appendChild(placeholder);
      } else {
        const img = document.createElement("img");
        const imageSrc =
          (typeof dl.url === "string" && dl.url ? dl.url : "") ||
          dl.thumbnail ||
          resultThumbnail ||
          "";
        setupImageLoading(img, imageSrc, dl.thumbnail || resultThumbnail);
        slide.appendChild(img);
      }
    }

    if (isLocal) {
      const badge = document.createElement("div");
      badge.className = "local-badge";
      badge.innerHTML = `
        <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor">
          <path d="M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4L9 16.2z"/>
        </svg>
        <span>${translations[currentLang]["label-offline"] || "Offline"}</span>
      `;
      slide.appendChild(badge);
    }

    container.appendChild(slide);
  });
}

// Image loader with proxy and referer bypass
export function setupImageLoading(
  img: HTMLImageElement,
  src: string,
  resultThumbnail?: string | null,
) {
  let fallbackThumb = resultThumbnail || "";
  const isIndownAsset =
    fallbackThumb.includes("indown.io") &&
    !fallbackThumb.includes("url=") &&
    !fallbackThumb.includes("token=");

  if (
    fallbackThumb &&
    (fallbackThumb.includes("logo") ||
      fallbackThumb.includes("placeholder") ||
      fallbackThumb.includes("images/") ||
      isIndownAsset)
  ) {
    fallbackThumb = "";
  }

  img.src = src || fallbackThumb || "";
  img.referrerPolicy = "no-referrer";
  img.onerror = () => {
    const isLocal =
      img.src.includes("_capacitor_file_") ||
      img.src.startsWith("file://") ||
      img.src.startsWith("data:") ||
      img.src.startsWith("blob:");

    if (isLocal) {
      if (
        !img.dataset.localRetried &&
        window.Capacitor?.isNativePlatform?.() &&
        Filesystem
      ) {
        img.dataset.localRetried = "1";
        let cleanPath = img.src;
        if (cleanPath.includes("_capacitor_file_")) {
          cleanPath = cleanPath.substring(
            cleanPath.indexOf("_capacitor_file_") + 16,
          );
        }
        if (cleanPath.startsWith("file://")) {
          cleanPath = cleanPath.replace(/^file:\/\//, "");
        }
        Filesystem.readFile({ path: cleanPath })
          .then((res: { data?: string }) => {
            if (res && res.data) {
              const ext = cleanPath.split(".").pop()!.toLowerCase();
              const mime =
                ext === "png"
                  ? "image/png"
                  : ext === "webp"
                    ? "image/webp"
                    : "image/jpeg";
              img.src = `data:${mime};base64,${res.data}`;
            } else if (fallbackThumb && img.src !== fallbackThumb) {
              img.src = fallbackThumb;
            }
          })
          .catch(() => {
            if (fallbackThumb && img.src !== fallbackThumb) {
              img.src = fallbackThumb;
            }
          });
      } else if (fallbackThumb && img.src !== fallbackThumb) {
        img.src = fallbackThumb;
      }
      return;
    }

    if (!navigator.onLine) {
      if (fallbackThumb && img.src !== fallbackThumb) {
        img.src = fallbackThumb;
      }
      return;
    }

    if (!img.dataset.retry) {
      const originalSrc = img.src;
      const isWeiboImg =
        originalSrc.includes("sinaimg") || originalSrc.includes("weibo");
      if (isWeiboImg && window.Capacitor?.isNativePlatform?.()) {
        img.dataset.retry = "1";
        (img.onerror as () => void)();
        return;
      }
      img.dataset.retry = "1";
      img.src = `https://images.weserv.nl/?url=${encodeURIComponent(originalSrc)}&default=${encodeURIComponent(originalSrc)}`;
    } else if (
      img.dataset.retry === "1" &&
      window.Capacitor?.isNativePlatform?.()
    ) {
      img.dataset.retry = "2";
      const targetUrl = img.src.includes("weserv.nl")
        ? decodeURIComponent(img.src.split("url=")[1].split("&")[0])
        : img.src;

      let referer = "https://www.google.com/";
      if (
        targetUrl.includes("snaptik.app") ||
        targetUrl.includes("tikdownloader.io") ||
        targetUrl.includes("snapcdn.app")
      )
        referer = "https://tikdownloader.io/";
      if (targetUrl.includes("tiktokio.com")) referer = "https://tiktokio.com/";
      if (targetUrl.includes("instagram.com"))
        referer = "https://www.instagram.com/";
      if (targetUrl.includes("douyin") || targetUrl.includes("douyinpic"))
        referer = "https://www.douyin.com/";
      if (
        targetUrl.includes("xiaohongshu") ||
        targetUrl.includes("xhscdn") ||
        targetUrl.includes("rednote")
      )
        referer = "https://www.xiaohongshu.com/";
      if (
        targetUrl.includes("bilibili") ||
        targetUrl.includes("biliimg") ||
        targetUrl.includes("bili.im")
      )
        referer = "https://www.bilibili.com/";
      if (
        targetUrl.includes("rapidcdn") ||
        targetUrl.includes("snapcdn") ||
        targetUrl.includes("snapsave")
      )
        referer = "https://snapsave.app/";
      if (
        targetUrl.includes("pixiv") ||
        targetUrl.includes("pximg") ||
        targetUrl.includes("pixiv.re")
      )
        referer = "https://www.pixiv.net/";
      if (targetUrl.includes("sinaimg") || targetUrl.includes("weibo"))
        referer = "https://weibo.com/";

      if (CapacitorHttp) {
        CapacitorHttp.get({
          url: targetUrl,
          responseType: "blob",
          headers: {
            Referer: referer,
            "User-Agent":
              "Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1",
          },
        })
          .then((res: { data?: string | Blob }) => {
            if (typeof res?.data === "string" && res.data) {
              img.src = res.data.startsWith("data:")
                ? res.data
                : `data:image/jpeg;base64,${res.data}`;
            } else if (res?.data instanceof Blob) {
              const reader = new FileReader();
              reader.onloadend = () => (img.src = reader.result as string);
              reader.readAsDataURL(res.data);
            }
          })
          .catch(() => {
            img.style.display = "none";
          });
      }
    } else {
      img.style.display = "none";
    }
  };
}

export function updateSliderUI() {
  const slidesWrapper = document.getElementById("slidesWrapper");
  const slides = slidesWrapper
    ? slidesWrapper.querySelectorAll(".preview-slide")
    : [];
  const sliderItems = slideData.filter((dl) => !dl.isMirror);
  const slideIndicator = document.getElementById("slideIndicator");
  const slidePrevBtn = document.getElementById("slidePrevBtn") as HTMLButtonElement;
  const slideNextBtn = document.getElementById("slideNextBtn") as HTMLButtonElement;

  slides.forEach((slide, index) => {
    const media = slide.querySelector<HTMLMediaElement>("video, audio");
    const playerContainer = slide.querySelector<PlayerContainer>(".mori-player-container");
    if (index === currentSlideIndex) {
      slide.classList.add("active");
      if (
        playerContainer &&
        typeof playerContainer._tryAutoPlay === "function"
      ) {
        playerContainer._tryAutoPlay();
      } else if (media) {
        media.loop = localStorage.getItem("mori_loop") !== "false";
        if (localStorage.getItem("mori_autoplay") !== "false") {
          if (media.paused) {
            const playPromise = media.play();
            if (playPromise !== undefined) {
              playPromise.catch((err) => {
                if (
                  err &&
                  (err.name === "NotAllowedError" ||
                    err.name === "AbortError") &&
                  !media.muted &&
                  media.tagName === "VIDEO"
                ) {
                  console.warn(
                    "Unmuted autoplay restricted, attempting muted:",
                    err,
                  );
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
      slide.classList.remove("active");
      if (media) {
        media.pause();
        try {
          if (media.currentTime > 0.5) media.currentTime = 0;
        } catch (_) {}
      }
    }
  });

  if (slideIndicator)
    slideIndicator.textContent = `${currentSlideIndex + 1} / ${sliderItems.length}`;
  if (slidePrevBtn) slidePrevBtn.disabled = currentSlideIndex === 0;
  if (slideNextBtn)
    slideNextBtn.disabled = currentSlideIndex === sliderItems.length - 1;
}

export function renderResult(result: ScraperResult, originalUrl: string) {
  setSlideData(result.downloads);
  setCurrentSlideIndex(0);

  const slidesWrapper = document.getElementById("slidesWrapper");
  const sliderNav = document.getElementById("sliderNav");
  const resultTitle = document.getElementById("resultTitle");
  const downloadList = document.getElementById("downloadList");
  const resultSection = document.getElementById("resultSection");
  const urlInput = document.getElementById("urlInput") as HTMLInputElement;

  if (!slidesWrapper) return;
  stopAllMedia(slidesWrapper);
  slidesWrapper.innerHTML = "";
  if (downloadList) downloadList.innerHTML = "";

  let sliderItems = slideData.filter((dl) => !dl.isMirror);

  // Bilibili, Douyin and RedNote list several qualities; preview only the first video
  const isBilibili =
    /bilibili|bili\.im/i.test(urlInput.value) ||
    (result.title && /bilibili|bili\.im/i.test(result.title.toLowerCase()));
  const isDouyin =
    /douyin/i.test(urlInput.value) ||
    (result.title && /douyin/i.test(result.title.toLowerCase()));
  const isRedNoteVideo =
    (/xiaohongshu|rednote/i.test(urlInput.value) ||
      (result.title &&
        /xiaohongshu|rednote/i.test(result.title.toLowerCase()))) &&
    sliderItems.some((dl) => {
      const t = dl.type?.toUpperCase() || "";
      return t.includes("VIDEO") || t.includes("MP4") || /\d+p/i.test(t);
    });
  const isTwitterVideo =
    (/twitter\.com|x\.com|fixupx|fxtwitter|vxtwitter/i.test(urlInput.value) ||
      (result.title && /twitter/i.test(result.title.toLowerCase()))) &&
    !sliderItems.some((dl) => dl.type === "IMAGE" || dl.type === "PHOTO");
  const isTikTokVideo =
    (/tiktok\.com/i.test(urlInput.value) ||
      (result.title && /tiktok/i.test(result.title.toLowerCase()))) &&
    !sliderItems.some(
      (dl) => dl.type === "IMAGE" || dl.type === "PHOTO" || dl.isLive,
    );

  if (isDouyin) {
    const hasPhoto = sliderItems.some((dl) => {
      const type = (dl.type || "").toUpperCase();
      return type.includes("PHOTO") || type.includes("IMAGE");
    });
    if (hasPhoto) {
      sliderItems = sliderItems.filter((dl) => {
        const type = (dl.type || "").toUpperCase();
        return type.includes("PHOTO") || type.includes("IMAGE");
      });
    } else {
      const nonMirror = sliderItems.find((dl) => !dl.isMirror);
      sliderItems = nonMirror
        ? [nonMirror]
        : sliderItems.length > 0
          ? [sliderItems[0]]
          : [];
    }
  } else if (isBilibili || isRedNoteVideo || isTwitterVideo || isTikTokVideo) {
    const firstItem = sliderItems.find((dl) => !dl.isMirror) || sliderItems[0];
    sliderItems = firstItem ? [firstItem] : [];
  }

  const isSinglePreview =
    /youtube\.com|youtu\.be|spotify\.com|music\.apple\.com|bandcamp\.com|soundcloud\.com|bilibili\.com|bilibili\.tv|bilivideo|bili\.im/i.test(
      urlInput.value,
    ) ||
    (result.title &&
      /youtube|spotify|apple music|bandcamp|soundcloud|bilibili|bili\.im/i.test(
        result.title.toLowerCase(),
      ));

  if (sliderItems.length > 0 && !isSinglePreview) {
    renderMediaSlides(slidesWrapper, sliderItems, result.thumbnail);
    if (sliderItems.length > 1) {
      sliderNav?.classList.remove("hidden");
    } else {
      sliderNav?.classList.add("hidden");
    }
    updateSliderUI();
  } else if (sliderItems.length > 0 && isSinglePreview) {
    slidesWrapper.innerHTML = "";
    const slide = document.createElement("div");
    slide.className = "preview-slide active";
    const img = document.createElement("img");
    img.style.width = "100%";
    img.style.borderRadius = "8px";
    img.style.objectFit = "cover";
    setupImageLoading(img, result.thumbnail || "", result.thumbnail);
    slide.appendChild(img);
    slidesWrapper.appendChild(slide);
    sliderNav?.classList.add("hidden");
  } else {
    slidesWrapper.innerHTML = "";
    const slide = document.createElement("div");
    slide.className = "preview-slide active";
    const img = document.createElement("img");
    img.src = result.thumbnail || "";
    img.referrerPolicy = "no-referrer";
    img.onerror = () => {
      if (!img.dataset.retry) {
        const originalSrc = img.src;
        if (
          (originalSrc.includes("sinaimg") || originalSrc.includes("weibo")) &&
          window.Capacitor?.isNativePlatform?.()
        ) {
          img.dataset.retry = "1";
          (img.onerror as () => void)();
          return;
        }
        img.dataset.retry = "1";
        img.src = `https://images.weserv.nl/?url=${encodeURIComponent(originalSrc)}&default=${encodeURIComponent(originalSrc)}`;
      } else if (
        img.dataset.retry === "1" &&
        window.Capacitor?.isNativePlatform?.()
      ) {
        img.dataset.retry = "2";
        const targetUrl = img.src.includes("weserv.nl")
          ? decodeURIComponent(img.src.split("url=")[1].split("&")[0])
          : img.src;
        const referer =
          targetUrl.includes("sinaimg") || targetUrl.includes("weibo")
            ? "https://weibo.com/"
            : "https://www.instagram.com/";
        CapacitorHttp.get({
          url: targetUrl,
          responseType: "blob",
          headers: { Referer: referer },
        })
          .then((res: { data?: string | Blob }) => {
            if (typeof res?.data === "string" && res.data) {
              img.src = res.data.startsWith("data:")
                ? res.data
                : `data:image/jpeg;base64,${res.data}`;
            } else if (res?.data instanceof Blob) {
              const reader = new FileReader();
              reader.onloadend = () => (img.src = reader.result as string);
              reader.readAsDataURL(res.data);
            }
          })
          .catch(() => {
            img.style.display = "none";
          });
      } else {
        img.style.display = "none";
      }
    };
    slide.appendChild(img);
    slidesWrapper.appendChild(slide);
    sliderNav?.classList.add("hidden");
  }

  // PDF Export Option for Galleries (Hybrid Mode)
  const imageItems = sliderItems.filter((item) => {
    const type = (item.type || "").toUpperCase();
    const rawUrl =
      typeof item.url === "string"
        ? item.url
        : (item.url as { url?: string; src?: string } | undefined)?.url ||
          (item.url as { url?: string; src?: string } | undefined)?.src ||
          String(item.url || "");
    const url = rawUrl.toLowerCase();
    const isImage =
      type.includes("PAGE") ||
      type.includes("IMAGE") ||
      type.includes("PHOTO") ||
      type.includes("SLIDE") ||
      url.match(/\.(jpg|jpeg|png|webp)/);
    const isVideo =
      type.includes("VIDEO") ||
      type.includes("MP4") ||
      /\d+p/i.test(type) ||
      url.match(/\.(mp4|mkv|mov|avi)/);
    return isImage && !isVideo;
  });

  const isGallery = !isSinglePreview && imageItems.length >= 2;

  let cleanTitleText = (
    result.title || translations[currentLang]["label-content"]
  )
    .replace(/#[^\s#]+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (resultTitle) resultTitle.textContent = truncate(cleanTitleText, 80);

  const copyCaptionBtn = document.getElementById("copyCaptionBtn");
  if (copyCaptionBtn) {
    const rawCaption = (result.title || "").trim();
    if (rawCaption) {
      copyCaptionBtn.classList.remove("hidden");
      copyCaptionBtn.onclick = async (e) => {
        e.stopPropagation();
        await copyToClipboard((result.title || "").trim() || rawCaption);
        copyCaptionBtn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`;
        copyCaptionBtn.classList.add("copied");
        setTimeout(() => {
          copyCaptionBtn.innerHTML = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/></svg>`;
          copyCaptionBtn.classList.remove("copied");
        }, 1500);
      };
    } else {
      copyCaptionBtn.classList.add("hidden");
    }
  }

  const renameTitleBtn = document.getElementById("renameTitleBtn");
  if (renameTitleBtn) {
    const pencilSvg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>`;
    const checkSvg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/></svg>`;
    renameTitleBtn.innerHTML = pencilSvg;
    renameTitleBtn.classList.remove("copied");

    if ((result.title || "").trim()) {
      renameTitleBtn.classList.remove("hidden");
      renameTitleBtn.onpointerdown = (e) => {
        if (resultTitle?.querySelector("input")) e.preventDefault();
      };
      renameTitleBtn.onclick = (e) => {
        e.stopPropagation();
        if (!resultTitle) return;
        const existingInput = resultTitle.querySelector("input");
        if (existingInput) {
          existingInput.blur();
          return;
        }

        const original = (cleanTitleText || result.title || "").trim();
        const input = document.createElement("input");
        input.type = "text";
        input.className = "title-edit-input";
        input.dir = "auto";
        input.value = original;
        input.maxLength = 120;
        resultTitle.textContent = "";
        resultTitle.appendChild(input);
        renameTitleBtn.innerHTML = checkSvg;
        renameTitleBtn.classList.add("copied");
        input.focus();
        input.select();

        let cancelled = false;
        const commit = () => {
          renameTitleBtn.innerHTML = pencilSvg;
          renameTitleBtn.classList.remove("copied");
          const next = input.value.trim();
          if (!cancelled && next && next !== original) {
            result.title = next;
            saveToHistory(
              result as Parameters<typeof saveToHistory>[0],
              (originalUrl || result.sourceUrl) as string,
            );
            showToast(t("toast-title-renamed"));
          }
          resultTitle.textContent = truncate(
            (result.title || translations[currentLang]["label-content"])
              .replace(/#[^\s#]+/g, "")
              .replace(/\s{2,}/g, " ")
              .trim(),
            80,
          );
        };
        input.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            input.blur();
          } else if (ev.key === "Escape") {
            cancelled = true;
            input.blur();
          }
        });
        input.addEventListener("blur", commit, { once: true });
      };
    } else {
      renameTitleBtn.classList.add("hidden");
    }
  }

  if (downloadList) {
    const isPlaylistOrAlbum =
      /playlist|album/i.test(originalUrl || "") ||
      /playlist|album/i.test(result.sourceUrl || "") ||
      (result.title && /\((Playlist|Album)\)/i.test(result.title));

    const hasTrackNumbers = result.downloads?.some((dl) =>
      /^\d+\.\s+/.test((dl.type || "").trim()),
    );

    const isMultiTrackContent = isPlaylistOrAlbum || hasTrackNumbers;

    const photoDownloads = (result.downloads || []).filter((d) => {
      const t = (d.type || "").toUpperCase();
      const u = (d.url || "").toLowerCase();
      return (
        t.includes("PHOTO") ||
        t.includes("IMAGE") ||
        t.includes("SLIDE") ||
        t.includes("PAGE") ||
        /\.(jpg|jpeg|png|webp)/i.test(u)
      );
    });
    const isMultiPhoto = photoDownloads.length > 1;

    let failedIndices: number[] = [];
    let allBtn: HTMLButtonElement | null = null;
    let titleText = "";
    let countText = "";

    const isMultiItem =
      (isMultiTrackContent || isMultiPhoto) &&
      result.downloads &&
      result.downloads.length >= 2;

    if (isMultiItem) {
      allBtn = document.createElement("button");
      allBtn.className = "dl-item dl-all-btn";

      if (isMultiPhoto && !isMultiTrackContent) {
        titleText =
          translations[currentLang]["btn-download-all-photos"] ||
          translations[currentLang]["batch-photo-all"] ||
          translations[currentLang]["btn-download-all-title"] ||
          "Download All Photos";
        const rawPhotoCount =
          translations[currentLang]["label-photos-count"] ||
          translations[currentLang]["label-items-count"] ||
          "${count} Photos";
        countText = rawPhotoCount.replace(
          "${count}",
          result.downloads.length as unknown as string,
        );
      } else {
        titleText =
          translations[currentLang]["btn-download-all-title"] || "Download All";
        const rawCountText =
          translations[currentLang]["label-items-count"] || "${count} Items";
        countText = rawCountText.replace(
          "${count}",
          result.downloads.length as unknown as string,
        );
      }

      allBtn.innerHTML = `
        <div class="dl-all-left">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
            <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM17 13l-5 5-5-5h3V9h4v4h3z"/>
          </svg>
          <span class="dl-all-title">${escapeHtml(titleText)}</span>
        </div>
        <div class="dl-badge dl-all-badge">${escapeHtml(countText)}</div>
      `;

      let isDownloadingAll = false;
      let playlistCancelled = false;
      const playlistCancelToken = {
        get cancelled() {
          return playlistCancelled;
        },
      };

      allBtn.addEventListener("click", async () => {
        // While downloading, this button cancels
        if (isDownloadingAll) {
          playlistCancelled = true;
          return;
        }

        isDownloadingAll = true;
        playlistCancelled = false;
        window._moriDownloadCancelled = false;
        window._moriPlaylistDownloading = true;
        allBtn!.disabled = false; // keep enabled to act as Cancel

        // Keep screen awake throughout playlist download
        await requestWakeLock(true);

        const total = result.downloads.length;
        const progressStr =
          translations[currentLang]["downloading-progress"] || "Downloading...";
        const cancelLabel = translations[currentLang]["btn-cancel"] || "Cancel";

        const titleSpan = allBtn!.querySelector(".dl-all-title");
        const badgeEl = allBtn!.querySelector<HTMLElement>(".dl-all-badge");

        // Retry only the failed items when there are any
        const isRetryMode = failedIndices.length > 0;
        const indicesToProcess = isRetryMode
          ? [...failedIndices]
          : Array.from({ length: total }, (_, i) => i);

        // Show cancel affordance in badge
        if (badgeEl) {
          badgeEl.textContent = cancelLabel;
          badgeEl.style.backgroundColor = "";
          badgeEl.style.color = "";
        }

        let currentFailedIndices: number[] = [];

        // Start Foreground Service notification
        if (window.MoriMainBridge?.startDownloadService) {
          try {
            window.MoriMainBridge.startDownloadService(
              `Downloading Playlist (1/${indicesToProcess.length})...`,
            );
          } catch (_) {}
        }

        const concurrentSetting =
          parseInt(localStorage.getItem("mori_concurrent") || "1", 10) || 1;
        // Honor full concurrent limit up to 5 without capping audio/playlist to 3
        const concurrentLimit = Math.max(1, Math.min(5, concurrentSetting));

        let completedCount = 0;

        try {
          for (
            let step = 0;
            step < indicesToProcess.length;
            step += concurrentLimit
          ) {
            if (playlistCancelled) break;

            const chunk = indicesToProcess.slice(step, step + concurrentLimit);
            let hasChunkError = false;

            await Promise.all(
              chunk.map(async (i) => {
                if (playlistCancelled) return;

                const item = result.downloads[i];
                const itemBtns = downloadList.querySelectorAll<HTMLButtonElement>(
                  ".dl-item:not(.dl-all-btn)",
                );
                const targetBtn = itemBtns[i] || null;

                const cleanLabel = (item.type || "")
                  .replace(/\s*\[(MP3|MP4|JPG|PNG|WEBP)\]/gi, "")
                  .trim();

                let dlResult = null;
                try {
                  let baseTitle = (result.title || "").trim() || "Media";
                  let trackTitle = baseTitle;
                  const isTrack = /^\d+\.\s+/.test(cleanLabel);
                  if (isTrack) {
                    trackTitle = cleanLabel.replace(/^\d+\.\s+/, "");
                  } else if (isMultiPhoto && photoDownloads.includes(item)) {
                    trackTitle = `${baseTitle}_${photoDownloads.indexOf(item) + 1}`;
                  } else if (isMultiPhoto) {
                    trackTitle = `${baseTitle}_${cleanLabel || (i + 1)}`;
                  }
                  dlResult = await startNativeDownload(
                    item.url,
                    item.type as string,
                    trackTitle,
                    targetBtn,
                    result.sourceUrl || originalUrl,
                    false, // don't reset cancel flag between tracks
                    { headers: item.headers, cancelToken: playlistCancelToken },
                  );
                } catch (err) {
                  console.error("Download track error:", err);
                  dlResult = { success: false, error: (err as Error)?.message };
                }

                completedCount++;
                if (titleSpan) {
                  titleSpan.textContent = `${progressStr} ${completedCount}/${indicesToProcess.length}`;
                }

                if (window.MoriMainBridge?.startDownloadService) {
                  try {
                    window.MoriMainBridge.startDownloadService(
                      `Downloading (${completedCount}/${indicesToProcess.length}): ${cleanLabel || result.title}`,
                    );
                  } catch (_) {}
                }

                if (dlResult && dlResult.success) {
                  if (targetBtn) {
                    const b = targetBtn.querySelector<HTMLElement>(".dl-badge");
                    if (b) {
                      b.textContent = t("status-saved");
                      b.style.backgroundColor = "";
                      b.style.color = "";
                    }
                  }
                } else if (!playlistCancelled) {
                  hasChunkError = true;
                  currentFailedIndices.push(i);
                  if (targetBtn) {
                    const b = targetBtn.querySelector<HTMLElement>(".dl-badge");
                    if (b) {
                      b.textContent = t("status-failed");
                      b.style.backgroundColor = "var(--color-danger, #ef4444)";
                      b.style.color = "#ffffff";
                    }
                  }
                }
              }),
            );

            if (playlistCancelled) break;

            if (step + concurrentLimit < indicesToProcess.length) {
              const delayMs = isMultiPhoto ? 300 : hasChunkError ? 2000 : 1000;
              await new Promise((r) => setTimeout(r, delayMs));
            }
          }
        } finally {
          window._moriPlaylistDownloading = false;
          releaseWakeLock();

          if (window.MoriMainBridge?.stopDownloadService) {
            try {
              window.MoriMainBridge.stopDownloadService();
            } catch (_) {}
          }
        }

        failedIndices = currentFailedIndices;
        isDownloadingAll = false;
        allBtn!.disabled = false;

        if (playlistCancelled) {
          showToast(
            translations[currentLang]["toast-download-cancelled"] ||
              "Download cancelled",
          );
          if (titleSpan) titleSpan.textContent = titleText;
          if (badgeEl) {
            badgeEl.textContent = countText;
            badgeEl.style.backgroundColor = "";
            badgeEl.style.color = "";
          }
        } else {
          const failedCount = failedIndices.length;
          const successfulTotal = total - failedCount;

          if (failedCount === 0) {
            // All succeeded
            playCompletionSound();
            const completeMsg = (
              translations[currentLang]["download-all-complete"] ||
              "All ${count} items downloaded!"
            ).replace("${count}", total as unknown as string);
            showToast(completeMsg);

            if (
              localStorage.getItem("mori_notifications") !== "false" &&
              window.MoriMainBridge?.showCompleteNotification
            ) {
              try {
                window.MoriMainBridge.showCompleteNotification(
                  result.title || "Playlist",
                  t("notif-all-downloaded", { total }),
                );
              } catch (_) {}
            }

            if (titleSpan) titleSpan.textContent = titleText;
            if (badgeEl) {
              badgeEl.textContent = countText;
              badgeEl.style.backgroundColor = "";
              badgeEl.style.color = "";
            }
          } else {
            // Partial success: offer to retry the failed items
            const partialTemplate =
              translations[currentLang]["download-partial-complete"] ||
              "Downloaded ${success}/${total} items (${failed} failed)";
            const summaryMsg = partialTemplate
              .replace("${success}", successfulTotal as unknown as string)
              .replace("${total}", total as unknown as string)
              .replace("${failed}", failedCount as unknown as string);
            showToast(summaryMsg);

            const retryTitleTemplate =
              translations[currentLang]["download-retry-failed"] ||
              "Retry Failed (${count})";
            const retryTitle = retryTitleTemplate.replace(
              "${count}",
              failedCount as unknown as string,
            );

            if (titleSpan) titleSpan.textContent = retryTitle;
            if (badgeEl) {
              badgeEl.textContent = t("status-retry");
              badgeEl.style.backgroundColor = "var(--color-danger, #ef4444)";
              badgeEl.style.color = "#ffffff";
            }
          }
        }
        playlistCancelled = false;
      });

      downloadList.appendChild(allBtn);
    }

    if (isGallery) {
      const pdfBtn = document.createElement("button");
      pdfBtn.className = "pdf-btn";
      const label =
        imageItems.length === sliderItems.length
          ? translations[currentLang]["pdf-btn-gallery"]
          : translations[currentLang]["pdf-btn-images"];
      const rawPageCount =
        translations[currentLang]["label-pages-count"] ||
        `${imageItems.length} ${translations[currentLang]["pdf-pages"]}`;
      const infoText =
        imageItems.length === sliderItems.length
          ? rawPageCount.replace("${count}", imageItems.length as unknown as string)
          : `${imageItems.length} ${translations[currentLang]["pdf-images-detected"]}`;

      pdfBtn.innerHTML = `
        <div class="option-info">
          <span class="option-type">${escapeHtml(label)}</span>
          <span class="option-size">${escapeHtml(infoText)}</span>
        </div>
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="20" height="20" fill="currentColor">
          <path d="M13.156 9.211c-.213-.21-.686-.321-1.406-.331a11.754 11.754 0 0 0-1.69.124c-.276-.159-.561-.333-.784-.542-.601-.561-1.103-1.34-1.415-2.197.02-.08.038-.15.054-.222 0 0 .339-1.923.249-2.573a.73.73 0 0 0-.044-.184l-.029-.076c-.092-.212-.273-.437-.556-.425l-.171-.005c-.316 0-.573.161-.64.403-.205.757.007 1.889.39 3.355l-.098.239c-.275.67-.619 1.345-.923 1.94l-.04.077c-.32.626-.61 1.157-.873 1.607l-.271.144c-.02.01-.485.257-.594.323-.926.553-1.539 1.18-1.641 1.678-.032.159-.008.362.156.456l.263.132a.792.792 0 0 0 .357.086c.659 0 1.425-.821 2.48-2.662a24.79 24.79 0 0 1 3.819-.908c.926.521 2.065.883 2.783.883.128 0 .238-.012.327-.036a.558.558 0 0 0 .325-.222c.139-.21.168-.499.13-.795a.531.531 0 0 0-.157-.271zM3.307 12.72c.12-.329.596-.979 1.3-1.556.044-.036.153-.138.253-.233-.736 1.174-1.229 1.642-1.553 1.788zm4.169-9.6c.212 0 .333.534.343 1.035s-.107.853-.252 1.113c-.12-.385-.179-.992-.179-1.389 0 0-.009-.759.088-.759zM6.232 9.961c.148-.264.301-.543.458-.839.383-.724.624-1.29.804-1.755a5.813 5.813 0 0 0 1.328 1.649c.065.055.135.111.207.166-1.066.211-1.987.467-2.798.779zm6.72-.06c-.065.041-.251.064-.37.064-.386 0-.864-.176-1.533-.464.257-.019.493-.029.705-.029.387 0 .502-.002.88.095s.383.293.318.333z"/><path d="M14.341 3.579c-.347-.473-.831-1.027-1.362-1.558S11.894 1.006 11.421.659C10.615.068 10.224 0 10 0H2.25C1.561 0 1 .561 1 1.25v13.5c0 .689.561 1.25 1.25 1.25h11.5c.689 0 1.25-.561 1.25-1.25V5c0-.224-.068-.615-.659-1.421zm-2.07-.85c.48.48.856.912 1.134 1.271h-2.406V1.595c.359.278.792.654 1.271 1.134zM14 14.75c0 .136-.114.25-.25.25H2.25a.253.253 0 0 1-.25-.25V1.25c0-.135.115-.25.25-.25H10v3.5a.5.5 0 0 0 .5.5H14v9.75z"/>
        </svg>
      `;
      pdfBtn.onclick = () =>
        exportGalleryToPdf(
          result.title,
          imageItems,
          result.sourceUrl || originalUrl,
          result.thumbnail,
        );
      downloadList.appendChild(pdfBtn);
    }

    result.downloads.forEach((dl, index) => {
      const btn = document.createElement("button");
      btn.className = "dl-item";

      // Clean UI display label by removing raw [MP3]/[MP4] tags
      let cleanType = (dl.type || "")
        .replace(/\s*\[(MP3|MP4|JPG|PNG|WEBP)\]/gi, "")
        .trim();
      const isTrackItem = /^\d+\.\s+/.test(cleanType);

      if (isTrackItem) {
        btn.classList.add("dl-track-item");
        btn.innerHTML = `<span class="track-title">${escapeHtml(cleanType)}</span><div class="dl-badge">${translations[currentLang]["label-download"]}</div>`;
      } else {
        const label = dl.quality ? `${cleanType} - ${dl.quality}` : cleanType;
        btn.innerHTML = `<div>${translations[currentLang]["label-download"]} ${index + 1}</div><span>${escapeHtml(label)}</span>`;
      }
      // Few options only: one HEAD request per link (#52)
      if (!isTrackItem && result.downloads.length <= 10) {
        getRemoteSizeLabel(dl.url, result.sourceUrl || originalUrl, dl.headers).then((size) => {
          const span = btn.querySelector("span");
          if (size && span) span.textContent += ` · ${size}`;
        });
      }

      btn.addEventListener("click", async (e) => {
        let itemTitle = result.title;
        if (isTrackItem) {
          itemTitle = cleanType.replace(/^\d+\.\s+/, "");
        } else if (isMultiPhoto && photoDownloads.includes(dl)) {
          itemTitle = `${result.title}_${photoDownloads.indexOf(dl) + 1}`;
        }
        const res = await startNativeDownload(
          dl.url,
          dl.type as string,
          itemTitle,
          e.currentTarget as HTMLButtonElement,
          result.sourceUrl || originalUrl,
          true,
          { headers: dl.headers },
        );
        if (res && res.success && failedIndices.includes(index)) {
          failedIndices = failedIndices.filter((idx) => idx !== index);
          if (allBtn) {
            const titleSpan = allBtn.querySelector(".dl-all-title");
            const badgeEl = allBtn.querySelector<HTMLElement>(".dl-all-badge");
            if (failedIndices.length === 0) {
              if (titleSpan) titleSpan.textContent = titleText;
              if (badgeEl) {
                badgeEl.textContent = countText;
                badgeEl.style.backgroundColor = "";
                badgeEl.style.color = "";
              }
            } else {
              if (titleSpan) {
                const retryTitleTemplate =
                  translations[currentLang]["download-retry-failed"] ||
                  "Retry Failed (${count})";
                titleSpan.textContent = retryTitleTemplate.replace(
                  "${count}",
                  failedIndices.length as unknown as string,
                );
              }
            }
          }
        }
      });
      downloadList.appendChild(btn);
    });
  }

  resultSection?.classList.remove("hidden");
  resultSection?.scrollIntoView({ behavior: "smooth" });

  return { slideData, currentSlideIndex };
}
export async function exportGalleryToPdf(
  title: string | undefined,
  items: MediaItem[],
  sourceUrl: string | null | undefined = null,
  thumbnail: string | null | undefined = null,
) {
  const pdfDlId = `pdf_${Date.now()}`;
  let pdfCancelled = false;

  try {
    // Acquire Wake Lock & Start Native Foreground Service for background protection
    if (typeof requestWakeLock === "function") requestWakeLock();
    if (window.MoriMainBridge?.startDownloadService) {
      try {
        window.MoriMainBridge.startDownloadService("Exporting PDF Gallery...");
      } catch (e) {}
    }

    downloadBubble.addDownload({
      id: pdfDlId,
      title: `${(title || "Gallery").replace(/[^\w\s]/gi, "").trim()} (PDF)`,
      platform: "PDF",
      type: `${items.length} ${translations[currentLang]["pdf-pages"] || "Pages"}`,
      onCancel: () => {
        pdfCancelled = true;
      },
    });

    await ensurePdfLib();
    const { PDFDocument } = window.PDFLib;
    const pdfDoc = await PDFDocument.create();

    // Process in smaller chunks for better stability
    const chunkSize = 2;
    let processedCount = 0;

    for (let i = 0; i < items.length; i += chunkSize) {
      if (pdfCancelled) break;
      const chunk = items.slice(i, i + chunkSize);
      const downloadPromises = chunk.map((item) => {
        let referer = "https://www.google.com/";
        if (
          item.url.includes("snaptik.app") ||
          item.url.includes("tikdownloader.io") ||
          item.url.includes("snapcdn.app")
        )
          referer = "https://tikdownloader.io/";
        if (item.url.includes("instagram.com"))
          referer = "https://www.instagram.com/";
        if (item.url.includes("pixiv.net") || item.url.includes("pximg.net"))
          referer = "https://www.pixiv.net/";

        if (CapacitorHttp) {
          return CapacitorHttp.get({
            url: item.url,
            responseType: "arraybuffer",
            connectTimeout: 30000,
            readTimeout: 60000,
            headers: { Referer: referer, "User-Agent": CHROME_UA },
          }).catch((err: unknown) => ({ status: 0, error: err }));
        } else {
          return fetch(item.url, { headers: { Referer: referer } })
            .then((res) => res.arrayBuffer())
            .then((buf) => ({ status: 200, data: buf }))
            .catch((err) => ({ status: 0, error: err }));
        }
      });

      const results = await Promise.all(downloadPromises);

      for (let j = 0; j < results.length; j++) {
        const res = results[j];
        const itemIndex = i + j;
        const item = chunk[j];

        try {
          if (res.status !== 200) throw new Error("Download failed");

          let imgBytes;
          if (typeof res.data === "string") {
            const binaryString = atob(res.data);
            imgBytes = new Uint8Array(binaryString.length);
            for (let k = 0; k < binaryString.length; k++) {
              imgBytes[k] = binaryString.charCodeAt(k);
            }
          } else {
            imgBytes = new Uint8Array(res.data);
          }

          const isPng =
            item.url.toLowerCase().endsWith(".png") ||
            (res.headers &&
              res.headers["Content-Type"] &&
              res.headers["Content-Type"].includes("png"));

          const compressImage = async (
            bytes: Uint8Array<ArrayBuffer>,
            isOriginalPng: boolean,
          ): Promise<{ bytes: Uint8Array; isJpeg: boolean }> => {
            return new Promise((resolve) => {
              const blob = new Blob([bytes], {
                type: isOriginalPng ? "image/png" : "image/jpeg",
              });
              const url = URL.createObjectURL(blob);
              const img = new Image();
              img.onload = () => {
                let width = img.width;
                let height = img.height;
                const MAX_WIDTH = 1200;

                if (width > MAX_WIDTH) {
                  height = Math.round(height * (MAX_WIDTH / width));
                  width = MAX_WIDTH;
                }

                const canvas = document.createElement("canvas");
                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext("2d", { alpha: false })!;
                ctx.fillStyle = "#FFFFFF";
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);

                const dataUrl = canvas.toDataURL("image/jpeg", 0.75);
                URL.revokeObjectURL(url);

                const base64 = dataUrl.split(",")[1];
                const binaryString = atob(base64);
                const compressedBytes = new Uint8Array(binaryString.length);
                for (let k = 0; k < binaryString.length; k++) {
                  compressedBytes[k] = binaryString.charCodeAt(k);
                }

                // Aggressive GC
                canvas.width = 0;
                canvas.height = 0;
                resolve({ bytes: compressedBytes, isJpeg: true });
              };
              img.onerror = () => {
                URL.revokeObjectURL(url);
                resolve({ bytes, isJpeg: false });
              };
              img.src = url;
            });
          };

          const optimized = await compressImage(imgBytes, isPng);

          // Allow GC of original large buffer
          imgBytes = null;
          res.data = null;

          let image;
          try {
            if (optimized.isJpeg) {
              image = await pdfDoc.embedJpg(optimized.bytes);
            } else {
              if (isPng) image = await pdfDoc.embedPng(optimized.bytes);
              else image = await pdfDoc.embedJpg(optimized.bytes);
            }
          } catch (e) {
            // Fallback for misidentified formats
            try {
              if (isPng) image = await pdfDoc.embedJpg(optimized.bytes);
              else image = await pdfDoc.embedPng(optimized.bytes);
            } catch (e2) {
              console.warn(
                `Skipping image ${itemIndex + 1}: Unsupported format`,
              );
              continue;
            }
          }

          const { width, height } = image.scale(1);
          const page = pdfDoc.addPage([width, height]);
          page.drawImage(image, { x: 0, y: 0, width, height });
          processedCount++;
          downloadBubble.updateProgress(
            pdfDlId,
            Math.round((processedCount / items.length) * 100),
            `${processedCount}/${items.length} ${translations[currentLang]["pdf-pages"] || "pages"}`,
          );
        } catch (e) {
          console.error(`Page ${itemIndex + 1} failed:`, e);
        }
      }
    }

    if (pdfCancelled) {
      downloadBubble.cancelDownload(pdfDlId);
      showToast(
        translations[currentLang]["toast-download-cancelled"] ||
          "Download cancelled",
      );
      return;
    }

    if (processedCount === 0)
      throw new Error(translations[currentLang]["pdf-error-no-images"]);

    const pdfBytes = await pdfDoc.save();

    const fileName = `${(title || "Gallery").replace(/[^\w\s]/gi, "").trim()}_${Date.now()}.pdf`;

    // Dynamic folder structure for PDF exports
    let pdfSubfolder = (
      localStorage.getItem("mori_download_path") || "Download/Mori"
    ).trim();
    if (pdfSubfolder === "Mori") {
      pdfSubfolder = "Download/Mori";
    }
    if (localStorage.getItem("mori_auto_folder") !== "false") {
      const firstUrl = (items[0]?.url || "").toLowerCase();
      let platformFolder = "Other";
      if (
        firstUrl.includes("pixiv") ||
        firstUrl.includes("pximg") ||
        firstUrl.includes("pixiv.me")
      )
        platformFolder = "Pixiv";
      else if (
        firstUrl.includes("instagram") ||
        firstUrl.includes("instagr.am")
      )
        platformFolder = "Instagram";
      else if (firstUrl.includes("pinterest") || firstUrl.includes("pin.it"))
        platformFolder = "Pinterest";
      else if (
        firstUrl.includes("rednote") ||
        firstUrl.includes("xiaohongshu") ||
        firstUrl.includes("xhslink")
      )
        platformFolder = "RedNote";
      else if (
        firstUrl.includes("tiktok") ||
        firstUrl.includes("douyin") ||
        firstUrl.includes("iesdouyin")
      )
        platformFolder = "TikTok";
      else if (
        firstUrl.includes("twitter") ||
        /(?:^|[/.])x\.com(?:[/?#:]|$)/i.test(firstUrl) ||
        /(?:^|[/.])t\.co(?:[/?#:]|$)/i.test(firstUrl)
      )
        platformFolder = "Twitter";
      else if (
        firstUrl.includes("facebook") ||
        firstUrl.includes("fb.watch") ||
        firstUrl.includes("fb.com")
      )
        platformFolder = "Facebook";
      else if (
        firstUrl.includes("threads.net") ||
        firstUrl.includes("threads.com")
      )
        platformFolder = "Threads";
      else if (
        firstUrl.includes("bilibili") ||
        firstUrl.includes("b23.tv") ||
        firstUrl.includes("bili.im")
      )
        platformFolder = "Bilibili";
      else if (firstUrl.includes("reddit") || firstUrl.includes("redd.it"))
        platformFolder = "Reddit";
      else if (
        firstUrl.includes("terabox") ||
        firstUrl.includes("1024tera") ||
        firstUrl.includes("nephobox") ||
        firstUrl.includes("4funbox") ||
        firstUrl.includes("mirrobox") ||
        firstUrl.includes("momerybox") ||
        firstUrl.includes("tibibox")
      )
        platformFolder = "TeraBox";

      pdfSubfolder = `${pdfSubfolder}/${platformFolder}`;
    }

    // Avoid a double Download/ when the path already has that prefix
    const cleanSub = pdfSubfolder.replace(/^\/+/, "");
    const targetFolder = cleanSub.toLowerCase().startsWith("download")
      ? cleanSub
      : `Download/${cleanSub}`;
    const targetPdfPath = `${targetFolder}/${fileName}`;

    if (window.Capacitor?.isNativePlatform?.()) {
      const blob = new Blob([pdfBytes], { type: "application/pdf" });
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64 = (reader.result as string).split(",")[1];
        try {
          await Filesystem.writeFile({
            path: targetPdfPath,
            data: base64,
            directory: "EXTERNAL_STORAGE",
            recursive: true,
          });
          showToast(translations[currentLang]["pdf-toast-saved"]);
          downloadBubble.completeDownload(
            pdfDlId,
            translations[currentLang]["status-saved"] || "Saved",
          );

          const itemUrl =
            sourceUrl ||
            `mori-tool://pdf-gallery/${Date.now()}/${encodeURIComponent(fileName)}`;
          window.dispatchEvent(
            new CustomEvent("mori_file_saved", {
              detail: {
                url: itemUrl,
                sourceUrl: itemUrl,
                path: targetPdfPath,
                uri: targetPdfPath,
                title: `${(title || "Gallery").replace(/[^\w\s]/gi, "").trim()} (PDF)`,
                thumbnail: thumbnail || null,
                type: "PDF",
              },
            }),
          );

          if (
            localStorage.getItem("mori_notifications") !== "false" &&
            window.MoriMainBridge?.showCompleteNotification
          ) {
            try {
              window.MoriMainBridge.showCompleteNotification(
                "PDF Gallery Complete ✓",
                targetPdfPath,
              );
            } catch (e) {}
          }
        } catch (fsErr) {
          console.error("FS Error:", fsErr);
          showToast(translations[currentLang]["toast-storage-error"]);
          downloadBubble.failDownload(
            pdfDlId,
            (fsErr as Error)?.message || "Storage error",
          );
        }
      };
      reader.onerror = () => {
        showToast(translations[currentLang]["toast-memory-error"]);
        downloadBubble.failDownload(pdfDlId, "Memory error");
      };
      reader.readAsDataURL(blob);
    } else {
      const blob = new Blob([pdfBytes], { type: "application/pdf" });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = fileName;
      link.click();
      showToast(translations[currentLang]["toast-pdf-downloaded"]);
      downloadBubble.completeDownload(
        pdfDlId,
        translations[currentLang]["status-saved"] || "Saved",
      );

      const itemUrl =
        sourceUrl ||
        `mori-tool://pdf-gallery/${Date.now()}/${encodeURIComponent(fileName)}`;
      window.dispatchEvent(
        new CustomEvent("mori_file_saved", {
          detail: {
            url: itemUrl,
            sourceUrl: itemUrl,
            path: fileName,
            uri: link.href,
            title: `${(title || "Gallery").replace(/[^\w\s]/gi, "").trim()} (PDF)`,
            thumbnail: thumbnail || null,
            type: "PDF",
          },
        }),
      );
    }
  } catch (err) {
    console.error("PDF Export failed", err);
    downloadBubble.failDownload(pdfDlId, (err as Error)?.message || "Failed");
    showToast(
      translations[currentLang]["label-error"] +
        ": " +
        ((err as Error).message.includes("memory") ? "Out of memory" : (err as Error).message),
    );
    if (
      localStorage.getItem("mori_notifications") !== "false" &&
      window.MoriMainBridge?.showFailedNotification
    ) {
      try {
        window.MoriMainBridge.showFailedNotification("PDF Export", (err as Error).message);
      } catch (e) {}
    }
  } finally {
    if (typeof releaseWakeLock === "function") releaseWakeLock();
    if (window.MoriMainBridge?.stopDownloadService) {
      try {
        window.MoriMainBridge.stopDownloadService();
      } catch (e) {}
    }
  }
}
