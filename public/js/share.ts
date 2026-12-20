// share.js — Quick Download Share Overlay Handler
import {
  scrapeTikTok,
  scrapeInstagram,
  scrapeYouTube,
  scrapeTwitter,
  scrapeSpotify,
  scrapePinterest,
  scrapeAppleMusic,
  scrapeFacebook,
  scrapeRedNote,
  scrapeDouyin,
  scrapeBilibili,
  scrapeThreads,
  scrapeBandcamp,
  scrapePixiv,
  scrapeReddit,
  scrapeTeraBox,
  scrapeSoundCloud,
  scrapeWeibo,
  resolveUrl,
} from "./scrapers/index.ts";
import { cleanUrl } from "./utils/urlUtils.ts";
import { getRemoteSizeLabel } from "./downloader/size.ts";
import { getUserAgent, normalizePathInput } from "./utils/index.ts";
import { detectPlatformFolder } from "./downloader/filename.ts";
import { detectPlatform } from "./utils/platform.ts";
import { translations, getInitialLanguage, t } from "./i18n/index.ts";
import { safeSetHistory } from "./modules/history.ts";
import { generateFileName, sanitizeTitle } from "./downloader/filename.ts";

type Strings = Record<string, string>;
type ServerOption = { id: string; name: string; sub: string };
type Download = { url: string; type?: string; quality?: string; headers?: Record<string, string> };
type ScrapeResult = { title?: string; thumbnail?: string; sourceUrl?: string; downloads?: Download[] };

let currentLang = getInitialLanguage();
let lang: Strings = (translations as unknown as Record<string, Strings>)[currentLang] || (translations.en as unknown as Strings);

function applyShareLanguage() {
  currentLang = getInitialLanguage();
  lang = (translations as unknown as Record<string, Strings>)[currentLang] || (translations.en as unknown as Strings);
  document.documentElement.lang = currentLang;
  document.documentElement.setAttribute(
    "dir",
    currentLang === "ar" || currentLang === "ckb" ? "rtl" : "ltr",
  );

  const fallback: Strings = (translations.en as unknown as Strings) || {};
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n")!;
    const val = lang?.[key] ?? fallback[key];
    if (val !== undefined) {
      el.textContent = val;
    }
  });
}

const platformBadge = document.getElementById("platformBadge")!;
const urlPreview = document.getElementById("urlPreview")!;
const serverSection = document.getElementById("serverSection")!;
const serverPills = document.getElementById("serverPills")!;
const statusSection = document.getElementById("statusSection")!;
const statusText = document.getElementById("statusText")!;
const errorSection = document.getElementById("errorSection")!;
const errorText = document.getElementById("errorText")!;
const downloadListSection = document.getElementById("downloadListSection")!;
const downloadList = document.getElementById("downloadList")!;
const analyzeBtn = document.getElementById("analyzeBtn") as HTMLButtonElement;

let targetUrl = "";
let selectedServer: string | null = null;
let currentPlatform: string | null = null;
let activeResult: ScrapeResult | null = null;
let isAnalyzing = false;
let analyzeCancelled = false;
let statusTimer: ReturnType<typeof setInterval> | null = null;

const SERVERS: Record<string, ServerOption[]> = {
  tiktok: [
    { id: "tiktokio", name: "Server 1", sub: "TikTokIO (HD / MP3)" },
    {
      id: "tikdownloader",
      name: "Server 2",
      sub: "TikDownloader (1080p / 720p / MP3)",
    },
  ],
  instagram: [
    { id: "indown", name: "Server 1", sub: "InDown (Reels / Posts)" },
    {
      id: "savevid",
      name: "Server 2",
      sub: "FastDL (Reels, Posts & Photos)",
    },
  ],
  youtube: [
    { id: "gg", name: "Server 1", sub: "YTMP3.gg (1080p / MP3)" },
    { id: "mobi", name: "Server 2", sub: "YTMP3.mobi (Fast MP4/MP3)" },
  ],
  twitter: [
    { id: "tvd", name: "Server 1", sub: "TVD (Full HD 1080p / 720p)" },
    {
      id: "savetwt",
      name: "Server 2",
      sub: "SaveTWT (HD MP4 / All Resolutions)",
    },
  ],
  spotify: [
    { id: "spotidown", name: "Server 1", sub: "SpotiDown (Album / Track)" },
    { id: "soundloaders", name: "Server 2", sub: "SoundLoaders (Track)" },
  ],
};

