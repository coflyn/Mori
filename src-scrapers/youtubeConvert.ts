// youtubeConvert.js — the YouTube converters shared by the scraper, the app's download resolver, Quick Save and the CLI
import { CHROME_UA } from "@mori/utils";
import { scraperFetch } from "./httpHelper.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const withCacheBuster = (url: string) =>
  `${url}${url.includes("?") ? "&" : "?"}_=${Date.now()}`;

const GG_HEADERS = {
  Origin: "https://media.ytmp3.gg",
  Referer: "https://media.ytmp3.gg/",
  "User-Agent": CHROME_UA,
  Accept: "application/json, text/plain, */*",
};
const GL_SITE = "https://ytmp3s.sc";
const GL_API = "https://gamma.gammacloud.net/api/v1";
const GL_WORKER = "https://floral-haze-c337.holy-breeze-fec5.workers.dev/";

// A converter's answer decides what the app downloads, so only https links on the converter's own host are followed
export function trustedConverterUrl(raw: string, isAllowedHost: (host: string) => boolean, base?: string) {
  if (!raw || typeof raw !== "string") return null;
  try {
    const u = new URL(raw.startsWith("//") ? `https:${raw}` : raw, base);
    return u.protocol === "https:" && isAllowedHost(u.hostname) ? u.href : null;
  } catch {
    return null;
  }
}

const isGammaHost = (h: string) => h === "gammacloud.net" || h.endsWith(".gammacloud.net");
const isWorkerHost = (h: string) => h === new URL(GL_WORKER).hostname;

// convert1s (backend of ytmp3.gg); returns { url, quality, status } or null
export interface ConvertOptions {
  isCancelled?: () => boolean;
  onStatus?: (progress: number, total?: number) => void;
}

export async function convertWithConvert1s(videoId: string, format: string, quality: string, opts: ConvertOptions = {}) {
  const { isCancelled = () => false, onStatus = () => {} } = opts;
  let status = null;
  let conv = null;
  for (let attempt = 1; attempt <= 2 && !conv; attempt++) {
    if (isCancelled()) return null;
    if (attempt > 1) await sleep(1500);
    try {
      const res = await scraperFetch(
        {
          url: "https://hub.convert1s.com/api/download",
          method: "POST",
          headers: { ...GG_HEADERS, "Content-Type": "application/json" },
          data: JSON.stringify({
            url: `https://www.youtube.com/watch?v=${videoId}`,
            os: "macos",
            output: {
              type: format === "mp4" ? "video" : "audio",
              format,
              quality,
            },
            audio: { bitrate: "128k" },
          }),
          rawResponse: true,
        },
        "ytmp3.gg Convert",
      );
      status = res?.status ?? status;
      // Refused for copyright: asking again gives the same answer
      if (status === 451) break;
      let data = res?.data;
      if (typeof data === "string") {
        if (data.trim().startsWith("<")) continue;
        data = JSON.parse(data);
      }
      if (data && !data.error && data.statusUrl && data.domain) conv = data;
    } catch (_) {}
  }
  if (!conv) return status ? { url: null, status } : null;

  // convert1s hands out a different random host per job and names it in `domain`
  const isJobHost = (h: string) => h === conv.domain;
  const statusUrl = trustedConverterUrl(conv.statusUrl, isJobHost);
  for (let poll = 1; statusUrl && poll <= 30; poll++) {
    if (isCancelled()) return null;
    onStatus(poll, 30);
    await sleep(1500);
    try {
      const p = await scraperFetch({ url: statusUrl, headers: GG_HEADERS }, "ytmp3.gg Status");
      if (p?.status === "completed" && p.downloadUrl) {
        const url = trustedConverterUrl(p.downloadUrl, isJobHost);
        return url ? { url, quality: conv.selectedQuality || quality, status } : null;
      }
      if (p?.status === "error" || p?.status === "failed") break;
    } catch (_) {}
  }
  return null;
}

