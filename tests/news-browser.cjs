const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage();let offline=false;
  await p.route(/https:\/\/(www\.matichon\.co\.th|feeds\.bbci\.co\.uk)\//,route=>{
    if(offline)return route.abort();
    const thai=route.request().url().includes("matichon");
    return route.fulfill({contentType:"application/xml",headers:{"Access-Control-Allow-Origin":"*"},body:"<rss><channel><item><title>"+(thai?"Thai fixture":"World fixture")+"</title><link>"+(thai?"https://www.matichon.co.th/region/1":"https://www.bbc.com/news/articles/1")+"</link><pubDate>Mon, 7 Dec 2026 01:00:00 GMT</pubDate></item></channel></rss>"});
  });
  await p.route(/https:\/\/(en\.yna\.co\.kr|japantoday\.com)\//,route=>route.request().url().includes("yna")
    ?route.fulfill({contentType:"application/xml",headers:{"Access-Control-Allow-Origin":"*"},body:"<rss><channel><item><title>Korea fixture</title><link>http://en.yna.co.kr/view/AEN1</link><pubDate>Mon, 7 Dec 2026 02:00:00 +0900</pubDate></item></channel></rss>"})
    :route.fulfill({contentType:"application/atom+xml",headers:{"Access-Control-Allow-Origin":"*"},body:'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Japan fixture</title><link href="https://japantoday.com/category/business/x"/><updated>2026-12-07T01:00:00Z</updated></entry></feed>'}));
  await p.goto(require("node:url").pathToFileURL(require("node:path").resolve(process.argv[2])).href);
  await p.getByText("Thai fixture").waitFor();await p.click("#worldNews");await p.getByText("World fixture").waitFor();
  await p.click("#koreaNews");await p.getByText("Korea fixture").waitFor();await p.click("#japanNews");await p.getByText("Japan fixture").waitFor();await p.click("#worldNews");
  offline=true;await p.click("#refreshNews");await p.getByText(/แสดงชุดที่เก็บไว้/).waitFor();assert.equal(await p.locator("#stories a").innerText(),"World fixture");
  await p.click("#resumeProject");await p.locator(".card").first().waitFor();
  await p.click("#goHome");assert.equal(await p.locator("#worldNews").getAttribute("aria-pressed"),"true");console.log("PASS feeds (RSS, Atom, http links), switching, cache, offline and navigation");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