function initUI() {
  applyShareLanguage();

  const theme = localStorage.getItem("mori_theme") || "dark";
  if (theme === "light") document.body.classList.add("light-theme");
  else document.body.classList.remove("light-theme");

  const font = localStorage.getItem("mori_font") || "display";
  document.body.classList.remove(
    "font-default",
    "font-jakarta",
    "font-serif",
    "font-mono",
    "font-display",
  );
  document.body.classList.add(`font-${font}`);

  targetUrl = window.__MORI_SHARE_URL || "";
  if (!targetUrl) return;

  urlPreview.textContent = targetUrl;
  currentPlatform = detectPlatform(targetUrl);
  platformBadge.textContent = currentPlatform.toUpperCase();

  const preferServer = localStorage.getItem("mori_prefer_server") || "ask";
  if (SERVERS[currentPlatform]) {
    const list = SERVERS[currentPlatform];
    selectedServer = preferServer === "server2" ? list[1].id : list[0].id;
    renderServerPills(list);
    serverSection.style.display = "block";
  } else {
    serverSection.style.display = "none";
  }

  if (preferServer === "server1" || preferServer === "server2") {
    window.startAnalyze!();
  }
}

function renderServerPills(list: ServerOption[]) {
  serverPills.innerHTML = "";
  list.forEach((srv) => {
    const btn = document.createElement("button");
    btn.className = `server-pill ${srv.id === selectedServer ? "active" : ""}`;
    const serverName = srv.name.replace(
      "Server",
      lang["label-server"] || "Server",
    );
    btn.innerHTML = `<div class="pill-name">${serverName}</div><div class="pill-sub">${srv.sub}</div>`;
    btn.onclick = () => {
      selectedServer = srv.id;
      document
        .querySelectorAll(".server-pill")
        .forEach((el) => el.classList.remove("active"));
      btn.classList.add("active");
    };
    serverPills.appendChild(btn);
  });
}

window.dismissPanel = function () {
  if (window.MoriShareBridge?.dismiss) window.MoriShareBridge.dismiss();
};

window.cancelOrDismiss = function () {
  if (isAnalyzing) {
    analyzeCancelled = true;
  } else {
    window.dismissPanel!();
  }
};

window.showToast = function (msg) {
  if (window.MoriShareBridge?.showToast) {
    window.MoriShareBridge.showToast(msg);
  } else {
    const toast = document.getElementById("toast");
    if (toast) {
      toast.textContent = msg;
      toast.classList.add("show");
      setTimeout(() => toast.classList.remove("show"), 2000);
    }
  }
};

