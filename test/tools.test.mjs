import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sniffWebMedia, cleanUnescapeUrl } from "../public/js/modules/tools/sniffer.ts";
import { findTikTokUser } from "../public/js/modules/tools/tiktokFinder.ts";
import { formatTimestamp, searchAnimeScene } from "../public/js/modules/tools/animeSearch.ts";
import { convertImage } from "../public/js/modules/tools/imageConverter.ts";
import { audioBufferToWav, extractAudioFromVideoFile } from "../public/js/modules/tools/audioExtractor.ts";
import { compressPdfFile, readPdfImage } from "../public/js/modules/tools/pdfCompressor.ts";
import { imagesToPdf } from "../public/js/modules/tools/imageToPdf.ts";
import { pdfToImages } from "../public/js/modules/tools/pdfToImage.ts";
import {
  convertVideoFps,
  getVideoInfo,
  getSupportedVideoMime,
  injectWebmDuration,
  patchMp4Duration,
  patchMediaDuration,
} from "../public/js/modules/tools/fpsConverter.ts";
import {
  compressVideo,
  estimateCompressedSize,
  getVideoInfo as getCompressorVideoInfo,
} from "../public/js/modules/tools/videoCompressor.ts";
import {
  checkAllUsernames,
  CHECKER_PLATFORMS,
  toDomainLabel,
} from "../public/js/modules/tools/usernameChecker.ts";

// Mock localStorage
if (!globalThis.localStorage) {
  const store = {};
  globalThis.localStorage = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => {
      store[k] = String(v);
    },
    removeItem: (k) => {
      delete store[k];
    },
  };
}

// Invalid inputs validation
await assert.rejects(async () => {
  await sniffWebMedia("");
});
await assert.rejects(async () => {
  await findTikTokUser("");
});

// Stargon URL unescape tests
assert.equal(
  cleanUnescapeUrl("https:\\/\\/example.com\\/video.mp4?a=1\\u0026b=2&amp;c=3"),
  "https://example.com/video.mp4?a=1&b=2&c=3",
);

// Timestamp formatting & Anime Scene Search validation
assert.equal(formatTimestamp(0), "00:00");
assert.equal(formatTimestamp(65), "01:05");
assert.equal(formatTimestamp(279.7), "04:39");

await assert.rejects(async () => {
  await searchAnimeScene("");
});
await assert.rejects(async () => {
  await searchAnimeScene("invalid-url");
});

// Image Converter and Audio Extractor validation
await assert.rejects(async () => {
  await convertImage(null, {});
});
await assert.rejects(async () => {
  await extractAudioFromVideoFile(null);
});
await assert.rejects(
  async () => {
    const hugeBlob = new Blob([]);
    Object.defineProperty(hugeBlob, "size", { value: 250 * 1024 * 1024 });
    await extractAudioFromVideoFile(hugeBlob);
  },
  {
    message: /too large/i,
  },
);

// AudioBuffer to WAV encoder check
const mockAudioBuffer = {
  numberOfChannels: 2,
  sampleRate: 44100,
  duration: 1.0,
  getChannelData: (ch) => new Float32Array(44100),
};
const wavBlob = audioBufferToWav(mockAudioBuffer, true);
assert.ok(wavBlob);
assert.equal(wavBlob.type, "audio/wav");
assert.equal(wavBlob.size, 44 + 44100 * 2 * 2);

// PDF Compressor validation
await assert.rejects(async () => {
  await compressPdfFile(null);
});

// Only plain RGB and gray images may be re-encoded, anything else would change how the PDF looks
const pdfLib = {};
new Function("exports", "module", readFileSync(new URL("../public/js/vendor/pdf-lib.min.js", import.meta.url), "utf8"))(pdfLib, {});
const pdfContext = (await pdfLib.PDFDocument.create()).context;
const readImage = (extra) =>
  readPdfImage(
    pdfContext.stream(new Uint8Array(4), {
      Subtype: "Image", Width: 10, Height: 20, BitsPerComponent: 8, ColorSpace: "DeviceRGB", Filter: "DCTDecode", ...extra,
    }),
    pdfLib,
  );
