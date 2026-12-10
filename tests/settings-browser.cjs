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
  // Crimson is the HUD layout in another palette: both classes, and the theme button names it.
  await dlg.getByRole("button",{name:"Crimson",exact:true}).click();
  assert.deepEqual(await p.evaluate(()=>[...document.documentElement.classList].sort()),["crimson","hud"]);assert.match(await p.textContent("#theme"),/Crimson$/);
  assert.equal(await p.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue("--mint").trim()),"#ff4d6d");
  await dlg.getByRole("button",{name:"Light",exact:true}).click();
  assert.ok(await p.evaluate(()=>document.documentElement.classList.contains("light")),"theme applies");
  assert.equal(await dlg.getByRole("button",{name:"Light",exact:true}).getAttribute("aria-pressed"),"true","pick marked in place");
  assert.equal(await p.evaluate(()=>document.activeElement.textContent),"Light","focus stays on the pressed button");
  await dlg.getByRole("button",{name:"วงหมุน"}).click();
  assert.equal(await p.evaluate(()=>[localStorage.getItem("vesper.dayMode"),dayState.mode].join()),"wheel,wheel");
  await dlg.getByLabel("ความละเอียดเริ่มต้นของคลิป").selectOption("720");
  assert.equal(await p.evaluate(()=>localStorage.getItem("vesper-view-quality")),"720");
  // AI key: provider from the prefix, model list from that provider only, key kept out of the page after saving.
  const asked=[];
  await p.route("https://generativelanguage.googleapis.com/**",r=>{asked.push(r.request().headers()["x-goog-api-key"]);r.fulfill({json:{models:[
    {name:"models/gemini-2.5-flash",supportedGenerationMethods:["generateContent"]},{name:"models/text-embedding-004",supportedGenerationMethods:["embedContent"]},{name:"models/gemini-2.5-pro",supportedGenerationMethods:["generateContent"]}]}});});
  await p.route("https://api.openai.com/**",r=>r.fulfill({status:401,json:{}}));
  const key=dlg.getByLabel("API key"),model=dlg.getByLabel("โมเดล");
  assert.ok(await model.isDisabled(),"no models before a key");
  assert.equal(await dlg.getByRole("button",{name:"ลบคีย์"}).count(),0,"nothing to remove yet");
  await key.fill("hello-world");
  await p.getByText("ยังไม่รู้จักรูปแบบนี้",{exact:false}).waitFor();
  assert.ok(await dlg.getByRole("button",{name:"บันทึก"}).isDisabled(),"unknown key cannot be saved");
  await key.fill("AIzaTEST1234");await p.getByText("ดูเหมือนคีย์ Gemini",{exact:false}).waitFor();
  await dlg.getByRole("button",{name:"แสดงคีย์"}).click();assert.equal(await key.getAttribute("type"),"text");
  assert.equal(await p.evaluate(()=>localStorage.getItem("vesper.ai")),null);
  await key.press("Enter");
  await p.getByText("2 โมเดลจาก Gemini",{exact:false}).waitFor();
  assert.deepEqual(asked,["AIzaTEST1234"]);
  assert.deepEqual(await model.locator("option").allTextContents(),["gemini-2.5-flash","gemini-2.5-pro"],"chat models only");
  assert.deepEqual([await key.inputValue(),await key.getAttribute("type")],["","password"],"key cleared and hidden again");
  await model.selectOption("gemini-2.5-pro");
  assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem("vesper.ai")).model),"gemini-2.5-pro");
  await key.fill("sk-proj-bad");await dlg.getByRole("button",{name:"บันทึก"}).click();
  await p.getByText("คีย์ใช้ไม่ได้",{exact:false}).waitFor();
  // Busy provider: 429 then success is retried quietly; 503 three times ends with a plain explanation.
  let calls=0;const busy=status=>({status,headers:{"retry-after":"1","access-control-expose-headers":"retry-after"},json:{}});
  await p.route("https://api.groq.com/**",r=>r.fulfill(++calls===1?busy(429):{json:{data:[{id:"llama-3.3-70b"}]}}));
  await key.fill("gsk_test");await key.press("Enter");
  await p.getByText("ลองใหม่อัตโนมัติใน 1 วินาที",{exact:false}).waitFor();
  await p.getByText("1 โมเดลจาก Groq",{exact:false}).waitFor();
  assert.equal(calls,2);
  await p.route("https://api.x.ai/**",r=>{calls++;r.fulfill(busy(503));});calls=0;
  await key.fill("xai-test");await key.press("Enter");
  await p.getByText("เซิร์ฟเวอร์ไม่ว่างชั่วคราว (503)",{exact:false}).waitFor({timeout:10000});
  assert.equal(calls,3,"two retries, then stop");
  await dlg.getByRole("button",{name:"ลบคีย์"}).click();
  assert.equal(await p.evaluate(()=>localStorage.getItem("vesper.ai")),null);
  const persona=dlg.getByLabel("บุคลิกของ AI");
  assert.match(await persona.inputValue(),/ห้ามอ้างว่าเป็นเธอ/,"default persona never claims to be a real person");
  await persona.fill("ตอบสั้นๆ");await persona.blur();
  assert.equal(await p.evaluate(()=>personaStore()),"ตอบสั้นๆ");
  assert.equal(await p.evaluate(()=>aiSystem()),"ตอบสั้นๆ\n\n"+await p.evaluate(()=>AI_BRIEF),"hidden brevity rule always follows the persona");
  assert.equal(await persona.inputValue(),"ตอบสั้นๆ","the hidden rule is not in the editable text");
  await dlg.getByRole("button",{name:"คืนค่าเดิม"}).click();
  assert.equal(await p.evaluate(()=>localStorage.getItem("vesper.persona")),null,"back to the built-in text");
  await dlg.getByRole("button",{name:"จัดการ"}).click();
  assert.notEqual(await p.locator("#dialogTitle").textContent(),"ตั้งค่า","opens the alerts dialog");
  assert.deepEqual(errors,[]);
  console.log("PASS settings: rail button, theme, day view mode, clip quality, VoiceStudio status, AI key and models, busy retries, persona, link to alerts");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
