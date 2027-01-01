import assert from "node:assert/strict";

console.log("Running history, PIN and version tests...");

// cli/engine.js installs its own localStorage when imported, so it goes before the stand-ins below
const { isNewerSemver } = await import("../cli/engine.js");

// Minimal browser stand-ins so the app modules can be imported and run in Node
const store = new Map();
let quota = Infinity;
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => {
    if (String(v).length > quota) throw new Error("QuotaExceededError");
    store.set(k, String(v));
  },
  removeItem: (k) => store.delete(k),
  get length() {
    return store.size;
  },
  key: (i) => [...store.keys()][i] ?? null,
};

class FakeElement {
  constructor() {
    const classes = new Set();
    this.classList = {
      add: (...c) => c.forEach((x) => classes.add(x)),
      remove: (...c) => c.forEach((x) => classes.delete(x)),
      toggle: (c, on = !classes.has(c)) => (on ? classes.add(c) : classes.delete(c), on),
      contains: (c) => classes.has(c),
    };
    this.style = {};
    this.parts = {};
    this.innerHTML = "";
    this.textContent = "";
  }
  querySelector(sel) {
    return (this.parts[sel] ??= new FakeElement());
  }
  querySelectorAll(sel) {
    return this.parts[sel] ?? [];
  }
  addEventListener() {}
  removeEventListener() {}
  setAttribute() {}
  getAttribute() {
    return null;
  }
  appendChild() {}
  prepend() {}
  contains() {
    return true;
  }
  remove() {}
}

const elements = {};
const windowListeners = {};
globalThis.document = {
  getElementById: (id) => elements[id] ?? null,
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener() {},
  createElement: () => new FakeElement(),
  documentElement: new FakeElement(),
  body: new FakeElement(),
  head: new FakeElement(),
};
globalThis.window = globalThis;
globalThis.addEventListener = (type, fn) => (windowListeners[type] ??= new Set()).add(fn);
globalThis.removeEventListener = (type, fn) => windowListeners[type]?.delete(fn);
globalThis.dispatchEvent = () => true;
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.location = new URL("http://localhost/index.html");
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);

const fakeFilesystem = {
  legacyCalls: 0,
  getUri: async ({ path }) => ({ uri: `file:///storage/${path}` }),
  downloadFile: async () => ({ path: "x", call: ++fakeFilesystem.legacyCalls }),
  stat: async ({ path }) => {
    if (!path.endsWith(".tmp")) throw new Error("missing");
    return { size: 1e6 };
  },
  mkdir: async () => {},
  rename: async () => {},
  deleteFile: async () => {},
};
globalThis.Capacitor = { Plugins: { Filesystem: fakeFilesystem } };

// update.js checks GitHub for a new release as soon as it is imported
localStorage.setItem("mori_auto_update", "false");

const { isNewerVersion } = await import("../public/js/modules/update.ts");
const { safeSetHistory, autoClearOldHistory, getHistory } = await import("../public/js/modules/history.ts");
const { showPinModal } = await import("../public/js/modules/authManager.ts");
const { createHistoryCard } = await import("../public/js/ui.ts");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const saved = () => JSON.parse(localStorage.getItem("mori_history"));

// Version checks compare numbers, not strings
{
  assert.equal(isNewerVersion("4.10.0", "4.9.0"), true);
  assert.equal(isNewerVersion("4.8.0", "4.8.0"), false);
  assert.equal(isNewerVersion("4.8", "4.8.0"), false);
  assert.equal(isNewerVersion("4.8.1", "4.8"), true);
  assert.equal(isNewerVersion("4.7.9", "4.8.0"), false);
  assert.equal(isNewerVersion("", "4.8.0"), false);

  assert.equal(isNewerSemver("v1.3.2", "1.3.1"), true);
  assert.equal(isNewerSemver("1.10.0", "1.9.9"), true);
  assert.equal(isNewerSemver("1.3.1", "v1.3.1"), false);
  assert.equal(isNewerSemver("1.3.1", "1.3.2"), false);
  assert.equal(isNewerSemver(null, "1.3.1"), false);
}

