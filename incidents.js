"use strict";
// เหตุด่วน: crime, accident and disaster headlines (Google News, Thai), earthquakes (USGS), floods, storms and other
// disasters (GDACS), and Thai wanted / missing-person news. New ones raise alerts, a red ping and a toast; each opens a card
// with where, a map and charts. News is placed at the province named in the headline (approximate); USGS and GDACS carry coordinates.
const INC_POLL = 5 * 60000, BANGKOK = [13.7563, 100.5018];
const INC_DIRECT = {
  inc0: "https://news.google.com/rss/search?q=" + encodeURIComponent("อุบัติเหตุ OR อาชญากรรม OR คนร้าย OR รวบตัว") + "&hl=th&gl=TH&ceid=TH:th",
  inc1: "https://news.google.com/rss/search?q=" + encodeURIComponent("ไฟไหม้ OR เพลิงไหม้ OR ระเบิด OR ตึกถล่ม OR น้ำท่วม OR แผ่นดินไหว OR ดินถล่ม OR พายุ") + "&hl=th&gl=TH&ceid=TH:th",
  quake: "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/4.5_week.geojson",
  inc2: "https://news.google.com/rss/search?q=" + encodeURIComponent("ประกาศจับ OR รางวัลนำจับ OR ประกาศตามตัว OR ช่วยตามหา OR ประกาศตามหา") + "&hl=th&gl=TH&ceid=TH:th",
  gdacs: "https://www.gdacs.org/xml/rss.xml"
};
// Province centres (lat, lon). Short names that are also everyday words need "จ." or "จังหวัด" in front.
const PROVINCES = Object.fromEntries("กรุงเทพมหานคร 13.75 100.50|กระบี่ 8.09 98.91|กาญจนบุรี 14.02 99.53|กาฬสินธุ์ 16.43 103.51|กำแพงเพชร 16.48 99.52|ขอนแก่น 16.44 102.83|จันทบุรี 12.61 102.10|ฉะเชิงเทรา 13.69 101.08|ชลบุรี 13.36 100.98|ชัยนาท 15.19 100.13|ชัยภูมิ 15.81 102.03|ชุมพร 10.49 99.18|เชียงราย 19.91 99.83|เชียงใหม่ 18.79 98.98|ตรัง 7.56 99.61|ตราด 12.24 102.52|ตาก 16.88 99.13|นครนายก 14.21 101.21|นครปฐม 13.82 100.06|นครพนม 17.41 104.78|นครราชสีมา 14.97 102.10|นครศรีธรรมราช 8.43 99.96|นครสวรรค์ 15.70 100.14|นนทบุรี 13.86 100.51|นราธิวาส 6.43 101.82|น่าน 18.78 100.78|บึงกาฬ 18.36 103.65|บุรีรัมย์ 14.99 103.10|ปทุมธานี 14.02 100.53|ประจวบคีรีขันธ์ 11.81 99.80|ปราจีนบุรี 14.05 101.37|ปัตตานี 6.87 101.25|พระนครศรีอยุธยา 14.35 100.57|พะเยา 19.17 99.90|พังงา 8.45 98.53|พัทลุง 7.62 100.08|พิจิตร 16.44 100.35|พิษณุโลก 16.82 100.26|เพชรบุรี 13.11 99.94|เพชรบูรณ์ 16.42 101.16|แพร่ 18.14 100.14|ภูเก็ต 7.88 98.39|มหาสารคาม 16.18 103.30|มุกดาหาร 16.54 104.72|แม่ฮ่องสอน 19.30 97.97|ยโสธร 15.79 104.15|ยะลา 6.54 101.28|ร้อยเอ็ด 16.05 103.65|ระนอง 9.96 98.64|ระยอง 12.68 101.28|ราชบุรี 13.54 99.82|ลพบุรี 14.80 100.65|ลำปาง 18.29 99.49|ลำพูน 18.58 99.01|เลย 17.49 101.72|ศรีสะเกษ 15.12 104.32|สกลนคร 17.16 104.15|สงขลา 7.19 100.60|สตูล 6.62 100.07|สมุทรปราการ 13.60 100.60|สมุทรสงคราม 13.41 100.00|สมุทรสาคร 13.55 100.27|สระแก้ว 13.82 102.07|สระบุรี 14.53 100.91|สิงห์บุรี 14.89 100.40|สุโขทัย 17.01 99.82|สุพรรณบุรี 14.47 100.12|สุราษฎร์ธานี 9.14 99.33|สุรินทร์ 14.88 103.49|หนองคาย 17.88 102.74|หนองบัวลำภู 17.20 102.44|อ่างทอง 14.59 100.45|อำนาจเจริญ 15.86 104.63|อุดรธานี 17.41 102.79|อุตรดิตถ์ 17.62 100.10|อุทัยธานี 15.38 100.02|อุบลราชธานี 15.24 104.85"
  .split("|").map(r => { const [n, a, b] = r.split(" "); return [n, [+a, +b]]; }));
