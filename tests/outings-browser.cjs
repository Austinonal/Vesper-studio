const assert = require("node:assert/strict");
const {pathToFileURL} = require("node:url");
const {resolve} = require("node:path");
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || "playwright");

(async () => {
  const browser = await chromium.launch({executablePath: process.env.VESPER_BROWSER});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    await page.clock.install({time: new Date("2026-12-07T03:00:00Z")});
    await page.route("https://**/*", route => route.abort());
    await page.goto(pathToFileURL(resolve(process.argv[2])).href);
    const cards = page.locator(".outing");
    await cards.first().waitFor();
    assert.equal(await cards.count(), 3);
    assert.equal(await cards.locator("a").count(), 9);
    assert.equal(await page.locator("#outingList").evaluate(n => n.scrollWidth <= n.clientWidth), true);
    for (const [day, count] of [["2027-02-28T16:59:00Z", 3], ["2027-02-28T17:00:00Z", 1]]) {
      await page.clock.setSystemTime(new Date(day));
      await page.evaluate(() => renderOutings());
      assert.equal(await cards.count(), count);
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
