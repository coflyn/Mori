import {
  CHROME_UA,
  CHROME_DESKTOP_UA,
  getCookiesFromHeaders,
  serializeData,
  decodeSnapSave,
  extractFinalUrl,
} from "@mori/utils";
import { scraperFetch, createScraperResult, type ScraperResult } from "./httpHelper.js";
import type { ConvertOptions } from "./youtubeConvert.js";

// SnapSave answers in about 6 seconds or hangs until the request times out
const SNAPSAVE_LIMIT_MS = 15000;

// Returns SnapSave's decoded reply for a Facebook or Instagram link
export async function requestSnapSave(url: string): Promise<{ status: number; html: string }> {
  const headers = {
    "User-Agent": CHROME_UA,
    Origin: "https://snapsave.app",
    Referer: "https://snapsave.app/id",
  };
  const ask = async () => {
    const home = await scraperFetch(
      { url: "https://snapsave.app/id", headers: { ...headers, Accept: "text/html" }, rawResponse: true },
      "SnapSave Main",
    );
    const res = await scraperFetch(
      {
        url: "https://snapsave.app/action.php?lang=id",
        method: "POST",
        data: serializeData({ url }),
        headers: {
          ...headers,
          "Content-Type": "application/x-www-form-urlencoded",
          Cookie: getCookiesFromHeaders(home.headers),
        },
        rawResponse: true,
      },
      "SnapSave Action",
    );
    return { status: res.status, html: String(decodeSnapSave(res.data) || "") };
  };
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("SnapSave took too long to answer.")), SNAPSAVE_LIMIT_MS);
  });
  return Promise.race([ask(), limit]).finally(() => clearTimeout(timer));
}

export async function scrapeFacebook(url: string): Promise<ScraperResult> {
  const snapsave = await scrapeSnapSave(url);
  if (snapsave.status) return snapsave;
  try {
    return await scrapeFacebookPage(url);
  } catch (err) {
    console.warn("[Facebook] Page fallback failed:", err);
    return snapsave;
  }
}

const jsonString = (raw: string): string => JSON.parse(`"${raw}"`);

// Finds the SD and HD files of one video in a public Facebook page, which can list other videos too
export function parseFacebookPage(html: string, pageUrl: string) {
  const id = /(?:\/videos\/(?:[^/?]+\/)?|\/reel\/|[?&]v=)(\d+)/.exec(pageUrl)?.[1];
  const links: Record<string, string> = {};
  let owner = "";
  for (const m of html.matchAll(/"id":"(\d+)"|"browser_native_(hd|sd)_url":"([^"]+)"/g)) {
    if (m[1]) owner = m[1];
    else if ((!id || owner === id) && !links[m[2]]) links[m[2]] = jsonString(m[3]);
  }
  const meta = (name: string) => {
    const tag = new RegExp(`<meta property="og:${name}" content="[^"]*"`).exec(html)?.[0];
    const doc = tag && new DOMParser().parseFromString(`${tag}>`, "text/html");
    return (doc && doc.querySelector("meta")?.getAttribute("content")) || "";
  };
  // "65K views · 1.3K reactions | Title | Page"
  const title = meta("title").replace(/^[^|]*\b(?:views|reactions)\b[^|]*\|\s*/, "").replace(/\s*\|[^|]*$/, "").trim();
  return { links, title, thumbnail: meta("image") };
}

async function scrapeFacebookPage(url: string) {
  const res = await scraperFetch(
    {
      url,
      headers: {
        "User-Agent": CHROME_DESKTOP_UA,
        Accept: "text/html",
        "Sec-Fetch-Mode": "navigate",
        "Sec-Fetch-Dest": "document",
        // Reel pages answer 400 without it
        "Sec-Fetch-Site": "none",
      },
      rawResponse: true,
    },
    "Facebook",
  );
  const { links, title, thumbnail } = parseFacebookPage(String(res.data || ""), res.url || url);
  const downloads = ["hd", "sd"].filter((q) => links[q]).map((q) => ({ type: q.toUpperCase(), url: links[q] }));
  if (!downloads.length) throw new Error("No public video on this Facebook page.");
  return createScraperResult(true, { title: shortTitle(title || "Facebook Media"), thumbnail, downloads, sourceUrl: url });
}

const shortTitle = (title: string) => (title.length > 90 ? title.substring(0, 87) + "..." : title);

async function scrapeSnapSave(url: string) {
  let currentStatus = null;
  try {
    const reply = await requestSnapSave(url);
    currentStatus = reply.status;
    const decodedHtml = reply.html;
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
    return createScraperResult(true, {
      title: shortTitle(fbTitle),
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
