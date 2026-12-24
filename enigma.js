// Enigma: a full page on Home of small instruments (moon, rain, spending). Each tile opens its own page.
const enigmaState = {room: ""};

// Moon, worked out here from the mean lunation; nothing is fetched.
// shortcut: mean lunation, off by up to about half a day; use astronomy-engine if exact phase times matter.
const LUNATION = 29.530588853, NEW_MOON = Date.UTC(2000, 0, 6, 18, 14);
const moonAge = t => ((t - NEW_MOON) / 864e5 % LUNATION + LUNATION) % LUNATION;
const moonLight = age => (1 - Math.cos(2 * Math.PI * age / LUNATION)) / 2;
const MOON_NAMES = [["New Moon", "เดือนมืด"], ["Waxing Crescent", "ข้างขึ้น เสี้ยว"], ["First Quarter", "ขึ้นครึ่งดวง"], ["Waxing Gibbous", "ข้างขึ้น เกือบเต็ม"], ["Full Moon", "จันทร์เต็มดวง"], ["Waning Gibbous", "ข้างแรม"], ["Last Quarter", "แรมครึ่งดวง"], ["Waning Crescent", "ข้างแรม เสี้ยว"]];
const moonName = age => MOON_NAMES[Math.floor(age / LUNATION * 8 + .5) % 8];
const daysToFull = age => Math.round(((LUNATION / 2 - age) % LUNATION + LUNATION) % LUNATION);
function moonGlyph(age, size = 26) {
  const lit = moonLight(age), k = (Math.abs(1 - 2 * lit) * 10).toFixed(2), g = svg("svg", {viewBox: "-11 -11 22 22", width: size, height: size, "aria-hidden": "true"});
  // Lit limb is a half circle; the terminator is a half ellipse that bulges out for gibbous, in for crescent. Waning mirrors waxing.
  g.append(svg("circle", {r: 10, class: "moon-dark"}), svg("path", {class: "moon-lit", d: `M0-10A10 10 0 0 1 0 10A${k} 10 0 0 ${lit > .5 ? 1 : 0} 0-10`, transform: age > LUNATION / 2 ? "scale(-1 1)" : "scale(1 1)"}));
  return g;
}
const fullIn = days => days === 0 ? "เต็มดวงคืนนี้" : "เต็มดวงอีก " + days + " วัน";
function moonTile(box) {
  const age = moonAge(Date.now()), [name] = moonName(age), now = Math.floor(age / LUNATION * 8 + .5) % 8, row = el("div", "enigma-moons");
  for (let i = 0; i < 8; i++) { const g = moonGlyph(i * LUNATION / 8); if (i === now) g.classList.add("now"); row.append(g); }
  box.append(gauge("Moon", name, Math.round(moonLight(age) * 100) + "%"), row, el("small", "", fullIn(daysToFull(age))));
}
function moonRoom(box) {
  const age = moonAge(Date.now()), [name, thai] = moonName(age), hero = el("div", "enigma-panel enigma-moon-hero"), info = el("div");
  info.append(el("small", "", "MOON · " + name.toUpperCase()), el("strong", "", thai), el("p", "", "สว่าง " + Math.round(moonLight(age) * 100) + "% · อายุ " + age.toFixed(1) + " วัน · " + fullIn(daysToFull(age))));
  hero.append(moonGlyph(age, 140), info);
  // 30 nights per page; ‹ › step a page back or forward (the math holds for any date).
  const days = el("ol", "enigma-panel enigma-month"), day = new Intl.DateTimeFormat("th-TH", {weekday: "narrow", day: "numeric", month: "short"}), head = el("h2"), nav = el("div", "enigma-moon-nav");
  let from = 0;
  head.setAttribute("aria-live", "polite");
  const show = () => {
    const start = new Intl.DateTimeFormat("th-TH", {dateStyle: "medium"}), first = Date.now() + from * 864e5;
    head.textContent = from ? "30 คืน · " + start.format(first) + " – " + start.format(first + 29 * 864e5) : "30 คืนข้างหน้า";
    days.setAttribute("aria-label", head.textContent);
    days.replaceChildren(...Array.from({length: 30}, (_, i) => {
      const t = first + i * 864e5, a = moonAge(t), li = el("li", from || i ? "" : "now");
      li.classList.toggle("full", Math.abs(a - LUNATION / 2) < .5); // the one night nearest the peak
      li.append(moonGlyph(a, 30), el("small", "", day.format(t)), el("span", "", Math.round(moonLight(a) * 100) + "%"));
      li.title = moonName(a)[1];
      return li;
    }));
    back.disabled = from <= 0; today.hidden = !from;
    days.classList.remove("turn"); void days.offsetWidth; days.classList.add("turn");
  };
  const back = action("‹ ก่อนหน้า", () => { from -= 30; show(); }), next = action("ถัดไป ›", () => { from += 30; show(); }), today = action("กลับวันนี้", () => { from = 0; show(); });
  nav.append(back, today, next); show();
  box.append(hero, head, nav, days, el("p", "enigma-note", "คำนวณในเครื่องจากรอบเดือนเฉลี่ย 29.53 วัน คลาดได้ราวครึ่งวัน"));
}

