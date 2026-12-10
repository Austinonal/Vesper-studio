// Pinterest tab of Social. Pinterest's own pages refuse to be framed (X-Frame-Options: SAMEORIGIN), so search opens in the
// browser; pins, boards and profiles you keep show through Pinterest's official embed and can float over your work.
// Vesper fetches nothing from Pinterest: the embed loads straight from Pinterest in this browser; the list stays on this machine.
const pinOutside = () => localStorage.getItem("vesper.pin.outside") === "1";
function setPinOutside(on) {  // from Settings
  try { localStorage.setItem("vesper.pin.outside", on ? "1" : ""); } catch {}
  if ($("pinPane") && !$("pinPane").hidden) paintPins();
}
const PIN_NOT_PEOPLE = ["pin", "search", "ideas", "today", "explore", "settings", "business", "categories", "videos", "_"];
// A pin (/pin/123), a profile (/name) or a board (/name/board) on any Pinterest domain, kept as the embed's id or grid.
function pinTarget(text) {
  let u; try { u = new URL(String(text).trim()); } catch { return null; }
  if (u.protocol !== "https:" || !/^(?:[\w-]+\.)?pinterest\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(u.hostname)) return null;
  const parts = u.pathname.split("/").filter(Boolean);
  if (parts[0] === "pin") return /^\d{5,25}$/.test(parts[1] || "") ? {kind: "pin", key: parts[1], url: "https://www.pinterest.com/pin/" + parts[1] + "/"} : null;
  if (!parts.length || parts.length > 2 || PIN_NOT_PEOPLE.includes(parts[0]) || !parts.every(p => /^[\w.-]{1,100}$/.test(p))) return null;
  return {kind: parts.length === 1 ? "profile" : "board", key: parts.join("/"), url: "https://www.pinterest.com/" + parts.join("/") + "/"};
}
const PIN_KINDS = {pin: "พิน", board: "บอร์ด", profile: "โปรไฟล์"};
function pinSaved() {
  try { return (JSON.parse(localStorage.getItem("vesper.pin.saved")) || []).filter(p => typeof p?.title === "string" && pinTarget(p.url)?.url === p.url); } catch { return []; }
}
function storePins(list) {
  try { localStorage.setItem("vesper.pin.saved", JSON.stringify(list)); return true; } catch { message("บันทึกไม่ได้ · พื้นที่ในเบราว์เซอร์เต็ม"); return false; }
}
// shortcut: a fixed frame height, because the embed never reports its own; tall pins scroll inside. Upgrade if Pinterest posts a size message.
function pinFrame(t, title) {
  const f = el("iframe", "pin-frame " + t.kind);
  f.title = "Pinterest · " + title; f.loading = "lazy"; f.referrerPolicy = "strict-origin-when-cross-origin";
  f.setAttribute("sandbox", "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox");
  f.src = "https://assets.pinterest.com/ext/embed.html?" + (t.kind === "pin" ? "id=" + t.key : "grid=" + t.key);
  return f;
}
const pinBrowser = url => openLink(url).catch(e => message(e.message));
// Float: the shared dialog, non-modal in a corner (like Vesper View from the wheel), so you keep working behind it.
function pinFloat(t, title) {
  floatOpen(() => { const f = pinFrame(t, title); f.loading = "eager"; f.classList.add("floated"); dialog(title, f, action("เปิดใน Pinterest ↗", () => pinBrowser(t.url))); });
}

