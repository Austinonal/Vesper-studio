// Social: a full page on Home with two tabs. Pantip shows pantip.com in a frame (search, rooms, saved topics) and keeps topics
// you want to read again; Pinterest lives in pinterest.js.
// Vesper fetches nothing from Pantip: the frame loads pantip.com straight in this browser; the topic list is only what you saved.
const PANTIP_ROOMS = [["chalermthai", "เฉลิมไทย"], ["rajdumnern", "ราชดำเนิน"], ["blueplanet", "บลูแพลนเน็ต"], ["food", "ก้นครัว"], ["siam", "สยามสแควร์"], ["mbk", "มาบุญครอง"], ["sinthorn", "สินธร"], ["klaibann", "ไกลบ้าน"]];
const pantipState = {view: "all", site: localStorage.getItem("vesper.social.tab") === "pinterest" ? "pinterest" : "pantip"};

function pantipSaved() {
  try { return (JSON.parse(localStorage.getItem("vesper.pantip.saved")) || []).filter(t => /^\d{5,10}$/.test(t?.id) && typeof t.title === "string"); } catch { return []; }
}
function storePantip(list) {
  try { localStorage.setItem("vesper.pantip.saved", JSON.stringify(list)); return true; } catch { message("บันทึกไม่ได้ · พื้นที่ในเบราว์เซอร์เต็ม"); return false; }
}
const pantipOutside = () => localStorage.getItem("vesper.pantip.outside") === "1";
function setPantipOutside(on) {  // from Settings
  try { localStorage.setItem("vesper.pantip.outside", on ? "1" : ""); } catch {}
  if (on) $("pantipView")?.querySelector("button:last-child").click();
}
const pantipOpen = url => {
  if (pantipOutside()) return openLink(url).catch(e => message(e.message));  // fallback for when Pantip refuses to be framed
  const view = $("pantipView"), frame = view.querySelector("iframe");
  view.hidden = false; frame.src = url;
  view.scrollIntoView?.({block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
};
const roomName = slug => PANTIP_ROOMS.find(([s]) => s === slug)?.[1] || "";

function pantipPage(site) {
  if (typeof closeEnigma === "function") closeEnigma();  // pantip.js loads before enigma.js
  document.body.classList.add("at-pantip");
  $("railPantip").setAttribute("aria-current", "page");
  if (site === "pantip" || site === "pinterest") pantipState.site = site;
  let page = $("pantipPage");
  if (!page) {
    page = el("section", "pantip"); page.id = "pantipPage"; page.setAttribute("aria-label", "Social");
    const pane = el("div"), pins = el("div", "pin-pane"), tabs = segTabs("Social", [["pantip", "Pantip"], ["pinterest", "Pinterest"]], pantipState.site, s => {
      pantipState.site = s; try { localStorage.setItem("vesper.social.tab", s); } catch {}
      pantipPage();
    });
    tabs.classList.add("social-tabs"); pane.id = "pantipPane"; pins.id = "pinPane";
    // The frame lives outside the repainted parts so liking or saving a topic does not reload Pantip.
    const view = el("div", "pantip-view"), bar = el("div", "pantip-view-bar"), outside = el("button", "command", "เปิดในเบราว์เซอร์ ↗"), shut = el("button", "command", "ปิดกรอบ"), frame = el("iframe");
    view.id = "pantipView"; view.hidden = true;
    frame.title = "พันทิป"; frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox");
    // shortcut: opens the page Vesper loaded, not where you clicked inside the frame (cross-origin frames hide their URL); fine until Pantip offers a way to read it.
    outside.onclick = () => openLink(frame.src).catch(e => message(e.message));
    shut.onclick = () => { view.hidden = true; frame.removeAttribute("src"); };
    bar.append(el("small", "", "กรอบว่าง? ตั้งค่า → เปิดหน้าพันทิป → ในเบราว์เซอร์"), outside, shut);
    view.append(bar, frame);
    pane.append(el("div"), view, el("div"));
    page.append(tabs, pane, pins);
    $("homePage").append(page);
  }
  page.hidden = false;
  for (const b of page.querySelector(".social-tabs").children) b.setAttribute("aria-pressed", String(b.textContent.toLowerCase() === pantipState.site));
  const pin = pantipState.site === "pinterest";
  $("pantipPane").hidden = pin; $("pinPane").hidden = !pin;
  if (pin) { paintPins(); $("pinQuery").focus(); } else { paintPantip(); $("pantipQuery").focus(); }
}
function closePantip() {
  document.body.classList.remove("at-pantip");
  $("railPantip")?.removeAttribute("aria-current");
  if ($("pantipPage")) $("pantipPage").hidden = true;
}

function paintPantip() {
  const page = $("pantipPane"), head = el("div", "pantip-head"), title = el("h1", "", "Pantip");
  title.id = "pantipTitle";
  head.append(el("small", "", "PANTIP · ค้นกระทู้และเก็บไว้อ่าน"), title);

  const query = field("", 200), go = el("button", "command primary", "ค้นในพันทิป"), search = el("form", "input-row");
  query.id = "pantipQuery"; query.type = "search"; query.placeholder = "เช่น รีวิวมือถือ หรือ เที่ยวญี่ปุ่นครั้งแรก";
  search.append(label("ค้นหา · เปิดผลบน pantip.com", query), go);
  search.onsubmit = e => {
    e.preventDefault();
    const q = query.value.trim();
    if (!q) return query.focus();
    pantipOpen("https://pantip.com/search?q=" + encodeURIComponent(q));
  };
  const rooms = el("div", "chips");
  rooms.setAttribute("role", "group"); rooms.setAttribute("aria-label", "ห้องในพันทิป");
  rooms.append(...PANTIP_ROOMS.map(([slug, name]) => action(name, () => pantipOpen("https://pantip.com/forum/" + slug))), action("หน้าแรกพันทิป", () => pantipOpen("https://pantip.com/")));

  const link = field("", 300), name = field("", 160), room = el("select"), keep = el("button", "command", "เก็บกระทู้"), add = el("form", "pantip-add"), note = el("p", "alert-note");
  link.id = "pantipLink"; link.type = "url"; link.placeholder = "https://pantip.com/topic/43000000";
  name.placeholder = "ชื่อกระทู้ (ไม่ใส่ก็ได้)";
  room.append(new Option("ไม่ระบุห้อง", ""), ...PANTIP_ROOMS.map(([slug, label]) => new Option(label, slug)));
  note.setAttribute("role", "status");
  add.append(label("ลิงก์กระทู้", link), label("ชื่อกระทู้", name), label("ห้อง", room), keep);
  add.onsubmit = e => {
    e.preventDefault();
    const id = link.value.trim().match(/^https?:\/\/(?:m\.)?pantip\.com\/topic\/(\d{5,10})(?:[/?#]|$)/)?.[1];
    if (!id) { note.textContent = "ใช้ลิงก์กระทู้ของพันทิป เช่น https://pantip.com/topic/43000000"; return link.focus(); }
    const list = pantipSaved();
    if (list.some(t => t.id === id)) { note.textContent = "กระทู้นี้อยู่ในคลังแล้ว"; return; }
    list.unshift({id, title: name.value.trim() || "กระทู้ " + id, room: room.value, liked: false, at: Date.now()});
    if (storePantip(list)) { pantipState.view = "all"; paintPantip(); $("pantipNote").textContent = "เก็บแล้ว"; }
  };

  const saved = pantipSaved(), used = PANTIP_ROOMS.filter(([slug]) => saved.some(t => t.room === slug));
  if (!["all", "liked", ...used.map(([s]) => s)].includes(pantipState.view)) pantipState.view = "all";
  const tabs = segTabs("กรองคลังกระทู้", [["all", "ทั้งหมด " + saved.length], ["liked", "♥ ถูกใจ"], ...used], pantipState.view, v => { pantipState.view = v; paintPantip(); });
  const shown = saved.filter(t => pantipState.view === "all" || (pantipState.view === "liked" ? t.liked : t.room === pantipState.view));
  const list = el("ul", "pantip-list");
  list.append(...shown.map(t => {
    const row = el("li"), open = el("a", "", t.title), meta = el("small", "", ["#" + t.id, roomName(t.room), "เก็บเมื่อ " + newsDate(t.at)].filter(Boolean).join(" · "));
    open.href = "https://pantip.com/topic/" + t.id; open.target = "_blank"; open.rel = "noopener noreferrer";
    open.onclick = e => { e.preventDefault(); pantipOpen(open.href); };
    const like = el("button", "like", t.liked ? "♥" : "♡"), drop = el("button", "pantip-drop", "ลบ");
    like.setAttribute("aria-pressed", String(!!t.liked)); like.setAttribute("aria-label", (t.liked ? "เลิกถูกใจ " : "ถูกใจ ") + t.title);
    drop.setAttribute("aria-label", "ลบ " + t.title);
    const change = fn => { const all = pantipSaved(), i = all.findIndex(x => x.id === t.id); if (i >= 0) { fn(all, i); if (storePantip(all)) paintPantip(); } };
    like.onclick = () => change((all, i) => { all[i].liked = !all[i].liked; });
    drop.onclick = () => confirm("ลบกระทู้นี้ออกจากคลัง?") && change((all, i) => all.splice(i, 1));
    const text = el("div");
    text.append(open, meta);
    row.append(like, text, drop);
    return row;
  }));
  const empty = el("p", "empty", saved.length ? "ยังไม่มีกระทู้ในหมวดนี้" : "ยังไม่มีกระทู้ที่เก็บไว้ · ค้นในพันทิป เจอกระทู้ที่ชอบแล้วคัดลอกลิงก์มาวางด้านบน");
  note.id = "pantipNote";

  page.firstChild.replaceChildren(head, search, rooms);
  page.lastChild.replaceChildren(el("h2", "", "คลังกระทู้"), add, note, tabs, shown.length ? list : empty,
    el("p", "alert-hint", "Vesper ไม่ได้ดึงหรือเก็บข้อมูลจากพันทิป กรอบด้านบนโหลด pantip.com ตรงจากเบราว์เซอร์นี้ · คลังเก็บไว้ในเครื่องนี้เท่านั้น"));
}

$("railPantip").onclick = pantipPage;
for (const id of ["railHome", "goHome", "railWorkspaces", "railCalendar", "railLibrary"]) $(id)?.addEventListener("click", closePantip);
