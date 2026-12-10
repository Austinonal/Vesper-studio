// Pinterest tab of Social: search opens on pinterest.com in the browser. Pinterest's pages refuse to be framed
// (X-Frame-Options: SAMEORIGIN) and its feed needs your login, so the browser is where it works.
function paintPins() {
  const head = el("div", "pantip-head"), query = field("", 200), search = el("form", "input-row");
  head.append(el("small", "", "PINTEREST · ค้นไอเดียแล้วเปิดในเบราว์เซอร์"), el("h1", "", "Pinterest"));
  query.id = "pinQuery"; query.type = "search"; query.placeholder = "เช่น มุมทำงาน โทนมินิมอล";
  search.append(label("ค้นหา · เปิดผลบน pinterest.com ในเบราว์เซอร์", query), el("button", "command primary", "ค้นใน Pinterest ↗"));
  search.onsubmit = e => {
    e.preventDefault();
    const q = query.value.trim();
    if (!q) return query.focus();
    openLink("https://www.pinterest.com/search/pins/?q=" + encodeURIComponent(q)).catch(err => message(err.message));
  };
  $("pinPane").replaceChildren(head, search, el("p", "alert-hint", "Pinterest ไม่ยอมให้แอปอื่นแสดงหน้าเว็บของมัน ผลค้นหาจึงเปิดในเบราว์เซอร์ ที่คุณล็อกอิน Pinterest ไว้ · Vesper ไม่ได้ดึงหรือเก็บข้อมูลจาก Pinterest"));
}
