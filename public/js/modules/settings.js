// settings.js — settings orchestrator and barrel facade
import {
  syncSettingToNative,
  syncAllSettingsToNative,
  initPlatformDisplay,
} from "./settings/nativeSync.js";
import {
  applyColorAccent,
  applyFont,
  applyAnimSpeed,
  applyTextSize,
  applyGlassmorphism,
  applyUiCorner,
  initAppearance,
} from "./settings/appearance.js";
import { initBehaviorSettings } from "./settings/behavior.js";
import {
  customPath,
  customMusicPath,
  updateDlStatsDisplay,
  getFolderSize,
  updateStorageInfo,
  clearCacheSilently,
  initStorageSettings,
} from "./settings/storage.js";
import {
  updateCustomSelectsUI,
  updateLanguageUI,
  switchLanguage,
  initLanguageAndNavigation,
} from "./settings/language.js";
import { initDiagnostics } from "./settings/diagnostics.js";

// Re-export all public API symbols for complete backward compatibility
export {
  syncSettingToNative,
  syncAllSettingsToNative,
  applyColorAccent,
  updateDlStatsDisplay,
  applyAnimSpeed,
  applyTextSize,
  applyGlassmorphism,
  applyUiCorner,
  applyFont,
  customPath,
  customMusicPath,
  clearCacheSilently,
  updateCustomSelectsUI,
  updateLanguageUI,
  getFolderSize,
  updateStorageInfo,
  switchLanguage,
};

// Orchestrate domain initializations on startup
initPlatformDisplay();
initAppearance();
initBehaviorSettings();
initStorageSettings();
initLanguageAndNavigation();
initDiagnostics();

// Initial lifecycle checks and UI synchronizations
updateLanguageUI();
updateStorageInfo();
syncAllSettingsToNative();
// Quick Save reads native prefs, so push setting changes whenever the app leaves the screen
document.addEventListener("visibilitychange", () => {
  if (document.hidden) syncAllSettingsToNative();
});
