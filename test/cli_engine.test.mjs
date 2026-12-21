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
