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

type BatchMedia = { url: string; type: string; isMirror?: boolean };
export type BatchFile = { url: string; type: string; title: string; isPhoto?: boolean };

// Which files of one post a batch saves, and under which names
export function batchFiles(downloads: BatchMedia[], title: string, format: string, photoMode: string): BatchFile[] {
  const isAudio = (d: BatchMedia) =>
    /audio|mp3|m4a|wav|flac/i.test(d.type) || /\.(mp3|m4a|wav|flac)(\?|$)/i.test(d.url);
  if (downloads.every(isAudio)) {
    return downloads.map((d, i) => ({ url: d.url, type: d.type, title: downloads.length > 1 ? `${title}_${i + 1}` : title }));
  }

  const photos = downloads.filter((d) => /photo|image/i.test(d.type) || /\.(jpg|jpeg|png|webp)(\?|$)/i.test(d.url));
  const isQualityList =
    photos.length === 0 &&
    downloads.length > 1 &&
    downloads.some((d) => /\b\d{3,4}p\b/i.test(d.type) || d.isMirror || /^(hd|sd)$/i.test(d.type));
  if (isQualityList) {
    const audio = downloads.find((d) => /audio|mp3/i.test(d.type) || /\.(mp3|m4a)(\?|$)/i.test(d.url));
    const media = (format === "audio" && audio) || downloads[0];
    return [{ url: media.url, type: media.type, title }];
  }

  const videos = downloads.filter(
    (d) => (/video/i.test(d.type) || /\.mp4/i.test(d.url) || d.type === "MP4" || /\d+p/i.test(d.type)) && !photos.includes(d),
  );
  const chosen = photoMode === "first" ? photos.slice(0, 1) : photos;
  return [
    ...videos.map((d, i) => ({
      url: d.url,
      type: d.type || "MP4",
      title: videos.length > 1 || photos.length > 0 ? `${title}_video_${i + 1}` : title,
    })),
    ...chosen.map((d, i) => ({
      url: d.url,
      type: d.type || "PHOTO",
      title: chosen.length > 1 ? `${title}_${i + 1}` : title,
      isPhoto: true,
    })),
  ];
}
