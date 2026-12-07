const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const assert=require("node:assert/strict"),path=require("node:path"),{pathToFileURL}=require("node:url");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage();p.setDefaultTimeout(12000);
  await p.setContent('<p style="break-after:page">Rainwater supports the garden. Garden roots store moisture. This is the first page.</p><p>Solar panels power the studio. Solar storage improves reliability.</p>');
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
  console.log("PASS real two-page PDF, source highlights, summary, translation adapter with fixture, page attribution and note");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
