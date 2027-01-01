// resolver.js — turns a "needs resolving" download link into the final file URL for the app, Quick Save and the CLI
import { CHROME_UA, getUserAgent, getCookiesFromHeaders } from "@mori/utils";
import { scraperFetch } from "./httpHelper.js";
import { createMultipartBody, tryParseJson } from "./text.js";
import { convertWithConvert1s, convertWithYtmp3, resolveYouTubeDownload, type ConvertOptions } from "./youtubeConvert.js";
import { resolveSnapSaveRender } from "./facebook.js";
import { formFields, spotidownPost } from "./spotidown.js";
import { scrapeSpotify } from "./spotify.js";

export interface ResolveOptions {
  isCancelled?: () => boolean;
  onStatus?: (message: string, percent: number) => void;
}

interface Ctx {
  isCancelled: () => boolean;
  status: (message: string, percent: number) => void;
}

const MAX_ATTEMPTS = 3;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const SPOTIMATE = "https://spotimate.app";

export function needsResolving(url: string) {
  return (
    (url.includes("ytdown") ||
      url.includes("youtube_resolve:") ||
      url.includes("ytmp3gg_resolve:") ||
      url.includes("soundloaders_resolve:") ||
      url.includes("spotidown_resolve:") ||
      url.includes("applemusic_resolve:") ||
      url.includes("snapsave_render:") ||
      (url.includes("token=") && url.includes("snapsave"))) &&
    !url.toLowerCase().match(/\.(mp4|mp3|m4a|zip|pdf|jpg|jpeg|png|webp)(\?|$)/)
  );
}

async function waitBeforeRetry(ctx: Ctx, what: string, attempt: number) {
  ctx.status(`Resolving ${what} (Retry ${attempt}/${MAX_ATTEMPTS})...`, 20);
  await sleep(1500 * attempt);
}

// First <a href> in the HTML that passes keep(href, lowercased text, element)
function firstLink(html: unknown, keep: (href: string, text: string, a: Element) => boolean) {
  const str = typeof html === "string" ? html : JSON.stringify(html ?? "");
  const doc = new DOMParser().parseFromString(str, "text/html");
  for (const a of Array.from(doc.querySelectorAll("a"))) {
    const href = a.getAttribute("href")?.trim();
    if (href && keep(href, (a.textContent || "").trim().toLowerCase(), a)) return href;
  }
  return "";
}

const spotidownKeep = (href: string, text: string) =>
  href.startsWith("http") &&
  !href.includes("premium.html") &&
  !href.includes("ko-fi.com") &&
  text !== "download another song";

// A track's fields only work in the session that listed it, so a new session needs the track's new form
async function reloadSpotidownTrack(baseUrl: string, data: string) {
  const { html, cookies } = await spotidownPost("/action", { url: baseUrl });
  const doc = new DOMParser().parseFromString(html, "text/html");
  const forms = Array.from(doc.querySelectorAll('form[name="submitspurl"]')).map(formFields);
  const fields = forms.length === 1 ? forms[0] : forms.find((f) => f.data === data);
  if (!fields) throw new Error("SpotiDown no longer lists this track.");
  return { fields, cookies };
}

async function resolveAppleMusic(payload: string, ctx: Ctx) {
  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (ctx.isCancelled()) return null;
    try {
      if (attempt > 1) await waitBeforeRetry(ctx, "Apple Music track", attempt);
      const dd = tryParseJson(
        await scraperFetch({
          method: "POST",
          url: "https://aplmate.com/action/track",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "User-Agent": CHROME_UA,
            "X-Requested-With": "XMLHttpRequest",
            Referer: "https://aplmate.com/",
            Origin: "https://aplmate.com",
          },
          data: payload,
        }),
      );
      const link = firstLink(
        (typeof dd === "object" ? dd?.data : dd) || "",
        (href, text, a) =>
          (href.includes("/dl?token=") || !!a.classList?.contains("abutton")) &&
          !href.includes("ko-fi.com") &&
          !href.includes("premium.html") &&
          !text.includes("another song") &&
          !text.includes("cover") &&
          !href.includes("cover="),
      );
      if (link) return link.startsWith("http") ? link : "https://aplmate.com" + link;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Could not resolve Apple Music download link");
}

// SpotiDown names each track's Spotify id in its data, so SoundLoaders can look the track up
async function resolveOnSoundloaders(data: string) {
  const id = tryParseJson(atob(data))?.tid;
  if (!/^\w+$/.test(id || "")) return "";
  const res = await scrapeSpotify(`https://open.spotify.com/track/${id}`, "soundloaders", true);
  const link = res.result?.downloads?.find((d: { type: string }) => d.type === "MP3")?.url;
  return link?.startsWith("http") ? link : "";
}