window.startAnalyze = async function () {
  if (isAnalyzing) return;
  isAnalyzing = true;
  analyzeCancelled = false;

  const cancelBtn = document.getElementById("cancelBtn");
  const analyzingLabel = lang["loader-analyzing"] || "Analyzing link...";
  if (analyzeBtn) {
    analyzeBtn.disabled = true;
    analyzeBtn.innerHTML = `<span class="btn-spinner"></span><span>${analyzingLabel}</span>`;
  }
  // Repurpose cancel btn as stop-analyze
  if (cancelBtn) {
    cancelBtn.textContent = lang["btn-stop"] || "Stop";
    cancelBtn.removeAttribute("data-i18n");
  }

  errorSection.style.display = "none";
  downloadListSection.style.display = "none";
  serverSection.style.display = "none";
  statusSection.style.display = "block";

  const phrases = (lang["loader-phrases"] as unknown as string[]) || [analyzingLabel];
  let phraseIdx = 0;
  statusText.textContent = phrases[0];

  if (statusTimer) clearInterval(statusTimer);
  statusTimer = setInterval(() => {
    phraseIdx = (phraseIdx + 1) % phrases.length;
    statusText.textContent = phrases[phraseIdx];
  }, 1800);

  try {
    let data = null;
    if (currentPlatform === "tiktok") {
      data = await scrapeTikTok(targetUrl, selectedServer);
    } else if (currentPlatform === "instagram") {
      data = await scrapeInstagram(targetUrl, selectedServer);
    } else if (currentPlatform === "youtube") {
      data = await scrapeYouTube(targetUrl, selectedServer);
    } else if (currentPlatform === "twitter") {
      data = await scrapeTwitter(targetUrl, selectedServer);
    } else if (currentPlatform === "spotify") {
      data = await scrapeSpotify(targetUrl, selectedServer);
    } else if (currentPlatform === "pinterest") {
      data = await scrapePinterest(targetUrl);
    } else if (currentPlatform === "applemusic") {
      data = await scrapeAppleMusic(targetUrl);
    } else if (currentPlatform === "facebook") {
      data = await scrapeFacebook(targetUrl);
    } else if (currentPlatform === "rednote") {
      data = await scrapeRedNote(targetUrl);
    } else if (currentPlatform === "douyin") {
      data = await scrapeDouyin(targetUrl);
    } else if (currentPlatform === "bilibili") {
      data = await scrapeBilibili(targetUrl);
    } else if (currentPlatform === "threads") {
      data = await scrapeThreads(targetUrl);
    } else if (currentPlatform === "bandcamp") {
      data = await scrapeBandcamp(targetUrl);
    } else if (currentPlatform === "pixiv") {
      data = await scrapePixiv(targetUrl);
    } else if (currentPlatform === "reddit") {
      data = await scrapeReddit(targetUrl);
    } else if (currentPlatform === "terabox") {
      data = await scrapeTeraBox(targetUrl);
    } else if (currentPlatform === "soundcloud") {
      data = await scrapeSoundCloud(targetUrl);
    } else if (currentPlatform === "weibo") {
      data = await scrapeWeibo(targetUrl);
    } else {
      data = {
        status: false,
        message: lang["share-err-unsupported"] || "Unsupported platform link.",
      };
    }

    statusSection.style.display = "none";

    // Silently discard result if user cancelled during scrape
    if (analyzeCancelled) return;

    if (data && data.status) {
      activeResult = data.result;
      saveHistory(activeResult!, targetUrl);
      renderDownloadList(activeResult!);
    } else {
      showError(
        data?.message || lang["share-err-failed"] || "Failed to parse link.",
      );
    }
  } catch (err) {
    if (!analyzeCancelled) {
      statusSection.style.display = "none";
      showError(
        (err as Error).message ||
          lang["share-err-error"] ||
          "An error occurred during analysis.",
      );
    }
  } finally {
    if (statusTimer) {
      clearInterval(statusTimer);
      statusTimer = null;
    }
    isAnalyzing = false;
    if (analyzeBtn) {
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = lang["btn-analyze"] || "Analyze";
    }
    // Restore cancel btn to dismiss
    if (cancelBtn) {
      cancelBtn.textContent = lang["btn-cancel"] || "Cancel";
      cancelBtn.setAttribute("data-i18n", "btn-cancel");
    }
    if (analyzeCancelled) {
      statusSection.style.display = "none";
      // Show server section again so user can retry
      if (SERVERS[currentPlatform!]) serverSection.style.display = "block";
    }
  }
};

