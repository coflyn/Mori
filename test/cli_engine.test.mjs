import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import {
  sanitizeFilename,
  getNonCollidingPath,
  downloadMediaFile,
  pingNetwork,
  resolveUrl,
  loadScraperEngine,
} from "../cli/engine.js";

// /ping host never reaches a shell or ping's option parser
{
  const marker = path.join(os.tmpdir(), `mori-ping-${process.pid}`);
  const res = await pingNetwork(`127.0.0.1;touch ${marker}`);
  assert.equal(fs.existsSync(marker), false);
  assert.equal(res.ok, false);
  assert.equal((await pingNetwork("-f")).ok, false);
}

// Numbered items keep their number even when the title is cut to length
// (regression: "_1".."_5" were cut off, so a long-caption carousel wrote 5 photos to one file)
{
  const longTitle = "A".repeat(120);
  const names = [1, 2, 3, 4, 5].map((n) => sanitizeFilename(longTitle, "jpg", `_${n}`));
  assert.equal(new Set(names).size, 5);
  assert.ok(names[0].endsWith("_1.jpg"));
  assert.equal(sanitizeFilename("Hello World", "mp4"), "Hello_World.mp4");
  // A title can never become a path that escapes the output folder
  assert.ok(!/[\\/]/.test(sanitizeFilename("../../etc/passwd", "mp4")));
  assert.equal(sanitizeFilename("CON", "mp4"), "CON_.mp4");
  assert.equal(sanitizeFilename("nul.backup", "mp4"), "nul_.backup.mp4");
  assert.equal(sanitizeFilename("Console", "mp4"), "Console.mp4");
}

