"use strict";
// Library as a bookshelf: every object is a spine with its own cover colour, title colour, font and height, on one
// row that scrolls sideways, so the shelf never fills up. Click a spine and the shelf zooms toward it and dims, then
// the book opens as a two-page spread: a cover, then pages of text and photos you place where you like. Page 1
// starts with the object's own body, so the book and the canvas card stay the same note.
const BOOK_FONTS = {sans: ["ทั่วไป", '"Segoe UI",Tahoma,sans-serif'], serif: ["มีเชิง", 'Georgia,"Times New Roman",serif'], mono: ["พิมพ์ดีด", 'Consolas,"Courier New",monospace'], display: ["ตัวหนา", 'Impact,"Arial Black",sans-serif'], narrow: ["แคบ", '"Bahnschrift Condensed","Arial Narrow",sans-serif'], hand: ["ลายมือ", '"Segoe Print","Comic Sans MS",cursive']};
// Like a real shelf: mostly cloth and paper neutrals, a few muted colours, nothing neon.
const BOOK_COVERS = [["#ece6d8", "#2a2622"], ["#f4f2ec", "#3a3a38"], ["#d8d3c8", "#2b2926"], ["#b9b5ad", "#1f1e1c"], ["#2b2d2f", "#e9e4d8"], ["#1c1d1f", "#d8cfbd"], ["#e3ddd0", "#6b2c2a"], ["#f1ede4", "#2f4a6b"],
  ["#6b2c2a", "#efe6d2"], ["#2f4a6b", "#ece6d8"], ["#5d6b4e", "#f0ebdf"], ["#b8893b", "#1f1c17"], ["#a8b8c4", "#1f2a33"]];
const PLAIN_FONTS = ["sans", "serif", "serif", "sans", "mono", "narrow"];  // the loud ones (ตัวหนา, ลายมือ) only when chosen
const BOOK_SIZES = {s: "สันเตี้ย", m: "สันกลาง", l: "สันสูง"};
const KIND_MARK = {note: "NOTE", study: "STUDY", file: "FILE"};
let bookState = null, bookTimer = 0, libKind = "all";
const stillMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// The stored book, or the look it would get: picked from its id, so an untouched object keeps the same spine.
function bookOf(o) {
  if (o.book) return o.book;
  const h = [...o.id].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7), [cover, ink] = BOOK_COVERS[h % BOOK_COVERS.length];
  return {cover, ink, text: "#1d1f21", font: PLAIN_FONTS[(h >>> 4) % PLAIN_FONTS.length], size: "sml"[(h >>> 8) % 3], pages: [{blocks: [{id: "body", type: "body", x: 8, y: 8, w: 84}]}]};
}
function bookLook(node, k) {
  // --bk-* so the book's colours never replace the app's own --text and friends.
  node.style.setProperty("--bk-cover", k.cover); node.style.setProperty("--bk-ink", k.ink);
  node.style.setProperty("--bk-text", k.text); node.style.setProperty("--bk-font", BOOK_FONTS[k.font][1]);
}

// Kind chips over the shelf, counted from what the search found.
function libKinds(found) {
  $("libKinds").replaceChildren(...[["all", "ทั้งหมด"], ["note", "โน้ต"], ["study", "Study"], ["file", "ไฟล์"]].map(([k, label]) => {
    const b = el("button", "", label); b.append(el("b", "", String(k === "all" ? found.length : found.filter(o => o.kind === k).length)));
    b.setAttribute("aria-pressed", String(libKind === k)); b.onclick = () => { libKind = k; library(); }; return b;
  }));
}
function bookShelf(items) {
  const shelf = el("div", "shelf"), before = $("results").querySelector(".shelf")?.scrollLeft || 0;
  shelf.setAttribute("aria-label", "ชั้นหนังสือ · เลื่อนซ้ายขวา");
  for (const o of items) {
    const k = bookOf(o), s = el("button", "spine spine-" + k.size);
    bookLook(s, k); s.style.setProperty("--w", Math.round(34 + Math.min(40, k.pages.length * 4 + o.body.length / 150)) + "px");
    s.append(el("span", "", o.title), el("small", "", KIND_MARK[o.kind]));
    s.title = o.title; s.dataset.id = o.id; s.onclick = () => openBook(o.id, s);
    shelf.append(s);
  }
  // A mouse wheel scrolls the row sideways; arrow keys walk the spines.
  shelf.onwheel = e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && shelf.scrollWidth > shelf.clientWidth) { e.preventDefault(); shelf.scrollLeft += e.deltaY; } };
  shelf.onkeydown = e => {
    const to = {ArrowRight: "nextElementSibling", ArrowLeft: "previousElementSibling"}[e.key] && e.target[{ArrowRight: "nextElementSibling", ArrowLeft: "previousElementSibling"}[e.key]];
    if (to) { e.preventDefault(); to.focus(); to.scrollIntoView({inline: "nearest", block: "nearest"}); }
  };
  requestAnimationFrame(() => { shelf.scrollLeft = before; });
  return shelf;
}