function showError(msg: string) {
  errorText.textContent = msg;
  errorSection.style.display = "block";
  if (SERVERS[currentPlatform!]) {
    serverSection.style.display = "block";
  }
}

function renderDownloadList(result: ScrapeResult) {
  downloadList.innerHTML = "";
  const downloads = result.downloads || [];
  if (downloads.length === 0) {
    showError(lang["share-err-no-links"] || "No download links found.");
    return;
  }

  const optionLabel = lang["label-option"] || "Option";
  const downloadBadgeText = (
    lang["label-download"] || "Download"
  ).toUpperCase();

  downloads.forEach((dl, idx) => {
    const btn = document.createElement("button");
    btn.className = "dl-item-btn";
    btn.id = `dl_btn_${idx}`;
    let cleanType = (dl.type || "")
      .replace(/\s*\[(MP3|MP4|JPG|PNG|WEBP|Cover|Audio|Video)\]/gi, "")
      .trim();
    let label = cleanType || lang["label-download"] || "Download";
    if (dl.quality && !label.toLowerCase().includes(dl.quality.toLowerCase())) {
      label += ` - ${dl.quality}`;
    }

    btn.innerHTML = `
      <div style="text-align: left; flex: 1; min-width: 0; padding-right: 12px;">
        <div style="font-weight:600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${optionLabel} ${idx + 1}</div>
        <div class="dl-type" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"></div>
      </div>
      <div class="dl-badge" style="flex-shrink: 0;">${downloadBadgeText}</div>
    `;
    // label comes from scraper output (dl.type / dl.quality): never parse it as HTML
    btn.querySelector(".dl-type")!.textContent = label;
    // Few options only: one HEAD request per link (#52)
    if (downloads.length <= 10) {
      getRemoteSizeLabel(dl.url, result.sourceUrl, dl.headers).then((size) => {
        if (size) btn.querySelector(".dl-type")!.textContent += ` · ${size}`;
      });
    }

    btn.onclick = () => triggerDownload(dl, result.title || "Mori_Media", idx);
    downloadList.appendChild(btn);
  });

  downloadListSection.style.display = "block";
  analyzeBtn.style.display = "none";
}

async function triggerDownload(dlItem: Download, title: string, idx: number) {
  const btn = document.getElementById(`dl_btn_${idx}`);
  if (btn) {
    btn.classList.add("downloading");
    const badge = btn.querySelector(".dl-badge");
    if (badge) badge.textContent = lang["label-saving"] || "Saving...";
  }

  const filename = generateFilename(title, dlItem.type, idx);
  const folder = getShareFolder(/mp3|audio|128k|48k|m4a|wav|flac/i.test(dlItem.type || ""));

  let finalUrl;
  try {
    finalUrl = (await resolveUrl(dlItem.url))!;
  } catch (err) {
    if (window.onDownloadFailed) {
      window.onDownloadFailed(
        filename,
        (err as Error).message || t("err-resolve-download"),
      );
    }
    return;
  }

  if (window.MoriShareBridge?.downloadFile) {
    let dlHeaders: Record<string, string> = {
      Referer: targetUrl,
      "User-Agent": getUserAgent(),
    };
    if (finalUrl.includes("spotidown.app"))
      dlHeaders.Referer = "https://spotidown.app/";
    else if (finalUrl.includes("soundloaders.app"))
      dlHeaders.Referer = "https://soundloaders.app/";
    else if (finalUrl.includes("aplmate.com"))
      dlHeaders.Referer = "https://aplmate.com/";
    else if (
      finalUrl.includes("media.ytmp3.gg") ||
      finalUrl.includes("convert1s.com")
    ) {
      dlHeaders.Referer = "https://media.ytmp3.gg/";
      dlHeaders.Origin = "https://media.ytmp3.gg";
    } else if (
      finalUrl.includes("holy-breeze-fec5.workers.dev") ||
      finalUrl.includes("ytmp3.gl") ||
      finalUrl.includes("gammacloud.net")
    ) {
      dlHeaders.Referer = "https://ytmp3.gl/";
      dlHeaders.Origin = "https://ytmp3.gl";
    } else if (
      finalUrl.includes("ymcdn.org") ||
      finalUrl.includes("ytmp3.mobi")
    ) {
      dlHeaders.Referer = "https://ytmp3.mobi/";
      dlHeaders.Origin = "https://ytmp3.mobi";
    }

    window.MoriShareBridge.downloadFile(
      finalUrl,
      filename,
      folder,
      JSON.stringify(dlHeaders),
      title,
    );
  }
}

