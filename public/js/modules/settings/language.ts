// language.js — localization, dropdown select engine, navigation, reset, and support
import { translations } from "../../i18n/index.ts";
import { showToast, previewSound, setUtilsState } from "../../utils/index.ts";
import { setUIState, renderHistory } from "../../ui.ts";
import { showConfirm } from "../modals.ts";
import { onHistoryItemClick, onHistoryDeleteClick } from "../history.ts";
import {
  APP_VERSION,
  currentLang,
  setCurrentLang,
  currentLangDisplay,
  openExternalUrl,
  reportBugBtn,
  platformVal,
} from "../core.ts";
import { syncSettingToNative } from "./nativeSync.ts";
import {
  applyColorAccent,
  applyFont,
  applyAnimSpeed,
  applyTextSize,
  applyGlassmorphism,
  applyUiCorner,
} from "./appearance.ts";
import { updateDlStatsDisplay } from "./storage.ts";

// Default value of each custom select, keyed by its storage key
const SELECT_DEFAULTS: Record<string, string> = {
  mori_filename: "title",
  mori_user_agent: "default",
  mori_request_timeout: "30",
  mori_prefer_server: "ask",
  mori_font: "display",
  mori_history_limit: "unlimited",
  mori_auto_clear_days: "off",
  mori_auto_clear_cache_days: "off",
  mori_lock_type: "none",
  mori_lock_scope: "both",
  mori_batch_photo_mode: "all",
  mori_batch_format: "video",
  mori_anim_speed: "normal",
  mori_text_size: "small",
  mori_concurrent: "1",
  mori_overwrite: "rename",
  mori_max_retry: "3",
  mori_toast_dur: "3",
  mori_glassmorphism: "subtle",
  mori_ui_corner: "sharp",
  mori_sound_pack: "chime",
};

// Element id prefix (<prefix>Select/Text/Menu) and storage key of each custom select
const CUSTOM_SELECTS: [string, string][] = [
  ["filename", "mori_filename"],
  ["font", "mori_font"],
  ["historyLimit", "mori_history_limit"],
  ["autoClearDays", "mori_auto_clear_days"],
  ["autoClearCacheDays", "mori_auto_clear_cache_days"],
  ["preferServer", "mori_prefer_server"],
  ["batchPhotoMode", "mori_batch_photo_mode"],
  ["batchFormat", "mori_batch_format"],
  ["userAgent", "mori_user_agent"],
  ["requestTimeout", "mori_request_timeout"],
  ["animSpeed", "mori_anim_speed"],
  ["textSize", "mori_text_size"],
  ["glass", "mori_glassmorphism"],
  ["corner", "mori_ui_corner"],
  ["soundPack", "mori_sound_pack"],
  ["concurrent", "mori_concurrent"],
  ["lockScope", "mori_lock_scope"],
  ["overwrite", "mori_overwrite"],
  ["maxRetry", "mori_max_retry"],
  ["toastDur", "mori_toast_dur"],
];

const selectValue = (storageKey: string) =>
  localStorage.getItem(storageKey) ||
  (storageKey === "mori_lang" ? currentLang : SELECT_DEFAULTS[storageKey]);

// Labels come from the selected item, which updateLanguageUI already translated via data-i18n
function showSelectedLabel(storageKey: string, text: HTMLElement, menu: HTMLElement) {
  const val = selectValue(storageKey);
  const item =
    menu.querySelector(`[data-value="${val}"]`) ||
    menu.querySelector(".dropdown-item");
  if (item) text.textContent = item.textContent.trim();
}

