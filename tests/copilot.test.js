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
test("search tolerates typos, ranks titles first and keeps all items for an empty query", () => {
  const {findItems} = require("../copilot.js");
  const notes = [{title:"Notes", body:"palette for the poster"}, {title:"Palette", body:""}, {title:"Lens", body:""}];
  assert.deepEqual(findItems(notes, "palete").map(o => o.title), ["Palette", "Notes"]);
  assert.deepEqual(findItems(notes, "  "), notes);
  assert.deepEqual(findItems(notes, "zzzz"), []);
});
test("router splits intent from entity and chains steps", () => {
  const {routeCommand} = require("../copilot.js");
  assert.deepEqual(routeCommand("หาข้อมูลดาวอังคาร แล้วจดโน้ต"), [{intent:"wiki",entity:"ดาวอังคาร"},{intent:"note",entity:""}]);
  assert.deepEqual(routeCommand("what is Fuse.js? then summarize -> save note Research"),
    [{intent:"wiki",entity:"Fuse.js"},{intent:"summary",entity:""},{intent:"note",entity:"Research"}]);
  assert.deepEqual(routeCommand("เปิดเพลง lofi"), [{intent:"play",entity:"lofi"}]);
  assert.deepEqual(routeCommand("เปิด https://example.org"), [{intent:"open",entity:"https://example.org"}]);
  assert.deepEqual(routeCommand("จดโน้ต ไอเดียโปสเตอร์"), [{intent:"note",entity:"ไอเดียโปสเตอร์"}]);
  assert.deepEqual(routeCommand("playlist ideas"), [{intent:"copilot",entity:"playlist ideas"}]);
  assert.deepEqual(routeCommand("สรุป"), [{intent:"summary",entity:""}]);
  assert.deepEqual(routeCommand("  "), []);
});
test("router knows card and schedule commands", () => {
  const {routeCommand} = require("../copilot.js");
  assert.deepEqual(routeCommand("สร้างการ์ด ไอเดียปก"), [{intent:"note",entity:"ไอเดียปก"}]);
  assert.deepEqual(routeCommand("new card moodboard"), [{intent:"note",entity:"moodboard"}]);
  assert.deepEqual(routeCommand("จัดตาราง อ่านหนังสือ 45 นาที"), [{intent:"schedule",entity:"อ่านหนังสือ 45 นาที"}]);
  assert.deepEqual(routeCommand("schedule gym"), [{intent:"schedule",entity:"gym"}]);
  assert.deepEqual(routeCommand("scheduled posts"), [{intent:"copilot",entity:"scheduled posts"}]);
});
test("router switches the spoken voice", () => {
  const {routeCommand} = require("../copilot.js");
  assert.deepEqual(routeCommand("เปลี่ยนเสียงเป็น Nara"), [{intent:"voice",entity:"Nara"}]);
  assert.deepEqual(routeCommand("use voice Alice"), [{intent:"voice",entity:"Alice"}]);
  assert.deepEqual(routeCommand("ดูโมเดลเสียง"), [{intent:"voice",entity:""}]);
  assert.deepEqual(routeCommand("voice models"), [{intent:"voice",entity:""}]);
  assert.deepEqual(routeCommand("voiceover ideas"), [{intent:"copilot",entity:"voiceover ideas"}]);
});

test("named sites open in the browser, with an optional search", () => {
  const {routeCommand, siteLink} = require("../copilot.js");
  assert.deepEqual(routeCommand("เปิด gmail แล้วจดโน้ต"), [{intent:"site",entity:"gmail"},{intent:"note",entity:""}]);
  assert.deepEqual(routeCommand("เปิดกูเกิลหาแมวส้ม"), [{intent:"site",entity:"กูเกิลหาแมวส้ม"}]);
  assert.deepEqual(routeCommand("เปิด youtube lofi"), [{intent:"play",entity:"lofi"}]);
  assert.deepEqual(routeCommand("เปิดยูทูบ"), [{intent:"play",entity:""}]);
  assert.deepEqual(routeCommand("google แมวส้ม"), [{intent:"site",entity:"google แมวส้ม"}]);
  assert.deepEqual(routeCommand("เปิดเพลง lofi"), [{intent:"play",entity:"lofi"}]);
  assert.deepEqual(routeCommand("googled it"), [{intent:"copilot",entity:"googled it"}]);
  assert.equal(siteLink("google lofi hip hop").url, "https://www.google.com/search?q=lofi%20hip%20hop");
  assert.equal(siteLink("กูเกิลหาแมวส้ม").url, "https://www.google.com/search?q=" + encodeURIComponent("แมวส้ม"));
  assert.equal(siteLink("Chrome").url, "https://www.google.com/");
  assert.equal(siteLink("google maps ร้านกาแฟ").url, "https://www.google.com/maps/search/" + encodeURIComponent("ร้านกาแฟ"));
  assert.equal(siteLink("gmail", "invoice").url, "https://mail.google.com/mail/u/0/#search/invoice");
  assert.deepEqual(siteLink("google calendar meeting"), {label:"Google Calendar", query:"", url:"https://calendar.google.com/"});
});

