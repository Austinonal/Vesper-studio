// Command router end to end: served over http (as by the launcher) with /api/wiki and /api/open mocked.
const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
  try{
    const p=await browser.newPage(),opened=[],errors=[];p.on("pageerror",e=>errors.push(e.message));
    await p.route("http://localhost/**",route=>{
      const url=new URL(route.request().url());
      if(url.pathname==="/api/wiki"){
        assert.equal(route.request().headers()["x-vesper"],"wiki");
        return route.fulfill({json:{title:"ดาวอังคาร ("+url.searchParams.get("lang")+")",extract:"ดาวอังคารเป็นดาวเคราะห์ลำดับที่สี่. มีสีแดง.",url:"https://th.wikipedia.org/wiki/x"}});
      }
      if(url.pathname==="/api/open"){opened.push(route.request().postDataJSON().url);return route.fulfill({json:{opened:true}});}
      return route.fulfill({path:process.argv[2],contentType:"text/html"});
    });
    await p.route(/^https:/,route=>route.abort());
    await p.goto("http://localhost/");
    const run=async text=>{await p.fill("#homePrompt",text);await p.press("#homePrompt","Enter");};
    await run("หาข้อมูลดาวอังคาร แล้วจดโน้ต");
    const card=p.locator(".card.note",{hasText:"ดาวอังคาร (th)"});await card.waitFor();
    await p.click("#goHome");await run("หาข้อมูลดาวอังคาร");
    assert.match(await p.locator("dialog textarea").inputValue(),/ดาวเคราะห์.*\n\nที่มา: https:\/\/th\.wikipedia\.org/s);
    await p.click("#closeDialog");await p.click("#goHome");await run("เปิด https://example.org/page");
    await p.waitForFunction(()=>true);await p.waitForTimeout(200);assert.deepEqual(opened,["https://example.org/page"]);
    await run("เปิด google maps ร้านกาแฟ");await p.waitForFunction(()=>true);await p.waitForTimeout(200);
    assert.deepEqual(opened.at(-1),"https://www.google.com/maps/search/"+encodeURIComponent("ร้านกาแฟ"));
    await run("ช่วยเปิดข่าวการเงินหน่อย");assert.equal(await p.locator("#financeNews").getAttribute("aria-pressed"),"true");
    await run("ค้นพันทิป รีวิวมือถือ");await p.locator("#pantipPage").waitFor();await p.waitForTimeout(200);
    assert.equal(opened.at(-1),"https://pantip.com/search?q="+encodeURIComponent("รีวิวมือถือ"));
    await p.click("#railHome");
    assert.deepEqual(errors,[]);console.log("PASS router: wiki → note chain, wiki draft, open link, named site, keyword intents (news, pantip)");
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
