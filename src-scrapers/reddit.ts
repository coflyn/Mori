import { CHROME_DESKTOP_UA } from "@mori/utils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";

function extractCleanUrl(text: string) {
  if (!text || typeof text !== "string") return "";
  const match = text.match(/https?:\/\/[^\s]+/i);
  let clean = match ? match[0] : text.trim();
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    clean = "https://" + clean;
  }
  return clean;
}

const POST_PATH = /\/(?:r|user|u)\/[^/?#]+\/comments\/[a-z0-9]+/i;

async function getPage(url: string, name: string) {
  return scraperFetch(
    { url, headers: { "User-Agent": CHROME_DESKTOP_UA }, rawResponse: true },
    name,
  );
}

// Returns "/r/<subreddit>/comments/<id>", the only path form the embed page accepts
async function resolvePostPath(url: string) {
  let path = url.match(POST_PATH)?.[0];
  if (path) return path.replace(/^\/u\//i, "/user/");

  let id = url.match(/(?:redd\.it|\/comments|\/gallery)\/([a-z0-9]+)\/?(?:[?#]|$)/i)?.[1];
  if (!id || /\/\/[vi]\.redd\.it/i.test(url)) {
    // App share links (/s/...) redirect to the post
    const finalUrl = (await getPage(url, "Reddit")).url || "";
    path = finalUrl.match(POST_PATH)?.[0];
    if (path) return path;
    id = finalUrl.match(/\/comments\/([a-z0-9]+)/i)?.[1];
  }
  if (!id) throw new Error("Could not find the Reddit post for this link.");

  // oEmbed looks the post up by ID alone and names its real subreddit
  const oembed = await scraperFetch(
    {
      url: `https://www.reddit.com/oembed?url=${encodeURIComponent(`https://www.reddit.com/r/x/comments/${id}/`)}`,
      headers: { "User-Agent": CHROME_DESKTOP_UA },
    },
    "Reddit oEmbed",
  );
  path = String(oembed?.html || "").match(POST_PATH)?.[0];
  if (!path) throw new Error("Could not find the Reddit post for this link.");
  return path;
}

// Retrying RapidSave cannot help when Reddit itself says the post has no media
function finalError(message: string) {
  return Object.assign(new Error(message), { isFinal: true });
}

function originalImage(previewUrl: string) {
  const file = previewUrl.match(/redd\.it\/(?:[^/?]*-)?([a-z0-9]+\.(?:jpe?g|png|gif|webp))/i)?.[1];
  return file ? `https://i.redd.it/${file}` : previewUrl;
}

export function parseRedditEmbed(html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const title = doc.querySelector("h1")?.textContent?.trim() || "";
  if (/^page not found$/i.test(title)) {
    throw finalError("This Reddit post is private, deleted, or does not exist.");
  }

  let post = null;
  for (const el of doc.querySelectorAll("[data-faceplate-tracking-context]")) {
    try {
      post = JSON.parse(el.getAttribute("data-faceplate-tracking-context")!).post;
    } catch (_) {}
    if (post?.type) break;
  }

  let thumbnail = "";
  let downloads: { type: string; url: string; thumbnail?: string }[] = [];
  const player = doc.querySelector("shreddit-player[packaged-media-json]");
  const slides = [...doc.querySelectorAll("gallery-carousel li img")];
  if (player) {
    thumbnail = player.getAttribute("poster") || "";
    const media = JSON.parse(player.getAttribute("packaged-media-json")!);
    downloads = (media.playbackMp4s?.permutations || [])
      .map(({ source }: any) => ({
        height: parseInt(source.url.match(/res_(\d+)p/)?.[1] || source.dimensions?.height, 10) || 0,
        url: source.url,
      }))
      .sort((a: { height: number }, b: { height: number }) => b.height - a.height)
      .map(({ height, url }: { height: number; url: string }) => ({ type: height ? `${height}p` : "MP4", url }));
  } else if (slides.length > 0) {
    downloads = slides.map((img) => {
      const preview = img.getAttribute("src")!;
      return { type: "PHOTO", url: originalImage(preview), thumbnail: preview };
    });
    thumbnail = downloads[0].thumbnail!;
  } else if (/^https:\/\/i\.redd\.it\//.test(post?.url || "")) {
    thumbnail = post.url;
    downloads = [{ type: "PHOTO", url: post.url }];
  }

  if (downloads.length === 0) {
    if (post?.type === "text") throw finalError("This Reddit post has no photo or video.");
    throw new Error("No media found in the Reddit embed.");
  }
  return {
    title: title || "Reddit Media",
    thumbnail,
    type: player ? "video" : "image",
    downloads: downloads.map((d) => ({ thumbnail, ...d })),
  };
}

export async function scrapeReddit(url: string) {
  let embedError: any;
  try {
    if (!url || typeof url !== "string") throw finalError("Invalid URL.");
    const path = await resolvePostPath(extractCleanUrl(url));
    const res = await getPage(`https://embed.reddit.com${path}/`, "Reddit");
    const result = parseRedditEmbed(typeof res.data === "string" ? res.data : "");
    return createScraperResult(true, { ...result, sourceUrl: url });
  } catch (error: any) {
    if (error.isFinal) return createScraperResult(false, error.message);
    embedError = error;
  }

  const fallback = await scrapeRapidSave(url);
  if (fallback.status === false) {
    fallback.message = `${embedError.message} RapidSave also failed: ${fallback.message}`;
  }
  return fallback;
}

async function scrapeRapidSave(url: string) {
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
    } catch (e: any) {
      if (e.message.includes("RapidSave")) throw e;
    }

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
  } catch (error: any) {
    return createScraperResult(false, error.message, currentStatus);
  }
}