// Rain: Open-Meteo forecast for Bangkok, kept 30 minutes so the tile and its page share one request.
// shortcut: Bangkok only; add a place picker when someone needs another city.
const RAIN_URL = "https://api.open-meteo.com/v1/forecast?latitude=13.7563&longitude=100.5018&current=weather_code&hourly=precipitation,precipitation_probability&daily=weather_code,precipitation_sum,precipitation_probability_max&timezone=Asia%2FBangkok&forecast_days=7";
const WEATHER = [[0, "Clear", "ฟ้าใส"], [3, "Cloudy", "มีเมฆ"], [48, "Fog", "หมอก"], [57, "Drizzle", "ฝนปรอย"], [63, "Rain", "ฝนตก"], [67, "Heavy Rain", "ฝนหนัก"], [77, "Snow", "หิมะ"], [81, "Showers", "ฝนเป็นช่วง"], [82, "Heavy Showers", "ฝนหนักเป็นช่วง"], [99, "Thunderstorm", "พายุฝนฟ้าคะนอง"]];
const weatherName = code => WEATHER.find(([max]) => code <= max)?.slice(1) || ["—", "ไม่มีข้อมูล"];
const num = v => Number.isFinite(v) ? v : 0;
function rainKept() { try { const k = JSON.parse(localStorage.getItem("vesper.enigma.rain")); return Number.isFinite(k?.at) && Array.isArray(k.data?.hourly?.time) && Array.isArray(k.data?.daily?.time) ? k : null; } catch { return null; } }
async function rainData(force = false) {
  const kept = rainKept();
  if (!force && kept && Date.now() - kept.at < 18e5) return kept;
  try {
    const r = await fetch(RAIN_URL, {credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000)});
    const data = r.ok ? await r.json() : null;
    if (!Array.isArray(data?.hourly?.time) || !Array.isArray(data?.daily?.time)) throw Error();
    const fresh = {at: Date.now(), data};
    try { localStorage.setItem("vesper.enigma.rain", JSON.stringify(fresh)); } catch {}
    return fresh;
  } catch { return kept && {...kept, stale: true}; }
}
// Hours from now on, as Open-Meteo gives them in Bangkok time ("2026-12-10T13:00").
function rainHours(data, n) {
  const h = data.hourly, hour = new Date().toLocaleString("sv-SE", {timeZone: "Asia/Bangkok"}).slice(0, 13).replace(" ", "T"), from = Math.max(0, h.time.findIndex(t => String(t).slice(0, 13) === hour));
  return h.time.slice(from, from + n).map((t, i) => ({time: String(t).slice(11, 16), mm: num(h.precipitation?.[from + i]), chance: num(h.precipitation_probability?.[from + i])}));
}
function rainBars(hours, every) {
  const bars = el("div", "enigma-bars"), marks = el("div", "enigma-marks"), most = Math.max(1, ...hours.map(h => h.mm));
  bars.setAttribute("aria-hidden", "true"); marks.setAttribute("aria-hidden", "true");
  hours.forEach((h, i) => {
    const bar = el("i"); bar.style.height = Math.max(3, h.mm / most * 100) + "%"; bar.title = h.time + " · " + h.mm + " มม. · " + h.chance + "%"; bars.append(bar);
    marks.append(el("span", "", i % every ? "" : i ? h.time : "NOW"));
  });
  return [bars, marks];
}
function rainTile(box) {
  box.append(gauge("Rain", "กำลังโหลด…", ""), el("div", "enigma-bars"), el("small", "", "กรุงเทพฯ"));
  rainData().then(kept => {
    if (!box.isConnected) return;
    if (!kept) return box.replaceChildren(gauge("Rain", "ออฟไลน์", "—"), el("div", "enigma-bars"), el("small", "", "โหลดพยากรณ์ไม่ได้ · แตะเพื่อลองใหม่"));
    const d = kept.data.daily, [name] = weatherName(kept.data.current?.weather_code ?? d.weather_code?.[0]);
    box.replaceChildren(gauge("Rain", name, num(d.precipitation_sum?.[0]).toFixed(0) + " MM"), ...rainBars(rainHours(kept.data, 12), 3), el("small", "", "กรุงเทพฯ · โอกาสฝนวันนี้ " + num(d.precipitation_probability_max?.[0]) + "%" + (kept.stale ? " · ข้อมูลเก่า" : "")));
  });
}
async function rainRoom(box, force = false) {
  const status = el("p", "enigma-note", "กำลังโหลดพยากรณ์…");
  status.setAttribute("role", "status");
  box.replaceChildren(status);
  const kept = await rainData(force);
  if (!box.isConnected) return;
  const again = action("โหลดใหม่", () => rainRoom(box, true));
  if (!kept) return box.replaceChildren(el("p", "enigma-note", "โหลดพยากรณ์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่"), again);
  const d = kept.data.daily, hours = el("div", "enigma-panel"), week = el("ol", "enigma-panel enigma-week"), dayName = new Intl.DateTimeFormat("th-TH", {weekday: "long", day: "numeric", month: "short", timeZone: "UTC"});
  hours.append(el("small", "", "24 ชั่วโมงข้างหน้า · มม./ชม."), ...rainBars(rainHours(kept.data, 24), 3));
  d.time.forEach((t, i) => {
    const li = el("li"), mm = num(d.precipitation_sum?.[i]), [, thai] = weatherName(d.weather_code?.[i]), meter = el("i");
    meter.style.setProperty("--fill", Math.min(100, mm / 30 * 100) + "%"); meter.setAttribute("aria-hidden", "true");
    li.append(el("span", "", dayName.format(new Date(t + "T00:00:00Z"))), el("small", "", thai), meter, el("b", "", mm.toFixed(1) + " มม."), el("small", "", num(d.precipitation_probability_max?.[i]) + "%"));
    week.append(li);
  });
  const source = el("a", "", "Open-Meteo.com"), foot = el("p", "enigma-note", "อัปเดต " + new Date(kept.at).toLocaleTimeString("th-TH", {hour: "2-digit", minute: "2-digit"}) + (kept.stale ? " (ข้อมูลเก่า โหลดใหม่ไม่ได้)" : "") + " · พยากรณ์จาก ");
  source.href = "https://open-meteo.com/"; source.target = "_blank"; source.rel = "noopener noreferrer"; foot.append(source, " (CC BY 4.0) · กรุงเทพฯ");
  box.replaceChildren(hours, el("h2", "", "7 วัน"), week, foot, again);
}

