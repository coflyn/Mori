import {
  scraperFetch,
  parseJsonResponse,
  createScraperResult,
} from "./httpHelper.js";

const MOBILE_SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";

function extractWeiboTvOid(rawUrl: string) {
  try {
    const u = new URL(rawUrl.trim());
    const match = u.pathname.match(/\/(?:tv\/show|show)\/(\d+:\d+)/);
    return match ? match[1] : null;
  } catch (_) {
    return null;
  }
}

function normalizeWeiboMediaUrl(raw: string) {
  if (!raw || typeof raw !== "string") return "";
  if (raw.startsWith("//")) return "https:" + raw;
  return raw.replace(/^http:\/\//i, "https://");
}

function extractWeiboId(rawUrl: string) {
  try {
    const u = new URL(rawUrl.trim());
    const parts = u.pathname.split("/").filter(Boolean);
    // m.weibo.cn/detail/<id> or m.weibo.cn/status/<id>
    if (
      (parts[0] === "detail" || parts[0] === "status") &&
      parts[1]
    ) {
      return parts[1];
    }
    // weibo.com/<uid>/<bid>
    if (parts.length >= 2 && /^\d+$/.test(parts[0])) {
      return parts[1];
    }
    return parts[parts.length - 1] || null;
  } catch (_) {
    return null;
  }
}

function stripHtml(html: string) {
  return String(html || "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export async function scrapeWeibo(url: string) {
  let currentStatus = null;
  try {
    if (!url || typeof url !== "string") {
      throw new Error("Invalid Weibo URL.");
    }

    const tvOid = extractWeiboTvOid(url);
    if (tvOid) {
      const tvJson = parseJsonResponse(
        await scraperFetch(
          {
            url: `https://h5.video.weibo.com/api/component?page=${encodeURIComponent(`/show/${tvOid}`)}`,
            method: "POST",
            headers: {
              "User-Agent": MOBILE_SAFARI_UA,
              Accept: "application/json, text/plain, */*",
              "Content-Type": "application/x-www-form-urlencoded",
              Referer: `https://h5.video.weibo.com/show/${tvOid}`,
              Origin: "https://h5.video.weibo.com",
            },
            data: `data=${encodeURIComponent(JSON.stringify({ Component_Play_Playinfo: { oid: tvOid } }))}`,
          },
          "Weibo TV",
        ),
        "Weibo TV",
      );
      const playInfo = tvJson?.data?.Component_Play_Playinfo;
      if (!playInfo) {
        throw new Error("Weibo TV video requires login or is unavailable.");
      }

      const thumbnail = normalizeWeiboMediaUrl(playInfo.cover_image || "");
      const downloads = [];
      const seen = new Set();
      if (playInfo.urls && typeof playInfo.urls === "object") {
        for (const [label, rawStreamUrl] of Object.entries<string>(playInfo.urls)) {
          const streamUrl = normalizeWeiboMediaUrl(rawStreamUrl);
          if (streamUrl && !seen.has(streamUrl)) {
            seen.add(streamUrl);
            downloads.push({
              type: "MP4",
              quality: label,
              url: streamUrl,
              thumbnail,
              headers: { Referer: "https://weibo.com/" },
            });
          }
        }
      }
      if (downloads.length === 0) {
        throw new Error("No video stream found for this Weibo TV link.");
      }

      return createScraperResult(true, {
        title: stripHtml(playInfo.title) || "Weibo TV Video",
        author: playInfo.author || playInfo.nickname || "Weibo",
        thumbnail,
        type: "video",
        downloads,
        sourceUrl: url,
      });
    }

    const postId = extractWeiboId(url);
    if (!postId) {
      throw new Error("Could not extract Weibo post ID from URL.");
    }

    let status = null;
    try {
      const json = parseJsonResponse(
        await scraperFetch(
          {
            url: `https://m.weibo.cn/statuses/show?id=${encodeURIComponent(postId)}`,
            headers: {
              "User-Agent": MOBILE_SAFARI_UA,
              Referer: "https://m.weibo.cn/",
              "X-Requested-With": "XMLHttpRequest",
            },
          },
          "Weibo",
        ),
        "Weibo",
      );
      if (json && json.ok === 1 && json.data) {
        status = json.data;
      } else if (json && json.msg) {
        throw new Error(json.msg);
      }
    } catch (e) {
      // Fallback: parse $render_data from m.weibo.cn/detail/<id>
      const res = await scraperFetch(
        {
          url: `https://m.weibo.cn/detail/${encodeURIComponent(postId)}`,
          headers: {
            "User-Agent": MOBILE_SAFARI_UA,
            Referer: "https://m.weibo.cn/",
          },
          rawResponse: true,
        },
        "Weibo",
      );
      currentStatus = res.status;
      const html = typeof res.data === "string" ? res.data : "";
      const match = html.match(/var\s+\$render_data\s*=\s*(\[[\s\S]*?\])\[0\]/);
      if (match && match[1]) {
        const parsed = JSON.parse(match[1]);
        status = parsed?.[0]?.status || null;
      }
      if (!status) throw e;
    }

    if (!status) {
      throw new Error("Could not fetch Weibo post data.");
    }

    const mediaSource =
      status.page_info || status.pics?.length
        ? status
        : status.retweeted_status || status;

    const downloads = [];
    const seen = new Set();
    let thumbnail = "";

    const pageInfo = mediaSource.page_info;
    if (pageInfo && (pageInfo.media_info || pageInfo.urls)) {
      const mi = pageInfo.media_info || {};
      const urls = pageInfo.urls || {};
      thumbnail =
        pageInfo.page_pic?.url ||
        (typeof pageInfo.page_pic === "string" ? pageInfo.page_pic : "") ||
        "";

      const candidates = [
        { url: urls.mp4_720p_mp4 || mi.mp4_720p_mp4, quality: "720p" },
        { url: mi.mp4_hd_url || urls.mp4_hd_mp4, quality: "HD" },
        { url: mi.stream_url_hd, quality: "HD Stream" },
        { url: mi.mp4_sd_url || urls.mp4_ld_mp4, quality: "SD" },
        { url: mi.stream_url, quality: "Stream" },
      ];

      for (const c of candidates) {
        if (c.url && !seen.has(c.url)) {
          seen.add(c.url);
          downloads.push({
            type: "MP4",
            quality: c.quality,
            url: c.url,
            thumbnail,
            headers: { Referer: "https://weibo.com/" },
          });
        }
      }
    }

    if (Array.isArray(mediaSource.pics)) {
      for (const pic of mediaSource.pics) {
        const rawPicUrl = pic.large?.url || pic.url;
        const picUrl = rawPicUrl
          ? rawPicUrl.replace(/^http:\/\//i, "https://")
          : "";
        const thumbUrl = (pic.url || picUrl).replace(/^http:\/\//i, "https://");
        if (picUrl && !seen.has(picUrl)) {
          seen.add(picUrl);
          if (!thumbnail) thumbnail = thumbUrl;
          downloads.push({
            type: "PHOTO",
            url: picUrl,
            thumbnail: thumbUrl,
            headers: { Referer: "https://weibo.com/" },
          });
        }
      }
    }

    if (downloads.length === 0) {
      throw new Error("No video or photo found in this Weibo post.");
    }

    const title =
      stripHtml(status.text) ||
      pageInfo?.content2 ||
      pageInfo?.title ||
      "Weibo Post";
    const author = status.user?.screen_name || "Weibo";
    const hasVideo = downloads.some((d) => d.type === "MP4");

    return createScraperResult(true, {
      title,
      author,
      thumbnail,
      type: hasVideo ? "video" : "image",
      downloads,
      sourceUrl: url,
    });
  } catch (err: any) {
    return createScraperResult(
      false,
      err.message || "Failed to resolve Weibo post.",
      currentStatus,
    );
  }
}