const PROVINCE_ALIAS = {กรุงเทพ: "กรุงเทพมหานคร", กทม: "กรุงเทพมหานคร", อยุธยา: "พระนครศรีอยุธยา", โคราช: "นครราชสีมา", พัทยา: "ชลบุรี", หาดใหญ่: "สงขลา", นครศรีฯ: "นครศรีธรรมราช", สุราษฎร์: "สุราษฎร์ธานี", อุบลฯ: "อุบลราชธานี", ประจวบฯ: "ประจวบคีรีขันธ์"};
const PROVINCE_WORDS = new Set(["เลย", "แพร่", "ตาก", "น่าน", "ตรัง"]);
const PROVINCE_NEEDLES = [...Object.keys(PROVINCES).map(n => [n, n]), ...Object.entries(PROVINCE_ALIAS)].sort((a, b) => b[0].length - a[0].length);
function incProvince(text) {
  for (const [needle, name] of PROVINCE_NEEDLES) {
    const at = PROVINCE_WORDS.has(needle) ? text.search(new RegExp("(จ\\.|จังหวัด)\\s*" + needle)) : text.indexOf(needle);
    if (at >= 0) return name;
  }
  return "";
}
const INC_KINDS = [["quake", "แผ่นดินไหว", /แผ่นดินไหว|earthquake/i], ["disaster", "ภัยพิบัติ", /น้ำท่วม|ดินถล่ม|พายุ|น้ำป่า|สึนามิ|อุทกภัย|ไฟป่า|ภัยแล้ง/],
  ["fire", "ไฟไหม้ · ระเบิด · ถล่ม", /ไฟไหม้|เพลิงไหม้|ไฟลุก|ระเบิด|ตึกถล่ม|อาคารถล่ม/], ["accident", "อุบัติเหตุ", /อุบัติเหตุ|รถชน|ชนกัน|ชนท้าย|พุ่งชน|ประสานงา|รถคว่ำ|พลิกคว่ำ|ตกถนน|จมน้ำ/],
  ["crime", "อาชญากรรม · คดี", /ยิง|แทง|ฆ่า|ฆาตกรรม|ปล้น|ชิงทรัพย์|ลักทรัพย์|ขโมย|จับกุม|รวบ|ยาเสพติด|ยาบ้า|ฉ้อโกง|แก๊งคอล|หลอกลวง|ข่มขืน|ทำร้าย|คดี|หมายจับ|ผู้ต้องหา|คนร้าย/]];
const incKind = title => INC_KINDS.find(k => k[2].test(title)) || ["other", "เหตุอื่นๆ"];
function incKm([a, b], [c, d]) {  // great-circle distance
  const r = Math.PI / 180, h = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}
