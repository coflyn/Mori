// behavior.js — switches, toggles, network options, and interaction feedback
import { translations, t } from "../../i18n/index.ts";
import {
  showToast,
  triggerHaptic,
  requestWakeLock,
  releaseWakeLock,
  CapacitorHttp,
} from "../../utils/index.ts";
import { renderHistory } from "../../ui.ts";
import { onHistoryItemClick, onHistoryDeleteClick } from "../history.ts";
import { currentLang } from "../core.ts";
import { syncSettingToNative } from "./nativeSync.ts";

// Binds a settings switch to its localStorage key and shows the toast-<toast>-on/off message
function bindToggle(
  id: string,
  key: string,
  defaultOn: boolean,
  toast: string,
  onChange?: (on: boolean) => void,
) {
  const toggle = document.getElementById(id) as HTMLInputElement | null;
  if (!toggle) return;
  toggle.checked = defaultOn
    ? localStorage.getItem(key) !== "false"
    : localStorage.getItem(key) === "true";
  toggle.addEventListener("change", () => {
    const on = toggle.checked;
    localStorage.setItem(key, String(on));
    onChange?.(on);
    const lang = translations[currentLang] || translations.en;
    showToast(lang[`toast-${toast}-${on ? "on" : "off"}`]);
  });
}

export function initBehaviorSettings() {
  // Shows or hides a sub-setting that only applies while its parent switch is on
  const showWhenOn = (itemId: string, key: string) => {
    const item = document.getElementById(itemId);
    if (item)
      item.style.display =
        localStorage.getItem(key) !== "false" ? "flex" : "none";
  };
  showWhenOn("soundPackItem", "mori_download_sound");
  showWhenOn("maxRetryItem", "mori_auto_retry");

  if (!window.Capacitor?.isNativePlatform?.()) {
    for (const id of ["hapticToggle", "saveToPhotosToggle", "notificationsToggle"]) {
      const item = document.getElementById(id)?.closest<HTMLElement>(".settings-item");
      if (item) item.style.display = "none";
    }
  }

  bindToggle("incognitoToggle", "mori_incognito", false, "incognito");
  bindToggle("autoPasteToggle", "mori_auto_paste", true, "autopaste");
  bindToggle("dataSaverToggle", "mori_data_saver", false, "datasaver", () =>
    renderHistory(onHistoryItemClick, onHistoryDeleteClick),
  );
  bindToggle("wifiOnlyToggle", "mori_wifi_only", false, "wifi");
  bindToggle("autoDownloadToggle", "mori_auto_download", false, "autodownload");
  bindToggle("autoAnalyzeToggle", "mori_auto_analyze", false, "autoanalyze");
  bindToggle("autoClearInputToggle", "mori_auto_clear_input", false, "autoclearinput");
  bindToggle("downloadSoundToggle", "mori_download_sound", true, "sound", () =>
    showWhenOn("soundPackItem", "mori_download_sound"),
  );
  bindToggle("autoRetryToggle", "mori_auto_retry", true, "autoretry", () =>
    showWhenOn("maxRetryItem", "mori_auto_retry"),
  );
  bindToggle("hapticToggle", "mori_haptic", false, "haptic");
  bindToggle("autoFolderToggle", "mori_auto_folder", true, "autofolder");
  bindToggle("saveToPhotosToggle", "mori_save_to_photos", true, "savephotos");
  bindToggle("keepAwakeToggle", "mori_keep_awake", false, "keepawake", (on) =>
    on ? requestWakeLock() : releaseWakeLock(),
  );
  bindToggle("cleanFilenameToggle", "mori_clean_filename", true, "clean-filename");
  bindToggle("skipDuplicateToggle", "mori_skip_duplicate", false, "skip-duplicate");
  bindToggle("notificationsToggle", "mori_notifications", true, "notifications");
  bindToggle("autoUpdateToggle", "mori_auto_update", true, "autoupdate");
  bindToggle("forceIpv4Toggle", "mori_force_ipv4", false, "forceipv4", (on) =>
    syncSettingToNative("mori_force_ipv4", on),
  );
  if (window.MoriMainBridge?.saveSetting) document.getElementById("forceIpv4Item")?.classList.remove("hidden");
  bindToggle("headerSpoofingToggle", "mori_header_spoofing", true, "anti403");
  bindToggle("cellularWarningToggle", "mori_cellular_warning", false, "cellularwarning");
  bindToggle("hideProgressToggle", "mori_hide_progress", false, "hide-progress");
  bindToggle("autoPlayToggle", "mori_autoplay", true, "autoplay");
  bindToggle("autoLoopToggle", "mori_loop", true, "autoloop");

  const privateDnsBtn = document.getElementById("privateDnsBtn");
  if (privateDnsBtn && window.MoriMainBridge?.openNetworkSettings) {
    privateDnsBtn.classList.remove("hidden");
    privateDnsBtn.addEventListener("click", () => {
      showToast(t("toast-private-dns"));
      window.MoriMainBridge.openNetworkSettings();
    });
  }

  // Latency Test Button
  const testLatencyBtn = document.getElementById("testLatencyBtn");
  if (testLatencyBtn) {
    testLatencyBtn.addEventListener("click", async () => {
      const resultVal = document.getElementById("latencyResultVal");
      if (resultVal) resultVal.textContent = "...";
      showToast(t("toast-latency-testing"));
      const start = Date.now();
      try {
        if (CapacitorHttp) {
          await CapacitorHttp.get({
            url: "https://api.github.com/zen",
            headers: { "User-Agent": "Mori-App" },
          });
        } else {
          await fetch("https://api.github.com/zen");
        }
        const duration = Date.now() - start;
        if (resultVal) resultVal.textContent = `${duration} ms`;
        showToast(t("toast-latency-result", { duration }));
      } catch (_) {
        if (resultVal) resultVal.textContent = "Error";
        showToast(t("toast-latency-failed"));
      }
    });
  }

  // Haptic Feedback for Interactive Elements
  document.addEventListener("click", (e) => {
    const interactive = (e.target as Element).closest(
      "button, .nav-item, .settings-item, .toggle-switch, .dropdown-item, .paste-btn, .clear-btn, .chip",
    );
    if (interactive) {
      triggerHaptic("medium");
    }
  });
}
