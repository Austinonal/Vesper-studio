// Social → Pinterest: the tab, and search that opens pinterest.com in the browser.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage(),opened=[],errors=[];p.on("pageerror",e=>errors.push(e.message));p.on("dialog",d=>d.accept());
  await p.route("http://localhost/**",r=>{const u=new URL(r.request().url());
   if(u.pathname==="/api/open"){opened.push(r.request().postDataJSON().url);return r.fulfill({json:{opened:true}});}
   if(u.pathname.startsWith("/api/"))return r.fulfill({status:404});
   return r.fulfill({path:process.argv[2],contentType:"text/html"});});
  await p.route(/^https:/,r=>r.abort());
  await p.goto("http://localhost/");
  await p.click("#railPantip");assert.ok(await p.locator("#pantipPane").isVisible(),"Social opens on Pantip");
  await p.locator(".social-tabs button",{hasText:"Pinterest"}).click();
  assert.ok(await p.locator("#pinPane").isVisible());assert.ok(await p.locator("#pantipPane").isHidden());
  assert.equal(await p.evaluate(()=>document.activeElement.id),"pinQuery");
  await p.fill("#pinQuery","มุมทำงาน");await p.press("#pinQuery","Enter");
  assert.equal(opened.at(-1),"https://www.pinterest.com/search/pins/?q="+encodeURIComponent("มุมทำงาน"),"search goes to the browser");
  await p.fill("#pinQuery","  ");await p.press("#pinQuery","Enter");assert.equal(opened.length,1,"an empty box opens nothing");
  assert.equal(await p.locator("#pinPane iframe").count(),0,"nothing from Pinterest is framed");
  await p.reload();await p.click("#railPantip");assert.ok(await p.locator("#pinPane").isVisible(),"remembers the tab");
  await p.locator(".social-tabs button",{hasText:"Pantip"}).click();assert.ok(await p.locator("#pantipPane").isVisible());assert.equal(await p.evaluate(()=>document.activeElement.id),"pantipQuery");
  assert.deepEqual(errors,[]);
  console.log("PASS pinterest: Social tabs, search opens in the browser, empty search, tab remembered");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
