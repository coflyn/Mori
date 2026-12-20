// settings.js — settings orchestrator
import { syncAllSettingsToNative, initPlatformDisplay } from "./settings/nativeSync.ts";
import { initAppearance } from "./settings/appearance.ts";
import { initBehaviorSettings } from "./settings/behavior.ts";
import { updateStorageInfo, initStorageSettings } from "./settings/storage.ts";
import { updateLanguageUI, initLanguageAndNavigation } from "./settings/language.ts";
import { initDiagnostics } from "./settings/diagnostics.ts";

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
