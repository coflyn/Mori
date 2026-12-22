// downloadBubble.js — Floating Download Bubble with Multi-Download Dropup Manager
import { t } from "../i18n/index.ts";
import { triggerHaptic } from "../utils/device.ts";
import { escapeHtml } from "../utils/http.ts";

type BubbleDownload = {
  id: string;
  title: string;
  progress: number;
  status: string;
  onCancel: (() => void) | null;
  onTogglePause: (() => void) | null;
  paused: boolean;
  failed: boolean;
  element: HTMLDivElement | null;
};

class DownloadBubbleManager {
  declare activeDownloads: Map<string, BubbleDownload>;
  declare container: HTMLDivElement | null;
  declare bubbleBtn: HTMLButtonElement | null;
  declare badgeEl: HTMLElement | null;
  declare countBadgeEl: HTMLElement | null;
  declare progressRing: SVGCircleElement | null;
  declare dropupEl: HTMLElement | null;
  declare listEl: HTMLElement | null;
  declare emptyStateEl: HTMLElement | null;
  declare iconWrap: HTMLElement | null;
  declare isOpen: boolean;
  declare leaving: number;

  constructor() {
    this.activeDownloads = new Map();
    this.container = null;
    this.bubbleBtn = null;
    this.badgeEl = null;
    this.countBadgeEl = null;
    this.progressRing = null;
    this.dropupEl = null;
    this.listEl = null;
    this.emptyStateEl = null;
    this.iconWrap = null;
    this.isOpen = false;
    this.leaving = 0;
  }

  isShareOverlay() {
    if (typeof window === "undefined") return false;
    const path = window.location.pathname || "";
    const href = window.location.href || "";
    return (
      path.endsWith("share.html") ||
      href.includes("share.html") ||
      !!document.getElementById("platformBadge")
    );
  }

