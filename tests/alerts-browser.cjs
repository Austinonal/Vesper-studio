// Alerts end to end, served over http as by the launcher with the YouTube feed, iCal and /api/open mocked:
// follow a channel, new video -> alert, link a calendar, event soon -> alert, filter by source, read, persist.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const videos=[["aaaaaaaaaaa","Old clip"]],asked=[],opened=[];
const feed=()=>`<?xml version="1.0"?><feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom"><yt:channelId>UC${"v".repeat(22)}</yt:channelId><title>Vesper Channel</title>`+
  videos.map(([id,title])=>`<entry><yt:videoId>${id}</yt:videoId><title>${title}</title><published>2026-12-09T08:00:00+00:00</published></entry>`).join("")+"</feed>";
const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,"").slice(0,15)+"Z";
const ical=()=>["BEGIN:VCALENDAR","BEGIN:VEVENT","UID:soon","SUMMARY:ประชุมทีม","DTSTART:"+stamp(Date.now()+10*60000),"END:VEVENT",
  "BEGIN:VEVENT","UID:later","SUMMARY:Dentist","DTSTART:"+stamp(Date.now()+5*3600000),"END:VEVENT","END:VCALENDAR"].join("\r\n");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
  try{
    const context=await browser.newContext(),p=await context.newPage(),errors=[];
    p.on("pageerror",e=>errors.push(e.message));
    await p.route("http://localhost/**",route=>{
      const r=route.request(),url=new URL(r.url());
      if(url.pathname==="/api/alerts/youtube"){const {channel}=r.postDataJSON();asked.push(channel);return channel==="@nobody"?route.fulfill({status:404}):route.fulfill({body:feed(),contentType:"application/xml"});}
      if(url.pathname==="/api/alerts/calendar"){assert.match(r.postDataJSON().url,/^https:\/\/calendar\.google\.com\/calendar\/ical\//);return route.fulfill({body:ical(),contentType:"text/calendar"});}
      if(url.pathname==="/api/open"){opened.push(r.postDataJSON().url);return route.fulfill({json:{opened:true}});}
      if(url.pathname.startsWith("/api/"))return route.fulfill({status:404});
      return route.fulfill({path:process.argv[2],contentType:"text/html"});
    });
    await p.route(/^https:/,route=>route.abort());
    await p.goto("http://localhost/");
    const badge=()=>p.locator("#railAlerts .badge").innerText();
    await p.click("#railAlerts");
    assert.match(await p.locator("#dialogBody").innerText(),/ยังไม่มีแจ้งเตือน/);
    // Follow: a link becomes its @handle; unknown channels say so.
    await p.getByLabel(/ช่อง YouTube/).fill("https://www.youtube.com/@nobody");await p.getByRole("button",{name:"ติดตาม",exact:true}).click();
    await p.locator(".alert-note",{hasText:"ไม่พบช่องนี้บน YouTube"}).waitFor();
    await p.getByLabel(/ช่อง YouTube/).fill("https://www.youtube.com/@vesper/videos");await p.getByRole("button",{name:"ติดตาม",exact:true}).click();
    await p.locator(".alert-note",{hasText:"ติดตาม Vesper Channel แล้ว"}).waitFor();
    assert.deepEqual(asked,["@nobody","@vesper"]);
    assert.equal(await badge(),"",'following a channel does not alert its existing videos');
    // A new upload alerts once, in the HUD line and the badge; later polls use the channel id.
    videos.unshift(["bbbbbbbbbbb","New clip"]);
    await p.evaluate(()=>checkChannels());await p.evaluate(()=>checkChannels());
    assert.equal(asked.at(-1),"UC"+"v".repeat(22));
    assert.equal(await badge(),"1");
    assert.match(await p.locator("#voiceStatus").innerText(),/^> ALERT · YouTube · New clip/);
    assert.equal(await p.getAttribute("#railAlerts","aria-label"),"Alerts · แจ้งเตือน · ยังไม่อ่าน 1 รายการ");
    // Calendar: the event 10 minutes away alerts now; the one in 5 hours waits.
    await p.click("#closeDialog");await p.click("#railAlerts");
    await p.getByLabel(/Google Calendar/).fill("https://calendar.google.com/calendar/ical/me%40gmail.com/private-abc/basic.ics");
    await p.getByRole("button",{name:"เชื่อมปฏิทิน"}).click();
    await p.locator(".alert-note",{hasText:"นัดใน 2 วันข้างหน้า 2 รายการ"}).waitFor();
    assert.equal(await badge(),"2");
    assert.deepEqual(await p.locator(".seg-tabs button").allTextContents(),["ทั้งหมด · 2","YouTube · 1","Google Calendar · 1","เหตุด่วน"]);
    assert.deepEqual(await p.locator(".alert-list strong").allInnerTexts(),["ประชุมทีม","New clip"]);
    // Filter by source, mark that tab read, open the other alert.
    await p.getByRole("button",{name:"YouTube · 1"}).click();
    assert.equal(await p.getAttribute(".seg-tabs button:nth-child(2)","aria-pressed"),"true");
    assert.deepEqual(await p.locator(".alert-list strong").allInnerTexts(),["New clip"]);
    await p.getByRole("button",{name:"ทำเครื่องหมายว่าอ่านแล้ว"}).click();
    assert.equal(await badge(),"1");assert.equal(await p.locator(".alert-list li.unread").count(),0);
    await p.getByRole("button",{name:"ทั้งหมด · 1"}).click();
    await p.locator(".alert-open",{hasText:"ประชุมทีม"}).click();
    await p.waitForFunction(()=>!document.querySelector("#dialog").open);
    assert.deepEqual(opened,["https://calendar.google.com/"]);assert.equal(await badge(),"");
    // History and sources survive a reload; a repeat check does not alert twice.
    await p.reload();await p.evaluate(()=>{calendarDue();return checkChannels();});
    await p.click("#railAlerts");
    assert.equal(await p.locator(".alert-list li").count(),2);assert.equal(await badge(),"");
    assert.match(await p.locator("#dialogBody .engine-list").innerText(),/Vesper Channel/);
    await p.getByRole("button",{name:"ลบที่อ่านแล้ว"}).click();
    assert.match(await p.locator("#dialogBody").innerText(),/ยังไม่มีแจ้งเตือน/);
    assert.deepEqual(errors,[]);
    console.log("PASS alerts: follow channel, new video alert, calendar alert, source tabs, read/clear, persistence");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
