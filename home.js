"use strict";
const sources={
  th:{feed:"https://www.matichon.co.th/region/feed",site:"https://www.matichon.co.th/region",name:"มติชน"},
  world:{feed:"https://feeds.bbci.co.uk/news/world/rss.xml",site:"https://www.bbc.com/news/world",name:"BBC News"},
  kr:{feed:"https://en.yna.co.kr/RSS/national.xml",site:"https://en.yna.co.kr/national/index",name:"Yonhap News Agency"},
  jp:{feed:"https://japantoday.com/feed",site:"https://japantoday.com/category/national",name:"Japan Today"}
};
const bundledNews={"th": {"at": 1796629890000, "rows": [{"title": "ชาวบ้าน เล่า นาทีกระสุนข้ามแดน เด็ก 14 ถูกลูกหลง ทหารลงตรวจ พบกระสุนตกใส่โรงเรียน-บ้านชาวบ้าน", "url": "https://www.matichon.co.th/region/news_6005707", "date": 1796629890000}, {"title": "เร่งสูบน้ำกู้ เรือบรรทุกก๊าซแอมโมเนียเกยหินโสโครกเกาะพะลวย", "url": "https://www.matichon.co.th/region/news_6005703", "date": 1796628807000}, {"title": "รถตู้พาแรงงานเมียนมาต่อพาสปอร์ต เบรกแตก เสียหลักพุ่งชนต้นไม้ ดับ 2 เจ็บ 12", "url": "https://www.matichon.co.th/region/news_6005678", "date": 1796626699000}, {"title": "ผู้ว่าฯตาก นำทีมมอบเงินช่วยเด็ก 14 ถูกลูกหลงสู้รบเมียนมา มอบรพ.-สสจ.ดูแลอย่างดี", "url": "https://www.matichon.co.th/region/news_6005604", "date": 1796624515000}, {"title": "เชียงรายเร่งหาแหล่งน้ำดิบใหม่ 2 พื้นที่ ทุ่มงบกว่า 1,910 ล้าน ย้ายระบบผลิตประปาหนีน้ำปนเปื้อน", "url": "https://www.matichon.co.th/region/news_6005560", "date": 1796622919000}]}, "world": {"at": 1796629317000, "rows": [{"title": "Eisenkot says he has formed a government to replace Netanyahu as Israeli PM", "url": "https://www.bbc.co.uk/news/articles/c6z9d0gqe2pno?at_medium=RSS&at_campaign=rss", "date": 1796607152000}, {"title": "Zelensky warns UK that Russia 'hates you'", "url": "https://www.bbc.co.uk/news/articles/crwy4j7yvw4do?at_medium=RSS&at_campaign=rss", "date": 1796629317000}, {"title": "Fighter jet downed near Hormuz was 'friendly fire' incident, US military says", "url": "https://www.bbc.co.uk/news/articles/cje39dnq1lplo?at_medium=RSS&at_campaign=rss", "date": 1796604321000}, {"title": "New 23-hour-a-day Wall Street trading kicks off in Asia", "url": "https://www.bbc.co.uk/news/articles/cm7025epy6n3o?at_medium=RSS&at_campaign=rss", "date": 1796617500000}, {"title": "New Yorkers march to honour immigrant chef killed in subway attack", "url": "https://www.bbc.co.uk/news/articles/cr782l5pwg94o?at_medium=RSS&at_campaign=rss", "date": 1796575533000}]}, "kr": {"at": 1796634883000, "rows": [{"url": "https://en.yna.co.kr/view/AEN20261207007851315", "title": "(LEAD) Lee says capital region alone cannot meet growing travel demand for S. Korea", "date": 1796634883000}, {"url": "https://en.yna.co.kr/view/AEN20261207009400315", "title": "New Army chief visits front-line unit to inspect military readiness", "date": 1796631750000}, {"url": "https://en.yna.co.kr/view/AEN20261207008300315", "title": "S. Korea seeks stronger Chinese efforts to curb illegal fishing in Yellow Sea", "date": 1796630912000}, {"url": "https://en.yna.co.kr/view/AEN20261207006900320", "title": "S. Korea issues guidelines to curb AI-aided cheating on public recruitment exams", "date": 1796630401000}, {"url": "https://en.yna.co.kr/view/AEN20261207008500315", "title": "Yonhap News Summary", "date": 1796630400000}]}, "jp": {"at": 1796629163000, "rows": [{"url": "https://japantoday.com/category/crime/Man-arrested-on-suspicion-of-murder-after-allegedly-drowning-74-year-old-father-in-bathtub", "title": "Man arrested on suspicion of murder after allegedly drowning 74-year-old father in bathtub", "date": 1796629163000}, {"url": "https://japantoday.com/category/national/china-coast-guard-expels-japanese-fishing-boat-from-disputed-waters-says-xinhua", "title": "China coast guard expels Japanese fishing boat from disputed waters, says Xinhua", "date": 1796628965000}, {"url": "https://japantoday.com/category/politics/u.s.-denied-japan-call-for-approval-to-boost-patriot-missile-output-report", "title": "U.S. denies Japan call for approval to boost Patriot missile output: report", "date": 1796628907000}, {"url": "https://japantoday.com/category/national/update2-christel-takigawa-defense-chief%27s-wife-injures-2-in-parking-lot-accident", "title": "Christel Takigawa, defense chief's wife, injures 2 in parking lot accident", "date": 1796594831000}, {"url": "https://japantoday.com/category/crime/u.s.-marine-arrested-in-okinawa-for-allegedly-driving-under-influence", "title": "U.S. Marine arrested in Okinawa for allegedly driving under influence", "date": 1796592308000}]}};
const newsTabs=[["thaiNews","th"],["worldNews","world"],["koreaNews","kr"],["japanNews","jp"]];
let category="th", generationNews=0, lastAttempt=0;
function stored(key){try{return JSON.parse(localStorage.getItem("vesper.news."+key));}catch{return null;}}
function storeNews(key,value){try{localStorage.setItem("vesper.news."+key,JSON.stringify(value));}catch{}}
function newsDate(date){return new Intl.DateTimeFormat("th-TH",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Bangkok"}).format(date);}
function safeStory(url,key){
  try{const u=new URL(url);if(u.protocol!=="https:")return false;
    if(key==="kr")return u.hostname==="en.yna.co.kr"&&u.pathname.startsWith("/view/");
    if(key==="jp")return u.hostname==="japantoday.com"&&/^\/category\//.test(u.pathname);
    return (key==="th"?u.hostname==="www.matichon.co.th"&&/^\/region\//.test(u.pathname):/^(www\.)?bbc\.(com|co\.uk)$/.test(u.hostname));}catch{return false;}
}
function parseNews(xml,key){
  const doc=new DOMParser().parseFromString(xml,"application/xml"),rows=[],seen=new Set();
  for(const item of doc.querySelectorAll("item,entry")){// RSS item or Atom entry
    const get=tag=>item.querySelector(tag)?.textContent.trim()||"";
    const url=(get("link")||item.querySelector("link")?.getAttribute("href")||"").replace(/^http:/,"https:"),title=get("title"),date=Date.parse(get("pubDate")||get("updated")||get("published")||get("date"));
    if(title&&Number.isFinite(date)&&safeStory(url,key)&&!seen.has(url)){rows.push({url,title,date});seen.add(url);}
  }
  if(!rows.length)throw Error("Empty feed");
  return rows.sort((a,b)=>b.date-a.date).slice(0,5);
}
function listNews(rows,key){
  $("stories").replaceChildren();
  for(const row of rows||[]){
    if(!safeStory(row.url,key)||!Number.isFinite(row.date))continue;
    const article=el("article"),link=el("a","",row.title);link.href=row.url;link.target="_blank";link.rel="noopener noreferrer";
    article.append(el("small","",sources[key].name+" · "+newsDate(row.date)),link);$("stories").append(article);
  }
}
async function refreshFeed(force=false){
  const key=category,s=sources[key],token=++generationNews,saved=stored(key),cached=saved||bundledNews[key];
  for(const [id,tabKey] of newsTabs)$(id).setAttribute("aria-pressed",String(key===tabKey));
  $("newsSource").href=s.site;$("newsSource").textContent="อ่านที่ "+s.name+" ↗";listNews(cached?.rows,key);
  lastAttempt=Date.now();
  if(!force&&saved&&Date.now()-cached.at<3600000){$("newsStatus").textContent="ดึงข่าวล่าสุด "+newsDate(cached.at);return;}
  $("newsStatus").textContent="กำลังโหลดพาดหัวข่าว…";
  try{
    const local=location.hostname==="127.0.0.1"&&location.port==="48731";
    const response=await fetch(local?"/api/news/"+key:s.feed,{credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)});
    if(!response.ok)throw Error("Feed unavailable");
    const rows=parseNews(await response.text(),key),at=Date.now();storeNews(key,{rows,at});
    if(token!==generationNews)return;listNews(rows,key);$("newsStatus").textContent="ดึงข่าวล่าสุด "+newsDate(at);
  }catch{if(token===generationNews)$("newsStatus").textContent=cached?"โหลดข่าวใหม่ไม่ได้ · แสดงชุดที่เก็บไว้ · "+newsDate(cached.at):"โหลดพาดหัวไม่ได้ · เปิดเว็บไซต์ข่าวด้านล่าง หรือใช้ Start Vesper.cmd";}
}
function openHome(){
  if(!state||!canLeave())return;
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
