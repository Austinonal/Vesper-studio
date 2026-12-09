const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
// 8×8 red PNG
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC","base64");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage({viewport:{width:1300,height:860},reducedMotion:"reduce"}),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route(/^https:\/\//,route=>route.abort());
  await p.goto(require("node:url").pathToFileURL(require("node:path").resolve(process.argv[2])).href);
  await p.click("#resumeProject");await p.locator(".card").first().waitFor();
  await p.evaluate(()=>{const d=localDay(),ev=(title,start,dur,fixed,date=d)=>({id:M.id(),title,date,start,dur,prio:3,fixed,energy:"hi",deadline:null,done:false,brk:false,ord:1});
    project().events=[ev("Standup",600,30,true),ev("Deep work",780,120,false),ev("Next week",600,30,true,E.addDays(d,7))];persist();tab("calendar");});
  await p.locator(".cal-cell.today > button").first().click();
  const page=p.locator("#dayPage");await page.waitFor();
  assert.equal(await p.locator(".day-clock .slot").count()+await p.locator(".day-more").count()>=1,true);
  assert.equal(await p.locator(".day-item").count(),2,"the day's plans are listed");
  assert.equal(await p.locator(".day-ring").count(),7);
  assert.equal(await p.locator(".day-ring[aria-current=date]").count(),1);
  await p.locator(".day-item",{hasText:"Deep work"}).click();
  await p.locator(".day-card h3",{hasText:"Deep work"}).waitFor();
  assert.match(await p.locator(".day-time").innerText(),/13:00–15:00/);
  assert.equal(await p.locator(".day-clock .slot.picked").count(),1,"the clock shows the afternoon with it picked");
  await p.locator(".day-photo input[type=file]").setInputFiles({name:"a.png",mimeType:"image/png",buffer:png});
  await p.locator(".day-photo img").waitFor();
  assert.match(await p.evaluate(()=>project().events.find(e=>e.title==="Deep work").photo),/^data:image\/jpeg;base64,/);
  assert.equal(await p.locator(".day-clock image").count(),1,"photo rides the band");
  await p.locator(".day-actions button",{hasText:"เสร็จแล้ว"}).click();
  assert.equal(await p.evaluate(()=>project().events.find(e=>e.title==="Deep work").done),true);
  // A backup with the photo still passes the restore check.
  await p.evaluate(()=>M.validate({version:1,project:JSON.parse(JSON.stringify(project())),files:[]}));
  // The 24-hour dial: both events on it, keys and drag turn it, the event under the marker opens.
  await p.locator(".day-head button",{hasText:"วงหมุน"}).click();
  const dial=p.locator(".day-dial");await dial.waitFor();
  assert.equal(await p.locator(".day-dial .slot").count(),2,"the dial holds the whole day");
  await p.click(".day-card-close");await p.locator(".day-item",{hasText:"Standup"}).click();
  assert.equal(await dial.getAttribute("aria-valuenow"),"615");assert.match(await p.locator(".day-dial-read").innerText(),/Standup/);
  await dial.focus();await p.keyboard.press("ArrowRight");assert.equal(await dial.getAttribute("aria-valuenow"),"630");
  const box=await dial.boundingBox();await p.mouse.move(box.x+box.width*.75,box.y+box.height*.35);await p.mouse.down();await p.mouse.move(box.x+box.width*.75,box.y+box.height*.6,{steps:6});await p.mouse.up();
  assert.ok(Number(await dial.getAttribute("aria-valuenow"))<630,"dragging clockwise turns back in time");
  await p.click(".day-card-close");await p.locator(".day-item",{hasText:"Deep work"}).click();await dial.focus();await p.keyboard.press("Enter");
  await p.locator(".day-card h3",{hasText:"Deep work"}).waitFor();
  assert.equal(await p.evaluate(()=>localStorage.getItem("vesper.dayMode")),"wheel","the view choice is remembered");
  await p.click(".day-step[aria-label='สัปดาห์ถัดไป']");
  assert.equal(await p.locator(".day-item").count(),1);assert.match(await p.locator(".day-item").innerText(),/Next week/);
  await p.click(".day-close");
  assert.ok(await page.isHidden(),"× returns to the month");assert.ok(await p.locator(".cal-grid").isVisible());
  await p.locator(".cal-cell.today > button").first().click();await page.waitFor();
  await p.keyboard.press("Escape");assert.ok(await page.isHidden(),"Escape closes too");
  assert.deepEqual(errors,[]);
  console.log("PASS dayview: day page from a calendar day, clock + list, event card, photo, done, backup check, week rings, 24-hour dial (keys, drag, Enter), × and Escape");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
