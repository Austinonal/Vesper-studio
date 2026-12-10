const {test}=require("node:test");
const assert=require("node:assert/strict");
const I=require("../incidents.js");
test("provinces come from headlines, everyday words only after จ.",()=>{
  assert.equal(Object.keys(I.PROVINCES).length,77);
  assert.equal(I.incProvince("ไฟไหม้โกดังที่ จ.เลย วอดทั้งหลัง"),"เลย");
  assert.equal(I.incProvince("เผยแพร่คลิป ไปเลย"),"");
  assert.equal(I.incProvince("รวบคนร้าย พระนครศรีอยุธยา"),"พระนครศรีอยุธยา","the long name wins over นครศรี");
  assert.equal(I.incProvince("ยิงกันกลางพัทยา"),"ชลบุรี");
  assert.equal(I.incProvince("เหตุที่ตากใบ นราธิวาส"),"นราธิวาส");
});
test("kinds and distances",()=>{
  assert.equal(I.incKind("รถชนกันบนถนน")[0],"accident");
  assert.equal(I.incKind("ประชาชนรวมตัว")[0],"other","ประชาชน is not a crash");
  assert.ok(Math.abs(I.incKm([13.75,100.5],[18.79,98.98])-585)<20);
});
test("quakes keep only well-formed USGS events; nearby or strong ones matter",()=>{
  const f=(id,mag,lat,lon,url="https://earthquake.usgs.gov/x")=>({id,properties:{mag,place:"p",time:1,url},geometry:{coordinates:[lon,lat,10]}});
  const q=I.parseQuakes(JSON.stringify({features:[f("a",5,20,97),f("b",4.6,-30,-71),f("c",7,-30,-71),f("d",5,20,97,"https://evil.example/")]}));
  assert.deepEqual(q.map(x=>x.id),["a","b","c"]);
  assert.deepEqual(q.filter(I.quakeMatters).map(x=>x.id),["a","c"]);
  // GDACS: near Thailand or red anywhere.
  assert.deepEqual([{level:"Green",lat:16,lon:103},{level:"Red",lat:-20,lon:60},{level:"Orange",lat:-8,lon:112}].map(I.hazardMatters),[true,true,false]);
});
test("wanted and missing headlines: tag and reward from the words",()=>{
  assert.equal(I.incWantedKind("ตร.ออกหมายจับคนร้าย"),"ประกาศจับ");
  assert.equal(I.incWantedKind("ช่วยตามหาเด็กหายตัว"),"ช่วยตามหา");
  assert.equal(I.incReward("ตั้งรางวัลนำจับ 100,000 บาท มือยิง"),"100,000 บาท");
  assert.equal(I.incReward("ตั้งรางวัล 1 ล้านบาท ตามหาลูก"),"1 ล้านบาท");
  assert.equal(I.incReward("ขายรถราคา 50,000 บาท"),"","no reward word, no reward");
});
