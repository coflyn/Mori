// settings.js — settings orchestrator
import { syncAllSettingsToNative, initPlatformDisplay } from "./settings/nativeSync.js";
import { initAppearance } from "./settings/appearance.js";
import { initBehaviorSettings } from "./settings/behavior.js";
import { updateStorageInfo, initStorageSettings } from "./settings/storage.js";
import { updateLanguageUI, initLanguageAndNavigation } from "./settings/language.js";
import { initDiagnostics } from "./settings/diagnostics.js";

initPlatformDisplay();
initAppearance();
initBehaviorSettings();
initStorageSettings();
initLanguageAndNavigation();
initDiagnostics();

updateLanguageUI();
updateStorageInfo();
syncAllSettingsToNative();
// Quick Save reads native prefs, so push setting changes whenever the app leaves the screen
document.addEventListener("visibilitychange", () => {
  if (document.hidden) syncAllSettingsToNative();
});
