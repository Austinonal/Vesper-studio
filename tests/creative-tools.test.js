const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const test = require("node:test");
const path = require("node:path");
const env = vm.createContext({TextEncoder});
for (const file of ["vendor/creative-tools.js", "oss.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), env);
}
test("QR encoder preserves UTF-8 bytes, quiet-zone rendering uses a square matrix", () => {
  const sample = "Vesper 🌀";
  const qr = env.qrModel(sample);
  assert.deepEqual(Buffer.from(qr.dataList[0].data, "latin1"), Buffer.from(sample));
  assert.equal(qr.getModuleCount(),21);
  assert.equal(qr.isDark(0,0),true);
  assert.equal(qr.isDark(1,1),false);
  assert.throws(()=>env.qrModel(""));
  assert.throws(()=>env.qrModel("A".repeat(1201)));
});
test("comparison reconstructs the original and revised draft", () => {
  const old = "Art in May", revised = "Art in June";
  const parts = env.Diff.diffWordsWithSpace(old,revised);
  assert.equal(parts.filter(p=>!p.added).map(p=>p.value).join(""),old);
  assert.equal(parts.filter(p=>!p.removed).map(p=>p.value).join(""),revised);
});
