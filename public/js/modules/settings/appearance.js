// appearance.js — theme, colors, typography, and visual presets
import { initLiquid, refreshLenses } from "../liquid.js";
import { translations } from "../../i18n/index.js";
import { showToast } from "../../utils/index.js";
import { currentLang, darkModeToggle } from "../core.js";
import { syncSettingToNative } from "./nativeSync.js";

function switchInstant(fn) {
  const root = document.documentElement;
  root.classList.add("theme-switching");
  fn();
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove("theme-switching");
    });
  });
}

export function applyColorAccent() {
  const accent = localStorage.getItem("mori_accent") || "default";
  if (accent === "default") {
    document.documentElement.removeAttribute("data-accent");
  } else {
    document.documentElement.setAttribute("data-accent", accent);
  }
  document.documentElement.style.removeProperty("--primary");
  document.querySelectorAll(".palette-card[data-accent]").forEach((card) => {
    card.classList.toggle("active", card.dataset.accent === accent);
  });
}

export function applyFont() {
  if (!document.body) return;
  const font = localStorage.getItem("mori_font") || "display";
  document.body.className = (document.body.className || "").replace(
    /\bfont-\S+/g,
    "",
  );
  document.body.classList.add(`font-${font}`);
}

export function applyAnimSpeed() {
  if (!document.body) return;
  const speed = localStorage.getItem("mori_anim_speed") || "normal";
  document.body.classList.remove(
    "anim-off",
    "anim-slow",
    "anim-normal",
    "anim-fast",
  );
  document.body.classList.add(`anim-${speed}`);
}

export function applyTextSize() {
  const size = localStorage.getItem("mori_text_size") || "small";
  const fontSizeMap = { small: "14px", medium: "16px", large: "18px" };
  document.documentElement.style.fontSize = fontSizeMap[size] || "14px";
  document.body.classList.remove("text-small", "text-medium", "text-large");
  document.body.classList.add(`text-${size}`);
}

export function applyGlassmorphism() {
  if (!document.body) return;
  const mode = localStorage.getItem("mori_glassmorphism") || "subtle";
  document.body.classList.remove("glass-off", "glass-subtle", "glass-deep", "glass-liquid");
  document.body.classList.add(`glass-${mode}`);
  if (mode === "liquid") initLiquid();
}

export function applyUiCorner() {
  if (!document.body) return;
  const corner = localStorage.getItem("mori_ui_corner") || "sharp";
  document.body.classList.remove(
    "corner-sharp",
    "corner-modern",
    "corner-round",
  );
  document.body.classList.add(`corner-${corner}`);
  refreshLenses();
}

/**
 * Initializes theme, typography, presets, and toggle listeners
 */
function setClassicNav(on) {
  document.body.classList.toggle("nav-classic", on);
  const pasteBtn = document.getElementById("pasteBtn");
  const downloadBtn = document.getElementById("downloadBtn");
  const clearBtn = document.getElementById("clearBtn");
  const fabActions = document.querySelector(".mori-fab-actions");
  if (!pasteBtn || !downloadBtn || !clearBtn || !fabActions) return;
  if (on) {
    clearBtn.before(pasteBtn);
    document.querySelector("#homePage .input-section")?.append(downloadBtn);
  } else {
    fabActions.append(pasteBtn, downloadBtn);
  }
  pasteBtn.classList.toggle("mori-fab-tonal", !on);
  pasteBtn.classList.toggle("input-action-btn", on);
  downloadBtn.classList.toggle("mori-fab-primary", !on);
}

export function initAppearance() {
  // 1. Theme initialization
  const savedTheme = localStorage.getItem("mori_theme") || "light";
  document.documentElement.setAttribute("data-theme", savedTheme);
  if (darkModeToggle) darkModeToggle.checked = savedTheme === "dark";

  darkModeToggle?.addEventListener("change", (e) => {
    const theme = e.target.checked ? "dark" : "light";
    switchInstant(() => {
      document.documentElement.setAttribute("data-theme", theme);
      localStorage.setItem("mori_theme", theme);
      syncSettingToNative("mori_theme", theme);
      applyColorAccent();
    });
    const lang = translations[currentLang] || translations.en;
    showToast(
      e.target.checked
        ? lang["toast-darkmode-on"] || "Dark mode enabled"
        : lang["toast-darkmode-off"] || "Light mode enabled",
    );
  });

  // 1b. Color palette cards initialization
  document.querySelectorAll(".palette-card[data-accent]").forEach((card) => {
    card.addEventListener("click", () => {
      const accent = card.dataset.accent || "default";
      localStorage.setItem("mori_accent", accent);
      syncSettingToNative("mori_accent", accent);
      switchInstant(() => applyColorAccent());
    });
  });

  // 2. Compact mode initialization
  const compactModeToggle = document.getElementById("compactModeToggle");
  if (compactModeToggle) {
    compactModeToggle.checked =
      localStorage.getItem("mori_compact_mode") === "true";
    if (compactModeToggle.checked) document.body.classList.add("compact-mode");
    compactModeToggle.addEventListener("change", (e) => {
      localStorage.setItem("mori_compact_mode", e.target.checked);
      if (e.target.checked) {
        document.body.classList.add("compact-mode");
      } else {
        document.body.classList.remove("compact-mode");
      }
      const lang = translations[currentLang] || translations.en;
      showToast(
        e.target.checked
          ? lang["toast-compact-on"] || "Compact mode enabled"
          : lang["toast-compact-off"] || "Compact mode disabled",
      );
    });
  }

  // 2b. Classic bottom navbar instead of the dropup menu
  const classicNavToggle = document.getElementById("classicNavToggle");
  const isClassicNav = localStorage.getItem("mori_classic_nav") === "true";
  setClassicNav(isClassicNav);
  if (classicNavToggle) {
    classicNavToggle.checked = isClassicNav;
    classicNavToggle.addEventListener("change", (e) => {
      localStorage.setItem("mori_classic_nav", e.target.checked);
      setClassicNav(e.target.checked);
    });
  }

  // 3. Apply active visual presets
  applyColorAccent();
  applyFont();
  applyAnimSpeed();
  applyTextSize();
  applyGlassmorphism();
  applyUiCorner();
}