async function resolveSpotidown(raw: string, ctx: Ctx) {
  const parts = raw.split("|||");
  let dataVal = parts[0] || "";
  let tokenVal = parts[1] || "";
  let baseVal = parts[2] ? decodeURIComponent(parts[2]) : "";
  let cookies = parts[3] ? decodeURIComponent(parts[3]) : "";
  const proof = parts[4] || "";

  // Older links were encoded as "payload|||cookies"
  if (dataVal.includes("=") && (!tokenVal || !tokenVal.startsWith("http"))) {
    try {
      const sp = new URLSearchParams(dataVal);
      // Plain base64 data ends in "=" too, and is not the old form
      if (sp.has("data")) {
        dataVal = sp.get("data") || "";
        if (sp.has("token")) tokenVal = sp.get("token") || "";
        if (sp.has("base")) baseVal = sp.get("base") || "";
        if (parts[1]) cookies = decodeURIComponent(parts[1]);
      }
    } catch (_) {}
  }

  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (ctx.isCancelled()) return null;
    try {
      if (attempt > 1) await waitBeforeRetry(ctx, "Spotify track", attempt);
      let fields: Record<string, string> = { data: dataVal, base: baseVal, token: tokenVal, proof };
      if (attempt > 1 || !cookies || !proof) {
        ({ fields, cookies } = await reloadSpotidownTrack(baseVal, dataVal));
      }
      const { html } = await spotidownPost("/action/track", fields, cookies);
      const link = firstLink(html, spotidownKeep);
      if (link) return link;
    } catch (err: any) {
      lastErr = err;
      if (err.blocked) break;
    }
  }
  if (ctx.isCancelled()) return null;
  const backup = await resolveOnSoundloaders(dataVal).catch(() => "");
  if (backup) return backup;
  throw lastErr || new Error("Could not resolve SpotiDown download link");
}

