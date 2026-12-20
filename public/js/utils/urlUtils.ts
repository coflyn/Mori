// URL extraction, protocol normalization and tracker stripping

import { firstHttpUrl, parseShareText } from "./shareLink.ts";

// Pulls a clean URL out of share text; cloud-drive captions keep their extraction code
export function extractCleanUrl(text: unknown) {
  if (!text || typeof text !== "string") return "";
  const share = parseShareText(text);
  if (share) return share.url;

  const first = firstHttpUrl(text);
  let clean = first || text.trim();

  if (!clean) return "";

  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    clean = "https://" + clean;
  }

  return cleanUrl(clean);
}

// Backwards-compatible alias for extractCleanUrl
export function getCleanUrl(text: unknown) {
  return extractCleanUrl(text);
}

export function cleanUrl(url: string | null | undefined) {
  if (!url) return "";
  try {
    const u = new URL(url);
    const trackerParams = [
      "igsh",
      "utm_source",
      "utm_medium",
      "utm_campaign",
      "utm_term",
      "utm_content",
      "s",
      "t",
      "si",
      "feature",
    ];

    trackerParams.forEach((p) => u.searchParams.delete(p));

    if (u.hostname.includes("tiktok.com") || u.hostname.includes("tt.site")) {
      u.search = ""; // TikTok tracking parameters
    } else if (
      u.hostname.includes("youtube.com") ||
      u.hostname.includes("youtu.be")
    ) {
      const shortsMatch = u.pathname.match(/\/shorts\/([^"&?/\s]{11})/i);
      if (shortsMatch) {
        return `https://www.youtube.com/watch?v=${shortsMatch[1]}`;
      }
      if (u.hostname.includes("youtube.com") && u.searchParams.has("v")) {
        const v = u.searchParams.get("v");
        u.search = "";
        u.searchParams.set("v", v!);
      }
    } else if (
      u.hostname.includes("xiaohongshu.com") ||
      u.hostname.includes("rednote.com") ||
      u.hostname.includes("xhslink.com") ||
      u.hostname.includes("xhslink.cn")
    ) {
      // Keep xsec_token for Xiaohongshu / RedNote security validation
    } else if (u.hostname.includes("bilibili.com") || u.hostname.includes("bilibili.tv")) {
      // So multi-video notes don't keep falling back to a single download
      const part = u.searchParams.get("p");
      u.search = "";
      if (part) u.searchParams.set("p", part);
    } else if (
      u.hostname.includes("terabox") ||
      u.hostname.includes("1024tera") ||
      u.hostname.includes("nephobox") ||
      u.hostname.includes("4funbox") ||
      u.hostname.includes("mirrobox") ||
      u.hostname.includes("momerybox") ||
      u.hostname.includes("tibibox")
    ) {
      // Keep query parameters (e.g. surl) for TeraBox
    } else if (!u.hostname.includes("facebook.com")) {
      if (!u.searchParams.has("id") && !u.searchParams.has("story_fbid")) {
        u.search = "";
      }
    }

    return u.href.replace(/\/$/, "");
  } catch (e) {
    return url.split("?")[0].replace(/\/$/, "");
  }
}
