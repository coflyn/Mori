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
import { getRemoteSizeLabel, formatBytes, progressPercent } from "./downloader/size.ts";
import { getUserAgent, normalizePathInput } from "./utils/index.ts";
import { detectPlatformFolder } from "./downloader/filename.ts";
import { detectPlatform } from "./utils/platform.ts";
import { translations, getInitialLanguage, t, currentLang, setCurrentLang } from "./i18n/index.ts";
import { safeSetHistory, getHistory, saveToHistory } from "./modules/history.ts";
import { generateFileName, sanitizeTitle } from "./downloader/filename.ts";

type Strings = Record<string, string>;
type ServerOption = { id: string; name: string; sub: string };
type Download = { url: string; type?: string; quality?: string; headers?: Record<string, string> };
type ScrapeResult = { title?: string; thumbnail?: string; sourceUrl?: string; downloads?: Download[] };

let lang: Strings = (translations as unknown as Record<string, Strings>)[currentLang] || (translations.en as unknown as Strings);

function applyShareLanguage() {
  // Main app may have changed the language since this page loaded
  setCurrentLang(getInitialLanguage());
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
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const val = lang?.[el.getAttribute("data-i18n-aria")!] ?? fallback[el.getAttribute("data-i18n-aria")!];
    if (val !== undefined) el.setAttribute("aria-label", val);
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
const resultTitle = document.getElementById("resultTitle")!;
const resultThumb = document.getElementById("resultThumb") as HTMLImageElement;
const renameBtn = document.getElementById("renameBtn") as HTMLButtonElement;

let targetUrl = "";
let selectedServer: string | null = null;
let currentPlatform: string | null = null;
let activeResult: ScrapeResult | null = null;
let isAnalyzing = false;
let analyzeCancelled = false;
let statusTimer: ReturnType<typeof setInterval> | null = null;
// Native progress and completion callbacks name the file, so map it back to its row
const rowByFilename = new Map<string, HTMLElement>();

const SERVERS: Record<string, ServerOption[]> = {
  tiktok: [
    { id: "tiktokio", name: "Server 1", sub: "TikTokIO (HD / MP3)" },
    {
      id: "tikdownloader",
      name: "Server 2",
      sub: "TikDownloader (1080p / MP3)",
    },
  ],
  instagram: [
    { id: "indown", name: "Server 1", sub: "InDown (Reels / Posts)" },
    {
      id: "savevid",
      name: "Server 2",
      sub: "FastDL (Reels & Photos)",
    },
  ],
  youtube: [
    { id: "gg", name: "Server 1", sub: "YTMP3.gg (1080p / MP3)" },
    { id: "mobi", name: "Server 2", sub: "YTMP3.click (Fast MP4/MP3)" },
  ],
  twitter: [
    { id: "tvd", name: "Server 1", sub: "TVD (1080p / 720p)" },
    {
      id: "savetwt",
      name: "Server 2",
      sub: "SaveTWT (HD MP4)",
    },
  ],
  spotify: [
    { id: "spotidown", name: "Server 1", sub: "SpotiDown (Album / Track)" },
    { id: "soundloaders", name: "Server 2", sub: "SoundLoaders (Track)" },
  ],
};

function initUI() {
  applyShareLanguage();

  // Same attributes and defaults the app sets in settings/appearance.ts
  const root = document.documentElement;
  root.setAttribute("data-theme", localStorage.getItem("mori_theme") || "light");
  const accent = localStorage.getItem("mori_accent") || "default";
  if (accent === "default") root.removeAttribute("data-accent");
  else root.setAttribute("data-accent", accent);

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
    startAnalyze();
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

function dismissPanel() {
  if (window.MoriShareBridge?.dismiss) window.MoriShareBridge.dismiss();
}

function cancelOrDismiss() {
  if (isAnalyzing) {
    analyzeCancelled = true;
  } else {
    dismissPanel();
  }
}

document.getElementById("backdrop")!.addEventListener("click", dismissPanel);
document.getElementById("cancelBtn")!.addEventListener("click", cancelOrDismiss);
analyzeBtn.addEventListener("click", startAnalyze);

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

async function startAnalyze() {
  if (isAnalyzing) return;
  isAnalyzing = true;
  analyzeCancelled = false;

  const cancelBtn = document.getElementById("cancelBtn");
  const analyzingLabel = lang["loader-analyzing"] || "Analyzing link...";
  // The status box already shows progress, so only Stop stays in the action row
  analyzeBtn.style.display = "none";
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
    if (downloadListSection.style.display !== "block") analyzeBtn.style.display = "";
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
}

function showError(msg: string) {
  errorText.textContent = msg;
  errorSection.style.display = "block";
  if (SERVERS[currentPlatform!]) {
    serverSection.style.display = "block";
  }
}

function renderDownloadList(result: ScrapeResult) {
  downloadList.innerHTML = "";
  rowByFilename.clear();
  showResultHead(result);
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
      <div style="text-align: start; flex: 1; min-width: 0; padding-inline-end: 12px;">
        <div style="font-weight:600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${optionLabel} ${idx + 1}</div>
        <div class="dl-type" style="white-space: nowrap; overflow: hidden; text-overflow: ellipsis;"></div>
      </div>
      <div class="dl-badge" style="flex-shrink: 0;">${downloadBadgeText}</div>
      <div class="dl-progress"><div class="dl-progress-fill"></div></div>
    `;
    // label comes from scraper output (dl.type / dl.quality): never parse it as HTML
    btn.querySelector(".dl-type")!.textContent = label;
    // Few options only: one HEAD request per link (#52)
    if (downloads.length <= 10) {
      getRemoteSizeLabel(dl.url, result.sourceUrl, dl.headers).then((size) => {
        if (size) btn.querySelector(".dl-type")!.textContent += ` · ${size}`;
      });
    }

    // Read the title at click time so a rename applies to the file name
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
    if (badge) badge.textContent = lang["btn-processing"] || "Processing...";
    setRowProgress(btn, 0);
  }

  const filename = generateFilename(title, dlItem.type, idx);
  if (btn) rowByFilename.set(filename, btn);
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
  const badge = btn?.querySelector(".dl-badge");
  if (badge) badge.textContent = lang["label-saving"] || "Saving...";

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
      finalUrl.includes("ytmp3.click") ||
      finalUrl.includes("gammacloud.net")
    ) {
      dlHeaders.Referer = "https://ytmp3.click/";
      dlHeaders.Origin = "https://ytmp3.click";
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
  try {
    const newItem = saveToHistory(result, url);
    if (newItem && window.MoriShareBridge?.savePendingHistory) {
      window.MoriShareBridge.savePendingHistory(JSON.stringify(newItem));
    }
  } catch (err) {
    console.error("Save history error", err);
  }
}

function updateHistorySavedFile(filename: string, savedPath: string) {
  if (localStorage.getItem("mori_incognito") === "true" || !targetUrl) return;
  try {
    let history = getHistory();
    const isVideo = savedPath.toLowerCase().endsWith(".mp4");
    const isAudio =
      savedPath.toLowerCase().endsWith(".mp3") ||
      savedPath.toLowerCase().endsWith(".m4a");

    // Favorites stay on top, so the entry just saved may not be first
    const idx = history.findIndex((h) => cleanUrl(h.url) === cleanUrl(targetUrl));
    if (idx !== -1) {
      const first = history[idx];
      const localFiles = first.localFiles || [];
      if (!localFiles.find((f) => f.path === savedPath)) {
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
      history[idx] = { ...first, localFiles, localUri: savedPath };
      safeSetHistory(history);
      if (window.MoriShareBridge?.savePendingHistory) {
        window.MoriShareBridge.savePendingHistory(JSON.stringify(history[idx]));
      }
    }
  } catch (err) {
    console.error("Update history saved file error", err);
  }
}

window.onDownloadComplete = function (filename, savedPath) {
  if (savedPath) updateHistorySavedFile(filename, savedPath);
  window.showToast!(`${lang["toast-saved"] || "Saved:"} ${filename}`);

  resetRows(filename);

  const isMulti =
    activeResult && activeResult.downloads && activeResult.downloads.length > 1;
  if (!isMulti) {
    setTimeout(dismissPanel, 1000);
  }
};

window.onDownloadFailed = function (filename, error) {
  window.showToast!(`${lang["toast-failed"] || "Failed:"} ${error}`);
  resetRows(filename);
};

window.onDownloadProgress = function (filename, bytes, total) {
  const btn = rowByFilename.get(filename);
  if (!btn) return;
  const pct = progressPercent(bytes, total);
  setRowProgress(btn, pct);
  const badge = btn.querySelector(".dl-badge");
  if (badge) badge.textContent = total > 0 ? `${pct}%` : formatBytes(bytes);
};

function setRowProgress(btn: HTMLElement, pct: number) {
  btn.querySelector<HTMLElement>(".dl-progress-fill")!.style.width = `${pct}%`;
}

// Resets the row the native callback names; resets all rows if the name is unknown
function resetRows(filename: string) {
  const known = rowByFilename.get(filename);
  const rows = known ? [known] : Array.from(document.querySelectorAll<HTMLElement>(".dl-item-btn"));
  const label = (lang["label-download"] || "Download").toUpperCase();
  rows.forEach((btn) => {
    btn.classList.remove("downloading");
    const badge = btn.querySelector(".dl-badge");
    if (badge) badge.textContent = label;
    setRowProgress(btn, 0);
  });
  rowByFilename.delete(filename);
}

function displayTitle(title: string | undefined) {
  return (title || lang["label-content"] || "Content")
    .replace(/#[^\s#]+/g, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function showResultHead(result: ScrapeResult) {
  resultTitle.textContent = displayTitle(result.title);
  renameBtn.hidden = !(result.title || "").trim();
  resultThumb.hidden = !result.thumbnail;
  if (result.thumbnail) resultThumb.src = result.thumbnail;
}

resultThumb.addEventListener("error", () => {
  resultThumb.hidden = true;
});

renameBtn.addEventListener("click", () => {
  if (!activeResult) return;
  const existing = resultTitle.querySelector("input");
  if (existing) {
    existing.blur();
    return;
  }
  const result = activeResult;
  const original = displayTitle(result.title);
  const input = document.createElement("input");
  input.type = "text";
  input.className = "title-input";
  input.dir = "auto";
  input.maxLength = 120;
  input.value = original;
  resultTitle.textContent = "";
  resultTitle.appendChild(input);
  renameBtn.classList.add("active");
  input.focus();
  input.select();

  let cancelled = false;
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      input.blur();
    } else if (ev.key === "Escape") {
      cancelled = true;
      input.blur();
    }
  });
  input.addEventListener(
    "blur",
    () => {
      renameBtn.classList.remove("active");
      const next = input.value.trim();
      if (!cancelled && next && next !== original) {
        result.title = next;
        saveHistory(result, targetUrl);
        window.showToast!(t("toast-title-renamed"));
      }
      resultTitle.textContent = displayTitle(result.title);
    },
    { once: true },
  );
});
// Keeps the input focused when the button is pressed to confirm
renameBtn.addEventListener("pointerdown", (e) => {
  if (resultTitle.querySelector("input")) e.preventDefault();
});

window.onMoriConfigReady = function () {
  initUI();
};

if (window.__MORI_SHARE_URL) {
  initUI();
}
