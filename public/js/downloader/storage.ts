// storage.js — file system downloading, retries, and persistence
import { Filesystem, CapacitorHttp, getNetworkStatus } from "../utils/index.ts";
import { translations, t } from "../i18n/index.ts";
import { currentLang } from "../modules/core.ts";

export type SavedFile = { path: string; uri?: string };

export type SaveResult =
  | { savedFile: SavedFile; successfulDir: string; cancelled: false }
  | { savedFile: null; successfulDir: string; cancelled: true };

export async function cleanupTempFiles(fullPath: string, targetName: string, directoriesToTry: string[]) {
  if (!Filesystem || !targetName) return;
  const tempName = targetName.endsWith(".tmp") ? targetName : `${targetName}.tmp`;
  for (const dir of directoriesToTry) {
    for (const suffix of ["", ".part"]) {
      await Filesystem.deleteFile({
        path: fullPath + "/" + tempName + suffix,
        directory: dir,
      }).catch(() => {});
    }
  }
}

export async function deleteSavedFile(savedFile: SavedFile | null | undefined, directoriesToTry: string[]) {
  if (!Filesystem || !savedFile?.path) return;
  for (const dir of directoriesToTry) {
    await Filesystem.deleteFile({
      path: savedFile.path,
      directory: dir,
    }).catch(() => {});
  }
}

function base64ToBytes(b64: string) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64(bytes: Uint8Array) {
  const CHUNK = 0x8000;
  let bin = "";
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK) as unknown as number[]);
  }
  return btoa(bin);
}

async function fetchHlsText(url: string, headers: Record<string, string>): Promise<string> {
  if (CapacitorHttp) {
    const res = await CapacitorHttp.get({
      url,
      responseType: "text",
      headers,
      connectTimeout: 20000,
      readTimeout: 30000,
    });
    if (res && typeof res.data === "string") return res.data;
  }
  const resp = await fetch(url, { headers });
  return await resp.text();
}

async function fetchHlsBytes(url: string, headers: Record<string, string>) {
  if (CapacitorHttp) {
    const res = await CapacitorHttp.get({
      url,
      responseType: "arraybuffer",
      headers,
      connectTimeout: 20000,
      readTimeout: 30000,
    });
    if (res && typeof res.data === "string" && res.data) {
      return base64ToBytes(res.data);
    }
  }
  const resp = await fetch(url, { headers });
  return new Uint8Array(await resp.arrayBuffer());
}

