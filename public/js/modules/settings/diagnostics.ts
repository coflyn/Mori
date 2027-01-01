// settings/diagnostics.js — environment summary, all-scraper endpoint checks, error log, diagnostics report
import { t } from "../../i18n/index.ts";
import { copyToClipboard, showToast } from "../../utils/index.ts";
import { APP_VERSION } from "../core.ts";

const MAX_ERRORS = 10;
const recentErrors: { time: string; source: string; message: string }[] = [];
let lastCheckResults = {};

const ENDPOINTS = [
  { key: "github", label: "GitHub (OTA)", url: "https://api.github.com/zen", mode: "cors" },
  { key: "tiktok_s1", label: "TikTok · S1 (tiktokio)", url: "https://tiktokio.com/", mode: "no-cors" },
  { key: "tiktok_s2", label: "TikTok · S2 (tikdownloader)", url: "https://tikdownloader.io/", mode: "no-cors" },
  { key: "ig_s1", label: "Instagram · S1 (indown)", url: "https://indown.net/", mode: "no-cors" },
  { key: "ig_s2", label: "Instagram · S2 (snapsave)", url: "https://snapsave.app/", mode: "no-cors" },
  { key: "yt_s1", label: "YouTube · S1 (ytmp3.gg)", url: "https://media.ytmp3.gg/", mode: "no-cors" },
  { key: "yt_s2", label: "YouTube · S2 (ytmp3s.sc)", url: "https://ytmp3s.sc/", mode: "no-cors" },
  { key: "tw_s1", label: "Twitter/X · S1 (tvd)", url: "https://twittervideodownloader.com/", mode: "no-cors" },
  { key: "tw_s2", label: "Twitter/X · S2 (savetwt)", url: "https://savetwt.com/", mode: "no-cors" },
  { key: "sp_s1", label: "Spotify · S1 (spotidown)", url: "https://spotidown.app/", mode: "no-cors" },
  { key: "sp_s2", label: "Spotify · S2 (spotimate)", url: "https://spotimate.app/", mode: "no-cors" },
  { key: "facebook", label: "Facebook (snapsave)", url: "https://snapsave.app/", mode: "no-cors" },
  { key: "threads", label: "Threads (threadster)", url: "https://threadster.app/", mode: "no-cors" },
  { key: "pinterest", label: "Pinterest (pindown)", url: "https://pindown.io/", mode: "no-cors" },
  { key: "applemusic", label: "Apple Music (aplmate)", url: "https://aplmate.com/", mode: "no-cors" },
  { key: "bandcamp", label: "Bandcamp", url: "https://bandcampdownloader.app/", mode: "no-cors" },
  { key: "reddit", label: "Reddit (embed)", url: "https://embed.reddit.com/", mode: "no-cors" },
  { key: "terabox", label: "TeraBox (sechno)", url: "https://sechno.com/", mode: "no-cors" },
  { key: "bilibili", label: "Bilibili", url: "https://www.bilibili.tv/", mode: "no-cors" },
  { key: "douyin", label: "Douyin", url: "https://www.iesdouyin.com/", mode: "no-cors" },
  { key: "pixiv", label: "Pixiv", url: "https://www.pixiv.net/", mode: "no-cors" },
  { key: "rednote", label: "RedNote", url: "https://www.xiaohongshu.com/", mode: "no-cors" },
  { key: "soundcloud", label: "SoundCloud", url: "https://soundcloud.com/", mode: "no-cors" },
  { key: "weibo", label: "Weibo", url: "https://m.weibo.cn/", mode: "no-cors" },
];

function recordDiagError(source: string, err: unknown) {
  const raw = (err as { message?: string } | null | undefined)?.message || String(err || "Unknown error");
  recentErrors.unshift({
    time: new Date().toLocaleTimeString([], { hour12: false }),
    source,
    message: raw.slice(0, 160),
  });
  if (recentErrors.length > MAX_ERRORS) recentErrors.length = MAX_ERRORS;
  renderDiagErrors();
}

function getPlatformName() {
  try {
    if (window.Capacitor?.getPlatform) return window.Capacitor.getPlatform();
  } catch (_) {}
  return "web";
}

function getBridgeSummary() {
  const cap = window.Capacitor;
  const plugins = cap?.Plugins ? Object.keys(cap.Plugins).length : 0;
  const hasMoriBridge = !!window.MoriMainBridge;
  if (!cap && !hasMoriBridge) return "Web";
  return `${getPlatformName()} · ${plugins} plugins${hasMoriBridge ? " + bridge" : ""}`;
}

function getStorageStats() {
  let historyCount = 0;
  let totalBytes = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      const v = localStorage.getItem(k) || "";
      totalBytes += (k.length + v.length) * 2;
    }
    const raw = localStorage.getItem("mori_history");
    historyCount = raw ? JSON.parse(raw).length : 0;
  } catch (_) {}
  return { historyCount, kb: Math.round(totalBytes / 1024) };
}

function renderEndpointsList() {
  const container = document.getElementById("diagEndpointsList");
  if (!container || container.childElementCount > 0) return;
  container.innerHTML = ENDPOINTS.map(
    (ep) =>
      `<div class="settings-item info-only">` +
      `<div class="item-label"><span>${ep.label}</span></div>` +
      `<span class="info-val" id="diagCheck_${ep.key}">—</span>` +
      `</div>`,
  ).join("");
}

