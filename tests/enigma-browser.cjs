// Enigma page: tiles on Home, each opening its own page; Open-Meteo is mocked.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.TRELA_BROWSER});
 try{
  const p=await browser.newPage(),errors=[],weather=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route("http://localhost/**",r=>new URL(r.request().url()).pathname.startsWith("/api/")?r.fulfill({status:404}):r.fulfill({path:process.argv[2],contentType:"text/html"}));
  const temps=[],tempMock=r=>{const u=r.request().url();temps.push(u);const now=new Date().toISOString().slice(0,13);
   return r.fulfill({json:{latitude:18.8,longitude:99,current:{time:now+":15",temperature_2m:31.2,apparent_temperature:35.6,relative_humidity_2m:64,wind_speed_10m:9},hourly:{time:Array.from({length:30},(_,i)=>new Date(Date.parse(now+":00Z")+(i-3)*36e5).toISOString().slice(0,16)),temperature_2m:Array.from({length:30},(_,i)=>20+i)}}});};
  await p.route(/^https:/,r=>{const u=r.request().url();if(u.includes("apparent_temperature"))return tempMock(r);if(!u.startsWith("https://api.open-meteo.com/"))return r.abort();weather.push(u);
   const hour=new Date().toLocaleString("sv-SE",{timeZone:"Asia/Bangkok"}).slice(0,13).replace(" ","T"),start=Date.parse(hour+":00Z");
   const time=Array.from({length:48},(_,i)=>new Date(start+(i-2)*36e5).toISOString().slice(0,16));
   return r.fulfill({json:{current:{weather_code:65},hourly:{time,precipitation:time.map((_,i)=>i===2?9.5:i%5),precipitation_probability:time.map(()=>70)},daily:{time:["2026-12-10","2026-12-11"],weather_code:[65,1],precipitation_sum:[28.4,0],precipitation_probability_max:[90,10]}}});});
  await p.goto("http://localhost/");
  // Moon math: 2000-01-21 04:40 UTC was a full moon; 2000-02-05 13:03 UTC a new moon.
  assert.deepEqual(await p.evaluate(()=>[Math.round(moonLight(moonAge(Date.UTC(2000,0,21,4,40)))*100),Math.round(moonLight(moonAge(Date.UTC(2000,1,5,13,3)))*100),moonName(moonAge(Date.UTC(2000,0,26)))[0]]),[100,0,"Waning Gibbous"]);
  const rail=await p.locator(".home-rail button").allInnerTexts();
  assert.equal(rail.findIndex(t=>/Enigma/i.test(t)),rail.findIndex(t=>/Social/i.test(t))+1,"Enigma sits below Social");
  await p.click("#railEnigma");
  assert.ok(await p.locator("#enigmaPage").isVisible());assert.ok(!(await p.locator(".news-column").isVisible()),"full page, not a dialog");
  assert.equal(await p.locator(".enigma-tile").count(),5);
  await p.locator(".enigma-tile[data-room=temp] .temp-top b",{hasText:"TEMP BKK"}).waitFor();
  assert.match(await p.locator(".enigma-tile[data-room=temp]").innerText(),/31°[\s\S]*แตะเพื่อวัดตรงที่คุณอยู่/,"no permission prompt from the tile; Bangkok until location is allowed");
  assert.match(temps[0],/latitude=13\.76&longitude=100\.5/);
  assert.equal(await p.locator(".enigma-moons svg").count(),8);
  await p.locator(".enigma-tile[data-room=rain] .enigma-top b",{hasText:"Heavy Rain"}).waitFor();
  assert.equal(await p.locator(".enigma-tile[data-room=rain] .enigma-top strong").innerText(),"28 MM");
  assert.equal(await p.locator(".enigma-tile[data-room=rain] .enigma-bars i").count(),12);
  assert.equal(await p.locator(".enigma-tile[data-room=rain] .enigma-bars i").first().getAttribute("style"),"height: 100%;","the bar for now is the current hour");
  assert.match(await p.locator(".enigma-tile[data-room=spend]").innerText(),/฿ 0\.00[\s\S]*แตะเพื่อจดรายจ่าย/);

  await p.click(".enigma-tile[data-room=rain]");
  assert.equal(await p.locator("#enigmaTitle").innerText(),"ฝน");assert.equal(await p.locator(".enigma-tile").count(),0,"a page of its own");
  await p.locator(".enigma-week li").first().waitFor();assert.equal(await p.locator(".enigma-week li").count(),2);
  assert.equal(await p.locator(".enigma-room .enigma-bars i").count(),24);
  assert.equal(weather.length,1,"tile and page share one forecast");
  await p.getByRole("button",{name:"โหลดใหม่"}).click();await p.locator(".enigma-week li").first().waitFor();assert.equal(weather.length,2);
  await p.click(".enigma-back");assert.equal(await p.evaluate(()=>document.activeElement.dataset.room),"rain","focus returns to the tile");

  await p.click(".enigma-tile[data-room=spend]");
  await p.fill("#spendAmount","abc");await p.getByRole("button",{name:"จดรายจ่าย"}).click();assert.equal(await p.locator(".enigma-log li").count(),0);
  await p.fill("#spendAmount","0.1");await p.getByLabel("รายการ",{exact:true}).fill("ลูกอม");await p.getByRole("button",{name:"จดรายจ่าย"}).click();
  await p.fill("#spendAmount","1,234.2");await p.getByRole("button",{name:"จดรายจ่าย"}).click();
  await p.fill("#spendAmount","0.2");await p.getByLabel("รายการ",{exact:true}).fill("น้ำ");await p.getByRole("button",{name:"จดรายจ่าย"}).click();
  assert.equal(await p.locator(".enigma-total strong").innerText(),"฿ 1,234.50","satang, so 0.1 + 0.2 does not drift");
  assert.equal(await p.locator(".enigma-log li").count(),3);
  await p.getByRole("button",{name:"ลบ ลูกอม ฿0.10"}).click();assert.equal(await p.locator(".enigma-total strong").innerText(),"฿ 1,234.40");
  await p.reload();await p.click("#railEnigma");
  assert.equal(await p.locator(".enigma-tile[data-room=spend] .enigma-top b").innerText(),"฿ 1,234.40");
  assert.equal(await p.locator(".enigma-tile[data-room=spend] .enigma-top strong").innerText(),"+1,234.40");
  assert.equal(weather.length,2,"a fresh forecast is kept for 30 minutes");

  await p.click(".enigma-tile[data-room=moon]");assert.equal(await p.locator(".enigma-month li").count(),30);
  await p.getByRole("button",{name:"ถัดไป ›"}).click();await p.getByRole("button",{name:"ถัดไป ›"}).click();assert.equal(await p.locator(".enigma-month li").count(),30);assert.equal(await p.locator(".enigma-month li.now").count(),0,"later pages have no today");
  assert.match(await p.locator(".enigma-page h2, #enigmaPage h2").first().innerText(),/^30 คืน · /);await p.getByRole("button",{name:"กลับวันนี้"}).click();assert.equal(await p.locator(".enigma-month li.now").count(),1);
  await p.click("#railPantip");assert.ok(await p.locator("#enigmaPage").isHidden());assert.ok(await p.locator("#pantipPage").isVisible());
  await p.click("#railEnigma");assert.ok(await p.locator("#pantipPage").isHidden());assert.equal(await p.locator(".enigma-tile").count(),5,"opens on its tiles");
  const ctx=await browser.newContext({geolocation:{latitude:18.7883,longitude:98.9853},permissions:["geolocation"]}),q=await ctx.newPage();q.on("pageerror",e=>errors.push(e.message));
  await q.route("http://localhost/**",r=>new URL(r.request().url()).pathname.startsWith("/api/")?r.fulfill({status:404}):r.fulfill({path:process.argv[2],contentType:"text/html"}));
  await q.route(/^https:/,r=>r.request().url().includes("apparent_temperature")?tempMock(r):r.abort());
  await q.goto("http://localhost/");await q.click("#railEnigma");
  await q.locator(".enigma-tile[data-room=temp] .temp-top b",{hasText:"TEMP HERE"}).waitFor();
  assert.match(temps.at(-1),/latitude=18\.79&longitude=98\.99/,"coordinates rounded to ~1 km before they leave");
  assert.match(await q.locator(".enigma-tile[data-room=temp]").innerText(),/31°[\s\S]*ชื้น 64%[\s\S]*รู้สึกเหมือน 36°/);
  await q.click(".enigma-tile[data-room=temp]");await q.locator(".temp-hours li").first().waitFor();
  assert.equal(await q.locator(".temp-hours li").count(),12);assert.equal(await q.locator(".temp-hours li b").first().innerText(),"23°","starts at the current hour");
  await q.getByRole("button",{name:"°F"}).click();await q.locator(".temp-hero strong",{hasText:"88°"}).waitFor();
  await q.getByRole("button",{name:"กรุงเทพฯ"}).click();await q.locator(".temp-hero b",{hasText:"TEMP BKK"}).waitFor();assert.match(temps.at(-1),/latitude=13\.76/);
  assert.equal(await q.getByRole("button",{name:"กรุงเทพฯ"}).getAttribute("aria-pressed"),"true");await ctx.close();
  await p.click('[data-room="oshima"]');
  const map=p.frameLocator('iframe[title="Oshima Land"]');
  await map.locator("#list button").first().waitFor({timeout:6000});
  assert.equal(await map.locator("#list button").count(),109);
  assert.equal(await map.locator("#simulate,#audit,#example").count(),0);
  await map.locator("#openFilter").click();
  await map.locator("#withNote").check();
  await map.locator("#apply").click();
  assert.equal(await map.locator("#list button").count(),24);
  await map.locator("#clear").click();
  assert.equal(await map.locator("#list a").count(),109);
  await p.click(".enigma-back");
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.room),"oshima");
  assert.deepEqual(errors,[]);
  console.log("enigma browser test passed");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
