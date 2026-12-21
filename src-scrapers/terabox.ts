import { CHROME_DESKTOP_UA } from "@mori/utils";
import { scraperFetch, createScraperResult } from "./httpHelper.js";

function extractCleanUrl(text: unknown) {
  if (!text || typeof text !== "string") return "";
  const match = text.match(/https?:\/\/[^\s]+/i);
  let clean = match ? match[0] : text.trim();
  if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
    clean = "https://" + clean;
  }
  return clean;
}

export async function scrapeTeraBox(url: string) {
  let currentStatus = null;
  try {
    if (!url || typeof url !== "string") throw new Error("Invalid URL.");
    const cleanUrl = extractCleanUrl(url);

    const apiUrl = "https://sechno.com/api/terabox";
    const res = await scraperFetch(
      {
        url: apiUrl,
        method: "POST",
        data: { url: cleanUrl },
        headers: {
          "Content-Type": "application/json",
          "User-Agent": CHROME_DESKTOP_UA,
          Referer: "https://sechno.com/tools/terabox-downloader",
        },
      },
      "TeraBox (Sechno)",
    );

    const data = res;
    if (!data || !data.success) {
      const errMsg = data?.error || "";
      if (errMsg.includes("105")) {
        throw new Error(
          "The TeraBox link is invalid, expired, or deleted (errno 105).",
        );
      }
      throw new Error(errMsg || "Failed to resolve TeraBox link via Sechno.");
    }

    const files = Array.isArray(data.files) ? data.files : [];
    if (files.length === 0) {
      throw new Error("No files found in TeraBox share.");
    }

    const validFiles = files.filter(
      (f: any) => !f.isDir && (f.downloadUrl || f.streamUrl),
    );
    if (validFiles.length === 0) {
      throw new Error("No downloadable files found in TeraBox share.");
    }

    const downloads = [];
    const isMultiFile = validFiles.length > 1;
    let title = data.title || "TeraBox Shared Files";

    if (!isMultiFile) {
      const f = validFiles[0];
      if (f.filename) title = f.filename;

      const fThumb =
        f.thumbUrl ||
        f.thumbnail ||
        f.thumbs?.url3 ||
        f.thumbs?.url2 ||
        f.thumbs?.url1 ||
        (/\.(jpe?g|png|webp|gif)/i.test(f.filename || "") ? f.downloadUrl : "");

      if (f.downloadUrl) {
        downloads.push({
          type: "file",
          filename: f.filename,
          size: f.sizeFormatted || (f.size ? `${f.size} B` : ""),
          quality: f.sizeFormatted
            ? `Direct Download (${f.sizeFormatted})`
            : "Direct Download",
          url: f.downloadUrl,
          thumbnail: fThumb || "",
        });
      }

      if (f.streamUrl) {
        downloads.push({
          type: "video",
          filename: f.filename,
          size: f.sizeFormatted || (f.size ? `${f.size} B` : ""),
          quality: "Fast Stream (m3u8)",
          url: f.streamUrl,
          thumbnail: fThumb || "",
        });
      }
    } else {
      validFiles.forEach((f: any, idx: number) => {
        const prefix = `${(idx + 1).toString().padStart(String(validFiles.length).length, "0")}. `;
        const fileLabel = `${prefix}${f.filename || `File_${idx + 1}`}`;
        const fThumb =
          f.thumbUrl ||
          f.thumbnail ||
          f.thumbs?.url3 ||
          f.thumbs?.url2 ||
          f.thumbs?.url1 ||
          (/\.(jpe?g|png|webp|gif)/i.test(f.filename || "") ? f.downloadUrl : "");

        if (f.downloadUrl) {
          downloads.push({
            type: fileLabel,
            filename: f.filename,
            size: f.sizeFormatted || (f.size ? `${f.size} B` : ""),
            quality: f.sizeFormatted || "Direct Download",
            url: f.downloadUrl,
            thumbnail: fThumb || "",
          });
        } else if (f.streamUrl) {
          downloads.push({
            type: fileLabel,
            filename: f.filename,
            size: f.sizeFormatted || (f.size ? `${f.size} B` : ""),
            quality: "Stream",
            url: f.streamUrl,
            thumbnail: fThumb || "",
          });
        }
      });
    }

    const firstThumb =
      validFiles.find(
        (f: any) =>
          f.thumbUrl ||
          f.thumbnail ||
          f.thumbs?.url3 ||
          f.thumbs?.url2 ||
          f.thumbs?.url1,
      )?.thumbUrl ||
      validFiles.find((f: any) => f.thumbnail)?.thumbnail ||
      validFiles.find((f: any) => /\.(jpe?g|png|webp|gif)/i.test(f.filename || ""))
        ?.downloadUrl ||
      "";

    return createScraperResult(true, {
      title,
      thumbnail: firstThumb,
      totalFiles: validFiles.length,
      downloads,
      sourceUrl: url,
    });
  } catch (error: any) {
    return createScraperResult(false, error.message, currentStatus);
  }
}
