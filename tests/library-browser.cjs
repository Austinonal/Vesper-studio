const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
// 8×8 red PNG
const png=Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGP4z8CAFWEXHbQSACj/P8Fu7N9hAAAAAElFTkSuQmCC","base64");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage({viewport:{width:1300,height:860},reducedMotion:"reduce"}),errors=[];p.on("pageerror",e=>errors.push(e.message));
  await p.route(/^https:\/\//,route=>route.abort());
  await p.goto(require("node:url").pathToFileURL(require("node:path").resolve(process.argv[2])).href);
  await p.click("#resumeProject");await p.locator(".card").first().waitFor();
  await p.evaluate(()=>tab("library"));
  const spines=p.locator("#results .spine");
  assert.equal(await spines.count(),3,"every object is a spine");
  await p.fill("#filter","Material");assert.equal(await spines.count(),1);await p.fill("#filter","");
  await p.click("#libKinds button:has-text(\"Study\")");assert.equal(await spines.count(),1,"kind chips filter the shelf");await p.click("#libKinds button:has-text(\"ทั้งหมด\")");
  await spines.first().focus();await p.keyboard.press("ArrowRight");
  assert.equal(await p.evaluate(()=>document.activeElement.textContent.startsWith("Material")),true,"arrow keys walk the shelf");
  await p.locator("#results .spine",{hasText:"Material direction"}).click();
  const book=p.locator("#bookPage");await book.locator(".book-cover h2",{hasText:"Material direction"}).waitFor();
  // Page 1 holds the note's own body, and edits there change the note.
  const body=book.locator(".book-block.body [contenteditable]");
  assert.match(await body.innerText(),/smoked glass/);
  await body.click();await p.keyboard.press("End");await p.keyboard.type(" Add brass.");
  await p.waitForFunction(()=>project().objects.find(o=>o.title==="Material direction").body.endsWith("Add brass."));
  await book.locator(".book-tools button",{hasText:"+ ข้อความ"}).click();await p.keyboard.type("Second thought");
  await p.waitForFunction(()=>project().objects.find(o=>o.title==="Material direction").book?.pages[0].blocks.some(b=>b.type==="text"&&b.text==="Second thought"));
  await book.locator(".book-tools input[type=file]").setInputFiles({name:"a.png",mimeType:"image/png",buffer:png});
  await book.locator(".book-block.image img").waitFor();
  // Move the photo by its grip with the keyboard, then add a page and change the look.
  const before=await p.evaluate(()=>project().objects.find(o=>o.title==="Material direction").book.pages[0].blocks.find(b=>b.type==="image").x);
  await book.locator(".book-block.image .book-grip").focus();await p.keyboard.press("ArrowRight");
  assert.equal(await p.evaluate(()=>project().objects.find(o=>o.title==="Material direction").book.pages[0].blocks.find(b=>b.type==="image").x),before+2);
  await book.locator(".book-tools button",{hasText:"+ หน้า"}).click();
  assert.match(await book.locator(".book-nav span").innerText(),/หน้า 2 จาก 2/);
  await book.locator(".book-tools select[aria-label=ฟอนต์]").selectOption("mono");
  await book.locator(".book-swatch input").first().evaluate(i=>{i.value="#123456";i.dispatchEvent(new Event("change"));});
  const k=await p.evaluate(()=>project().objects.find(o=>o.title==="Material direction").book);
  assert.equal(k.font,"mono");assert.equal(k.cover,"#123456");assert.equal(k.pages.length,2);
  await p.evaluate(()=>M.validate({version:1,project:JSON.parse(JSON.stringify(project())),files:[]}));
  await p.keyboard.press("Escape");
  await book.waitFor({state:"hidden"});
  const spine=p.locator("#results .spine",{hasText:"Material direction"});
  assert.equal(await spine.evaluate(s=>getComputedStyle(s).fontFamily.includes("Consolas")),true,"the spine takes the book's font");
  assert.ok(await p.locator("#results .shelf").isVisible());
  const backup=await p.evaluate(()=>JSON.stringify({version:1,project:project(),files:[]}));
  await p.setInputFiles("#archive",{name:"books.vesper.json",mimeType:"application/json",buffer:Buffer.from(backup)});
  await p.waitForFunction(()=>state.projects.length===2&&project().objects.find(o=>o.title==="Material direction")?.book?.pages.length===2);
  assert.deepEqual(errors,[]);
  console.log("PASS library: spine shelf, search, kind chips, arrow keys, open book, body edit, text block, photo, keyboard move, add page, font and cover, backup check, import keeps books, Escape back to shelf");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
