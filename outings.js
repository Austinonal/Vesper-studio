const outings = [
  {
    kind: "นิทรรศการ", title: "Angels & Mara", venue: "หอศิลปวัฒนธรรมแห่งกรุงเทพมหานคร",
    description: "เริ่มชม Bangkok Art Biennale ที่หอศิลปกรุงเทพฯ แล้วฟังภัณฑารักษ์เล่าที่มาของธีมผ่านคลิปของผู้จัด",
    start: "2026-10-29", end: "2027-02-28",
    source: "https://www.bacc.or.th/en/events/96329", video: "9q3pTYfRPw0", post: "ฟังภัณฑารักษ์",
    photo: "b7BPvJzU0uU", caption: "ภาพปกคลิปพาชมหอศิลป์ · Walkzilla Journey"
  },
  {
    kind: "เทศกาล", title: "Bangkok Design Week 2027", venue: "หลายย่านในกรุงเทพฯ",
    description: "เทศกาลออกแบบครั้งที่ 10 ในธีม Design to Last เลือกย่านและตรวจวันจัดของแต่ละกิจกรรมในโปรแกรมก่อนออกเดินทาง",
    start: "2027-02-18", end: "2027-02-28",
    source: "https://www.bangkokdesignweek.com/en/bkkdw2027/program", video: "aR0LcxTycWI", post: "ดูคลิปประกาศงาน",
    photo: "aR0LcxTycWI", caption: "ภาพปกคลิปสรุปเทศกาลปี 2026 และประกาศปี 2027"
  },
  {
    kind: "เดินเที่ยวย่าน", title: "ตลาดน้อย–ทรงวาด", venue: "ริมเจ้าพระยา · กรุงเทพฯ",
    description: "เดินจากตรอกศาลเจ้าโรงเกือกไปตามย่านตึกแถวเก่า ชมสตรีตอาร์ตและวิถีช่างในตลาดน้อย คลิปเดินย่านช่วยให้เห็นบรรยากาศก่อนเลือกเส้นทาง",
    source: "https://www.am2026thailand.go.th/explore-bangkok/talat-noi-song-wat-street-art",
    video: "ZrDrwEtKYQY", post: "ดูคลิปเดินตลาดน้อย", photo: "ZrDrwEtKYQY", caption: "ภาพปกคลิปเดินชมย่านตลาดน้อย"
  }
];

function outingStatus(item, today) {
  if (!item.start) return "เที่ยวได้ตลอดปี";
  if (today > item.end) return "";
  return today < item.start ? "เร็ว ๆ นี้" : "อยู่ในช่วงจัดงาน";
}

function renderOutings() {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(new Date());
  const date = value => new Intl.DateTimeFormat("th-TH", {dateStyle: "medium", timeZone: "UTC"}).format(new Date(value));
  const link = (label, url) => {
    const a = el("a", "", label);
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    return a;
  };
  const list = $("outingList");
  list.replaceChildren();
  for (const item of outings) {
    const status = outingStatus(item, today);
    if (!status) continue;
    const video = "https://www.youtube.com/watch?v=";
    const card = el("article", "outing");
    const preview = link("", video + item.photo);
    const image = el("img");
    image.alt = item.caption;
    image.loading = "lazy";
    image.referrerPolicy = "no-referrer";
    image.onerror = () => image.remove();
    image.src = "https://i.ytimg.com/vi/" + item.photo + "/mqdefault.jpg";
    preview.append(image, el("small", "", item.caption));
    const body = el("div");
    body.append(el("small", "", item.kind + " · " + status), el("h3", "", item.title),
      el("strong", "", item.venue), el("p", "", item.description));
    if (item.start) body.append(el("p", "outing-date", date(item.start) + " – " + date(item.end)));
    const links = el("div", "outing-links");
    links.append(link(item.start ? "กำหนดการผู้จัด ↗" : "ดูเส้นทางเดิน ↗", item.source), link(item.post + " ↗", video + item.video));
    body.append(links);
    card.append(preview, body);
    list.append(card);
  }
}
