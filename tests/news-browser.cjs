const assert=require("node:assert/strict");
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||"playwright");
const now=new Date(),hourAgo=new Date(now-60e3),yesterday=new Date(now-86400e3);
const rss=items=>"<rss><channel>"+items.map(([title,link,date])=>"<item><title>"+title+"</title><link>"+link+"</link><pubDate>"+date.toUTCString()+"</pubDate></item>").join("")+"</channel></rss>";
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.VESPER_BROWSER});
 try{
  const p=await browser.newPage();let offline=false;
  const feeds={
    "www.thairath.co.th":rss([["Thai fixture","https://www.thairath.co.th/news/local/1",now],["Thai earlier","https://www.thairath.co.th/news/local/0",hourAgo],["Thai yesterday","https://www.thairath.co.th/news/local/9",yesterday],["Not Thairath","https://evil.example/news",now]]),
    "www.matichon.co.th":rss([["Matichon fixture","https://www.matichon.co.th/region/news_1",new Date(now-120e3)],["Matichon off-section","https://www.matichon.co.th/politics/news_2",now]]),
    "feeds.bbci.co.uk":rss([["World fixture","https://www.bbc.com/news/articles/1",new Date("2026-12-07T01:00:00Z")]]),
    "en.yna.co.kr":rss([["Korea fixture","http://en.yna.co.kr/view/AEN1",now]]),
    "www.koreatimes.co.kr":rss([["Korea Times fixture","https://www.koreatimes.co.kr/southkorea/1",hourAgo]]),
    "japantoday.com":'<feed xmlns="http://www.w3.org/2005/Atom"><entry><title>Japan fixture</title><link href="https://japantoday.com/category/business/x"/><updated>'+now.toISOString()+'</updated></entry></feed>',
    "www.japantimes.co.jp":rss([["Japan Times fixture","https://www.japantimes.co.jp/news/1",now]]),
    "english.kyodonews.net":rss([["Kyodo fixture","https://english.kyodonews.net/news/1",hourAgo]]),
    "www.cnbc.com":rss([["Markets fixture","https://www.cnbc.com/2026/12/09/stocks.html",now]]),
    "news.google.com":rss([["NewJeans fixture - Soompi","https://news.google.com/rss/articles/CBMiAbc?oc=5",now],["Not an article","https://news.google.com/topics/x",now]])
  };
  await p.route(/^https:\/\//,route=>{
    const body=feeds[new URL(route.request().url()).hostname];
    if(offline||!body||(route.request().url().includes("news.google.com")&&!route.request().url().includes("NewJeans")))return route.abort();  // KBS World stays down: the tab still shows the other outlets
    return route.fulfill({contentType:"application/xml",headers:{"Access-Control-Allow-Origin":"*"},body});
  });
  await p.goto(require("node:url").pathToFileURL(require("node:path").resolve(process.argv[2])).href);
  await p.getByText("Thai fixture").waitFor();
  assert.deepEqual(await p.locator("#stories a").allInnerTexts(),["Thai fixture","Thai earlier","Matichon fixture"],"today only, newest first, Thairath and Matichon region");
  await p.click("#koreaNews");await p.getByText("Korea Times fixture").waitFor();
  assert.deepEqual(await p.locator("#stories a").allInnerTexts(),["Korea fixture","Korea Times fixture"]);
  assert.match(await p.locator("#newsStatus").innerText(),/โหลดไม่ได้: KBS World/);
  assert.equal(await p.locator("#stories a").first().getAttribute("href"),"https://en.yna.co.kr/view/AEN1");
  await p.click("#japanNews");await p.getByText("Kyodo fixture").waitFor();assert.equal(await p.locator("#stories article").count(),3);
  await p.locator("#stories .like").first().click();
  assert.equal(await p.locator("#stories .like").first().getAttribute("aria-pressed"),"true");
  await p.click("#financeNews");await p.getByText("Markets fixture").waitFor();
  assert.match(await p.locator("#newsStatus").innerText(),/โหลดไม่ได้: MarketWatch, Yahoo Finance, The Guardian, Google News/);
  await p.click("#newjeansNews");await p.getByText("NewJeans fixture - Soompi").waitFor();
  assert.deepEqual(await p.locator("#stories a").allInnerTexts(),["NewJeans fixture - Soompi"],"two Google News queries merge into one story");
  await p.click("#worldNews");await p.getByText("World fixture").waitFor();
  offline=true;await p.click("#refreshNews");await p.getByText(/แสดงชุดที่เก็บไว้/).waitFor();assert.equal(await p.locator("#stories a").innerText(),"World fixture");
  await p.click("#newsArchive");await p.getByText("Japan fixture").waitFor();
  assert.equal(await p.locator("#dialogBody .news-archive article").count(),1,"liked tab");
  await p.locator(".seg-tabs button",{hasText:"ไทย"}).click();
  assert.deepEqual(await p.locator(".news-archive a").allInnerTexts(),["Matichon fixture","Thai earlier","Thai fixture"],"day read from start to end");
  await p.locator("#dialogBody select").selectOption({index:1});
  assert.deepEqual(await p.locator(".news-archive a").allInnerTexts(),["Thai yesterday"]);
  await p.locator(".seg-tabs button",{hasText:"ถูกใจ"}).click();await p.locator(".news-archive .like").click();
  await p.getByText("ยังไม่มีข่าวที่ถูกใจ").waitFor();await p.click("#closeDialog");
  await p.reload();await p.click("#japanNews");
  assert.equal(await p.locator("#stories .like[aria-pressed=true]").count(),0,"unlike persisted");
  await p.click("#resumeProject");await p.locator(".card").first().waitFor();
  await p.click("#goHome");assert.equal(await p.locator("#japanNews").getAttribute("aria-pressed"),"true");
  // Hosted on GitHub Pages: headlines come from the workflow's same-site copy, not the blocked outlet.
  const h=await browser.newPage();
  await h.route(/^https:\/\//,route=>{const path=new URL(route.request().url()).pathname;
    return path==="/Vesper-studio/"?route.fulfill({path:process.argv[2],contentType:"text/html"})
      :path==="/Vesper-studio/news/th0.xml"?route.fulfill({contentType:"application/xml",body:rss([["Pages snapshot","https://www.thairath.co.th/news/local/5",now]])}):route.abort();});
  await h.goto("https://vesper.test/Vesper-studio/");await h.getByText("Pages snapshot").waitFor();
  console.log("PASS news: multi-outlet tabs, today's list, likes, archive by day, offline, navigation and Pages snapshot");
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
