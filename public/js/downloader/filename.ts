// Filename, extension, and subfolder resolution utilities
import { t } from "../i18n/index.ts";
import { detectPlatform as detectPlatformId } from "../utils/platform.ts";

export function resolveExtension(type: string, url: string) {
  const isAudio = /mp3|audio|128k|48k|m4a|wav|flac/i.test(type);
  const isImage =
    /image|photo|jpg|jpeg|png|webp/i.test(type) ||
    /\.(jpg|jpeg|png|webp)/i.test(url);
  let ext = isAudio ? "mp3" : isImage ? "jpg" : "mp4";
  const typeStr = (type || "").toLowerCase();
  const urlLower = (url || "").toLowerCase();

  if (/\.png(\?|$)/i.test(urlLower) || typeStr.includes("png")) ext = "png";
  else if (/\.webp(\?|$)/i.test(urlLower) || typeStr.includes("webp"))
    ext = "webp";
  else if (/\.m4a(\?|$)/i.test(urlLower) || typeStr.includes("m4a")) ext = "m4a";
  else if (urlLower.includes(".m3u8") && isAudio)
    ext = /aac_|mp4a/i.test(urlLower) ? "m4a" : "mp3";
  else if (/\.mp3(\?|$)/i.test(urlLower) || typeStr.includes("mp3")) ext = "mp3";
  else if (
    /\.jpe?g(\?|$)/i.test(urlLower) ||
    typeStr.includes("jpg") ||
    typeStr.includes("jpeg")
  )
    ext = "jpg";
  else if (
    /\.mp4(\?|$)/i.test(urlLower) ||
    typeStr.includes("video") ||
    typeStr.includes("mp4") ||
    /\d+p/i.test(typeStr)
  )
    ext = "mp4";

  const knownExt = (typeStr || urlLower).match(/\.([a-z0-9]{2,5})(?:\?|$)/i);
  if (knownExt) {
    const c = knownExt[1].toLowerCase();
    if (
      !["html", "htm", "php", "asp", "aspx", "jsp", "com", "net", "org"].includes(
        c,
      )
    ) {
      ext = c;
    }
  }

  return ext.toLowerCase();
}