async function downloadHlsAudio(
  hlsUrl: string,
  headers: Record<string, string>,
  checkCancelled?: () => boolean,
  onProgress?: (pct: number) => void,
) {
  let playlistUrl = hlsUrl;
  let text = await fetchHlsText(playlistUrl, headers);
  const parsePlaylist = (body: string, base: string) => {
    const urls: string[] = [];
    const mapMatch = body.match(/#EXT-X-MAP:URI=["']([^"']+)["']/i);
    if (mapMatch && mapMatch[1]) {
      urls.push(new URL(mapMatch[1], base).href);
    }
    for (const rawLine of body.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      urls.push(new URL(line, base).href);
    }
    return urls;
  };

  let partUrls = parsePlaylist(text, playlistUrl);
  if (partUrls.length > 0 && /\.m3u8(\?|$)/i.test(partUrls[0])) {
    playlistUrl = partUrls[0];
    text = await fetchHlsText(playlistUrl, headers);
    partUrls = parsePlaylist(text, playlistUrl);
  }
  if (partUrls.length === 0) {
    throw new Error("Empty HLS playlist.");
  }

  const chunks: Uint8Array[] = [];
  let totalLen = 0;
  for (let i = 0; i < partUrls.length; i++) {
    if (checkCancelled?.()) return null;
    const bytes = await fetchHlsBytes(partUrls[i], headers);
    chunks.push(bytes);
    totalLen += bytes.length;
    onProgress?.(Math.min(95, Math.round(((i + 1) / partUrls.length) * 95)));
  }

  const merged = new Uint8Array(totalLen);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  return bytesToBase64(merged);
}

export type ChunkResult = { ok?: boolean; error?: string; bytes?: number; leftWifi?: boolean };

async function downloadInChunks(
  id: string,
  url: string,
  headers: Record<string, string>,
  fileUri: string,
  retry: boolean,
  shouldStop: () => boolean,
  onBytes?: (bytes: number, total: number, resumable: boolean) => void,
): Promise<ChunkResult> {
  const bridge = window.MoriMainBridge;
  const wifiOnly = localStorage.getItem("mori_wifi_only") === "true";
  let leftWifi = false;

  const onProgress = (e: Event) => {
    const { id: eventId, bytes, total, resumable } = (e as CustomEvent).detail;
    if (eventId === id) onBytes?.(bytes, total, resumable);
  };
  const poll = setInterval(async () => {
    // Resuming after a network switch must not spend mobile data
    if (wifiOnly && (await getNetworkStatus()).connectionType === "cellular") leftWifi = true;
    if (leftWifi || shouldStop()) bridge.cancelChunkedDownload(id);
  }, 500);
  window.addEventListener("mori_chunk_progress", onProgress);

  try {
    const result = await new Promise<ChunkResult>((resolve) => {
      window.__moriNativeCallbacks = window.__moriNativeCallbacks || {};
      window.__moriNativeCallbacks[id] = (raw) => resolve(JSON.parse(raw));
      bridge.downloadInChunks(id, url, JSON.stringify(headers), fileUri, retry);
    });
    return leftWifi && !result.ok ? { error: t("toast-wifi-needed"), leftWifi } : result;
  } finally {
    clearInterval(poll);
    window.removeEventListener("mori_chunk_progress", onProgress);
  }
}

// Native range downloader first, then Capacitor Filesystem, then a CapacitorHttp blob
export async function saveToStorage({
  actualDownloadUrl,
  fileName,
  fullPath,
  targetFolder,
  downloadHeaders,
  directoriesToTry,
  checkCancelled,
  onProgress,
  onBytes,
  onSaving,
  requestId = `chunk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
  tempFileName = `${fileName}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.tmp`,
  shouldPause = () => false,
  onInterrupted,
  keepPartial = () => false,
}: {
  actualDownloadUrl: string;
  fileName: string;
  fullPath: string;
  targetFolder: string;
  downloadHeaders: Record<string, string>;
  directoriesToTry: string[];
  checkCancelled: () => boolean;
  onProgress?: (pct: number) => void;
  onBytes?: (bytes: number, total: number, resumable: boolean, dir: string) => void;
  onSaving?: () => void;
  requestId?: string;
  tempFileName?: string;
  shouldPause?: () => boolean;
  /** Returns where to continue, or null to give up */
  onInterrupted?: (result: ChunkResult) => Promise<{ url: string; headers: Record<string, string>; restart?: boolean } | null>;
  keepPartial?: () => boolean;
}): Promise<SaveResult> {
  let savedFile: SavedFile | null = null;
  let successfulDir = "EXTERNAL_STORAGE";
  let attempts = 0;

  const isAutoRetry = localStorage.getItem("mori_auto_retry") !== "false";
  const customMaxRetry = parseInt(
    localStorage.getItem("mori_max_retry") || "3",
    10,
  );
  const maxAttempts = isAutoRetry ? customMaxRetry : 1;

  const isHlsUrl = /\.m3u8(\?|$)/i.test(actualDownloadUrl);

  if (!savedFile && Filesystem && isHlsUrl) {
    for (const dir of directoriesToTry) {
      if (savedFile) break;
      try {
        const b64 = await downloadHlsAudio(
          actualDownloadUrl,
          downloadHeaders,
          checkCancelled,
          onProgress,
        );
        if (!b64) {
          return { savedFile: null, successfulDir, cancelled: true };
        }
        onSaving?.();
        await Filesystem.writeFile({
          path: fullPath + "/" + fileName,
          data: b64,
          directory: dir,
        });
        savedFile = { path: fullPath + "/" + fileName };
        successfulDir = dir;
      } catch (hlsErr) {
        console.warn(`HLS download on ${dir} failed:`, hlsErr);
      }
    }
  }

  if (!savedFile && Filesystem && !isHlsUrl) {
    for (const dir of directoriesToTry) {
      if (savedFile) break;
      attempts = 0;
      while (attempts < maxAttempts && !savedFile) {
        if (checkCancelled()) {
          await cleanupTempFiles(fullPath, tempFileName, directoriesToTry);
          return { savedFile: null, successfulDir, cancelled: true };
        }
        attempts++;
        let giveUp = false;
        try {
          if (attempts > 1) {
            await new Promise((r) => setTimeout(r, 1000));
          }
          const dlOpts: {
            url: string;
            path: string;
            directory: unknown;
            progress: boolean;
            headers: Record<string, string>;
            connectTimeout: number;
            readTimeout: number;
          } = {
            url: actualDownloadUrl,
            path: fullPath + "/" + tempFileName,
            directory: dir,
            progress: true,
            headers: downloadHeaders,
            connectTimeout: 20000,
            readTimeout: 30000,
          };

          let tempSaved: unknown;
          if (attempts === 1 && window.MoriMainBridge?.downloadInChunks) {
            const { uri } = await Filesystem.getUri({ path: dlOpts.path, directory: dir });
            let source = { url: actualDownloadUrl, headers: downloadHeaders };
            let res: ChunkResult;
            while (true) {
              res = await downloadInChunks(
                requestId,
                source.url,
                source.headers,
                uri,
                isAutoRetry,
                () => checkCancelled() || shouldPause(),
                (bytes, total, resumable) => onBytes?.(bytes, total, resumable, dir),
              );
              if (res.ok || checkCancelled()) break;
              const next = await onInterrupted?.(res);
              if (!next || checkCancelled()) break;
              if (next.restart) await cleanupTempFiles(fullPath, tempFileName, [dir]);
              source = next;
            }
            if (!res.ok) {
              // It already retried the missing ranges; the paths below would start over from zero
              giveUp = Boolean(res.leftWifi || res.bytes || keepPartial());
              throw new Error(res.error || "Download failed");
            }
            tempSaved = res;
          } else {
            tempSaved = await Filesystem.downloadFile(dlOpts);
          }
          if (tempSaved) {
            // Guard against saving small HTML error / 403 access denied pages as video files
            const stat = await Filesystem.stat({
              path: fullPath + "/" + tempFileName,
              directory: dir,
            }).catch(() => null);
            if (stat && typeof stat.size === "number" && stat.size > 0 && stat.size < 500) {
              await Filesystem.deleteFile({
                path: fullPath + "/" + tempFileName,
                directory: dir,
              }).catch(() => {});
              throw new Error(`Downloaded file too small (${stat.size} bytes), CDN access denied`);
            }
            if (stat && typeof stat.size === "number" && stat.size > 0 && stat.size < 250000) {
              try {
                const head = await Filesystem.readFile({
                  path: fullPath + "/" + tempFileName,
                  directory: dir,
                  length: 512,
                });
                const headStr = typeof head?.data === "string" ? head.data : "";
                if (
                  /<(!doctype|html|head|title>access denied)/i.test(headStr) ||
                  headStr.includes("Access Denied") ||
                  headStr.includes("403 Forbidden")
                ) {
                  await Filesystem.deleteFile({
                    path: fullPath + "/" + tempFileName,
                    directory: dir,
                  }).catch(() => {});
                  throw new Error(`Downloaded file is an HTML error page (${stat.size} bytes), CDN access denied`);
                }
              } catch (readErr) {
                if ((readErr as Error).message?.includes("CDN access denied")) throw readErr;
              }
            }

            onSaving?.();
            // Rename .tmp to actual file name atomically on completion
            try {
              await Filesystem.rename({
                from: fullPath + "/" + tempFileName,
                to: fullPath + "/" + fileName,
                directory: dir,
              });
              savedFile = { path: fullPath + "/" + fileName };
            } catch (_) {
              // Fallback copy if rename unsupported
              await Filesystem.copy({
                from: fullPath + "/" + tempFileName,
                to: fullPath + "/" + fileName,
                directory: dir,
              });
              await Filesystem.deleteFile({
                path: fullPath + "/" + tempFileName,
                directory: dir,
              }).catch(() => {});
              savedFile = { path: fullPath + "/" + fileName };
            }
            successfulDir = dir;
            await cleanupTempFiles(fullPath, tempFileName, [dir]);
          }
        } catch (dlErr) {
          console.warn(
            `Download attempt ${attempts} on ${dir} failed:`,
            dlErr,
          );
          if (!keepPartial()) await cleanupTempFiles(fullPath, tempFileName, [dir]);

          if (checkCancelled()) return { savedFile: null, successfulDir, cancelled: true };
          if (giveUp) throw dlErr;

          // Fallback to CapacitorHttp blob download if retries exhausted
          if (attempts >= maxAttempts && CapacitorHttp) {
            try {
              const httpRes = await CapacitorHttp.get({
                url: actualDownloadUrl,
                responseType: "blob",
                headers: downloadHeaders,
                connectTimeout: 20000,
                readTimeout: 30000,
              });
              if (
                httpRes &&
                (httpRes.status === 200 || httpRes.status === 206) &&
                httpRes.data &&
                typeof httpRes.data === "string" &&
                !/^(<!|<html|<head)/i.test(httpRes.data.trim()) &&
                !httpRes.data.includes("Access Denied") &&
                !httpRes.data.includes("403 Forbidden")
              ) {
                onSaving?.();
                await Filesystem.writeFile({
                  path: fullPath + "/" + fileName,
                  data: httpRes.data,
                  directory: dir,
                });
                savedFile = { path: fullPath + "/" + fileName };
                successfulDir = dir;
              }
            } catch (fallbackErr) {
              console.warn(
                `Http blob fallback on ${dir} failed:`,
                fallbackErr,
              );
            }
          }
        }
      }
    }
  }

  if (!savedFile) {
    if (checkCancelled()) {
      await cleanupTempFiles(fullPath, tempFileName, directoriesToTry);
      return { savedFile: null, successfulDir, cancelled: true };
    }
    await cleanupTempFiles(fullPath, tempFileName, directoriesToTry);
    throw new Error(
      translations[currentLang]?.["toast-download-failed"] || "Download failed",
    );
  }

  if (checkCancelled()) {
    await deleteSavedFile(savedFile, directoriesToTry);
    return { savedFile: null, successfulDir, cancelled: true };
  }

  return { savedFile, successfulDir, cancelled: false };
}
