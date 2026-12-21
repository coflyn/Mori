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
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.location = new URL("http://localhost/index.html");
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);

const fakeFilesystem = {
  legacyCalls: 0,
  getUri: async ({ path }) => ({ uri: `file:///storage/${path}` }),
  downloadFile: async () => ({ path: "x", call: ++fakeFilesystem.legacyCalls }),
  stat: async () => ({ size: 1e6 }),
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
      fn({ detail: { id, bytes: 5, total: 10 } });
      fn({ detail: { id: "other", bytes: 9, total: 10 } });
    }
    done({ ok: true });
  });
  assert.equal(ok.result.savedFile.path, "Download/Mori/a.mp4");
  assert.deepEqual(ok.progress, [[5, 10]]);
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

console.log("History, PIN and version tests passed!");
