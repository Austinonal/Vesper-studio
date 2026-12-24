import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const query = process.argv[2];
if (!/^\d{1,2}\.\d{3},\d{2,3}\.\d{3}$/.test(query)) throw Error("Expected map center");
const home = await mkdtemp(join(tmpdir(), "trela-map-"));
process.env.API_ANYTHING_LOCAL_ONLY = "1";
process.env.API_ANYTHING_HOME = home;
try {
  const { runTrigger, closeBrowser } = await import("./node_modules/api-anything/dist/browser.js");
  try {
    const { exchanges, wait } = await runTrigger({
      url: "https://www.oshimaland.com/", profileDir: join(home, "profile"), timeoutMs: 55000,
      steps: [
        { action: "wait", ms: 1800 },
        { action: "fill", selector: "#geocoder-text", value: query },
        { action: "click", selector: "#geocoder-button" },
        { action: "wait", ms: 5000 }
      ]
    });
    if (wait.status !== 200) throw Error("Map unavailable");
    const points = {};
    const [lat, lng] = query.split(",").map(Number);
    for (const { request, response } of exchanges) {
      if (request.url !== "https://api.oshimaland.co.jp/map") continue;
      if (response?.status !== 200) throw Error("Map unavailable");
      for (const p of Object.values(JSON.parse(response.body).markers || {}).flat()) {
        if (/^[a-z0-9]{8}$/.test(p.key) && Math.abs(lat - p.latitude) < 0.1 && Math.abs(lng - p.longitude) < 0.1)
          points[p.key] = [p.latitude, p.longitude];
      }
    }
    process.stdout.write(JSON.stringify(points));
  } finally { await closeBrowser(); }
} finally { await rm(home, { recursive: true, force: true, maxRetries: 3 }); }
