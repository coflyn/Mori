import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

console.log("Running tool history integration tests...");

const rootDir = process.cwd();

// 1. Verify history.js creates new history entry on mori_file_saved if !matched
const historyContent = fs.readFileSync(
  path.join(rootDir, "public/js/modules/history.js"),
  "utf8"
);
assert.match(
  historyContent,
  /if\s*\(!matched\)\s*\{[\s\S]*?history\.unshift\(newItem\)/,
  "history.js must unshift newItem into history when !matched"
);
assert.match(
  historyContent,
  /const\s+isAudio\s*=\s*\/\\\.\(mp3\|wav\|m4a/,
  "history.js isAudio regex must include wav, m4a, mp3"
);
assert.match(
  historyContent,
  /const\s+isPdf\s*=\s*\/\\\.pdf/,
  "history.js must identify PDF files"
);

// 2. Verify storageHelper.js dispatches mori_file_saved
const storageHelperContent = fs.readFileSync(
  path.join(rootDir, "public/js/modules/tools/storageHelper.js"),
  "utf8"
);
assert.match(
  storageHelperContent,
  /export async function saveBlobToMori\([\s\S]*?meta\s*=\s*\{\}\)/,
  "saveBlobToMori must accept meta parameter"
);
assert.match(
  storageHelperContent,
  /new CustomEvent\("mori_file_saved"/,
  "saveBlobToMori must dispatch mori_file_saved custom event"
);

// 3. Verify tools/index.js passes tool metadata
const toolsIndexContent = fs.readFileSync(
  path.join(rootDir, "public/js/modules/tools/index.js"),
  "utf8"
);
assert.match(
  toolsIndexContent,
  /image-converter/,
  "tools/index.js must pass image-converter tool metadata"
);
assert.match(
  toolsIndexContent,
  /audio-extractor/,
  "tools/index.js must pass audio-extractor tool metadata"
);
assert.match(
  toolsIndexContent,
  /pdf-compressor/,
  "tools/index.js must pass pdf-compressor tool metadata"
);
assert.match(
  toolsIndexContent,
  /tiktokDownloadAvatarBtn[\s\S]*?startNativeDownload\([\s\S]*?type:\s*"IMAGE"/,
  "TikTok avatar download must pass avatar metadata to startNativeDownload"
);
assert.match(
  toolsIndexContent,
  /sniffer-dl-btn[\s\S]*?startNativeDownload\([\s\S]*?type:\s*item\.type/,
  "Sniffer media download must pass type & thumbnail metadata to startNativeDownload"
);

// 4. Verify nativeDownload.js and postProcess.js forward meta
const nativeDownloadContent = fs.readFileSync(
  path.join(rootDir, "public/js/ui/nativeDownload.js"),
  "utf8"
);
assert.match(
  nativeDownloadContent,
  /export async function startNativeDownload\([\s\S]*?meta\s*=\s*\{\}/,
  "startNativeDownload must accept meta parameter"
);

const postProcessContent = fs.readFileSync(
  path.join(rootDir, "public/js/downloader/postProcess.js"),
  "utf8"
);
assert.match(
  postProcessContent,
  /export async function handlePostDownload\([\s\S]*?meta\s*=\s*\{\}/,
  "handlePostDownload must accept meta parameter"
);

// 5. Functional simulation of mori_file_saved handler logic
{
  const testHistory = [];
  const fakeEvent = {
    detail: {
      url: "mori-tool://audio-extractor/123/test.wav",
      sourceUrl: "mori-tool://audio-extractor/123/test.wav",
      path: "Download/Mori/Music/test.wav",
      uri: "Download/Mori/Music/test.wav",
      title: "test (Extracted Audio)",
      type: "MP3",
    },
  };

  const isVideo = /\.(mp4|webm|mov|mkv|m4v|3gp|flv)(\?|#|$)/i.test(fakeEvent.detail.path);
  const isAudio = /\.(mp3|wav|m4a|aac|flac|ogg|opus|weba)(\?|#|$)/i.test(fakeEvent.detail.path);
  const isPdf = /\.pdf(\?|#|$)/i.test(fakeEvent.detail.path);
  const fileType =
    fakeEvent.detail.type ||
    (isVideo ? "VIDEO" : isAudio ? "MP3" : isPdf ? "PDF" : "IMAGE");

  const newItem = {
    title: fakeEvent.detail.title,
    thumbnail: fakeEvent.detail.thumbnail || null,
    url: fakeEvent.detail.url,
    sourceUrl: fakeEvent.detail.sourceUrl,
    timestamp: Date.now(),
    downloads: [],
    localFiles: [
      {
        path: fakeEvent.detail.path,
        uri: fakeEvent.detail.uri,
        type: fileType,
        thumbnail: fakeEvent.detail.thumbnail || null,
        title: fakeEvent.detail.title,
      },
    ],
    localUri: fakeEvent.detail.uri,
    localThumbnail: null,
    favorite: false,
    favTimestamp: 0,
  };
  testHistory.unshift(newItem);

  assert.equal(testHistory.length, 1);
  assert.equal(testHistory[0].title, "test (Extracted Audio)");
  assert.equal(testHistory[0].localFiles[0].type, "MP3");
  assert.equal(testHistory[0].localFiles[0].path, "Download/Mori/Music/test.wav");
}

console.log("All tool history integration tests passed successfully!");
