"use strict";
// Each tab merges several outlets; a story is kept only if its link is https on one of the tab's own hosts.
const sources={
  th:[{feed:"https://www.thairath.co.th/rss/news",site:"https://www.thairath.co.th/news",name:"ไทยรัฐ",host:/^www\.thairath\.co\.th$/},
    {feed:"https://www.matichon.co.th/region/feed",site:"https://www.matichon.co.th/region",name:"มติชน",host:/^www\.matichon\.co\.th$/,path:/^\/region\//}],
  world:[{feed:"https://feeds.bbci.co.uk/news/world/rss.xml",site:"https://www.bbc.com/news/world",name:"BBC News",host:/^(www\.)?bbc\.(com|co\.uk)$/},
    {feed:"https://www.theguardian.com/world/rss",site:"https://www.theguardian.com/world",name:"The Guardian",host:/^www\.theguardian\.com$/},
    {feed:"https://www.aljazeera.com/xml/rss/all.xml",site:"https://www.aljazeera.com/news/",name:"Al Jazeera",host:/^www\.aljazeera\.com$/},
    {feed:"https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en",site:"https://news.google.com/",name:"Google News",host:/^news\.google\.com$/,path:/^\/rss\/articles\//}],
  kr:[{feed:"https://en.yna.co.kr/RSS/national.xml",site:"https://en.yna.co.kr/national/index",name:"Yonhap",host:/^en\.yna\.co\.kr$/,path:/^\/view\//},
    {feed:"https://www.koreatimes.co.kr/www/rss/nation.xml",site:"https://www.koreatimes.co.kr",name:"The Korea Times",host:/^www\.koreatimes\.co\.kr$/},
    {feed:"https://world.kbs.co.kr/rss/rss_news.htm?lang=e",site:"https://world.kbs.co.kr/service/news_list.htm?lang=e",name:"KBS World",host:/^world\.kbs\.co\.kr$/}],
  jp:[{feed:"https://japantoday.com/feed",site:"https://japantoday.com/category/national",name:"Japan Today",host:/^japantoday\.com$/,path:/^\/category\//},
    {feed:"https://www.japantimes.co.jp/feed/",site:"https://www.japantimes.co.jp/news/",name:"The Japan Times",host:/^www\.japantimes\.co\.jp$/},
    {feed:"https://english.kyodonews.net/rss/all.xml",site:"https://english.kyodonews.net",name:"Kyodo News",host:/^english\.kyodonews\.net$/}],
  fin:[{feed:"https://www.cnbc.com/id/100003114/device/rss/rss.html",site:"https://www.cnbc.com/world-markets/",name:"CNBC",host:/^www\.cnbc\.com$/},
    {feed:"https://feeds.content.dowjones.io/public/rss/mw_topstories",site:"https://www.marketwatch.com",name:"MarketWatch",host:/^www\.marketwatch\.com$/},
    {feed:"https://finance.yahoo.com/news/rssindex",site:"https://finance.yahoo.com/news/",name:"Yahoo Finance",host:/^finance\.yahoo\.com$/},
    {feed:"https://www.theguardian.com/uk/business/rss",site:"https://www.theguardian.com/business",name:"The Guardian",host:/^www\.theguardian\.com$/},
    {feed:"https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en",site:"https://news.google.com/",name:"Google News",host:/^news\.google\.com$/,path:/^\/rss\/articles\//}],
  // Google News search gathers NewJeans stories from every outlet in English, Thai, Korean (뉴진스) and Japanese editions; links go through news.google.com.
  nj:[{feed:"https://news.google.com/rss/search?q=NewJeans&hl=en-US&gl=US&ceid=US:en",site:"https://news.google.com/search?q=NewJeans&hl=en-US",name:"Google News · EN",host:/^news\.google\.com$/,path:/^\/rss\/articles\//},
    {feed:"https://news.google.com/rss/search?q=NewJeans&hl=th&gl=TH&ceid=TH:th",site:"https://news.google.com/search?q=NewJeans&hl=th",name:"Google News · TH",host:/^news\.google\.com$/,path:/^\/rss\/articles\//},
    {feed:"https://news.google.com/rss/search?q=%EB%89%B4%EC%A7%84%EC%8A%A4&hl=ko&gl=KR&ceid=KR:ko",site:"https://news.google.com/search?q=%EB%89%B4%EC%A7%84%EC%8A%A4&hl=ko",name:"Google News · KR",host:/^news\.google\.com$/,path:/^\/rss\/articles\//},
    {feed:"https://news.google.com/rss/search?q=NewJeans&hl=ja&gl=JP&ceid=JP:ja",site:"https://news.google.com/search?q=NewJeans&hl=ja",name:"Google News · JP",host:/^news\.google\.com$/,path:/^\/rss\/articles\//}],
  // เหตุด่วน: Thai Google News searches for crime and accidents, then disasters; the feeds and the card live in incidents.js.
  inc:[{feed:"inc0",site:"https://news.google.com/search?q=%E0%B8%AD%E0%B8%B8%E0%B8%9A%E0%B8%B1%E0%B8%95%E0%B8%B4%E0%B9%80%E0%B8%AB%E0%B8%95%E0%B8%B8&hl=th",name:"Google News · เหตุ",host:/^news\.google\.com$/,path:/^\/rss\/articles\//},
    {feed:"inc1",site:"https://news.google.com/search?q=%E0%B8%A0%E0%B8%B1%E0%B8%A2%E0%B8%9E%E0%B8%B4%E0%B8%9A%E0%B8%B1%E0%B8%95%E0%B8%B4&hl=th",name:"Google News · ภัยพิบัติ",host:/^news\.google\.com$/,path:/^\/rss\/articles\//}]
};
const bundledNews={"th": {"at": 1796629890000, "rows": [{"title": "ชาวบ้าน เล่า นาทีกระสุนข้ามแดน เด็ก 14 ถูกลูกหลง ทหารลงตรวจ พบกระสุนตกใส่โรงเรียน-บ้านชาวบ้าน", "url": "https://www.matichon.co.th/region/news_6005707", "date": 1796629890000}, {"title": "เร่งสูบน้ำกู้ เรือบรรทุกก๊าซแอมโมเนียเกยหินโสโครกเกาะพะลวย", "url": "https://www.matichon.co.th/region/news_6005703", "date": 1796628807000}, {"title": "รถตู้พาแรงงานเมียนมาต่อพาสปอร์ต เบรกแตก เสียหลักพุ่งชนต้นไม้ ดับ 2 เจ็บ 12", "url": "https://www.matichon.co.th/region/news_6005678", "date": 1796626699000}, {"title": "ผู้ว่าฯตาก นำทีมมอบเงินช่วยเด็ก 14 ถูกลูกหลงสู้รบเมียนมา มอบรพ.-สสจ.ดูแลอย่างดี", "url": "https://www.matichon.co.th/region/news_6005604", "date": 1796624515000}, {"title": "เชียงรายเร่งหาแหล่งน้ำดิบใหม่ 2 พื้นที่ ทุ่มงบกว่า 1,910 ล้าน ย้ายระบบผลิตประปาหนีน้ำปนเปื้อน", "url": "https://www.matichon.co.th/region/news_6005560", "date": 1796622919000}]}, "world": {"at": 1796629317000, "rows": [{"title": "Eisenkot says he has formed a government to replace Netanyahu as Israeli PM", "url": "https://www.bbc.co.uk/news/articles/c6z9d0gqe2pno?at_medium=RSS&at_campaign=rss", "date": 1796607152000}, {"title": "Zelensky warns UK that Russia 'hates you'", "url": "https://www.bbc.co.uk/news/articles/crwy4j7yvw4do?at_medium=RSS&at_campaign=rss", "date": 1796629317000}, {"title": "Fighter jet downed near Hormuz was 'friendly fire' incident, US military says", "url": "https://www.bbc.co.uk/news/articles/cje39dnq1lplo?at_medium=RSS&at_campaign=rss", "date": 1796604321000}, {"title": "New 23-hour-a-day Wall Street trading kicks off in Asia", "url": "https://www.bbc.co.uk/news/articles/cm7025epy6n3o?at_medium=RSS&at_campaign=rss", "date": 1796617500000}, {"title": "New Yorkers march to honour immigrant chef killed in subway attack", "url": "https://www.bbc.co.uk/news/articles/cr782l5pwg94o?at_medium=RSS&at_campaign=rss", "date": 1796575533000}]}, "kr": {"at": 1796634883000, "rows": [{"url": "https://en.yna.co.kr/view/AEN20261207007851315", "title": "(LEAD) Lee says capital region alone cannot meet growing travel demand for S. Korea", "date": 1796634883000}, {"url": "https://en.yna.co.kr/view/AEN20261207009400315", "title": "New Army chief visits front-line unit to inspect military readiness", "date": 1796631750000}, {"url": "https://en.yna.co.kr/view/AEN20261207008300315", "title": "S. Korea seeks stronger Chinese efforts to curb illegal fishing in Yellow Sea", "date": 1796630912000}, {"url": "https://en.yna.co.kr/view/AEN20261207006900320", "title": "S. Korea issues guidelines to curb AI-aided cheating on public recruitment exams", "date": 1796630401000}, {"url": "https://en.yna.co.kr/view/AEN20261207008500315", "title": "Yonhap News Summary", "date": 1796630400000}]}, "jp": {"at": 1796629163000, "rows": [{"url": "https://japantoday.com/category/crime/Man-arrested-on-suspicion-of-murder-after-allegedly-drowning-74-year-old-father-in-bathtub", "title": "Man arrested on suspicion of murder after allegedly drowning 74-year-old father in bathtub", "date": 1796629163000}, {"url": "https://japantoday.com/category/national/china-coast-guard-expels-japanese-fishing-boat-from-disputed-waters-says-xinhua", "title": "China coast guard expels Japanese fishing boat from disputed waters, says Xinhua", "date": 1796628965000}, {"url": "https://japantoday.com/category/politics/u.s.-denied-japan-call-for-approval-to-boost-patriot-missile-output-report", "title": "U.S. denies Japan call for approval to boost Patriot missile output: report", "date": 1796628907000}, {"url": "https://japantoday.com/category/national/update2-christel-takigawa-defense-chief%27s-wife-injures-2-in-parking-lot-accident", "title": "Christel Takigawa, defense chief's wife, injures 2 in parking lot accident", "date": 1796594831000}, {"url": "https://japantoday.com/category/crime/u.s.-marine-arrested-in-okinawa-for-allegedly-driving-under-influence", "title": "U.S. Marine arrested in Okinawa for allegedly driving under influence", "date": 1796592308000}]}};
const newsTabs=[["thaiNews","th"],["worldNews","world"],["koreaNews","kr"],["japanNews","jp"],["financeNews","fin"],["newjeansNews","nj"],["incidentNews","inc"]];
const newsNames={th:"ไทย",world:"ต่างประเทศ",kr:"เกาหลีใต้",jp:"ญี่ปุ่น",fin:"การเงิน",nj:"NewJeans",inc:"เหตุด่วน"};
let category="th", generationNews=0, lastAttempt=0;
function stored(key){try{return JSON.parse(localStorage.getItem("vesper.news."+key));}catch{return null;}}
function storeNews(key,value){try{localStorage.setItem("vesper.news."+key,JSON.stringify(value));}catch{}}
function newsDate(date){return new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Bangkok"}).format(date);}
const newsDay=date=>new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bangkok"}).format(date);  // "2026-12-09", Bangkok calendar day
function storySource(url,key){
  try{const u=new URL(url);return u.protocol==="https:"&&sources[key].find(s=>s.host.test(u.hostname)&&(!s.path||s.path.test(u.pathname)));}catch{return undefined;}
}
function parseNews(xml,key){
  const doc=new DOMParser().parseFromString(xml,"application/xml"),rows=[],seen=new Set();
  for(const item of doc.querySelectorAll("item,entry")){// RSS item or Atom entry
    const get=tag=>item.querySelector(tag)?.textContent.trim()||"";
    const url=(get("link")||item.querySelector("link")?.getAttribute("href")||"").replace(/^http:/,"https:"),title=get("title"),date=Date.parse(get("pubDate")||get("updated")||get("published")||get("date"));
    if(title&&Number.isFinite(date)&&storySource(url,key)&&!seen.has(url)){rows.push({url,title,date});seen.add(url);}
  }
  if(!rows.length)throw Error("Empty feed");
  return rows;
}
// Every headline fetched is kept 14 days (liked ones for good) so a day can be read back from start to end.
function newsArchive(){return (stored("archive")||[]).filter(r=>r&&sources[r.key]&&storySource(r.url,r.key)&&Number.isFinite(r.date));}
function likedNews(){return (stored("liked")||[]).filter(r=>r&&sources[r.key]&&storySource(r.url,r.key)&&Number.isFinite(r.date));}
function rememberNews(rows,key){
  const all=new Map(newsArchive().map(r=>[r.url,r])),keep=Date.now()-14*864e5;
  for(const {url,title,date} of rows)all.set(url,{url,title,date,key});
  storeNews("archive",[...all.values()].filter(r=>r.date>=keep));
}
function toggleLike(row){
  const liked=likedNews(),i=liked.findIndex(r=>r.url===row.url);
  if(i<0)liked.unshift({url:row.url,title:row.title,date:row.date,key:row.key});else liked.splice(i,1);
  storeNews("liked",liked);
}
function storyRow(row,showDay,redraw){
  const article=el("article"),link=el("a","",row.title),meta=el("div","story-meta"),liked=likedNews().some(r=>r.url===row.url),like=el("button","like",liked?"♥":"♡");
  link.href=row.url;link.target="_blank";link.rel="noopener noreferrer";
  like.setAttribute("aria-pressed",String(liked));like.setAttribute("aria-label",(liked?"เลิกถูกใจ ":"ถูกใจ ")+row.title);
  like.onclick=()=>{toggleLike(row);redraw();};
  if(row.key==="inc")link.onclick=e=>{e.preventDefault();incidentCard({kind:"news",...row});};  // เหตุด่วน opens its card first
  const when=showDay?newsDate(row.date):new Intl.DateTimeFormat("th-TH",{timeStyle:"short",timeZone:"Asia/Bangkok"}).format(row.date);
  meta.append(el("small","",storySource(row.url,row.key).name.split(" · ")[0]+" · "+when),like);article.append(meta,link);return article;
}
// The column shows today's headlines for the tab (scroll for earlier ones); before any arrive today, the latest five.
function listNews(key){
  $("stories").classList.toggle("enter",$("stories").dataset.key!==key);$("stories").dataset.key=key;  // stagger only when the tab changes, not on a like
  const pool=newsArchive().filter(r=>r.key===key),rows=(pool.length?pool:(bundledNews[key]?.rows||[]).map(r=>({...r,key}))).filter(r=>storySource(r.url,key)&&Number.isFinite(r.date)).sort((a,b)=>b.date-a.date),today=rows.filter(r=>newsDay(r.date)===newsDay(Date.now()));
  const latest=today.length?today:rows.filter(r=>rows[0]&&newsDay(r.date)===newsDay(rows[0].date));  // no headline yet today: the newest day in full
  if(!latest.length){  // nothing fetched or bundled yet: offer the outlets themselves rather than a blank column
    const links=[...new Map(sources[key].map(s=>[s.name,s.site])).entries()].map(([name,site])=>{const a=el("a","","อ่านที่ "+name+" ↗");a.href=site;a.target="_blank";a.rel="noopener noreferrer";return a;});
    return $("stories").replaceChildren(el("p","story-empty","ยังไม่มีพาดหัวที่เก็บไว้ · เปิดอ่านจากสำนักข่าวโดยตรง"),...links.map(a=>{const r=el("article","story-site");r.append(a);return r;}));
  }
  $("stories").replaceChildren(...latest.map(r=>storyRow(r,!today.length,()=>listNews(key))));
}
async function refreshFeed(force=false){
  const key=category,list=sources[key],token=++generationNews,at=stored("fetched")?.[key];
  for(const [id,tabKey] of newsTabs)$(id).setAttribute("aria-pressed",String(key===tabKey));
  $("newsSource").href=list[0].site;$("newsSource").textContent="อ่านที่ "+list[0].name+" ↗";listNews(key);
  lastAttempt=Date.now();
  if(!force&&at&&Date.now()-at<3600000){$("newsStatus").textContent="ดึงข่าวล่าสุด "+newsDate(at);return;}
  $("newsStatus").textContent="กำลังโหลดพาดหัวข่าว…";
  const local=location.hostname==="127.0.0.1"&&location.port==="48731",hosted=!local&&location.protocol==="https:";
  const get=async url=>{const response=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});if(!response.ok)throw Error("Feed unavailable");return response.text();};
  // GitHub Pages: most outlets refuse cross-site reads, so the pages-news workflow copies each feed next to the page hourly.
  const results=await Promise.allSettled(list.map(async(s,i)=>parseNews(await(local?get("/api/news/"+key+i):hosted?get("news/"+key+i+".xml").catch(()=>get(INC_DIRECT[s.feed]||s.feed)):get(INC_DIRECT[s.feed]||s.feed)),key)));
  const rows=results.flatMap(r=>r.status==="fulfilled"?r.value:[]),missed=[...new Set(list.filter((s,i)=>results[i].status==="rejected").map(s=>s.name))],now=Date.now();
  if(rows.length){rememberNews(rows,key);storeNews("fetched",{...stored("fetched"),[key]:now});}
  if(token!==generationNews)return;
  listNews(key);
  const kept=newsArchive().some(r=>r.key===key)||bundledNews[key];
  $("newsStatus").textContent=rows.length?"ดึงข่าวล่าสุด "+newsDate(now)+(missed.length?" · โหลดไม่ได้: "+missed.join(", "):"")
    :kept?"โหลดข่าวใหม่ไม่ได้ · แสดงชุดที่เก็บไว้"+(at?" · "+newsDate(at):""):"โหลดพาดหัวไม่ได้ · เปิดเว็บไซต์ข่าวด้านล่าง หรือใช้ Start Vesper.cmd";
}
// Archive: liked stories, and any kept day of a tab read from its first headline to its last.
function newsArchiveDialog(view="liked",day){
  const tabs=segTabs("คลังข่าว",[["liked","♥ ถูกใจ"],...newsTabs.map(([,k])=>[k,newsNames[k]])],view,v=>newsArchiveDialog(v)),list=el("div","news-archive");
  const redraw=()=>newsArchiveDialog(view,day);
  if(view==="liked"){
    const liked=likedNews();
    list.append(...liked.map(r=>{const a=storyRow(r,true,redraw);a.querySelector("small").prepend(newsNames[r.key]+" · ");return a;}));
    return dialog("คลังข่าว",tabs,liked.length?list:el("p","empty","ยังไม่มีข่าวที่ถูกใจ · กด ♡ ที่ข่าวเพื่อเก็บไว้อ่านทีหลัง"));
  }
  const rows=newsArchive().filter(r=>r.key===view),days=[...new Set(rows.map(r=>newsDay(r.date)))].sort().reverse();
  day=days.includes(day)?day:days[0];
  if(!day)return dialog("คลังข่าว",tabs,el("p","empty","ยังไม่มีข่าว"+newsNames[view]+"ที่เก็บไว้ · Vesper เก็บพาดหัวทุกครั้งที่โหลดข่าว"));
  const pick=el("select");
  for(const d of days){const o=el("option","",new Intl.DateTimeFormat("th-TH",{dateStyle:"full",timeZone:"UTC"}).format(new Date(d+"T00:00:00Z")));o.value=d;o.selected=d===day;pick.append(o);}
  pick.onchange=()=>newsArchiveDialog(view,pick.value);
  const shown=rows.filter(r=>newsDay(r.date)===day).sort((a,b)=>a.date-b.date);
  list.append(...shown.map(r=>storyRow(r,false,redraw)));
  dialog("คลังข่าว",tabs,label("วัน · "+shown.length+" ข่าว เรียงจากเช้าถึงค่ำ",pick),list);
}
function openHome(){
  if(!state||!canLeave())return;
  if(typeof closePantip==="function")closePantip();if(typeof closeEnigma==="function")closeEnigma();  // home.js loads before pantip.js and enigma.js
  document.body.classList.add("at-home");$("homePage").hidden=false;
  $("resumeProject").querySelector("strong").textContent=project().name;
  $("projectPreview").replaceChildren(project().objects.some(o=>o.kind==="study")?plate():el("span","","รายการในโปรเจกต์ · "+project().objects.length));$("homeDate").textContent=new Intl.DateTimeFormat("th-TH",{dateStyle:"full",timeZone:"Asia/Bangkok"}).format(new Date());
  renderOutings();
  category=newsTabs.find(([,key])=>key===stored("choice"))?.[1]||"th";refreshFeed();
}
function enterStudio(){document.body.classList.remove("at-home");$("homePage").hidden=true;render();}
$("goHome").onclick=openHome;$("resumeProject").onclick=enterStudio;
$("quickNote").onclick=()=>{enterStudio();tab("canvas");newNote();};
$("quickCalendar").onclick=()=>{enterStudio();$("calendarTab").click();};
$("quickPDF").onclick=()=>{enterStudio();pdfReader();};
for(const [id,key] of newsTabs)$(id).onclick=()=>{category=key;storeNews("choice",key);refreshFeed();};
$("refreshNews").onclick=()=>refreshFeed(true);
$("newsArchive").onclick=()=>newsArchiveDialog();
function checkFeed(){if(!$("homePage").hidden&&!document.hidden&&Date.now()-lastAttempt>=3600000)openHome();}
setInterval(checkFeed,60000);document.addEventListener("visibilitychange",checkFeed);
$("railHome").onclick=()=>$("homePrompt").focus();
$("railWorkspaces").onclick=enterStudio;
$("railCalendar").onclick=$("quickCalendar").onclick;
$("railLibrary").onclick=()=>{enterStudio();tab("library");};
$("railTools").onclick=toolShelf;
$("homeMic").onclick=e=>voiceCommand(e.currentTarget);
$("homeCommand").onsubmit=e=>{
  e.preventDefault();const text=$("homePrompt").value.trim();
  if(routeCommand(text).length>1)return runCommand(text);
  const video=text.match(/^(?:ดู|เปิด|เล่น|ฟัง|หา|watch|play)?\s*(?:youtube|ยูทูป|ยูทูบ|คลิป|วิดีโอ|เพลง|vesper view)\s*(.*)$/iu);
  if(video)return vesperView(video[1]);
  const note=text.match(/^(?:สร้าง|จด|new)\s*(?:โน้ต|note)\s+(.+)$/iu);
  if(note){enterStudio();tab("canvas");return newNote(note[1]);}
  const tool=text.match(/^(?:เปิด|อ่าน|สร้าง|open|new)?\s*(pdf|ปฏิทิน|calendar|โน้ต|note)\s*$/iu)?.[1].toLowerCase();
  if(tool)return $({pdf:"quickPDF",ปฏิทิน:"quickCalendar",calendar:"quickCalendar",โน้ต:"quickNote",note:"quickNote"}[tool]).click();
  runCommand(text);
};