function openBook(id, spine) {
  if (!canLeave()) return;
  const go = () => { $("library").classList.remove("opening"); bookState = {id, spread: 0, page: 0, turn: ""}; drawBook(); };
  if (!spine || stillMotion()) return go();
  // Zoom toward the spine and dim the room, then cut to the open book.
  const shelf = spine.parentElement, r = spine.getBoundingClientRect(), b = shelf.getBoundingClientRect();
  shelf.style.transformOrigin = `${r.left - b.left + r.width / 2}px ${r.top - b.top + r.height / 2}px`;
  spine.classList.add("pulled"); $("library").classList.add("opening");
  setTimeout(go, 260);
}
function closeBook() {
  if (!bookState) return;
  const id = bookState.id; flushBook(); bookState = null;
  const page = $("bookPage"); page.classList.add("leaving");
  setTimeout(() => { page.hidden = true; page.classList.remove("leaving"); }, stillMotion() ? 0 : 150);
  $("library").classList.add("returning"); setTimeout(() => $("library").classList.remove("returning"), 320);
  library(); $("results").querySelector(`.spine[data-id="${id}"]`)?.focus({preventScroll: false});
}
// Typing saves quietly after a pause; moves, adds and deletes go through edit() so Undo covers them.
function typed() { clearTimeout(bookTimer); bookTimer = setTimeout(() => { bookTimer = 0; persist(); }, 500); }
function flushBook() { if (bookTimer) { clearTimeout(bookTimer); bookTimer = 0; persist(); } }
function bookEdit(change) {
  const o = project().objects.find(x => x.id === bookState?.id); if (!o) return;
  flushBook(); edit(() => { o.book ??= structuredClone(bookOf(o)); change(o.book, o); });
}