// Same folder rules as the app (ui/nativeDownload.js), so Quick Save files land in the same place
function getShareFolder(isAudio: boolean) {
  const defaultFolder = isAudio ? "Download/Mori/Music" : "Download/Mori";
  let folder =
    (localStorage.getItem(isAudio ? "mori_music_path" : "mori_download_path") || "").trim() ||
    defaultFolder;
  if (folder === "Mori") folder = "Download/Mori";
  else if (folder === "Mori/Music") folder = "Download/Mori/Music";
  folder = normalizePathInput(folder) || defaultFolder;

  const hasAllFiles = window.MoriShareBridge?.hasAllFilesPermission?.() ?? true;
  if (!hasAllFiles && !folder.toLowerCase().startsWith("download")) folder = defaultFolder;

  if (localStorage.getItem("mori_auto_folder") !== "false") {
    folder += `/${detectPlatformFolder(targetUrl, targetUrl)}`;
  }
  return folder;
}

function generateFilename(title: string, type: string | undefined, index: number) {
  const cleanTypeLabel = (type || "")
    .replace(/\s*\[(MP3|MP4|JPG|PNG|WEBP|Cover|Audio|Video)\]/gi, "")
    .trim();

  const isTrackType = /^\d+\.\s+/.test(cleanTypeLabel);
  let effectiveTitle = title || "Mori_Media";
  if (isTrackType) {
    effectiveTitle =
      cleanTypeLabel.replace(/^\d+\.\s+/, "").trim() || cleanTypeLabel;
  } else if (
    index !== undefined &&
    index !== null &&
    (cleanTypeLabel.includes("PHOTO") ||
      cleanTypeLabel.includes("IMAGE") ||
      cleanTypeLabel.includes("Page"))
  ) {
    effectiveTitle = `${effectiveTitle}_${Number(index) + 1}`;
  }

  const sanitized = sanitizeTitle(effectiveTitle, type);

  let ext = "mp4";
  const t = (type || "").toLowerCase();
  if (t.includes("mp3") || t.includes("audio")) ext = "mp3";
  else if (t.includes("m4a")) ext = "m4a";
  else if (
    t.includes("jpg") ||
    t.includes("jpeg") ||
    t.includes("image") ||
    t.includes("photo") ||
    t.includes("cover")
  )
    ext = "jpg";
  else if (t.includes("png")) ext = "png";
  else if (t.includes("webp")) ext = "webp";

  return generateFileName(
    sanitized,
    ext,
    window.__MORI_SHARE_URL || currentPlatform,
    null,
    type,
  );
}

