// Mori Scraper Engine Runtime Loader
// GNU General Public License v3.0 — (C) 2026 coflyn.

import * as utils from "../utils/index.ts";
import * as urlUtils from "../utils/urlUtils.ts";

// The bundle is evaluated at runtime, so its exports are untyped here
type CoreScrapers = Record<string, (...args: any[]) => Promise<any>>;

// Mirrors ScraperRequest in src-scrapers/httpHelper.ts
export interface ScraperRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  data?: any;
  params?: Record<string, string>;
  responseType?: string;
  rawResponse?: boolean;
  parseJson?: boolean;
}

export interface ProgressOptions<S> {
  isCancelled?: () => boolean;
  onStatus?: S;
}

// Every scrape wrapper takes an optional server choice; single-server cores ignore it
type ScrapeArgs = [url: string, source?: string | null];

let _corePromise: Promise<CoreScrapers> | null = null;

async function fetchBundleText() {
  const urls = [
    "js/scrapers/bundle.js",
    "/js/scrapers/bundle.js",
    "./js/scrapers/bundle.js",
    "file:///android_asset/public/js/scrapers/bundle.js",
  ];
  for (const u of urls) {
    try {
      const res = await fetch(u);
      if (res.ok) return res.text();
    } catch (_) {}
  }
  // XHR fallback (Android WebView edge cases)
  if (typeof XMLHttpRequest !== "undefined") {
    for (const u of urls) {
      const text = await new Promise((resolve) => {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", u, true);
        xhr.onload = () => (xhr.status === 200 || (xhr.status === 0 && xhr.responseText)) ? resolve(xhr.responseText) : resolve(null);
        xhr.onerror = () => resolve(null);
        xhr.send();
      });
      if (text) return text;
    }
  }
  throw new Error("[Mori] Could not load scrapers/bundle.js");
}

async function loadCoreScrapers() {
  if (_corePromise) return _corePromise;
  _corePromise = (async () => {
    try {
      // The bundle reads these when it runs
      window.__moriDeps = { utils, urlUtils };
      const scriptText = await fetchBundleText();
      const fn = new Function(
        scriptText +
          "\nreturn typeof __MoriCoreScrapers !== 'undefined' ? __MoriCoreScrapers : (typeof window !== 'undefined' ? window.__MoriCoreScrapers : null);"
      );
      const mod = fn();

      if (!mod) throw new Error("[Mori] Failed to instantiate core scraper modules.");

      window.__MoriCoreScrapers = mod;
      return mod;
    } catch (e) {
      console.error("[Mori] Fatal init error:", e);
      if (typeof window.showFatalErrorModal === "function") {
        window.showFatalErrorModal((e as Error).message || String(e));
      }
      throw e;
    }
  })();
  return _corePromise;
}

// HTTP for app code too, so the app and the scrapers share one client
export async function scraperFetch(...args: [options: ScraperRequest, serverName?: string]): Promise<any> { return (await loadCoreScrapers()).scraperFetch(...args); }
export async function resolveUrl(
  ...args: [url: string, opts?: ProgressOptions<(message: string, percent: number) => void>]
): Promise<string | null> { return (await loadCoreScrapers()).resolveUrl(...args); }

export async function scrapeTikTok(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeTikTok(...args); }

export async function scrapeYouTube(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeYouTube(...args); }
export async function resolveYouTubeDownload(
  ...args: [videoId: string, format?: string, quality?: string, opts?: ProgressOptions<(progress: number, total?: number) => void>]
): Promise<any> { return (await loadCoreScrapers()).resolveYouTubeDownload(...args); }

export async function scrapeInstagram(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeInstagram(...args); }

export async function scrapeTwitter(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeTwitter(...args); }

export async function scrapeSpotify(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeSpotify(...args); }

export async function scrapeBilibili(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeBilibili(...args); }
export async function scrapePixiv(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapePixiv(...args); }
export async function scrapeRedNote(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeRedNote(...args); }

export async function scrapeDouyin(url: string, ...rest: [source?: string | null]) {
  const originalUrl = url;
  let targetUrl = url;

  if (typeof url === "string" && (url.includes("v.douyin.com") || url.includes("/share/slides/"))) {
    try {
      let resolvedUrl = url;
      if (url.includes("v.douyin.com")) {
        const fetchRes = await scraperFetch(
          {
            url,
            method: "GET",
            headers: {
              "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 16_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.5 Mobile/15E148 Safari/604.1",
              Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            },
            rawResponse: true,
          },
          "Douyin Resolver"
        );
        if (fetchRes?.url) resolvedUrl = fetchRes.url;
      }
      const slidesMatch = resolvedUrl.match(new RegExp("share/slides/([0-9]{15,22})", "i"));
      if (slidesMatch?.[1]) {
        targetUrl = "https://www.iesdouyin.com/share/video/" + slidesMatch[1] + "/";
      } else if (resolvedUrl && resolvedUrl !== url) {
        targetUrl = resolvedUrl;
      }
    } catch (e) {
      console.warn("[Mori] Douyin resolver warning:", e);
    }
  }

  const c = await loadCoreScrapers();
  let res;
  try {
    res = await c.scrapeDouyin(targetUrl, ...rest);
    if (!res || !res.status) {
      await new Promise((r) => setTimeout(r, 400));
      res = await c.scrapeDouyin(targetUrl, ...rest);
    }
  } catch (err) {
    await new Promise((r) => setTimeout(r, 400));
    res = await c.scrapeDouyin(targetUrl, ...rest);
  }

  if (res) {
    if (res.result) res.result.sourceUrl = originalUrl;
    if (res.data) res.data.sourceUrl = originalUrl;
    res.sourceUrl = originalUrl;
  }
  return res;
}

export async function scrapeThreads(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeThreads(...args); }
export async function scrapePinterest(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapePinterest(...args); }
export async function scrapeAppleMusic(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeAppleMusic(...args); }
export async function scrapeFacebook(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeFacebook(...args); }
export async function resolveSnapSaveRender(
  ...args: [renderPath: string, opts?: ProgressOptions<(progress: number, total?: number) => void>]
): Promise<any> { return (await loadCoreScrapers()).resolveSnapSaveRender(...args); }
export async function scrapeBandcamp(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeBandcamp(...args); }
export async function scrapeReddit(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeReddit(...args); }
export async function scrapeTeraBox(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeTeraBox(...args); }
export async function scrapeSoundCloud(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeSoundCloud(...args); }
export async function scrapeWeibo(...args: ScrapeArgs): Promise<any> { return (await loadCoreScrapers()).scrapeWeibo(...args); }
