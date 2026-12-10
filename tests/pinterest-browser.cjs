// Social → Pinterest: tab, search to the browser, keep pins/boards/profiles as official embeds, float one, browser mode, persistence.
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
  await p.route(/^https:/,r=>r.request().url().startsWith("https://assets.pinterest.com/ext/embed.html")?r.fulfill({contentType:"text/html",body:"<p>embed</p>"}):r.abort());
  await p.goto("http://localhost/");
  await p.click("#railPantip");assert.ok(await p.locator("#pantipPane").isVisible(),"Social opens on Pantip");
  await p.locator(".social-tabs button",{hasText:"Pinterest"}).click();
  assert.ok(await p.locator("#pinPane").isVisible());assert.ok(await p.locator("#pantipPane").isHidden());
  assert.equal(await p.evaluate(()=>document.activeElement.id),"pinQuery");
  await p.fill("#pinQuery","มุมทำงาน");await p.press("#pinQuery","Enter");
  assert.equal(opened.at(-1),"https://www.pinterest.com/search/pins/?q="+encodeURIComponent("มุมทำงาน"),"search goes to the browser");
  const keep=async(url,name="")=>{await p.fill("#pinLink",url);await p.getByPlaceholder("ชื่อ (ไม่ใส่ก็ได้)").fill(name);await p.getByRole("button",{name:"เก็บไว้"}).click();};
  for(const bad of ["https://pin.it/abc","https://www.pinterest.com/search/pins/?q=x","https://evil.com/pin/123456","http://www.pinterest.com/pin/123456/"]){await keep(bad);assert.equal(await p.locator(".pin-grid li").count(),0,bad);}
  assert.match(await p.locator("#pinNote").innerText(),/pinterest\.com/);
  await keep("https://th.pinterest.com/pin/99360735500167749/?utm=x","เสื้อ Pinterest");
  await keep("https://www.pinterest.com/pinterest/");
  await keep("https://www.pinterest.co.uk/someone/desk-ideas/","บอร์ดโต๊ะทำงาน");
  await keep("https://www.pinterest.com/pin/99360735500167749/");assert.match(await p.locator("#pinNote").innerText(),/อยู่ในรายการแล้ว/);
  assert.deepEqual(await p.locator(".pin-grid li .pin-bar b").allInnerTexts(),["บอร์ดโต๊ะทำงาน","โปรไฟล์ pinterest","เสื้อ Pinterest"],"wide boards and profiles first");
  assert.deepEqual(await p.locator(".pin-grid iframe").evaluateAll(f=>f.map(x=>x.getAttribute("src"))),["https://assets.pinterest.com/ext/embed.html?grid=someone/desk-ideas","https://assets.pinterest.com/ext/embed.html?grid=pinterest","https://assets.pinterest.com/ext/embed.html?id=99360735500167749"]);
  await p.getByRole("button",{name:"เปิดซ้อน เสื้อ Pinterest"}).click();
  assert.ok(await p.locator("#dialog.floating").isVisible(),"floats");assert.equal(await p.evaluate(()=>$("dialog").matches(":modal")),false,"not modal");
  assert.equal(await p.locator("#dialog iframe").getAttribute("src"),"https://assets.pinterest.com/ext/embed.html?id=99360735500167749");
  await p.fill("#pinQuery","ยังพิมพ์ได้");assert.equal(await p.inputValue("#pinQuery"),"ยังพิมพ์ได้","page behind stays usable");
  await p.getByRole("button",{name:"เปิดใน Pinterest ↗"}).click();assert.equal(opened.at(-1),"https://www.pinterest.com/pin/99360735500167749/");
  await p.click("#closeDialog");
  // Browser mode from Settings: a plain list, everything opens in the browser.
  await p.click("#railSettings");await p.locator("#dialog .set-row:has-text(\"เปิด Pinterest\") .set-seg button",{hasText:"ในเบราว์เซอร์"}).click();await p.keyboard.press("Escape");
  assert.equal(await p.locator("#pinPane iframe").count(),0);
  await p.getByRole("button",{name:"เปิด บอร์ดโต๊ะทำงาน ใน Pinterest"}).click();assert.equal(opened.at(-1),"https://www.pinterest.com/someone/desk-ideas/");
  await p.reload();await p.click("#railPantip");assert.ok(await p.locator("#pinPane").isVisible(),"remembers the tab");
  assert.equal(await p.locator("#pinPane .pantip-list li").count(),3);
  await p.getByRole("button",{name:"ลบ โปรไฟล์ pinterest"}).click();assert.equal(await p.locator("#pinPane .pantip-list li").count(),2);
  await p.locator(".social-tabs button",{hasText:"Pantip"}).click();assert.ok(await p.locator("#pantipPane").isVisible());assert.equal(await p.evaluate(()=>document.activeElement.id),"pantipQuery");
  assert.deepEqual(errors,[]);
  console.log("PASS pinterest: Social tabs, search to browser, link checks, embeds (pin/board/profile), float non-modal, browser mode, persistence, delete");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