function drawBook() {
  const o = project().objects.find(x => x.id === bookState?.id);
  let page = $("bookPage");
  if (!o) { bookState = null; if (page) page.hidden = true; return; }
  if (!page) {
    page = el("section", "book-view"); page.id = "bookPage"; page.tabIndex = -1; document.body.append(page);
    // On the document, not the page: a redraw after a change can leave focus on <body>.
    document.addEventListener("keydown", e => {
      if (!bookState || $("dialog").matches(":modal")) return;
      const typing = e.target.isContentEditable || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName);
      if (e.key === "Escape") { if (typing) e.target.blur(); else closeBook(); }
      else if (!typing && (e.key === "ArrowRight" || e.key === "ArrowLeft")) flip(e.key === "ArrowRight" ? 1 : -1);
    });
  }
  const opening = page.hidden || !page.childElementCount, k = bookOf(o), spreads = Math.ceil((k.pages.length + 1) / 2);
  bookState.spread = Math.min(bookState.spread, spreads - 1);
  page.hidden = false; page.setAttribute("aria-label", "หนังสือ " + o.title); bookLook(page, k);

  const bar = el("div", "book-bar"), back = el("button", "book-back", "← ชั้นหนังสือ"), title = el("input", "book-title");
  back.onclick = closeBook; title.value = o.title; title.maxLength = 160; title.setAttribute("aria-label", "ชื่อหนังสือ");
  title.onchange = () => { const t = title.value.trim(); if (t && t !== o.title) bookEdit((_, obj) => { obj.title = t; opened = null; }); };
  const tools = el("div", "book-tools"), file = el("input");
  file.type = "file"; file.accept = "image/png,image/jpeg,image/webp,image/gif"; file.hidden = true;
  file.onchange = guarded(async () => {
    const f = file.files[0]; file.value = ""; if (!f) return;
    if (k.pages.flatMap(p => p.blocks).filter(b => b.type === "image").length >= 60) throw Error("หนังสือเล่มหนึ่งใส่รูปได้ไม่เกิน 60 รูป");
    const src = await shrinkPhoto(f);
    addBlock({type: "image", src, x: 12, w: 60});
  });
  const addBlock = b => {
    if (k.pages[bookState.page].blocks.length >= 40) throw Error("หน้าหนึ่งใส่ได้ไม่เกิน 40 ชิ้น");
    const n = {id: M.id(), ...b, y: below(bookState.page)}; bookState.focus = n.id;
    bookEdit(book => book.pages[bookState.page].blocks.push(n));
  };
  const addText = action("+ ข้อความ", guarded(() => addBlock({type: "text", text: "", x: 8, w: 84})));
  const addPhoto = action("+ รูป", () => file.click());
  const addPage = action("+ หน้า", guarded(() => {
    if (k.pages.length >= 200) throw Error("หนังสือเล่มหนึ่งมีได้ไม่เกิน 200 หน้า");
    const at = bookState.page + 1; bookState.page = at; bookState.spread = Math.floor((at + 1) / 2);
    bookEdit(book => book.pages.splice(at, 0, {blocks: []}));
  }));
  const dropPage = action("ลบหน้า", () => {
    const at = bookState.page;
    if (at === 0) { alert("หน้าแรกเก็บเนื้อหาหลักของโน้ตไว้ ลบไม่ได้"); return; }
    if (k.pages[at].blocks.length && !confirm(`ลบหน้า ${at + 1} พร้อมทุกอย่างในหน้านี้?`)) return;
    bookState.page = at - 1; bookEdit(book => book.pages.splice(at, 1));
  });
  const swatch = (label, key) => {
    const l = el("label", "book-swatch"), i = el("input"); i.type = "color"; i.value = k[key];
    i.oninput = () => page.style.setProperty("--bk-" + key, i.value);  // preview while the picker is open
    i.onchange = () => bookEdit(book => { book[key] = i.value; });
    l.append(i, el("span", "", label)); return l;
  };
  const pick = (label, options, key) => {
    const s = el("select"); s.setAttribute("aria-label", label);
    for (const [v, text] of options) { const op = el("option", "", text); op.value = v; s.append(op); }
    s.value = k[key]; s.onchange = () => bookEdit(book => { book[key] = s.value; }); return s;
  };
  tools.append(addText, addPhoto, addPage, dropPage, el("i", "book-sep"), swatch("ปก", "cover"), swatch("ชื่อบนปก", "ink"), swatch("ตัวอักษร", "text"),
    pick("ฟอนต์", Object.entries(BOOK_FONTS).map(([v, [t]]) => [v, t]), "font"), pick("ความสูงสัน", Object.entries(BOOK_SIZES), "size"), file);
  if (o.kind === "file") tools.append(action("ดาวน์โหลดไฟล์", guarded(async () => { await tail; const blob = await read("assets", o.asset); if (!blob) throw Error("Asset unavailable."); saveBlob(blob, o.title); })));
  bar.append(back, title, tools);

  // Spread 0 is the cover and page 1; then pages 2–3, 4–5…
  const spread = el("div", "book-spread" + (bookState.turn ? " turn-" + bookState.turn : "")), first = bookState.spread * 2 - 1;
  const rings = el("div", "book-rings"); for (let i = 0; i < 4; i++) rings.append(el("i"));
  spread.append(first < 0 ? cover(o, k) : paper(o, k, first), first + 1 < k.pages.length ? paper(o, k, first + 1) : el("div", "book-paper blank"), rings);
  const nav = el("div", "book-nav"), prev = el("button", "book-step", "‹"), next = el("button", "book-step", "›");
  prev.setAttribute("aria-label", "หน้าก่อน"); next.setAttribute("aria-label", "หน้าถัดไป");
  prev.disabled = bookState.spread === 0; next.disabled = bookState.spread >= spreads - 1;
  prev.onclick = () => flip(-1); next.onclick = () => flip(1);
  nav.append(prev, el("span", "", (first < 0 ? "ปก · หน้า 1" : `หน้า ${first + 1}${first + 1 < k.pages.length ? "–" + (first + 2) : ""}`) + ` จาก ${k.pages.length}`), next);
  page.replaceChildren(bar, spread, nav);
  bookState.turn = "";
  if (bookState.focus) { page.querySelector(`[data-block="${bookState.focus}"] ${bookState.focusOn || "[contenteditable]"}`)?.focus(); bookState.focus = bookState.focusOn = null; }
  else if (opening || !page.contains(document.activeElement)) page.focus({preventScroll: true});
}
// New blocks go under whatever is already on the page, measured as it is drawn.
function below(at) {
  const pg = $("bookPage")?.querySelector(`.book-paper[data-page="${at}"]`); let y = 0;
  for (const b of pg?.querySelectorAll(".book-block") || []) y = Math.max(y, (b.offsetTop + b.offsetHeight) / pg.clientHeight * 100);
  return y ? Math.min(85, Math.round(y + 3)) : 8;
}
function flip(n) {
  const o = project().objects.find(x => x.id === bookState?.id); if (!o) return;
  const k = bookOf(o), spreads = Math.ceil((k.pages.length + 1) / 2), to = bookState.spread + n;
  if (to < 0 || to >= spreads) return;
  flushBook(); bookState.spread = to; bookState.page = Math.max(0, to * 2 - 1); bookState.turn = n > 0 ? "next" : "prev"; drawBook();
}