// safeSetHistory drops thumbnails, then old entries, before it gives up; favorites go last
{
  const { warn, error } = console;
  console.warn = console.error = () => {};
  const thumb = "data:image/jpeg;base64," + "A".repeat(5000);
  const history = Array.from({ length: 60 }, (_, i) => ({
    title: `Item ${i}`,
    url: `https://example.com/${i}`,
    timestamp: 1000 + i,
    favorite: i >= 57,
    thumbnail: thumb,
  }));

  quota = Infinity;
  assert.equal(safeSetHistory([...history, { url: "big", thumbnail: "data:" + "B".repeat(20000) }]), true);
  assert.equal(saved().length, 61);
  assert.equal(saved()[0].thumbnail, thumb);
  assert.equal(saved()[60].thumbnail, null, "thumbnails over 10000 chars are never stored");

  quota = 100_000;
  assert.equal(safeSetHistory(history), true);
  assert.equal(saved().length, 60);
  assert.equal(saved()[5].thumbnail, thumb, "tier 1 keeps the 6 newest thumbnails");
  assert.equal(saved()[6].thumbnail, null);

  quota = 20_000;
  assert.equal(safeSetHistory(history), true);
  assert.equal(saved().length, 50, "tier 2 keeps 50 entries");
  assert.deepEqual(saved().slice(0, 3).map((h) => h.title), ["Item 57", "Item 58", "Item 59"]);
  assert.equal(saved()[3].title, "Item 0", "tier 2 keeps the newest entries");
  assert.ok(!localStorage.getItem("mori_history").includes("data:"));

  quota = 1_500;
  assert.equal(safeSetHistory(history), true);
  assert.deepEqual(saved().map((h) => h.url), [57, 58, 59].map((i) => `https://example.com/${i}`));

  const before = localStorage.getItem("mori_history");
  quota = 100;
  assert.equal(safeSetHistory(history), false);
  assert.equal(localStorage.getItem("mori_history"), before, "a failed save leaves the old history");
  quota = Infinity;
  Object.assign(console, { warn, error });
}

// Auto-clear removes old entries but keeps favorites and entries of unknown age
{
  const day = 24 * 60 * 60 * 1000;
  const now = Date.now();
  const history = [
    { url: "old", timestamp: now - 10 * day },
    { url: "old-fav", favorite: true, timestamp: now - 10 * day },
    { url: "recent", timestamp: now - day },
    { url: "no-date" },
  ];
  localStorage.setItem("mori_history", JSON.stringify(history));
  localStorage.setItem("mori_auto_clear_days", "off");
  await autoClearOldHistory();
  assert.equal(saved().length, 4, "auto-clear off changes nothing");

  localStorage.setItem("mori_auto_clear_days", "7");
  await autoClearOldHistory();
  assert.deepEqual(saved().map((h) => h.url), ["old-fav", "recent", "no-date"]);
  localStorage.removeItem("mori_auto_clear_days");
}

// PIN modal: setup, Back during setup, verify, and a second modal closing a stale one
{
  const overlay = new FakeElement();
  const dots = new FakeElement();
  overlay.parts[".pin-keypad"] = new FakeElement();
  dots.parts[".pin-dot"] = [1, 2, 3, 4].map(() => new FakeElement());
  Object.assign(elements, {
    pinModalOverlay: overlay,
    pinModalTitle: new FakeElement(),
    pinDots: dots,
    pinCancelBtn: new FakeElement(),
    pinBackspaceBtn: new FakeElement(),
  });
  const type = async (digits) => {
    for (const key of digits) {
      for (const fn of [...(windowListeners.keydown ?? [])]) fn({ key, preventDefault() {} });
    }
    await sleep(250);
  };

  // The Android Back button closes an open modal through overlay._close()
  let modal = showPinModal("setup");
  await type("1234");
  overlay._close();
  assert.equal(await modal, false);
  assert.equal(localStorage.getItem("mori_pin"), null, "Back during setup saves no PIN");
  assert.equal(windowListeners.keydown.size, 0, "a closed modal stops listening for keys");

  modal = showPinModal("setup");
  await type("1234");
  await type("1234");
  assert.equal(await modal, true);
  assert.match(localStorage.getItem("mori_pin"), /^[0-9a-f]{64}$/, "the PIN is stored hashed");
  assert.equal(localStorage.getItem("mori_lock_type"), "pin");

  modal = showPinModal("verify");
  await type("9999");
  assert.equal(localStorage.getItem("mori_pin_fails"), "1", "a wrong PIN is counted");
  await type("1234");
  assert.equal(await modal, true);

  const stale = showPinModal("verify");
  modal = showPinModal("verify");
  assert.equal(await stale, false, "opening a new PIN modal closes the old one");
  overlay._close();
  assert.equal(await modal, false);
}

