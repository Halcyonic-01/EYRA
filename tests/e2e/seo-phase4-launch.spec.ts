import { expect, test } from "@playwright/test";
import { SITE_URL } from "../../lib/seo";

// Use SEO_LAUNCH_SMOKE=on against an isolated server running with LAUNCH_MODE=true.
// The normal regression run checks the shop after launch.
const launch = process.env.SEO_LAUNCH_SMOKE === "on";

test("launch mode and crawler endpoints agree on whether the shop is open", async ({ request, page }) => {
  const robots = await request.get("/robots.txt");
  const sitemap = await request.get("/sitemap.xml");
  const feed = await request.get("/feeds/google.xml");
  for (const response of [robots, sitemap, feed]) expect(response.status()).toBe(200);
  expect(await robots.text()).toContain("Allow: /");
  const urls = await sitemap.text();
  const xml = await feed.text();
  expect(feed.headers()["cache-control"]).toContain("no-store");
  expect(xml).toContain("<rss");

  if (launch) {
    expect(await robots.text()).not.toContain("Sitemap:");
    expect(urls).not.toContain("<loc>");
    expect(xml).not.toContain("<item>");
    for (const path of ["/", "/products", "/collections/rings", "/products/luna-anklet", "/orders"]) {
      await page.goto(path);
      await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, nofollow");
      await expect(page.getByRole("timer")).toBeVisible();
      await expect(page.locator("nav, footer, script[src*='clerk']")).toHaveCount(0);
    }
    return;
  }

  expect(await robots.text()).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  expect(urls).toContain(`<loc>${SITE_URL}/products</loc>`);
  for (const path of ["/", "/products", "/collections"]) {
    await page.goto(path);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", path === "/" ? SITE_URL : SITE_URL + path);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.getByRole("timer")).toHaveCount(0);
  }
  await page.goto("/products");
  const first = page.locator('article h3 a[href^="/products/"]').first();
  await expect(first).toBeVisible();
  const href = await first.getAttribute("href");
  expect(urls).toContain(`<loc>${SITE_URL}${href}</loc>`);
  await page.goto(href!);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", SITE_URL + href);
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});
