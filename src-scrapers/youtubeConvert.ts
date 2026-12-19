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
const GL_HEADERS = {
  Origin: "https://ytmp3.gl",
  Referer: "https://ytmp3.gl/",
  "User-Agent": CHROME_UA,
  Accept: "application/json, text/plain, */*",
};
const GL_API = "https://gamma.gammacloud.net/api/v1";
const GL_WORKER = "https://fancy-sea-5d3d.holy-breeze-fec5.workers.dev/";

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

async function ytmp3ApiKey() {
  const html = await scraperFetch(
    { url: "https://ytmp3.gl/", headers: { "User-Agent": CHROME_UA }, parseJson: false },
    "ytmp3.gl",
  );
  // The site ships its rotating API key XOR-encoded in the page: decrypt('<base64>','<key>')
  const m = /decrypt\('([^']+)','([^']+)'\)/.exec(String(html || ""));
  if (!m) return null;
  const enc = atob(m[1]);
  let key = "";
  for (let i = 0; i < enc.length; i++) {
    key += String.fromCharCode(enc.charCodeAt(i) ^ m[2].charCodeAt(i % m[2].length));
  }
  return /^ytmp3_[0-9a-f]+$/.test(key) ? key : null;
}

// ytmp3.gl via its gammacloud.net API; like the site, uses its workers.dev endpoint only when that fails. Returns the URL or null.
export async function convertWithYtmp3(videoId: string, format: string, opts: ConvertOptions = {}) {
  const { isCancelled = () => false, onStatus = () => {} } = opts;
  const get = (url: string, label: string, extra: Record<string, string> = {}) =>
    scraperFetch({ url: withCacheBuster(url), headers: { ...GL_HEADERS, ...extra } }, label);

  let apiKey = null;
  try {
    apiKey = await ytmp3ApiKey();
  } catch (_) {}
  if (!apiKey || isCancelled()) return null;

  try {
    const auth = await get(`${GL_API}/auth?api_key=${apiKey}`, "ytmp3 Auth");
    if (auth?.key) {
      const init = await get(`${GL_API}/init`, "ytmp3 Init", {
        Authorization: `Bearer ${auth.key}`,
      });
      let convertUrl = trustedConverterUrl(init?.convertURL, isGammaHost);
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
        for (let poll = 1; poll <= 30; poll++) {
          if (isCancelled()) return null;
          const p = await get(progressUrl, "ytmp3 Progress");
          if (!p || p.error > 0) break;
          if (p.progress >= 3) return downloadUrl;
          onStatus(poll, 30);
          await sleep(3000);
        }
        break;
      }
    }
  } catch (_) {}

  if (isCancelled()) return null;
  try {
    const init = await get(
      `${GL_WORKER}?m=i&k=${apiKey}&v=${videoId}&f=${format}`,
      "ytmp3 Worker",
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

// Resolves a `youtube_resolve:` playlist track: convert1s first, then ytmp3.gl
export async function resolveYouTubeDownload(videoId: string, format = "mp3", quality = "128", opts: ConvertOptions = {}) {
  const gg = await convertWithConvert1s(videoId, format, quality, opts);
  if (gg?.url) return gg.url;
  if (opts.isCancelled?.()) return null;
  return convertWithYtmp3(videoId, format, opts);
}
