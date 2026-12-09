const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route(/^https:\/\//,route=>route.abort());
  await p.goto(require("node:url").pathToFileURL(require("node:path").resolve(process.argv[2])).href);
  const pick=p.locator("#moodCard .mood-pick button");
  await pick.nth(3).click();
  assert.equal(await pick.nth(3).getAttribute("aria-pressed"),"true");
  assert.equal(await p.locator("#moodCard .mood-chart .dot").count(),1,"today on the week chart");
  await pick.nth(3).click();assert.equal(await p.locator("#moodCard .mood-chart .dot").count(),0,"pressing again clears");
  await pick.nth(0).click();
  await p.click("#moodCard .mood-nav button[aria-label='สัปดาห์ก่อน']");
  assert.notEqual(await p.locator("#moodCard .mood-nav strong").innerText(),"สัปดาห์นี้");
  assert.ok(!(await p.locator("#moodCard .mood-nav button[aria-label='สัปดาห์ถัดไป']").isDisabled()));
  // Right-click opens the year wheel; turning it moves one week per arrow and drags settle on a week.
  await p.locator("#moodCard").click({button:"right"});
  await p.locator(".mood-year").waitFor();
  const angle=()=>p.locator(".mood-wheel").evaluate(n=>n.style.transform);
  const before=await angle();await p.keyboard.press("ArrowLeft");assert.notEqual(await angle(),before);
  const box=await p.locator(".mood-year").boundingBox();
  await p.mouse.move(box.x+box.width/2,box.y+100);await p.mouse.down();await p.mouse.move(box.x+box.width/2+260,box.y+100,{steps:6});await p.mouse.up();
  assert.match(await angle(),/rotate\(-?\d+(\.\d+)?deg\)/);
  const today=p.locator(".mood-dot.now");
  assert.match(await today.getAttribute("aria-label"),/แย่มาก/);
  await p.keyboard.press("ArrowRight");await p.keyboard.press("ArrowRight");await p.waitForTimeout(400);
  await today.click({force:true});
  await p.locator(".mood-ring").waitFor();
  await p.locator("#dialogBody .mood-pick button").nth(4).click();
  assert.match(await p.locator(".mood-ring small").innerText(),/ดีมาก/);
  assert.equal(await pick.nth(4).getAttribute("aria-pressed"),"true","the Home card follows");
  await p.locator("#dialogBody button",{hasText:"กลับไปทั้งปี"}).click();
  await p.locator("#dialogBody .mood-palette").click();
  assert.equal(JSON.parse(await p.evaluate(()=>localStorage.getItem("vesper.mood"))).palette,"mono");
  assert.equal(await p.locator("#moodCard .mood-pick i").first().evaluate(n=>getComputedStyle(n).backgroundColor),"rgb(0, 0, 0)","black to white");
  await p.reload();assert.equal(await p.locator("#moodCard .mood-pick button").nth(4).getAttribute("aria-pressed"),"true","kept after reload");
  assert.deepEqual(errors,[]);
  console.log("PASS mood: pick and clear today, week paging, right-click year wheel, turn by key and drag, edit a day, black-white palette, persistence");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
