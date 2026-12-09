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

if (typeof module !== "undefined") module.exports = {copilotResult, findItems};
