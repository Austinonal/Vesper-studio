// Alerts: new videos from followed YouTube channels and upcoming Google Calendar events, kept as a history
// that filters by source. Both feeds come through the launcher (YouTube and Google send no CORS headers).
const ALERT_SOURCES = {youtube: "YouTube", calendar: "Google Calendar", incident: "เหตุด่วน"};
const ALERT_LEAD = 15 * 60000, ALERT_POLL = 30 * 60000, DAY = 86400000;
let alertTab = "all";

function alertStore(key, fallback) { try { return JSON.parse(localStorage.getItem("vesper.alerts." + key)) ?? fallback; } catch { return fallback; } }
function alertSave(key, value) { try { localStorage.setItem("vesper.alerts." + key, JSON.stringify(value)); } catch {} }

// ---- iCalendar (pure, tested in tests/alerts.test.js) ----

// Wall-clock time in an IANA zone -> epoch ms: read it as UTC, then take off the zone's offset at that moment.
function zonedTime(parts, zone) {
  const guess = Date.UTC(...parts);
  try {
    const f = new Intl.DateTimeFormat("en-US", {timeZone: zone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric"});
    const p = Object.fromEntries(f.formatToParts(guess).map(x => [x.type, +x.value]));
    return guess - (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - guess);
  } catch { return new Date(...parts).getTime(); }  // a zone name Intl does not know: read it as local time
}

function icsTime(params, value) {
  const m = value.match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)(Z)?)?$/);
  if (!m) return {start: NaN};
  const parts = [+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)], allDay = !m[4], zone = params.match(/TZID=([^;:]+)/)?.[1];
  if (m[7]) return {start: Date.UTC(...parts), allDay};
  return {start: zone && !allDay ? zonedTime(parts, zone) : new Date(...parts).getTime(), allDay};
}

// Start times of one event from its DTSTART onward, stopping at `before`.
// shortcut: repeats are stepped in this machine's time zone and cover Google Calendar's own choices (daily,
// weekly on days, monthly on a date or an Nth weekday, yearly); other RRULE parts skip the series rather than guess.
function* occurrences(event, before) {
  const r = event.rule;
  if (!r) { yield event.start; return; }
  if (r.BYSETPOS || r.BYMONTHDAY || r.BYMONTH || r.BYHOUR || r.BYMINUTE || r.BYWEEKNO || r.BYYEARDAY) return;
  const names = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"], b = new Date(event.start), time = [b.getHours(), b.getMinutes(), b.getSeconds()];
  const step = Math.max(1, +r.INTERVAL || 1), until = r.UNTIL ? icsTime("", r.UNTIL).start : Infinity, count = +r.COUNT || Infinity;
  const nth = r.BYDAY?.match(/^([+-]?\d)(MO|TU|WE|TH|FR|SA|SU)$/);
  if (r.BYDAY && !(r.FREQ === "WEEKLY" || (r.FREQ === "MONTHLY" && nth))) return;
  const weekdays = (r.BYDAY && r.FREQ === "WEEKLY" ? r.BYDAY.split(",").map(d => names.indexOf(d)) : [(b.getDay() + 6) % 7]).sort();
  let seen = 0;
  for (let i = 0; i < 100000; i++) {
    let starts;
    if (r.FREQ === "DAILY") starts = [new Date(b.getFullYear(), b.getMonth(), b.getDate() + i * step, ...time)];
    else if (r.FREQ === "WEEKLY") {
      const monday = b.getDate() - (b.getDay() + 6) % 7 + 7 * i * step;
      starts = weekdays.map(w => new Date(b.getFullYear(), b.getMonth(), monday + w, ...time));
    } else if (r.FREQ === "MONTHLY" && nth) {
      const month = b.getMonth() + i * step, first = new Date(b.getFullYear(), month, 1), days = new Date(b.getFullYear(), month + 1, 0).getDate();
      const lead = (names.indexOf(nth[2]) - (first.getDay() + 6) % 7 + 7) % 7 + 1, n = +nth[1];
      const date = n > 0 ? lead + 7 * (n - 1) : lead + 7 * Math.floor((days - lead) / 7) + 7 * (n + 1);
      starts = date >= 1 && date <= days ? [new Date(b.getFullYear(), month, date, ...time)] : [];
    } else if (r.FREQ === "MONTHLY" || r.FREQ === "YEARLY") {
      const month = b.getMonth() + i * step * (r.FREQ === "YEARLY" ? 12 : 1), d = new Date(b.getFullYear(), month, b.getDate(), ...time);
      starts = d.getDate() === b.getDate() ? [d] : [];  // the 31st skips shorter months
    } else return;
    for (const d of starts) {
      const t = d.getTime();
      if (t < event.start) continue;
      if (t > until || t >= before || ++seen > count) return;
      yield t;
    }
  }
}

