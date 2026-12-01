import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

console.log("Running settings & WhatsApp channel integration tests...");

const rootDir = process.cwd();

// 1. Verify appearance.js defaults
const appearanceContent = fs.readFileSync(
  path.join(rootDir, "public/js/modules/settings/appearance.js"),
  "utf8"
);
assert.match(
  appearanceContent,
  /localStorage\.getItem\("mori_text_size"\)\s*\|\|\s*"small"/,
  "mori_text_size default in appearance.js must be 'small'"
);
assert.match(
  appearanceContent,
  /localStorage\.getItem\("mori_ui_corner"\)\s*\|\|\s*"sharp"/,
  "mori_ui_corner default in appearance.js must be 'sharp'"
);

// 2. Verify language.js defaults
const languageContent = fs.readFileSync(
  path.join(rootDir, "public/js/modules/settings/language.js"),
  "utf8"
);
assert.match(
  languageContent,
  /storageKey === "mori_text_size"\s*\?\s*"small"/,
  "setupCustomSelect mori_text_size default must be 'small'"
);
assert.match(
  languageContent,
  /storageKey === "mori_ui_corner"\s*\?\s*"sharp"/,
  "setupCustomSelect mori_ui_corner default must be 'sharp'"
);
assert.match(
  languageContent,
  /localStorage\.getItem\("mori_text_size"\)\s*\|\|\s*"small"/,
  "updateLanguageUI mori_text_size default must be 'small'"
);
assert.match(
  languageContent,
  /localStorage\.getItem\("mori_ui_corner"\)\s*\|\|\s*"sharp"/,
  "updateLanguageUI mori_ui_corner default must be 'sharp'"
);

// 3. Verify public/index.html elements
const htmlContent = fs.readFileSync(
  path.join(rootDir, "public/index.html"),
  "utf8"
);
const waUrl = "https://whatsapp.com/channel/0029VbDXoqs6mYPSVp4UcT2A";

// Check default dropdown display in HTML
assert.ok(
  htmlContent.includes('id="textSizeText" data-i18n="text-small">Small</div>'),
  "HTML must default textSizeText to Small with data-i18n='text-small'"
);
assert.ok(
  htmlContent.includes('id="cornerText"\n                    data-i18n="corner-sharp"\n                  >\n                    Sharp (4px)'),
  "HTML must default cornerText to Sharp (4px) with data-i18n='corner-sharp'"
);

// Check About & Help WhatsApp Channel link
assert.ok(
  htmlContent.includes('id="waChannelAboutBtn"'),
  "HTML must have #waChannelAboutBtn"
);
assert.ok(
  htmlContent.includes(waUrl),
  `HTML must contain WhatsApp channel url ${waUrl}`
);

// Check User Guide WhatsApp Channel item
assert.ok(
  htmlContent.includes('id="guideWaChannelBtn"'),
  "HTML must have #guideWaChannelBtn"
);

// Check Tools Auto-Clean Toggle in Storage settings
assert.ok(
  htmlContent.includes('id="toolsAutoCleanToggle"'),
  "HTML must contain #toolsAutoCleanToggle"
);
assert.ok(
  htmlContent.includes('data-i18n="label-tools-autoclean"'),
  "HTML must contain data-i18n='label-tools-autoclean'"
);

// 4. Verify storage.js tools auto-clean handling
const storageContent = fs.readFileSync(
  path.join(rootDir, "public/js/modules/settings/storage.js"),
  "utf8"
);
assert.match(
  storageContent,
  /localStorage\.getItem\("mori_tools_auto_clean"\)\s*!==\s*"false"/,
  "storage.js must check mori_tools_auto_clean default true"
);
assert.ok(
  storageContent.includes("clearToolsTempCache"),
  "storage.js must import and call clearToolsTempCache"
);

// 5. Verify tools index.js exports clearToolsTempCache
const toolsContent = fs.readFileSync(
  path.join(rootDir, "public/js/modules/tools/index.js"),
  "utf8"
);
assert.ok(
  toolsContent.includes("export async function clearToolsTempCache"),
  "tools/index.js must export clearToolsTempCache"
);

// 6. Verify i18n locales
const locales = ["ar", "en", "hi", "id", "ja", "ko", "ru", "tl", "zh"];
const requiredKeys = [
  "btn-join",
  "guide-wa-action",
  "guide-wa-channel",
  "label-community",
  "label-whatsapp-channel",
  "label-tools-autoclean",
  "toast-tools-autoclean-on",
  "toast-tools-autoclean-off",
];

for (const loc of locales) {
  const locFile = fs.readFileSync(
    path.join(rootDir, `public/js/i18n/locales/${loc}.js`),
    "utf8"
  );
  for (const k of requiredKeys) {
    assert.ok(
      locFile.includes(`"${k}":`),
      `Locale ${loc}.js must contain key "${k}"`
    );
  }
}

// 5. Verify documentation
const guideMd = fs.readFileSync(path.join(rootDir, "GUIDE.md"), "utf8");
assert.ok(
  guideMd.includes(waUrl),
  `GUIDE.md must contain WhatsApp channel url ${waUrl}`
);

const readmeMd = fs.readFileSync(path.join(rootDir, "README.md"), "utf8");
assert.ok(
  readmeMd.includes(waUrl),
  `README.md must contain WhatsApp channel url ${waUrl}`
);

console.log("All settings and WhatsApp channel integration tests passed successfully!");