test("keyword intents (Adapt style) find vocabulary anywhere and keep the rest as the entity", () => {
  const {routeCommand} = require("../copilot.js");
  assert.deepEqual(routeCommand("ช่วยหาข่าวการเงินหน่อย"), [{intent:"news",entity:"",topic:"fin"}]);
  assert.deepEqual(routeCommand("show me NewJeans news"), [{intent:"news",entity:"",topic:"nj"}]);
  assert.deepEqual(routeCommand("ข่าว"), [{intent:"news",entity:""}]);
  assert.deepEqual(routeCommand("ค้นพันทิป รีวิวมือถือ"), [{intent:"pantip",entity:"รีวิวมือถือ"}]);
  assert.deepEqual(routeCommand("ช่วยตามหาชื่อผู้ใช้ johndoe ที"), [{intent:"trace",entity:"johndoe"}]);
  assert.deepEqual(routeCommand("ดาวอังคาร หาข้อมูลหน่อย แล้วจดโน้ต"), [{intent:"wiki",entity:"ดาวอังคาร"},{intent:"note",entity:""}]);
  assert.deepEqual(routeCommand("find: note"), [{intent:"copilot",entity:"find: note"}]);
  assert.deepEqual(routeCommand("newsletter draft"), [{intent:"copilot",entity:"newsletter draft"}], "latin words must stand alone");
  assert.deepEqual(routeCommand("หาข้อมูลดาวอังคาร"), [{intent:"wiki",entity:"ดาวอังคาร"}], "prefix rules still win");
  // Speech-to-text spellings and spaces.
  assert.deepEqual(routeCommand("เปิดข่าวนิวจีนหน่อย"), [{intent:"news",entity:"",topic:"nj"}]);
  assert.deepEqual(routeCommand("ข่าว นิว จีนส์"), [{intent:"news",entity:"",topic:"nj"}]);
  assert.deepEqual(routeCommand("new jeans news"), [{intent:"news",entity:"",topic:"nj"}]);
  assert.deepEqual(routeCommand("ข่าวญี่ปุน"), [{intent:"news",entity:"",topic:"jp"}]);
  assert.deepEqual(routeCommand("ค้นพันทิพ รีวิวมือถือ"), [{intent:"pantip",entity:"รีวิวมือถือ"}]);
  assert.deepEqual(routeCommand("หา ข้อมูล ดาวอังคาร"), [{intent:"wiki",entity:"ดาวอังคาร"}]);
  assert.deepEqual(routeCommand("จดโน๊ต ซื้อนม"), [{intent:"note",entity:"ซื้อนม"}]);
  assert.deepEqual(routeCommand("เสื้อสีขาว"), [{intent:"copilot",entity:"เสื้อสีขาว"}], "ขาว is not ข่าว");
});
test("small talk is recognised only as a whole short sentence", () => {
  const {routeCommand} = require("../copilot.js");
  const talk = t => routeCommand(t).map(s => s.intent === "talk" ? s.entity : s.intent).join();
  assert.equal(talk("สวัสดีครับ"), "greet");
  assert.equal(talk("วันนี้มีอะไรบ้าง"), "today");
  assert.equal(talk("กี่โมงแล้ว"), "time");
  assert.equal(talk("วันนี้วันอะไร"), "date");
  assert.equal(talk("วันนี้เหนื่อยจัง"), "tired");
  assert.equal(talk("วันนี้อารมณ์ดีมาก"), "mood:5");
  assert.equal(talk("รู้สึกเฉย ๆ"), "mood:3");
  assert.equal(talk("มีข่าวอะไรบ้าง"), "news");
  assert.equal(talk("what can you do?"), "help");
  // Real commands keep their own intent.
  assert.equal(talk("ข่าวการเงิน"), "news");
  assert.equal(talk("หาข้อมูล ความเหนื่อย"), "wiki");
  assert.equal(talk("จดโน้ต สวัสดี"), "note");
  assert.equal(talk("ดีใจ"), "happy");
  for (const [said, key] of [["เบื่อจัง", "bored"], ["หิวข้าวแล้ว", "hungry"], ["หิวจัง", "hungry"], ["กินอะไรดี", "hungry"], ["เล่ามุกหน่อย", "joke"],
    ["ให้กำลังใจหน่อย", "cheer"], ["ผมเหงา", "lonely"], ["นอนไม่หลับ", "sleep"], ["ขอโทษนะ", "sorry"], ["อยู่ไหม", "there"],
    ["สบายดีไหม", "howru"], ["เป็นไงบ้าง", "howru"], ["โอเค", "ok"], ["หัวหรือก้อย", "coin"], ["ทอยเต๋า", "dice"], ["สุ่มเลข", "pick"],
    ["สุ่มเลข 1 ถึง 10", "pick:1-10"], ["อากาศวันนี้", "weather"], ["พรุ่งนี้มีอะไรบ้าง", "tomorrow"], ["love you", "love"]]) assert.equal(talk(said), key, said);
});