const incNear = (at, km) => Object.entries(PROVINCES).filter(([, p]) => incKm(at, p) <= km).sort((a, b) => incKm(at, a[1]) - incKm(at, b[1])).map(([n]) => n);
function parseQuakes(json) {
  return (JSON.parse(json).features || []).map(f => ({id: f.id, mag: +f.properties?.mag, place: String(f.properties?.place || ""), time: +f.properties?.time, url: f.properties?.url,
    tsunami: !!f.properties?.tsunami, lat: +f.geometry?.coordinates?.[1], lon: +f.geometry?.coordinates?.[0], depth: +f.geometry?.coordinates?.[2]}))
    .filter(q => q.id && Number.isFinite(q.mag) && Number.isFinite(q.lat) && Number.isFinite(q.lon) && Number.isFinite(q.time) && /^https:\/\/earthquake\.usgs\.gov\//.test(q.url || ""));
}
const quakeMatters = q => q.mag >= 6.5 || q.mag >= 4.5 && incKm(BANGKOK, [q.lat, q.lon]) <= 1500;
const incText = html => new DOMParser().parseFromString(String(html || ""), "text/html").body.textContent.replace(/\s+/g, " ").trim();
// GDACS (UN / EU disaster alerts). Earthquakes come from USGS, so EQ is left out here.
const HAZARDS = {FL: "อุทกภัย", TC: "พายุหมุนเขตร้อน", VO: "ภูเขาไฟ", DR: "ภัยแล้ง", WF: "ไฟป่า"}, LEVELS = {Green: "เขียว", Orange: "ส้ม", Red: "แดง"};
function parseHazards(xml) {
  const doc = new DOMParser().parseFromString(xml, "text/xml"), tag = (i, t) => i.getElementsByTagName(t)[0]?.textContent.trim() || "";
  return [...doc.getElementsByTagName("item")].map(i => ({type: tag(i, "gdacs:eventtype"), id: tag(i, "gdacs:eventid"), title: tag(i, "title"), level: tag(i, "gdacs:alertlevel"),
    country: tag(i, "gdacs:country"), what: incText(tag(i, "description")).slice(0, 600), time: Date.parse(tag(i, "pubDate")),
    lat: parseFloat(tag(i, "geo:lat")), lon: parseFloat(tag(i, "geo:long")), url: tag(i, "link").replace(/^http:/, "https:")}))
    .filter(h => HAZARDS[h.type] && h.id && LEVELS[h.level] && Number.isFinite(h.lat) && Number.isFinite(h.lon) && Number.isFinite(h.time) && /^https:\/\/www\.gdacs\.org\//.test(h.url));
}
const hazardMatters = h => h.level === "Red" || incKm(BANGKOK, [h.lat, h.lon]) <= 1500;
const hazardTitle = h => HAZARDS[h.type] + " · ระดับ" + LEVELS[h.level] + (h.country ? " · " + h.country : "");

// Thai wanted and missing notices only exist as news, so the tag and the reward are read from the headline.
const incWantedKind = t => /ประกาศจับ|หมายจับ|รางวัลนำจับ|ตามตัว|หลบหนี/.test(t) ? "ประกาศจับ" : /ตามหา|หายตัว|สูญหาย|พลัดหลง|หายออกจากบ้าน/.test(t) ? "ช่วยตามหา" : "ข่าวเกี่ยวข้อง";
const incReward = t => /รางวัล|สินบน/.test(t) && t.match(/(\d[\d,.]*)\s*(ล้าน|แสน|หมื่น)?\s*บาท/)?.[0].replace(/\s+/g, " ") || "";

async function incGet(name) {
  const local = location.hostname === "127.0.0.1" && location.port === "48731";
  const get = async url => { const r = await fetch(url, {credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(15000)}); if (!r.ok) throw Error("โหลดไม่ได้"); return r.text(); };
  return local ? get("/api/news/" + name) : location.protocol === "https:" ? get("news/" + name + ".xml").catch(() => get(INC_DIRECT[name])) : get(INC_DIRECT[name]);
}
const incOn = () => localStorage.getItem("vesper.incidents.off") !== "1";
async function incPoll(force) {
  const last = alertStore("incPolled", 0), since = last || Date.now() - 2 * 3600000;
  if (!force && Date.now() - last < INC_POLL) return;
  alertSave("incPolled", Date.now());
  const [n0, n1, qk, gd] = await Promise.allSettled([incGet("inc0"), incGet("inc1"), incGet("quake"), incGet("gdacs")]);
  const rows = [n0, n1].flatMap(r => { try { return r.status === "fulfilled" ? parseNews(r.value, "inc") : []; } catch { return []; } });
  if (rows.length) { rememberNews(rows, "inc"); storeNews("fetched", {...stored("fetched"), inc: Date.now()}); }
  let quakes = [];
  try { if (qk.status === "fulfilled") { quakes = parseQuakes(qk.value); alertSave("quakes", quakes); } } catch {}
  let hazards = [];
  try { if (gd.status === "fulfilled") { hazards = parseHazards(gd.value); alertSave("hazards", hazards); } } catch {}
  if (!incOn()) return;
  const fresh = [], push = a => { if (!alertStore("items", []).some(x => x.key === a.key)) { pushAlert(a); fresh.push(a); } };
  // Only what appeared since the last look, and at most five headlines at once, so the ping stays a signal.
  rows.filter(r => r.date > since).sort((a, b) => b.date - a.date).slice(0, 5).reverse().forEach(r =>
    push({key: "inc:" + r.url, source: "incident", title: r.title, detail: incKind(r.title)[1] + (incProvince(r.title) ? " · " + incProvince(r.title) : ""), at: r.date, url: r.url, data: {kind: "news", ...r, key: "inc"}}));
  quakes.filter(q => q.time > since && quakeMatters(q)).forEach(q =>
    push({key: "eq:" + q.id, source: "incident", title: "แผ่นดินไหว M" + q.mag.toFixed(1) + " · " + q.place, detail: "ห่างกรุงเทพ " + Math.round(incKm(BANGKOK, [q.lat, q.lon])).toLocaleString() + " กม.", at: q.time, url: q.url, data: {kind: "quake", ...q}}));
  hazards.filter(h => h.time > since && hazardMatters(h)).forEach(h =>
    push({key: "gd:" + h.type + h.id, source: "incident", title: hazardTitle(h), detail: "ห่างกรุงเทพ " + Math.round(incKm(BANGKOK, [h.lat, h.lon])).toLocaleString() + " กม.", at: h.time, url: h.url, data: {kind: "hazard", ...h}}));
  incPing();
  // Fire, blast or collapse goes first in the toast; then the newest.
  const urgent = a => a.data.kind === "news" && incKind(a.title)[0] === "fire";
  if (fresh.length) incToast(fresh.sort((a, b) => urgent(b) - urgent(a) || b.at - a.at)[0], fresh.length - 1);
}

// ---- The red ping ----
function incPing() {
  const unread = alertStore("items", []).filter(a => a.source === "incident" && !a.read);
  let ping = $("incidentPing");
  if (!ping) {
    ping = el("button", "inc-ping"); ping.id = "incidentPing"; ping.type = "button";
    ping.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 2 20h20zM12 10v4M12 17v.5"/></svg><b></b>';
    ping.onclick = () => { const a = alertStore("items", []).find(x => x.source === "incident" && !x.read); a ? openIncidentAlert(a) : incidentBoard(); };
    document.body.append(ping);
  }
  if (unread.length > +(ping.dataset.n || 0)) { ping.classList.remove("bump"); void ping.offsetWidth; ping.classList.add("bump"); }
  ping.dataset.n = unread.length;
  ping.hidden = !unread.length;
  ping.querySelector("b").textContent = unread.length > 9 ? "9+" : unread.length;
  ping.setAttribute("aria-label", "เหตุด่วนใหม่ " + unread.length + " รายการ · กดเพื่อดู");
}
function openIncidentAlert(a) {
  alertSave("items", alertStore("items", []).map(x => x.key === a.key ? {...x, read: true} : x));
  alertBadge(); incPing(); incidentCard(a.data);
}

// Kind, place and coordinates of any incident, for the toast and the card.
function incWhere(d) {
  if (d.kind === "quake") return {kind: "แผ่นดินไหว M" + d.mag.toFixed(1), place: d.place, at: [d.lat, d.lon]};
  if (d.kind === "hazard") return {kind: HAZARDS[d.type] + " · ระดับ" + LEVELS[d.level], place: d.country || "-", at: [d.lat, d.lon]};
  const province = incProvince(d.title);
  return {kind: incKind(d.title)[1], place: province || "ไม่ระบุจังหวัด", at: PROVINCES[province]};
}
// A popup for the newest incident: what, where (mini map), how far; it hides itself unless hovered or focused.
function incToast(a, more) {
  $("incidentToast")?.remove();
  const w = incWhere(a.data), toast = el("div", "inc-toast"), text = el("div"), close = el("button", "inc-x", "×");
  toast.id = "incidentToast"; toast.setAttribute("role", "status");
  close.type = "button"; close.setAttribute("aria-label", "ปิดการแจ้งเตือน");
  const where = [w.place, w.at && Math.round(incKm(BANGKOK, w.at)).toLocaleString() + " กม. จากกรุงเทพ", incAgo(a.at)].filter(Boolean).join(" · ");
  const open = action("ดูรายละเอียด", () => { hide(); openIncidentAlert(a); });
  text.append(el("span", "inc-chip", w.kind), el("strong", "", a.title), el("small", "", where), ...(more ? [el("small", "", "และอีก " + more + " เหตุ")] : []), open);
  toast.append(incMap(w.at, [], 0, a.data.kind === "news" ? TH_BOX : incBox(w.at)), text, close);
  document.body.append(toast);
  let timer;
  const hide = () => { clearTimeout(timer); toast.classList.add("out"); setTimeout(() => toast.remove(), 160); }, wait = () => { clearTimeout(timer); timer = setTimeout(hide, 9000); };
  close.onclick = hide;
  toast.onmouseenter = toast.onfocusin = () => clearTimeout(timer);
  toast.onmouseleave = toast.onfocusout = wait;
  wait();
}

// ---- Drawings ----
// A plain lat/lon plot (no map tiles): province dots, Bangkok, the place with rings, and other recent incidents.
function incMap(focus, others, ringKm, box) {
  const [s, n, w, e] = box, W = 300, H = Math.round(W * (n - s) / ((e - w) * Math.cos((n + s) / 2 * Math.PI / 180)));
  const x = lon => (lon - w) / (e - w) * W, y = lat => (n - lat) / (n - s) * H, pxKm = H / (n - s) / 111;
  const map = svg("svg", {viewBox: `0 0 ${W} ${H}`, class: "inc-map", role: "img", "aria-label": "แผนผังตำแหน่งเหตุ"});
  const step = (e - w) > 40 ? 10 : (e - w) > 15 ? 5 : 2.5;
  for (let v = Math.ceil(w / step) * step; v < e; v += step) map.append(svg("line", {x1: x(v), x2: x(v), y1: 0, y2: H, class: "grid"}));
  for (let v = Math.ceil(s / step) * step; v < n; v += step) map.append(svg("line", {x1: 0, x2: W, y1: y(v), y2: y(v), class: "grid"}));
  for (const [lat, lon] of Object.values(PROVINCES)) map.append(svg("circle", {cx: x(lon), cy: y(lat), r: 1.6, class: "prov"}));
  for (const [lat, lon] of others) map.append(svg("circle", {cx: x(lon), cy: y(lat), r: 3, class: "other"}));
  map.append(svg("rect", {x: x(BANGKOK[1]) - 3, y: y(BANGKOK[0]) - 3, width: 6, height: 6, class: "bkk"}));
  if (focus) {
    const [cx, cy] = [x(focus[1]), y(focus[0])];
    map.append(svg("circle", {cx, cy, r: Math.max(8, ringKm * pxKm), class: "area"}), svg("circle", {cx, cy, r: 10, class: "pulse"}), svg("circle", {cx, cy, r: 4, class: "hit"}));
  }
  return map;
}
function incBars(rows) {  // [label, value, hot] -> horizontal bars
  const box = el("div", "inc-bars"), max = Math.max(1, ...rows.map(r => r[1]));
  for (const [name, v, hot] of rows) {
    const bar = el("i"); bar.style.width = (v / max * 100) + "%";
    const r = el("div", hot ? "hot" : ""); r.append(el("span", "", name), el("span", "inc-track"), el("b", "", String(v))); r.children[1].append(bar); box.append(r);
  }
  return box;
}
const incFact = (k, v) => { const r = el("div"); r.append(el("dt", "", k), el("dd", "", v)); return r; };
const incAgo = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? "เมื่อสักครู่" : m < 60 ? m + " นาทีที่แล้ว" : incTime(t); };
const incTime = t => new Intl.DateTimeFormat("th-TH", {dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok"}).format(t);
const mapsLink = ([lat, lon]) => "https://www.google.com/maps/search/?api=1&query=" + lat.toFixed(4) + "," + lon.toFixed(4);
const TH_BOX = [5.4, 20.6, 97.2, 105.8];
function incBox(at) {  // the place and Bangkok, padded
  const pad = Math.max(4, incKm(BANGKOK, at) / 222);
  return [Math.min(at[0], BANGKOK[0]) - pad, Math.max(at[0], BANGKOK[0]) + pad, Math.min(at[1], BANGKOK[1]) - pad, Math.max(at[1], BANGKOK[1]) + pad];
}

// ---- The card ----
function incidentCard(d) {
  const facts = el("dl", "inc-facts"), body = el("div", "inc"), side = el("div", "inc-side"), links = el("div", "actions");
  if (d.kind === "quake") {
    const at = [d.lat, d.lon], km = incKm(BANGKOK, at), near = incNear(at, 300);
    const week = alertStore("quakes", []).filter(q => incKm(at, [q.lat, q.lon]) <= 1500);
    facts.append(incFact("ขนาด", "M " + d.mag.toFixed(1) + (d.tsunami ? " · มีประกาศเฝ้าระวังสึนามิ" : "")), incFact("เวลา", incTime(d.time)), incFact("ตำแหน่ง", d.place),
      incFact("พิกัด", d.lat.toFixed(3) + ", " + d.lon.toFixed(3) + " · ลึก " + Math.round(d.depth) + " กม."), incFact("ห่างกรุงเทพ", Math.round(km).toLocaleString() + " กม."),
      incFact("จังหวัดไทยในรัศมี 300 กม.", near.length ? near.join(" · ") : "ไม่มี"));
    side.append(el("h4", "", "แผ่นดินไหวรอบจุดนี้ 7 วัน (≤1,500 กม.)"), incBars(week.slice(0, 8).map(q => [incTime(q.time).replace(/ \d{4}/, ""), Math.round(q.mag * 10) / 10, q.id === d.id])));
    body.append(incMap(at, week.map(q => [q.lat, q.lon]), 300, incBox(at)), facts, side);
    links.append(action("เปิดแผนที่ ↗", () => openLink(mapsLink(at)).catch(e => message(e.message))), action("รายงาน USGS ↗", () => openLink(d.url).catch(e => message(e.message))));
    return incDialog("เหตุด่วน · แผ่นดินไหว", body, links);
  }
  if (d.kind === "hazard") {
    const at = [d.lat, d.lon], near = incNear(at, 300), all = alertStore("hazards", []);
    facts.append(incFact("ประเภท", HAZARDS[d.type]), incFact("ระดับเตือน", LEVELS[d.level] + " (GDACS)"), incFact("เวลา", incTime(d.time)), incFact("ประเทศ", d.country || "-"),
      incFact("พิกัด", d.lat.toFixed(3) + ", " + d.lon.toFixed(3)), incFact("ห่างกรุงเทพ", Math.round(incKm(BANGKOK, at)).toLocaleString() + " กม."),
      incFact("จังหวัดไทยในรัศมี 300 กม.", near.length ? near.join(" · ") : "ไม่มี"), ...(d.what ? [incFact("รายละเอียด", d.what)] : []));
    side.append(el("h4", "", "ภัยพิบัติที่ GDACS ติดตามอยู่ · แยกประเภท"), incBars(Object.entries(HAZARDS).map(([k, name]) => [name, all.filter(h => h.type === k).length, k === d.type])));
    body.append(incMap(at, all.filter(h => incKm(at, [h.lat, h.lon]) <= 1500).map(h => [h.lat, h.lon]), 150, incBox(at)), facts, side);
    links.append(action("เปิดแผนที่ ↗", () => openLink(mapsLink(at)).catch(e => message(e.message))), action("รายงาน GDACS ↗", () => openLink(d.url).catch(e => message(e.message))));
    return incDialog("เหตุด่วน · " + HAZARDS[d.type], body, links);
  }
  const [kind, kindName] = incKind(d.title), province = incProvince(d.title), at = PROVINCES[province], week = newsArchive().filter(r => r.key === "inc" && r.date > Date.now() - 7 * 864e5);
  const where = week.map(r => PROVINCES[incProvince(r.title)]).filter(Boolean), source = d.title.match(/ - ([^-]+)$/)?.[1] || "Google News";
  facts.append(incFact("ประเภท", kindName), incFact("เวลา", incTime(d.date)), incFact("แหล่ง", source),
    incFact("พื้นที่", province ? province + " (จากพาดหัว · ประมาณที่ตัวจังหวัด)" : "พาดหัวไม่ระบุจังหวัด"),
    ...(at ? [incFact("พิกัดโดยประมาณ", at.join(", ")), incFact("ห่างกรุงเทพ", Math.round(incKm(BANGKOK, at)).toLocaleString() + " กม."), incFact("จังหวัดใกล้เคียง ≤100 กม.", incNear(at, 100).filter(n => n !== province).join(" · ") || "-")] : []));
  const counts = INC_KINDS.map(([k, name]) => [name, week.filter(r => incKind(r.title)[0] === k).length, k === kind]);
  side.append(el("h4", "", "ข่าวเหตุ 7 วันที่ผ่านมา · แยกประเภท"), incBars(counts), el("p", "alert-hint", province ? "ใน" + province + " 7 วัน: " + week.filter(r => incProvince(r.title) === province).length + " ข่าว" : ""));
  body.append(incMap(at, where, 50, TH_BOX), facts, side);
  links.append(action("อ่านข่าวเต็ม ↗", () => openLink(d.url).catch(e => message(e.message))), ...(at ? [action("เปิดแผนที่ ↗", () => openLink(mapsLink(at)).catch(e => message(e.message)))] : []));
  incDialog("เหตุด่วน · " + kindName, body, links, el("p", "alert-hint", "รายละเอียดผู้เกี่ยวข้องและคดีอ่านจากข่าวต้นฉบับ · Trela แสดงแค่พาดหัวและตำแหน่งโดยประมาณ"));
}
function incDialog(title, body, links, ...more) {
  const board = action("ศูนย์เหตุด่วน", () => incidentBoard());
  links.prepend(board);
  for (const list of body.querySelectorAll(".inc-facts, .inc-bars")) [...list.children].forEach((c, i) => c.style.setProperty("--i", i));
  dialog(title, body, ...more, links);
}

// ---- The board: incident news, disasters, wanted notices ----
let incView = "news";
async function incidentBoard(view = incView) {
  incView = view;
  const tabs = segTabs("ศูนย์เหตุด่วน", [["news", "ข่าวเหตุ"], ["disaster", "ภัยพิบัติ"], ["wanted", "ประกาศจับ · รางวัล"]], view, incidentBoard), list = el("ul", "alert-list inc-list"), status = el("p", "alert-note");
  status.setAttribute("role", "status");
  const toggle = action(incOn() ? "แจ้งเตือนเหตุด่วน: เปิด" : "แจ้งเตือนเหตุด่วน: ปิด", () => { localStorage.setItem("vesper.incidents.off", incOn() ? "1" : "0"); incidentBoard(view); });
  toggle.setAttribute("aria-pressed", String(incOn()));
  const row = (title, detail, go, hot) => { const li = el("li", hot ? "unread" : ""), b = el("button", "alert-open"); b.type = "button"; b.append(el("strong", "", title), el("small", "", detail)); b.onclick = go; li.append(b); list.append(li); };
  if (view === "news") {
    const rows = newsArchive().filter(r => r.key === "inc").sort((a, b) => b.date - a.date).slice(0, 40);
    for (const r of rows) row(r.title, incKind(r.title)[1] + (incProvince(r.title) ? " · " + incProvince(r.title) : "") + " · " + incTime(r.date), () => incidentCard({kind: "news", ...r}));
    status.textContent = rows.length ? "" : "ยังไม่มีข่าวเหตุ · กดโหลดใหม่";
  } else if (view === "disaster") {
    const all = [...alertStore("quakes", []).map(q => ({kind: "quake", ...q, title: "แผ่นดินไหว M" + q.mag.toFixed(1) + " · " + q.place, hot: quakeMatters(q)})),
      ...alertStore("hazards", []).map(h => ({kind: "hazard", ...h, title: hazardTitle(h), hot: hazardMatters(h)}))].sort((a, b) => b.time - a.time);
    for (const d of all) row(d.title, incTime(d.time) + " · ห่างกรุงเทพ " + Math.round(incKm(BANGKOK, [d.lat, d.lon])).toLocaleString() + " กม.", () => incidentCard(d), d.hot);
    status.textContent = all.length ? "USGS (แผ่นดินไหว M4.5+ 7 วัน) · GDACS (น้ำท่วม พายุ ภูเขาไฟ ภัยแล้ง ไฟป่า) · ที่ไฮไลต์คือใกล้ไทยหรือระดับแดง" : "ยังไม่มีข้อมูล · กดโหลดใหม่";
  }
  const refresh = action("โหลดใหม่", async () => { status.textContent = "กำลังโหลด…"; await incPoll(true).catch(() => {}); incidentBoard(view); });
  if (view !== "wanted") return dialog("ศูนย์เหตุด่วน", el("div", "inc-board"), tabs, list, status, foot(toggle, refresh));
  const th = el("ul", "alert-list inc-list");
  status.textContent = "กำลังโหลดข่าว…";
  dialog("ศูนย์เหตุด่วน", el("div", "inc-board"), tabs,
    el("p", "inc-warn", "ถ้าเห็นบุคคลในประกาศ อย่าติดตามหรือเข้าไปเผชิญหน้าเอง ให้แจ้งตำรวจ 191 หรือช่องทางที่ประกาศระบุ"),
    el("h4", "", "ประกาศจับ · ช่วยตามหา · รางวัล (จากข่าวไทย)"), th, status);
  try {
    const rows = parseNews(await incGet("inc2"), "inc").sort((a, b) => b.date - a.date);
    status.textContent = rows.length ? "" : "ยังไม่มีข่าวประกาศ";
    for (const r of rows) {
      const li = el("li", incReward(r.title) ? "unread" : ""), b = el("button", "alert-open"), tags = [incWantedKind(r.title), incReward(r.title) && "รางวัล " + incReward(r.title), incProvince(r.title), incTime(r.date)];
      b.type = "button"; b.append(el("strong", "", r.title), el("small", "", tags.filter(Boolean).join(" · ")));
      b.onclick = () => openLink(r.url).catch(e => message(e.message));
      li.append(b); th.append(li);
    }
  } catch { status.textContent = "โหลดข่าวประกาศไม่ได้ · ต้องเปิดผ่าน Start Trela.cmd หรือลองใหม่ภายหลัง"; }
}

if (typeof module !== "undefined") module.exports = {incProvince, incKind, incWantedKind, incReward, incKm, parseQuakes, quakeMatters, hazardMatters, PROVINCES};
else {
  incPing();
  const tick = () => { if (location.protocol !== "file:") incPoll().catch(() => {}); };
  setTimeout(tick, 4000); setInterval(tick, 60000);
}
