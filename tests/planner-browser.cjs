const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const {pathToFileURL}=require("node:url");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
 const page=await browser.newPage({viewport:{width:1300,height:820},reducedMotion:"reduce"});  // reads pixels right after dialogs open
page.setDefaultTimeout(5000);
 const errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.goto(pathToFileURL(require("node:path").resolve(process.argv[2])).href);await page.click("#resumeProject");
 const img={name:"pic.png",mimeType:"image/png",buffer:Buffer.from(await page.evaluate(()=>document.createElement("canvas").toDataURL().split(",")[1]),"base64")};
 await page.click("#add");await page.locator("dialog input").first().fill("Picture note");await page.locator("dialog input[type=file]").setInputFiles(img);
 await page.getByText("Create note",{exact:true}).click();await page.locator(".note img").waitFor();
 await page.click("#connectNote");await page.getByLabel("Arrowheads").selectOption("both");await page.getByText("Save arrow",{exact:true}).click();assert.equal(await page.locator("#wires path").count(),2);
 await page.click("#connectNote");await page.getByText(/^Remove arrow/).click();assert.equal(await page.locator("#wires line").count(),0);
 await page.click("#connectNote");await page.getByText("Save arrow",{exact:true}).click();
 await page.click("#closeEditor");await page.locator(".note").first().focus();await page.keyboard.press("Enter");await page.locator("#editor input[type=file]").setInputFiles(img);await page.click("#save");await page.waitForFunction(()=>document.querySelectorAll(".note img").length===2);
 await page.click("#closeEditor");await page.click("#calendarTab");await page.getByText("+ Event",{exact:true}).click();await page.locator("dialog").getByLabel("Title",{exact:true}).fill("Review");await page.getByLabel("Date",{exact:true}).fill("2090-04-10");await page.locator("dialog select").first().selectOption("flex");await page.getByText("Save event",{exact:true}).click();
 async function preview(){await page.getByText("Adapt plan",{exact:true}).click();await page.getByLabel("Day to adapt").fill("2090-04-10");await page.getByLabel("Plan from time").fill("09:00");await page.getByLabel("What changed?").selectOption("emergency");await page.getByLabel("Unavailable for rest of day").check();await page.getByText("Preview plans",{exact:true}).click();}
 await preview();await page.getByText("Apply this plan",{exact:true}).waitFor();await page.click("#closeDialog");assert.equal(await page.evaluate(()=>project().events[0].date),"2090-04-10");
 await preview();await page.getByText("Apply this plan",{exact:true}).click();assert.equal(await page.evaluate(()=>project().events[0].date),"2090-04-11");
 const [download]=await Promise.all([page.waitForEvent("download"),page.click("#backup")]);const data=await fs.readFile(await download.path());
 await page.setInputFiles("#archive",{name:"backup.json",mimeType:"application/json",buffer:data});await page.waitForFunction(()=>state.projects.length===3);await page.click("#canvasTab");await page.waitForFunction(()=>document.querySelectorAll(".note img").length===2);assert.equal(await page.locator("#wires line").count(),1);assert.equal(await page.evaluate(()=>project().events[0].date),"2090-04-11");assert.deepEqual(errors,[]);console.log("PASS note images before/after, editable arrows, calendar adapt preview/cancel/apply, backup restore");
 await page.click("#fit");
 const original=page.locator(".note").filter({hasText:"Picture note"}).first();
 await original.click({button:"right"});
 await page.getByRole("button",{name:/สีและรูปภาพ/}).click();
 const hex=page.getByLabel("รหัสสี HEX"),hue=page.getByLabel("เฉดสี",{exact:true});
 await hex.fill("#00ff00");assert.equal(await hue.inputValue(),"120");
 await hue.press("Home");assert.equal(await hex.inputValue(),"#ff0000");
 const plane=await page.locator(".color-plane").boundingBox();
 await page.mouse.move(plane.x+plane.width/2,plane.y+plane.height/2);await page.mouse.down();
 await page.mouse.move(plane.x-4,plane.y-4);await page.mouse.up();
 assert.equal(await hex.inputValue(),"#ffffff");
 await page.locator(".color-plane").press("Shift+ArrowDown");assert.equal(await hex.inputValue(),"#e6e6e6");
 await hex.fill("#fbe812");await page.getByRole("button",{name:"ใช้สีนี้"}).click();
 await page.click("#closeEditor");await page.click("#fit");await original.click({button:"right"});
 await page.getByRole("button",{name:/คัดลอก/}).click();
 await original.focus();await page.keyboard.press("Control+v");
 await page.waitForFunction(()=>document.querySelectorAll(".note img").length===3);
 await page.keyboard.press("Control+d");
 await page.waitForFunction(()=>document.querySelectorAll(".note img").length===4);
 assert.equal(await page.locator(".colored-note").count(),3);assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});




