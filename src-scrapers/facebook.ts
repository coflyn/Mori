import {
  CHROME_UA,
  getCookiesFromHeaders,
  serializeData,
  decodeSnapSave,
  extractFinalUrl,
} from "@mori/utils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";
import type { ConvertOptions } from "./youtubeConvert.js";

export async function scrapeFacebook(url: string) {
  let currentStatus = null;
  try {
    const headers = {
      "User-Agent": CHROME_UA,
      Origin: "https://snapsave.app",
      Referer: "https://snapsave.app/id",
    };

    const r1 = await scraperFetch(
      {
        url: "https://snapsave.app/id",
        headers: { ...headers, Accept: "text/html" },
        rawResponse: true,
      },
      "SnapSave Main",
    );
    currentStatus = r1.status;
    const cookies = getCookiesFromHeaders(r1.headers);

    const r2Res = await scraperFetch(
      {
        url: "https://snapsave.app/action.php?lang=id",
        method: "POST",
        data: serializeData({ url }),
        headers: {
          ...headers,
          "Content-Type": "application/x-www-form-urlencoded",
          Cookie: cookies,
        },
        rawResponse: true,
      },
      "SnapSave Action",
    );
    currentStatus = r2Res.status;

    const decodedHtml = decodeSnapSave(r2Res.data);
    const parser = new DOMParser();
    const doc = parser.parseFromString(decodedHtml, "text/html");
    const downloads: { type: string; url: string; isRender?: boolean }[] = [];

    doc.querySelectorAll("table tbody tr").forEach((tr) => {
      const qTd = tr.querySelector("td.video-quality");
      const qualityText = qTd
        ? qTd.textContent.trim()
        : tr.querySelectorAll("td")[0]?.textContent?.trim();
      // "720p (HD)" -> "720p", so every client reads it as a resolution
      const quality = qualityText?.match(/\d{3,4}p/)?.[0] || qualityText;
      const btn =
        tr.querySelector("a.btn-download") ||
        tr.querySelector("button") ||
        tr.querySelector("a");
      let linkAttr = btn?.getAttribute("href") || btn?.getAttribute("onclick");

      // 1080p comes as separate video and audio that SnapSave merges on request
      const renderPath = linkAttr?.match(/get_progressApi\(\s*\\?['"](\/render\.php\?token=[^'"\\]+)/)?.[1];
      if (renderPath) {
        downloads.push({ type: quality || "VIDEO", url: `snapsave_render:${renderPath}` });
        return;
      }

      const extracted = extractFinalUrl(linkAttr);
      if (
        extracted &&
        extracted.url.startsWith("http") &&
        !extracted.isRender
      ) {
        downloads.push({
          type: quality || "VIDEO",
          url: extracted.url,
          isRender: false,
        });
      }
    });

    if (downloads.length === 0)
      throw new Error("Could not extract download links.");

    const thumbEl =
      doc.querySelector(".video-preview img") ||
      doc.querySelector(".video-preview") ||
      doc.querySelector("img:not([src*='logo'])");
    let thumbnail = thumbEl
      ? thumbEl.getAttribute("src") ||
        (thumbEl as HTMLElement).style.backgroundImage.replace(/url\(['"]?(.*?)['"]?\)/, "$1")
      : null;
    if (thumbnail && thumbnail.startsWith("/"))
      thumbnail = "https://snapsave.app" + thumbnail;

    let fbTitle = "Facebook Media";
    const titleEl = doc.querySelector(
      ".clearfix > h3, .clearfix > p, .clearfix, h3, h4, p.card-text",
    );
    if (titleEl && titleEl.textContent.trim()) {
      const txt = titleEl.textContent.trim().replace(/\s+/g, " ");
      if (
        txt.length > 3 &&
        !txt.toLowerCase().includes("download") &&
        !txt.toLowerCase().includes("snapsave")
      ) {
        fbTitle = txt;
      }
    }
    if (fbTitle.length > 90) {
      fbTitle = fbTitle.substring(0, 87) + "...";
    }

    return createScraperResult(true, {
      title: fbTitle,
      thumbnail,
      downloads,
      sourceUrl: url,
    });
  } catch (err: any) {
    return createScraperResult(false, err.message, currentStatus);
  }
}

// Asks SnapSave to merge a render row, then polls until the file is ready.
export async function resolveSnapSaveRender(renderPath: string, { onStatus, isCancelled }: ConvertOptions = {}) {
  const headers = { "User-Agent": CHROME_UA };
  const start = await scraperFetch(
    { url: `https://snapsave.app${renderPath}`, headers },
    "SnapSave Render",
  );
  if (!start?.task_id) throw new Error("SnapSave did not start the render.");
  // 5 minute limit; raise it if long videos time out
  for (let i = 0; i < 100; i++) {
    if (isCancelled?.()) return null;
    const task = await scraperFetch(
      { url: `https://snapsave.app/task.php?token=${start.task_id}`, headers },
      "SnapSave Render",
    );
    if (task?.status === -1) throw new Error("SnapSave could not render this video.");
    if (task?.progress === 100 && task.download_url) return task.download_url;
    onStatus?.(task?.progress || 0);
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error("SnapSave render timed out.");
}
