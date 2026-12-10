// Trace end to end, served over http as by the launcher with the username stream and /api/open mocked:
// streamed Sherlock results, progress, open and save as note; photo GPS read in the page from test fixtures.
const assert=require("node:assert/strict"),path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const opened=[];
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
  try{
    const p=await browser.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.route("http://localhost/**",route=>{
      const r=route.request(),url=new URL(r.url());
      if(url.pathname==="/api/trace/username"){
        assert.deepEqual(r.postDataJSON(),{username:"jo.doe"});
        const rows=[{total:4},{site:"Reddit",url:"https://www.reddit.com/user/jo.doe",status:"found"},{site:"Bad",url:"javascript:alert(1)",status:"found"},
          {site:"Vimeo",url:"https://vimeo.com/jo.doe",status:"absent"},{site:"GitHub",url:"https://www.github.com/jo.doe",status:"found"}];
        return route.fulfill({body:rows.map(row=>JSON.stringify(row)).join("\n")+"\n",contentType:"application/x-ndjson"});
      }
      if(url.pathname==="/api/open"){opened.push(r.postDataJSON().url);return route.fulfill({json:{opened:true}});}
      if(url.pathname.startsWith("/api/"))return route.fulfill({status:404});
      return route.fulfill({path:process.argv[2],contentType:"text/html"});
    });
    await p.route(/^https:/,route=>route.abort());
    await p.goto("http://localhost/");
    // Trace sits after Vesper View; Pantip comes next, then Alerts.
    assert.deepEqual(await p.$$eval(".home-rail button",b=>b.map(x=>x.id).slice(-6)),["quickView","railTrace","railPantip","railEnigma","railAlerts","railSettings"]);
    await p.click("#railTrace");
    await p.getByLabel("ชื่อผู้ใช้ที่จะตามหา").fill("bad name");await p.getByRole("button",{name:"ค้นหา"}).click();
    assert.match(await p.locator("#traceLine").innerText(),/ใช้ได้เฉพาะ/);
    assert.equal(await p.getByLabel("ชื่อผู้ใช้ที่จะตามหา").inputValue(),"bad name");
    await p.getByLabel("ชื่อผู้ใช้ที่จะตามหา").fill("@jo.doe");await p.getByRole("button",{name:"ค้นหา"}).click();
    await p.locator("#traceLine",{hasText:"DONE"}).waitFor();
    assert.equal(await p.locator("#traceLine").innerText(),"> DONE · พบ 2 จาก 4 เว็บ");
    assert.deepEqual(await p.locator("#traceFound li span").allInnerTexts(),["GitHub","Reddit"]);
    assert.equal(await p.locator("#traceGo").innerText(),"ค้นหา");
    await p.getByRole("button",{name:"เปิด Reddit"}).click();
    await p.waitForFunction(()=>true);await p.waitForTimeout(150);
    assert.deepEqual(opened,["https://www.reddit.com/user/jo.doe"]);
    assert.match(await p.locator("#voiceStatus").innerText(),/TRACE · jo.doe · พบ 2 เว็บ/);
    await p.getByRole("button",{name:"บันทึกเป็นโน้ต"}).click();
    await p.locator(".card.note",{hasText:"Trace · jo.doe"}).waitFor();
    // Photo: GPS from EXIF, read in the page; a photo without GPS points to reverse search.
    await p.click("#trace");await p.getByRole("button",{name:"ภาพ → สถานที่"}).click();
    await p.setInputFiles("#dialogBody input[type=file]",path.join(__dirname,"fixtures","gps.jpg"));
    await p.locator(".trace-photo dd",{hasText:"13.736806, 100.492778"}).waitFor();
    assert.match(await p.locator(".trace-photo dl").innerText(),/Vesper Test Cam/);
    await p.getByRole("button",{name:"เปิดใน Google Maps"}).click();await p.waitForTimeout(150);
    assert.equal(opened.at(-1),"https://www.google.com/maps?q=13.736806,100.492778");
    await p.setInputFiles("#dialogBody input[type=file]",path.join(__dirname,"fixtures","plain.jpg"));
    await p.locator(".trace-photo dd",{hasText:"ไม่มีในภาพนี้"}).waitFor();
    assert.equal(await p.getByRole("button",{name:"เปิดใน Google Maps"}).count(),0);
    await p.getByRole("button",{name:"TinEye"}).click();await p.waitForTimeout(150);
    assert.equal(opened.at(-1),"https://tineye.com/");
    assert.deepEqual(errors,[]);
    console.log("PASS trace: username stream, progress, open, save note; photo GPS, no GPS, reverse search");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
