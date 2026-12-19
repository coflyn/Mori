import {
  CHROME_UA,
  getCookiesFromHeaders,
} from "@mori/utils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";

function createMultipartBody(fields: Record<string, string>) {
  const boundary =
    "----WebKitFormBoundary" + Math.random().toString(36).substring(2);
  let body = "";
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && v !== null) {
      body += `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`;
    }
  }
  body += `--${boundary}--\r\n`;
  return {
    body,
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

function decodeHtmlAttr(str: string) {
  return String(str || "")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&#39;|&#x27;/gi, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

async function scrapeBandcampDirect(url: string, headers: Record<string, string>) {
  try {
    const res = await scraperFetch(
      { url, headers, rawResponse: true },
      "Bandcamp Direct",
    );
    const html = typeof res?.data === "string" ? res.data : "";
    const match =
      html.match(/data-tralbum="([^"]+)"/i) ||
      html.match(/data-tralbum='([^']+)'/i);
    if (!match || !match[1]) return null;

    const tralbum = JSON.parse(decodeHtmlAttr(match[1]));
    const tracks = Array.isArray(tralbum.trackinfo) ? tralbum.trackinfo : [];
    const playable = tracks.filter(
      (t: any) => t?.file && typeof t.file === "object" && Object.values(t.file).some(Boolean),
    );
    if (playable.length === 0) return null;

    const isAlbum = playable.length > 1 || tralbum.item_type === "album";
    const thumbnail = tralbum.art_id
      ? `https://f4.bcbits.com/img/a${tralbum.art_id}_10.jpg`
      : "";
    const downloads = playable.map((t: any, i: number) => {
      const streamUrl = t.file["mp3-128"] || Object.values(t.file).find(Boolean);
      const prefix = isAlbum
        ? `${(i + 1).toString().padStart(String(playable.length).length, "0")}. `
        : "";
      return {
        type: `${prefix}${t.title || `Track ${i + 1}`} [MP3]`,
        url: streamUrl.startsWith("//") ? `https:${streamUrl}` : streamUrl,
      };
    });

    return createScraperResult(true, {
      title: tralbum.current?.title || playable[0]?.title || "Bandcamp Audio",
      author: tralbum.artist || undefined,
      thumbnail,
      downloads,
      sourceUrl: url,
    });
  } catch (e) {
    console.warn("[Bandcamp Direct] Failed:", e);
    return null;
  }
}

