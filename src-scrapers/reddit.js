import { CHROME_DESKTOP_UA } from "../utils/index.js";
import { scraperFetch, createScraperResult } from "./httpHelper.js";

function extractCleanUrl(text) {
  if (!text || typeof text !== "string") return "";
  const match = text.match(/https?:\/\/[^\s]+/i);
  let clean = match ? match[0] : text.trim();
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    clean = "https://" + clean;
  }
  return clean;
}

export async function scrapeReddit(url) {
  let currentStatus = null;
  try {
    if (!url || typeof url !== "string") throw new Error("Invalid URL.");
    const cleanUrl = extractCleanUrl(url);

    // RapidSave resolves reddit.com/r/.../s/... shortlinks server-side
    const rapidUrl = `https://rapidsave.com/info?url=${encodeURIComponent(cleanUrl)}`;
    const res = await scraperFetch(
      {
        url: rapidUrl,
        headers: {
          "User-Agent": CHROME_DESKTOP_UA,
          Accept:
            "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
          Referer: "https://rapidsave.com/",
        },
        rawResponse: true,
      },
      "RapidSave",
    );

    currentStatus = res.status;
    const html = typeof res.data === "string" ? res.data : "";

    // Extract download button link
    const dlMatch =
      html.match(/class="downloadbutton"[^>]*href="([^"]+)"/i) ||
      html.match(/href="([^"]*sd\.rapidsave\.com\/download\.php[^"]*)"/i) ||
      html.match(/href="([^"]*download\.php\?[^"]*)"/i);

    if (
      !dlMatch ||
      dlMatch[1].startsWith("/") ||
      dlMatch[1].includes("reddit-downloader-bot")
    ) {
      if (html.includes("alert-info") && html.includes("Reddit is limiting")) {
        throw new Error(
          "Reddit is currently limiting access on RapidSave. Please try again later.",
        );
      }
      throw new Error(
        "Could not extract media download link from RapidSave.",
      );
    }

    const mediaUrl = dlMatch[1].replace(/&amp;/g, "&");

    // Check if the link targets a Reddit web page (like /gallery/) rather than a media file
    try {
      const parsedMedia = new URL(mediaUrl);
      if (
        parsedMedia.hostname.endsWith("reddit.com") &&
        !parsedMedia.hostname.includes("redd.it")
      ) {
        throw new Error(
          "This post contains an image gallery or text (RapidSave only supports Reddit video downloads).",
        );
      }
    } catch (e) {
      if (e.message.includes("RapidSave")) throw e;
    }

    // Extract title
    let title = "Reddit Media";
    const titleMatch =
      html.match(/class="text-center">([^<]+)<\/p>/i) ||
      html.match(/<h2>([\s\S]*?)<\/h2>/i) ||
      html.match(/<strong>([\s\S]*?)<\/strong>/i);

    if (titleMatch && titleMatch[1].trim()) {
      title = titleMatch[1].trim();
    } else {
      const slugMatch = cleanUrl.match(/comments\/[^\/]+\/([^\/\?#]+)/);
      if (slugMatch && slugMatch[1]) {
        title = decodeURIComponent(slugMatch[1].replace(/_/g, " "));
      }
    }

    // Extract thumbnail
    let thumbnail = "";
    const thumbMatch =
      html.match(/<video[^>]+poster="([^">]+)"/i) ||
      html.match(/<img[^>]+class="[^"]*thumbnail[^"]*"[^>]+src="([^">]+)"/i) ||
      html.match(/<img[^>]+src="([^">]+)"[^>]+class="[^"]*thumbnail[^"]*"/i) ||
      html.match(/<img[^>]+src="([^">]*thumbs\.rapidsave\.com[^">]*)"/i) ||
      html.match(
        /<img[^>]+src="([^">]*(?:preview\.redd\.it|external-preview\.redd\.it|i\.redd\.it|thumbs\.redditmedia\.com)[^">]*)"/i,
      ) ||
      html.match(/<meta[^>]+property="og:image"[^>]+content="([^">]+)"/i) ||
      html.match(/<meta[^>]+content="([^">]+)"[^>]+property="og:image"/i) ||
      html.match(
        /<img[^>]+src="([^">]*(?:rapidsave\.com\/assets\/img\/|assets\/img\/)[^">]*)"/i,
      );

    if (thumbMatch && thumbMatch[1]) {
      let t = thumbMatch[1].replace(/&amp;/g, "&").trim();
      if (t.startsWith("/")) {
        t = "https://rapidsave.com" + t;
      }
      if (
        !t.includes("logo") &&
        !t.includes("icon") &&
        !t.includes("placeholder")
      ) {
        thumbnail = t;
      }
    }

    if (!thumbnail) {
      try {
        const oembedUrl = `https://www.reddit.com/oembed?url=${encodeURIComponent(cleanUrl)}`;
        const oembedRes = await scraperFetch(
          {
            url: oembedUrl,
            headers: {
              "User-Agent": CHROME_DESKTOP_UA,
            },
          },
          "Reddit oEmbed",
        ).catch(() => null);
        if (oembedRes && oembedRes.thumbnail_url) {
          thumbnail = oembedRes.thumbnail_url;
        }
      } catch (_) {}
    }

    // Extract standalone audio stream if present in params
    let audioUrl = null;
    try {
      const parsed = new URL(mediaUrl);
      const audioParam = parsed.searchParams.get("audio_url");
      if (audioParam && audioParam.startsWith("http")) {
        audioUrl = audioParam;
      }
    } catch (_) {}

    const isImage = /\.(jpe?g|png|webp|gif)/i.test(mediaUrl);

    const downloads = [
      {
        type: isImage ? "image" : "video",
        quality: isImage ? "HD Image" : "HD Video (with Audio)",
        url: mediaUrl,
        thumbnail: thumbnail || "",
      },
    ];

    if (audioUrl) {
      downloads.push({
        type: "audio",
        quality: "Audio Track",
        url: audioUrl,
        thumbnail: thumbnail || "",
      });
    }

    return createScraperResult(true, {
      title,
      thumbnail,
      type: isImage ? "image" : "video",
      downloads,
      sourceUrl: url,
    });
  } catch (error) {
    return createScraperResult(false, error.message, currentStatus);
  }
}
