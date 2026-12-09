const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage({viewport:{width:1300,height:860},reducedMotion:"reduce"}),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route(/^https:\/\//,route=>route.abort());
  await p.goto(require("node:url").pathToFileURL(require("node:path").resolve(process.argv[2])).href);
  await p.locator("#homePage").waitFor();
  await p.click("#railSettings");
  assert.equal(await p.locator("#dialogTitle").textContent(),"ตั้งค่า");
  const dlg=p.locator("#dialogBody");
  await p.getByText("ไม่ได้เชื่อม VoiceStudio",{exact:false}).waitFor();
  await dlg.getByRole("button",{name:"Light",exact:true}).click();
  assert.ok(await p.evaluate(()=>document.documentElement.classList.contains("light")),"theme applies");
  assert.equal(await dlg.getByRole("button",{name:"Light",exact:true}).getAttribute("aria-pressed"),"true","pick marked in place");
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),"Light","focus stays on the pressed button");
  await dlg.getByRole("button",{name:"วงหมุน"}).click();
  assert.equal(await p.evaluate(()=>[localStorage.getItem("vesper.dayMode"),dayState.mode].join()),"wheel,wheel");
  await dlg.locator("select").selectOption("720");
  assert.equal(await p.evaluate(()=>localStorage.getItem("vesper-view-quality")),"720");
  await dlg.getByRole("button",{name:"จัดการ"}).click();
  assert.notEqual(await p.locator("#dialogTitle").textContent(),"ตั้งค่า","opens the alerts dialog");
  assert.deepEqual(errors,[]);
  console.log("PASS settings: rail button, theme, day view mode, clip quality, VoiceStudio status, link to alerts");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
