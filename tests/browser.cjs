// Run against the static distribution using Chromium's normal origin storage.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const path=require("node:path");
const root=path.join(__dirname,"..");
async function main(){
  const browser=await chromium.launch({executablePath:process.env.TRELA_BROWSER||undefined});
  const errors=[];
  try{
    async function fresh(width=1300,height=800){
      const context=await browser.newContext({viewport:{width,height}});
      await context.route("http://localhost/**",route=>{
        const file=new URL(route.request().url()).pathname.slice(1)||"index.html";
        return ['index.html', 'app.js', 'model.js', 'style.css', 'vendor/creative-tools.js', 'vendor/fuse.js', 'oss.js', 'media.js', 'copilot.js', 'toolbox.js','schedule.js','planner.js','dayview.js','book.js','radial.js','notelab.js','pdf-reader.js','home.js','outings.js','alerts.js','incidents.js','trace.js','pantip.js','pinterest.js','enigma.js','keys.js','starter-python.js','mood.js','vendor/exifr.js','ink.js','vendor/perfect-freehand.js'].includes(file)?route.fulfill({path:path.join(root,file)}):route.abort();
      });
      const p=await context.newPage();p.setDefaultTimeout(6000);
      p.on("pageerror",e=>errors.push(e.message));await p.goto("http://localhost/");await p.click("#resumeProject");
      await p.locator(".study").waitFor();return p;
    }
    const p=await fresh();if(process.env.TRELA_SCREENSHOT)await p.screenshot({path:process.env.TRELA_SCREENSHOT});
    const note=p.locator(".card.note").first();
    await note.click();assert.ok(await p.locator("#editor").isHidden());
    await note.click({button:"right"});
    await p.getByRole("button",{name:"แก้ไขโน้ต"}).click();
    const boardBox=await p.locator("#board").boundingBox(), panelBox=await p.locator("#editor").boundingBox();
    assert.ok(boardBox.x+boardBox.width<=panelBox.x+1);
    await p.click("#closeEditor");
    const first=p.locator(".card").first(), box=await first.boundingBox(), initial=await first.evaluate(n=>n.style.left);
    await p.mouse.move(box.x+40,box.y+30);await p.mouse.down();await p.mouse.move(box.x+66,box.y+50,{steps:4});await p.mouse.up();
    assert.notEqual(await first.evaluate(n=>n.style.left),initial);await p.keyboard.press("Control+z");await p.click("#fit");
    await p.click("#add");await p.getByText("Create note",{exact:true}).click();await p.fill("#title","Lens sketch");await p.fill("#body","A copper rim.");await p.click("#save");
    const wouldWarn=()=>p.evaluate(async()=>{await tail;return !dispatchEvent(new Event("beforeunload",{cancelable:true}));});
    assert.equal(await wouldWarn(),false);
    await p.setInputFiles("#editor input[type=file]",{name:"pending.png",mimeType:"image/png",buffer:Buffer.from("pending")});
    assert.equal(await wouldWarn(),true);
    await p.setInputFiles("#editor input[type=file]",[]);
    assert.equal(await wouldWarn(),false);
    assert.equal(await p.textContent("#dock"),"Float");await p.click("#dock");assert.equal(await p.textContent("#dock"),"Dock");await p.click("#closeEditor");
    await p.keyboard.press("Control+z");assert.equal(await p.locator(".card strong").last().textContent(),"Untitled note");
    await p.keyboard.press("Control+y");assert.equal(await p.locator(".card strong").last().textContent(),"Lens sketch");
    const card=p.locator(".card").last();await card.focus();const x=await card.evaluate(n=>n.style.left);
    await p.keyboard.press("ArrowRight");assert.notEqual(await card.evaluate(n=>n.style.left),x);
    await p.click("#plus");const z=await p.textContent("#zoom");
    await p.click("#newProject");await p.fill("dialog input","Second desk");await p.getByText("Create workspace",{exact:true}).click();
    assert.equal(await p.locator(".card").count(),0);await p.locator("#projects button").first().click();assert.equal(await p.textContent("#zoom"),z);
    await p.setInputFiles("#file",{name:"research.txt",mimeType:"text/plain",buffer:Buffer.from("original asset")});
    await p.click("#closeEditor");await p.click("#libTab");await p.fill("#filter","copper rim");
    assert.match(await p.locator("#results button").first().innerText(),/^Lens sketch/);await p.fill("#filter","coper rim");assert.match(await p.locator("#results button").first().innerText(),/^Lens sketch/);await p.click("#canvasTab");
    await p.click("#assist");assert.match(await p.locator("dialog textarea").first().inputValue(),/copper/i);
    await p.getByText("Add draft as note",{exact:true}).click();await p.click("#closeEditor");
    await p.keyboard.press("Control+k");await p.fill("dialog input","switch theme");await p.press("dialog input","Enter");
    assert.equal(await p.locator("html").getAttribute("class"),"");assert.match(await p.textContent("#theme"),/Classic$/);
    await p.keyboard.press("Control+k");await p.fill("dialog input","switch theme");await p.press("dialog input","Enter");
    assert.equal(await p.locator("html").getAttribute("class"),"light");
    await p.click("#canvasTab");await p.click("#pen");assert.equal(await p.getAttribute("#pen","aria-pressed"),"true");const bb=await p.locator("#board").boundingBox();
    await p.mouse.move(bb.x+300,bb.y+300);await p.mouse.down();await p.mouse.move(bb.x+420,bb.y+340,{steps:8});await p.mouse.up();
    assert.equal(await p.locator("#ink path").count(),1);await p.keyboard.press("Control+z");assert.equal(await p.locator("#ink path").count(),0);
    await p.keyboard.press("Control+y");assert.equal(await p.locator("#ink path").count(),1);await p.keyboard.press("p");assert.equal(await p.getAttribute("#pen","aria-pressed"),"false");
    // Pen status can replace the save message after the transaction has already committed.
    await p.evaluate(async()=>await tail);
    assert.equal(await p.evaluate(()=>pending===0&&!storageFailed),true);
    await p.reload();await p.click("#resumeProject");
    await p.waitForSelector(".card");assert.equal(await p.locator(".card").count(),6);
    const [dl]=await Promise.all([p.waitForEvent("download"),p.click("#backup")]);
    const backup=await fs.readFile(await dl.path());assert.equal(JSON.parse(backup).files[0].data,"b3JpZ2luYWwgYXNzZXQ=");
    const other=await fresh(390,760);
    await other.setInputFiles("#archive",{name:"backup.json",mimeType:"application/json",buffer:backup});
    await other.waitForFunction(()=>document.querySelectorAll(".card").length===6);
    assert.equal(await other.locator("#ink path").count(),1);
    await other.locator(".file").focus();await other.keyboard.press("Enter");
    const [asset]=await Promise.all([other.waitForEvent("download"),other.click("#download")]);
    assert.equal(await fs.readFile(await asset.path(),"utf8"),"original asset");
    // A stale tab must still be able to export attachments after its write is rejected.
    const stale=await p.context().newPage();
    stale.setDefaultTimeout(6000);
    await stale.goto("http://localhost/");await stale.click("#resumeProject");
    await p.evaluate(async()=>{persist();await tail;});
    const warnings=[];
    stale.on("dialog",d=>{warnings.push(d.message());return d.accept();});
    await stale.setInputFiles("#file",{name:"new.txt",mimeType:"text/plain",buffer:Buffer.from("recover me")});
    await stale.waitForFunction(()=>storageFailed);
    await stale.evaluate(async()=>await tail);
    assert.match(warnings[0],/another window/);
    const [recovery]=await Promise.all([stale.waitForEvent("download"),stale.click("#backup")]);
    const recovered=JSON.parse(await fs.readFile(await recovery.path(),"utf8"));
    assert.equal(recovered.files.length,2);
    assert.equal(Buffer.from(recovered.files[1].data,"base64").toString(),"recover me");
    assert.equal(await p.evaluate(async()=> (await read("state","desktop")).projects.some(w=>w.objects.some(o=>o.title==="new.txt"))),false);
    // Break only the main record in this isolated context. Restoring must keep the assets and ink.
    await other.waitForFunction(async()=>!pending&&(await read("state","recovery"))?.rev===state.rev);
    await other.evaluate(()=>new Promise((resolve,reject)=>{
      const tx=db.transaction("state","readwrite");
      tx.objectStore("state").put({projects:[]},"desktop");
      tx.oncomplete=()=>resolve();tx.onabort=()=>reject(tx.error);
    }));
    other.once("dialog",d=>d.dismiss());
    await other.reload();await other.getByRole("button",{name:"ลองอีกครั้ง"}).waitFor();
    assert.deepEqual(await other.evaluate(()=>read("state","desktop")),{projects:[]});
    const prompts=[];
    other.on("dialog",d=>{prompts.push(d.type());return d.accept();});
    await other.getByRole("button",{name:"ลองอีกครั้ง"}).click();await other.click("#resumeProject");
    assert.deepEqual(prompts,["confirm"]);
    assert.equal(await other.locator("#ink path").count(),1);
    assert.equal(await other.evaluate(async()=> (await read("assets",project().objects.find(o=>o.asset).asset)).text()),"original asset");
    assert.deepEqual(await other.evaluate(()=>read("state","damaged")),{projects:[]});
    await other.reload();await other.click("#resumeProject");
    assert.deepEqual(prompts,["confirm"]);
    assert.deepEqual(errors,[]);console.log("PASS · workspace edit, history, keyboard move, zoom, projects, file, library, assistant, palette, theme, pen ink, reload and portable restore");
  }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