async function resolveSoundloaders(raw: string, ctx: Ctx) {
  const parts = raw.split("|||");
  const dataVal = parts[0];
  const tokenVal = parts[1];
  const baseVal = parts[2] ? decodeURIComponent(parts[2]) : "";
  let cookies = parts[3] ? decodeURIComponent(parts[3]) : "";

  let lastErr: unknown = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (ctx.isCancelled()) return null;
    try {
      if (attempt > 1) await waitBeforeRetry(ctx, "Spotify track", attempt);
      if (attempt > 1 || !cookies) {
        try {
          const rHome = await scraperFetch({
            url: SPOTIMATE + "/en1",
            headers: { "User-Agent": getUserAgent() },
            rawResponse: true,
          });
          let fresh = getCookiesFromHeaders(rHome.headers) || "";
          const rVerify = await scraperFetch({
            url: SPOTIMATE + "/api/userverify",
            method: "POST",
            data: "url=" + encodeURIComponent(baseVal || "https://open.spotify.com"),
            headers: {
              "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
              "User-Agent": getUserAgent(),
              Referer: SPOTIMATE + "/en1",
              Origin: SPOTIMATE,
              ...(fresh ? { Cookie: fresh } : {}),
            },
            rawResponse: true,
          });
          const vCookies = getCookiesFromHeaders(rVerify.headers);
          if (vCookies) fresh = fresh ? `${fresh}; ${vCookies}` : vCookies;
          if (fresh) cookies = fresh;
        } catch (_) {}
      }

      const mp = createMultipartBody({
        data: dataVal,
        token: tokenVal,
        track_token: tokenVal,
        ...(baseVal ? { base: baseVal } : {}),
      });
      const res = await scraperFetch(
        {
          url: SPOTIMATE + "/action/track",
          method: "POST",
          headers: {
            "Content-Type": mp.contentType,
            "User-Agent": getUserAgent(),
            Referer: SPOTIMATE + "/en1",
            Origin: SPOTIMATE,
            ...(cookies ? { Cookie: cookies } : {}),
          },
          data: mp.body,
          rawResponse: true,
        },
        "Soundloaders",
      );
      const dd = tryParseJson(res?.data ?? res);
      if (dd?.error) {
        lastErr = new Error(dd.message || "Soundloaders error");
        cookies = "";
      }
      const dlHtml = (typeof dd === "object" ? dd?.html || dd?.data : dd) || "";
      const link =
        firstLink(
          dlHtml,
          (href, text) =>
            href.startsWith("http") &&
            !href.includes("tunecable.com") &&
            !href.includes("premium") &&
            !text.includes("cover") &&
            !href.includes("scdn.co") &&
            text !== "download another song",
        ) ||
        (typeof dlHtml === "string" &&
          (dlHtml.match(/href=["'](https:\/\/(?:dl\.spotimate\.app|dl\.soundloaders\.app)[^"']+)["']/) ||
            dlHtml.match(/href=["'](https:\/\/[^"']*(?:cdnv1|\/v1\?token=)[^"']+)["']/))?.[1]);
      if (link) return link;
    } catch (err) {
      lastErr = err;
    }
  }

  // Backup: start a fresh SpotiDown session for the same track
  if (baseVal) {
    ctx.status("Connecting to Spotify backup resolver...", 35);
    try {
      const { fields, cookies: session } = await reloadSpotidownTrack(baseVal, dataVal);
      const { html } = await spotidownPost("/action/track", fields, session);
      const link = firstLink(html, (href, text) => spotidownKeep(href, text) && !href.includes("cover"));
      if (link) return link;
    } catch (fbErr) {
      console.warn("SoundLoaders fallback error:", fbErr);
    }
  }
  throw lastErr || new Error("Could not resolve Soundloaders download link");
}

// Worker and SnapSave token links: poll until the JSON names the file
async function pollFileUrl(url: string, { isCancelled, status }: Ctx) {
  const maxPolls = 20;
  for (let poll = 0; poll < maxPolls; poll++) {
    if (isCancelled()) return null;
    status(`Resolving URL... (${poll + 1}/${maxPolls})`, Math.min(90, 10 + poll * 4));
    try {
      const res = await scraperFetch({ url, rawResponse: true }, "Resolver");
      const data = tryParseJson(res?.data);
      if (data && typeof data === "object") {
        const found = data.fileUrl || data.url || data.download_url;
        if (found) return found;
      } else if (typeof data === "string") {
        const match = data.match(/"fileUrl"\s*:\s*"([^"]+)"/);
        if (match) return match[1];
      }
    } catch (err) {
      console.warn("Poll attempt failed", err);
    }
    await sleep(1500);
  }
  throw new Error("Unable to resolve download URL");
}

// Returns the direct file URL (the input itself when it needs no resolving), or null when cancelled
export async function resolveUrl(url: string, { isCancelled = () => false, onStatus }: ResolveOptions = {}) {
  if (!needsResolving(url)) return url;
  const ctx: Ctx = { isCancelled, status: (message, percent) => onStatus?.(message, percent) };
  const done = <T>(found: T) => (isCancelled() ? null : found);

  if (url.startsWith("applemusic_resolve:")) {
    ctx.status("Resolving Apple Music track...", 20);
    return done(await resolveAppleMusic(url.slice("applemusic_resolve:".length), ctx));
  }
  if (url.startsWith("spotidown_resolve:")) {
    ctx.status("Resolving Spotify track...", 20);
    return done(await resolveSpotidown(url.slice("spotidown_resolve:".length), ctx));
  }
  if (url.startsWith("soundloaders_resolve:")) {
    ctx.status("Resolving Spotify track...", 20);
    return done(await resolveSoundloaders(url.slice("soundloaders_resolve:".length), ctx));
  }
  if (url.startsWith("youtube_resolve:") || url.startsWith("ytmp3gg_resolve:")) {
    const [ytId, format = "mp3", quality = "128", server] = url.slice(url.indexOf(":") + 1).split("|||");
    ctx.status("Converting...", 15);
    const opts: ConvertOptions = {
      isCancelled,
      onStatus: (n, max) => ctx.status(`Converting... (${n}/${max})`, Math.min(90, 20 + n * 2)),
    };
    const found =
      server === "mobi"
        ? (await convertWithYtmp3(ytId, format, opts)) ||
          (await convertWithConvert1s(ytId, format, format === "mp4" ? "720p" : "", opts))?.url
        : await resolveYouTubeDownload(ytId, format, quality, opts);
    if (isCancelled()) return null;
    if (!found) throw new Error("Failed to convert YouTube track. All download servers were unreachable.");
    return found;
  }
  if (url.startsWith("snapsave_render:")) {
    ctx.status("Rendering...", 10);
    return done(
      await resolveSnapSaveRender(url.slice("snapsave_render:".length), {
        isCancelled,
        onStatus: (pct) => ctx.status(`Rendering... ${pct}%`, Math.min(90, 10 + Math.round(pct * 0.8))),
      }),
    );
  }
  return pollFileUrl(url, ctx);
}
