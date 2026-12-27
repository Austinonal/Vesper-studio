"use strict";

// Fuzzy, ranked search shared by the library, command palette and copilot; empty query keeps everything.
function findItems(items, query, keys = [{name:"title", weight:2}, "body"]) {
  query = query.trim();
  if (!query) return items;
  const Fuse = globalThis.Fuse || require("./vendor/fuse.js").Fuse;
  return new Fuse(items, {keys, ignoreLocation:true, ignoreFieldNorm:true, threshold:0.3}).search(query).map(r => r.item);
}

function copilotResult(input, objects) {
  const command = input.trim();
  const commands = [
    ["find", /^(?:find\b|search\b|ค้นหา|หา)/iu],
    ["brief", /^(?:brief\b|summarize\b|สรุป)/iu],
    ["plan", /^(?:plan\b|วางแผน|แผน)/iu],
    ["checklist", /^(?:checklist\b|เช็กลิสต์|เช็คลิสต์)/iu],
    ["links", /^(?:links\b|ลิงก์)/iu]
  ];
  const match = commands.find(([, pattern]) => pattern.test(command));
  if (!match) return {hint:"ลองพิมพ์ สรุป, วางแผน, เช็กลิสต์, ลิงก์ หรือ ค้นหา ตามด้วยคำที่ต้องการ"};
  const [mode, pattern] = match;
  const query = command.replace(pattern, "").replace(/^\s*[:：]\s*/u,"").trim().toLocaleLowerCase();
  if (mode === "find" && !query) return {hint:"ระบุคำค้น เช่น ค้นหา lens"};
  const sources = findItems(objects, query);
  if (!sources.length) return {hint:"ไม่มีรายการที่ตรงในขอบเขตนี้"};
  if (mode === "find") return {matches:sources};
  const titles = {brief:"สรุปโปรเจกต์", plan:"แผนตรวจงาน", checklist:"เช็กลิสต์จากโน้ต", links:"ลิงก์อ้างอิง"};
  const blocks = [];
  for (const item of sources) {
    const lines = item.body.split(/\r?\n/u).map(line => line.trim()).filter(Boolean);
    if (mode === "brief") blocks.push(item.title + (lines.length ? "\n" + lines[0].slice(0,360) : ""));
    if (mode === "plan") blocks.push("- [ ] " + (item.kind === "file" ? "ตรวจไฟล์ " : "ทบทวน ") + item.title + "\n      ผลที่ต้องบันทึก: ข้อสรุปและขั้นตอนถัดไป");
    if (mode === "checklist" && lines.length) blocks.push(item.title + "\n" + lines.map(s => "- [ ] " + s.replace(/^(?:[-*]\s+(?:\[[ xX]\]\s*)?|\d+[.)]\s+)/u,"")).join("\n"));
    if (mode === "links") {
      const links = [...new Set(item.body.match(/https?:\/\/[^\s<>"']+/gu) || [])];
      if (links.length) blocks.push(item.title + "\n" + links.join("\n"));
    }
  }
  return blocks.length ? {title:titles[mode], text:blocks.join("\n\n")} : {hint:"ไม่มีข้อความหรือลิงก์สำหรับคำสั่งนี้"};
}

function copilot(query) {
  const workspace = project();
  const command = field(typeof query==="string" && query.trim() || "สรุป", 256), scope = el("select"), output = el("div");
  for (const [name,value] of [["ทั้งกระดาน","all"],["เฉพาะการ์ดที่เลือก","selected"]]) {
    const option = el("option","",name);
    option.value = value;
    option.disabled = value === "selected" && !selected();
    scope.append(option);
  }
  function run() {
    const sources = scope.value === "selected" ? [selected()].filter(Boolean) : workspace.objects;
    const result = copilotResult(command.value, sources);
    output.replaceChildren();
    if (result.hint) { output.append(el("p","",result.hint)); return; }
    if (result.matches) {
      for (const item of result.matches) output.append(action(item.title, () => { $("dialog").close(); choose(item.id); }));
      return;
    }
    const preview = el("textarea");
    preview.rows = 7;
    preview.value = result.text;
    const save = action("บันทึกร่างเป็นโน้ต", guarded(() => {
      if (!preview.value.trim()) throw Error("ร่างยังว่างอยู่");
      if (preview.value.length > 60000) throw Error("เลือกการ์ดหรือระบุคำค้นเพื่อให้ร่างสั้นกว่า 60,001 ตัวอักษร");
      if (workspace.objects.length >= 500) throw Error("Workspace limit is 500 objects.");
      if (state.active !== workspace.id) return;
      const count = workspace.objects.length;
      addObject("note",result.title,preview.value);
      if (workspace.objects.length > count) $("dialog").close();
    }));
    output.append(label("ร่างที่แก้ไขได้ · " + result.title,preview),foot(save));
  }
  const examples = el("div","chips");
  for (const sample of ["สรุป","วางแผน","เช็กลิสต์","ลิงก์","ค้นหา "]) {
    const b = el("button","",sample.trim());
    b.onclick = () => { command.value = sample; run(); command.focus(); };
    examples.append(b);
  }
  command.onkeydown = e => { if(e.key === "Enter") {e.preventDefault();run();} };
  command.oninput = () => output.replaceChildren();
  scope.onchange = run;
  dialog("Project copilot",label("คำสั่งภาษาไทย / English command",command),examples,label("ใช้ข้อมูลจาก",scope),action("แสดงผล",run),output);
  run();
  command.focus();
  command.select();
}

// Sites the open command knows by name: [label, home page, search prefix]. They open in the default browser;
// YouTube stays with the play intent, which opens Trela View like the home prompt does.
const SITES = {
  google: ["Google", "https://www.google.com/", "https://www.google.com/search?q="],
  gmail: ["Gmail", "https://mail.google.com/", "https://mail.google.com/mail/u/0/#search/"],
  maps: ["Google Maps", "https://www.google.com/maps", "https://www.google.com/maps/search/"],
  drive: ["Google Drive", "https://drive.google.com/", "https://drive.google.com/drive/search?q="],
  calendar: ["Google Calendar", "https://calendar.google.com/", ""],
  facebook: ["Facebook", "https://www.facebook.com/", "https://www.facebook.com/search/top?q="],
  github: ["GitHub", "https://github.com/", "https://github.com/search?q="]
};
const SITE_ALIAS = {กูเกิล: "google", กูเกิ้ล: "google", chrome: "google", โครม: "google", จีเมล: "gmail",
  googlemaps: "maps", แผนที่: "maps", googledrive: "drive", googlecalendar: "calendar", เฟซบุ๊ก: "facebook", เฟสบุ๊ค: "facebook"};
const SITE_NAMES = "google\\s*(?:maps|drive|calendar)|google|กูเกิล|กูเกิ้ล|gmail|จีเมล|chrome|โครม|maps|แผนที่|facebook|เฟซบุ๊ก|เฟสบุ๊ค|github";

// "google maps ร้านกาแฟ" -> a Maps search; a bare name searches the chained topic, else opens the home page.
function siteLink(entity, topic = "") {
  let [, said, query] = entity.match(new RegExp(`^(${SITE_NAMES})(?![a-z])\\s*(?:ค้นหา|หา|search(?:\\s+for)?(?![a-z]))?\\s*(.*)$`, "isu"));
  query = query || topic;
  const key = said.toLowerCase().replace(/\s+/g, ""), [label, home, search] = SITES[SITE_ALIAS[key] || key];
  return {label, query: search ? query : "", url: query && search ? search + encodeURIComponent(query) : home};
}

// Rule-based command router: first matching pattern is the intent, the rest of the step is the entity.
const INTENTS = [
  ["open", /^(?:เปิดเว็บ|เปิดลิงก์|เปิด|open)\s*(?=https?:\/\/)/iu],
  ["site", new RegExp(`^(?:(?:เปิด|ไปที่|open|go\\s+to)\\s*)?(?=(?:${SITE_NAMES})(?![a-z]))`, "iu")],
  ["voice", /^(?:เปลี่ยนเสียง(?:เป็น)?|สลับเสียง(?:เป็น)?|ใช้เสียง|(?:ดู)?โมเดลเสียง|เสียงและโมเดล|(?:use|set|change)\s+(?:the\s+)?voice(?:\s+to)?|voice\s+models?)(?![a-z])\s*/iu],
  ["wiki", /^(?:หาข้อมูล(?:เกี่ยวกับ)?|ค้นข้อมูล(?:เกี่ยวกับ)?|ข้อมูลเกี่ยวกับ|วิกิ(?:พีเดีย)?|wiki(?:pedia)?|look\s*up|what\s+is|who\s+(?:is|was))(?![a-z])\s*/iu],
  ["play", /^(?:(?:(?:เปิด|ดู|ไปที่|open|watch)\s*)?(?:youtube|ยูทูบ|ยูทูป)|เปิดเพลง|ฟังเพลง|เปิดคลิป|ดูคลิป|เล่นเพลง|เล่น|play|watch)(?![a-z])\s*/iu],
  ["schedule", /^(?:จัดตาราง|ลงตาราง|ลงปฏิทิน|นัดหมาย|schedule|add\s+to\s+(?:calendar|schedule))(?![a-z])\s*/iu],
  ["note", /^(?:จดโน[้๊]ต|สร้างการ์ด|เพิ่มการ์ด|(?:make|new|add)\s+(?:a\s+)?card|จดบันทึก|สร้างโน[้๊]ต|บันทึกเป็นโน้ต|บันทึก|จด|(?:make|new|save|take)\s+(?:a\s+)?note|note)(?![a-z])\s*/iu],
  ["summary", /^(?:สรุป(?:ให้)?|summari[sz]e|brief)(?![a-z])\s*/iu]
];
// shortcut: "แล้ว" inside a topic also splits the chain; add quoting if real topics hit this.
const CHAIN = /\s*(?:แล้วก็|แล้ว|จากนั้น|->|→)\s*|\s+(?:and\s+)?then\s+/iu;

// Keyword intents in the style of MycroftAI/adapt (Apache-2.0): each intent requires vocabulary that may sit
// anywhere in the step ("ช่วยหาข่าวการเงินหน่อย"), optional vocabulary raises its confidence, and the best-covered
// intent wins. The words no vocabulary claims are the entity. Prefix commands above still win first.
// Misspellings are listed on purpose: speech-to-text and quick typing rarely spell names the official way.
const VOCAB = {
  News: ["ข่าว", "นิวส์", "news", "headlines", "headline"],
  Pantip: ["พันทิป", "พันทิพ", "พันธิป", "พันธ์ทิป", "พันทิบ", "แพนทิป", "pantip", "pan tip"],
  Trace: ["ตามหาชื่อผู้ใช้", "ตามหาชื่อ", "ค้นชื่อผู้ใช้", "สืบชื่อ", "เทรซ", "เทรส", "trace"],
  Wiki: ["หาข้อมูลเกี่ยวกับ", "หาข้อมูล", "หาข้อมุล", "ค้นข้อมูล", "ข้อมูลเกี่ยวกับ", "วิกิพีเดีย", "วิกิพิเดีย", "วิกิ", "วิกี้", "wikipedia", "wiki"],
  Note: ["จดโน้ต", "จดโน๊ต", "สร้างโน้ต", "สร้างโน๊ต", "บันทึกโน้ต", "บันทึกโน๊ต"],
  Search: ["ค้นหา", "ค้น", "หา", "search", "find", "เปิด", "ดู", "open", "show"],
  Filler: ["ช่วย", "ให้หน่อย", "หน่อย", "ที", "ครับ", "ค่ะ", "คะ", "นะ", "please", "for me", "me", "ใน", "เรื่อง", "about", "on"]
};
const NEWS_TOPICS = {th: ["ไทย", "thai", "thailand"],
  world: ["ต่างประเทศ", "ต่างประเทส", "ตปท", "โลก", "world", "international", "global"],
  kr: ["เกาหลี", "เกาลี", "โคเรีย", "korea", "korean"],
  jp: ["ญี่ปุ่น", "ญี่ปุน", "ยี่ปุ่น", "ยี่ปุน", "ยุ่น", "เจแปน", "japan", "japanese"],
  fin: ["การเงิน", "เศรษฐกิจ", "เศรษฐกิด", "เศรฐกิจ", "หุ้น", "ลงทุน", "ไฟแนนซ์", "ไฟแนนซ", "finance", "financial", "business",
    "market", "markets", "stock", "stocks", "economy"],
  nj: ["newjeans", "new jeans", "newjean", "new jean", "นิวจีนส์", "นิวจีนซ์", "นิวจีนส", "นิวจีน", "นิวยีนส์", "นิวยีน", "นิวจินส์",
    "นิวจิน", "뉴진스", "뉴진", "ニュージーンズ"]};
const KEYWORD_INTENTS = [
  {intent: "news", require: ["News"], optionally: ["NewsTopic", "Search"]},
  {intent: "pantip", require: ["Pantip"], optionally: ["Search"]},
  {intent: "trace", require: ["Trace"], optionally: ["Search"]},
  {intent: "wiki", require: ["Wiki"], optionally: ["Search"]},
  {intent: "note", require: ["Note"]}
];

// Every occurrence of a vocabulary word; latin words must stand alone, Thai has no spaces so substrings count.
// Speech-to-text often splits Thai words ("นิว จีนส์"), so a Thai word may carry one space between its letters.
function findVocab(step, words) {
  const lower = step.toLocaleLowerCase(), hits = [], edge = i => !/[a-z0-9]/.test(lower[i] || "");
  for (const word of words) {
    const latin = /[a-z]/.test(word), escape = t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const m of lower.matchAll(new RegExp(latin ? escape(word) : [...word].map(escape).join("\\s?"), "gu"))) {
      const at = m.index, end = at + m[0].length;
      if (latin && !(edge(at - 1) && edge(end))) continue;
      hits.push({at, end, word});
    }
  }
  return hits;
}

function keywordIntent(step) {
  const topics = Object.entries(NEWS_TOPICS).flatMap(([key, words]) => findVocab(step, words).map(h => ({...h, key})));
  const vocab = name => name === "NewsTopic" ? topics : findVocab(step, VOCAB[name]);
  let best = null;
  for (const {intent, require, optionally = []} of KEYWORD_INTENTS) {
    const needed = require.map(vocab);
    if (needed.some(hits => !hits.length)) continue;
    // Claim the longest words first so "หาข้อมูล" is not also read as "หา"; overlapping hits are dropped.
    const claimed = [];
    for (const hit of [...needed.flat(), ...optionally.flatMap(vocab), ...findVocab(step, VOCAB.Filler)].sort((a, b) => (b.end - b.at) - (a.end - a.at)))
      if (!claimed.some(c => hit.at < c.end && c.at < hit.end)) claimed.push(hit);
    const covered = claimed.reduce((n, c) => n + step.slice(c.at, c.end).replace(/\s/g, "").length, 0), confidence = covered / step.replace(/\s/g, "").length;
    if (!best || confidence > best.confidence) {
      let entity = step;
      for (const c of [...claimed].sort((a, b) => b.at - a.at)) entity = entity.slice(0, c.at) + " " + entity.slice(c.end);
      best = {intent, entity: entity.replace(/[?？]+/gu, "").replace(/\s+/g, " ").trim(), confidence,
        ...(intent === "news" && {topic: claimed.find(c => c.key)?.key})};
    }
  }
  return best && {intent: best.intent, entity: best.entity, ...(best.topic && {topic: best.topic})};
}

function routeCommand(text) {
  return text.split(CHAIN).map(step => step.trim()).filter(Boolean).map(step => {
    for (const [intent, pattern] of INTENTS) {
      const match = step.match(pattern);
      if (match) return {intent, entity: step.slice(match[0].length).replace(/[?？]+$/u, "").trim()};
    }
    const talk = talkIntent(step);
    if (talk) return {intent: "talk", entity: talk};
    return keywordIntent(step) || {intent: "copilot", entity: step};
  });
}

// Small talk: whole short sentences only (optional lead-in and polite endings), so real commands never land here.
// Checked in order; the reply in talkReply reads the user's own calendar, mood and news.
const TALK_LEAD = "(?:(?:hey\\s+)?(?:trela|vesper)|เทรล่า|เทรลา|เวสเปอร์|วันนี้|ตอนนี้|ผม|ฉัน|เรา|คุณ|เธอ|นาย)";
const TALK_END = "(?:\\s*(?:ครับ|คับ|ค่ะ|คะ|นะ|จ้า|จ๊ะ|จัง|เลย|หน่อย|มั้ย|ไหม|บ้าง|ล่ะ|trela|vesper|เทรล่า|เทรลา|เวสเปอร์|[?!？.]))*";
const TALK = [
  ["greet", "สวัสดี|หวัดดี|ดีจ้า|ดีครับ|ดีค่ะ|hello|hi|hey|good\\s+(?:morning|afternoon|evening)"],
  ["mood", "(?:อารมณ์|รู้สึก)\\s*(?:ก็)?\\s*(ดีมาก|ดี|เฉย\\s?ๆ|เฉยๆ|แย่มาก|แย่)"],
  ["tired", "(?:เหนื่อย|เครียด|ง่วง|ท้อ|ไม่ไหว|หมดแรง|tired|stressed|exhausted)(?:\\s*(?:มาก|แล้ว|สุดๆ))*"],
  ["bored", "เบื่อ(?:\\s*(?:มาก|แล้ว|สุดๆ))*|ไม่มีอะไรทำ|ว่างจัง|bored"],
  ["hungry", "หิว(?:ข้าว)?|กินอะไรดี|มื้อนี้กินอะไร(?:ดี)?|what\\s+should\\s+i\\s+eat"],
  ["joke", "เล่ามุก|มุกตลก|เล่าเรื่องตลก|ขอมุก|(?:tell\\s+(?:me\\s+)?a\\s+)?joke"],
  ["cheer", "ให้กำลังใจ|cheer\\s+me\\s+up|encourage\\s+me"],
  ["lonely", "เหงา|lonely"],
  ["happy", "ดีใจ|มีความสุข|แฮปปี้|happy"],
  ["sleep", "นอนไม่หลับ|can'?t\\s+sleep"],
  ["sorry", "ขอโทษ|sorry"],
  ["there", "อยู่|ฮัลโหล|are\\s+you\\s+there"],
  ["howru", "สบายดี|เป็นไง|how\\s+are\\s+you"],
  ["love", "รัก|ชอบ|love\\s+you"],
  ["ok", "โอเค|ok(?:ay)?|อืม|ได้|เข้าใจแล้ว"],
  ["coin", "หัวหรือก้อย|โยนเหรียญ|flip\\s+a\\s+coin"],
  ["dice", "ทอย(?:ลูก)?เต๋า|roll\\s+(?:a\\s+)?dice?"],
  ["pick", "สุ่มเลข(?:\\s*(\\d{1,6})\\s*(?:-|ถึง)\\s*(\\d{1,6}))?|random\\s+number"],
  ["weather", "อากาศ(?:เป็นยังไง|วันนี้)?|ฝนจะตก|weather"],
  ["tomorrow", "พรุ่งนี้(?:มี)?(?:อะไร|นัด(?:อะไร)?|งานอะไร|ตาราง)?|what'?s\\s+(?:on\\s+)?tomorrow"],
  ["date", "วันอะไร|วันที่เท่า(?:ไร|ไหร่)|วันที่อะไร|what\\s+day(?:\\s+is\\s+(?:it|today))?|what'?s\\s+the\\s+date"],
  ["time", "กี่โมง(?:แล้ว)?|เวลาเท่า(?:ไร|ไหร่)|what\\s+time(?:\\s+is\\s+it)?"],
  ["news", "(?:มี|ขอ|อ่าน)?\\s*(?:ข่าวอะไร|หัวข่าว|ข่าวล่าสุด|ข่าวเด่น)|what'?s\\s+(?:the\\s+)?news"],
  ["today", "(?:มี)?(?:อะไร(?:ต้องทำ)?|นัด(?:อะไร)?|งานอะไร|ตาราง(?:วันนี้)?|แผน(?:วันนี้)?)|what'?s\\s+(?:on\\s+)?(?:today|my\\s+day)"],
  ["thanks", "ขอบคุณ(?:มาก)?|ขอบใจ|thanks?(?:\\s+you)?|thx"],
  ["praise", "เก่ง(?:มาก)?|เยี่ยม(?:มาก)?|สุดยอด|good\\s+job|nice|great"],
  ["help", "(?:ทำ|ช่วย|สั่ง|ใช้)อะไรได้|what\\s+can\\s+you\\s+do|help"],
  ["who", "(?:เป็น)?ใคร|ชื่ออะไร|who\\s+are\\s+you|what'?s\\s+your\\s+name"],
  ["bye", "ฝันดี|ราตรีสวัสดิ์|บาย(?:\\s?ๆ)?|ไปก่อน|good\\s*night|bye"]
].map(([key, body]) => [key, new RegExp(`^(?:${TALK_LEAD}\\s*)*(?:${body})${TALK_END}\\s*$`, "iu")]);
const MOOD_WORDS = {แย่มาก: 1, แย่: 2, เฉย: 3, ดี: 4, ดีมาก: 5};

// "talk key", or "mood:N" for a mood sentence; null when the step is not small talk.
function talkIntent(step) {
  for (const [key, pattern] of TALK) {
    const m = step.trim().match(pattern);
    if (m) return key === "mood" ? "mood:" + MOOD_WORDS[m[1].replace(/\s?ๆ/u, "")] : key === "pick" && m[1] ? "pick:" + m[1] + "-" + m[2] : key;
  }
  return null;
}

const pickOne = list => list[Math.floor(Math.random() * list.length)];
// Today's not-done Trela tasks plus Google Calendar events, soonest first; next is the first still ahead.
const tomorrowKey = () => { const d = new Date(); d.setDate(d.getDate() + 1); return E.dkey(d); };
function todayPlan(day = localDay()) {
  const now = new Date(), min = day === localDay() ? now.getHours() * 60 + now.getMinutes() : -1;
  const mine = (project().events || []).filter(e => e.date === day && !e.done && !e.brk).map(e => ({title: e.title, start: e.start}));
  const google = alertStore("events", []).filter(e => !e.allDay && dayKey(new Date(e.start)) === day)
    .map(e => { const d = new Date(e.start); return {title: e.title, start: d.getHours() * 60 + d.getMinutes()}; });
  const all = [...mine, ...google].sort((a, b) => (a.start ?? 1e9) - (b.start ?? 1e9));
  return {all, next: all.find(e => e.start != null && e.start >= min)};
}
const planLine = ({all, next}) => !all.length ? "วันนี้ยังไม่มีนัดหรืองานในตารางครับ"
  : "วันนี้มี " + all.length + " รายการ" + (next ? " ถัดไปคือ " + next.title + " ตอน " + E.hm(next.start) : " ที่ลงเวลาไว้ผ่านไปหมดแล้ว");

function talkReply(key) {
  const h = new Date().getHours(), plan = todayPlan();
  if (key.startsWith("pick:")) {
    const [a, b] = key.slice(5).split("-").map(Number), lo = Math.min(a, b), hi = Math.max(a, b);
    return "ได้เลข " + (lo + Math.floor(Math.random() * (hi - lo + 1))) + " ครับ (" + lo + "–" + hi + ")";
  }
  if (key.startsWith("mood:")) {
    const level = +key.slice(5), today = dayKey(new Date());
    if (moodOf(moodData(), today) !== level) setMood(today, level);  // setMood clears on a repeat pick
    return "บันทึกอารมณ์วันนี้ว่า " + MOOD_NAMES[level - 1] + " แล้วครับ" + (level >= 4 ? " ดีใจด้วยครับ" : level <= 2 ? " ถ้าอยากเล่าอะไร จดไว้ในเล่มได้นะครับ" : "");
  }
  switch (key) {
    case "greet": return (h < 5 ? "ดึกแล้วนะครับ" : h < 12 ? "สวัสดีตอนเช้าครับ" : h < 17 ? "สวัสดีตอนบ่ายครับ" : h < 21 ? "สวัสดีตอนเย็นครับ" : "สวัสดีครับ ดึกแล้วนะ") + " " + planLine(plan);
    case "today": return plan.all.length ? planLine(plan) + " ทั้งหมดมี " + plan.all.map(e => (e.start == null ? "" : E.hm(e.start) + " ") + e.title).join(", ") : planLine(plan);
    case "time": return "ตอนนี้ " + new Intl.DateTimeFormat("th-TH", {hour: "2-digit", minute: "2-digit"}).format(new Date()) + " น. ครับ";
    case "date": return "วันนี้" + new Intl.DateTimeFormat("th-TH", {dateStyle: "full"}).format(new Date()) + "ครับ";
    case "tired": return pickOne(["พักหน่อยไหมครับ", "เหนื่อยก็พักก่อนนะครับ", "หายใจลึกๆ ก่อนครับ"]) + " " + (plan.next ? "นัดถัดไป " + E.hm(plan.next.start) + " ยังพอมีเวลา" : "วันนี้ไม่มีนัดแล้ว พักได้เต็มที่") + " ถ้าอยากบันทึก พูดว่า รู้สึกแย่ ได้เลยครับ";
    case "news": {
      const rows = newsArchive().filter(r => r.key === category).sort((a, b) => b.date - a.date).slice(0, 3);
      return rows.length ? "ข่าว" + newsNames[category] + "ล่าสุด " + rows.map((r, i) => (i + 1) + ". " + r.title).join(" ") : "ยังไม่มีข่าวในเครื่องครับ เปิดหน้า Home ให้โหลดข่าวก่อนนะครับ";
    }
    case "thanks": return pickOne(["ยินดีครับ", "ด้วยความยินดีครับ", "ได้เสมอครับ"]);
    case "praise": return pickOne(["ขอบคุณครับ", "ดีใจที่ช่วยได้ครับ", "เขินเลยครับ"]);
    case "help": return "ลองพูดว่า วันนี้มีอะไรบ้าง, มีข่าวอะไรบ้าง, จัดตาราง อ่านหนังสือ 30 นาที, หาข้อมูล ดาวอังคาร, จดโน้ต ไอเดีย, เปิดเพลง lofi หรือ รู้สึกดี ก็ได้ครับ คุยเล่นก็ได้ เช่น พรุ่งนี้มีอะไร, เบื่อจัง, กินอะไรดี, เล่ามุก, หัวหรือก้อย";
    case "who": return "ผมชื่อ Trela ครับ ผู้ช่วยที่ทำงานอยู่ในเครื่องนี้ ดูตาราง ข่าว อารมณ์ และสั่งงานในแอปให้ได้ครับ";
    case "bored": {
      const today = localDay(), on = outings.filter(o => /ช่วงจัดงาน|ตลอดปี/.test(outingStatus(o, today))), o = on.length && pickOne(on);
      return pickOne(["เบื่อเหรอครับ", "งั้นหาอะไรทำกัน"]) + " " + (o ? "ลองไป " + o.title + " ที่ " + o.venue + " ไหมครับ" : "") + " หรือพูดว่า เปิดเพลง lofi ก็ได้ครับ";
    }
    case "hungry": return "ลอง" + pickOne(["ข้าวมันไก่", "กะเพราไข่ดาว", "ส้มตำไก่ย่าง", "ก๋วยเตี๋ยวเรือ", "ข้าวผัด", "ราดหน้า", "สุกี้", "ข้าวขาหมู", "ผัดไทย", "ต้มยำ"]) + "ไหมครับ ไม่ถูกใจถามใหม่ได้";
    case "joke": return pickOne(["อะไรเอ่ย ยิ่งตัดยิ่งยาว … ถนนครับ", "อะไรเอ่ย มีฟันแต่ไม่มีปาก … หวีครับ", "อะไรเอ่ย มีขาแต่เดินไม่ได้ … โต๊ะครับ",
      "ทำไมคอมไม่เคยหิว … เพราะมีไบต์อยู่แล้วครับ", "โปรแกรมเมอร์ไม่ชอบไปป่า … เพราะมีบั๊กเยอะครับ"]);
    case "cheer": return pickOne(["ทำมาถึงตรงนี้ได้ก็เก่งแล้วครับ", "ค่อยๆ ไปทีละขั้นก็ถึงครับ", "วันนี้ไม่ดี พรุ่งนี้เริ่มใหม่ได้เสมอครับ", "พักได้ แต่อย่าเพิ่งยอมแพ้นะครับ"]);
    case "lonely": return "ผมอยู่ตรงนี้ครับ อยากเล่าอะไรพิมพ์มาได้เลย หรือจดไว้ในเล่มใน Library ก็ได้ครับ";
    case "happy": return "ดีใจด้วยครับ อยากบันทึกไว้ พูดว่า รู้สึกดีมาก ได้เลยครับ";
    case "sleep": return "ลองวางจอ หายใจช้าๆ สักสองสามนาทีครับ ตอนนี้ " + new Intl.DateTimeFormat("th-TH", {hour: "2-digit", minute: "2-digit"}).format(new Date()) + " น. แล้ว" + (todayPlan(tomorrowKey()).all.length ? " พรุ่งนี้มีนัดด้วยนะครับ" : "");
    case "sorry": return pickOne(["ไม่เป็นไรครับ", "ไม่ต้องขอโทษครับ"]);
    case "there": return pickOne(["อยู่ครับ", "อยู่ตรงนี้ครับ มีอะไรให้ช่วยครับ"]);
    case "howru": return "ผมสบายดีครับ แล้วคุณล่ะครับ วันนี้เป็นไงบ้าง";
    case "love": return "ขอบคุณครับ ผมก็ดีใจที่ได้ช่วยคุณทุกวันครับ";
    case "ok": return pickOne(["ครับ", "ได้ครับ", "รับทราบครับ"]);
    case "coin": return Math.random() < .5 ? "ออกหัวครับ" : "ออกก้อยครับ";
    case "dice": return "ทอยได้ " + (1 + Math.floor(Math.random() * 6)) + " ครับ";
    case "pick": return "ได้เลข " + (1 + Math.floor(Math.random() * 100)) + " ครับ (1–100) ระบุช่วงได้ เช่น สุ่มเลข 1 ถึง 10";
    case "weather": return "ผมยังดูสภาพอากาศไม่ได้ครับ ลองพูดว่า เปิด google ค้นหา อากาศวันนี้ ครับ";
    case "tomorrow": {
      const t = todayPlan(tomorrowKey());
      return t.all.length ? "พรุ่งนี้มี " + t.all.length + " รายการครับ " + t.all.map(e => (e.start == null ? "" : E.hm(e.start) + " ") + e.title).join(", ") : "พรุ่งนี้ยังว่างครับ";
    }
    case "bye": return h >= 20 || h < 5 ? "ฝันดีครับ พรุ่งนี้เจอกัน" : "แล้วเจอกันครับ";
  }
  return "";
}
const NOT_UNDERSTOOD = "ยังไม่เข้าใจครับ ลองพูดว่า วันนี้มีอะไรบ้าง, มีข่าวอะไรบ้าง หรือ ทำอะไรได้บ้าง";

// A message with one clear way out.
function notice(title, text) {
  const ok = action("ตกลง", () => $("dialog").close());
  dialog(title, el("p", "", text), foot(ok));
  ok.focus();
}

function shorten(text) {
  const head = [...new Intl.Segmenter(undefined, {granularity: "sentence"}).segment(text)].slice(0, 3).map(s => s.segment).join("").trim();
  return head.length > 600 ? head.slice(0, 600) + "…" : head;
}

async function openLink(url) {
  if (location.protocol === "file:") return window.open(url, "_blank", "noopener");
  const response = await fetch("/api/open", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({url})});
  if (!response.ok) throw Error("เปิดลิงก์ไม่ได้: " + url);
}

function showDraft(page) {
  const preview = el("textarea");
  preview.rows = 9;
  preview.value = page.text + (page.url ? "\n\nที่มา: " + page.url : "");
  const save = action("บันทึกเป็นโน้ต", guarded(() => {
    enterStudio();
    addObject("note", page.title.slice(0, 120), preview.value);
    $("dialog").close();
  }));
  dialog(page.title, label("ข้อมูลที่ดึงมา · แก้ไขได้", preview), foot(save));
}

// Runs each step in order; a step without its own entity uses the previous step's result (command chaining).
// Resolves to a short reply that voice commands speak back.
async function runCommand(input) {
  let carry = null, reply = "";
  try {
    const steps = routeCommand(input);
    if (!steps.length) steps.push({intent: "copilot", entity: ""});
    for (const {intent, entity, topic: newsTopic} of steps) {
      const topic = entity || carry?.title || "";
      if (intent === "wiki") {
        if (!topic) throw Error("ระบุหัวข้อ เช่น หาข้อมูล ดาวอังคาร");
        if (location.protocol === "file:") throw Error("หาข้อมูลจาก Wikipedia ต้องเปิดโปรแกรมผ่าน Start Trela.cmd");
        const lang = /[฀-๿]/u.test(topic) ? "th" : "en";
        const response = await fetch("/api/wiki?" + new URLSearchParams({q: topic, lang}), {headers: {"X-Trela": "wiki"}, signal: AbortSignal.timeout(12000)});
        if (!response.ok) throw Error(response.status === 404 ? "ไม่พบบทความเรื่อง " + topic : "ดึงข้อมูลจาก Wikipedia ไม่ได้ ลองใหม่อีกครั้ง");
        const page = await response.json();
        carry = {title: page.title, text: page.extract, url: page.url};
        reply = "ได้ข้อมูลเรื่อง " + page.title + " แล้ว";
      } else if (intent === "summary") {
        if (!carry) { enterStudio(); copilot("สรุป " + entity); return "สรุปกระดานให้แล้ว"; }
        carry = {...carry, text: shorten(carry.text)};
        reply = "สรุปเรื่อง " + carry.title + " แล้ว";
      } else if (intent === "note") {
        enterStudio();
        tab("canvas");
        if (!carry && !entity) { newNote(); return "เปิดฟอร์มโน้ตใหม่"; }
        if (!carry) { addObject("note", entity.slice(0, 120), ""); return "สร้างการ์ด " + entity.slice(0, 120) + " แล้ว"; }
        const title = (entity || carry.title).slice(0, 120);
        addObject("note", title, carry.text + (carry.url ? "\n\nที่มา: " + carry.url : ""));
        carry = null;
        reply = "บันทึกโน้ต " + title + " แล้ว";
      } else if (intent === "voice") {
        if (androidApp) throw Error("ตั้งค่าโมเดลเสียงได้ใน Trela บนคอมพิวเตอร์");
        if (/^(?:default|ค่าเริ่มต้น)$/iu.test(entity)) { reply = useVoice(null); continue; }
        const info = await voiceStudioInfo(), voices = info.voices;
        if (!entity) { pickVoice(info); return "นี่คือเสียงและโมเดลใน VoiceStudio"; }
        // Same match VoiceStudio uses for profile names: NFKC, trimmed, case-insensitive; an exact id also works.
        const key = name => name.normalize("NFKC").trim().toLocaleLowerCase();
        const found = voices.filter(v => v.id === entity || key(v.name) === key(entity));
        if (found.length !== 1) throw Error((found.length ? "มีหลายเสียงชื่อ " : "ไม่พบเสียงชื่อ ") + entity + " ใน VoiceStudio · เสียงที่มี: " + (voices.map(v => v.name).join(", ") || "ยังไม่มีเสียงโคลน"));
        reply = useVoice(found[0]);
      } else if (intent === "talk") {
        reply = talkReply(entity);
        voiceLine(reply, 12000);  // typed small talk has no speech, so the answer shows under the prompt
      } else if (intent === "schedule") {
        reply = scheduleToday(topic);
      } else if (intent === "play") {
        vesperView(topic);
        return topic ? "เปิดคลิป " + topic : "เปิด Trela View";
      } else if (intent === "site") {
        const site = siteLink(entity, carry?.title);
        await openLink(site.url);
        reply = "เปิด " + site.label + (site.query ? " ค้นหา " + site.query : "") + " แล้ว";
      } else if (intent === "news") {
        openHome();
        const tab = newsTabs.find(([, key]) => key === (newsTopic || category));
        $(tab[0]).click();
        return "เปิดข่าว" + newsNames[tab[1]];
      } else if (intent === "pantip") {
        openHome();
        pantipPage("pantip");
        if (!topic) return "เปิดหน้า Pantip";
        await openLink("https://pantip.com/search?q=" + encodeURIComponent(topic));
        return "ค้นพันทิปเรื่อง " + topic;
      } else if (intent === "trace") {
        const name = topic.replace(/^@/, "");
        if (!/^[A-Za-z0-9._-]{1,50}$/.test(name)) { traceDialog("username"); return "เปิด Trace · พิมพ์ชื่อผู้ใช้ที่จะตามหา"; }
        traceScan(name);
        return "กำลังตามหาชื่อ " + name;
      } else if (intent === "open") {
        await openLink(entity);
        reply = "เปิดลิงก์แล้ว";
      } else {
        enterStudio();
        copilot(entity);
        return "เปิด Project copilot";
      }
    }
    if (carry) showDraft(carry);
    return reply;
  } catch (error) {
    notice("ทำคำสั่งไม่สำเร็จ", error.message);
    return error.message;
  }
}

// "จัดตาราง อ่านหนังสือ 45 นาที": a flexible task today, placed by the calendar's own planner.
function scheduleToday(topic) {
  if (!topic) throw Error("บอกชื่องาน เช่น จัดตาราง อ่านหนังสือ 45 นาที");
  const minutes = /(\d{1,4})\s*(?:นาที|minutes?|mins?)/iu, dur = Math.min(Number(topic.match(minutes)?.[1]) || 30, 1440);
  const title = (topic.replace(minutes, "").trim() || topic).slice(0, 160), today = localDay();
  if ((project().events || []).length >= 2000) throw Error("Calendar limit is 2000 events.");
  const task = {id: M.id(), title, date: today, start: null, dur, prio: 2, fixed: false, energy: "lo", deadline: null, done: false, brk: false, ord: Date.now()};
  enterStudio();
  calendarCommit(E.replanDay([...(project().events || []), task], today, contextFor(today)).tasks);
  $("calendarTab").click();
  const placed = project().events.find(e => e.id === task.id);
  return placed?.start != null ? "จัด " + title + " ไว้ " + E.hm(placed.start) + " วันนี้" : "เพิ่ม " + title + " ลงตารางวันนี้ แต่ยังไม่มีช่วงว่าง";
}

// The chosen VoiceStudio voice profile is stored by id (stable across renames); null means the engine's default voice.
function useVoice(voice) {
  if (voice) { localStorage.setItem("vesper-voice", voice.id); localStorage.setItem("vesper-voice-name", voice.name); }
  else { localStorage.removeItem("vesper-voice"); localStorage.removeItem("vesper-voice-name"); }
  return voice ? "ตอนนี้ใช้เสียง " + voice.name + " แล้ว" : "กลับไปใช้เสียงเริ่มต้นของโมเดลแล้ว";
}

async function voiceStudioInfo() {
  if (!(await voiceStudio())) throw Error("ยังไม่ได้ต่อ VoiceStudio · เปิด VoiceStudio ไว้ แล้วดูวิธีต่อในไฟล์ AI-HELP-TH.md");
  const response = await fetch("/api/voice/voices").catch(() => null);
  if (!response?.ok) throw Error("ดึงรายชื่อเสียงจาก VoiceStudio ไม่ได้ ลองใหม่อีกครั้ง");
  return response.json();
}

// Voices to pick from, plus VoiceStudio's speech and transcription models (switched inside VoiceStudio).
function pickVoice({voices, tts, asr}) {
  const current = localStorage.getItem("vesper-voice");
  const choose = voice => { const b = action((voice ? voice.name + (voice.language ? " · " + voice.language : "") : "เสียงเริ่มต้นของโมเดล") + ((voice?.id || null) === current ? "  ✓" : ""),
    () => { $("dialog").close(); speak(useVoice(voice)); }); b.classList.toggle("picked", (voice?.id || null) === current); return b; };
  const models = (heading, family) => {
    if (!family) return [el("h4", "", heading), el("p", "empty", "VoiceStudio ไม่ได้ส่งรายการโมเดลมา")];
    const list = el("ul", "engine-list");
    for (const engine of family.engines) {
      // State in words, not only color: active / ready / unavailable chips.
      const state = engine.id === family.active ? ["on", "ใช้งานอยู่"] : engine.available ? ["", "พร้อม"] : ["off", "ใช้ไม่ได้"];
      const row = el("li", state[0] === "on" ? "active" : "");
      row.append(el("span", "", engine.name), el("small", "chip " + state[0], state[1]), el("small", "", engine.available ? engine.device || "" : engine.reason || ""));
      list.append(row);
    }
    return [el("h4", "", heading), list];
  };
  dialog("เสียงและโมเดล",
    el("h4", "", "เสียงพูดตอบ · ใช้อยู่: " + (localStorage.getItem("vesper-voice-name") || "เสียงเริ่มต้นของโมเดล")), choose(null), ...voices.map(choose),
    ...models("โมเดลพูด (TTS)", tts), ...models("โมเดลถอดเสียง (ASR)", asr),
    el("p", "", "สลับโมเดลได้ที่หน้า \"โมเดล\" ใน VoiceStudio · Trela ใช้โมเดลที่ใช้งานอยู่เสมอ"));
}

// Speech: VoiceStudio on this machine when the launcher reaches it, otherwise the browser's Web Speech API.
let voiceStudioReady = null, stopListening = null, voiceTimer;
// Terminal-style line under the HUD: what the mic is doing right now.
function voiceLine(text, hold) {
  const line = $("voiceStatus");
  if (!line) return;
  clearTimeout(voiceTimer);
  line.textContent = text ? "> " + text : "";
  line.hidden = !text;
  if (hold) voiceTimer = setTimeout(() => { line.hidden = true; }, hold);
}
async function voiceStudio() {
  if (androidApp) return false;
  // Remember only success: VoiceStudio opened after Trela is picked up on the next voice action.
  if (voiceStudioReady !== true) voiceStudioReady = location.protocol !== "file:" && await fetch("/api/voice").then(r => r.json()).then(j => j.voicestudio === true).catch(() => false);
  return voiceStudioReady;
}

async function speak(text) {
  if (!text) return;
  if (await voiceStudio()) {
    const voice = localStorage.getItem("vesper-voice") || "default";
    const response = await fetch("/api/voice/speech", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({text: text.slice(0, 4096), voice})}).catch(() => null);
    if (response?.ok) {
      const url = URL.createObjectURL(await response.blob()), audio = new Audio(url);
      audio.onended = () => URL.revokeObjectURL(url);
      return audio.play().catch(() => {});
    }
  }
  if (!("speechSynthesis" in window)) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = /[฀-๿]/u.test(text) ? "th-TH" : "en-US";
  speechSynthesis.cancel();
  speechSynthesis.speak(utterance);
}