function cover(o, k) {
  const c = el("div", "book-paper book-cover");
  c.append(el("small", "", KIND_MARK[o.kind]), el("h2", "", o.title), el("span", "", "VESPER STUDIO"));
  return c;
}
function paper(o, k, at) {
  const p = el("div", "book-paper" + (bookState.page === at ? " active" : "")), pg = k.pages[at];
  p.setAttribute("aria-label", "หน้า " + (at + 1)); p.dataset.page = at;
  p.onpointerdown = () => { if (bookState.page !== at) { bookState.page = at; p.parentElement.querySelectorAll(".book-paper").forEach(x => x.classList.toggle("active", x === p)); } };
  for (const b of pg.blocks) p.append(block(o, b, p));
  p.append(el("small", "book-folio", String(at + 1)));
  return p;
}
function block(o, b, p) {
  const box = el("div", "book-block " + b.type); box.dataset.block = b.id;
  box.style.left = b.x + "%"; box.style.top = b.y + "%"; box.style.width = b.w + "%";
  if (b.type === "image") { const img = el("img"); img.src = b.src; img.alt = ""; img.draggable = false; box.append(img); }
  else {
    const t = el("div"); t.contentEditable = "plaintext-only"; t.setAttribute("role", "textbox"); t.setAttribute("aria-multiline", "true");
    t.setAttribute("aria-label", b.type === "body" ? "เนื้อหาหลักของโน้ต" : "ข้อความ"); t.dataset.placeholder = "พิมพ์ที่นี่…";
    t.textContent = b.type === "body" ? o.body : b.text;
    t.oninput = () => {
      const v = t.innerText.replace(/\n$/, "");
      if (b.type === "body") { o.body = v.slice(0, 60000); opened = null; }
      else b.text = v.slice(0, 20000);  // b is the stored block: text blocks only exist once the book is saved
      typed();
    };
    box.append(t);
  }
  // Grip moves it, the corner sets its width; both follow the pointer, then save once.
  const grip = el("button", "book-grip", "⠿"), size = el("i", "book-size");
  grip.setAttribute("aria-label", "ลากเพื่อย้าย · ใช้ลูกศรก็ได้"); grip.title = "ลากเพื่อย้าย";
  box.append(grip, size);
  if (b.type !== "body") { const x = el("button", "book-drop", "×"); x.setAttribute("aria-label", "ลบชิ้นนี้"); x.onclick = () => bookEdit(book => { for (const pg of book.pages) pg.blocks = pg.blocks.filter(y => y.id !== b.id); }); box.append(x); }
  const save = (x, y, w) => bookEdit(book => Object.assign(book.pages.flatMap(pg => pg.blocks).find(y2 => y2.id === b.id), {x, y, w}));
  const clamp = n => Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
  const drag = (handle, how) => {
    let start = null;
    handle.onpointerdown = e => { e.stopPropagation(); e.preventDefault(); handle.setPointerCapture(e.pointerId); const r = p.getBoundingClientRect(); start = {x: e.clientX, y: e.clientY, w: r.width, h: r.height, bx: b.x, by: b.y, bw: b.w}; box.classList.add("moving"); };
    handle.onpointermove = e => {
      if (!start) return;
      const dx = (e.clientX - start.x) / start.w * 100, dy = (e.clientY - start.y) / start.h * 100;
      if (how === "move") { box.style.left = clamp(start.bx + dx) + "%"; box.style.top = clamp(start.by + dy) + "%"; }
      else box.style.width = Math.max(12, clamp(start.bw + dx)) + "%";
    };
    handle.onpointerup = handle.onpointercancel = () => { if (!start) return; start = null; box.classList.remove("moving"); save(parseFloat(box.style.left), parseFloat(box.style.top), parseFloat(box.style.width)); };
  };
  drag(grip, "move"); drag(size, "size");
  grip.onkeydown = e => {
    const d = {ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2]}[e.key];
    if (d) { e.preventDefault(); e.stopPropagation(); bookState.focus = b.id; bookState.focusOn = ".book-grip"; save(clamp(b.x + d[0]), clamp(b.y + d[1]), b.w); }
  };
  return box;
}
