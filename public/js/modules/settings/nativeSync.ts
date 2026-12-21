// nativeSync.js — native SharedPreferences bridge & platform inspection
import { platformVal } from "../core.ts";

// Copies one setting to Android SharedPreferences for background and share activities
export function syncSettingToNative(key: string, val: unknown) {
  if (window.MoriMainBridge?.saveSetting) {
    try {
      window.MoriMainBridge.saveSetting(key, String(val));
    } catch (e) {
      console.error("syncSettingToNative error", e);
    }
  }
}

export function syncAllSettingsToNative() {
  const keys = [
    "mori_lang",
    "mori_theme",
    "mori_font",
    "mori_prefer_server",
    "mori_download_path",
    "mori_music_path",
    "mori_auto_folder",
    "mori_filename",
    "mori_filename_custom",
    "mori_incognito",
    "mori_auto_download",
    "mori_wifi_only",
  ];
  keys.forEach((key) => {
    const val = localStorage.getItem(key);
    if (val !== null) {
      syncSettingToNative(key, val);
    }
  });
  // Sent even when unset, so a settings reset turns it off natively too
  syncSettingToNative("mori_force_ipv4", localStorage.getItem("mori_force_ipv4") === "true");
}

export function initPlatformDisplay() {
  if (!platformVal) return;

  const capPlatform = window.Capacitor?.getPlatform?.();
  if (capPlatform === "ios") {
    platformVal.textContent = "iOS";
  } else if (capPlatform === "android") {
    platformVal.textContent = "Android";
  } else {
    platformVal.textContent = "Web Browser";
  }
}
