import { CHROME_DESKTOP_UA } from "@mori/utils";
import {
  scraperFetch,
  parseJsonResponse,
  createScraperResult,
} from "./httpHelper.js";

const DEFAULT_CLIENT_ID = "Hpp4j7peQTPimFlKMjTX3y3mK2946b7y";
let cachedClientId: string | null = null;
let lastClientFetch = 0;

async function getSoundcloudClientId() {
  if (cachedClientId && Date.now() - lastClientFetch < 3600000) {
    return cachedClientId;
  }
  try {
    const res = await scraperFetch(
      {
        url: "https://soundcloud.com",
        headers: { "User-Agent": CHROME_DESKTOP_UA },
        rawResponse: true,
      },
      "SoundCloud",
    );
    const html = typeof res.data === "string" ? res.data : "";
    const scriptMatches = [
      ...html.matchAll(/<script[^>]+src=["']([^"']*sndcdn\.com[^"']+)["']/gi),
    ].map((m) => m[1]);

    for (const src of scriptMatches.slice(-5)) {
      try {
        const sr = await scraperFetch(
          {
            url: src,
            headers: { "User-Agent": CHROME_DESKTOP_UA },
            rawResponse: true,
          },
          "SoundCloud Asset",
        );
        const js = typeof sr.data === "string" ? sr.data : "";
        const match = js.match(/client_id[:=]["']([a-zA-Z0-9]{32})["']/);
        if (match && match[1]) {
          cachedClientId = match[1];
          lastClientFetch = Date.now();
          return cachedClientId;
        }
      } catch (_) {}
    }
  } catch (_) {}

  cachedClientId = DEFAULT_CLIENT_ID;
  return cachedClientId;
}

export async function scrapeSoundCloud(url: string) {
  let currentStatus = null;
  try {
    if (!url || typeof url !== "string") {
      throw new Error("Invalid SoundCloud URL.");
    }
    let cleanUrl = url.trim().split("?")[0];
    if (/^https?:\/\/on\.soundcloud\.com\//i.test(cleanUrl)) {
      try {
        const redirectRes = await scraperFetch(
          {
            url: cleanUrl,
            method: "GET",
            headers: { "User-Agent": CHROME_DESKTOP_UA },
            rawResponse: true,
          },
          "SoundCloudUnshortener",
        );
        const resolved =
          redirectRes?.headers?.location ||
          redirectRes?.headers?.Location ||
          redirectRes?.url ||
          "";
        if (resolved && !resolved.includes("on.soundcloud.com")) {
          cleanUrl = resolved.split("?")[0];
        }
      } catch (_) {}
    }

    const clientId = await getSoundcloudClientId();

    const data = parseJsonResponse(
      await scraperFetch(
        {
          url: `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(
            cleanUrl,
          )}&client_id=${clientId}`,
          headers: { "User-Agent": CHROME_DESKTOP_UA },
        },
        "SoundCloud",
      ),
      "SoundCloud",
    );

    if (!data || (!data.title && !data.media)) {
      throw new Error("Could not resolve SoundCloud track metadata.");
    }

    const title = data.title || "SoundCloud Track";
    const author =
      data.user?.username || data.user?.name || "SoundCloud Artist";
    const rawThumb = data.artwork_url || data.user?.avatar_url || "";
    const thumbnail = rawThumb.replace("-large.", "-t500x500.");
    const transcodings = data.media?.transcodings || [];

    const downloads = [];
    const seen = new Set();

    const progressive = transcodings.filter(
      (t: any) => t.format?.protocol === "progressive",
    );
    const ordered = progressive.length > 0 ? progressive : transcodings;

    for (const t of ordered) {
      if (!t.url) continue;
      try {
        const sData = parseJsonResponse(
          await scraperFetch(
            {
              url: `${t.url}?client_id=${clientId}`,
              headers: { "User-Agent": CHROME_DESKTOP_UA },
            },
            "SoundCloud Stream",
          ),
          "SoundCloud Stream",
        );
        const streamUrl = sData?.url;
        if (streamUrl && !seen.has(streamUrl)) {
          seen.add(streamUrl);
          downloads.push({
            type: "MP3",
            url: streamUrl,
            thumbnail,
          });
          break;
        }
      } catch (_) {}
    }

    if (downloads.length === 0) {
      throw new Error("No downloadable audio stream found for this track.");
    }

    return createScraperResult(true, {
      title,
      author,
      thumbnail,
      type: "audio",
      downloads,
      sourceUrl: url,
    });
  } catch (err: any) {
    return createScraperResult(
      false,
      err.message || "Failed to resolve SoundCloud track.",
      currentStatus,
    );
  }
}