// Paths handed out in the same process are never handed out twice, even before the file exists
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mori-cli-test-"));
  try {
    fs.writeFileSync(path.join(dir, "clip.mp4"), "");
    const paths = [1, 2, 3].map(() => getNonCollidingPath(dir, "clip.mp4"));
    assert.deepEqual(
      paths.map((p) => path.basename(p)),
      ["clip_1.mp4", "clip_2.mp4", "clip_3.mp4"],
    );
    assert.equal(path.basename(getNonCollidingPath(dir, "new.mp4")), "new.mp4");
    assert.equal(path.basename(getNonCollidingPath(dir, "new.mp4")), "new_1.mp4");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// A download that breaks off midway leaves no file; a full one is saved complete
{
  const body = Buffer.alloc(1000, 7);
  const server = http.createServer((req, res) => {
    res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": body.length });
    if (req.url === "/cut") {
      res.write(body.subarray(0, 400));
      setTimeout(() => res.destroy(), 20);
    } else {
      res.end(body);
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mori-cli-dl-"));
  try {
    const okPath = path.join(dir, "ok.mp4");
    await downloadMediaFile(`${base}/ok`, okPath);
    assert.equal(fs.readFileSync(okPath).length, 1000);

    const cutPath = path.join(dir, "cut.mp4");
    await assert.rejects(downloadMediaFile(`${base}/cut`, cutPath));
    assert.deepEqual(fs.readdirSync(dir), ["ok.mp4"]);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// The YouTube converters only follow https links on the converter's own host
{
  (0, eval)(fs.readFileSync(new URL("../public/js/scrapers/bundle.js", import.meta.url), "utf8"));
  const { trustedConverterUrl } = globalThis.__MoriCoreScrapers;
  const isGamma = (h) => h.endsWith(".gammacloud.net");
  assert.equal(trustedConverterUrl("https://a.gammacloud.net/x", isGamma), "https://a.gammacloud.net/x");
  assert.equal(trustedConverterUrl("//a.gammacloud.net/x", isGamma), "https://a.gammacloud.net/x");
  assert.equal(trustedConverterUrl("http://a.gammacloud.net/x", isGamma), null);
  assert.equal(trustedConverterUrl("https://gammacloud.net.evil.com/x", isGamma), null);
  assert.equal(trustedConverterUrl("javascript:alert(1)", isGamma), null);
  assert.equal(trustedConverterUrl("/d?u=1", (h) => h === "w.dev", "https://w.dev/"), "https://w.dev/d?u=1");
  assert.equal(trustedConverterUrl(undefined, isGamma), null);
}

// The ytmp3 page names the token and the domain its API accepts right now
{
  const { parseYtmp3Page, parseYtmp3Move } = globalThis.__MoriCoreScrapers;
  const script = '<script>var token={"signature":"_-6Wer","expires":1798074170};</script>';
  const canonical = '<link rel="canonical" href="https://ytmp3.next/">';
  assert.deepEqual(parseYtmp3Page(canonical + script), { token: "_-6Wer,1798074170", site: "https://ytmp3.next" });
  assert.equal(parseYtmp3Page(script).site, "https://ytmp3s.sc");
  assert.equal(parseYtmp3Page(canonical), null);
  assert.equal(parseYtmp3Move('<title>YTMP3 has moved</title>Go to <a href="https://ytmp3.next/">ytmp3.next</a>'), "https://ytmp3.next");
  assert.equal(parseYtmp3Move(canonical + script), null);
}

// A Facebook page lists other videos too; only the files of the linked one count
{
  const { parseFacebookPage } = globalThis.__MoriCoreScrapers;
  const video = (id) => `"id":"${id}","browser_native_sd_url":"https:\\/\\/v.test\\/${id}-sd.mp4","browser_native_hd_url":"https:\\/\\/v.test\\/${id}-hd.mp4"`;
  const html = `<meta property="og:title" content="65K views &#xb7; 1K reactions | My clip | Page" />${video(11)}${video(22)}`;
  const page = parseFacebookPage(html, "https://www.facebook.com/reel/22");
  assert.deepEqual(page.links, { sd: "https://v.test/22-sd.mp4", hd: "https://v.test/22-hd.mp4" });
  assert.equal(page.title, "My clip");
  assert.deepEqual(parseFacebookPage(html, "https://www.facebook.com/reel/33").links, {});
}

// A RedNote short link that lands on the login page still leads to the post, not to an id from an asset name
{
  const realFetch = globalThis.fetch;
  const id = "6b1eb42b00000000150271ed";
  const post = `https://www.rednote.com/discovery/item/${id}?xsec_token=AB=`;
  const login = `https://www.rednote.com/login?redirectPath=${encodeURIComponent(post.replace("https:", "http:"))}`;
  const state = { noteData: { data: { noteData: { title: "Post", imageList: [{ url: "https://cdn.test/1.jpg" }] } } } };
  const asked = [];
  globalThis.fetch = async (url) => {
    asked.push(String(url));
    const isPost = String(url) === post;
    const res = new Response(
      isPost
        ? `<script>window.__INITIAL_STATE__=${JSON.stringify(state)}</script>`
        : '<script src="https://cdn.test/ebf234fe97561cc2242114a0.js"></script>',
    );
    Object.defineProperty(res, "url", { value: isPost ? post : login });
    return res;
  };
  try {
    const res = await globalThis.__MoriCoreScrapers.scrapeRedNote("http://xhslink.com/o/abc");
    assert.equal(res.status, true);
    assert.equal(res.result.downloads[0].url, "https://cdn.test/1.jpg");
    assert.deepEqual(asked, ["http://xhslink.com/o/abc", post]);

    // A limited visitor gets one request and the real reason
    asked.length = 0;
    globalThis.fetch = async (url) => {
      asked.push(String(url));
      const res = new Response("<html></html>");
      Object.defineProperty(res, "url", { value: "https://www.rednote.com/website-login/error?error_code=300011" });
      return res;
    };
    const limited = await globalThis.__MoriCoreScrapers.scrapeRedNote(post);
    assert.match(limited.message, /limiting requests/);
    assert.equal(asked.length, 1);
  } finally {
    globalThis.fetch = realFetch;
  }
}

// Instagram Server 2: SnapSave titles every button "Download Photo", so the button text decides the type
{
  const realFetch = globalThis.fetch;
  const item = (n, text) => `<div class="download-items"><a href="https://d.rapidcdn.app/v2?token=${n}" title="Download Photo"><span>${text}</span></a></div>`;
  const script = `x.innerHTML = ${JSON.stringify(item(1, "Download Photo") + item(2, "Download video"))}; y("z");`;
  globalThis.fetch = async (url) => new Response(String(url).includes("action.php") ? script : "");
  try {
    const res = await globalThis.__MoriCoreScrapers.scrapeInstagram("https://www.instagram.com/p/abc/", "savevid");
    assert.deepEqual(res.result.downloads.map((d) => d.type), ["PHOTO", "MP4"]);
  } finally {
    globalThis.fetch = realFetch;
  }
}

// SpotiDown: a token before every POST, the track's own fields, and a new session once the old one expired
{
  const { resolveUrl: resolve, scrapeTikTok } = globalThis.__MoriCoreScrapers;
  const realFetch = globalThis.fetch;
  const base = "https://open.spotify.com/album/x";
  const form = (data, proof) =>
    `<form name="submitspurl"><input name="data" value="${data}"><input name="base" value="${base}"><input name="token" value="t"><input name="proof" value="${proof}"></form>`;
  const calls = [];
  globalThis.fetch = async (url, opts) => {
    const path = new URL(url).pathname;
    const body = String(opts.body);
    calls.push(path);
    const json = (o) => new Response(JSON.stringify(o), { headers: { "set-cookie": "session_data=new; path=/" } });
    if (path.endsWith("/token")) return json({ error: false, token: "once" });
    assert.match(body, /name="request_token"\r\n\r\nonce/);
    if (path === "/action") return json({ error: false, data: form("b25l", "p1") + form("dHdv=", "p2") });
    return body.includes("p2") && body.includes("dHdv=")
      ? json({ error: false, data: '<a href="https://rapid.spotidown.app/v2?token=abc">Download Mp3</a>' })
      : json({ error: true, message: "Please load the tracks again." });
  };
  try {
    const link = (proof) => `spotidown_resolve:dHdv=|||t|||${encodeURIComponent(base)}|||session_data%3Dold|||${proof}`;
    assert.equal(await resolve(link("p2")), "https://rapid.spotidown.app/v2?token=abc");
    assert.deepEqual(calls, ["/action/track/token", "/action/track"]);
    calls.length = 0;
    assert.equal(await resolve(link("")), "https://rapid.spotidown.app/v2?token=abc");
    assert.deepEqual(calls, ["/action/token", "/action", "/action/track/token", "/action/track"]);

    // A browser check is not retried: the track goes to SoundLoaders, and the reason is kept when that fails too
    calls.length = 0;
    globalThis.fetch = async (url) => {
      calls.push(new URL(url).hostname);
      return new Response(JSON.stringify({ error: true, turnstile: "key", message: "Verification failed." }), { status: 403 });
    };
    const blocked = link("p2").replace("dHdv=", btoa(JSON.stringify({ tid: "abc1" })));
    await assert.rejects(resolve(blocked), /browser check/);
    assert.equal(calls.filter((h) => h === "spotidown.app").length, 1);
    assert.ok(calls.includes("spotimate.app"));

    // YouTube Server 2 lists its formats without converting, and falls back to Server 1's converter when its own fails
    calls.length = 0;
    globalThis.fetch = async (url) => {
      calls.push(new URL(url).hostname);
      return new Response(JSON.stringify({ title: "Clip" }), { headers: { "content-type": "application/json" } });
    };
    const yt = await globalThis.__MoriCoreScrapers.scrapeYouTube("https://youtu.be/dQw4w9WgXcQ", "mobi");
    assert.deepEqual(yt.result.downloads.map((d) => d.type), ["MP4", "MP3"]);
    assert.deepEqual(calls, ["www.youtube.com"]);
    await assert.rejects(resolve(yt.result.downloads[0].url), /Failed to convert/);
    assert.deepEqual([...new Set(calls)], ["www.youtube.com", "ytmp3s.sc", "hub.convert1s.com"]);

    // TikTokIO leaves the host out of its download links
    globalThis.fetch = async () =>
      new Response('<h3>Clip</h3><a class="download-btn-green" href="/api-tik/download?token=1&#38;p=2">Download without watermark (HD)</a>');
    const tiktok = await scrapeTikTok("https://www.tiktok.com/@user/video/6718335390845095173", "tiktokio");
    assert.equal(tiktok.result.downloads[0].url, "https://tiktokio.com/api-tik/download?token=1&p=2");
  } finally {
    globalThis.fetch = realFetch;
  }
}

// Resolve links go through the engine's resolver; an engine without one asks for /update
{
  assert.equal(await resolveUrl("https://cdn.example.com/a.mp4"), "https://cdn.example.com/a.mp4");
  const realFetch = globalThis.fetch;
  const html = '<a class="abutton" href="/dl?token=c">Download Cover</a><a href="/dl?token=abc">Download MP3</a>';
  globalThis.fetch = async () => new Response(JSON.stringify({ data: html }));
  try {
    if (loadScraperEngine().resolveUrl) {
      assert.equal(await resolveUrl("applemusic_resolve:x=1"), "https://aplmate.com/dl?token=abc");
    } else {
      await assert.rejects(resolveUrl("applemusic_resolve:x=1"), /\/update/);
    }
  } finally {
    globalThis.fetch = realFetch;
  }
}

console.log("All CLI engine tests passed!");

// The help list in index.js is hand-kept, so it must name as many platforms as detectPlatform() returns
{
  const engineSrc = fs.readFileSync(new URL("../cli/engine.js", import.meta.url), "utf8");
  const start = engineSrc.indexOf("export function detectPlatform(");
  const body = engineSrc.slice(start, engineSrc.indexOf("\n}\n", start));
  const ids = new Set([...body.matchAll(/return "([a-z0-9_-]+)"/g)].map((m) => m[1]));
  const indexSrc = fs.readFileSync(new URL("../cli/index.js", import.meta.url), "utf8");
  const groups = indexSrc.slice(indexSrc.indexOf("const PLATFORM_GROUPS = ["), indexSrc.indexOf("const PLATFORM_COUNT"));
  const names = [...groups.matchAll(/\[\s*"[^"]+",\s*\[([^\]]*)\]/g)].flatMap((m) => m[1].match(/"[^"]+"/g) || []);
  assert.equal(names.length, ids.size, `PLATFORM_GROUPS has ${names.length} names, detectPlatform() returns ${ids.size} ids`);
}
