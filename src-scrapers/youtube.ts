import { CHROME_DESKTOP_UA } from "@mori/utils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";
import { convertWithConvert1s, convertWithYtmp3 } from "./youtubeConvert.js";

export let _ytSource: string | null = null;
// The CLI still selects servers through this; the app passes the source argument
export function setYouTubeSource(src: string | null) {
  _ytSource = src;
}

export async function scrapeYouTube(url: string, source?: string | null) {
  const src = source === undefined ? _ytSource : source;
  _ytSource = null;
  let currentStatus: number | null = null;
  try {
    const videoMatch = url.match(
      /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?|shorts|live)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/i,
    );
    const playlistMatch = url.match(/[?&]list=([^"&?\/\s]+)/i);

    const videoId = videoMatch?.[1];
    const playlistId = playlistMatch?.[1];
    const isPlaylist = !!playlistId && (!videoId || url.includes("/playlist"));

    if (!videoId && !playlistId) throw new Error("Invalid YouTube URL");

    if (isPlaylist) {
      return await parseYouTubePlaylist(playlistId!, url);
    }

    if (videoId) {
      url = `https://www.youtube.com/watch?v=${videoId}`;
    }

    if (!src) return { requireSource: true };

    const oembed = async () => {
      let title = "YouTube Video";
      let thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      try {
        const oData = await scraperFetch(
          {
            url: `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${videoId}&format=json`,
          },
          "YouTube Oembed",
        );
        if (oData) {
          title = oData.title || title;
          thumbnail = oData.thumbnail_url || thumbnail;
        }
      } catch (e) {}
      return { title, thumbnail };
    };

    const meta = await oembed();

    if (src === "gg") {
      const downloads: { type: string; url: string }[] = [];
      // Run sequential requests to avoid convert1s concurrency limits
      for (const q of ["720p", "360p"]) {
        const r = await convertWithConvert1s(videoId!, "mp4", q);
        if (r?.status) currentStatus = r.status;
        if (r?.url) downloads.push({ type: `MP4 ${r.quality || q}`, url: r.url });
        await new Promise((res) => setTimeout(res, 300));
      }
      const mp3 = await convertWithConvert1s(videoId!, "mp3", "");
      if (mp3?.status) currentStatus = mp3.status;
      if (mp3?.url) downloads.push({ type: "MP3", url: mp3.url });

      if (downloads.length > 0) {
        return createScraperResult(true, {
          ...meta,
          downloads,
          sourceUrl: url,
        });
      }

      console.warn("[ytmp3.gg] Failed, falling back to ytmp3.gl...");
      return await scrapeYouTube(url, "mobi");
    }

    if (src === "mobi") {
      const mp3Url = await convertWithYtmp3(videoId!, "mp3");
      const mp4Url = await convertWithYtmp3(videoId!, "mp4");
      const downloads = [];
      if (mp4Url) downloads.push({ type: "MP4", url: mp4Url });
      if (mp3Url) downloads.push({ type: "MP3", url: mp3Url });
      if (!downloads.length)
        throw new Error("Failed to get download links. Try again.");
      return createScraperResult(true, { ...meta, downloads, sourceUrl: url });
    }

    throw new Error("Invalid source selected");
  } catch (err: any) {
    return createScraperResult(false, err.message, currentStatus);
  }
}

async function parseYouTubePlaylist(playlistId: string, sourceUrl: string) {
  const url = `https://www.youtube.com/playlist?list=${playlistId}`;
  const res = await scraperFetch(
    {
      url,
      headers: {
        "User-Agent": CHROME_DESKTOP_UA,
        "Accept-Language": "en-US,en;q=0.9",
        Cookie:
          "SOCS=CAESEwgDEgk2MTc4OTU0NzQaAmVuIAEaBgiA_LyaBg; CONSENT=PENDING+999",
      },
      rawResponse: true,
    },
    "YouTube Playlist",
  );

  const html =
    typeof res?.data === "string" ? res.data : JSON.stringify(res?.data || "");

  let data = null;
  const marker = "ytInitialData = ";
  const idx = html.indexOf(marker);
  if (idx !== -1) {
    const start = idx + marker.length;
    const scriptEnd = html.indexOf("</script>", start);
    if (scriptEnd !== -1) {
      let rawStr = html.substring(start, scriptEnd).trim();
      if (rawStr.endsWith(";")) rawStr = rawStr.slice(0, -1);
      try {
        data = JSON.parse(rawStr);
      } catch (_) {}
    }
  }

  if (!data) {
    const m =
      html.match(/ytInitialData\s*=\s*({.+?});<\/script>/s) ||
      html.match(/var ytInitialData\s*=\s*({.+?});/s);
    if (m) {
      try {
        data = JSON.parse(m[1]);
      } catch (_) {}
    }
  }

  if (!data) {
    throw new Error(
      "Failed to extract YouTube playlist. The playlist might be private or unavailable.",
    );
  }

  if (data.alerts) {
    for (const alert of data.alerts) {
      const alertText =
        alert.alertRenderer?.text?.runs?.[0]?.text ||
        alert.alertRenderer?.text?.simpleText;
      if (alertText && alert.alertRenderer?.type === "ERROR") {
        throw new Error(`YouTube: ${alertText}`);
      }
    }
  }

  const primarySidebar =
    data.sidebar?.playlistSidebarRenderer?.items?.[0]
      ?.playlistSidebarPrimaryInfoRenderer;
  const secondarySidebar =
    data.sidebar?.playlistSidebarRenderer?.items?.[1]
      ?.playlistSidebarSecondaryInfoRenderer;

  const plTitle =
    (typeof data.metadata?.playlistMetadataRenderer?.title === "string"
      ? data.metadata?.playlistMetadataRenderer?.title
      : data.metadata?.playlistMetadataRenderer?.title?.runs?.[0]?.text) ||
    primarySidebar?.title?.runs?.[0]?.text ||
    primarySidebar?.title?.simpleText ||
    data.header?.playlistHeaderRenderer?.title?.simpleText ||
    data.header?.playlistHeaderRenderer?.title?.runs?.[0]?.text ||
    "YouTube Playlist";

  const plAuthor =
    secondarySidebar?.videoOwner?.videoOwnerRenderer?.title?.runs?.[0]?.text ||
    secondarySidebar?.videoOwner?.videoOwnerRenderer?.title?.simpleText ||
    data.header?.playlistHeaderRenderer?.ownerText?.runs?.[0]?.text ||
    data.header?.playlistHeaderRenderer?.ownerText?.simpleText ||
    "";

  const plThumb =
    primarySidebar?.thumbnailRenderer?.playlistVideoThumbnailRenderer?.thumbnail
      ?.thumbnails?.slice(-1)[0]?.url ||
    data.header?.playlistHeaderRenderer?.playlistHeaderBanner
      ?.heroPlaylistThumbnailRenderer?.thumbnail?.thumbnails?.slice(-1)[0]
      ?.url ||
    data.metadata?.playlistMetadataRenderer?.thumbnail?.thumbnails?.slice(
      -1,
    )[0]?.url ||
    "https://www.youtube.com/img/desktop/yt_1200.png";

  const tracks: { id: string; title: string; author: string; thumb: string }[] = [];
  const seen = new Set();

  function extractItems(obj: any) {
    if (!obj || typeof obj !== "object") return;
    if (obj.playlistVideoRenderer) {
      const pvr = obj.playlistVideoRenderer;
      const id = pvr.videoId;
      const title = pvr.title?.runs?.[0]?.text || pvr.title?.simpleText || "";
      const author = pvr.shortBylineText?.runs?.[0]?.text || "";
      const thumb =
        pvr.thumbnail?.thumbnails?.slice(-1)[0]?.url ||
        `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      if (id && title && !seen.has(id)) {
        seen.add(id);
        tracks.push({ id, title, author, thumb });
      }
      return;
    }
    if (obj.lockupViewModel) {
      const lvm = obj.lockupViewModel;
      const id =
        lvm.contentId ||
        lvm.rendererContext?.commandContext?.onTap?.innertubeCommand
          ?.watchEndpoint?.videoId;
      const title =
        lvm.metadata?.lockupMetadataViewModel?.title?.content || "";
      const author =
        lvm.metadata?.lockupMetadataViewModel?.metadata
          ?.contentMetadataViewModel?.metadataRows?.[0]?.metadataParts?.[0]
          ?.text?.content || "";
      const thumb =
        lvm.contentImage?.thumbnailViewModel?.image?.sources?.slice(-1)[0]
          ?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
      if (id && title && !seen.has(id)) {
        seen.add(id);
        tracks.push({ id, title, author, thumb });
      }
      return;
    }
    for (const key of Object.keys(obj)) {
      if (
        key !== "onTap" &&
        key !== "serviceTrackingParams" &&
        key !== "clickTrackingParams"
      ) {
        extractItems(obj[key]);
      }
    }
  }

  extractItems(data);

  if (tracks.length === 0) {
    throw new Error(
      "No playable tracks found in YouTube playlist. It may be private or empty.",
    );
  }

  const downloads = tracks.map((track, index) => {
    const prefix = `${(index + 1).toString().padStart(String(tracks.length).length, "0")}. `;
    const cleanTrackTitle = stripHtml(track.title);
    const cleanAuthor = stripHtml(track.author);
    const label = cleanAuthor
      ? `${cleanAuthor} - ${cleanTrackTitle}`
      : cleanTrackTitle;
    return {
      type: `${prefix}${label} [MP3]`,
      url: `youtube_resolve:${track.id}|||mp3|||128`,
      ext: "mp3",
    };
  });

  return createScraperResult(true, {
    title: plAuthor
      ? `${stripHtml(plAuthor)} - ${stripHtml(plTitle)} (Playlist)`
      : `${stripHtml(plTitle)} (Playlist)`,
    thumbnail: tracks[0]?.thumb || plThumb,
    downloads,
    sourceUrl,
  });
}

function stripHtml(s: string) {
  if (!s) return "";
  return s
    .replace(/<[^>]+>/g, "")
    .replace(/&#0?39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .trim();
}