export function setupCustomSelect(
  selectId: string,
  storageKey: string,
  textId: string,
  menuId: string,
) {
  const select = document.getElementById(selectId);
  const text = document.getElementById(textId);
  const menu = document.getElementById(menuId);
  if (!select || !text || !menu) return;

  showSelectedLabel(storageKey, text, menu);

  select.addEventListener("click", (e) => {
    e.stopPropagation();

    // Close other dropdowns
    document.querySelectorAll(".dropdown-menu").forEach((m) => {
      if (m !== menu) m.classList.add("hidden");
    });
    document.querySelectorAll(".settings-item").forEach((s) => {
      s.classList.remove("active-dropdown");
    });

    menu.classList.toggle("hidden");

    if (!menu.classList.contains("hidden")) {
      select.closest(".settings-item")?.classList.add("active-dropdown");
      menu.classList.remove("open-up");

      const selectRect = select.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const viewportHeight = window.innerHeight;
      const spaceBelow = viewportHeight - selectRect.bottom - 16;
      const spaceAbove = selectRect.top - 16;

      // Flip upward only if overflowing bottom AND there is more space above
      if (menuRect.bottom > viewportHeight - 16 && spaceAbove > spaceBelow) {
        menu.classList.add("open-up");
      }

      // Ensure active item is visible in scrollable dropdown
      const activeVal = selectValue(storageKey);
      const activeItem = menu.querySelector(`[data-value="${activeVal}"]`);
      if (activeItem) {
        activeItem.scrollIntoView({ block: "nearest" });
      }
    } else {
      select.closest(".settings-item")?.classList.remove("active-dropdown");
      menu.classList.remove("open-up");
    }
  });

  menu.querySelectorAll(".dropdown-item").forEach((item) => {
    item.addEventListener("click", (e) => {
      e.stopPropagation();
      const val = item.getAttribute("data-value")!;
      localStorage.setItem(storageKey, val);
      syncSettingToNative(storageKey, val);
      text.textContent = item.textContent;
      menu.classList.add("hidden");
      menu.classList.remove("open-up");
      select.closest(".settings-item")?.classList.remove("active-dropdown");

      if (storageKey === "mori_accent") applyColorAccent();
      if (storageKey === "mori_font") applyFont();
      if (storageKey === "mori_lang") switchLanguage(val);
      if (storageKey === "mori_anim_speed") applyAnimSpeed();
      if (storageKey === "mori_text_size") applyTextSize();
      if (storageKey === "mori_glassmorphism") applyGlassmorphism();
      if (storageKey === "mori_ui_corner") applyUiCorner();
      if (storageKey === "mori_sound_pack") previewSound(val);

      if (storageKey === "mori_filename") {
        const customFilenameBox = document.getElementById("customFilenameBox");
        const customFilenameInput = document.getElementById(
          "customFilenameInput",
        ) as HTMLInputElement;
        if (val === "custom") {
          customFilenameBox?.classList.remove("hidden");
          if (customFilenameInput) {
            customFilenameInput.value =
              localStorage.getItem("mori_filename_custom") ||
              "{platform}_{date}_{num}";
            customFilenameInput.focus();
          }
        } else {
          customFilenameBox?.classList.add("hidden");
        }
      }

      const labelText =
        select.closest(".settings-item")?.querySelector(".settings-title span")
          ?.textContent || "Setting";
      showToast(`${labelText}: ${item.textContent.trim()}`);
    });
  });
}

export function updateCustomSelectsUI() {
  // lockType is wired up in authManager but its label still follows the language
  for (const [id, key] of [...CUSTOM_SELECTS, ["lockType", "mori_lock_type"]]) {
    const text = document.getElementById(`${id}Text`);
    const menu = document.getElementById(`${id}Menu`);
    if (text && menu) showSelectedLabel(key, text, menu);
  }

  const customFilenameBox = document.getElementById("customFilenameBox");
  const customFilenameInput = document.getElementById(
    "customFilenameInput",
  ) as HTMLInputElement;
  if (customFilenameBox && customFilenameInput) {
    if (localStorage.getItem("mori_filename") === "custom") {
      customFilenameBox.classList.remove("hidden");
      customFilenameInput.value =
        localStorage.getItem("mori_filename_custom") ||
        "{platform}_{date}_{num}";
    } else {
      customFilenameBox.classList.add("hidden");
    }
  }

  updateDlStatsDisplay();
}

export function updateLanguageUI() {
  const lang = translations[currentLang] || translations["en"];
  const fallback = translations["en"] || {};
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n")!;
    const val = lang?.[key] ?? fallback[key];
    if (val !== undefined) el.textContent = val;
  });
  document.querySelectorAll<HTMLInputElement>("[data-i18n-placeholder]").forEach((el) => {
    const key = el.getAttribute("data-i18n-placeholder")!;
    const val = lang?.[key] ?? fallback[key];
    if (val !== undefined) el.placeholder = val;
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    const key = el.getAttribute("data-i18n-aria")!;
    const val = lang?.[key] ?? fallback[key];
    if (val !== undefined) el.setAttribute("aria-label", val);
  });
  document.querySelectorAll("[data-i18n-title]").forEach((el) => {
    const key = el.getAttribute("data-i18n-title")!;
    const val = lang?.[key] ?? fallback[key];
    if (val !== undefined) el.setAttribute("title", val);
  });

  if (currentLangDisplay) {
    const langNames: Record<string, string> = {
      en: "English",
      ckb: "کوردی",
      id: "Indonesia",
      ja: "日本語",
      ko: "한국어",
      zh: "中文 (简体)",
      ar: "العربية",
      ru: "Русский",
      tl: "Tagalog",
      hi: "हिन्दी",
      es: "Español",
    };
    currentLangDisplay.textContent = langNames[currentLang] || "English";
  }

  document.documentElement.lang = currentLang;
  document.documentElement.setAttribute(
    "dir",
  currentLang === "ar" || currentLang === "ckb" ? "rtl" : "ltr",
  );
  
  updateCustomSelectsUI();
  setUtilsState({ currentLang });
}

