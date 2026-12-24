import { CHROME_UA } from "@mori/utils";
import { getCleanUrl } from "@mori/urlUtils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";

function unescapeHtml(text: string) {
  if (!text || typeof text !== "string") return "";
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16)),
    )
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

export let _ttSource: string | null = null;
// The CLI still selects servers through this; the app passes the source argument
export function setTikTokSource(src: string | null) {
  _ttSource = src;
}

let _tikwmMissUrl: string | null = null;

type TikTokDownload = { type: string; url: string; isMirror: boolean };

async function resolveTikTokPath(cleanUrl: string) {
  if (/\/(video|photo)\//.test(cleanUrl)) return cleanUrl;
  try {
    const res = await scraperFetch(
      { url: cleanUrl, method: "HEAD", rawResponse: true },
      "TikTokResolve",
    );
    return (
      res?.headers?.location || res?.headers?.Location || res?.url || cleanUrl
    );
  } catch (_) {
    return cleanUrl;
  }
}

// Photo posts (incl. live photos) go straight to tikwm; null means "use the normal servers".
async function tryTikwmPhotoPost(cleanUrl: string, sourceUrl: string) {
  if (_tikwmMissUrl === cleanUrl) return null;
  const resolved = await resolveTikTokPath(cleanUrl);
  if (resolved.includes("/video/")) {
    _tikwmMissUrl = cleanUrl;
    return null;
  }
  try {
    const res = await scraperFetch(
      {
        url: "https://www.tikwm.com/api/",
        method: "POST",
        headers: {
          "User-Agent": CHROME_UA,
          "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        },
        data: `url=${encodeURIComponent(cleanUrl)}&hd=1`,
      },
      "TikWM",
    );
    const json = typeof res === "string" ? JSON.parse(res) : res;
    const d = json?.code === 0 ? json.data : null;
    const lives = Array.isArray(d?.live_images) ? d.live_images : [];
    const images = Array.isArray(d?.images) ? d.images : [];
    if (!lives.some(Boolean) && !images.length) {
      _tikwmMissUrl = cleanUrl;
      return null;
    }
    const downloads = [];
    const count = Math.max(lives.length, images.length);
    for (let i = 0; i < count; i++) {
      if (lives[i])
        downloads.push({
          type: "MP4",
          url: lives[i],
          isMirror: false,
          isLive: true,
        });
      else if (images[i])
        downloads.push({ type: "PHOTO", url: images[i], isMirror: false });
    }
    const music = d.music_info?.play || d.music;
    if (music) downloads.push({ type: "MP3", url: music, isMirror: false });
    return createScraperResult(true, {
      title: d.title || "TikTok Photo",
      author: d.author?.unique_id || "TikTok User",
      thumbnail: images[0] || d.cover || "",
      downloads,
      sourceUrl,
    });
  } catch (_) {
    return null;
  }
}

export async function scrapeTikTok(url: string, source?: string | null) {
  const src = source === undefined ? _ttSource : source;
  _ttSource = null;
  let currentStatus = null;
  try {
    let cleanUrl = getCleanUrl(url).split("?")[0];
    if (cleanUrl.includes("tt.site")) {
      try {
        const redirectRes = await scraperFetch(
          {
            url: cleanUrl,
            method: "GET",
            rawResponse: true,
          },
          "TikTokUnshortener",
        );
        const resolved =
          redirectRes?.headers?.location || redirectRes?.url || "";
        if (
          resolved.includes("ec/mall") ||
          resolved.includes("cart_item") ||
          resolved.includes("tts_mercurius")
        ) {
          throw new Error(
            "This link points to a TikTok Shop / Mall cart page, not a video or photo post.",
          );
        }
        if (redirectRes?.headers?.location) {
          cleanUrl = redirectRes.headers.location.split("?")[0];
        } else if (redirectRes?.url && redirectRes.url !== cleanUrl) {
          cleanUrl = redirectRes.url.split("?")[0];
        }
      } catch (e: any) {
        if (e.message.includes("TikTok Shop")) throw e;
        // Fallback: proceed with current cleanUrl
      }
    }

    if (
      cleanUrl.replace(/\/$/, "") === "https://www.tiktok.com" ||
      cleanUrl.replace(/\/$/, "") === "http://www.tiktok.com" ||
      cleanUrl.replace(/\/$/, "") === "https://tiktok.com"
    ) {
      throw new Error(
        "This link does not point to a TikTok video or photo post (non-media page).",
      );
    }

    const regexTiktokUrl =
      /https:\/\/(?:m|www|vm|vt|lite)?\.?tiktok\.com\/((?:.*\b(?:(?:usr|v|embed|user|video|photo)\/|\?shareId=|\&item_id=)(\d+))|\w+)/;
    if (!regexTiktokUrl.test(cleanUrl)) {
      throw new Error("Must be a valid tiktok url.");
    }

    const photoPost = await tryTikwmPhotoPost(cleanUrl, url);
    if (photoPost) return photoPost;

    if (!src) return { requireSource: true };

    if (src === "tikdownloader") {
      const res = await scraperFetch(
        {
          url: "https://tikdownloader.io/api/ajaxSearch",
          method: "POST",
          headers: {
            "User-Agent": CHROME_UA,
            "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
            "X-Requested-With": "XMLHttpRequest",
            Origin: "https://tikdownloader.io",
            Referer: "https://tikdownloader.io/id",
          },
          data: `q=${encodeURIComponent(cleanUrl)}&vt=id`,
          rawResponse: true,
        },
        "TikDownloader",
      );
      currentStatus = res.status;
      let json;
      if (typeof res.data === "string") {
        const trimmed = res.data.trim();
        if (trimmed.startsWith("<") || trimmed.startsWith("<!DOCTYPE")) {
          throw new Error(
            "TikDownloader returned an HTML error page (blocked or rate-limited).",
          );
        }
        try {
          json = JSON.parse(trimmed);
        } catch (_) {
          throw new Error("TikDownloader returned an invalid response format.");
        }
      } else {
        json = res.data;
      }

      if (!json || json.status !== "ok" || !json.data) {
        throw new Error(json?.msg || "TikDownloader extraction failed.");
      }

      const html = json.data;

      let title = "TikTok Content";
      const titleMatch =
        html.match(
          /<div[^>]*class=["']clearfix["'][^>]*>[\s\S]*?<h3[^>]*>([\s\S]*?)<\/h3>/i,
        ) || html.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      if (titleMatch) {
        title = unescapeHtml(titleMatch[1].replace(/<[^>]+>/g, "").trim());
      }

      let thumbnail = "";
      const thumbMatch =
        html.match(
          /<div[^>]*class=["']image-tik[^"']*["'][^>]*>[\s\S]*?<img[^>]+src=["']([^"']+)["']/i,
        ) || html.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (thumbMatch) {
        thumbnail = unescapeHtml(thumbMatch[1]);
      }

      const authorMatch = cleanUrl.match(/@([^\/]+)/);
      const author = authorMatch ? authorMatch[1] : "TikTok User";

      const downloads: TikTokDownload[] = [];
      const btnRegex =
        /<a[^>]+href=["']([^"']+)["'][^>]*class=["'][^"']*tik-button-dl[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi;
      let m;
      while ((m = btnRegex.exec(html)) !== null) {
        const href = unescapeHtml(m[1]);
        const btnText = m[2]
          .replace(/<[^>]+>/g, "")
          .trim()
          .toLowerCase();

        if (btnText.includes("mp4 hd") || btnText.includes("hd")) {
          downloads.push({ type: "1080p", url: href, isMirror: false });
        } else if (
          btnText.includes("mp4 [1]") ||
          btnText.includes("without watermark") ||
          (btnText.includes("mp4") && !downloads.some((d) => d.type === "720p"))
        ) {
          downloads.push({ type: "720p", url: href, isMirror: false });
        } else if (btnText.includes("mp4 [2]")) {
          downloads.push({ type: "720p", url: href, isMirror: true });
        } else if (btnText.includes("mp3") || btnText.includes("audio")) {
          downloads.push({ type: "MP3", url: href, isMirror: false });
        } else if (
          btnText.includes("photo") ||
          btnText.includes("foto") ||
          btnText.includes("image")
        ) {
          downloads.push({ type: "PHOTO", url: href, isMirror: false });
        }
      }

      const photoGridRegex =
        /<div[^>]*class=["'][^"']*(?:image-item|photo-item)[^"']*["'][^>]*>[\s\S]*?<\/div>/gi;
      let photoMatch;
      while ((photoMatch = photoGridRegex.exec(html)) !== null) {
        const itemHtml = photoMatch[0];
        const aHref = itemHtml.match(/href=["']([^"']+)["']/i);
        const imgSrc = itemHtml.match(/src=["']([^"']+)["']/i);
        const pUrl =
          aHref && aHref[1] !== "#" ? aHref[1] : imgSrc ? imgSrc[1] : null;
        if (pUrl && !downloads.some((d) => d.url === pUrl)) {
          downloads.push({
            type: "PHOTO",
            url: unescapeHtml(pUrl),
            isMirror: false,
          });
        }
      }

      if (downloads.length === 0) {
        throw new Error("No download links found from TikDownloader.");
      }

      const priority: Record<string, number> = { "1080p": 1, "720p": 2, PHOTO: 3, MP3: 4 };
      downloads.sort(
        (a, b) => (priority[a.type] || 99) - (priority[b.type] || 99),
      );

      return createScraperResult(true, {
        title,
        author,
        thumbnail,
        downloads,
        sourceUrl: url,
      });
    }

    if (src === "tiktokio") {
      const res = await scraperFetch(
        {
          url: "https://tiktokio.com/api-tik/html",
          method: "POST",
          data: {
            vid: cleanUrl,
            prefix: "tiktokio.com",
          },
          headers: {
            "User-Agent": CHROME_UA,
            "Content-Type": "application/json",
            Origin: "https://tiktokio.com",
            Referer: "https://tiktokio.com/",
          },
          rawResponse: true,
        },
        "TikTokIO",
      );
      currentStatus = res.status;

      let html = res.data;
      if (typeof html === "object" && html !== null) {
        html = JSON.stringify(html);
      }
      if (typeof html !== "string") {
        html = "";
      }
      if (
        !html ||
        html.includes("Please paste a valid link") ||
        html.includes("Error")
      ) {
        throw new Error("Invalid link or failed to fetch data from tiktokio.");
      }
      // Its download links come without a host
      html = html.replace(/href=(["'])\/(?!\/)/gi, "href=$1https://tiktokio.com/");

      let title = "TikTok Content";
      const titleMatch = html.match(/<h3[^>]*>([\s\S]*?)<\/h3>/i);
      if (titleMatch) {
        title = titleMatch[1].replace(/<[^>]+>/g, "").trim();
      }

      let thumbnail = "";
      const thumbMatch = html.match(/<img[^>]+src=["']([^"']+)["'][^>]*>/i);
      if (thumbMatch) {
        thumbnail = thumbMatch[1].replace(/&#38;/g, "&");
      }

      const isSlideshow =
        html.includes('class="images-grid"') ||
        html.includes('class="image-item"');

      const authorMatch = cleanUrl.match(/@([^\/]+)/);
      const author = authorMatch ? authorMatch[1] : "Unknown";

      const downloads: TikTokDownload[] = [];

      if (isSlideshow) {
        const slidesRegex =
          /<div[^>]*class=["'][^"']*image-item[^"']*["'][^>]*>[\s\S]*?<\/div>/gi;
        let slideMatch;
        while ((slideMatch = slidesRegex.exec(html)) !== null) {
          const slideHtml = slideMatch[0];
          const aHref = slideHtml.match(/href=["']([^"']+)/i);
          if (aHref && aHref[1] !== "#") {
            const photoUrl = aHref[1].replace(/&#38;/g, "&");
            if (!downloads.some((d) => d.url === photoUrl)) {
              downloads.push({ type: "PHOTO", url: photoUrl, isMirror: false });
            }
          } else {
            const imgSrc = slideHtml.match(/src=["']([^"']+)/i);
            if (imgSrc) {
              const photoUrl = imgSrc[1].replace(/&#38;/g, "&");
              if (!downloads.some((d) => d.url === photoUrl)) {
                downloads.push({
                  type: "PHOTO",
                  url: photoUrl,
                  isMirror: false,
                });
              }
            }
          }
        }

        const mp3TagRegex = /<a[\s\S]*?<\/a>/gi;
        let mp3Match;
        while ((mp3Match = mp3TagRegex.exec(html)) !== null) {
          const tag = mp3Match[0];
          if (
            tag.includes("download-btn-purple") ||
            tag.toLowerCase().includes("mp3") ||
            tag.toLowerCase().includes("music")
          ) {
            const h = tag.match(/href=["']([^"']+)/i);
            if (h && h[1] !== "#") {
              const audioUrl = h[1].replace(/&#38;/g, "&");
              if (!downloads.some((d) => d.url === audioUrl)) {
                downloads.push({ type: "MP3", url: audioUrl, isMirror: false });
              }
            }
          }
        }
      } else {
        const anchorTagRegex = /<a[\s\S]*?<\/a>/gi;
        let anchorMatch;
        let videoCount = 0;
        while ((anchorMatch = anchorTagRegex.exec(html)) !== null) {
          const tag = anchorMatch[0];

          if (!tag.includes("download-btn")) continue;

          const hrefM = tag.match(/href=["']([^"']+)/i);
          if (!hrefM || hrefM[1] === "#") continue;
          const href = hrefM[1].replace(/&#38;/g, "&");

          const innerText = tag
            .replace(/<[^>]+>/g, "")
            .trim()
            .toLowerCase();

          if (
            innerText.includes("download watermark") &&
            !innerText.includes("without")
          ) {
            continue;
          }

          let isVideo = false;
          let isMp3 = false;
          if (
            innerText.includes("mp3") ||
            innerText.includes("music") ||
            tag.includes("download-btn-purple")
          ) {
            isMp3 = true;
          } else if (
            innerText.includes("without watermark") ||
            tag.includes("download-btn-blue") ||
            tag.includes("download-btn-green")
          ) {
            isVideo = true;
          }

          if (isVideo) {
            videoCount++;
            const isHd =
              tag.includes("download-btn-green") ||
              innerText.includes("(hd)") ||
              innerText.includes("1080");

            let label;
            if (isHd) {
              label = downloads.some((d) => d.type === "1080p")
                ? `VIDEO ${videoCount}`
                : "1080p";
            } else if (videoCount === 1) {
              label = "720p";
            } else if (!downloads.some((d) => d.type === "1080p")) {
              label = "1080p";
            } else if (!downloads.some((d) => d.type === "720p")) {
              label = "720p";
            } else {
              label = `VIDEO ${videoCount}`;
            }

            const isMirror = videoCount > 1;
            if (!downloads.some((d) => d.url === href)) {
              downloads.push({ type: label, url: href, isMirror });
            }
          } else if (isMp3) {
            if (!downloads.some((d) => d.url === href)) {
              downloads.push({ type: "MP3", url: href, isMirror: false });
            }
          }
        }
      }

      if (downloads.length === 0) {
        throw new Error("No download links found.");
      }

      return createScraperResult(true, {
        title,
        author,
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
