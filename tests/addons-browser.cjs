const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.TRELA_BROWSER});
  try{
    const p=await browser.newPage({reducedMotion:"reduce"});
    p.setDefaultTimeout(6500);
    await p.setContent("<p>Garden study</p>");
    const pdf=await p.pdf();
    await p.route("**/*",r=>{
      const u=new URL(r.request().url());
      if(u.origin!=="http://127.0.0.1:48731")return r.abort();
      const file=path.join(__dirname,"..",u.pathname==="/"?"index.html":u.pathname);
      return fs.existsSync(file)?r.fulfill({path:file}):r.abort();
    });
    await p.route("**/api/pdf2zh/en/th",r=>r.fulfill({contentType:"application/pdf",body:pdf}));
    p.on("dialog",d=>d.accept());
    await p.goto("http://127.0.0.1:48731/");
    await p.click("#resumeProject");
    for(const theme of ["hud","light","classic","crimson"]){
      await p.evaluate(t=>{state.theme=t;render();pdfReader();},theme);
      await p.locator("dialog input[type=file]").setInputFiles({name:"study.pdf",mimeType:"application/pdf",buffer:pdf});
      const translate=p.getByText("PDFMathTranslate · แปลเป็น PDF");
      const [file]=await Promise.all([p.waitForEvent("download"),translate.click()]);
      assert.equal(file.suggestedFilename(),"study-th.pdf");
      assert(await p.locator(".pdf-controls").first().evaluate(e=>e.scrollWidth<=e.clientWidth+1));
      await p.evaluate(()=>document.querySelector("dialog").close());
      console.log("PASS",theme);
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
