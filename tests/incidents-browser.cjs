// เหตุด่วน: polling raises alerts and the red ping, the card shows where and charts, the board lists news, quakes and wanted notices.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const now=Date.now(),rss=items=>`<?xml version="1.0"?><rss><channel>${items.map(([t,id,ago])=>`<item><title>${t}</title><link>https://news.google.com/rss/articles/${id}?oc=5</link><pubDate>${new Date(now-ago*60000).toUTCString()}</pubDate></item>`).join("")}</channel></rss>`;
const quake=(id,mag,lat,lon,ago)=>({id,properties:{mag,place:"place "+id,time:now-ago*60000,url:"https://earthquake.usgs.gov/earthquakes/eventpage/"+id,tsunami:0},geometry:{coordinates:[lon,lat,12]}});
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage({viewport:{width:1280,height:860}}),errors=[],opened=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route(/^https:/,r=>r.abort());
  await p.route("http://localhost/**",r=>{const u=new URL(r.request().url());if(u.pathname==="/api/open"){opened.push(r.request().postDataJSON().url);return r.fulfill({json:{opened:true}});}
   return u.pathname.startsWith("/api/")?r.fulfill({status:404}):r.fulfill({path:process.argv[2],contentType:"text/html"});});
  await p.route(/news\.google\.com\/rss\/search/,r=>r.fulfill({contentType:"application/xml",body:decodeURIComponent(r.request().url()).includes("ประกาศจับ")
    ?rss([["ตั้งรางวัลนำจับ 200,000 บาท มือยิงหนีไปเชียงราย - ไทยรัฐ","w1",60],["ช่วยตามหาเด็กหญิงหายตัวจากบ้าน - มติชน","w2",90]]):/%E0%B8%99%E0%B9%89%E0%B8%B3/.test(r.request().url())
    ?rss([["น้ำท่วมหนัก เชียงใหม่ ชาวบ้านอพยพ - Thai PBS","b1",20]]):rss([["ไฟไหม้โกดัง จ.เลย คนร้ายลอบวางเพลิง - ไทยรัฐ","a1",10],["รวบคนร้ายชิงทรัพย์ร้านทอง พัทยา - มติชน","a2",30]])}));
  await p.route(/earthquake\.usgs\.gov/,r=>r.fulfill({json:{features:[quake("near",5.2,20.5,97.0,5),quake("far",4.6,-30,-71,15)]}}));
  await p.route(/api\.fbi\.gov/,r=>r.fulfill({json:{items:[{uid:"w1",title:"JOHN DOE",url:"https://www.fbi.gov/wanted/w1",reward_text:"<p>The FBI is offering a reward of up to $100,000</p>",subjects:["Violent Crime"],description:"<p>Armed robbery</p>",field_offices:["newyork"],images:[]}]}}));
  await p.goto("http://localhost/");
  // The first look raises alerts for what is new: three headlines and the nearby quake, not the far small one.
  const ping=p.locator("#incidentPing");await ping.waitFor({timeout:15000});
  assert.equal(await ping.locator("b").innerText(),"4");
  await ping.click();await p.locator("#dialogTitle",{hasText:"แผ่นดินไหว"}).waitFor();
  const card=await p.locator("#dialogBody").innerText();assert.match(card,/M 5\.2/);assert.match(card,/ห่างกรุงเทพ/);assert.match(card,/20\.500, 97\.000/);
  assert.equal(await ping.locator("b").innerText(),"3","opening one marks it read");
  // Board → news → a card with the province, its coordinates and neighbours.
  await p.getByRole("button",{name:"ศูนย์เหตุด่วน"}).click();
  await p.getByRole("button",{name:/ไฟไหม้โกดัง/}).click();
  const news=await p.locator("#dialogBody").innerText();
  assert.match(await p.locator("#dialogTitle").innerText(),/ไฟไหม้/);assert.match(news,/เลย \(จากพาดหัว/);assert.match(news,/17\.49, 101\.72/);assert.match(news,/ไทยรัฐ/);
  assert.equal(await p.locator("#dialogBody .inc-map .hit").count(),1);
  await p.getByRole("button",{name:"อ่านข่าวเต็ม ↗"}).click();assert.equal(opened.at(-1),"https://news.google.com/rss/articles/a1?oc=5");
  // Quakes and wanted notices.
  await p.getByRole("button",{name:"ศูนย์เหตุด่วน"}).click();await p.getByRole("button",{name:"แผ่นดินไหว"}).click();
  assert.equal(await p.locator(".inc-list li").count(),2);assert.equal(await p.locator(".inc-list li.unread").count(),1,"only the nearby one is highlighted");
  await p.getByRole("button",{name:"ประกาศจับ · รางวัล"}).click();await p.locator(".wanted").waitFor();
  await p.locator(".inc-list li",{hasText:"ช่วยตามหา"}).waitFor();const wanted=await p.locator("#dialogBody").innerText();assert.match(wanted,/JOHN DOE/);
  assert.match(wanted,/ประกาศจับ · รางวัล 200,000 บาท · เชียงราย/);assert.match(wanted,/ช่วยตามหา · /);
  await p.getByRole("button",{name:/ตั้งรางวัลนำจับ/}).click();assert.equal(opened.at(-1),"https://news.google.com/rss/articles/w1?oc=5");assert.match(wanted,/\$100,000/);assert.match(wanted,/อย่าติดตามหรือเข้าไปเผชิญหน้าเอง/);
  // Turning incident alerts off sticks.
  await p.getByRole("button",{name:"ข่าวเหตุ"}).click();await p.getByRole("button",{name:/แจ้งเตือนเหตุด่วน: เปิด/}).click();
  assert.equal(await p.evaluate(()=>localStorage.getItem("vesper.incidents.off")),"1");
  await p.keyboard.press("Escape");
  // The news column has a เหตุด่วน tab after NewJeans; a headline opens its card.
  const tabs=await p.locator(".news-column button[id$=News]").evaluateAll(b=>b.map(x=>x.id).filter(id=>id!=="refreshNews"));assert.deepEqual(tabs.slice(-2),["newjeansNews","incidentNews"]);
  await p.click("#incidentNews");await p.locator("#stories a",{hasText:"น้ำท่วมหนัก"}).click();
  assert.match(await p.locator("#dialogTitle").innerText(),/ภัยพิบัติ/);assert.match(await p.locator("#dialogBody").innerText(),/เชียงใหม่/);
  await p.keyboard.press("Escape");
  // And the alert center has the source.
  await p.click("#railAlerts");assert.ok(await p.getByRole("button",{name:/^เหตุด่วน/}).count());
  assert.deepEqual(errors,[]);
  console.log("PASS incidents: poll → alerts + red ping, quake card, news card with province/coordinates/map, board news/quakes/wanted, alerts off, news tab, alert source");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
