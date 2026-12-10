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
test("a book passes; bad colours, fonts, positions and non-JPEG images do not",()=>{
  const b={version:1,project:M.seed().projects[0],files:[]},o=b.project.objects[1];
  const good={cover:"#112233",ink:"#ffffff",text:"#000000",font:"serif",size:"m",pages:[{blocks:[{id:"body",type:"body",x:8,y:8,w:84},{id:"t",type:"text",text:"hi",x:1,y:2,w:50},{id:"i",type:"image",src:"data:image/jpeg;base64,AAAA",x:0,y:50,w:40}]}]};
  o.book=good;assert.doesNotThrow(()=>M.validate(b));
  for(const bad of [{...good,cover:"red"},{...good,font:"papyrus"},{...good,pages:[]},{...good,pages:"x"},null,
    {...good,pages:[{blocks:[{id:"t",type:"text",text:"a",x:120,y:0,w:10}]}]},
    {...good,pages:[{blocks:[{id:"i",type:"image",src:"javascript:alert(1)",x:0,y:0,w:10}]}]}]){o.book=bad;assert.throws(()=>M.validate(b),/Invalid book/);}
});
test("ink strokes are validated on import", () => {
  const b={version:1,project:M.seed().projects[0],files:[]};
  b.project.ink=[{points:[[1,2,.5],[3.5,4,1]],pen:true}];assert.doesNotThrow(()=>M.validate(b));
  for(const bad of [{points:[],pen:false},{points:[[1,2]],pen:false},{points:[[1,2,7]],pen:false},{points:[[1,"x",.5]],pen:false},{points:[[1,2,.5]],pen:"yes"},null]){b.project.ink=[bad];assert.throws(()=>M.validate(b),/Invalid ink/);}
  b.project.ink=Array(M.MAX_INK+1).fill({points:[[0,0,.5]],pen:false});assert.throws(()=>M.validate(b),/Invalid ink/);
});
