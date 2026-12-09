// Trace: public clues for a username (Sherlock's site list, checked by the launcher) and where a photo was
// taken (its EXIF GPS, read in this browser with exifr; the photo is never uploaded).
const traceState = {tab: "username", name: "", total: 0, done: 0, failed: 0, found: [], run: null, error: ""};
const REVERSE_SEARCH = [["Google Lens", "https://lens.google.com/"], ["Yandex", "https://yandex.com/images/"], ["Bing", "https://www.bing.com/visualsearch"], ["TinEye", "https://tineye.com/"]];

function traceDialog(tab = traceState.tab) {
  traceState.tab = tab;
  const tabs = segTabs("เครื่องมือสืบค้น", [["username", "ชื่อผู้ใช้"], ["photo", "ภาพ → สถานที่"]], tab, traceDialog);
  dialog("Trace · สืบเบาะแส", tabs, ...(tab === "username" ? usernamePanel() : photoPanel()));
}

// ---- Username (Sherlock) ----

function usernamePanel() {
  const input = field(traceState.name, 50), go = el("button", "command primary"), form = el("form", "input-row");
  go.id = "traceGo";
  input.placeholder = "เช่น johndoe";
  input.spellcheck = false;
  input.autocapitalize = "off";
  form.append(label("ชื่อผู้ใช้ที่จะตามหา", input), go);
  form.onsubmit = e => {
    e.preventDefault();
    if (traceState.run) { traceState.run.abort(); return; }
    const name = input.value.trim().replace(/^@/, "");
    if (!/^[A-Za-z0-9._-]{1,50}$/.test(name)) { $("traceLine").textContent = "ใช้ได้เฉพาะ a-z, 0-9, จุด, ขีดล่าง และขีดกลาง ไม่เกิน 50 ตัว"; input.focus(); return; }
    traceScan(name);
  };
  const meter = el("progress"), line = el("p", "trace-line"), list = el("ul", "engine-list");
  meter.id = "traceMeter"; line.id = "traceLine"; list.id = "traceFound";
  meter.setAttribute("aria-label", "ความคืบหน้า");
  line.setAttribute("role", "status");
  const save = action("บันทึกเป็นโน้ต", () => {
    $("dialog").close();
    enterStudio();
    tab("canvas");
    addObject("note", "Trace · " + traceState.name, traceState.found.map(f => f.site + " — " + f.url).join("\n"));
  });
  save.id = "traceSave";
  queueMicrotask(paintTrace);
  return [form, meter, line, list, foot(save), el("p", "alert-hint", "ตรวจ ~400 เว็บด้วยรายการของ Sherlock · ดูแค่ว่ามีหน้าโปรไฟล์สาธารณะชื่อนี้ไหม คนละคนกันได้ ควรเปิดดูเอง · ใช้กับชื่อของคุณเอง หรือเมื่อมีเหตุผลอันชอบธรรม")];
}

// Fills the username panel from traceState; called on each streamed line, so it only touches what is on screen.
function paintTrace() {
  const line = $("traceLine");
  if (!line) return;
  const {total, done, failed, found, run, error} = traceState;
  $("traceGo").textContent = run ? "หยุด" : "ค้นหา";
  $("traceMeter").hidden = !run && !done;
  $("traceMeter").max = total || 1;
  $("traceMeter").value = done;
  line.textContent = error ? "ERROR · " + error
    : run ? "> SCANNING " + done + "/" + (total || "…") + " · พบ " + found.length
    : done ? "> DONE · พบ " + found.length + " จาก " + total + " เว็บ" + (failed ? " · ตรวจไม่ได้ " + failed : "") + (found.length ? "" : " · ลองตัวสะกดอื่น หรือชื่อที่ใช้บ่อยกว่า")
    : "";
  $("traceFound").replaceChildren(...[...found].sort((a, b) => a.site.localeCompare(b.site)).map(f => {
    const row = el("li"), open = action("เปิด", () => openLink(f.url).catch(e => message(e.message)));
    open.setAttribute("aria-label", "เปิด " + f.site);
    row.append(el("span", "", f.site), el("small", "", new URL(f.url).hostname.replace(/^www\./, "")), open);
    return row;
  }));
  $("traceSave").hidden = run || !found.length;
}

