const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage({viewport:{width:1300,height:860},reducedMotion:"reduce"}),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route(/^https:\/\//,route=>route.abort());
  await p.goto(require("node:url").pathToFileURL(require("node:path").resolve(process.argv[2])).href);
  await p.locator("#homePage").waitFor();
  const open=async()=>{await p.mouse.click(650,120,{button:"right"});await p.locator(".radial").waitFor();};
  await open();
  assert.equal(await p.locator(".radial [role=menuitem]").count(),11,"one slice per rail feature");
  await p.keyboard.press("Escape");assert.equal(await p.locator(".radial").count(),0);
  // Text fields keep the browser's own menu.
  await p.locator("#homePrompt").click({button:"right"});assert.equal(await p.locator(".radial").count(),0);await p.keyboard.press("Escape");
  await open();for(let i=0;i<3;i++)await p.keyboard.press("ArrowRight");
  assert.match(await p.locator(".radial-center b").innerText(),/Calendar/i);
  await p.keyboard.press("Enter");await p.locator("#calendar").waitFor();
  // Trace floats: non-modal, so the page behind still works.
  await open();const trace=await p.locator("#radial-railTrace").getAttribute("aria-label");assert.match(trace,/เปิดซ้อนได้/);
  const n=await p.locator(".radial [role=menuitem]").evaluateAll(gs=>gs.findIndex(g=>g.id==="radial-railTrace"));
  for(let i=0;i<=n;i++)await p.keyboard.press("ArrowRight");
  await p.keyboard.press("Shift+Enter");
  assert.deepEqual(await p.evaluate(()=>[$("dialog").open,$("dialog").matches(":modal"),$("dialog").classList.contains("floating"),$("dialogTitle").textContent]),[true,false,true,"Trace · สืบเบาะแส"]);
  await p.click("#canvasTab");assert.ok(await p.locator("#board").isVisible(),"the page behind is usable");
  await p.locator("#dialog .seg-tabs button").nth(1).click();
  assert.equal(await p.evaluate(()=>$("dialog").classList.contains("floating")),true,"switching Trace tabs keeps it floating");
  // Another window takes over as a normal dialog.
  await p.evaluate(()=>toolShelf());
  assert.deepEqual(await p.evaluate(()=>[$("dialog").matches(":modal"),$("dialog").classList.contains("floating")]),[true,false]);
  assert.deepEqual(errors,[]);
  console.log("PASS radial: right-click wheel, Escape, inputs keep native menu, keyboard pick, Calendar, Trace floating non-modal, tabs stay floating, other dialogs go modal");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
