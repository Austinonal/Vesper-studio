// Vesper Deck: middle click opens it, keys type into the box you were in, wheel and keys change sets, commands go places.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const ctx=await browser.newContext({viewport:{width:1280,height:800}});await ctx.grantPermissions(["clipboard-read","clipboard-write"],{origin:"http://localhost"});
  const p=await ctx.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route("http://localhost/**",r=>new URL(r.request().url()).pathname.startsWith("/api/")?r.fulfill({status:404}):r.fulfill({path:process.argv[2],contentType:"text/html"}));
  await p.route(/^https:/,r=>r.abort());
  await p.goto("http://localhost/");await p.waitForFunction(()=>typeof state!=="undefined"&&state);
  const deck=p.locator(".deck"),key=t=>p.locator(`.deck [aria-label="${t}"]`),middle=()=>p.mouse.click(700,120,{button:"middle"});
  await middle();await deck.waitFor();await p.keyboard.press("Escape");await deck.waitFor({state:"detached"});
  // Typing into the box that had focus.
  await p.focus("#homePrompt");await middle();
  assert.match(await deck.innerText(),/พิมพ์ลง: สั่งงาน Vesper/);
  await key("@").click();await key("!").click();assert.equal(await p.inputValue("#homePrompt"),"@!");
  await p.locator('.deck [aria-label^="BKSP"]').click();assert.equal(await p.inputValue("#homePrompt"),"@");
  await deck.hover();await p.mouse.wheel(0,120);assert.match(await deck.innerText(),/ไทย/,"the wheel changes the set");
  await key("๑").click();assert.equal(await p.inputValue("#homePrompt"),"@๑");
  await p.keyboard.press("Escape");await deck.waitFor({state:"detached"});await middle();  // a fresh deck: nothing picked yet
  await p.keyboard.press("PageDown");assert.match(await deck.innerText(),/SYM/);
  await p.keyboard.press("ArrowRight");for(let i=0;i<4;i++)await p.keyboard.press("ArrowDown");await p.keyboard.press("Enter");
  assert.equal(await p.inputValue("#homePrompt"),"@๑→","arrows reach the first key, Enter types it");
  await p.keyboard.press("Escape");await deck.waitFor({state:"detached"});
  assert.equal(await p.evaluate(()=>document.activeElement.id),"homePrompt","focus goes back to the box");
  // No box: a key copies instead.
  await p.evaluate(()=>document.activeElement.blur());await middle();await key("★").click();
  assert.equal(await p.evaluate(()=>navigator.clipboard.readText()),"★");
  // A command goes there and closes the deck.
  await p.locator('.deck [aria-label^="LIB"]').click();await deck.waitFor({state:"detached"});
  assert.ok(await p.locator("#library").isVisible(),"LIB opens the library");
  // Inside a modal dialog (the palette) it still types there.
  await p.keyboard.press("Control+KeyK");await p.locator("#dialog input").first().waitFor();
  await p.mouse.click(...await p.locator("#dialogTitle").evaluate(e=>{const r=e.getBoundingClientRect();return[r.x+5,r.y+5];}),{button:"middle"});
  await key("✓").click();assert.equal(await p.locator("#dialog input").first().inputValue(),"✓");
  await p.keyboard.press("Escape");await p.keyboard.press("Escape");
  // A shortcut from Settings opens it too.
  await p.evaluate(()=>localStorage.setItem("vesper.keys",JSON.stringify([{combo:"Alt+KeyJ",mode:"once",action:"deck"}])));
  await p.reload();await p.waitForFunction(()=>typeof state!=="undefined"&&state);await p.keyboard.press("Alt+KeyJ");await deck.waitFor();
  assert.deepEqual(errors,[]);
  console.log("PASS deck: middle click, type into the box, backspace, wheel and PageDown sets, arrows + Enter, focus back, copy without a box, LIB command, inside a dialog, shortcut key");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
