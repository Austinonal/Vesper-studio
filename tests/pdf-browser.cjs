const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const assert=require("node:assert/strict"),path=require("node:path"),{pathToFileURL}=require("node:url");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage({reducedMotion:"reduce"});p.setDefaultTimeout(12000);  // measures dialogs right after they open
  const png=await p.evaluate(()=>{const c=document.createElement("canvas");c.width=160;c.height=90;const x=c.getContext("2d");for(let i=0;i<160;i+=8)for(let j=0;j<90;j+=6){x.fillStyle=`hsl(${i*2+j},70%,50%)`;x.fillRect(i,j,8,6);}return c.toDataURL();});
  await p.setContent('<img width="160" height="90" src="'+png+'"><p style="break-after:page">Rainwater supports the garden. Garden roots store moisture. This is the first page.</p><p>Solar panels power the studio. Solar storage improves reliability.</p>');
  const pdf=await p.pdf();await p.goto(pathToFileURL(path.resolve(process.argv[2])).href);await p.click("#resumeProject");
  await p.click("#toolShelf");await p.getByText("PDF reader · แปลและสรุปรายหน้า").click();
  await p.locator("dialog input[type=file]").setInputFiles({name:"field-study.pdf",mimeType:"application/pdf",buffer:pdf});
  try{await p.getByText("หน้า 1 / 2",{exact:true}).waitFor();}catch(e){throw Error(await p.locator("dialog [role=status]").innerText());}
  assert.match(await p.locator("mark").first().innerText(),/garden/i);
  await p.getByText("ถัดไป ›",{exact:true}).click();assert.match(await p.locator(".pdf-summary").innerText(),/Solar/);
  await p.evaluate(()=>Object.defineProperty(window,"Translator",{configurable:true,value:{availability:async()=>"available",create:async()=>({translate:async text=>"TEST "+text,destroy(){}})}}));
  await p.getByText("แปลทุกหน้าในเครื่อง",{exact:true}).click();await p.getByText("แปลหน้าที่มีข้อความครบแล้ว").waitFor();
  assert.match(await p.locator(".pdf-text").first().innerText(),/^TEST Solar/);
  await p.getByText("‹ ก่อนหน้า").click();assert.match(await p.locator(".pdf-text").first().innerText(),/^TEST Rainwater/);
  await p.getByText("บันทึกหน้านี้เป็นโน้ต").click();assert.match(await p.locator("#body").inputValue(),/field-study.pdf · หน้า 1/);
  await p.click("#toolShelf");await p.getByText("PDF reader · แปลและสรุปรายหน้า").click();
  await p.locator("dialog input[type=file]").setInputFiles({name:"field-study.pdf",mimeType:"application/pdf",buffer:pdf});
  await p.getByText("หน้า 1 / 2",{exact:true}).waitFor();await p.getByText("แก้ไของค์ประกอบในหน้านี้").click();
  await p.locator(".pdf-edit canvas").waitFor();assert.match(await p.locator(".pdf-edit + p, .pdf-controls + p").last().innerText(),/ข้อความ [1-9]\d* ชิ้น และรูปภาพ 1 ชิ้น/);
  const word=p.locator(".pdf-el.text").first();assert.match(await word.innerText(),/Rainwater/);
  await word.click();await p.keyboard.press("Control+A");await p.keyboard.type("EDITED");
  assert.equal(await word.innerText(),"EDITED");assert.match(await word.getAttribute("class"),/changed/);
  await p.locator("dialog select").last().selectOption("move");
  const img=p.locator(".pdf-el.image"),box=await img.boundingBox();
  await p.mouse.move(box.x+20,box.y+20);await p.mouse.down();await p.mouse.move(box.x+120,box.y+80,{steps:4});await p.mouse.up();
  assert.ok((await img.boundingBox()).x>box.x+90);assert.equal(await p.locator(".pdf-hole").count(),1);
  await img.click();await p.keyboard.press("Delete");assert.equal(await img.count(),0);
  const [file]=await Promise.all([p.waitForEvent("download"),p.getByText("ดาวน์โหลด PNG").click()]);
  assert.equal(file.suggestedFilename(),"field-study-p1-edited.png");
  p.once("dialog",d=>d.accept());await p.getByText("‹ ก่อนหน้า").isDisabled();
  await p.getByText("บันทึกหน้าที่แก้ลงกระดาน").click();await p.locator(".card",{hasText:"field-study-p1-edited.png"}).waitFor();
  console.log("PASS real two-page PDF, source highlights, summary, translation adapter with fixture, page attribution and note, page element editor");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