export function sanitizeTitle(title: string | null | undefined, type: string | null | undefined) {
  const cleanTypeLabel = (type || "")
    .replace(/\s*\[(MP3|MP4|JPG|PNG|WEBP)\]/gi, "")
    .trim();
  const isTrackType = /^\d+\.\s+/.test(cleanTypeLabel);

  let effectiveTitle = title || "Mori Media";
  if (isTrackType) {
    effectiveTitle =
      cleanTypeLabel.replace(/^\d+\.\s+/, "").trim() || cleanTypeLabel;
  }

  const shouldClean =
    typeof localStorage === "undefined" ||
    localStorage.getItem("mori_clean_filename") !== "false";

  if (!shouldClean) {
    const raw = effectiveTitle
      .replace(/[\\/:*?"<>|]/g, "")
      .trim()
      .replace(/\s+/g, " ")
      .substring(0, 80);
    return raw || "Mori_Media";
  }

  let sanitized = effectiveTitle
    .replace(/#\S+/g, "")
    .replace(/[\\/:*?"<>|#%&{}[\]@$^+=~`';,]/g, "")
    // Keep letters, combining marks and digits of every script (Latin accents, Cyrillic,
    // Arabic, Devanagari, Thai, CJK...), not just ASCII + CJK.
    .replace(/[^\p{L}\p{M}\p{N}\s\-._]/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .substring(0, 60);

  return sanitized || "Mori_Media";
}

const PLATFORM_LABELS: Record<string, string> = {
  tiktok: "TikTok",
  douyin: "TikTok",
  instagram: "Instagram",
  youtube: "YouTube",
  twitter: "Twitter",
  facebook: "Facebook",
  pinterest: "Pinterest",
  spotify: "Spotify",
  applemusic: "AppleMusic",
  threads: "Threads",
  rednote: "RedNote",
  bilibili: "Bilibili",
  pixiv: "Pixiv",
  bandcamp: "Bandcamp",
  reddit: "Reddit",
  soundcloud: "SoundCloud",
  weibo: "Weibo",
  terabox: "TeraBox",
};

export function detectPlatform(sourceUrl: string | null | undefined, url: string | null | undefined) {
  return PLATFORM_LABELS[detectPlatformId(sourceUrl || url)] || "Media";
}

export function extractQuality(type: string | null | undefined, url: string | null | undefined) {
  const raw = `${type || ""} ${url || ""}`;
  const resMatch = raw.match(
    /(?:^|[^a-z0-9])(2160p|1440p|1080p|720p|480p|360p|240p|144p|8k|4k|2k|hd|sd)(?:[^a-z0-9]|$)/i,
  );
  if (resMatch) return resMatch[1].toLowerCase();

  const audioMatch = raw.match(
    /(?:^|[^a-z0-9])(\d{2,3}k(?:bps)?)(?:[^a-z0-9]|$)/i,
  );
  if (audioMatch) return audioMatch[1].toLowerCase();

  return "na";
}

export function getNextPlatformCounter(platform: string | null | undefined) {
  const p = (platform || "media").toLowerCase();
  const key = `mori_counter_${p}`;
  let count = parseInt(localStorage.getItem(key) || "0", 10);
  if (isNaN(count) || count < 0) count = 0;
  count += 1;
  localStorage.setItem(key, String(count));
  return String(count).padStart(3, "0");
}

export const FILENAME_PRESETS: Record<string, string> = {
  title: "{title}",
  "title-platform": "{title}_{platform}",
  "title-date": "{title}_{date}",
  "title-timestamp": "{title}_{timestamp}",
  platform_date_number: "{platform}_{date}_{num}",
  platform_time_number: "{platform}_{time}_{num}",
  platform_quality_number: "{platform}_{quality}_{num}",
  platform_date_time_quality_number: "{platform}_{date}_{time}_{quality}_{num}",
};

export function generateFileName(
  sanitizedTitle: string,
  ext: string,
  sourceUrl: string | null | undefined,
  url: string | null | undefined,
  type: string | null | undefined,
) {
  let templateSetting = localStorage.getItem("mori_filename") || "title";
  let template = FILENAME_PRESETS[templateSetting];

  if (!template) {
    if (templateSetting === "custom") {
      template =
        localStorage.getItem("mori_filename_custom") ||
        "{platform}_{date}_{num}";
    } else if (templateSetting.includes("{") && templateSetting.includes("}")) {
      template = templateSetting;
    } else {
      template = "{title}_{timestamp}";
    }
  }

  const cleanExt = (ext || "").toLowerCase().replace(/^\./, "") || "mp4";
  const cleanTitle = (sanitizedTitle || "Mori_Media")
    .toLowerCase()
    .endsWith("." + cleanExt)
    ? sanitizedTitle.slice(0, -(cleanExt.length + 1))
    : sanitizedTitle || "Mori_Media";

  const platform = detectPlatform(sourceUrl, url);
  const now = new Date();
  const pad2 = (n: number) => String(n).padStart(2, "0");
  const dateStr = `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
  const timeStr = `${pad2(now.getHours())}-${pad2(now.getMinutes())}-${pad2(now.getSeconds())}`;
  const quality = extractQuality(type, url);

  let numStr = "";
  if (template.includes("{num}")) {
    numStr = getNextPlatformCounter(platform);
  }

  let baseName = template
    .replace(/\{title\}/g, cleanTitle)
    .replace(/\{platform\}/g, platform)
    .replace(/\{date\}/g, dateStr)
    .replace(/\{time\}/g, timeStr)
    .replace(/\{quality\}/g, quality)
    .replace(/\{num\}/g, numStr)
    .replace(/\{timestamp\}/g, String(Date.now()));

  baseName = baseName
    .replace(/[\\/:*?"<>|]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!baseName) baseName = cleanTitle || "Mori_Media";

  return `${baseName}.${cleanExt}`;
}

export function detectPlatformFolder(sourceUrl: string | null | undefined, url: string | null | undefined) {
  const p = detectPlatform(sourceUrl, url);
  return p === "Media" ? "Other" : p;
}

// Names reserved by unfinished downloads, so parallel workers never pick the same name.
const inFlightNames = new Set<string>();

export function releaseFileName(reservedKey: string | null | undefined) {
  if (reservedKey) inFlightNames.delete(reservedKey);
}

export async function resolveUniqueFileName(
  fullPath: string,
  fileName: string,
  ext: string,
  directoriesToTry: string[],
  Filesystem: { stat: (opts: { path: string; directory: string }) => Promise<unknown> },
  btn: HTMLElement | null,
): Promise<{ skipped: boolean; fileName: string; path?: string; reservedKey?: string }> {
  const overwriteMode = localStorage.getItem("mori_overwrite") || "rename";

  const existsOnDisk = async (name: string) => {
    for (const dir of directoriesToTry) {
      const hit = await Filesystem.stat({
        path: fullPath + "/" + name,
        directory: dir,
      }).catch(() => null);
      if (hit) return true;
    }
    return false;
  };
  const keyFor = (name: string) => fullPath + "/" + name;
  // Call right after an await: the in-flight check and the reservation run back to back.
  const tryReserve = (name: string, onDisk: boolean) => {
    const key = keyFor(name);
    if (onDisk || inFlightNames.has(key)) return null;
    inFlightNames.add(key);
    return { skipped: false, fileName: name, reservedKey: key };
  };

  try {
    if (overwriteMode === "overwrite") {
      return { skipped: false, fileName };
    }

    const first = tryReserve(fileName, await existsOnDisk(fileName));
    if (first) return first;

    if (overwriteMode === "skip") {
      if (btn) {
        const b = btn.querySelector(".dl-badge");
        if (b) b.textContent = t("status-saved");
      }
      return {
        skipped: true,
        fileName,
        path: fullPath + "/" + fileName,
      };
    }

    // rename (default): append _1, _2, etc.
    const dotIdx = fileName.lastIndexOf(".");
    const baseName = dotIdx !== -1 ? fileName.substring(0, dotIdx) : fileName;
    for (let counter = 1; ; counter++) {
      const candidate = `${baseName}_${counter}.${ext.toLowerCase()}`;
      const reserved = tryReserve(candidate, await existsOnDisk(candidate));
      if (reserved) return reserved;
    }
  } catch (_) {}

  return { skipped: false, fileName };
}
