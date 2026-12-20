import {
  CHROME_UA,
  getCookiesFromHeaders,
  serializeData,
} from "@mori/utils";
import { getCleanUrl } from "@mori/urlUtils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";
import { tryParseJson } from "./text.js";

export let _twSource: string | null = null;
// The CLI still selects servers through this; the app passes the source argument
export function setTwitterSource(src: string | null) {
  _twSource = src;
}

async function fetchTweetMetadata(cleanUrl: string) {
  try {
    const idMatch = cleanUrl.match(/status(?:es)?\/(\d+)/i);
    if (!idMatch) return null;
    const res = await scraperFetch(
      {
        url: `https://api.fxtwitter.com/status/${idMatch[1]}`,
        rawResponse: true,
      },
      "FxTwitter Meta",
    );
    const data = tryParseJson(res?.data ?? res);
    if (data?.tweet) {
      const mediaThumb =
        data.tweet.media?.videos?.[0]?.thumbnail_url ||
        data.tweet.media?.photos?.[0]?.url ||
        data.tweet.media?.mosaic?.formats?.jpeg ||
        data.tweet.thumbnail_url ||
        null;
      return {
        text: data.tweet.text || "",
        author: data.tweet.author?.name || "",
        handle: data.tweet.author?.screen_name
          ? `@${data.tweet.author.screen_name}`
          : "",
        thumbnail: mediaThumb,
        media: (data.tweet.media?.all || []) as any[],
      };
    }
  } catch (_) {}
  // FxTwitter returns 404 for tweets marked sensitive; vxTwitter still serves them
  try {
    const id = cleanUrl.match(/status(?:es)?\/(\d+)/i)?.[1];
    if (!id) return null;
    const res = await scraperFetch(
      { url: `https://api.vxtwitter.com/i/status/${id}`, rawResponse: true },
      "vxTwitter Meta",
    );
    const data = tryParseJson(res?.data ?? res);
    if (!Array.isArray(data?.media_extended)) return null;
    const media: any[] = data.media_extended.map((m: any) => {
      const dims = m.url?.match(/\/(\d+)x(\d+)\//);
      return {
        type: m.type === "image" ? "photo" : m.type,
        url: m.url,
        thumbnail_url: m.thumbnail_url,
        width: dims ? +dims[1] : m.size?.width,
        height: dims ? +dims[2] : m.size?.height,
      };
    });
    return {
      text: data.text || "",
      author: data.user_name || "",
      handle: data.user_screen_name ? `@${data.user_screen_name}` : "",
      thumbnail: media[0]?.thumbnail_url || null,
      media,
    };
  } catch (_) {}
  return null;
}

function resolveTwitterTitle(
  meta: Awaited<ReturnType<typeof fetchTweetMetadata>>,
  doc2: Document | null,
  cleanUrl: string,
) {
  let title = "";

  // 1. Text from FxTwitter API
  if (meta?.text) {
    const cleanText = meta.text
      .replace(/https:\/\/t\.co\/\S+/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (cleanText) {
      title = meta.author ? `${meta.author} - ${cleanText}` : cleanText;
    }
  }

  // 2. Text from scraper DOM (Tweeload / TVD)
  if (!title && doc2) {
    const textEl = doc2.querySelector(
      ".download__item__info__text, .download__item__text, .tweet-text, .card-text, .desc",
    );
    if (textEl) {
      const txt = textEl.textContent?.trim().replace(/\s+/g, " ");
      if (
        txt &&
        txt.length > 3 &&
        !txt.toLowerCase().includes("download") &&
        !txt.toLowerCase().includes("video quality")
      ) {
        title = txt;
      }
    }
  }

  // 3. Fallback to author name & handle
  if (!title) {
    const author = meta?.author;
    const h = meta?.handle;
    if (author && h) {
      title = `${author} (${h})`;
    } else if (author) {
      title = author;
    }
  }

  // 4. Fallback to URL username / tweet id
  if (!title) {
    const userMatch = cleanUrl.match(
      /(?:twitter|x)\.com\/([A-Za-z0-9_]+)\/status\/(\d+)/i,
    );
    if (userMatch) {
      const user = userMatch[1] !== "i" ? `@${userMatch[1]}` : "";
      const tweetId = userMatch[2];
      title = user ? `${user} - Tweet (${tweetId})` : `Tweet (${tweetId})`;
    } else {
      title = "Twitter Post";
    }
  }

  if (title.length > 90) {
    title = title.substring(0, 87) + "...";
  }
  return title;
}

export async function scrapeTwitter(url: string, source?: string | null) {
  const src = source === undefined ? _twSource : source;
  _twSource = null;
  let currentStatus = null;
  try {
    const cleanUrl = getCleanUrl(url).split("?")[0];

    // Proxy links take media straight from the FxTwitter API, so no server choice is needed
    if (/^https?:\/\/(?:[\w-]+\.)?(?:fxtwitter|vxtwitter|fixupx|fixvx)\.com\//i.test(cleanUrl)) {
      const meta = await fetchTweetMetadata(cleanUrl);
      const downloads = (meta?.media || [])
        .filter((m) => m?.url)
        .map((m) => ({
          type: m.type === "photo" ? "PHOTO" : m.width ? `${m.width}x${m.height}` : "MP4",
          url: m.url,
          thumbnail: m.thumbnail_url || m.url,
        }));
      if (meta && downloads.length > 0) {
        return createScraperResult(true, {
          title: resolveTwitterTitle(meta, null, cleanUrl),
          thumbnail: meta.thumbnail || downloads[0].thumbnail,
          downloads,
          sourceUrl: url,
        });
      }
    }

    if (!src) return { requireSource: true };

    const formatResolutionLabel = (rawText: string, qualityText: string, url = "") => {
      const text = (rawText || "") + " " + (qualityText || "");
      const urlMatch = (url || "").match(/\/vid\/(\d+x\d+)\//i);
      if (urlMatch) {
        return urlMatch[1].toLowerCase();
      }
      const match = text.match(/(\d+\s*[xX×]\s*\d+|\d+\s*p)/i);
      if (match) {
        return match[1].replace(/\s+/g, "").replace("×", "x").toLowerCase();
      }
      const clean = text
        .replace(/download|video|mp4|get|premium|for|\$|\d+\.\d+|\:/gi, "")
        .trim();
      return clean || "MP4";
    };

    const isPaywallOrInvalid = (href: string, labelText: string) => {
      if (!href || !href.startsWith("http")) return true;
      const lowerHref = href.toLowerCase();
      const lowerLabel = (labelText || "").toLowerCase();
      if (
        lowerHref.includes("gumroad.com") ||
        lowerHref.includes("aculix.link") ||
        lowerHref.includes("circleboom.com") ||
        lowerHref.includes("checkout") ||
        lowerHref.includes("stripe") ||
        lowerHref.includes("buy") ||
        lowerHref.includes("premium") ||
        lowerLabel.includes("$") ||
        lowerLabel.includes("for $") ||
        lowerLabel.includes("premium") ||
        lowerLabel.includes("paywall")
      ) {
        return true;
      }
      return false;
    };

    if (src === "tvd") {
      const twitterUrl = cleanUrl.replace(
        /https:\/\/(?:[\w-]+\.)?(?:x|fixupx|fixvx|fxtwitter|vxtwitter|nitter)\.com/g,
        "https://twitter.com",
      );
      const r1 = await scraperFetch(
        {
          url: "https://twittervideodownloader.com/",
          headers: { "User-Agent": CHROME_UA },
          rawResponse: true,
        },
        "TVD Main",
      );
      currentStatus = r1.status;
      const parser = new DOMParser();
      const doc1 = parser.parseFromString(r1.data, "text/html");
      const csrf = doc1.querySelector<HTMLInputElement>(
        'input[name="csrfmiddlewaretoken"]',
      )?.value;
      const gql = doc1.querySelector<HTMLInputElement>('input[name="gql"]')?.value || "";
      const cookies = getCookiesFromHeaders(r1.headers);

      if (!csrf)
        throw new Error(
          "Could not find CSRF token from TwitterVideoDownloader.",
        );

      const r2 = await scraperFetch(
        {
          url: "https://twittervideodownloader.com/download",
          method: "POST",
          data: serializeData({
            tweet: twitterUrl,
            csrfmiddlewaretoken: csrf,
            gql: gql,
          }),
          headers: {
            Cookie: cookies,
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": CHROME_UA,
            Referer: "https://twittervideodownloader.com/",
          },
          rawResponse: true,
        },
        "TVD Download",
      );
      currentStatus = r2.status;

      const doc2 = parser.parseFromString(r2.data, "text/html");
      const videoDownloads: { type: string; url: string }[] = [];
      const imageDownloads: { type: string; url: string }[] = [];

      const parseResolutionArea = (str: string) => {
        const m = (str || "").match(/(\d+)\s*[xX]\s*(\d+)/);
        if (m) return parseInt(m[1], 10) * parseInt(m[2], 10);
        const p = (str || "").match(/(\d+)\s*p/i);
        if (p) return parseInt(p[1], 10) * parseInt(p[1], 10) * 1.77;
        return 0;
      };

      doc2
        .querySelectorAll(
          ".card-body a, a.btn-download, a.btn, a.tw-btn, a[href*='video.twimg.com'], a[href*='twimg.com']",
        )
        .forEach((btn) => {
          const href = btn.getAttribute("href");
          if (!href || href === "/" || href.startsWith("#")) return;
          const btnText = btn.textContent.trim();
          const card = btn.closest(".card-body");
          const qualityText =
            card?.querySelector(".card-text")?.textContent?.trim() || "";
          const fullText = `${btnText} ${qualityText}`;
          if (isPaywallOrInvalid(href, fullText)) return;

          const isVideoUrl =
            href.includes("video.twimg.com") ||
            /\.(mp4|m3u8)(\?|$)/i.test(href) ||
            /mp4|video|720|1080|480|360|270/i.test(btnText);
          const isImageUrl =
            href.includes("pbs.twimg.com") ||
            /\.(jpe?g|png|webp)(\?|$)/i.test(href);

          if (isVideoUrl && !isImageUrl) {
            if (!videoDownloads.some((d) => d.url === href)) {
              const label = formatResolutionLabel(btnText, qualityText, href);
              videoDownloads.push({ type: label, url: href });
            }
          } else if (isImageUrl) {
            if (!imageDownloads.some((d) => d.url === href)) {
              imageDownloads.push({ type: "PHOTO", url: href });
            }
          }
        });

      // Sort videos by resolution (highest quality first)
      videoDownloads.sort(
        (a, b) => parseResolutionArea(b.type) - parseResolutionArea(a.type),
      );

      // If a video exists, never return images; otherwise return the images
      const rawList =
        videoDownloads.length > 0 ? videoDownloads : imageDownloads;
      if (rawList.length === 0)
        throw new Error("No free video links found on TVD.");

      const tweetMeta = await fetchTweetMetadata(cleanUrl);
      const title = resolveTwitterTitle(tweetMeta, doc2, cleanUrl);

      const thumbnail =
        tweetMeta?.thumbnail ||
        doc2
          .querySelector(
            "img[src*='twimg.com'], img[src*='pbs.twimg.com'], .col-4 img, img.img-fluid, .card img",
          )
          ?.getAttribute("src") ||
        doc2.querySelector("video")?.getAttribute("poster") ||
        null;

      const downloads = rawList.map((d, index) => ({
        ...d,
        thumbnail,
        isMirror: index > 0,
      }));

      return createScraperResult(true, {
        title,
        thumbnail,
        downloads,
        sourceUrl: url,
      });
    }

    if (src === "savetwt") {
      const twitterUrl = cleanUrl.replace(
        /https:\/\/(?:[\w-]+\.)?(?:fixupx|fixvx|fxtwitter|vxtwitter|nitter)\.com/g,
        "https://x.com",
      );
      const r1 = await scraperFetch(
        {
          url: "https://savetwt.com/",
          headers: {
            "User-Agent": CHROME_UA,
            Accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
          rawResponse: true,
        },
        "SaveTWT Init",
      );
      currentStatus = r1.status;

      const parser = new DOMParser();
      const doc1 = parser.parseFromString(r1.data, "text/html");
      const csrf =
        doc1.querySelector<HTMLInputElement>('input[name="_token"]')?.value ||
        doc1.querySelector('meta[name="csrf-token"]')?.getAttribute("content") ||
        r1.data.match(/name=["']_token["']\s+value=["']([^"']+)["']/i)?.[1] ||
        r1.data.match(/name=["']csrf-token["']\s+content=["']([^"']+)["']/i)?.[1];

      if (!csrf) {
        throw new Error("Could not find CSRF token from SaveTWT.");
      }

      const cookies = getCookiesFromHeaders(r1.headers);

      const r2 = await scraperFetch(
        {
          url: "https://savetwt.com/download",
          method: "POST",
          data: serializeData({
            _token: csrf,
            return_locale: "en",
            url: twitterUrl,
          }),
          headers: {
            Cookie: cookies,
            "Content-Type": "application/x-www-form-urlencoded",
            Accept: "application/json",
            "X-Requested-With": "XMLHttpRequest",
            "User-Agent": CHROME_UA,
            Referer: "https://savetwt.com/",
            Origin: "https://savetwt.com",
          },
          rawResponse: true,
        },
        "SaveTWT Post",
      );
      currentStatus = r2.status;

      const postJson = tryParseJson(r2.data);

      if (!postJson || !postJson.redirect) {
        throw new Error("SaveTWT did not return a valid download redirect.");
      }

      let redirectUrl = postJson.redirect;
      if (redirectUrl.startsWith("/")) {
        redirectUrl = "https://savetwt.com" + redirectUrl;
      }

      const cookies2 = getCookiesFromHeaders(r2.headers);
      const sessionCookies = [cookies, cookies2].filter(Boolean).join("; ");

      const r3 = await scraperFetch(
        {
          url: redirectUrl,
          headers: {
            Cookie: sessionCookies || cookies,
            "User-Agent": CHROME_UA,
            Accept:
              "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            Referer: "https://savetwt.com/",
          },
          rawResponse: true,
        },
        "SaveTWT Result",
      );
      currentStatus = r3.status;

      const doc2 = parser.parseFromString(r3.data, "text/html");
      const videoDownloads: { type: string; url: string }[] = [];
      const imageDownloads: { type: string; url: string }[] = [];

      const parseResolutionArea = (str: string) => {
        const m = (str || "").match(/(\d+)\s*[xX]\s*(\d+)/);
        if (m) return parseInt(m[1], 10) * parseInt(m[2], 10);
        const p = (str || "").match(/(\d+)\s*p/i);
        if (p) return parseInt(p[1], 10) * parseInt(p[1], 10) * 1.77;
        return 0;
      };

      const rows = doc2.querySelectorAll(".result__quality__table tr, table tr");
      rows.forEach((tr) => {
        const qualityEl = tr.querySelector(".result__quality");
        const linkEl = tr.querySelector(
          "a.result__download__button, a[href*='dl.savetwt.com'], a[href*='savetwt.com/d/'], a.btn",
        );
        if (!linkEl) return;
        const dlUrl = linkEl.getAttribute("href");
        if (!dlUrl || !dlUrl.startsWith("http")) return;
        const rawQuality = qualityEl
          ? qualityEl.textContent.trim()
          : linkEl.getAttribute("aria-label") || "";
        const label = formatResolutionLabel(rawQuality, "", dlUrl);
        if (!videoDownloads.some((d) => d.url === dlUrl)) {
          videoDownloads.push({ type: label, url: dlUrl });
        }
      });

      if (videoDownloads.length === 0) {
        doc2
          .querySelectorAll("a[href*='dl.savetwt.com'], a[href*='/d/v1.']")
          .forEach((a) => {
            const dlUrl = a.getAttribute("href");
            if (!dlUrl || !dlUrl.startsWith("http")) return;
            const label = formatResolutionLabel(
              a.getAttribute("aria-label") || a.textContent.trim(),
              "",
              dlUrl,
            );
            if (!videoDownloads.some((d) => d.url === dlUrl)) {
              videoDownloads.push({ type: label, url: dlUrl });
            }
          });
      }

      videoDownloads.sort(
        (a, b) => parseResolutionArea(b.type) - parseResolutionArea(a.type),
      );

      const rawList =
        videoDownloads.length > 0 ? videoDownloads : imageDownloads;
      if (rawList.length === 0) {
        throw new Error("No video links found on SaveTWT.");
      }

      const tweetMeta = await fetchTweetMetadata(cleanUrl);
      const title = resolveTwitterTitle(tweetMeta, doc2, cleanUrl);
      const thumbnail =
        tweetMeta?.thumbnail ||
        doc2
          .querySelector("img[src*='twimg.com'], .result__media img")
          ?.getAttribute("src") ||
        null;

      const downloads = rawList.map((d, index) => ({
        ...d,
        thumbnail,
        isMirror: index > 0,
      }));

      return createScraperResult(true, {
        title,
        thumbnail,
        downloads,
        sourceUrl: url,
      });
    }

    throw new Error("Invalid source selected.");
  } catch (err: any) {
    return createScraperResult(false, err.message, currentStatus);
  }
}