  init() {
    if (this.isShareOverlay()) return;
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => this.ensureMounted());
    } else {
      this.ensureMounted();
    }
    window.addEventListener("mori_language_changed", () => {
      this.refreshTranslations();
    });
    window.addEventListener("mori_download_cancelled", () => {
      this.cancelAll();
    });
  }

  refreshTranslations() {
    if (!this.container) return;
    const titleEl = this.container.querySelector("#dbdTitle");
    const emptyTitleEl = this.container.querySelector("#dbdEmptyTitle");
    const emptyDescEl = this.container.querySelector("#dbdEmptyDesc");

    if (titleEl) titleEl.textContent = t("bubble-title");
    if (emptyTitleEl) emptyTitleEl.textContent = t("bubble-empty-title");
    if (emptyDescEl) emptyDescEl.textContent = t("bubble-empty-desc");
    if (this.bubbleBtn) {
      this.bubbleBtn.setAttribute("aria-label", t("bubble-manager"));
      this.bubbleBtn.setAttribute("title", t("bubble-title"));
    }
    this.updateUI();
  }

  ensureMounted() {
    if (this.isShareOverlay()) return;
    if (this.container && document.body.contains(this.container)) return;

    this.container = document.createElement("div");
    this.container.id = "downloadBubbleContainer";
    this.container.className = "download-bubble-container visible";
    this.container.innerHTML = `
      <div id="downloadBubbleDropup" class="download-bubble-dropup">
        <div class="dbd-header">
          <span class="dbd-title" id="dbdTitle">${t("bubble-title")}</span>
          <span class="dbd-count-badge" id="dbdCountBadge">${t("bubble-idle")}</span>
        </div>
        <div class="dbd-body">
          <div class="dbd-empty" id="dbdEmpty">
            <svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
              <polyline points="7 10 12 15 17 10"/>
              <line x1="12" y1="15" x2="12" y2="3"/>
            </svg>
            <div>
              <p class="dbd-empty-text" id="dbdEmptyTitle">${t("bubble-empty-title")}</p>
              <span class="dbd-empty-sub" id="dbdEmptyDesc">${t("bubble-empty-desc")}</span>
            </div>
          </div>
          <div class="dbd-list" id="downloadBubbleList"></div>
        </div>
      </div>

      <button id="downloadBubbleBtn" class="download-bubble-btn" aria-label="${t("bubble-manager")}" title="${t("bubble-title")}">
        <svg class="db-ring-svg" viewBox="0 0 44 44">
          <circle class="db-ring-bg" cx="22" cy="22" r="19" />
          <circle class="db-ring-fill" id="dbRingFill" cx="22" cy="22" r="19" />
        </svg>
        <div class="db-icon-wrap" id="dbIconWrap">
          <svg class="db-icon" viewBox="0 0 24 24" width="18" height="18" fill="currentColor">
            <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM17 13l-5 5-5-5h3V9h4v4h3z"/>
          </svg>
        </div>
        <span class="db-badge hidden" id="dbBadge">0</span>
      </button>
    `;

    document.body.appendChild(this.container);

    this.bubbleBtn = this.container.querySelector<HTMLButtonElement>("#downloadBubbleBtn");
    this.badgeEl = this.container.querySelector<HTMLElement>("#dbBadge");
    this.countBadgeEl = this.container.querySelector<HTMLElement>("#dbdCountBadge");
    this.progressRing = this.container.querySelector<SVGCircleElement>("#dbRingFill");
    this.dropupEl = this.container.querySelector<HTMLElement>("#downloadBubbleDropup");
    this.listEl = this.container.querySelector<HTMLElement>("#downloadBubbleList");
    this.emptyStateEl = this.container.querySelector<HTMLElement>("#dbdEmpty");
    this.iconWrap = this.container.querySelector<HTMLElement>("#dbIconWrap");

    this.bubbleBtn!.addEventListener("click", (e) => {
      e.stopPropagation();
      this.toggleDropup();
    });

    document.addEventListener("click", (e) => {
      if (this.isOpen && !this.container!.contains(e.target as Node)) {
        this.closeDropup();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && this.isOpen) this.closeDropup();
    });

    this.updateUI();
  }

  toggleDropup() {
    if (this.isOpen) {
      this.closeDropup();
    } else {
      this.openDropup();
    }
  }

  openDropup() {
    this.isOpen = true;
    this.dropupEl?.classList.add("open");
    triggerHaptic?.("light");
  }

  closeDropup() {
    this.isOpen = false;
    this.dropupEl?.classList.remove("open");
  }

  addDownload({
    id,
    title,
    onCancel,
    onTogglePause,
  }: {
    id: string;
    title?: string;
    onCancel?: () => void;
    onTogglePause?: () => void;
  }) {
    this.ensureMounted();

    const cleanTitle = (title || "Media").replace(/[<>]/g, "").trim();

    const dl: BubbleDownload = {
      id,
      title: cleanTitle,
      progress: 0,
      status: t("status-downloading"),
      onCancel: onCancel || null,
      onTogglePause: onTogglePause || null,
      paused: false,
      failed: false,
      element: null,
    };

    this.activeDownloads.set(id, dl);
    // A resumed download takes the place of its paused row
    this.listEl!.querySelectorAll(".removing").forEach((el) => el.remove());
    this.renderItem(dl);
    this.updateUI();
    return id;
  }

  renderItem(dl: BubbleDownload) {
    const itemEl = document.createElement("div");
    itemEl.className = "dbd-item";
    itemEl.id = `dbd-item-${dl.id}`;
    itemEl.innerHTML = `
      <div class="dbd-item-bar" style="width: 0%;"></div>
      <span class="dbd-item-percent">0%</span>
      <div class="dbd-item-info">
        <span class="dbd-item-name" title="${escapeHtml(dl.title)}">${escapeHtml(dl.title)}</span>
        <span class="dbd-item-status">${escapeHtml(dl.status)}</span>
      </div>
      <button class="dbd-item-pause hidden"></button>
      <button class="dbd-item-cancel" aria-label="${t("btn-cancel")}" title="${t("btn-cancel")}">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><use href="#i-close"/></svg>
      </button>
    `;

    const cancelBtn = itemEl.querySelector(".dbd-item-cancel");
    cancelBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      if (dl.failed) return this.removeItem(dl.id);
      if (typeof dl.onCancel === "function") {
        dl.onCancel();
      }
      this.cancelDownload(dl.id);
    });

    itemEl.querySelector(".dbd-item-pause")?.addEventListener("click", (e) => {
      e.stopPropagation();
      dl.onTogglePause?.();
    });

    dl.element = itemEl;
    this.setPauseIcon(dl, false);
    this.listEl!.prepend(itemEl);
  }

  setPauseIcon(dl: BubbleDownload, paused: boolean) {
    const btn = dl.element?.querySelector(".dbd-item-pause");
    if (!btn) return;
    const label = t(paused ? "btn-resume" : "btn-pause");
    btn.setAttribute("aria-label", label);
    btn.setAttribute("title", label);
    btn.innerHTML = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="${paused ? "M8 5v14l11-7z" : "M6 19h4V5H6v14zm8-14v14h4V5h-4z"}"/></svg>`;
  }

  /** Only downloads that can continue where they stopped get the button */
  showPauseButton(id: string) {
    this.activeDownloads.get(id)?.element?.querySelector(".dbd-item-pause")?.classList.remove("hidden");
  }

  setPaused(id: string, paused: boolean, reason?: string) {
    const dl = this.activeDownloads.get(id);
    if (!dl) return;
    dl.paused = paused;
    this.showPauseButton(id);
    this.setPauseIcon(dl, paused);
    const text = t(paused ? "status-paused" : "status-downloading");
    dl.status = reason ? `${text} · ${reason}` : text;
    const statusEl = dl.element?.querySelector(".dbd-item-status");
    if (statusEl) statusEl.textContent = dl.status;
    this.updateUI();
  }

  hideButtons(dl: BubbleDownload) {
    dl.element?.querySelectorAll<HTMLElement>(".dbd-item-pause, .dbd-item-cancel").forEach((b) => {
      b.style.display = "none";
    });
  }

  updateProgress(
    id: string,
    pct: number,
    statusText?: string,
    customPct: string | null = null,
  ) {
    const dl = this.activeDownloads.get(id);
    if (!dl) return;

    dl.progress = Math.min(100, Math.max(0, Math.round(pct)));
    if (statusText) dl.status = statusText;

    if (dl.element) {
      const bar = dl.element.querySelector<HTMLElement>(".dbd-item-bar");
      const pctEl = dl.element.querySelector(".dbd-item-percent");
      const statusEl = dl.element.querySelector(".dbd-item-status");
      if (bar) bar.style.width = `${dl.progress}%`;
      // Without a known size there is no percentage, so show what customPct has instead
      if (pctEl) pctEl.textContent = (dl.progress === 0 && customPct) || `${dl.progress}%`;
      if (statusEl && statusText) statusEl.textContent = statusText;
    }

    this.updateOverallProgress();
  }

  completeDownload(id: string, message: string | null = null) {
    const dl = this.activeDownloads.get(id);
    if (!dl) return;

    const displayMsg = message || t("status-saved");
    dl.progress = 100;
    dl.status = displayMsg;

    if (dl.element) {
      const bar = dl.element.querySelector<HTMLElement>(".dbd-item-bar");
      const pctEl = dl.element.querySelector(".dbd-item-percent");
      const statusEl = dl.element.querySelector(".dbd-item-status");
      this.hideButtons(dl);
      if (bar) bar.style.width = "100%";
      if (pctEl) pctEl.textContent = "100%";

      setTimeout(() => {
        if (!dl.element || !this.activeDownloads.has(id)) return;
        dl.element.classList.add("completed");
        if (pctEl) pctEl.textContent = "✓";
        if (statusEl) statusEl.textContent = displayMsg;
      }, 280);
    }

    this.updateOverallProgress();

    triggerHaptic?.("light");

    setTimeout(() => {
      this.removeItem(id);
    }, 2000);
  }

  /** Stays until the user closes it, unless a batch reports its failed files itself */
  failDownload(id: string, errorText: string | null = null, keep = true) {
    const dl = this.activeDownloads.get(id);
    if (!dl) return;

    const displayErr = errorText || t("status-failed");
    dl.status = displayErr;

    if (dl.element) {
      dl.element.classList.add("failed");
      const pctEl = dl.element.querySelector(".dbd-item-percent");
      const statusEl = dl.element.querySelector(".dbd-item-status");
      if (pctEl) pctEl.textContent = "✕";
      if (statusEl) statusEl.textContent = displayErr;
      this.hideButtons(dl);
    }

    if (keep) {
      dl.failed = true;
      const closeBtn = dl.element?.querySelector<HTMLElement>(".dbd-item-cancel");
      if (closeBtn) {
        closeBtn.style.display = "";
        closeBtn.setAttribute("aria-label", t("btn-close"));
        closeBtn.setAttribute("title", t("btn-close"));
      }
      this.updateUI();
      return;
    }

    setTimeout(() => {
      this.removeItem(id);
    }, 2500);
  }

  cancelDownload(id: string) {
    const dl = this.activeDownloads.get(id);
    if (!dl) return;

    const cancelMsg = t("status-cancelled");
    dl.status = cancelMsg;

    if (dl.element) {
      dl.element.classList.add("cancelled");
      const statusEl = dl.element.querySelector(".dbd-item-status");
      const pctEl = dl.element.querySelector(".dbd-item-percent");
      if (statusEl) statusEl.textContent = cancelMsg;
      if (pctEl) pctEl.textContent = "—";
      this.hideButtons(dl);
    }

    setTimeout(() => {
      this.removeItem(id);
    }, 1200);
  }

  cancelAll() {
    for (const [id, dl] of Array.from(this.activeDownloads.entries())) {
      if (typeof dl.onCancel === "function") {
        try {
          dl.onCancel();
        } catch (_) {}
      }
      this.removeItem(id);
    }
  }

  removeItem(id: string) {
    const dl = this.activeDownloads.get(id);
    if (dl?.element) {
      dl.element.classList.add("removing");
      this.leaving++;
      setTimeout(() => {
        const before = this.dropupEl!.offsetHeight;
        dl.element!.remove();
        this.leaving--;
        this.updateUI();
        const after = this.dropupEl!.offsetHeight;
        if (before !== after) {
          this.dropupEl!.animate([{ height: `${before}px` }, { height: `${after}px` }], { duration: 200, easing: "ease" });
        }
      }, 250);
    }
    this.activeDownloads.delete(id);
    this.updateUI();
  }

  updateUI() {
    const count = this.activeDownloads.size;
    const active = [...this.activeDownloads.values()].filter((dl) => !dl.failed);
    const running = active.some((dl) => !dl.paused);
    if (this.badgeEl) {
      if (count > 0) {
        this.badgeEl.textContent = count > 9 ? "9+" : count.toString();
        this.badgeEl.classList.remove("hidden");
      } else {
        this.badgeEl.classList.add("hidden");
      }
    }

    if (this.countBadgeEl) {
      this.countBadgeEl.textContent =
        active.length > 0 ? t("bubble-active-count", { count: active.length }) : t("bubble-idle");
    }

    if (this.emptyStateEl) {
      // Together with a row that is still fading out it would stretch the popup
      this.emptyStateEl.style.display = count + this.leaving === 0 ? "flex" : "none";
    }

    if (this.iconWrap) {
      if (running) {
        this.iconWrap.classList.add("downloading");
      } else {
        this.iconWrap.classList.remove("downloading");
      }
    }

    if (typeof document !== "undefined" && document.body) {
      document.body.classList.toggle("has-active-downloads", count > 0);
      document.body.classList.toggle("downloads-running", running);
    }

    this.updateOverallProgress();
  }

  updateOverallProgress() {
    if (!this.progressRing) return;
    const active = [...this.activeDownloads.values()].filter((dl) => !dl.failed);
    const total = active.length;
    const circumference = 119.38;
    if (total === 0) {
      this.progressRing.style.strokeDashoffset = circumference.toString();
      this.progressRing.style.opacity = "0";
      return;
    }

    let sum = 0;
    active.forEach((dl) => {
      sum += dl.progress;
    });
    const avg = sum / total;
    const offset = circumference - (avg / 100) * circumference;
    this.progressRing.style.opacity = avg > 0 ? "1" : "0";
    this.progressRing.style.strokeDashoffset = Math.max(0, offset).toString();
  }
}

export const downloadBubble = new DownloadBubbleManager();
downloadBubble.init();