function paintPins() {
  const pane = $("pinPane"), head = el("div", "pantip-head"), outside = pinOutside();
  head.append(el("small", "", "PINTEREST · ไอเดีย บอร์ด และพิน"), el("h1", "", "Pinterest"));

  const query = field("", 200), search = el("form", "input-row");
  query.id = "pinQuery"; query.type = "search"; query.placeholder = "เช่น มุมทำงาน โทนมินิมอล";
  search.append(label("ค้นหา · เปิดผลบน pinterest.com ในเบราว์เซอร์", query), el("button", "command primary", "ค้นใน Pinterest ↗"));
  search.onsubmit = e => {
    e.preventDefault();
    const q = query.value.trim();
    if (!q) return query.focus();
    pinBrowser("https://www.pinterest.com/search/pins/?q=" + encodeURIComponent(q));
  };

  const link = field("", 300), name = field("", 120), add = el("form", "pantip-add pin-add"), note = el("p", "alert-note");
  link.id = "pinLink"; link.type = "url"; link.placeholder = "https://www.pinterest.com/pin/… หรือ /ชื่อ/บอร์ด/";
  name.placeholder = "ชื่อ (ไม่ใส่ก็ได้)"; note.id = "pinNote"; note.setAttribute("role", "status");
  add.append(label("ลิงก์พิน บอร์ด หรือโปรไฟล์", link), label("ชื่อ", name), el("button", "command", "เก็บไว้"));
  add.onsubmit = e => {
    e.preventDefault();
    const t = pinTarget(link.value);
    if (!t) { note.textContent = /pin\.it\//.test(link.value) ? "ลิงก์ย่อ pin.it ใช้ไม่ได้ · เปิดลิงก์ในเบราว์เซอร์ แล้วคัดลอกลิงก์เต็มจากช่องที่อยู่มาวาง" : "ใช้ลิงก์จาก pinterest.com เช่น https://www.pinterest.com/pin/123456789/ หรือ https://www.pinterest.com/ชื่อ/บอร์ด/"; return link.focus(); }
    const list = pinSaved();
    if (list.some(p => p.url === t.url)) { note.textContent = "อันนี้อยู่ในรายการแล้ว"; return; }
    list.unshift({url: t.url, title: name.value.trim() || PIN_KINDS[t.kind] + " " + t.key, at: Date.now()});
    if (storePins(list)) { paintPins(); $("pinNote").textContent = "เก็บแล้ว"; }
  };

  const saved = pinSaved(), grid = el("ul", outside ? "pantip-list" : "pin-grid");
  // Boards and profiles first: they are wide; pins follow in columns.
  for (const p of [...saved.filter(p => pinTarget(p.url).kind !== "pin"), ...saved.filter(p => pinTarget(p.url).kind === "pin")]) {
    const t = pinTarget(p.url), item = el("li", t.kind === "pin" ? "" : "wide"), bar = el("div", "pin-bar"), text = el("div");
    const drop = el("button", "pantip-drop", "ลบ"), web = action(outside ? "เปิด ↗" : "↗", () => pinBrowser(t.url));
    web.setAttribute("aria-label", "เปิด " + p.title + " ใน Pinterest"); drop.setAttribute("aria-label", "ลบ " + p.title);
    drop.onclick = () => confirm("ลบ " + p.title + " ออกจากรายการ?") && storePins(pinSaved().filter(x => x.url !== p.url)) && paintPins();
    text.append(el("b", "", p.title), el("small", "", PIN_KINDS[t.kind] + " · เก็บเมื่อ " + newsDate(p.at)));
    if (outside) { bar.append(text, web, drop); item.append(bar); }
    else {
      const float = action("เปิดซ้อน", () => pinFloat(t, p.title));
      float.setAttribute("aria-label", "เปิดซ้อน " + p.title);
      bar.append(text, float, web, drop); item.append(pinFrame(t, p.title), bar);
    }
    grid.append(item);
  }
  const empty = el("p", "empty", "ยังไม่มีอะไรเก็บไว้ · ลองวาง https://www.pinterest.com/pinterest/ เพื่อดูโปรไฟล์ของ Pinterest เอง");
  pane.replaceChildren(head, search, el("h2", "", "พินและบอร์ดของฉัน"), add, note, saved.length ? grid : empty,
    el("p", "alert-hint", (outside ? "ตอนนี้ตั้งให้เปิดในเบราว์เซอร์ · เปลี่ยนได้ที่ ตั้งค่า → เปิด Pinterest · " : "") + "Vesper ไม่ได้ดึงข้อมูลจาก Pinterest พินและบอร์ดแสดงผ่านตัวฝังทางการของ Pinterest ที่โหลดตรงจากเบราว์เซอร์นี้ · รายการเก็บไว้ในเครื่องนี้เท่านั้น"));
}
