import { getCookiesFromHeaders, CHROME_UA } from "@mori/utils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";

export async function scrapeThreads(url: string) {
  try {
    let cleanUrl = url.split("?")[0].trim();

    // Resolve short link /t/ redirects to get canonical @username/post/ID
    if (cleanUrl.includes("/t/")) {
      try {
        const redir = await scraperFetch(
          {
            url: cleanUrl,
            headers: { "User-Agent": CHROME_UA },
            rawResponse: true,
          },
          "Threads Redirect",
        );
        const loc =
          redir?.headers?.location ||
          (redir?.url && redir.url !== cleanUrl ? redir.url : "");
        if (loc && (loc.includes("/post/") || loc.includes("/@"))) {
          cleanUrl = loc.split("?")[0].trim();
        }
      } catch (_) {}
    }

    cleanUrl = cleanUrl
      .replace("https://threads.com", "https://www.threads.net")
      .replace("https://www.threads.com", "https://www.threads.net")
      .replace("https://threads.net", "https://www.threads.net");

    const mainRes = await scraperFetch(
      {
        url: "https://threadster.app/",
        headers: {
          "User-Agent": CHROME_UA,
        },
        rawResponse: true,
      },
      "Threadster Main",
    );
    const cookies = getCookiesFromHeaders(mainRes.headers) || "";

    const html = await scraperFetch(
      {
        url: "https://threadster.app/download",
        method: "POST",
        data: "url=" + encodeURIComponent(cleanUrl),
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": CHROME_UA,
          Origin: "https://threadster.app",
          Referer: "https://threadster.app/",
          ...(cookies ? { Cookie: cookies } : {}),
        },
        parseJson: false,
      },
      "Threadster Download",
    );

    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const downloads: { type: string; url: string }[] = [];
    let detectedThumb = "";

    function decodeBase64Url(str: string) {
      try {
        let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
        while (base64.length % 4) base64 += "=";
        return decodeURIComponent(escape(atob(base64)));
      } catch (e) {
        try {
          let base64 = str.replace(/-/g, "+").replace(/_/g, "/");
          while (base64.length % 4) base64 += "=";
          return atob(base64);
        } catch (_) {
          return null;
        }
      }
    }

    doc.querySelectorAll("a, .download__item__download_btn").forEach((a) => {
      const href = a.getAttribute("href");
      if (
        href &&
        (href.includes("token=") ||
          href.includes("acxcdn.com") ||
          href.includes("cdninstagram.com") ||
          href.includes("fbcdn.net"))
      ) {
        let finalUrl = href.startsWith("http") ? href : `https://threadster.app${href}`;
        let type = href.includes("/image") ? "PHOTO" : "MP4";

        try {
          const urlObj = new URL(finalUrl);
          const token = urlObj.searchParams.get("token");
          if (token) {
            const payloadPart = token.split(".")[1];
            if (payloadPart) {
              const decodedStr = decodeBase64Url(payloadPart);
              if (decodedStr) {
                const payload = JSON.parse(decodedStr);
                if (payload.url) {
                  const lowerUrl = payload.url.toLowerCase();
                  if (
                    lowerUrl.includes(".jpg") ||
                    lowerUrl.includes(".jpeg") ||
                    lowerUrl.includes(".png") ||
                    lowerUrl.includes(".webp") ||
                    href.includes("/image")
                  ) {
                    type = "PHOTO";
                  } else if (
                    lowerUrl.includes(".mp4") ||
                    lowerUrl.includes(".m3u8") ||
                    href.includes("/video")
                  ) {
                    type = "MP4";
                  }
                  if (!detectedThumb && (type === "PHOTO" || lowerUrl.includes(".jpg") || lowerUrl.includes(".webp"))) {
                    detectedThumb = payload.url;
                  }
                }
              }
            }
          }
        } catch (e) {}

        if (!downloads.some((d) => d.url === finalUrl)) {
          downloads.push({ type, url: finalUrl });
        }
      }
    });

    // Fallback: check video or img tags if no direct a links matched
    if (downloads.length === 0) {
      doc.querySelectorAll("video source, video").forEach((v) => {
        const src = v.getAttribute("src");
        if (src && src.startsWith("http") && !downloads.some((d) => d.url === src)) {
          downloads.push({ type: "MP4", url: src });
        }
      });
      doc.querySelectorAll(".download__item__thumb img, .download__item__img img, .download_item img").forEach((img) => {
        const src = img.getAttribute("src");
        if (src && src.startsWith("http") && !downloads.some((d) => d.url === src)) {
          downloads.push({ type: "PHOTO", url: src });
          if (!detectedThumb) detectedThumb = src;
        }
      });
    }

    if (downloads.length === 0) {
      const errorMsg =
        doc.querySelector(".download_result_section .error__msg, .alert-danger, .alert-warning")?.textContent?.trim() ||
        "No download links found. The post may be private, text-only, or removed.";
      throw new Error(errorMsg);
    }

    let threadsTitle = "";

    // 1. Caption from Threadster
    const captionEl = doc.querySelector(
      ".download__item__caption__text, .download__item__caption, .card-text, .post-text",
    );
    let caption = captionEl
      ? captionEl.textContent.trim().replace(/\s+/g, " ")
      : "";
    if (
      /please enter a valid threads link/i.test(caption) ||
      caption.toLowerCase().includes("download")
    ) {
      caption = "";
    }

    // 2. Author username
    const authorEl = doc.querySelector(
      ".download__item__user_info span, .download__item__user_info",
    );
    let authorText = authorEl ? authorEl.textContent.trim() : "";
    const authorMatchFromHtml = authorText.match(/@([A-Za-z0-9_.-]+)/);
    const authorMatchFromUrl = url.match(
      /threads\.(?:net|com)\/@([A-Za-z0-9_.-]+)/i,
    );
    const username = authorMatchFromHtml
      ? authorMatchFromHtml[1].replace(/·$/, "")
      : authorMatchFromUrl
        ? authorMatchFromUrl[1]
        : "";

    if (username && caption) {
      threadsTitle = `@${username}: ${caption}`;
    } else if (caption) {
      threadsTitle = caption;
    } else if (username) {
      threadsTitle = `@${username} - Threads Post`;
    } else {
      threadsTitle = "Threads Media";
    }

    if (threadsTitle.length > 90) {
      threadsTitle = threadsTitle.substring(0, 87) + "...";
    }

    return createScraperResult(true, {
      title: threadsTitle,
      thumbnail: detectedThumb || downloads.find((d) => d.type === "PHOTO")?.url || "",
      downloads,
      sourceUrl: url,
    });
  } catch (e: any) {
    return createScraperResult(false, e.message);
  }
}