// Events starting in [from - 1 day, from + span), with repeats expanded, skipped dates and moved instances applied.
function upcomingEvents(ics, from, span) {
  const events = [];
  let event = null;
  for (const line of ics.replace(/\r?\n[ \t]/g, "").split(/\r?\n/)) {
    if (line === "BEGIN:VEVENT") event = {exdates: []};
    else if (line === "END:VEVENT") { if (event) events.push(event); event = null; }
    else if (event) {
      const m = line.match(/^([A-Z-]+)((?:;[^:]*)?):(.*)$/);
      if (!m) continue;
      const [, name, params, value] = m;
      if (name === "SUMMARY") event.title = value.replace(/\\([,;\\])/g, "$1").replace(/\\n/gi, " ").trim();
      else if (name === "UID") event.uid = value;
      else if (name === "DTSTART") Object.assign(event, icsTime(params, value));
      else if (name === "RRULE") event.rule = Object.fromEntries(value.split(";").map(p => p.split("=")));
      else if (name === "EXDATE") event.exdates.push(...value.split(",").map(v => icsTime(params, v).start));
      else if (name === "RECURRENCE-ID") event.moved = icsTime(params, value).start;
      else if (name === "STATUS") event.cancelled = value === "CANCELLED";
    }
  }
  const replaced = new Set(events.filter(e => e.moved !== undefined).map(e => e.uid + "@" + e.moved)), rows = [];
  for (const e of events) {
    if (!e.uid || !Number.isFinite(e.start) || e.cancelled) continue;
    for (const start of occurrences(e, from + span))
      if (start >= from - DAY && !e.exdates.includes(start) && (e.moved !== undefined || !replaced.has(e.uid + "@" + start)))
        rows.push({uid: e.uid, title: e.title || "(ไม่มีชื่อ)", start, allDay: e.allDay});
  }
  return rows.sort((a, b) => a.start - b.start);
}

// ---- YouTube ----