async function traceScan(name) {
  traceState.run?.abort();
  const run = new AbortController();
  Object.assign(traceState, {name, total: 0, done: 0, failed: 0, found: [], run, error: ""});
  traceDialog("username");
  try {
    if (location.protocol === "file:") throw Error("การค้นชื่อผู้ใช้ต้องเปิดโปรแกรมผ่าน Start Vesper.cmd");
    const response = await fetch("/api/trace/username", {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({username: name}), signal: run.signal});
    if (!response.ok) throw Error(response.status === 400 ? "ชื่อนี้ใช้ค้นไม่ได้" : "เริ่มค้นหาไม่ได้ ลองใหม่อีกครั้ง");
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      const lines = (rest + value).split("\n");
      rest = lines.pop();
      for (const text of lines) {
        const row = JSON.parse(text);
        if (row.total !== undefined) traceState.total = row.total;
        else {
          traceState.done++;
          if (row.status === "error") traceState.failed++;
          if (row.status === "found" && /^https?:\/\//.test(row.url)) traceState.found.push(row);
        }
      }
      paintTrace();
    }
    if (typeof voiceLine === "function") voiceLine("TRACE · " + name + " · พบ " + traceState.found.length + " เว็บ", 6000);
  } catch (error) {
    if (error.name !== "AbortError") traceState.error = error.message;
  } finally {
    if (traceState.run === run) traceState.run = null;
    paintTrace();
  }
}

// ---- Photo -> place (exifr) ----

function photoPanel() {
  const pick = el("input"), out = el("div", "trace-photo");
  pick.type = "file";
  pick.accept = "image/jpeg,image/heic,image/heif,image/*";
  out.setAttribute("role", "status");
  pick.onchange = () => pick.files[0] && readPhoto(pick.files[0], out);
  const search = el("div", "actions");
  search.append(...REVERSE_SEARCH.map(([name, url]) => action(name, () => openLink(url).catch(e => message(e.message)))));
  return [label("เลือกภาพ · อ่านในเครื่องนี้ ไม่อัปโหลด", pick), out,
    el("h4", "", "ค้นภาพย้อนกลับ"), el("p", "alert-hint", "เปิดเว็บแล้วลากภาพไปวาง เพื่อหาที่มาของภาพหรือสถานที่ที่คล้ายกัน"), search];
}

async function readPhoto(file, out) {
  out.replaceChildren(el("p", "trace-line", "> READING…"));
  const info = await exifr.parse(file).catch(() => null);  // GPS comes back as latitude/longitude alongside the rest
  const url = URL.createObjectURL(file), img = el("img");
  img.alt = "ภาพที่เลือก";
  img.src = url;
  img.onload = img.onerror = () => URL.revokeObjectURL(url);
  img.addEventListener("error", () => img.remove());  // HEIC has no preview in Chrome; its data still reads
  const facts = el("dl"), fact = (name, value) => value && facts.append(el("dt", "", name), el("dd", "", value));
  const place = Number.isFinite(info?.latitude) && Number.isFinite(info?.longitude) ? info.latitude.toFixed(6) + ", " + info.longitude.toFixed(6) : "";
  fact("พิกัด", place || "ไม่มีในภาพนี้");
  fact("ถ่ายเมื่อ", info?.DateTimeOriginal instanceof Date ? new Intl.DateTimeFormat("th-TH", {dateStyle: "medium", timeStyle: "short"}).format(info.DateTimeOriginal) : "");
  fact("กล้อง", [info?.Make, info?.Model].filter(Boolean).join(" ").trim());
  const actions = el("div", "actions");
  if (place) {
    const [lat, lon] = place.split(", ");
    actions.append(action("เปิดใน Google Maps", () => openLink("https://www.google.com/maps?q=" + lat + "," + lon).catch(e => message(e.message))),
      action("OpenStreetMap", () => openLink(`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=17/${lat}/${lon}`).catch(e => message(e.message))),
      action("คัดลอกพิกัด", () => navigator.clipboard.writeText(place).then(() => message("คัดลอกพิกัดแล้ว"), () => message(place))));
  }
  out.replaceChildren(img, facts, ...(place ? [actions] : [el("p", "alert-hint", "ภาพนี้ไม่มีพิกัด GPS · แอปแชทและโซเชียลมักลบข้อมูลนี้ออก ลองค้นภาพย้อนกลับด้านล่าง")]));
}

for (const id of ["railTrace", "trace"]) if ($(id)) $(id).onclick = () => traceDialog();
