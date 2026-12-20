// postProcess.js — post-download feedback, media scanning, notifications, and button reset
import {
  Filesystem,
  triggerHaptic,
  playCompletionSound,
  autoClearInputBox,
} from "../utils/index.ts";
import type { SavedFile } from "./storage.ts";
import { translations } from "../i18n/index.ts";
import { currentLang } from "../modules/core.ts";

export async function handlePostDownload({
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
  meta = {} as { title?: string; thumbnail?: string | null; type?: string },
}: {
  savedFile: SavedFile;
  successfulDir: string;
  sourceUrl: string | null | undefined;
  url: string;
  effectiveTitle: string;
  fileName: string;
  targetFolder: string;
  btn: HTMLButtonElement | null;
  originalContent: string;
  progressContainer: HTMLElement | null;
  meta?: { title?: string; thumbnail?: string | null; type?: string };
}) {
  triggerHaptic("success");
  if (!window._moriPlaylistDownloading) {
    playCompletionSound();
    autoClearInputBox();
  }

  let savedUri = savedFile.uri || savedFile.path;
  if (
    !savedUri.startsWith("file://") &&
    !savedUri.startsWith("_capacitor_file_") &&
    window.Capacitor &&
    Filesystem
  ) {
    try {
      const uriObj = await Filesystem.getUri({
        path: savedFile.path,
        directory: successfulDir,
      });
      if (uriObj?.uri) savedUri = uriObj.uri;
    } catch (_) {}
  }

  try {
    if (savedUri.startsWith("file://")) {
      savedUri = decodeURI(savedUri);
    }
  } catch (_) {}

  window.dispatchEvent(
    new CustomEvent("mori_file_saved", {
      detail: {
        url: sourceUrl || url,
        sourceUrl: sourceUrl || url,
        path: savedFile.path,
        uri: savedUri,
        title: meta.title || effectiveTitle,
        thumbnail: meta.thumbnail || null,
        type: meta.type || null,
      },
    }),
  );

  const shouldSaveToPhotos =
    localStorage.getItem("mori_save_to_photos") !== "false";
  if (shouldSaveToPhotos) {
    if (window.MoriMainBridge?.saveToCameraRoll) {
      try {
        window.MoriMainBridge.saveToCameraRoll(savedUri || savedFile.path);
      } catch (_) {}
    } else if (window.MoriMainBridge?.scanMediaFile) {
      try {
        window.MoriMainBridge.scanMediaFile(savedUri || savedFile.path);
      } catch (_) {}
    }
  }

  const displayFolder = targetFolder.startsWith("/") ? targetFolder : `/${targetFolder}`;

  if (
    !window._moriPlaylistDownloading &&
    localStorage.getItem("mori_notifications") !== "false" &&
    window.MoriMainBridge?.showCompleteNotification
  ) {
    try {
      window.MoriMainBridge.showCompleteNotification(
        effectiveTitle,
        `${displayFolder}/${fileName}`,
      );
    } catch (_) {}
  }

  setTimeout(() => {
    if (btn && !window._moriPlaylistDownloading) {
      btn.disabled = false;
      const b = btn.querySelector(".dl-badge");
      if (b) {
        b.textContent =
          translations[currentLang]?.["label-download"] || "Download";
      } else {
        btn.innerHTML = originalContent;
      }
    }
    if (!window._moriPlaylistDownloading) {
      progressContainer?.classList.add("hidden");
    }
  }, 2500);

  return {
    success: true,
    path: savedFile.path,
    uri: savedUri,
    title: effectiveTitle,
  };
}