assert.deepEqual(readImage({}), { channels: 3, width: 10, height: 20, jpeg: true });
assert.deepEqual(readImage({ ColorSpace: "DeviceGray", Filter: ["FlateDecode"] }), { channels: 1, width: 10, height: 20, jpeg: false });
for (const unsafe of [
  { ColorSpace: "DeviceCMYK" },
  { ImageMask: true },
  { BitsPerComponent: 1 },
  { Filter: "JPXDecode" },
  { Filter: "FlateDecode", DecodeParms: { Predictor: 15 } },
  { Decode: [1, 0, 1, 0, 1, 0] },
  { Mask: [0, 10, 0, 10, 0, 10] },
]) {
  assert.equal(readImage(unsafe), null, JSON.stringify(unsafe));
}

// Username Checker & Domain validation
assert.ok(Array.isArray(CHECKER_PLATFORMS));
assert.ok(CHECKER_PLATFORMS.length >= 25);
assert.ok(CHECKER_PLATFORMS.some((p) => p.id === "domain_com" && p.isDomain));
assert.ok(CHECKER_PLATFORMS.some((p) => p.id === "domain_id" && p.isDomain));
assert.ok(CHECKER_PLATFORMS.some((p) => p.id === "snapchat"));
assert.ok(CHECKER_PLATFORMS.some((p) => p.id === "duolingo"));
assert.ok(CHECKER_PLATFORMS.some((p) => p.id === "wattpad"));
assert.equal(toDomainLabel("co_flyn"), "co-flyn");
assert.equal(toDomainLabel("___"), "");

await assert.rejects(async () => {
  await checkAllUsernames("");
});
await assert.rejects(async () => {
  await checkAllUsernames(null);
});

// Video FPS Converter validation
assert.equal(typeof getSupportedVideoMime(), "string");

await assert.rejects(
  async () => {
    await convertVideoFps(null);
  },
  { message: /Invalid video file provided/i },
);

await assert.rejects(
  async () => {
    await getVideoInfo(null);
  },
  { message: /Invalid video file provided/i },
);

const testBlob = new Blob(["video-content"], { type: "video/mp4" });
const dummyInfo = await getVideoInfo(testBlob);
assert.equal(dummyInfo.size, testBlob.size);

await assert.rejects(
  async () => {
    const hugeBlob = new Blob([]);
    Object.defineProperty(hugeBlob, "size", { value: 250 * 1024 * 1024 });
    await convertVideoFps(hugeBlob);
  },
  { message: /too large/i },
);

await assert.rejects(
  async () => {
    await convertVideoFps(testBlob, { targetFps: 0 });
  },
  { message: /Target FPS must be an integer between 1 and 120/i },
);

await assert.rejects(
  async () => {
    await convertVideoFps(testBlob, { targetFps: 150 });
  },
  { message: /Target FPS must be an integer between 1 and 120/i },
);

await assert.rejects(
  async () => {
    await convertVideoFps(testBlob, { targetFps: 30 });
  },
  { message: /requires a DOM environment/i },
);

await assert.rejects(
  async () => {
    // Custom FPS (e.g. 48 FPS, 75 FPS) passes parameter check and proceeds to DOM check
    await convertVideoFps(testBlob, { targetFps: 48 });
  },
  { message: /requires a DOM environment/i },
);

await assert.rejects(
  async () => {
    await convertVideoFps(testBlob, { targetFps: "75" });
  },
  { message: /requires a DOM environment/i },
);

// WebM Duration Injection validation
const nonWebmBlob = new Blob(["dummy"], { type: "video/mp4" });
const sameBlob = await injectWebmDuration(nonWebmBlob, 10);
assert.equal(sameBlob, nonWebmBlob);

// Synthetic WebM header with EBML + Segment + Info (without Duration)
const rawWebm = new Uint8Array([
  0x1a, 0x45, 0xdf, 0xa3, 0x84, 0x01, 0x02, 0x03, 0x04, // EBML
  0x18, 0x53, 0x80, 0x67, 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, // Segment
  0x15, 0x49, 0xa9, 0x66, 0x87, 0x2a, 0xd7, 0xb1, 0x83, 0x0f, 0x42, 0x40, // Info (TimecodeScale = 1ms)
  0x1f, 0x43, 0xb6, 0x75, 0x84, 0xaa, 0xbb, 0xcc, 0xdd, // Cluster
]);
const webmBlob = new Blob([rawWebm], { type: "video/webm" });
const patchedBlob = await injectWebmDuration(webmBlob, 12.5);
assert.equal(patchedBlob.type, "video/webm");
assert.equal(patchedBlob.size, webmBlob.size + 7); // Injected 7-byte Duration element
const patchedBuffer = await patchedBlob.arrayBuffer();
const patchedBytes = new Uint8Array(patchedBuffer);
assert.equal(patchedBytes[21], 0x15); // Info ID
assert.equal(patchedBytes[22], 0x49);
assert.equal(patchedBytes[23], 0xa9);
assert.equal(patchedBytes[24], 0x66);
assert.equal(patchedBytes[25] & 0x7f, 14); // 7 + 7 bytes
assert.equal(patchedBytes[26], 0x44); // Duration ID
assert.equal(patchedBytes[27], 0x89);
const patchedDur = new DataView(patchedBuffer).getFloat32(29, false);
assert.equal(patchedDur, 12500); // 12.5s = 12500ms