// Mic button: first press listens, a second press stops early; the words run through runCommand.
async function voiceCommand(button) {
  if (stopListening) return stopListening();
  const on = state => { button.classList.toggle("listening", state); button.setAttribute("aria-pressed", String(state)); if (state) voiceLine("LISTENING · กดไมค์อีกครั้งเพื่อหยุด"); };
  const finish = async text => {
    stopListening = null;
    on(false);
    text = (text || "").trim();
    if (!text) return voiceLine("");
    if ($("homePrompt")) $("homePrompt").value = text.slice(0, 256);
    // Spoken words that match nothing get a hint instead of opening Project copilot; typed text still opens it.
    const steps = routeCommand(text), reply = steps.every(st => st.intent === "copilot") ? NOT_UNDERSTOOD : await runCommand(text);
    voiceLine("READY · " + (reply || text), 6000);
    speak(reply);
  };
  const cancel = () => finish("");
  stopListening = cancel;
  on(true);
  let stream;
  const release = () => stream?.getTracks().forEach(t => t.stop());
  try {
    const studio = await voiceStudio();
    if (stopListening !== cancel) return;
    if (studio) {
      stream = await navigator.mediaDevices.getUserMedia({audio: true});
      if (stopListening !== cancel) return release();
      const recorder = new MediaRecorder(stream), chunks = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      recorder.onstop = async () => {
        release();
        voiceLine("TRANSCRIBING…");
        const blob = new Blob(chunks, {type: recorder.mimeType || "audio/webm"});
        const result = await fetch("/api/voice/transcribe", {method: "POST", headers: {"Content-Type": blob.type.split(";")[0]}, body: blob, signal: AbortSignal.timeout(60000)})
          .then(r => r.ok ? r.json() : null).catch(() => null);
        if (typeof result?.text !== "string") { finish(""); voiceLine("ERROR · ถอดเสียงไม่สำเร็จ", 6000); return speak("ถอดเสียงไม่สำเร็จ"); }
        finish(result.text);
      };
      recorder.start();
      stopListening = () => recorder.state === "recording" && recorder.stop();
      setTimeout(stopListening, 15000);
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) throw Error("เบราว์เซอร์นี้ไม่รองรับการสั่งงานด้วยเสียง ลองเปิดด้วย Edge หรือ Chrome");
    const recognition = new Recognition();
    let heard = "";
    recognition.lang = "th-TH";  // Thai recognition still picks up common English words
    recognition.onresult = e => { heard = e.results[0][0].transcript; };
    recognition.onerror = e => { if (e.error === "not-allowed") notice("คำสั่งเสียง", "อนุญาตให้ Trela ใช้ไมโครโฟนก่อน แล้วกดปุ่มอีกครั้ง"); };
    recognition.onend = () => finish(heard);
    recognition.start();
    stopListening = () => recognition.stop();
  } catch (error) {
    release();
    if (stopListening !== cancel) return;
    cancel();
    notice("คำสั่งเสียง", error.name === "NotAllowedError" ? "อนุญาตให้ Trela ใช้ไมโครโฟนก่อน แล้วกดปุ่มอีกครั้ง" : error.message);
  }
}

if (typeof module !== "undefined") module.exports = {copilotResult, findItems, routeCommand, siteLink, talkIntent};