function renderDiagErrors() {
  const countEl = document.getElementById("diagErrorCountVal");
  const listEl = document.getElementById("diagErrorList");
  const clearBtn = document.getElementById("clearDiagErrorsBtn");
  if (countEl) countEl.textContent = `${recentErrors.length}`;
  if (clearBtn) clearBtn.classList.toggle("hidden", recentErrors.length === 0);
  if (!listEl) return;
  if (recentErrors.length === 0) {
    listEl.classList.add("hidden");
    listEl.textContent = "";
    return;
  }
  listEl.classList.remove("hidden");
  listEl.innerHTML = recentErrors
    .map(
      (e) =>
        `<div>[${e.time}] ${e.source}: ${e.message.replace(/</g, "&lt;")}</div>`,
    )
    .join("");
}

export function refreshDiagnostics() {
  renderEndpointsList();
  const platEl = document.getElementById("diagPlatformVal");
  const netEl = document.getElementById("diagNetworkVal");
  const histEl = document.getElementById("diagHistoryVal");
  const cfgEl = document.getElementById("diagNetConfigVal");
  const bridgeEl = document.getElementById("diagBridgeVal");

  if (platEl) {
    const vp = `${window.innerWidth}×${window.innerHeight}`;
    platEl.textContent = `${getPlatformName()} · v${APP_VERSION} (${vp})`;
  }
  if (netEl) {
    const conn = navigator.connection?.effectiveType;
    const base = navigator.onLine ? t("diag-online") : t("label-offline");
    netEl.textContent = conn && navigator.onLine ? `${base} (${conn})` : base;
  }
  if (histEl) {
    const { historyCount, kb } = getStorageStats();
    histEl.textContent = `${historyCount} · ${kb} KB`;
  }
  if (cfgEl) {
    const srv = localStorage.getItem("mori_prefer_server") || "auto";
    const timeout = localStorage.getItem("mori_request_timeout") || "30";
    cfgEl.textContent = `${srv} · ${timeout}s`;
  }
  if (bridgeEl) {
    bridgeEl.textContent = getBridgeSummary();
  }
  renderDiagErrors();
}

async function probeEndpoint({ url, mode }: { url: string; mode: string }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 4500);
  const start = performance.now();
  try {
    await fetch(url, { mode: mode as RequestMode, cache: "no-store", signal: ctrl.signal });
    return { ok: true, ms: Math.round(performance.now() - start) };
  } catch (_) {
    return { ok: false, ms: null };
  } finally {
    clearTimeout(timer);
  }
}

export function initDiagnostics() {
  refreshDiagnostics();
  window.addEventListener("online", refreshDiagnostics);
  window.addEventListener("offline", refreshDiagnostics);
  window.addEventListener("mori_language_changed", refreshDiagnostics);
  window.addEventListener("error", (e) => recordDiagError("runtime", e.error || e.message));
  window.addEventListener("unhandledrejection", (e) => recordDiagError("promise", e.reason));

  document
    .querySelector('.settings-menu-item[data-target="settingsDiagnostics"]')
    ?.addEventListener("click", refreshDiagnostics);

  document.getElementById("clearDiagErrorsBtn")?.addEventListener("click", () => {
    recentErrors.length = 0;
    renderDiagErrors();
  });

  const checkBtn = document.getElementById("runDiagCheckBtn");
  const statusEl = document.getElementById("diagHealthStatus");
  if (checkBtn && statusEl) {
    let running = false;
    checkBtn.addEventListener("click", async () => {
      if (running) return;
      running = true;
      renderEndpointsList();
      statusEl.textContent = t("btn-checking");
      ENDPOINTS.forEach((ep) => {
        const el = document.getElementById(`diagCheck_${ep.key}`);
        if (el) el.textContent = "…";
      });

      const entries = [];
      for (let i = 0; i < ENDPOINTS.length; i += 6) {
        const chunk = ENDPOINTS.slice(i, i + 6);
        const resChunk = await Promise.all(
          chunk.map(async (ep) => {
            const res = await probeEndpoint(ep);
            const el = document.getElementById(`diagCheck_${ep.key}`);
            if (el) {
              el.textContent = res.ok ? `OK · ${res.ms} ms` : t("status-failed");
            }
            return [ep.key, res] as const;
          }),
        );
        entries.push(...resChunk);
      }

      lastCheckResults = Object.fromEntries(entries);
      const okCount = entries.filter(([, r]) => r.ok).length;
      statusEl.textContent = `${okCount}/${ENDPOINTS.length} OK`;
      running = false;
      refreshDiagnostics();
    });
  }

  document.getElementById("copyDiagReportBtn")?.addEventListener("click", async () => {
    const { historyCount, kb } = getStorageStats();
    const report = {
      app: "Mori",
      version: APP_VERSION,
      platform: getPlatformName(),
      bridge: getBridgeSummary(),
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      online: navigator.onLine,
      connection: navigator.connection?.effectiveType || null,
      language: localStorage.getItem("mori_lang") || "en",
      theme: localStorage.getItem("mori_theme") || "light",
      preferServer: localStorage.getItem("mori_prefer_server") || "auto",
      timeout: localStorage.getItem("mori_request_timeout") || "30",
      historyCount,
      localStorageKB: kb,
      endpoints: lastCheckResults,
      recentErrors,
      timestamp: new Date().toISOString(),
    };
    await copyToClipboard(JSON.stringify(report, null, 2));
    showToast(t("toast-diag-copied"));
  });
}