// The page carries a short-lived token. The site changes domains often and its API only accepts the current one, so that is read from the page too
export function parseYtmp3Page(html: string) {
  const found = /\btoken\s*=\s*\{\s*"signature"\s*:\s*"([\w-]+)"\s*,\s*"expires"\s*:\s*"?(\d+)/.exec(html);
  if (!found) return null;
  const token = `${found[1]},${found[2]}`;
  const site = /<link rel="canonical" href="(https:\/\/[a-z0-9.-]+)\/?"/i.exec(html)?.[1] || GL_SITE;
  return { token, site };
}

// An old domain answers with a page that only links to the new one
export function parseYtmp3Move(html: string) {
  return /has moved/i.test(html) ? /<a href="(https:\/\/[a-z0-9.-]+)\/?"/i.exec(html)?.[1] || null : null;
}

// ytmp3s.sc via its gammacloud.net API; like the site, uses its workers.dev endpoint only when that fails. Returns the URL or null.
export async function convertWithYtmp3(videoId: string, format: string, opts: ConvertOptions = {}) {
  const { isCancelled = () => false, onStatus = () => {} } = opts;
  let page: ReturnType<typeof parseYtmp3Page> = null;
  try {
    let next: string | null = GL_SITE;
    for (let hop = 0; next && !page && hop < 3; hop++) {
      const html = String(
        (await scraperFetch({ url: `${next}/`, headers: { "User-Agent": CHROME_UA }, parseJson: false }, "ytmp3")) || "",
      );
      page = parseYtmp3Page(html);
      next = parseYtmp3Move(html);
    }
  } catch (_) {}
  if (!page || isCancelled()) return null;

  const { token, site } = page;
  const headers = {
    Origin: site,
    Referer: `${site}/`,
    "User-Agent": CHROME_UA,
    Accept: "application/json, text/plain, */*",
  };
  const get = (url: string, label: string, extra: Record<string, string> = {}) =>
    scraperFetch({ url: withCacheBuster(url), headers: { ...headers, ...extra } }, label);

  try {
    const init = await get(`${GL_API}/init`, "ytmp3 Init", { "X-Init-Token": token });
    if (init && !(init.error > 0)) {
      let convertUrl = trustedConverterUrl(init.convertURL, isGammaHost);
      for (let hop = 0; convertUrl && hop < 5; hop++) {
        if (isCancelled()) return null;
        const conv = await get(
          `${convertUrl.split("&v=")[0]}&v=${videoId}&f=${format}`,
          "ytmp3 Convert",
        );
        if (!conv || conv.error > 0) break;
        if (conv.redirect == 1) {
          convertUrl = trustedConverterUrl(conv.redirectURL, isGammaHost);
          continue;
        }
        const downloadUrl = trustedConverterUrl(conv.downloadURL, isGammaHost);
        const progressUrl = trustedConverterUrl(conv.progressURL, isGammaHost);
        if (!downloadUrl) break;
        if (!progressUrl) return downloadUrl;
        // About 4 seconds of work per minute of video
        for (let poll = 1; poll <= 100; poll++) {
          if (isCancelled()) return null;
          const p = await get(progressUrl, "ytmp3 Progress");
          if (!p || p.error > 0) break;
          if (p.progress >= 3) return downloadUrl;
          onStatus(poll, 100);
          await sleep(3000);
        }
        break;
      }
    }
  } catch (_) {}

  if (isCancelled()) return null;
  try {
    const init = await get(
      `${GL_WORKER}?m=i&v=${videoId}&f=${format}`,
      "ytmp3 Worker",
      { "X-Init-Token": token },
    );
    if (!init || init.error) return null;
    let downloadUrl = trustedConverterUrl(init.downloadURL, isWorkerHost, GL_WORKER);
    const progressUrl = trustedConverterUrl(init.progressURL, isWorkerHost, GL_WORKER);
    if (init.status === "progress" && progressUrl) {
      for (let poll = 1; poll <= 30; poll++) {
        if (isCancelled()) return null;
        onStatus(poll, 30);
        await sleep(1500);
        const p = await get(progressUrl, "ytmp3 Worker Progress");
        if (!p || p.error) break;
        const next = trustedConverterUrl(p.downloadURL, isWorkerHost, GL_WORKER);
        if (next) downloadUrl = next;
        if (p.status === "download" || p.progress >= 3) break;
      }
    }
    return downloadUrl;
  } catch (_) {
    return null;
  }
}

// Resolves a `youtube_resolve:` playlist track: convert1s first, then ytmp3s.sc
export async function resolveYouTubeDownload(videoId: string, format = "mp3", quality = "128", opts: ConvertOptions = {}) {
  const gg = await convertWithConvert1s(videoId, format, quality, opts);
  if (gg?.url) return gg.url;
  if (opts.isCancelled?.()) return null;
  return convertWithYtmp3(videoId, format, opts);
}