// History card: a crafted thumbnail URL cannot add markup, and the fallback only loads image URLs
{
  const card = (thumbnail) =>
    createHistoryCard({ url: "https://example.com/v", title: "<b>t</b>", timestamp: 0, thumbnail }, null, false, () => {}, () => {});

  const evil = card("https://x.test/a.jpg' onerror='alert(1)");
  assert.ok(!evil.innerHTML.includes("' onerror="), "the quote in the URL is escaped");
  assert.ok(!evil.innerHTML.includes("<b>"), "the title is escaped");

  const js = card("javascript:alert(1)").querySelector(".hist-img");
  js.onerror();
  assert.match(js.src, /^data:image\/svg\+xml,/, "a javascript: thumbnail falls back to the placeholder");

  const ok = card("https://x.test/b.jpg").querySelector(".hist-img");
  ok.onerror();
  assert.equal(ok.src, "https://x.test/b.jpg");
}

// Liquid lens: the middle stays still and every edge samples toward the middle
{
  const { lensPixels } = await import("../public/js/modules/liquid.ts");
  const { data, scale } = lensPixels(60, 40, 20, { depth: 10, shift: 12, zoom: 0 });
  const at = (x, y) => [...data.slice((y * 60 + x) * 4, (y * 60 + x) * 4 + 2)];
  assert.equal(scale, 24);
  assert.deepEqual(at(30, 20), [128, 128]);
  assert.ok(at(0, 20)[0] > 160 && at(59, 20)[0] < 96, "left and right edges bend inward");
  assert.ok(at(30, 0)[1] > 160 && at(30, 39)[1] < 96, "top and bottom edges bend inward");
}

