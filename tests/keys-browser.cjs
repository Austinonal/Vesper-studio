// Shortcut keys from Settings: record, once / twice / hold, reserved keys, typing, persistence, and the Windows launch key.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage(),errors=[],launch=[];let windows=false;p.on("pageerror",e=>errors.push(e.message));
  await p.route("http://localhost/**",r=>{const u=new URL(r.request().url());
   if(u.pathname==="/api/launch-key"){launch.push(r.request().postDataJSON().key);return windows?r.fulfill({json:{key:launch.at(-1)}}):r.fulfill({status:501});}
   if(u.pathname.startsWith("/api/"))return r.fulfill({status:404});
   return r.fulfill({path:process.argv[2],contentType:"text/html"});});
  await p.route(/^https:/,r=>r.abort());
  await p.goto("http://localhost/");
  const note=()=>p.locator(".key-add .set-text small").innerText(),open=async()=>{await p.click("#railSettings");await p.locator(".key-record").waitFor();};
  const bind=async(keys,mode,to)=>{await p.click(".key-record");await p.keyboard.press(keys);await p.locator(".key-add .set-seg button",{hasText:mode}).click();await p.locator(".key-add select").selectOption({label:to});await p.locator(".key-add .command",{hasText:"เพิ่ม"}).click();};
  await open();
  await p.locator(".key-add .command",{hasText:"เพิ่ม"}).click();assert.match(await note(),/ตั้งปุ่ม/);
  await p.click(".key-record");await p.keyboard.press("Control+KeyK");assert.match(await note(),/ใช้กับงานอื่นอยู่แล้ว/);
  await p.keyboard.press("Escape");assert.ok(await p.locator("#dialog").evaluate(d=>d.open),"Esc while listening cancels, Settings stays open");
  assert.equal(await p.locator(".key-record").innerText(),"ตั้งปุ่ม");
  await bind("Alt+KeyP","กดครั้งเดียว","Social (Pantip · Pinterest)");
  assert.deepEqual(await p.locator(".key-list li").first().locator("kbd").allInnerTexts(),["Alt","P"]);
  await bind("Alt+KeyP","กด 2 ครั้ง","Enigma");
  await bind("KeyJ","กดค้าง","หน้าแรก");
  assert.equal(await p.locator(".key-list li").count(),3);
  // Launch key: refused outside the Windows launcher, kept when it works.
  await p.locator("select[aria-label^='ปุ่มเปิด Vesper']").selectOption("V");
  await p.waitForFunction(()=>/Windows/.test(document.querySelector("select[aria-label^='ปุ่มเปิด Vesper']").closest(".set-row").innerText)&&!document.querySelector("select[aria-label^='ปุ่มเปิด Vesper']").disabled);
  assert.equal(await p.locator("select[aria-label^='ปุ่มเปิด Vesper']").inputValue(),"","reverts when the launcher cannot set it");
  windows=true;await p.locator("select[aria-label^='ปุ่มเปิด Vesper']").selectOption("V");
  await p.locator(".set-row",{hasText:"กด Ctrl + Alt + V ที่ไหนก็ได้"}).waitFor();assert.deepEqual(launch,["V","V"]);
  await p.keyboard.press("Escape");

  await p.keyboard.press("Alt+KeyP");await p.waitForTimeout(500);
  assert.ok(await p.locator("#pantipPage").isVisible(),"once opens Pantip after the double-press window");
  await p.keyboard.press("Alt+KeyP");await p.waitForTimeout(80);await p.keyboard.press("Alt+KeyP");await p.waitForTimeout(500);
  assert.ok(await p.locator("#enigmaPage").isVisible(),"twice opens Enigma");assert.ok(await p.locator("#pantipPage").isHidden(),"and not Pantip");
  await p.keyboard.press("KeyJ");await p.waitForTimeout(200);assert.ok(await p.locator("#enigmaPage").isVisible(),"a short tap of a hold key does nothing");
  await p.keyboard.down("KeyJ");await p.waitForTimeout(650);await p.keyboard.up("KeyJ");
  assert.ok(await p.locator("#enigmaPage").isHidden());assert.ok(await p.locator(".home-work").isVisible(),"hold went Home");
  await p.click("#homePrompt");await p.keyboard.down("KeyJ");await p.waitForTimeout(650);await p.keyboard.up("KeyJ");
  assert.match(await p.inputValue("#homePrompt"),/^j+$/,"a plain key types in a text box");
  assert.ok(await p.locator(".home-work").isVisible());
  await p.keyboard.press("Alt+KeyP");await p.waitForTimeout(500);assert.ok(await p.locator("#pantipPage").isVisible(),"Alt keys work from a text box");

  await p.reload();await open();
  assert.equal(await p.locator(".key-list li").count(),3);assert.equal(await p.locator("select[aria-label^='ปุ่มเปิด Vesper']").inputValue(),"V");
  await p.getByRole("button",{name:"ลบ J กดค้าง"}).click();assert.equal(await p.locator(".key-list li").count(),2);
  assert.deepEqual(errors,[]);
  console.log("PASS keys: record, reserved, Esc, once/twice/hold, typing, launch key, persistence, delete");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