export function switchLanguage(lang: string) {
  setCurrentLang(lang);
  localStorage.setItem("mori_lang", lang);
  syncSettingToNative("mori_lang", lang);
  setUIState({ currentLang });
  setUtilsState({ currentLang });
  updateLanguageUI();
  renderHistory(onHistoryItemClick, onHistoryDeleteClick);
  window.dispatchEvent(
    new CustomEvent("mori_language_changed", { detail: { lang } }),
  );

  let msg = "Language updated";
  if (currentLang === "id") msg = "Bahasa diperbarui";
  else if (currentLang === "ckb") msg = "زمان بەسەرکەوتوویی گۆڕا";
  else if (currentLang === "ja") msg = "言語を更新しました";
  else if (currentLang === "ko") msg = "언어가 변경되었습니다";
  else if (currentLang === "zh") msg = "语言已更新";
  else if (currentLang === "ar") msg = "تم تحديث اللغة";
  else if (currentLang === "ru") msg = "Язык обновлен";
  else if (currentLang === "tl") msg = "Na-update ang wika";
  else if (currentLang === "hi") msg = "भाषा अपडेट हो गई";
  else if (currentLang === "es") msg = "Idioma actualizado";
  showToast(msg);
}

export function initLanguageAndNavigation() {
  // Dropdowns
  setupCustomSelect("languageSelect", "mori_lang", "currentLangDisplay", "languageMenu");
  for (const [id, key] of CUSTOM_SELECTS)
    setupCustomSelect(`${id}Select`, key, `${id}Text`, `${id}Menu`);

  const customFilenameInput = document.getElementById("customFilenameInput");
  if (customFilenameInput) {
    customFilenameInput.addEventListener("input", (e) => {
      const val = (e.target as HTMLInputElement).value.trim();
      localStorage.setItem("mori_filename_custom", val);
      syncSettingToNative("mori_filename_custom", val);
    });
  }

  // Sub-page navigation
  document.addEventListener("click", (e) => {
    const menuItem = (e.target as Element).closest(
      ".settings-menu-item, [data-target]",
    );
    if (menuItem) {
      const targetId = menuItem.getAttribute("data-target");
      if (targetId) {
        document
          .querySelectorAll(".settings-sub-page")
          .forEach((p) => p.classList.add("hidden"));
        const mainMenu = document.getElementById("settingsMainMenu");
        if (mainMenu) mainMenu.classList.add("hidden");
        const targetPage = document.getElementById(targetId);
        if (targetPage) targetPage.classList.remove("hidden");
      }
      return;
    }

    const backBtn = (e.target as Element).closest(".back-btn-settings");
    if (backBtn) {
      const backTarget = backBtn.getAttribute("data-back-target");
      document
        .querySelectorAll(".settings-sub-page")
        .forEach((p) => p.classList.add("hidden"));
      if (backTarget) {
        const targetPage = document.getElementById(backTarget);
        if (targetPage) targetPage.classList.remove("hidden");
      } else {
        const mainMenu = document.getElementById("settingsMainMenu");
        if (mainMenu) mainMenu.classList.remove("hidden");
      }
    }
  });

  // Reset settings
  const resetSettingsBtn = document.getElementById("resetSettingsBtn");
  if (resetSettingsBtn) {
    resetSettingsBtn.addEventListener("click", () => {
      const lang = translations[currentLang] || translations.en;
      showConfirm(
        lang["label-reset-settings"] || "Reset Settings",
        lang["confirm-reset-settings"] ||
          "Reset all settings to their defaults? This will not delete your history or downloaded files.",
        () => {
          const preserve = ["mori_history", "mori_dl_count", "mori_incognito"];
          const preserved: Record<string, string> = {};
          preserve.forEach((k) => {
            const v = localStorage.getItem(k);
            if (v !== null) preserved[k] = v;
          });
          Object.keys(localStorage)
            .filter(
              (k) => k.startsWith("mori_") && !k.startsWith("mori_counter_"),
            )
            .forEach((k) => localStorage.removeItem(k));
          Object.entries(preserved).forEach(([k, v]) =>
            localStorage.setItem(k, v),
          );
          showToast(lang["toast-reset-settings"] || "Settings reset to default");
          setTimeout(() => location.reload(), 800);
        },
      );
    });
  }

  // Report bug and request feature (WhatsApp or GitHub issue)
  const openFeedbackDialog = ({
    title,
    desc,
    ghTitle,
    ghBody,
    waText,
  }: {
    title: string;
    desc: string;
    ghTitle: string;
    ghBody: string;
    waText: string;
  }) => {
    const lang = translations[currentLang] || translations.en;
    const confirmOverlay = document.getElementById(
      "confirmOverlay",
    ) as HTMLElement & { _onDismissOutside?: (() => void) | null };
    const okConfirmBtn = document.getElementById("okConfirmBtn");
    const cancelConfirmBtn = document.getElementById("cancelConfirmBtn");

    showConfirm(
      title,
      desc,
      () => {
        const ghUrl = `https://github.com/coflyn/Mori/issues/new?title=${encodeURIComponent(ghTitle)}&body=${encodeURIComponent(ghBody)}`;
        showToast(lang["label-opening-github"] || "Opening GitHub Issues...");
        openExternalUrl(ghUrl);
      },
      () => {
        const text = encodeURIComponent(waText);
        const whatsappUrl = `whatsapp://send?phone=6285194858996&text=${text}`;
        const whatsappWebUrl = `https://wa.me/6285194858996?text=${text}`;
        showToast(lang["label-opening-wa"] || "Opening WhatsApp...");
        if (window.Capacitor?.isNativePlatform?.()) {
          openExternalUrl(whatsappUrl);
        } else {
          openExternalUrl(whatsappWebUrl);
        }
      },
    );

    if (okConfirmBtn) {
      okConfirmBtn.textContent = lang["btn-github-issue"] || "GitHub Issue";
      okConfirmBtn.classList.add("neutral-btn");
    }
    if (cancelConfirmBtn) {
      cancelConfirmBtn.textContent = lang["btn-whatsapp"] || "WhatsApp";
      cancelConfirmBtn.classList.add("neutral-btn");
    }
    if (confirmOverlay) {
      confirmOverlay._onDismissOutside = () => {
        confirmOverlay.classList.add("hidden");
        confirmOverlay.style.display = "none";
        confirmOverlay._onDismissOutside = null;
      };
    }
  };

  reportBugBtn?.addEventListener("click", () => {
    const lang = translations[currentLang] || translations.en;
    const deviceInfo = `Model: ${navigator.userAgent}\nPlatform: ${platformVal?.textContent || "Unknown"}\nVersion: ${APP_VERSION}`;
    openFeedbackDialog({
      title: lang["label-reportbug"] || "Report a Bug",
      desc:
        lang["report-bug-desc"] ||
        "Choose where you want to send your bug report:",
      ghTitle: "[Bug]: ",
      ghBody: `### Bug Description\n\n[Describe the issue here]\n\n### Device Info\n\`\`\`\n${deviceInfo}\n\`\`\``,
      waText: `Hi coflyn, I found a bug in Mori App:\n\n[BUG DESCRIPTION HERE]\n\n---\nDevice Info:\n${deviceInfo}`,
    });
  });

  document
    .getElementById("requestFeatureBtn")
    ?.addEventListener("click", () => {
      const lang = translations[currentLang] || translations.en;
      openFeedbackDialog({
        title: lang["label-requestfeature"] || "Request Feature",
        desc:
          lang["request-feature-desc"] ||
          "Choose where you want to send your feature request:",
        ghTitle: "[Feature]: ",
        ghBody: `### Feature Request\n\n[Describe the feature or platform you want to add]\n\n### Version\n${APP_VERSION} (${platformVal?.textContent || "Unknown"})`,
        waText: `Hi coflyn, I would like to request a feature for Mori App (${APP_VERSION}):\n\n[FEATURE IDEA HERE]`,
      });
    });

  // WhatsApp channel
  const waChannelAboutBtn = document.getElementById("waChannelAboutBtn");
  waChannelAboutBtn?.addEventListener("click", (e) => {
    e.preventDefault();
    openExternalUrl("https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A");
  });

  // Close dropdowns when clicking outside
  document.addEventListener("click", () => {
    document
      .querySelectorAll(".dropdown-menu")
      .forEach((m) => m.classList.add("hidden"));
    document
      .querySelectorAll(".settings-item.active-dropdown")
      .forEach((s) => s.classList.remove("active-dropdown"));
  });
}
