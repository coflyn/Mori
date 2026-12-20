import {
  scrapeRedNote,
  scrapeDouyin,
  scrapeBilibili,
  scrapeThreads,
  scrapeTikTok,
  scrapeInstagram,
  scrapeYouTube,
  scrapeTwitter,
  scrapeSpotify,
  scrapePinterest,
  scrapeAppleMusic,
  scrapeFacebook,
  scrapeBandcamp,
  scrapePixiv,
  scrapeReddit,
  scrapeTeraBox,
  scrapeSoundCloud,
  scrapeWeibo,
} from "../scrapers/index.ts";

import { t } from "../i18n/index.ts";
import { cleanUrl } from "../utils/index.ts";
import { detectPlatform } from "../utils/platform.ts";
import { firstHttpUrl, parseShareText } from "../utils/shareLink.ts";

export const SCRAPERS = {
  tiktok: scrapeTikTok,
  instagram: scrapeInstagram,
  youtube: scrapeYouTube,
  twitter: scrapeTwitter,
  spotify: scrapeSpotify,
  pinterest: scrapePinterest,
  applemusic: scrapeAppleMusic,
  facebook: scrapeFacebook,
  rednote: scrapeRedNote,
  douyin: scrapeDouyin,
  bilibili: scrapeBilibili,
  threads: scrapeThreads,
  bandcamp: scrapeBandcamp,
  pixiv: scrapePixiv,
  reddit: scrapeReddit,
  terabox: scrapeTeraBox,
  soundcloud: scrapeSoundCloud,
  weibo: scrapeWeibo,
};

// Platforms with two servers: [server 1, server 2]
export const SERVERS = {
  tiktok: ["tiktokio", "tikdownloader"],
  instagram: ["indown", "savevid"],
  youtube: ["gg", "mobi"],
  twitter: ["tvd", "savetwt"],
  spotify: ["spotidown", "soundloaders"],
};

// Watch links are reduced to the bare video; playlist links stay as they are
export function youtubeTarget(url: string) {
  const playlistMatch = url.match(/[?&]list=([^"&?\/\s]+)/i);
  const videoMatch = url.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i,
  );
  const isPlaylist =
    !!playlistMatch?.[1] && (!videoMatch?.[1] || url.includes("/playlist"));
  return {
    isPlaylist,
    url:
      !isPlaylist && videoMatch?.[1]
        ? `https://www.youtube.com/watch?v=${videoMatch[1]}`
        : url,
  };
}

// Returns unique http(s) URLs from text split by newlines, spaces or commas
function shareKeptMessage(share: NonNullable<ReturnType<typeof parseShareText>>) {
  const code = share.password
    ? t("toast-share-code", { code: share.password })
    : "";
  return t("toast-share-kept", {
    platform: t(`share-platform-${share.platform}`),
    code,
  });
}

export function extractBatchUrls(rawText: unknown) {
  if (!rawText || typeof rawText !== "string") return [];

  const urlRegex = /https?:\/\/[^\s,]+/gi;
  const found = [];
  let match;
  while ((match = urlRegex.exec(rawText))) {
    found.push({ index: match.index, length: match[0].length });
  }

  const validUrls: string[] = [];
  for (let i = 0; i < found.length; i++) {
    const previousEnd =
      i === 0 ? 0 : found[i - 1].index + found[i - 1].length;
    const start = Math.max(previousEnd, found[i].index - 60);
    const end = i + 1 < found.length ? found[i + 1].index : rawText.length;
    const slice = rawText.slice(start, end);
    try {
      const share = parseShareText(slice);
      let cleaned = share ? share.url : cleanUrl(firstHttpUrl(slice));
      if (!cleaned) continue;
      if (cleaned.startsWith("http://")) {
        cleaned = "https://" + cleaned.slice("http://".length);
      }
      if (!validUrls.includes(cleaned)) {
        validUrls.push(cleaned);
      }
    } catch (e) {}
  }

  return validUrls;
}

// Analyzes one URL with no prompts; preferServer is "server1", "server2" or "auto"
export async function analyzeUrlSilent(url: string, preferServer = "auto") {
  // Batch mode skips playlist and album links
  const isPlaylistOrAlbumUrl = (() => {
    if (url.includes("youtube.com") || url.includes("youtu.be")) {
      const parsed = new URL(url.includes("youtu.be") ? "https://" + url : url);
      return (
        parsed.hostname.includes("youtube.com") &&
        parsed.pathname.startsWith("/playlist") &&
        (parsed.searchParams.has("list") || parsed.pathname !== "/playlist/")
      );
    }
    return (
      url.includes("/playlist/") ||
      url.includes("/playlist?") ||
      url.includes("/album/")
    );
  })();

  if (isPlaylistOrAlbumUrl) {
    return {
      status: false,
      isPlaylist: true,
      message: "Playlist and Album links are skipped in Batch Mode.",
    };
  }

  const isServer2 = preferServer === "server2";

  try {
    let data = null;
    const share = parseShareText(url);
    if (share) {
      return { status: false, message: shareKeptMessage(share) };
    }

    const platform = detectPlatform(url);
    const scrape = (SCRAPERS as Record<string, (typeof SCRAPERS)[keyof typeof SCRAPERS] | undefined>)[platform];
    const servers = (SERVERS as Record<string, string[] | undefined>)[platform];
    if (!scrape) {
      data = { status: false, message: "URL not supported yet." };
    } else if (!servers) {
      data = await scrape(url);
    } else {
      const target = platform === "youtube" ? youtubeTarget(url).url : url;
      const [first, second] = isServer2 ? [servers[1], servers[0]] : servers;
      data = await scrape(target, first);
      if (!data || !data.status) data = await scrape(target, second);
    }

    if (data && data.status && data.result) {
      const title = data.result.title || "";
      if (title.includes("(Playlist)") || title.includes("(Album)")) {
        return {
          status: false,
          isPlaylist: true,
          message: "Playlist and Album links are skipped in Batch Mode.",
        };
      }
    }

    return data;
  } catch (err) {
    return { status: false, message: (err as Error).message || "Scraping failed." };
  }
}
