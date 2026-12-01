import assert from "node:assert/strict";

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = bytes;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(v >= 100 || i === 0 ? 0 : 1)} ${units[i]}`;
}

function calculateProgress(bytes, contentLength) {
  if (contentLength > 0) {
    const pct = Math.min(99, Math.floor((bytes / contentLength) * 100));
    return {
      pct,
      statusText: `${formatBytes(bytes)} / ${formatBytes(contentLength)}`,
      badgeText: `${pct}%`,
    };
  }

  // Chunked or unknown length streams
  const mb = bytes / (1024 * 1024);
  const pct = Math.min(94, Math.round(15 + 79 * (mb / (mb + 80))));
  return {
    pct,
    statusText: formatBytes(bytes),
    badgeText: formatBytes(bytes),
  };
}

// 1. With Content-Length
const res1 = calculateProgress(50 * 1024 * 1024, 100 * 1024 * 1024);
assert.equal(res1.pct, 50);
assert.equal(res1.badgeText, "50%");

// Must stay <= 99% during stream so it doesn't rubber-band with onSaving (99%)
const atFull = calculateProgress(100 * 1024 * 1024, 100 * 1024 * 1024);
assert.equal(atFull.pct, 99);
assert.equal(atFull.badgeText, "99%");

// 2. Unknown Content-Length (Chunked streams / big files)
// Must NOT freeze at 95% early
const at7MB = calculateProgress(7.5 * 1024 * 1024, 0);
assert.ok(at7MB.pct < 30, `7.5MB should not freeze at 95%, got ${at7MB.pct}%`);
assert.equal(at7MB.badgeText, "7.5 MB");

const at100MB = calculateProgress(100 * 1024 * 1024, 0);
assert.ok(at100MB.pct > 50 && at100MB.pct < 70, `100MB progress: ${at100MB.pct}%`);
assert.equal(at100MB.badgeText, "100 MB");

const at500MB = calculateProgress(500 * 1024 * 1024, 0);
assert.ok(at500MB.pct <= 94, "Must stay <= 94% until finalized to disk");
assert.equal(at500MB.badgeText, "500 MB");

console.log("All progress calculation tests passed!");