// Spending: a log kept only in this browser. Amounts are whole satang so totals never drift.
const baht = new Intl.NumberFormat("th-TH", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const money = satang => baht.format(satang / 100);
const monthOf = t => { const d = new Date(t); return d.getFullYear() * 12 + d.getMonth(); };
// Each entry's time is unique (one ms after the newest at least) so delete can find it by time.
function spendList() {
  try { return (JSON.parse(localStorage.getItem("vesper.enigma.spend")) || []).filter(s => Number.isFinite(s?.at) && Number.isInteger(s.satang) && s.satang > 0 && typeof s.note === "string"); } catch { return []; }
}
function storeSpend(list) {
  try { localStorage.setItem("vesper.enigma.spend", JSON.stringify(list)); return true; } catch { message("บันทึกไม่ได้ · พื้นที่ในเบราว์เซอร์เต็ม"); return false; }
}
function spendMonths(list) {
  const now = monthOf(Date.now()), name = new Intl.DateTimeFormat("th-TH", {month: "short"});
  return Array.from({length: 6}, (_, i) => { const m = now - 5 + i; return {now: m === now, name: name.format(new Date(Math.floor(m / 12), m % 12, 1)), satang: list.filter(s => monthOf(s.at) === m).reduce((a, s) => a + s.satang, 0)}; });
}
function spendBars(months) {
  const chart = el("div", "enigma-months"), most = Math.max(1, ...months.map(m => m.satang));
  chart.setAttribute("aria-hidden", "true");
  for (const m of months) { const col = el("div", m.now ? "now" : ""), bar = el("i"); bar.style.height = Math.max(4, m.satang / most * 100) + "%"; bar.title = m.name + " ฿" + money(m.satang); col.append(bar, el("span", "", m.name)); chart.append(col); }
  return chart;
}
function spendTile(box) {
  const list = spendList(), months = spendMonths(list), today = new Date().toDateString(), spentToday = list.filter(s => new Date(s.at).toDateString() === today).reduce((a, s) => a + s.satang, 0);
  box.append(gauge("Spend", "฿ " + money(months[5].satang), spentToday ? "+" + money(spentToday) : ""), spendBars(months), el("small", "", list.length ? "รายจ่ายเดือนนี้ · " + (spentToday ? "วันนี้ +" + money(spentToday) : "วันนี้ยังไม่จด") : "แตะเพื่อจดรายจ่าย"));
}
function spendRoom(box) {
  const list = spendList(), months = spendMonths(list), amount = field("", 12), note = field("", 80), add = el("form", "enigma-add"), save = el("button", "command primary", "จดรายจ่าย");
  amount.inputMode = "decimal"; amount.placeholder = "0.00"; amount.id = "spendAmount"; note.placeholder = "เช่น ข้าวกลางวัน";
  add.append(label("จำนวนเงิน (บาท)", amount), label("รายการ", note), save);
  add.onsubmit = e => {
    e.preventDefault();
    const satang = Math.round(Number(amount.value.replace(/,/g, "")) * 100);
    if (!Number.isSafeInteger(satang) || satang <= 0 || satang > 1e11) { message("ใส่จำนวนเงินเป็นตัวเลขมากกว่า 0"); return amount.focus(); }
    if (storeSpend([{at: Math.max(Date.now(), (list[0]?.at || 0) + 1), satang, note: note.value.trim()}, ...list])) { message("จดแล้ว ฿" + money(satang)); spendRoom(box); $("spendAmount").focus(); }
  };
  const total = el("div", "enigma-panel enigma-total"), rows = el("ol", "enigma-panel enigma-log"), when = new Intl.DateTimeFormat("th-TH", {day: "numeric", month: "short", hour: "2-digit", minute: "2-digit"});
  total.append(el("small", "", "เดือนนี้"), el("strong", "", "฿ " + money(months[5].satang)), spendBars(months));
  const shown = list.filter(s => monthOf(s.at) === monthOf(Date.now()));
  for (const s of shown) {
    const li = el("li"), drop = action("ลบ", () => { if (storeSpend(spendList().filter(x => x.at !== s.at))) spendRoom(box); });
    drop.setAttribute("aria-label", "ลบ " + (s.note || "รายการ") + " ฿" + money(s.satang));
    li.append(el("small", "", when.format(s.at)), el("span", "", s.note || "—"), el("b", "", "฿ " + money(s.satang)), drop);
    rows.append(li);
  }
  box.replaceChildren(add, total, el("h2", "", "รายการเดือนนี้"), shown.length ? rows : el("p", "enigma-note", "ยังไม่มีรายการเดือนนี้"), el("p", "enigma-note", "เก็บไว้ในเบราว์เซอร์เครื่องนี้เท่านั้น ไม่ได้ส่งไปที่ไหน"));
}

// Temp: the air temperature where this computer is. A PC has no thermometer, so this is the nearest Open-Meteo reading for the
// computer's location (rounded to ~1 km before it leaves), or Bangkok when location is off.
const TEMP_URL = (lat, lon) => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m&hourly=temperature_2m&timezone=auto&forecast_days=2`;
const TEMP_BKK = {lat: 13.76, lon: 100.5};
function tempSet() { try { const v = JSON.parse(localStorage.getItem("vesper.enigma.tempset")); return {unit: v?.unit === "f" ? "f" : "c", place: v?.place === "bkk" ? "bkk" : "here"}; } catch { return {unit: "c", place: "here"}; } }
function storeTempSet(v) { try { localStorage.setItem("vesper.enigma.tempset", JSON.stringify(v)); } catch {} }
function tempKept() { try { const k = JSON.parse(localStorage.getItem("vesper.enigma.temp")); return Number.isFinite(k?.at) && Number.isFinite(k.data?.current?.temperature_2m) ? k : null; } catch { return null; } }
// ask=false (the tile) uses location only if it was allowed before, so opening Enigma never pops a permission prompt.
async function herePos(ask) {
  if (!navigator.geolocation) return null;
  if (!ask) { try { if ((await navigator.permissions.query({name: "geolocation"})).state !== "granted") return null; } catch { return null; } }
  return new Promise(ok => navigator.geolocation.getCurrentPosition(p => ok({lat: +p.coords.latitude.toFixed(2), lon: +p.coords.longitude.toFixed(2)}), () => ok(null), {timeout: 10000, maximumAge: 6e5}));
}
let tempLoading = null;
function tempData(ask, force = false) {
  const kept = tempKept(), {place} = tempSet();
  if (!force && kept && kept.want === place && (kept.here || place === "bkk" || !ask) && Date.now() - kept.at < 6e5) return Promise.resolve(kept);
  return tempLoading ||= (async () => {
    const pos = place === "here" ? await herePos(ask) : null, at = pos || TEMP_BKK;
    try {
      const r = await fetch(TEMP_URL(at.lat, at.lon), {credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(12000)});
      const data = r.ok ? await r.json() : null;
      if (!Number.isFinite(data?.current?.temperature_2m)) throw Error();
      const fresh = {at: Date.now(), want: place, here: !!pos, data};
      try { localStorage.setItem("vesper.enigma.temp", JSON.stringify(fresh)); } catch {}
      return fresh;
    } catch { return kept && {...kept, stale: true}; }
  })().finally(() => { tempLoading = null; });
}
const tempIn = (c, unit) => Math.round(unit === "f" ? c * 9 / 5 + 32 : c) + "°";
const tempMode = c => c >= 30 ? "hot" : c <= 18 ? "cool" : "mild";
function tempTop(kept, unit) {
  const c = kept.data.current, top = el("div", "temp-top");
  top.append(el("b", "", kept.here ? "TEMP HERE" : "TEMP BKK"), el("strong", "", tempIn(c.temperature_2m, unit)), el("span", "", "ชื้น " + Math.round(num(c.relative_humidity_2m)) + "%"));
  return top;
}
function tempBar(c) { const bar = el("div", "temp-bar"); bar.style.setProperty("--at", Math.min(100, Math.max(0, (c + 10) / 55 * 100)) + "%"); bar.setAttribute("aria-hidden", "true"); return bar; }
function tempTile(box) {
  box.append(gauge("Temp", "กำลังวัด…", ""), el("div", "temp-bar"), el("small", "", "ตำแหน่งเครื่องนี้"));
  tempData(false).then(kept => {
    if (!box.isConnected) return;
    if (!kept) return box.replaceChildren(gauge("Temp", "ออฟไลน์", "—"), el("div", "temp-bar"), el("small", "", "วัดไม่ได้ · แตะเพื่อลองใหม่"));
    const c = kept.data.current, {unit, place} = tempSet();
    box.dataset.mode = tempMode(c.temperature_2m);
    box.replaceChildren(tempTop(kept, unit), tempBar(c.temperature_2m), el("small", "", kept.here || place === "bkk" ? "รู้สึกเหมือน " + tempIn(num(c.apparent_temperature), unit) + (kept.stale ? " · ข้อมูลเก่า" : "") : "กรุงเทพฯ · แตะเพื่อวัดตรงที่คุณอยู่"));
  });
}
async function tempRoom(box, force = false) {
  const status = el("p", "enigma-note", "กำลังวัดอุณหภูมิตรงที่เครื่องนี้อยู่…");
  status.setAttribute("role", "status");
  box.replaceChildren(status);
  const kept = await tempData(true, force);
  if (!box.isConnected) return;
  const set = tempSet(), again = action("วัดใหม่", () => tempRoom(box, true)), tools = el("div", "enigma-moon-nav");
  const pick = (text, on, change) => { const b = action(text, () => { storeTempSet({...tempSet(), ...change}); tempRoom(box, "place" in change); }); b.setAttribute("aria-pressed", on); return b; };
  tools.append(again, pick("°C", set.unit === "c", {unit: "c"}), pick("°F", set.unit === "f", {unit: "f"}), pick("ตำแหน่งเครื่องนี้", set.place === "here", {place: "here"}), pick("กรุงเทพฯ", set.place === "bkk", {place: "bkk"}));
  if (!kept) return box.replaceChildren(el("p", "enigma-note", "วัดไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่"), tools);
  const c = kept.data.current, hero = el("div", "enigma-panel temp-hero"), scale = el("div", "temp-scale"), hours = el("ol", "enigma-panel temp-hours");
  hero.dataset.mode = tempMode(c.temperature_2m);
  for (const t of [-10, 0, 10, 20, 30, 40]) scale.append(el("span", "", tempIn(t, set.unit)));
  scale.setAttribute("aria-hidden", "true");
  hero.append(tempTop(kept, set.unit), el("p", "", "รู้สึกเหมือน " + tempIn(num(c.apparent_temperature), set.unit) + " · ลม " + Math.round(num(c.wind_speed_10m)) + " กม./ชม."), tempBar(c.temperature_2m), scale);
  const h = kept.data.hourly || {}, from = Math.max(0, (h.time || []).findIndex(t => String(t).slice(0, 13) === String(c.time).slice(0, 13)));
  (h.time || []).slice(from, from + 12).forEach((t, i) => {
    const v = num(h.temperature_2m?.[from + i]), li = el("li"), b = el("b", "", tempIn(v, set.unit));
    li.dataset.mode = tempMode(v);
    li.append(el("small", "", i ? String(t).slice(11, 16) : "NOW"), b); hours.append(li);
  });
  hours.setAttribute("aria-label", "12 ชั่วโมงข้างหน้า");
  const where = kept.here ? "ตำแหน่งของเครื่องนี้ (" + kept.data.latitude?.toFixed?.(2) + ", " + kept.data.longitude?.toFixed?.(2) + ")" : set.place === "here" ? "กรุงเทพฯ เพราะเครื่องไม่ได้ให้ตำแหน่ง (เปิด Location ใน Windows แล้วกดวัดใหม่)" : "กรุงเทพฯ";
  const source = el("a", "", "Open-Meteo.com"), foot = el("p", "enigma-note", "อากาศที่ " + where + " · วัด " + new Date(kept.at).toLocaleTimeString("th-TH", {hour: "2-digit", minute: "2-digit"}) + (kept.stale ? " (ข้อมูลเก่า)" : "") + " · คอมไม่มีเทอร์โมมิเตอร์ในตัว ค่านี้มาจาก ");
  source.href = "https://open-meteo.com/"; source.target = "_blank"; source.rel = "noopener noreferrer"; foot.append(source);
  box.replaceChildren(hero, tools, el("h2", "", "12 ชั่วโมงข้างหน้า"), hours, foot);
}

const gauge = (tag, name, value) => { const row = el("div", "enigma-top"); row.append(el("b", "", name), el("strong", "", value)); row.dataset.tag = tag; return row; };
function oshimaTile(box) {
  const map = el('div');
  map.innerHTML = '<svg viewBox="0 0 300 78" width="100%" height="78" aria-hidden="true" fill="none" stroke="var(--tint)"><path opacity=".35" d="M0 14L300 56M0 66L245 0M30 78L56 0M150 78L168 0M265 78L208 0M65 0L120 78M0 36L300 71M90 78L300 12"/><path stroke-width="4" opacity=".5" d="M105 0Q82 25 144 32T178 78"/><g fill="var(--tint)"><circle cx="49" cy="21" r="4"/><circle cx="112" cy="61" r="4"/><circle cx="235" cy="27" r="4"/></g><g stroke="var(--coral)"><circle cx="160" cy="36" r="16"/><circle cx="160" cy="36" r="8"/><circle cx="160" cy="36" r="3" fill="var(--coral)"/></g></svg>';
  box.append(gauge('Oshima','Oshima Land','MAP'),map,el('small','','แผนที่รายงาน · ค้นหาหมุดใกล้คุณ'));
}
function oshimaRoom(box) {
  const frame=el('iframe');
  frame.title='Oshima Land';
  frame.src = "oshima.html";
  frame.style.cssText='width:100%;height:78vh;height:78dvh;min-height:320px;border:0;display:block';
  box.append(frame);
}

const ENIGMA_ROOMS = [["moon", "Moon", "ดวงจันทร์", moonTile, moonRoom], ["rain", "Rain", "ฝน", rainTile, rainRoom], ["spend", "Spend", "รายจ่าย", spendTile, spendRoom], ["temp", "Temp", "อุณหภูมิ", tempTile, tempRoom], ["oshima", "Oshima Land", "แผนที่รายงาน", oshimaTile, oshimaRoom]];

function enigmaPage(room = "") {
  if (typeof closePantip === "function") closePantip();
  document.body.classList.add("at-enigma");
  $("railEnigma").setAttribute("aria-current", "page");
  let page = $("enigmaPage");
  if (!page) { page = el("section", "enigma"); page.id = "enigmaPage"; page.setAttribute("aria-labelledby", "enigmaTitle"); $("homePage").append(page); }
  const back = !room && enigmaState.room;
  enigmaState.room = room; page.hidden = false; page.dataset.room = room;
  page.dataset.go = room ? "in" : back ? "out" : "";
  paintEnigma();
  (room ? page.querySelector(".enigma-back") : back ? page.querySelector(`[data-room=${back}]`) : page.querySelector(".enigma-tile"))?.focus();
}
function closeEnigma() {
  document.body.classList.remove("at-enigma");
  $("railEnigma")?.removeAttribute("aria-current");
  if ($("enigmaPage")) $("enigmaPage").hidden = true;
  enigmaState.room = "";
}
function paintEnigma() {
  const page = $("enigmaPage"), room = ENIGMA_ROOMS.find(([key]) => key === enigmaState.room), head = el("div", "enigma-head"), title = el("h1");
  title.id = "enigmaTitle";
  if (!room) {
    title.textContent = "Enigma"; head.append(el("small", "", "ENIGMA · เครื่องมือเล็ก ๆ"), title);
    const grid = el("div", "enigma-grid");
    for (const [key, , thai, tile] of ENIGMA_ROOMS) {
      const b = el("button", "enigma-tile"); b.dataset.room = key; b.setAttribute("aria-label", thai + " · เปิดหน้า" + thai);
      b.onclick = () => enigmaPage(key); tile(b); grid.append(b);
    }
    return page.replaceChildren(head, grid);
  }
  const [, tag, thai, , open] = room, back = action("← Enigma", () => enigmaPage()), body = el("div", "enigma-room");
  back.classList.add("enigma-back"); title.textContent = thai;
  head.append(back, el("small", "", "ENIGMA / " + tag.toUpperCase()), title);
  page.replaceChildren(head, body);
  open(body);
}
$("railEnigma").onclick = () => enigmaPage();
