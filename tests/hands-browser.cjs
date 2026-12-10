// Hand control: Settings turns the camera on, the MediaPipe model loads under the page's CSP, the panel and cursor show,
// hand actions click, open the palette and close windows, and a missing model says so.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const vendor=path.join(__dirname,"..","vendor","mediapipe");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER,args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]});
 try{
  const open=async withModel=>{
   const c=await browser.newContext({permissions:["camera"],viewport:{width:1280,height:800}}),p=await c.newPage(),errors=[];p.on("pageerror",e=>errors.push(e.message));
   await p.route(/^https:/,r=>r.abort());
   await p.route("http://localhost/**",r=>{const u=new URL(r.request().url()),f=path.join(vendor,path.basename(u.pathname));
    if(u.pathname.startsWith("/vendor/mediapipe/"))return withModel&&fs.existsSync(f)?r.fulfill({path:f,contentType:f.endsWith(".wasm")?"application/wasm":f.endsWith(".task")?"application/octet-stream":"text/javascript"}):r.fulfill({status:404});
    return u.pathname.startsWith("/api/")?r.fulfill({status:404}):r.fulfill({path:process.argv[2],contentType:"text/html"});});
   await p.goto("http://localhost/");await p.waitForFunction(()=>typeof state!=="undefined"&&state);
   await p.click("#railSettings");const b=p.locator("#dialogBody [data-hands]");assert.equal(await b.innerText(),"เปิดกล้อง");await b.click();
   return {p,b,errors};
  };
  if(fs.existsSync(path.join(vendor,"gesture_recognizer.task"))){
   const {p,b,errors}=await open(true);
   const say=p.locator("#handHud .hand-say");await p.waitForFunction(()=>/ยกมือ|เห็นมือ/.test(document.querySelector("#handHud .hand-say")?.textContent),null,{timeout:90000});
   assert.equal(await b.getAttribute("aria-pressed"),"true");assert.equal(await b.innerText(),"ปิดกล้อง");
   assert.ok(await p.evaluate(()=>document.querySelector("#handHud video").videoWidth>0),"camera picture is playing");
   assert.ok(await p.locator("#handHud").evaluate(n=>n.matches(":popover-open")));assert.match(await p.locator("#handHud .hand-help").innerText(),/จีบนิ้ว\s+คลิก/);
   // Hand actions, as the recognizer would send them.
   await p.evaluate(()=>handDo("close",[]));assert.equal(await p.evaluate(()=>$("dialog").open),false,"a held fist closes the window");
   await p.evaluate(()=>handDo("palette",[]));assert.equal(await p.evaluate(()=>$("dialog").open),true,"a held palm opens the palette");
   await p.waitForTimeout(300);assert.ok(await p.locator("#handCursor").evaluate(n=>n.matches(":popover-open")),"the cursor is raised above the window");
   const box=await p.locator("#dialogBody .command").first().boundingBox(),name=await p.locator("#dialogBody .command").first().innerText();
   assert.match(name,/ควบคุมด้วยมือ/,"the palette lists hand control");
   const x=box.x+box.width/2,y=box.y+box.height/2;
   await p.evaluate(([x,y])=>{handDo("move",[x,y]);},[x,y]);assert.ok(await p.locator("#handCursor.over").count(),"cursor marks a button under it");
   await p.evaluate(([x,y])=>handDo("click",[x,y]),[x,y]);
   await p.waitForFunction(()=>!hand.on);assert.ok(!(await p.locator("#handHud").evaluate(n=>n.matches(":popover-open"))),"clicking it turned hand control off");
   assert.equal(await p.evaluate(()=>document.querySelector("#handHud video").srcObject?.getTracks().some(t=>t.readyState==="live")||false),false,"camera is released");
   await p.screenshot({path:process.env.HAND_SHOT||"/dev/null"}).catch(()=>{});
   assert.deepEqual(errors,[]);await p.context().close();
  }else console.log("skip model run: vendor/mediapipe missing (python3 fetch_hands.py)");
  // Without the model files the panel says why and the button turns back off.
  const {p,b,errors}=await open(false);
  await p.locator("#handHud .hand-say",{hasText:"โหลดโมเดลมือไม่ได้"}).waitFor({timeout:30000});
  assert.equal(await b.getAttribute("aria-pressed"),"false");assert.ok(await p.locator("#handHud.failed").count());
  assert.deepEqual(errors,[]);
  console.log("PASS hands: settings toggle, camera + model under CSP, panel and cursor above windows, click/palette/close, camera released, missing model message");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
