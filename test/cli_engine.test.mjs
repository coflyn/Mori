import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { sanitizeFilename, getNonCollidingPath, downloadMediaFile } from "../cli/engine.js";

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

console.log("All CLI engine tests passed!");
