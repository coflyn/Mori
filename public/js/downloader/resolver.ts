// resolver.js — async token and worker link resolution
import { translations } from "../i18n/index.ts";
import { currentLang } from "../modules/core.ts";
import { resolveUrl } from "../scrapers/index.ts";

// Same test as needsResolving in src-scrapers/resolver.ts, but usable before the bundle loads
export function needsAsyncResolving(url: string) {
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

export async function resolveDownloadUrl({
  url,
  btn,
  updateProgress,
  checkCancelled,
}: {
  url: string;
  btn: HTMLElement | null;
  updateProgress: (pct: number, statusText?: string) => void;
  checkCancelled: () => boolean;
}): Promise<{ cancelled: true; url?: undefined } | { url: string; cancelled: false }> {
  if (btn) {
    btn.innerHTML = `<div>${translations[currentLang]?.["btn-processing"] || "Processing..."}</div>`;
  }
  const resolved = await resolveUrl(url, {
    isCancelled: checkCancelled,
    onStatus: (message, percent) => updateProgress(percent, message),
  });
  if (resolved === null || checkCancelled()) return { cancelled: true };
  return { url: resolved, cancelled: false };
}
