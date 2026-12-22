// Runs the iOS downloader on this Mac against a local server: node test/ios/chunked_downloader.test.mjs
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const CHUNK = 100_000;
const data = randomBytes(CHUNK * 7 + 123);
const root = path.join(import.meta.dirname, "../..");
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mori-ios-"));
const binary = path.join(tmp, "downloader");
execFileSync("swiftc", [
  path.join(root, "ios/App/App/ChunkedDownloader.swift"),
  path.join(root, "test/ios/main.swift"),
  "-o",
  binary,
]);

let mode;
let ranges;
let sockets;
let active;
let peak;

const server = http.createServer(async (req, res) => {
  active++;
  peak = Math.max(peak, active);
  res.on("close", () => active--);
  const crowded = active > (mode.maxParallel ?? 100);
  sockets.add(req.socket);
  await new Promise((r) => setTimeout(r, mode.delay ?? 20));
  if (req.url === "/redirect") return res.writeHead(302, { Location: "/f" }).end();
  const range = /^bytes=(\d+)-(\d+)$/.exec(req.headers.range ?? "");
  if (crowded || (mode.rejectRange && range)) return res.writeHead(403).end();
  if (!range || mode.noRange) {
    res.writeHead(200, { "Content-Length": data.length });
    if (mode.drops-- > 0) return res.write(data.subarray(0, 5000), () => res.destroy());
    return res.end(data);
  }
  const from = Number(range[1]);
  const to = Math.min(Number(range[2]) + 1, data.length);
  ranges.push(from);
  res.writeHead(206, { "Content-Range": `bytes ${from}-${to - 1}/${data.length}`, "Content-Length": to - from });
  if (from > 0 && mode.drops-- > 0) {
    return res.write(data.subarray(from, from + (to - from) / 2), () => setTimeout(() => res.destroy(), 20));
  }
  res.end(data.subarray(from, to));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));

async function run(options = {}) {
  mode = { drops: 0, ...options };
  ranges = [];
  sockets = new Set();
  active = peak = 0;
  const { files = 1, retry = 10, cancel = 0, route = "/f" } = options;
  const out = options.out ?? fs.mkdtempSync(path.join(tmp, "run-"));
  if (!options.out) fs.writeFileSync(path.join(out, "0"), Buffer.alloc(data.length * 2)); // stale content must not survive
  const child = spawn(binary, [`http://127.0.0.1:${server.address().port}${route}`, out, files, retry, cancel].map(String));
  let stdout = "";
  child.stdout.on("data", (d) => (stdout += d));
  child.stderr.pipe(process.stderr);
  await new Promise((r) => child.on("close", r));
  const report = JSON.parse(stdout);
  assert.equal(report.open, 0, "every connection is given back");
  const intact = report.results.every((r, i) => !r.error && data.equals(fs.readFileSync(path.join(out, String(i)))));
  return { ...report, out, intact, error: report.results[0].error };
}

try {
  let r = await run();
  assert.ok(r.intact, r.error);
  assert.equal(ranges.length, 8);
  assert.equal(sockets.size, 3, "three separate connections");

  r = await run({ route: "/redirect" });
  assert.ok(r.intact, r.error);

  r = await run({ drops: 1 });
  assert.ok(r.intact, r.error);
  assert.equal(ranges.length, 9);
  assert.ok(ranges.some((from) => from % CHUNK !== 0), String(ranges));

  assert.ok((await run({ maxParallel: 1 })).intact, "server that refuses parallel connections");
  assert.ok((await run({ noRange: true })).intact, "server without Range support");
  assert.ok((await run({ rejectRange: true })).intact, "server that rejects Range");
  assert.ok((await run({ noRange: true, drops: 1 })).intact, "cut-off whole file starts over");

  r = await run({ drops: Infinity, retry: 0 });
  assert.equal(r.error, "Network connection lost");

  // A new process continues from the saved state
  r = await run({ out: r.out });
  assert.ok(r.intact, r.error);
  assert.ok(ranges.length && !ranges.includes(0), String(ranges));
  r = await run({ out: r.out });
  assert.ok(r.intact, r.error);
  assert.equal(ranges.length, 0, "a finished file needs no request");

  for (const state of ["", "abc", `${data.length}\n5-2`, `${data.length}\n100-${data.length}`]) {
    fs.writeFileSync(path.join(r.out, "0"), "");
    fs.writeFileSync(path.join(r.out, "0.part"), state);
    assert.ok((await run({ out: r.out })).intact, "a broken state starts over");
  }
  fs.writeFileSync(path.join(r.out, "0.part"), `${data.length + 1}\n${CHUNK}-${data.length + 1}`);
  assert.equal((await run({ out: r.out, retry: 0 })).error, "File changed on the server");

  const start = Date.now();
  r = await run({ delay: 3000, cancel: 0.3 });
  assert.equal(r.error, "Cancelled");
  assert.ok(Date.now() - start < 2000);

  // Slack above 8 covers files that start at the same moment
  r = await run({ files: 6, delay: 100 });
  assert.ok(r.intact, r.error);
  assert.ok(peak >= 8 && peak <= 13, `peak ${peak}`);
  console.log("iOS downloader tests passed!");
} finally {
  server.close();
  server.closeAllConnections();
  fs.rmSync(tmp, { recursive: true, force: true });
}
