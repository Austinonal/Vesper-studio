const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const {pathToFileURL}=require("node:url");
const {resolve}=require("node:path");
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
  try{
    const p=await browser.newPage();
    await p.context().route("https://**/*",route=>route.fulfill({contentType:"text/html",body:"<p>Frame loaded</p>"}));
    await p.goto(pathToFileURL(resolve(process.argv[2])).href);
    await p.click("#quickView");
    const address=p.locator(".view-address input");
    async function open(value){await address.fill(value);await address.press("Enter");}
    await open("youtu.be/M7lc1UVf-VE");
    assert.equal(await p.locator(".view-screen a").getAttribute("href"),"https://youtu.be/M7lc1UVf-VE");
    await open("https://example.com");assert.equal(await p.locator("iframe").getAttribute("sandbox"),"allow-scripts allow-forms");
    await open("javascript:alert(1)");assert.match(await p.locator("#dialog [role=status]").innerText(),/https/);
    await open("ดนตรี jazz");assert.match(await p.locator("#dialog [role=status]").innerText(),/Start Vesper/);
    await p.route("http://127.0.0.1:48731/",r=>r.fulfill({path:resolve(process.argv[2]),contentType:"text/html"}));
    await p.route("**/api/video-search?*",r=>r.fulfill({json:[{id:"_P7UZTvGkN8",title:"Jazz test"}]}));
    await p.goto("http://127.0.0.1:48731/");await p.locator("#railTools + #quickView").click();
    await open("jazz");await p.getByText("Jazz test",{exact:true}).click();
    await p.frameLocator(".view-screen iframe").getByText("Frame loaded").waitFor();
    const frameURL=await p.locator(".view-screen iframe").getAttribute("src");
    assert.equal(await p.locator(".view-result a").getAttribute("href"),"https://youtu.be/_P7UZTvGkN8");
    await open("https://youtu.be/_P7UZTvGkN8?si=2GGSuPxa43XGEYnz");
    assert.equal(await p.locator(".view-screen iframe").getAttribute("src"),frameURL);
    await p.click("#closeDialog");await p.locator("iframe").waitFor({state:"detached"});
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
