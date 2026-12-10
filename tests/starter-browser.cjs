// The Python starter workspace is added once, beside the user's own work, without switching to it.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route("http://localhost/**",r=>new URL(r.request().url()).pathname.startsWith("/api/")?r.fulfill({status:404}):r.fulfill({path:process.argv[2],contentType:"text/html"}));
  await p.route(/^https:/,r=>r.abort());
  await p.goto("http://localhost/");await p.click("#railWorkspaces");
  const names=()=>p.locator("nav button").allInnerTexts();
  assert.deepEqual((await names()).filter(n=>/Optics lab|Python ฉบับเด็กประถม/.test(n)).map(n=>n.replace(/^◇\s*/,"")),["Optics lab","Python ฉบับเด็กประถม"]);
  assert.match(await p.locator("#name").innerText(),/optics lab/i,"stays on the user's own workspace");
  await p.locator("nav button",{hasText:"Python ฉบับเด็กประถม"}).click();await p.click("#libTab");
  assert.equal(await p.locator(".shelf > *").count(),13);
  await p.reload();await p.click("#railWorkspaces");
  assert.equal((await names()).filter(n=>/Python ฉบับเด็กประถม/.test(n)).length,1,"added once");
  assert.deepEqual(errors,[]);
  console.log("PASS starter: Python workspace added once, 13 books, user's workspace kept");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
