import assert from "node:assert/strict";
import {
  generateFileName,
  detectPlatform,
  extractQuality,
  getNextPlatformCounter,
  FILENAME_PRESETS,
} from "../public/js/downloader/filename.js";

// Mock localStorage
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => {
    store[k] = String(v);
  },
  removeItem: (k) => {
    delete store[k];
  },
  clear: () => {
    Object.keys(store).forEach((k) => delete store[k]);
  },
};

// 1. Quality extraction & fallback
assert.equal(extractQuality("1080p", ""), "1080p");
assert.equal(extractQuality("720p [MP4]", ""), "720p");
assert.equal(extractQuality("Video", "https://example.com/video_4k.mp4"), "4k");
assert.equal(extractQuality("320kbps", ""), "320kbps");
assert.equal(extractQuality("MP4", "https://example.com/file.mp4"), "na");
assert.equal(extractQuality("", ""), "na");
assert.equal(extractQuality(null, null), "na");

// 2. Platform detection
assert.equal(
  detectPlatform("https://www.tiktok.com/@user/video/123", ""),
  "TikTok",
);
assert.equal(
  detectPlatform("https://www.instagram.com/reel/123", ""),
  "Instagram",
);
assert.equal(
  detectPlatform("https://www.youtube.com/watch?v=123", ""),
  "YouTube",
);
assert.equal(detectPlatform("https://unknown.com/file.mp4", ""), "Media");

// 3. Counter persistence, increment, and minimum 3 digits
assert.equal(getNextPlatformCounter("TikTok"), "001");
assert.equal(getNextPlatformCounter("TikTok"), "002");
assert.equal(getNextPlatformCounter("Instagram"), "001");
assert.equal(getNextPlatformCounter("TikTok"), "003");
assert.equal(localStorage.getItem("mori_counter_tiktok"), "3");
assert.equal(localStorage.getItem("mori_counter_instagram"), "1");

// 4. Filename Preset 1: platform_date_number
localStorage.setItem("mori_filename", "platform_date_number");
const now = new Date();
const pad = (n) => String(n).padStart(2, "0");
const expectedDate = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const fn1 = generateFileName(
  "My Video",
  "mp4",
  "https://www.tiktok.com/@user/123",
  null,
  "1080p",
);
assert.equal(fn1, `TikTok_${expectedDate}_004.mp4`);

// 5. Filename Preset 2: platform_time_number
localStorage.setItem("mori_filename", "platform_time_number");
const fn2 = generateFileName(
  "My Video",
  "mp4",
  "https://www.tiktok.com/@user/123",
  null,
  "1080p",
);
assert.match(fn2, /^TikTok_\d{2}-\d{2}-\d{2}_005\.mp4$/);

// 6. Filename Preset 3: platform_quality_number (with quality and with fallback na)
localStorage.setItem("mori_filename", "platform_quality_number");
const fn3a = generateFileName(
  "My Video",
  "mp4",
  "https://www.tiktok.com/@user/123",
  null,
  "1080p",
);
assert.equal(fn3a, "TikTok_1080p_006.mp4");
const fn3b = generateFileName(
  "My Video",
  "mp4",
  "https://www.tiktok.com/@user/123",
  null,
  "",
);
assert.equal(fn3b, "TikTok_na_007.mp4");

// 7. Filename Preset 4: platform_date_time_quality_number
localStorage.setItem("mori_filename", "platform_date_time_quality_number");
const fn4 = generateFileName(
  "My Video",
  "mp4",
  "https://www.tiktok.com/@user/123",
  null,
  "720p",
);
assert.match(
  fn4,
  new RegExp(
    `^TikTok_${expectedDate}_\\d{2}-\\d{2}-\\d{2}_720p_008\\.mp4$`,
  ),
);

// 8. Custom template
localStorage.setItem("mori_filename", "custom");
localStorage.setItem("mori_filename_custom", "{platform}_{num}_{quality}");
const fnCustom = generateFileName(
  "My Video",
  "mp4",
  "https://www.instagram.com/p/123",
  null,
  null,
);
assert.equal(fnCustom, "Instagram_002_na.mp4");

// 9. Legacy presets
localStorage.setItem("mori_filename", "title");
assert.equal(generateFileName("My Video", "mp4", "", "", ""), "My Video.mp4");
localStorage.setItem("mori_filename", "title-platform");
assert.equal(
  generateFileName(
    "My Video",
    "mp4",
    "https://www.youtube.com/watch?v=123",
    "",
    "",
  ),
  "My Video_YouTube.mp4",
);
localStorage.setItem("mori_filename", "title-date");
assert.equal(
  generateFileName("My Video", "mp4", "", "", ""),
  `My Video_${expectedDate}.mp4`,
);

console.log("All filename format tests passed!");
