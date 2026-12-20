import assert from "node:assert/strict";
import {
  generateFileName,
  detectPlatform,
  extractQuality,
  getNextPlatformCounter,
  FILENAME_PRESETS,
  sanitizeTitle,
  resolveUniqueFileName,
  releaseFileName,
} from "../public/js/downloader/filename.ts";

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

// Quality extraction & fallback
assert.equal(extractQuality("1080p", ""), "1080p");
assert.equal(extractQuality("720p [MP4]", ""), "720p");
assert.equal(extractQuality("Video", "https://example.com/video_4k.mp4"), "4k");
assert.equal(extractQuality("320kbps", ""), "320kbps");
assert.equal(extractQuality("MP4", "https://example.com/file.mp4"), "na");
assert.equal(extractQuality("", ""), "na");
assert.equal(extractQuality(null, null), "na");

// Platform detection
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
assert.equal(detectPlatform("https://x.com/a/status/1", ""), "Twitter");
assert.equal(detectPlatform("https://fixupx.com/a/status/1", ""), "Twitter");
assert.equal(detectPlatform("https://box.com/x.com", ""), "Media");
assert.equal(detectPlatform("https://t.co/abc", ""), "Media");
assert.equal(detectPlatform("https://www.apple.com/iphone", ""), "Media");
assert.equal(detectPlatform("https://music.apple.com/us/album/1", ""), "AppleMusic");
assert.equal(detectPlatform("https://www.iesdouyin.com/share/video/1", ""), "TikTok");
assert.equal(detectPlatform("", "https://p16-sign.tiktokcdn.com/a.jpg"), "TikTok");
assert.equal(detectPlatform("www.instagr.am/p/1", ""), "Instagram");

// Counter persistence, increment, and minimum 3 digits
assert.equal(getNextPlatformCounter("TikTok"), "001");
assert.equal(getNextPlatformCounter("TikTok"), "002");
assert.equal(getNextPlatformCounter("Instagram"), "001");
assert.equal(getNextPlatformCounter("TikTok"), "003");
assert.equal(localStorage.getItem("mori_counter_tiktok"), "3");
assert.equal(localStorage.getItem("mori_counter_instagram"), "1");

// Filename Preset 1: platform_date_number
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

// Filename Preset 2: platform_time_number
localStorage.setItem("mori_filename", "platform_time_number");
const fn2 = generateFileName(
  "My Video",
  "mp4",
  "https://www.tiktok.com/@user/123",
  null,
  "1080p",
);
assert.match(fn2, /^TikTok_\d{2}-\d{2}-\d{2}_005\.mp4$/);

// Filename Preset 3: platform_quality_number (with quality and with fallback na)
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

// Filename Preset 4: platform_date_time_quality_number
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

// Custom template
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

// Legacy presets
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

// Title sanitizing keeps non-Latin scripts (regression: they used to collapse to "Mori_Media")
assert.equal(sanitizeTitle("Привет мир", "MP4"), "Привет мир");
assert.equal(sanitizeTitle("مرحبا بالعالم", "MP4"), "مرحبا بالعالم");
assert.equal(sanitizeTitle("नमस्ते दुनिया", "MP4"), "नमस्ते दुनिया");
assert.equal(sanitizeTitle("สวัสดีชาวโลก", "MP4"), "สวัสดีชาวโลก");
assert.equal(sanitizeTitle("Café déjà vu", "MP4"), "Café déjà vu");
assert.equal(sanitizeTitle("日本語 タイトル 한국어", "MP4"), "日本語 タイトル 한국어");
assert.equal(sanitizeTitle("Lagu: Galau? <2026> #fyp", "MP4"), "Lagu Galau 2026");
assert.equal(sanitizeTitle("#fyp #viral", "MP4"), "Mori_Media");
assert.equal(sanitizeTitle("emoji 😀 test", "MP4"), "emoji test");

// Parallel downloads with the same name must each get their own file (regression: all got "_1")
{
  const disk = new Set(["Mori/TikTok/Mori_Media.mp4"]);
  const Filesystem = {
    stat: ({ path }) =>
      new Promise((res, rej) =>
        setTimeout(() => (disk.has(path) ? res({}) : rej(new Error("nf"))), Math.random() * 10),
      ),
  };
  const runs = await Promise.all(
    Array.from({ length: 5 }, () =>
      resolveUniqueFileName("Mori/TikTok", "Mori_Media.mp4", "mp4", ["EXTERNAL_STORAGE", "DOCUMENTS"], Filesystem, null),
    ),
  );
  const names = runs.map((r) => r.fileName);
  assert.equal(new Set(names).size, 5, `duplicate names: ${names.join(", ")}`);
  assert.ok(!names.includes("Mori_Media.mp4"));
  runs.forEach((r) => releaseFileName(r.reservedKey));
  const again = await resolveUniqueFileName("Mori/TikTok", "Mori_Media.mp4", "mp4", ["EXTERNAL_STORAGE"], Filesystem, null);
  assert.equal(again.fileName, "Mori_Media_1.mp4");
  releaseFileName(again.reservedKey);
}

console.log("All filename format tests passed!");
