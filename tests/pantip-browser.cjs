const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage(),opened=[];
  await p.route("http://localhost/**",r=>{const u=new URL(r.request().url());
    if(u.pathname==="/api/open"){opened.push(JSON.parse(r.request().postData()).url);return r.fulfill({status:204});}
    if(u.pathname.startsWith("/api/"))return r.fulfill({status:404});
    return r.fulfill({path:process.argv[2],contentType:"text/html"});});
  await p.route(/^https:/,r=>r.abort());
  p.on("dialog",d=>d.accept());
  await p.goto("http://localhost/");
  const rail=await p.locator(".home-rail button").allInnerTexts();
  assert.ok(rail.findIndex(t=>/Pantip/i.test(t))===rail.findIndex(t=>/Trace/i.test(t))+1,"Pantip sits below Trace");
  await p.click("#railPantip");
  assert.ok(await p.locator("#pantipPage").isVisible());assert.ok(!(await p.locator(".news-column").isVisible()),"full page, not a dialog");
  assert.equal(await p.locator("#dialog[open]").count(),0);
  const framed=()=>p.locator("#pantipView iframe").getAttribute("src");
  assert.ok(await p.locator("#pantipView").isHidden(),"no frame until something is opened");
  await p.fill("#pantipQuery","เที่ยว ญี่ปุ่น");await p.press("#pantipQuery","Enter");
  assert.ok(await p.locator("#pantipView").isVisible());assert.equal(await framed(),"https://pantip.com/search?q=%E0%B9%80%E0%B8%97%E0%B8%B5%E0%B9%88%E0%B8%A2%E0%B8%A7%20%E0%B8%8D%E0%B8%B5%E0%B9%88%E0%B8%9B%E0%B8%B8%E0%B9%88%E0%B8%99");
  await p.getByRole("button",{name:"เฉลิมไทย"}).click();assert.equal(await framed(),"https://pantip.com/forum/chalermthai");
  await p.getByRole("button",{name:"เปิดในเบราว์เซอร์ ↗"}).click();
  await p.fill("#pantipLink","https://example.com/topic/1");await p.getByRole("button",{name:"เก็บกระทู้"}).click();
  assert.match(await p.locator("#pantipNote").innerText(),/ลิงก์กระทู้ของพันทิป/);
  await p.fill("#pantipLink","https://pantip.com/topic/43123456?ref=x");await p.getByPlaceholder("ชื่อกระทู้").fill("รีวิวเที่ยวโอซาก้า");
  await p.locator(".pantip-add select").selectOption("blueplanet");await p.getByRole("button",{name:"เก็บกระทู้"}).click();
  await p.fill("#pantipLink","https://m.pantip.com/topic/43000001");await p.getByRole("button",{name:"เก็บกระทู้"}).click();
  assert.deepEqual(await p.locator(".pantip-list a").allInnerTexts(),["กระทู้ 43000001","รีวิวเที่ยวโอซาก้า"]);
  await p.fill("#pantipLink","https://pantip.com/topic/43000001");await p.getByRole("button",{name:"เก็บกระทู้"}).click();
  assert.match(await p.locator("#pantipNote").innerText(),/อยู่ในคลังแล้ว/);
  await p.getByRole("button",{name:"ถูกใจ รีวิวเที่ยวโอซาก้า"}).click();
  await p.locator(".seg-tabs button",{hasText:"ถูกใจ"}).click();assert.deepEqual(await p.locator(".pantip-list a").allInnerTexts(),["รีวิวเที่ยวโอซาก้า"]);
  await p.locator(".seg-tabs button",{hasText:"บลูแพลนเน็ต"}).click();assert.equal(await p.locator(".pantip-list li").count(),1);
  assert.equal(await framed(),"https://pantip.com/forum/chalermthai","liking and filtering keep the frame");
  await p.locator(".pantip-list a").click();assert.equal(await framed(),"https://pantip.com/topic/43123456");
  await p.getByRole("button",{name:"ปิดกรอบ"}).click();assert.ok(await p.locator("#pantipView").isHidden());
  await p.reload();await p.click("#railPantip");
  await p.getByRole("button",{name:"ลบ กระทู้ 43000001"}).click();assert.deepEqual(await p.locator(".pantip-list a").allInnerTexts(),["รีวิวเที่ยวโอซาก้า"]);
  assert.equal(await p.getByRole("button",{name:"เลิกถูกใจ รีวิวเที่ยวโอซาก้า"}).count(),1,"like persisted");
  await p.click("#railHome");assert.ok(await p.locator(".news-column").isVisible());assert.ok(!(await p.locator("#pantipPage").isVisible()));
  assert.deepEqual(opened,["https://pantip.com/forum/chalermthai"],"only the open-in-browser button leaves Vesper");
  await p.click("#railPantip");await p.evaluate(()=>openHome());
  assert.deepEqual(await p.evaluate(()=>[document.body.classList.contains("at-pantip"),!!$("homePrompt").offsetParent]),[false,true],"going Home from code closes Pantip");
  console.log("PASS pantip: rail order, full page, search, rooms and topics in the frame, open in browser, save/validate/dedupe, like, filters, delete, persistence, back home, Home from code");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
