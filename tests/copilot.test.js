const {test} = require("node:test");
const assert = require("node:assert/strict");
const {copilotResult} = require("../copilot.js");
const items = [{id:"a",title:"ภาพ",kind:"note",body:"เทียบสี\nhttps://example.org/art"}, {id:"b",title:"Mechanical",kind:"file",body:""}];
test("bilingual commands only read scoped matching objects", () => {
  assert.deepEqual(copilotResult("ค้นหาสี",items).matches,[items[0]]);
  assert.deepEqual(copilotResult("find: MECHANICAL",items).matches,[items[1]]);
  assert.equal(copilotResult("brief ภาพ",items).text,"ภาพ\nเทียบสี");
  assert.match(copilotResult("วางแผน",items).text,/ตรวจไฟล์ Mechanical/);
  assert.match(copilotResult("checklist",items).text,/- \[ \] เทียบสี/);
  assert.equal(copilotResult("ลิงก์",items).text,"ภาพ\nhttps://example.org/art");
  assert.ok(copilotResult("unknown",items).hint);
  assert.ok(copilotResult("find",items).hint);
  assert.ok(copilotResult("brief",[]).hint);
});
