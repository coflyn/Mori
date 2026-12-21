import { scraperFetch } from "../scrapers/index.ts";
import { cleanDownloadUrl, buildDownloadHeaders } from "./headers.ts";

export function formatBytes(bytes: number) {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

// Below 100 so it never jumps back when saving starts; unknown totals use a curve that does not stall
export function progressPercent(bytes: number, contentLength: number) {
  if (contentLength > 0) return Math.min(99, Math.floor((bytes / contentLength) * 100));
  if (bytes <= 0) return 0;
  const mb = bytes / (1024 * 1024);
  return Math.min(94, Math.round(15 + 79 * (mb / (mb + 80))));
}

// HEAD only: hosts that refuse HEAD show no size; a Range probe could pull a whole file from hosts that ignore Range.
export async function getRemoteSizeLabel(
  url: string,
  sourceUrl: string | null | undefined,
  headers?: Record<string, string> | null,
) {
  if (!/^https?:\/\//i.test(url || "")) return "";
  try {
    const clean = cleanDownloadUrl(url);
    const res = await scraperFetch(
      {
        url: clean,
        method: "HEAD",
        headers: buildDownloadHeaders(clean, sourceUrl, url, headers),
        rawResponse: true,
      },
      "Size",
    );
    const h = Object.fromEntries(
      Object.entries<string>(res.headers || {}).map(([k, v]): [string, string] => [k.toLowerCase(), v]),
    );
    const len = Number(h["content-length"]);
    // A page or API reply is not the media file (link still needs resolving)
    if (res.status >= 400 || /text\/|json/i.test(h["content-type"] || "")) return "";
    return len > 0 ? formatBytes(len) : "";
  } catch {
    return "";
  }
}
