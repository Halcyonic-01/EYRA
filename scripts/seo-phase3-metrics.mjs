import { chromium, devices } from "playwright";

const strict = process.argv.includes("--strict");
const paths = strict ? ["/products", "/", "/collections/rings", "/products/luna-anklet"] : [
  "/", "/products", "/collections/rings", "/collections/for-her", "/new-arrivals",
  "/products/celestial-band-ring", "/products/luna-anklet", "blocked",
];

async function measure(browser, path) {
  const context = await browser.newContext({ ...devices["Pixel 7"] });
  const page = await context.newPage();
  let prefetch = 0;
  page.on("request", (request) => {
    if (new URL(request.url()).searchParams.has("_rsc")) prefetch++;
  });
  const session = await context.newCDPSession(page);
  await session.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  await session.send("Network.enable");
  await session.send("Network.emulateNetworkConditions", {
    offline: false, latency: 100, downloadThroughput: 500000, uploadThroughput: 200000,
  });

  let blockedRequests = 0;
  if (path === "blocked") {
    await page.route(/clerk/i, (route) => {
      blockedRequests++;
      return route.abort();
    });
  }
  await page.addInitScript(() => {
    window.tbt = 0;
    window.lcp = 0;
    new PerformanceObserver((list) => {
      for (const task of list.getEntries()) window.tbt += Math.max(0, task.duration - 50);
    }).observe({ type: "longtask", buffered: true });
    new PerformanceObserver((list) => {
      window.lcp = list.getEntries().at(-1).startTime;
    }).observe({ type: "largest-contentful-paint", buffered: true });
  });
  const url = "http://localhost:3000" + (path === "blocked" ? "/" : path);
  const response = await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  const metrics = await page.evaluate(() => ({
    ttfb: performance.getEntriesByType("navigation")[0].responseStart,
    fcp: performance.getEntriesByName("first-contentful-paint")[0]?.startTime,
    lcp: window.lcp,
    tbt: window.tbt,
    clerk: performance.getEntriesByType("resource").filter((entry) => entry.name.includes("clerk")).length,
  }));
  console.log(JSON.stringify({
    path, prefetch, blockedRequests, status: response.status(), cache: response.headers()["x-nextjs-cache"], ...metrics,
  }));
  await context.close();
}

async function main() {
  const browser = await chromium.launch({ channel: "chrome" });
  try {
    for (let run = 0; run < 5; run++) {
      for (const path of paths) await measure(browser, path);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
