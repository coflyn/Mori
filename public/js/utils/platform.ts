// Platform detection shared by the analyzer, batch mode, Quick Save and file naming

// Matched against the URL host; first match wins
const PLATFORMS = [
  { id: "tiktok", match: /tiktok|(^|\.)tt\.site$/ },
  { id: "douyin", match: /douyin/ },
  { id: "instagram", match: /instagram|(^|\.)instagr\.am$/ },
  { id: "youtube", match: /youtube|(^|\.)youtu\.be$/ },
  { id: "twitter", match: /twitter|fixupx|fixvx|(^|\.)x\.com$/ },
  { id: "spotify", match: /spotify|(^|\.)spoti\.fi$/ },
  { id: "pinterest", match: /pinterest|(^|\.)pin\.it$/ },
  { id: "applemusic", match: /(^|\.)music\.apple\.com$/ },
  { id: "facebook", match: /facebook|(^|\.)fb\.(watch|com)$/ },
  { id: "rednote", match: /xiaohongshu|rednote|xhslink/ },
  { id: "bilibili", match: /bilibili|(^|\.)(b23\.tv|bili\.im)$/ },
  { id: "threads", match: /(^|\.)threads\.(net|com)$/ },
  { id: "bandcamp", match: /bandcamp/ },
  { id: "pixiv", match: /pixiv|pximg/ },
  { id: "reddit", match: /reddit|(^|\.)redd\.it$/ },
  {
    id: "terabox",
    match: /terabox|1024tera|nephobox|4funbox|mirrobox|momerybox|tibibox/,
  },
  { id: "soundcloud", match: /soundcloud/ },
  { id: "weibo", match: /weibo/ },
];

// Returns a platform id such as "tiktok", or "unknown"
export function detectPlatform(url: unknown) {
  const s = String(url || "").trim().toLowerCase();
  let host = s;
  try {
    host = new URL(s.includes("://") ? s : "https://" + s).hostname;
  } catch (_) {}
  return PLATFORMS.find((p) => p.match.test(host))?.id || "unknown";
}