export async function scrapeBandcamp(url: string) {
  let currentStatus = null;
  try {
    const headers = {
      "User-Agent": CHROME_UA,
      Accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
    };

    const directResult = await scrapeBandcampDirect(url, headers);
    if (directResult) return directResult;

    const r1 = await scraperFetch(
      {
        url: "https://bandcampdownloader.app/",
        headers,
        rawResponse: true,
      },
      "Bandcamp Main",
    );
    currentStatus = r1.status;
    let cookies = getCookiesFromHeaders(r1.headers) || "";

    let hiddenName = "";
    let hiddenValue = "";
    const html1 = typeof r1.data === "string" ? r1.data : "";
    const hiddenMatch =
      html1.match(/<input\s+name="(_[^"]+)"\s+type="hidden"\s+value="([^"]+)"/i) ||
      html1.match(/<input\s+type="hidden"\s+name="(_[^"]+)"\s+value="([^"]+)"/i) ||
      html1.match(/<input\s+name="([^"]+)"\s+type="hidden"\s+value="([a-f0-9]{32})"/i);

    if (hiddenMatch) {
      hiddenName = hiddenMatch[1];
      hiddenValue = hiddenMatch[2];
    }

    const payload: Record<string, string> = { url, lang: "en" };
    if (hiddenName && hiddenValue) {
      payload[hiddenName] = hiddenValue;
    }

    const actMp = createMultipartBody(payload);

    const r2Data = await scraperFetch(
      {
        url: "https://bandcampdownloader.app/action",
        method: "POST",
        data: actMp.body,
        headers: {
          ...headers,
          "Content-Type": actMp.contentType,
          Referer: "https://bandcampdownloader.app/",
          Origin: "https://bandcampdownloader.app",
          Cookie: cookies,
        },
      },
      "Bandcamp Action",
    );

    if (r2Data.error)
      throw new Error(r2Data.message || "Failed to process URL.");
    if (!r2Data.success || !r2Data.html)
      throw new Error("No tracks found. Please check the URL.");

    const parser = new DOMParser();
    const doc2 = parser.parseFromString(r2Data.html, "text/html");
    const trackForms = doc2.querySelectorAll('form[name="submitapurl"]');
    if (trackForms.length === 0) throw new Error("No tracks found.");

    const firstDataB64 =
      trackForms[0].querySelector<HTMLInputElement>('input[name="data"]')?.value;
    let firstMeta: any = {};
    if (firstDataB64) {
      try {
        firstMeta = JSON.parse(atob(firstDataB64));
      } catch (_) {}
    }

    const downloads = [];
    const isAlbum = trackForms.length > 1;

    for (let i = 0; i < trackForms.length; i++) {
      const form = trackForms[i];
      const formFields: Record<string, string> = {};
      form.querySelectorAll("input").forEach((inp) => {
        const name = inp.getAttribute("name");
        const val = inp.getAttribute("value");
        if (name) formFields[name] = val || "";
      });

      if (hiddenName && hiddenValue) {
        formFields[hiddenName] = hiddenValue;
      }

      let trackMeta: any = {};
      if (formFields.data) {
        try {
          trackMeta = JSON.parse(atob(formFields.data));
        } catch (_) {}
      }

      const trackMp = createMultipartBody({
        ...formFields,
        type: "320",
      });

      let trackAdded = false;
      try {
        const r3Data = await scraperFetch(
          {
            url: "https://bandcampdownloader.app/action/track",
            method: "POST",
            data: trackMp.body,
            headers: {
              ...headers,
              "Content-Type": trackMp.contentType,
              Referer: "https://bandcampdownloader.app/",
              Origin: "https://bandcampdownloader.app",
              Cookie: cookies,
            },
          },
          "Bandcamp Track",
        );

        if (r3Data && !r3Data.error) {
          const trackHtml =
            (typeof r3Data === "object" ? r3Data.data : r3Data) || "";
          const doc3 = parser.parseFromString(trackHtml, "text/html");
          doc3.querySelectorAll("a.abutton, a").forEach((a) => {
            const href = a.getAttribute("href");
            const label = a.textContent.trim();
            if (
              href &&
              href.includes("/dl?token=") &&
              !label.toLowerCase().includes("another song")
            ) {
              const prefix = isAlbum
                ? `${(i + 1).toString().padStart(String(trackForms.length).length, "0")}. `
                : "";
              downloads.push({
                type: `${prefix}${label}`,
                url: href.startsWith("http")
                  ? href
                  : `https://bandcampdownloader.app${href}`,
              });
              trackAdded = true;
            }
          });
        }
      } catch (e) {
        console.warn("Bandcamp action/track error:", e);
      }

      // Fallback to direct stream from data payload if action/track fails
      if (!trackAdded && trackMeta.url) {
        const prefix = isAlbum
          ? `${(i + 1).toString().padStart(String(trackForms.length).length, "0")}. `
          : "";
        downloads.push({
          type: `${prefix}${trackMeta.name || "Track"} [MP3]`,
          url: trackMeta.url,
        });
      }
    }

    if (downloads.length === 0) throw new Error("Download links not found.");

    return createScraperResult(true, {
      title: isAlbum
        ? firstMeta.album || firstMeta.name || "Bandcamp Album"
        : firstMeta.name || "Bandcamp Track",
      thumbnail: firstMeta.cover || "",
      downloads,
      sourceUrl: url,
    });
  } catch (err: any) {
    return createScraperResult(false, err.message, currentStatus);
  }
}