function saveHistory(result: ScrapeResult, url: string) {
  if (localStorage.getItem("mori_incognito") === "true") return;
  try {
    let history = JSON.parse(localStorage.getItem("mori_history") || "[]");
    let cleanTitle = (result.title || "Content")
      .replace(/#[^\s#]+/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();
    const targetClean = cleanUrl(url);

    const existingIdx = history.findIndex(
      (h: { url: string }) => cleanUrl(h.url) === targetClean,
    );
    const existing = existingIdx !== -1 ? history[existingIdx] : null;

    let thumb = result.thumbnail || (existing ? existing.thumbnail : "");
    if (typeof thumb === "string" && thumb.startsWith("data:") && thumb.length > 25000) {
      thumb = "";
    }

    const newItem = {
      title: cleanTitle,
      thumbnail: thumb,
      url: url,
      sourceUrl: result.sourceUrl || url,
      timestamp: Date.now(),
      downloads: result.downloads || (existing ? existing.downloads : []),
      localFiles: existing ? existing.localFiles || [] : [],
      localUri: existing ? existing.localUri : null,
      localThumbnail: existing ? existing.localThumbnail : null,
      favorite: existing ? existing.favorite || false : false,
      favTimestamp: existing ? existing.favTimestamp || 0 : 0,
    };

    if (existingIdx !== -1) history.splice(existingIdx, 1);
    history.unshift(newItem);

    const limitVal = localStorage.getItem("mori_history_limit") || "unlimited";
    const parsed = parseInt(limitVal, 10);
    const updated = limitVal === "unlimited" ? history : history.slice(0, !isNaN(parsed) && parsed > 0 ? parsed : 100);
    safeSetHistory(updated);
    if (window.MoriShareBridge?.savePendingHistory) {
      window.MoriShareBridge.savePendingHistory(JSON.stringify(newItem));
    }
  } catch (err) {
    console.error("Save history error", err);
  }
}

function updateHistorySavedFile(filename: string, savedPath: string) {
  if (localStorage.getItem("mori_incognito") === "true" || !targetUrl) return;
  try {
    let history = JSON.parse(localStorage.getItem("mori_history") || "[]");
    const isVideo = savedPath.toLowerCase().endsWith(".mp4");
    const isAudio =
      savedPath.toLowerCase().endsWith(".mp3") ||
      savedPath.toLowerCase().endsWith(".m4a");

    if (history.length > 0) {
      const first = history[0];
      const localFiles = first.localFiles || [];
      if (!localFiles.find((f: { path: string }) => f.path === savedPath)) {
        const trackTitle = filename
          ? filename.replace(/\.[^/.]+$/, "")
          : first.title;
        localFiles.push({
          path: savedPath,
          uri: savedPath,
          type: isVideo ? "VIDEO" : isAudio ? "MP3" : "IMAGE",
          thumbnail: first.thumbnail || null,
          title: trackTitle,
        });
      }
      history[0] = { ...first, localFiles, localUri: savedPath };
      safeSetHistory(history);
      if (window.MoriShareBridge?.savePendingHistory) {
        window.MoriShareBridge.savePendingHistory(JSON.stringify(history[0]));
      }
    }
  } catch (err) {
    console.error("Update history saved file error", err);
  }
}

window.onDownloadComplete = function (filename, savedPath) {
  if (savedPath) updateHistorySavedFile(filename, savedPath);
  window.showToast!(`${lang["toast-saved"] || "Saved:"} ${filename}`);

  const downloadBadgeText = (
    lang["label-download"] || "Download"
  ).toUpperCase();
  document.querySelectorAll(".dl-item-btn").forEach((btn) => {
    btn.classList.remove("downloading");
    const badge = btn.querySelector(".dl-badge");
    if (badge) badge.textContent = downloadBadgeText;
  });

  const isMulti =
    activeResult && activeResult.downloads && activeResult.downloads.length > 1;
  if (!isMulti) {
    setTimeout(() => window.dismissPanel!(), 1000);
  }
};

window.onDownloadFailed = function (filename, error) {
  window.showToast!(`${lang["toast-failed"] || "Failed:"} ${error}`);
  const downloadBadgeText = (
    lang["label-download"] || "Download"
  ).toUpperCase();
  document.querySelectorAll(".dl-item-btn").forEach((btn) => {
    btn.classList.remove("downloading");
    const badge = btn.querySelector(".dl-badge");
    if (badge) badge.textContent = downloadBadgeText;
  });
};

window.onMoriConfigReady = function () {
  initUI();
};

if (window.__MORI_SHARE_URL) {
  initUI();
}
