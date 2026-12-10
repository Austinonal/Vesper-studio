// Pinterest tab of Social: search opens on pinterest.com in the browser. Pinterest's pages refuse to be framed
// (X-Frame-Options: SAMEORIGIN) and its feed needs your login, so the browser is where it works.
function paintPins() {
  const head = el("div", "pantip-head"), query = field("", 200), search = el("form", "input-row");
  head.append(el("small", "", "PINTEREST · ค้นไอเดียแล้วเปิดในเบราว์เซอร์"), el("h1", "", "Pinterest"));
  query.id = "pinQuery"; query.type = "search"; query.placeholder = "เช่น มุมทำงาน โทนมินิมอล";
  search.append(label("ค้นหา · เปิดผลบน pinterest.com ในเบราว์เซอร์", query), el("button", "command primary", "ค้นใน Pinterest ↗"), Object.assign(action("เปิดซ้อน ⧉", () => popPins(query.value.trim())), {type: "button"}));
  search.onsubmit = e => {
    e.preventDefault();
    const q = query.value.trim();
    if (!q) return query.focus();
    openLink("https://www.pinterest.com/search/pins/?q=" + encodeURIComponent(q)).catch(err => message(err.message));
  };
  const note = el("p", "alert-hint");  // the footer status bar is hidden on this page
  note.id = "pinNote"; note.setAttribute("role", "status");
  $("pinPane").replaceChildren(head, search, note, el("p", "alert-hint", "Pinterest ไม่ยอมให้แอปอื่นแสดงหน้าเว็บของมัน ผลค้นหาจึงเปิดในเบราว์เซอร์ ที่คุณล็อกอิน Pinterest ไว้ · เปิดซ้อน = หน้าต่าง Chrome เล็กแยก ไม่ใส่คำค้นจะเปิด feed ของคุณ · Vesper ไม่ได้ดึงหรือเก็บข้อมูลจาก Pinterest"));
}

// A small Chrome app window opened by the launcher; empty q opens your home feed.
async function popPins(q) {
  const r = await fetch("/api/pin-window", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({q})}).catch(() => null);
  $("pinNote").textContent = r?.ok ? "" : (r?.status === 501 ? "ไม่พบ Chrome ในเครื่อง · เปิดซ้อนใช้ได้กับ Chrome เท่านั้น" : "เปิดซ้อนได้เฉพาะ Vesper ที่เปิดผ่านตัวเปิดโปรแกรม");
}