// A pasted channel link, @handle or channel id -> what the launcher accepts.
function channelKey(text) {
  const t = text.trim();
  return t.match(/(?:youtube\.com\/channel\/|^)(UC[\w-]{22})(?![\w-])/)?.[1] || t.match(/(?:youtube\.com\/|^)(@[^\s/?#&%\\]{3,100})/u)?.[1] || "";
}

function parseChannel(xml) {
  const feed = new DOMParser().parseFromString(xml, "application/xml").documentElement;
  const child = (node, tag) => [...node.children].find(n => n.tagName === tag)?.textContent.trim() || "";
  const videos = [...feed.children].filter(n => n.tagName === "entry")
    .map(e => ({id: child(e, "yt:videoId"), title: child(e, "title"), date: Date.parse(child(e, "published"))}))
    .filter(v => /^[\w-]{11}$/.test(v.id) && v.title);
  const id = child(feed, "yt:channelId");
  if (!/^UC[\w-]{22}$/.test(id)) throw Error("ไฟล์จาก YouTube ไม่ใช่ฟีดช่อง");
  return {id, name: child(feed, "title") || id, videos};
}

async function alertFetch(kind, body) {
  if (location.protocol === "file:") throw Error("แจ้งเตือนต้องเปิดโปรแกรมผ่าน Start Vesper.cmd");
  const response = await fetch("/api/alerts/" + kind, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify(body), signal: AbortSignal.timeout(20000)}).catch(() => null);
  if (!response?.ok) throw Error(response?.status === 404 ? "ไม่พบช่องนี้บน YouTube" : response?.status === 400 ? "ลิงก์ไม่ถูกต้อง" : "ดึงข้อมูลไม่ได้ ลองใหม่ภายหลัง");
  return response.text();
}

// ---- History ----

function pushAlert(alert) {
  const items = alertStore("items", []);
  if (items.some(a => a.key === alert.key)) return;
  alertSave("items", [{...alert, read: false}, ...items].slice(0, 200));
  alertBadge();
  if (typeof voiceLine === "function") voiceLine("ALERT · " + ALERT_SOURCES[alert.source] + " · " + alert.title, 8000);
}

function alertBadge() {
  const unread = alertStore("items", []).filter(a => !a.read).length;
  for (const id of ["railAlerts", "alerts"]) {
    const button = $(id);
    if (!button) continue;
    button.querySelector(".badge").textContent = unread > 99 ? "99+" : unread || "";
    button.setAttribute("aria-label", "Alerts · แจ้งเตือน" + (unread ? " · ยังไม่อ่าน " + unread + " รายการ" : ""));
  }
}

async function checkChannels() {
  for (const {id} of alertStore("channels", [])) {
    try {
      const feed = parseChannel(await alertFetch("youtube", {channel: id}));
      const channels = alertStore("channels", []), channel = channels.find(c => c.id === id);
      if (!channel) continue;  // removed while this one was loading
      for (const v of feed.videos.filter(v => !channel.seen.includes(v.id)).reverse())
        pushAlert({key: "yt:" + v.id, source: "youtube", title: v.title, detail: feed.name, at: Number.isFinite(v.date) ? v.date : Date.now(), url: "https://www.youtube.com/watch?v=" + v.id});
      Object.assign(channel, {id: feed.id, name: feed.name, seen: feed.videos.map(v => v.id)});
      alertSave("channels", channels);
    } catch {}
  }
}

async function checkCalendar() {
  const url = alertStore("calendar", "");
  if (!url) return [];
  const events = upcomingEvents(await alertFetch("calendar", {url}), Date.now(), 2 * DAY);
  alertSave("events", events);
  return events;
}

// Timed events alert 15 minutes ahead; all-day events once on their day. Missed starts stay quiet.
function calendarDue(now = Date.now()) {
  const time = new Intl.DateTimeFormat("th-TH", {weekday: "short", hour: "2-digit", minute: "2-digit"});
  for (const e of alertStore("events", []))
    if (e.allDay ? now >= e.start && now < e.start + DAY : e.start > now - 60000 && e.start - now <= ALERT_LEAD)
      pushAlert({key: "cal:" + e.uid + "@" + e.start, source: "calendar", title: e.title, detail: e.allDay ? "ทั้งวันนี้" : "เริ่ม " + time.format(e.start), at: now, url: "https://calendar.google.com/"});
}

function alertTick() {
  if (location.protocol === "file:") return;
  calendarDue();
  if (Date.now() - alertStore("polled", 0) < ALERT_POLL) return;
  alertSave("polled", Date.now());  // shared, so a second open window does not poll too
  checkChannels();
  checkCalendar().then(() => calendarDue(), () => {});
}

// ---- Alert center ----

function alertsCenter(tab = alertTab, note = "") {
  alertTab = tab;
  const items = alertStore("items", []), shown = items.filter(a => tab === "all" || a.source === tab);
  const unread = key => items.filter(a => (key === "all" || a.source === key) && !a.read).length;
  const tabs = segTabs("กรองตามแหล่ง", [["all", "ทั้งหมด"], ...Object.entries(ALERT_SOURCES)].map(([key, name]) => [key, name + (unread(key) ? " · " + unread(key) : "")]), tab, alertsCenter);
  const save = next => { alertSave("items", next); alertBadge(); alertsCenter(tab); };
  const list = el("ul", "alert-list"), when = new Intl.DateTimeFormat("th-TH", {dateStyle: "medium", timeStyle: "short"});
  for (const a of shown) {
    const row = el("li", a.read ? "" : "unread"), open = el("button", "alert-open"), head = el("span", "alert-head");
    open.type = "button";
    head.append(el("small", "chip " + a.source, ALERT_SOURCES[a.source]), ...(a.read ? [] : [el("small", "chip on", "ใหม่")]), el("small", "", when.format(a.at)));
    open.append(head, el("strong", "", a.title), el("small", "", a.detail));
    open.onclick = () => {
      alertSave("items", alertStore("items", []).map(x => x.key === a.key ? {...x, read: true} : x));
      alertBadge();
      if (a.source === "youtube") vesperView(a.url); else if (a.source === "incident") { incPing(); incidentCard(a.data); } else { $("dialog").close(); openLink(a.url).catch(e => message(e.message)); }
    };
    row.append(open);
    list.append(row);
  }
  const empty = el("p", "empty", items.length ? "ไม่มีแจ้งเตือนจาก " + ALERT_SOURCES[tab] : "ยังไม่มีแจ้งเตือน · เพิ่มช่อง YouTube หรือปฏิทินในส่วน \"แหล่งแจ้งเตือน\" ด้านล่าง");
  const readAll = action("ทำเครื่องหมายว่าอ่านแล้ว", () => save(items.map(a => tab === "all" || a.source === tab ? {...a, read: true} : a)));
  const clear = action("ลบที่อ่านแล้ว", () => save(items.filter(a => !a.read || (tab !== "all" && a.source !== tab))));

  const row = (...parts) => { const r = el("div", "input-row"); r.append(...parts); return r; };
  // Sources: followed channels and the calendar's secret address, both kept only on this machine.
  const status = el("p", "alert-note", note);
  status.setAttribute("role", "status");
  const channels = el("ul", "engine-list");
  for (const c of alertStore("channels", [])) {
    const row = el("li"), remove = action("เลิกติดตาม", () => { alertSave("channels", alertStore("channels", []).filter(x => x.id !== c.id)); alertsCenter(tab, "เลิกติดตาม " + c.name + " แล้ว"); });
    remove.setAttribute("aria-label", "เลิกติดตาม " + c.name);
    row.append(el("span", "", c.name), remove);
    channels.append(row);
  }
  const channel = field("", 300), follow = action("ติดตาม", async () => {
    const key = channelKey(channel.value);
    if (!key) { status.textContent = "วางลิงก์ช่อง เช่น https://www.youtube.com/@ชื่อช่อง"; channel.focus(); return; }
    status.textContent = "กำลังหาช่อง…";
    try {
      const feed = parseChannel(await alertFetch("youtube", {channel: key}));
      const list = alertStore("channels", []).filter(c => c.id !== feed.id && c.id !== key);
      alertSave("channels", [...list, {id: feed.id, name: feed.name, seen: feed.videos.map(v => v.id)}]);
      alertsCenter(tab, "ติดตาม " + feed.name + " แล้ว · คลิปใหม่ต่อจากนี้จะแจ้งเตือน");
    } catch (error) { status.textContent = error.message; }
  });
  channel.placeholder = "https://www.youtube.com/@ชื่อช่อง";
  const calendar = field(alertStore("calendar", ""), 2048), link = action(alertStore("calendar", "") ? "บันทึกปฏิทิน" : "เชื่อมปฏิทิน", async () => {
    const url = calendar.value.trim();
    if (!url) { alertSave("calendar", ""); alertSave("events", []); alertsCenter(tab, "เลิกเชื่อม Google Calendar แล้ว"); return; }
    alertSave("calendar", url);
    status.textContent = "กำลังอ่านปฏิทิน…";
    try {
      const events = await checkCalendar();
      calendarDue();
      alertsCenter(tab, "เชื่อม Google Calendar แล้ว · นัดใน 2 วันข้างหน้า " + events.filter(e => e.start >= Date.now()).length + " รายการ");
    } catch (error) { alertSave("calendar", ""); status.textContent = error.message + " · ใช้ \"ที่อยู่ลับในรูปแบบ iCal\" จากการตั้งค่าปฏิทิน"; }
  });
  calendar.type = "password";  // the secret address works like a password: anyone with it reads the calendar
  calendar.placeholder = "https://calendar.google.com/calendar/ical/…/basic.ics";
  dialog("แจ้งเตือน", tabs, ...(shown.length ? [list, foot(clear, readAll)] : [empty]),
    el("h4", "", "แหล่งแจ้งเตือน"), el("p", "alert-hint", "ตรวจคลิปใหม่ทุก 30 นาที · เตือนนัดก่อนเริ่ม 15 นาที · เก็บไว้ในเครื่องนี้เท่านั้น"),
    row(label("ติดตามช่อง YouTube", channel), follow), channels,
    row(label("Google Calendar · ที่อยู่ลับ iCal", calendar), link),
    row(el("p", "alert-hint", "เหตุด่วน: ข่าวอุบัติเหตุ อาชญากรรม ภัยพิบัติ แผ่นดินไหว และประกาศจับ · เช็กทุก 10 นาที"), action("ศูนย์เหตุด่วน", () => incidentBoard())), status);
}

if (typeof module !== "undefined") module.exports = {upcomingEvents, channelKey};
else {
  for (const id of ["railAlerts", "alerts"]) if ($(id)) $(id).onclick = () => alertsCenter();
  alertBadge();
  setTimeout(alertTick, 3000);
  setInterval(alertTick, 60000);
}
