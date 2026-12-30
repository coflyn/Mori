// Files bigger than one chunk must reach the native bridge whole and in order
import assert from "node:assert/strict";

const el = () => ({ classList: { add() {}, remove() {} }, style: {}, appendChild() {}, remove() {}, setAttribute() {} });
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.document ??= { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: el, body: el(), addEventListener() {} };
globalThis.CustomEvent ??= class { constructor(type, init) { Object.assign(this, { type }, init); } };
globalThis.FileReader = class {
  async readAsDataURL(blob) {
    this.result = "data:;base64," + Buffer.from(await blob.arrayBuffer()).toString("base64");
    this.onload();
  }
};

const calls = [];
const saved = [];
globalThis.window = {
  dispatchEvent: (e) => saved.push(e.detail.path),
  addEventListener() {},
  MoriMainBridge: {
    saveBase64File(data, folder, name, append, last) {
      calls.push({ bytes: Buffer.from(data, "base64"), append, last });
      return true;
    },
  },
};

const { saveBlobToMori } = await import("../public/js/modules/tools/storageHelper.ts");

const MB = 1024 * 1024;
for (const [size, chunks] of [[10, 1], [6 * MB, 1], [6 * MB + 1, 2], [14 * MB, 3]]) {
  calls.length = 0;
  const data = Buffer.alloc(size, (size % 200) + "mori");
  const res = await saveBlobToMori(new Blob([data]), "a.mp4");
  assert.equal(res.success, true);
  assert.equal(calls.length, chunks);
  assert.ok(Buffer.concat(calls.map((c) => c.bytes)).equals(data));
  assert.deepEqual(calls.map((c) => c.append), calls.map((_, i) => i > 0));
  assert.deepEqual(calls.map((c) => c.last), calls.map((_, i) => i === chunks - 1));
}
assert.equal(saved.length, 4);
console.log("save_chunks tests passed");
process.exit(0);
