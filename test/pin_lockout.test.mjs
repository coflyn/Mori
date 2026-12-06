import assert from "node:assert";
import { pinLockRemainingMs, recordPinFailure, clearPinFailures } from "../public/js/utils/pinLockout.js";

console.log("Running PIN lockout tests...");

const previousStorage = globalThis.localStorage;
const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};

const t0 = 1_000_000;
for (let i = 1; i <= 4; i++) {
  assert.strictEqual(recordPinFailure(t0), 0, `try ${i} should be free`);
}
assert.strictEqual(pinLockRemainingMs(t0), 0);

assert.strictEqual(recordPinFailure(t0), 30_000, "5th wrong PIN waits 30s");
assert.strictEqual(pinLockRemainingMs(t0 + 10_000), 20_000);
assert.strictEqual(pinLockRemainingMs(t0 + 30_000), 0);

assert.strictEqual(recordPinFailure(t0), 60_000, "6th wrong PIN waits 60s");
for (let i = 0; i < 20; i++) recordPinFailure(t0);
assert.strictEqual(recordPinFailure(t0), 15 * 60_000, "wait is capped at 15 minutes");

clearPinFailures();
assert.strictEqual(pinLockRemainingMs(t0), 0);
assert.strictEqual(recordPinFailure(t0), 0, "correct PIN resets the counter");

globalThis.localStorage = previousStorage;
console.log("PIN lockout tests passed!");