// Reddit embed: video qualities best first, gallery photos at original size, text posts refused
{
  const { readFileSync } = await import("node:fs");
  const code = readFileSync(new URL("../public/js/scrapers/bundle.js", import.meta.url), "utf8");
  const deps = { utils: {}, urlUtils: {} };
  const { parseRedditEmbed } = new Function("window", `${code};return __MoriCoreScrapers;`)({ __moriDeps: deps });
  const attr = (value) => JSON.stringify(value).replace(/"/g, "&quot;");
  const page = (type, body) =>
    `<html><body><h1>Title</h1><p data-faceplate-tracking-context="${attr({ post: { type, url: "https://www.reddit.com/x" } })}"></p>${body}</body></html>`;

  const mp4 = (h) => ({ source: { url: `https://packaged-media.redd.it/a/pb/m2-res_${h}p.mp4?e=1&s=2` } });
  const media = attr({ playbackMp4s: { permutations: [mp4(480), mp4(1080), mp4(240)] } });
  const video = parseRedditEmbed(page("video", `<shreddit-player packaged-media-json="${media}"></shreddit-player>`));
  assert.deepEqual(video.downloads.map((d) => d.type), ["1080p", "480p", "240p"]);

  const slide = '<li><img src="https://preview.redd.it/my-post-v0-abc123.png?width=512&amp;s=1"></li>';
  const gallery = parseRedditEmbed(page("gallery", `<gallery-carousel><ul>${slide}</ul></gallery-carousel>`));
  assert.equal(gallery.downloads[0].url, "https://i.redd.it/abc123.png");

  assert.throws(() => parseRedditEmbed(page("text", "")), /no photo or video/);
}

// Every language has every English text, with the same ${placeholders}
{
  const { translations } = await import("../public/js/i18n/index.ts");
  const slots = (text) => (String(text).match(/\$\{\w+\}/g) || []).sort();
  for (const [lang, texts] of Object.entries(translations)) {
    assert.deepEqual(Object.keys(texts).sort(), Object.keys(translations.en).sort(), lang);
    for (const key in texts) assert.deepEqual(slots(texts[key]), slots(translations.en[key]), `${lang}: ${key}`);
  }
}

// A corrupt history value reads as empty instead of throwing
{
  localStorage.setItem("mori_history", "{broken");
  assert.deepEqual(getHistory(), []);
  localStorage.setItem("mori_history", '{"not":"a list"}');
  assert.deepEqual(getHistory(), []);
  localStorage.removeItem("mori_history");
}

// Saved paths become WebView URLs; web and content URIs pass through
{
  const { toLocalMediaUrl } = await import("../public/js/utils/media.ts");
  const prev = globalThis.Capacitor;
  globalThis.Capacitor = { getPlatform: () => "android", convertFileSrc: (u) => "conv:" + u };
  assert.equal(toLocalMediaUrl(""), "");
  for (const u of ["https://a.b/c.jpg", "blob:x", "data:image/png;base64,AA", "content://media/1", "capacitor://localhost/x", "asset:/x"])
    assert.equal(toLocalMediaUrl(u), u);
  assert.equal(toLocalMediaUrl("Download/Mori/a%20b.mp4"), "conv:file:///storage/emulated/0/Download/Mori/a b.mp4");
  assert.equal(toLocalMediaUrl("file:///sdcard/x.jpg"), "conv:file:///sdcard/x.jpg");
  assert.equal(toLocalMediaUrl("http://localhost/_capacitor_file_/storage/x.jpg"), "http://localhost/_capacitor_file_/storage/x.jpg");
  assert.equal(toLocalMediaUrl("/_capacitor_file_/storage/x.jpg"), "conv:file:///storage/x.jpg");
  assert.equal(toLocalMediaUrl("/bad%E0name.jpg"), "conv:file:///bad%E0name.jpg");
  globalThis.Capacitor = prev;
}

// The range downloader falls back only when it saved nothing, and a cancel reaches it
{
  const { warn } = console;
  console.warn = () => {};
  const plugins = await import("../public/js/utils/plugins.ts");
  const { saveToStorage } = await import("../public/js/downloader/storage.ts");
  assert.equal(plugins.Filesystem, fakeFilesystem);

  const run = async (native, cancelled = () => false) => {
    fakeFilesystem.legacyCalls = 0;
    const progress = [];
    window.MoriMainBridge = {
      downloadInChunks: (id) => native((result) => window.__moriNativeCallbacks[id](JSON.stringify(result)), id),
      cancelChunkedDownload: () => window.MoriMainBridge.onCancel?.(),
    };
    const result = await saveToStorage({
      actualDownloadUrl: "https://example.com/a.mp4",
      fileName: "a.mp4",
      fullPath: "Download/Mori",
      targetFolder: "Download/Mori",
      downloadHeaders: {},
      directoriesToTry: ["EXTERNAL_STORAGE"],
      checkCancelled: cancelled,
      onBytes: (...args) => progress.push(args),
    }).catch((e) => ({ error: e.message }));
    return { result, progress, legacy: fakeFilesystem.legacyCalls };
  };

  const ok = await run((done, id) => {
    for (const fn of windowListeners.mori_chunk_progress) {
      fn({ detail: { id, bytes: 5, total: 10, resumable: true } });
      fn({ detail: { id: "other", bytes: 9, total: 10 } });
    }
    done({ ok: true });
  });
  assert.equal(ok.result.savedFile.path, "Download/Mori/a.mp4");
  assert.deepEqual(ok.progress, [[5, 10, true, "EXTERNAL_STORAGE"]]);
  assert.equal(ok.legacy, 0);

  const refused = await run((done) => done({ error: "HTTP 403", bytes: 0 }));
  assert.equal(refused.legacy, 1);
  assert.ok(refused.result.savedFile);

  const dropped = await run((done) => done({ error: "Network connection lost", bytes: 700 }));
  assert.equal(dropped.legacy, 0);
  assert.equal(dropped.result.error, "Network connection lost");

  let cancel = false;
  const cancelled = await run(
    (done) => {
      window.MoriMainBridge.onCancel = () => done({ error: "Cancelled", bytes: 5 });
      cancel = true;
    },
    () => cancel,
  );
  assert.equal(cancelled.result.cancelled, true);
  assert.equal(cancelled.legacy, 0);

  delete window.MoriMainBridge;
  console.warn = warn;
}

// Pause, resume, a changed file and a restart of the app all continue the same temp file
{
  const { warn, error, log } = console;
  console.warn = console.error = console.log = () => {};
  const { startNativeDownload, restoreDownloads } = await import("../public/js/ui/nativeDownload.ts");
  const { downloadBubble } = await import("../public/js/ui/downloadBubble.ts");
  const { getJobs } = await import("../public/js/downloader/jobs.ts");
  const until = async (test) => {
    for (let i = 0; i < 300 && !test(); i++) await new Promise((r) => setTimeout(r, 10));
    assert.ok(test(), String(test));
  };
  const deleted = [];
  const { deleteFile } = fakeFilesystem;
  fakeFilesystem.deleteFile = async (o) => void deleted.push(o.path);
  const calls = [];
  window.MoriMainBridge = {
    downloadInChunks: (id, url, _headers, uri) => {
      const call = {
        id, url, uri,
        done: (result) => window.__moriNativeCallbacks[id](JSON.stringify(result)),
        progress: (bytes, total) => {
          for (const fn of windowListeners.mori_chunk_progress) fn({ detail: { id, bytes, total, resumable: true } });
        },
      };
      calls.push(call);
    },
    cancelChunkedDownload: (id) => calls.findLast((c) => c.id === id)?.done?.({ error: "Cancelled", bytes: 5 }),
  };
  const start = (meta) => startNativeDownload("https://example.com/v.mp4", "720p", "Clip", null, "https://example.com/v.mp4", true, meta);
  const item = () => [...downloadBubble.activeDownloads.values()].at(-1);

  let running = start();
  await until(() => calls.length === 1);
  calls[0].progress(5, 10);
  assert.equal(getJobs().length, 1);
  item().onTogglePause();
  await new Promise((r) => setTimeout(r, 900));
  assert.equal(calls.length, 1, "stays paused");
  assert.equal(window._moriActiveDownloadsCount, 0, "a paused download does not keep the phone awake");
  item().onTogglePause();
  await until(() => calls.length === 2);
  assert.equal(calls[1].uri, calls[0].uri);
  assert.equal(window._moriActiveDownloadsCount, 1);

  calls[1].done({ error: "Network connection lost", bytes: 5 });
  await until(() => window._moriActiveDownloadsCount === 0);
  item().onTogglePause();
  await until(() => calls.length === 3);

  deleted.length = 0;
  calls[2].done({ error: "File changed on the server", bytes: 5 });
  await until(() => calls.length === 4);
  assert.ok(deleted.some((p) => p.endsWith(".tmp.part")), "a changed file starts over");
  calls[3].done({ ok: true });
  assert.equal((await running).success, true);
  assert.equal(getJobs().length, 0);

  running = start({ cancelToken: { cancelled: false } });
  await until(() => calls.length === 5);
  calls[4].progress(5, 10);
  const [job] = getJobs();
  calls[4].done({ error: "Network connection lost", bytes: 5 });
  assert.equal((await running).success, false, "a batch does not wait for the user");
  running = start({ cancelToken: { cancelled: false } });
  await until(() => calls.length === 6);
  assert.equal(calls[5].uri, calls[4].uri, "Retry continues the failed file");
  calls[5].done({ ok: true });
  await running;
  assert.equal(getJobs().length, 0);
  calls.pop();

  localStorage.setItem("mori_download_jobs", JSON.stringify([job]));
  downloadBubble.activeDownloads.clear();
  await restoreDownloads();
  assert.equal(downloadBubble.activeDownloads.size, 1);
  item().onTogglePause();
  await until(() => calls.length === 6);
  assert.equal(calls[5].uri, calls[4].uri, "continues the temp file from before the restart");
  calls[5].done({ ok: true });
  await until(() => getJobs().length === 0);

  // An expired link is asked for again, once
  const { fetch } = globalThis;
  globalThis.fetch = async () => ({
    ok: true,
    text: async () => `var __MoriCoreScrapers = { scrapeBilibili: async () => ({ status: true, result: { downloads: [
      { url: "https://example.com/new.mp4", type: "720p" }, { url: "https://example.com/small.mp4", type: "360p" }] } }) };`,
  });
  running = startNativeDownload("https://example.com/old.mp4", "720p", "Clip", null, "https://www.bilibili.com/video/BV1", true);
  await until(() => calls.length === 7);
  calls[6].progress(5, 10);
  calls[6].done({ error: "HTTP 403", bytes: 5 });
  await until(() => calls.length === 8);
  assert.equal(calls[7].url, "https://example.com/new.mp4");
  assert.equal(calls[7].uri, calls[6].uri);
  calls[7].done({ error: "HTTP 403", bytes: 5 });
  assert.equal((await running).success, false);
  assert.equal(item().failed, true, "a failed download stays until the user closes it");
  globalThis.fetch = fetch;

  localStorage.setItem("mori_download_jobs", JSON.stringify([job]));
  downloadBubble.activeDownloads.clear();
  await restoreDownloads();
  assert.equal(document.body.classList.contains("downloads-running"), false, "no spinner for paused downloads");
  deleted.length = 0;
  item().onCancel();
  await until(() => deleted.length === 2);
  assert.equal(getJobs().length, 0);

  // The rest of a batch survives a restart, and a file that fails stays in it
  const { runPool, saveQueue, getQueues, removeQueue } = await import("../public/js/downloader/jobs.ts");
  const queued = [1, 2, 3].map((n) => ({
    url: `https://example.com/${n}.mp4`, type: "720p", title: `Clip ${n}`, sourceUrl: `https://example.com/post/${n}`,
  }));
  saveQueue("3 Items", 1, queued);
  localStorage.setItem("mori_download_jobs", JSON.stringify([{ ...job, ...queued[0] }]));
  downloadBubble.activeDownloads.clear();
  await restoreDownloads();
  assert.equal(downloadBubble.activeDownloads.size, 1, "a half-finished file is shown inside its queue");
  item().onTogglePause();
  await until(() => calls.length === 9);
  assert.equal(calls[8].uri, calls[4].uri, "continues the half-finished file");
  calls[8].progress(5, 10);
  item().onTogglePause();
  await until(() => calls.length === 10);
  assert.equal(calls[9].url, queued[1].url, "a paused file does not hold up the queue");
  calls[9].progress(5, 10);
  calls[9].done({ error: "Network connection lost", bytes: 5 });
  await until(() => calls.length === 11);
  calls[10].done({ ok: true });
  await until(() => getQueues()[0].files.length === 2);
  assert.equal(window._moriActiveDownloadsCount, 0);
  [...downloadBubble.activeDownloads.values()].find((d) => d.title === "Clip 1").onTogglePause();
  await until(() => calls.length === 12);
  calls[11].done({ ok: true });
  await until(() => downloadBubble.activeDownloads.has(getQueues()[0].id) && item().paused);
  assert.deepEqual(getQueues()[0].files.map((f) => f.title), ["Clip 2"]);
  assert.equal(getJobs().length, 1, "the failed file keeps its bytes for the next try");
  item().onCancel();
  await until(() => getJobs().length === 0);
  assert.equal(getQueues().length, 0);

  // Skip duplicate looks at the file, because every track of a playlist has the same link
  const album = "https://example.com/album";
  const { stat } = fakeFilesystem;
  fakeFilesystem.stat = async (o) => (o.path.startsWith("a/") ? { size: 1e6 } : stat(o));
  localStorage.setItem("mori_skip_duplicate", "true");
  localStorage.setItem("mori_history", JSON.stringify([
    { url: album, title: "Album", localFiles: [{ path: "a/one.mp3", title: "One" }, { path: "a/two.mp3", title: "Two" }] },
  ]));
  const track = (title, oneOfMany = true) =>
    startNativeDownload(`${album}/${title}.mp3`, "MP3", title, null, album, true, { oneOfMany });
  assert.equal((await track("One")).skipped, true);
  assert.equal((await track("Two")).skipped, true);
  assert.equal((await track("Renamed", false)).skipped, true, "a single post goes by its link");
  const count = calls.length;
  running = track("Three");
  await until(() => calls.length === count + 1);
  calls.at(-1).done({ ok: true });
  assert.ok(!(await running).skipped, "a track that was not saved yet is downloaded");
  fakeFilesystem.stat = stat;
  localStorage.removeItem("mori_skip_duplicate");

  // The share overlay may still be writing its file when the app starts
  const { cleanupOrphanedTempFiles } = await import("../public/js/utils/index.ts");
  fakeFilesystem.readdir = async ({ path, directory }) => ({
    files: path === "Download/Mori" && directory === "EXTERNAL_STORAGE"
      ? [{ name: "shared.mp4.tmp", mtime: Date.now() - 130_000 }, { name: "crashed.mp4.tmp", mtime: Date.now() - 3_600_000 }, { name: "done.mp4", mtime: 0 }]
      : [],
  });
  deleted.length = 0;
  await cleanupOrphanedTempFiles();
  assert.deepEqual(deleted, ["Download/Mori/crashed.mp4.tmp"]);
  delete fakeFilesystem.readdir;

  let awake = false;
  const pauses = [];
  const finish = [];
  const pool = runPool(
    ["a", "b", "c"], 2,
    (name, i, onPause) => new Promise((r) => { pauses[i] = onPause; finish[i] = r; }),
    () => false,
    { hold: () => { awake = true; }, release: () => { awake = false; } },
  );
  assert.equal(finish.length, 2);
  pauses[0](true);
  assert.equal(finish.length, 3);
  pauses[1](true);
  pauses[2](true);
  assert.equal(awake, false, "all paused");
  pauses[0](false);
  assert.equal(awake, true);
  finish.forEach((f) => f());
  await pool;
  assert.equal(awake, false);

  fakeFilesystem.deleteFile = deleteFile;
  delete window.MoriMainBridge;
  Object.assign(console, { warn, error, log });
}

{
  const { batchFiles } = await import("../public/js/modules/batchManager.ts");
  const names = (...args) => batchFiles(...args).map((f) => `${f.title}|${f.url}`);
  const photo = (n) => ({ url: `p${n}.jpg`, type: "PHOTO" });
  const video = { url: "v.mp4", type: "MP4" };
  const tiers = [{ url: "hd", type: "1080p" }, { url: "sd", type: "360p" }, { url: "s", type: "MP3" }];
  assert.deepEqual(names([photo(1), photo(2), video], "T", "video", "all"), ["T_video_1|v.mp4", "T_1|p1.jpg", "T_2|p2.jpg"]);
  assert.deepEqual(names([photo(1), photo(2)], "T", "video", "first"), ["T|p1.jpg"]);
  assert.deepEqual(names(tiers, "T", "video", "all"), ["T|hd"]);
  assert.deepEqual(names(tiers, "T", "audio", "all"), ["T|s"]);
  assert.deepEqual(names([{ url: "a.mp3", type: "MP3" }], "T", "video", "all"), ["T|a.mp3"]);
  assert.deepEqual(names([], "T", "video", "all"), []);
}

// Gallery also shows history files the folder scan cannot list, and asks for media access once if some are missing
{
  const { scanGallery } = await import("../public/js/modules/gallery.ts");
  const stat = fakeFilesystem.stat;
  const onDisk = ["Download/Mori/old.mp4", "DCIM/Mori/moved.jpg"];
  let asked = 0;
  window.MoriMainBridge = { requestMediaPermission: () => asked++ };
  fakeFilesystem.readdir = async ({ path, directory }) => {
    if (path !== "Download/Mori" || directory !== "EXTERNAL_STORAGE") throw new Error("missing");
    return { files: [{ name: "new.mp4", type: "file", size: 5, mtime: 9 }] };
  };
  fakeFilesystem.stat = async ({ path, directory }) => {
    if (directory !== "EXTERNAL_STORAGE" || !onDisk.includes(path)) throw new Error("missing");
    return { size: 7, mtime: 3 };
  };
  const files = (...paths) => ({ title: "t", localFiles: paths.map((path) => ({ path })) });
  localStorage.setItem("mori_history", JSON.stringify([
    files("Download/Mori/new.mp4", "Download/Mori/old.mp4"),
    files("/storage/emulated/0/DCIM/Mori/moved.jpg", "file:///storage/emulated/0/Download/Mori/old.mp4"),
    { title: "never saved" },
  ]));
  await sleep(850);
  const names = async () => (await scanGallery(true)).map((i) => i.path).sort();
  assert.deepEqual(await names(), ["DCIM/Mori/moved.jpg", "Download/Mori/new.mp4", "Download/Mori/old.mp4"]);
  assert.equal(asked, 0, "nothing is missing");

  onDisk.pop();
  assert.deepEqual(await names(), ["Download/Mori/new.mp4", "Download/Mori/old.mp4"]);
  await names();
  assert.equal(asked, 1);

  fakeFilesystem.stat = stat;
  delete fakeFilesystem.readdir;
  delete window.MoriMainBridge;
}

// Photos saved while the gallery is scanning are picked up by one more scan
{
  const { scanGallery } = await import("../public/js/modules/gallery.ts");
  const saved = ["1.jpg"];
  let scans = 0;
  fakeFilesystem.readdir = async ({ path, directory }) => {
    if (path !== "Download/Mori" || directory !== "EXTERNAL_STORAGE") throw new Error("missing");
    scans++;
    const files = saved.map((name) => ({ name, type: "file", size: 5, mtime: 9 }));
    await sleep(20);
    return { files };
  };
  localStorage.setItem("mori_history", "[]");
  await sleep(850);
  const results = [scanGallery(true)];
  for (const name of ["2.jpg", "3.jpg", "4.jpg"]) {
    await sleep(3);
    saved.push(name);
    results.push(scanGallery(true));
  }
  assert.deepEqual((await Promise.all(results)).map((items) => items.length), [1, 4, 4, 4]);
  assert.equal(scans, 2);
  delete fakeFilesystem.readdir;
}

// "Remove entries without files" only lists entries that surely have nothing on the device
{
  const { findHistoryWithoutFiles } = await import("../public/js/modules/history.ts");
  const stat = fakeFilesystem.stat;
  fakeFilesystem.stat = async ({ path }) => {
    if (path !== "Download/Mori/a b.mp4") throw new Error("missing");
    return { size: 7 };
  };
  const entry = (url, paths, extra) => ({ url: `https://x.com/${url}`, localFiles: paths.map((path) => ({ path })), ...extra });
  localStorage.setItem("mori_history", JSON.stringify([
    entry("never", []),
    entry("gone", ["Download/Mori/gone.mp4"]),
    entry("pdf", ["Download/Mori/gone.pdf"]),
    entry("one-left", ["Download/Mori/gone.mp4", "Download/Mori/a b.mp4"]),
    entry("only-uri", [], { localUri: "file:///storage/emulated/0/Download/Mori/a%20b.mp4" }),
    entry("sd-card", ["/storage/1234-ABCD/gone.mp4"]),
    entry("favorite", [], { favorite: true }),
    entry("paused", []),
    entry("queued", []),
  ]));
  localStorage.setItem("mori_download_jobs", JSON.stringify([{ url: "cdn", sourceUrl: "https://x.com/paused" }]));
  localStorage.setItem("mori_download_queues", JSON.stringify([{ files: [{ url: "cdn", sourceUrl: "https://x.com/queued" }] }]));
  const found = async () => {
    const { items, needsAccess } = await findHistoryWithoutFiles();
    return [items.map((h) => h.url.split("/").pop()), needsAccess];
  };

  assert.deepEqual(await found(), [["never", "gone", "pdf"], false]);
  window.MoriMainBridge = { requestMediaPermission: () => true, hasAllFilesPermission: () => false };
  assert.deepEqual(await found(), [["never", "gone"], false], "hidden PDFs stay");
  window.MoriMainBridge.requestMediaPermission = () => false;
  assert.deepEqual(await found(), [["never"], true], "files may be hidden");

  fakeFilesystem.stat = stat;
  delete window.MoriMainBridge;
  localStorage.removeItem("mori_download_jobs");
  localStorage.removeItem("mori_download_queues");
}

console.log("History, PIN and version tests passed!");
