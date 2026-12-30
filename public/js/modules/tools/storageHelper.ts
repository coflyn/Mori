// storageHelper.js — Helper to save generated/converted blobs to Mori folders or trigger download
import { Filesystem, showToast, triggerHaptic } from "../../utils/index.ts";
import { t } from "../../i18n/index.ts";

type SaveBlobMeta = {
  tool?: string;
  url?: string;
  sourceUrl?: string;
  title?: string;
  thumbnail?: string | null;
  type?: string;
};

// Big videos are saved piece by piece: one base64 string of the whole file runs out of memory
const CHUNK_SIZE = 6 * 1024 * 1024;

function readBase64(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const res = String(reader.result || "");
      resolve(res.slice(res.indexOf(",") + 1));
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export async function saveBlobToMori(blob: Blob, fileName: string, folder = "Download/Mori", meta: SaveBlobMeta = {}) {
  if (!blob) {
    showToast(t("toast-no-data"));
    return { success: false, error: "No blob data" };
  }

  const notifyFileSaved = (savedPath: string, savedUri: string) => {
    const isAudio = /\.(mp3|wav|m4a|aac|flac|ogg|opus|weba)(\?|#|$)/i.test(fileName);
    const isPdf = /\.pdf(\?|#|$)/i.test(fileName);
    const isImage = /\.(jpe?g|png|webp|gif|svg|avif|bmp)(\?|#|$)/i.test(fileName);
    const isVideo = /\.(mp4|webm|mov|mkv|m4v|3gp|flv)(\?|#|$)/i.test(fileName);
    const defaultType = isVideo ? "VIDEO" : isAudio ? "MP3" : isPdf ? "PDF" : isImage ? "IMAGE" : "FILE";

    const toolKey = meta.tool || "tool";
    const itemUrl = meta.url || `mori-tool://${toolKey}/${Date.now()}/${encodeURIComponent(fileName)}`;

    window.dispatchEvent(
      new CustomEvent("mori_file_saved", {
        detail: {
          url: itemUrl,
          sourceUrl: meta.sourceUrl || itemUrl,
          path: savedPath,
          uri: savedUri || savedPath,
          title: meta.title || fileName,
          thumbnail: meta.thumbnail || null,
          type: meta.type || defaultType,
        },
      }),
    );
  };

  let firstChunk = "";
  try {
    firstChunk = await readBase64(blob.slice(0, CHUNK_SIZE));
  } catch (err) {
    showToast(t("toast-process-failed"));
    return { success: false, error: (err as Error).message };
  }

  // Android bridge first, it is the most reliable
  if (typeof window !== "undefined" && window.MoriMainBridge?.saveBase64File) {
    try {
      let ok = window.MoriMainBridge.saveBase64File(firstChunk, folder, fileName, false, blob.size <= CHUNK_SIZE);
      for (let pos = CHUNK_SIZE; ok && pos < blob.size; pos += CHUNK_SIZE) {
        const data = await readBase64(blob.slice(pos, pos + CHUNK_SIZE));
        ok = window.MoriMainBridge.saveBase64File(data, folder, fileName, true, pos + CHUNK_SIZE >= blob.size);
      }
      if (ok) {
        triggerHaptic("success");
        showToast(t("toast-saved-file", { name: fileName }));
        const fullSavedPath = `${folder}/${fileName}`;
        notifyFileSaved(fullSavedPath, fullSavedPath);
        return { success: true, path: fullSavedPath, uri: fullSavedPath };
      }
    } catch (bridgeErr) {
      console.warn("MoriMainBridge.saveBase64File failed:", bridgeErr);
    }
  }

  // Capacitor Filesystem: iOS, and Android fallback
  if (typeof window !== "undefined" && window.Capacitor?.isNativePlatform?.() && Filesystem) {
    const directories = ["EXTERNAL_STORAGE", "DOCUMENTS", "EXTERNAL"];
    const foldersToTry = [folder, "Download/Mori", "Documents/Mori"];

    for (const targetFolder of foldersToTry) {
      for (const dir of directories) {
        try {
          await Filesystem.mkdir({
            path: targetFolder,
            directory: dir,
            recursive: true,
          }).catch(() => {});

          await Filesystem.writeFile({
            path: `${targetFolder}/${fileName}`,
            directory: dir,
            data: firstChunk,
            recursive: true,
          });
          for (let pos = CHUNK_SIZE; pos < blob.size; pos += CHUNK_SIZE) {
            await Filesystem.appendFile({
              path: `${targetFolder}/${fileName}`,
              directory: dir,
              data: await readBase64(blob.slice(pos, pos + CHUNK_SIZE)),
            });
          }

          const fullSavedPath = `${targetFolder}/${fileName}`;
          const shouldSaveToPhotos =
            localStorage.getItem("mori_save_to_photos") !== "false";
          if (shouldSaveToPhotos) {
            if (window.MoriMainBridge?.saveToCameraRoll) {
              window.MoriMainBridge.saveToCameraRoll(fullSavedPath);
            } else if (window.MoriMainBridge?.scanMediaFile) {
              window.MoriMainBridge.scanMediaFile(fullSavedPath);
            }
          }
          let savedUri = fullSavedPath;
          try {
            const uriObj = await Filesystem.getUri({
              path: fullSavedPath,
              directory: dir,
            });
            if (uriObj?.uri) savedUri = uriObj.uri;
          } catch (_) {}

          triggerHaptic("success");
          showToast(t("toast-saved-file", { name: fileName }));
          notifyFileSaved(fullSavedPath, savedUri);
          return { success: true, path: fullSavedPath, uri: savedUri };
        } catch (_) {}
      }
    }
  }

  // Browser download fallback
  try {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    triggerHaptic("success");
    showToast(t("toast-downloaded-file", { name: fileName }));
    notifyFileSaved(fileName, url);
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return { success: true, path: fileName, uri: url };
  } catch (err) {
    showToast(t("toast-save-failed"));
    return { success: false, error: (err as Error).message };
  }
}