// MP4 Duration Patching validation
const rawMp4 = new Uint8Array(200);
const mp4Dv = new DataView(rawMp4.buffer);
// moov box
mp4Dv.setUint32(0, 150);
mp4Dv.setUint8(4, 0x6d); mp4Dv.setUint8(5, 0x6f); mp4Dv.setUint8(6, 0x6f); mp4Dv.setUint8(7, 0x76);
// mvhd box inside moov
mp4Dv.setUint32(8, 108);
mp4Dv.setUint8(12, 0x6d); mp4Dv.setUint8(13, 0x76); mp4Dv.setUint8(14, 0x68); mp4Dv.setUint8(15, 0x64);
mp4Dv.setUint8(16, 0); // version 0
mp4Dv.setUint32(28, 1000); // timescale 1000
mp4Dv.setUint32(32, 1000); // initial fake duration 1000ms (1s)

const mp4Blob = new Blob([rawMp4], { type: "video/mp4" });
const patchedMp4Blob = await patchMediaDuration(mp4Blob, 18.0);
const patchedMp4Buffer = await patchedMp4Blob.arrayBuffer();
const patchedMp4Dv = new DataView(patchedMp4Buffer);
assert.equal(patchedMp4Dv.getUint32(32), 18000); // 18s = 18000ms at timescale 1000

// Only the header is patched; the rest of a big file must come back unchanged
const bigTail = new Uint8Array(2 * 1024 * 1024).map((_, i) => i % 251);
const bigPatched = await patchMediaDuration(new Blob([rawMp4, bigTail], { type: "video/mp4" }), 18.0);
const bigBytes = Buffer.from(await bigPatched.arrayBuffer());
assert.equal(bigBytes.readUInt32BE(32), 18000);
assert.ok(bigBytes.subarray(rawMp4.length).equals(Buffer.from(bigTail)));

// Video Compressor validation
const est1 = estimateCompressedSize(20 * 1024 * 1024, 60, "medium");
assert.ok(est1.estimatedBytes > 0);
assert.equal(typeof est1.percentReduction, "number");
assert.equal(typeof est1.targetBitrate, "number");

const estMuted = estimateCompressedSize(20 * 1024 * 1024, 60, "custom", {
  scale: 0.75,
  bitrate: 2200000,
  muteAudio: true,
});
assert.ok(estMuted.estimatedBytes < est1.estimatedBytes);

await assert.rejects(
  async () => {
    await compressVideo(null);
  },
  { message: /Invalid video file provided/i },
);

await assert.rejects(
  async () => {
    await compressVideo(testBlob, { level: "medium" });
  },
  { message: /requires a DOM environment/i },
);

const compressorInfo = await getCompressorVideoInfo(testBlob);
assert.equal(compressorInfo.size, testBlob.size);

// Images to PDF validation
await assert.rejects(
  async () => {
    await imagesToPdf(null);
  },
  { message: /No image files provided/i },
);

await assert.rejects(
  async () => {
    await imagesToPdf([]);
  },
  { message: /No image files provided/i },
);

await assert.rejects(
  async () => {
    await imagesToPdf(["not-a-file"]);
  },
  { message: /Invalid file at index/i },
);

await assert.rejects(
  async () => {
    const dummyImage = new Blob(["fake-img"], { type: "image/jpeg" });
    await imagesToPdf([dummyImage]);
  },
  { message: /requires a DOM environment/i },
);

// PDF to Images validation
await assert.rejects(
  async () => {
    await pdfToImages(null);
  },
  { message: /Invalid PDF file provided/i },
);

await assert.rejects(
  async () => {
    const dummyPdf = new Blob(["fake-pdf"], { type: "application/pdf" });
    await pdfToImages(dummyPdf);
  },
  { message: /requires a DOM environment/i },
);

console.log("All tools unit tests passed!");
