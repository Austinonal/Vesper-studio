const {test}=require("node:test");
const assert=require("node:assert/strict");
const M=require("../model.js");
test("sample data survives JSON export",()=>{
  const b={version:1,project:M.seed().projects[0],files:[]};
  assert.deepEqual(M.validate(JSON.parse(JSON.stringify(b))),b);
});
test("broken references, duplicate IDs and unknown kinds are rejected",()=>{
  const b={version:1,project:M.seed().projects[0],files:[]};
  const o=b.project.objects[0];o.kind="file";assert.throws(()=>M.validate(b));
  o.kind="unknown";assert.throws(()=>M.validate(b));
  o.kind="note";b.project.objects.push(o);assert.throws(()=>M.validate(b));
});
test("digest keeps source attribution and original text",()=>{
  const notes=[M.object("note","Research","Copper reflects warm light.",0,0)];
  const copy=JSON.stringify(notes);
  assert.equal(M.digest(notes),"Research — Copper reflects warm light.");
  assert.equal(JSON.stringify(notes),copy);
});
