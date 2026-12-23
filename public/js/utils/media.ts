// Media Helpers (Video Thumbnail Generation, Playback Pause/Stop)

import { Filesystem } from "./plugins.ts";

const SAVE_DIRS = ["EXTERNAL_STORAGE", "EXTERNAL", "DOCUMENTS"];

/** The path relative to shared storage, or "" when Filesystem cannot look it up */
export function sharedStoragePath(path: string | null | undefined) {
  let clean = String(path || "");
  if (clean.startsWith("file://")) {
    try {
      clean = decodeURIComponent(clean);
    } catch (_) {}
  }
  clean = clean
    .replace(/^file:\/\//, "")
    .replace(/^\/storage\/emulated\/0\//, "")
    .replace(/\/+/g, "/");
  return clean.startsWith("/") || clean.includes(":") ? "" : clean;
}

export async function statSavedFile(path: string) {
  for (const directory of SAVE_DIRS) {
    const stat = await Filesystem.stat({ path, directory }).catch(() => null);
    if (stat) return { ...stat, directory };
  }
  return null;
}

// Android native thumbnail off the UI thread; resolves null when unavailable
export function getNativeVideoThumbnail(path: string): Promise<string | null> {
  const bridge = typeof window !== "undefined" ? window.MoriMainBridge : null;
  if (!path || !bridge?.getVideoThumbnailAsync) return Promise.resolve(null);
  return new Promise((resolve) => {
    const id = "vt_" + Math.random().toString(36).slice(2, 11) + "_" + Date.now();
    if (!window.__moriNativeCallbacks) window.__moriNativeCallbacks = {};
    const timer = setTimeout(() => {
      delete window.__moriNativeCallbacks![id];
      resolve(null);
    }, 20000);
    window.__moriNativeCallbacks[id] = (val) => {
      clearTimeout(timer);
      resolve(val || null);
    };
    bridge.getVideoThumbnailAsync(path, id);
  });
}

export async function getVideoThumbnail(videoUri: string) {
  return new Promise<string>((resolve, reject) => {
    const video = document.createElement("video");
    let isCleanedUp = false;

    const cleanup = () => {
      if (isCleanedUp) return;
      isCleanedUp = true;
      clearTimeout(timeout);
      try {
        video.removeEventListener("loadedmetadata", onMetadata);
        video.removeEventListener("durationchange", onMetadata);
        video.onseeked = null;
        video.onerror = null;
        if (video.src && video.src.startsWith("blob:")) {
          URL.revokeObjectURL(video.src);
        }
        video.removeAttribute("src");
        video.load();
      } catch (e) {
        console.warn("Video cleanup warning:", e);
      }
    };

    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Thumbnail timeout"));
    }, 10000);

    const onMetadata = () => {
      if (video.duration && isFinite(video.duration) && video.duration > 0) {
        video.currentTime = video.duration / 2;
        video.removeEventListener("loadedmetadata", onMetadata);
      } else {
        video.currentTime = 1;
      }
    };

    video.addEventListener("loadedmetadata", onMetadata);
    video.addEventListener("durationchange", onMetadata);

    video.onseeked = async () => {
      try {
        const canvas = document.createElement("canvas");
        const maxDim = 320;
        const vw = video.videoWidth || 320;
        const vh = video.videoHeight || 180;
        const scale = Math.min(maxDim / vw, maxDim / vh, 1.0);
        canvas.width = Math.max(1, Math.round(vw * scale));
        canvas.height = Math.max(1, Math.round(vh * scale));
        const ctx = canvas.getContext("2d")!;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const dataUrl = canvas.toDataURL("image/jpeg", 0.65);

        // Free canvas context references
        canvas.width = 0;
        canvas.height = 0;
        cleanup();
        resolve(dataUrl);
      } catch (e) {
        cleanup();
        console.error("Canvas thumbnail error:", e);
        reject(e);
      }
    };

    video.onerror = (e) => {
      cleanup();
      console.error("Video thumbnail element error:", e);
      reject(new Error("Video error"));
    };

    if (videoUri && (videoUri.startsWith("http://") || videoUri.startsWith("https://"))) {
      video.crossOrigin = "anonymous";
    }
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.src = videoUri;
    video.load();
  });
}

// Pauses playback without clearing src
export function pauseAllMedia(rootEl: ParentNode = document) {
  if (!rootEl) return;
  try {
    const mediaElements = rootEl.querySelectorAll
      ? rootEl.querySelectorAll<HTMLMediaElement>("video, audio")
      : [];
    mediaElements.forEach((el) => {
      try {
        el.autoplay = false;
        el.pause();
      } catch (e) {}
    });
  } catch (err) {}
}

// Stops playback, revokes object URLs and runs container cleanup hooks
export function stopAllMedia(rootEl: ParentNode = document) {
  if (!rootEl) return;

  try {
    const mediaElements = rootEl.querySelectorAll
      ? rootEl.querySelectorAll<HTMLMediaElement>("video, audio")
      : [];

    mediaElements.forEach((el) => {
      try {
        el._isStopped = true;
        el.autoplay = false;
        el.pause();
        el.currentTime = 0;
        if (el.src && el.src.startsWith("blob:")) {
          URL.revokeObjectURL(el.src);
        }
        el.removeAttribute("src");
        el.load();
      } catch (e) {
        console.warn("Error pausing media element:", e);
      }
    });

    const cleanupElements = rootEl.querySelectorAll
      ? rootEl.querySelectorAll<HTMLElement>("*")
      : [];
    cleanupElements.forEach((el) => {
      if (typeof el._cleanup === "function") {
        try {
          el._cleanup();
        } catch (e) {}
      }
    });
  } catch (err) {
    console.warn("stopAllMedia error:", err);
  }
}

if (typeof window !== "undefined") {
  window.moriPauseAllMedia = () => pauseAllMedia(document);
  window.moriStopAllMedia = () => stopAllMedia(document);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      pauseAllMedia(document);
    }
  });

  window.addEventListener("pagehide", () => {
    pauseAllMedia(document);
  });

  window.addEventListener("blur", () => {
    pauseAllMedia(document);
  });
}

// Turns a saved file path or file:// URI into a URL the WebView can load
export function toLocalMediaUrl(pathOrUri: string | null | undefined) {
  if (!pathOrUri) return "";
  const raw = String(pathOrUri);
  if (/^(https?:|data:|blob:|content:|capacitor:|asset:)/i.test(raw)) return raw;
  let p = raw;
  try {
    p = decodeURIComponent(p);
  } catch (_) {}
  if (p.includes("_capacitor_file_")) {
    p = p.substring(p.indexOf("_capacitor_file_") + 16);
  }
  p = p.replace(/^file:\/\//i, "");

  if (!p.startsWith("/")) {
    p = (window.Capacitor?.getPlatform?.() === "android" ? "/storage/emulated/0/" : "/") + p;
  }
  return window.Capacitor?.convertFileSrc
    ? window.Capacitor.convertFileSrc("file://" + p)
    : "file://" + p;
}
