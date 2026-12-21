import assert from "node:assert/strict";
import { formatBytes, progressPercent } from "../public/js/downloader/size.ts";

// With Content-Length
assert.equal(progressPercent(50 * 1024 * 1024, 100 * 1024 * 1024), 50);
assert.equal(formatBytes(50 * 1024 * 1024), "50.0 MB");

// Must stay <= 99% during stream so it doesn't rubber-band with onSaving (99%)
assert.equal(progressPercent(100 * 1024 * 1024, 100 * 1024 * 1024), 99);

// Unknown Content-Length (Chunked streams / big files)
assert.equal(progressPercent(0, 0), 0);

// Must NOT freeze at 95% early
const at7MB = progressPercent(7.5 * 1024 * 1024, 0);
assert.ok(at7MB < 30, `7.5MB should not freeze at 95%, got ${at7MB}%`);
assert.equal(formatBytes(7.5 * 1024 * 1024), "7.5 MB");

const at100MB = progressPercent(100 * 1024 * 1024, 0);
assert.ok(at100MB > 50 && at100MB < 70, `100MB progress: ${at100MB}%`);
assert.equal(formatBytes(100 * 1024 * 1024), "100 MB");

const at500MB = progressPercent(500 * 1024 * 1024, 0);
assert.ok(at500MB <= 94, "Must stay <= 94% until finalized to disk");
assert.equal(formatBytes(500 * 1024 * 1024), "500 MB");

assert.equal(formatBytes(0), "0 B");
assert.equal(formatBytes(512), "512 B");

console.log("All progress calculation tests passed!");
