import { test, expect, type Page } from "@playwright/test";
import robots from "../../app/robots";
import sitemap from "../../app/sitemap";
import { COLLECTIONS } from "../../config/collections";
import { SITE_URL, STATIC_PATHS } from "../../lib/seo";

// Crawler files, canonical URLs, indexing directives and the hero image.
// The local server runs with launch mode off; launch mode is covered by calling
// the robots and sitemap functions directly.

async function robotsMeta(page: Page) {
  const tag = page.locator('meta[name="robots"]');
  return (await tag.count()) ? tag.getAttribute("content") : null;
}

async function canonicalHref(page: Page) {
  const tag = page.locator('link[rel="canonical"]');
  return (await tag.count()) ? tag.getAttribute("href") : null;
}

test.describe("robots.txt and sitemap.xml", () => {
  test("robots.txt allows the store, keeps out server endpoints and points at the sitemap", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).toContain("User-Agent: *");
    expect(body).toContain("Allow: /");
    expect(body).toContain("Disallow: /api/");
    expect(body).toContain("Disallow: /ev/");
    expect(body).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  });

  test("the sitemap lists static pages, populated collections and products, and nothing private", async ({ request, page }) => {
    const res = await request.get("/sitemap.xml");
    expect(res.status()).toBe(200);
    const locs = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);

    for (const path of STATIC_PATHS) expect(locs).toContain(path === "/" ? SITE_URL : `${SITE_URL}${path}`);
    for (const c of COLLECTIONS) {
      const path = `/collections/${c.slug}`;
      await page.goto(path);
      const empty = (await page.locator("article").count()) === 0;
      expect(locs.includes(SITE_URL + path), path).toBe(!empty);
      expect(await robotsMeta(page)).toBe(empty ? "noindex, follow" : null);
      expect(await canonicalHref(page)).toBe(SITE_URL + path);
    }

    // Every product card on /products has its page in the sitemap.
    await page.goto("/products");
    const hrefs = await page.locator('article h3 a[href^="/products/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) expect(locs).toContain(`${SITE_URL}${href}`);
    expect(locs.filter((l) => l.includes("/products/"))).toHaveLength(hrefs.length);

    for (const loc of locs) {
      expect(loc.startsWith(SITE_URL)).toBe(true);
      expect(loc).not.toMatch(/\/(cart|checkout|wishlist|wallet|orders|account|sign-in|sign-up|api|review|payment-status|launching-soon)(\/|$)/);
    }
  });

  test("in launch mode robots.txt still allows crawling (so the noindex is seen) and the sitemap is empty", async () => {
    const before = process.env.LAUNCH_MODE;
    process.env.LAUNCH_MODE = "true";
    try {
      expect(robots()).toEqual({ rules: { userAgent: "*", allow: "/" } });
      expect(await sitemap()).toEqual([]);
    } finally {
      if (before === undefined) delete process.env.LAUNCH_MODE;
      else process.env.LAUNCH_MODE = before;
    }
  });
});

test.describe("canonical URLs", () => {
  const cases: [string, string][] = [
    ["/", SITE_URL],
    ["/products", `${SITE_URL}/products`],
    ["/products?utm_source=instagram", `${SITE_URL}/products`],
    ["/collections", `${SITE_URL}/collections`],
    ["/collections/rings", `${SITE_URL}/collections/rings`],
    ["/collections/rings?filter=for-her", `${SITE_URL}/collections/rings`],
    ["/about", `${SITE_URL}/about`],
    ["/refund-policy", `${SITE_URL}/refund-policy`],
  ];
  for (const [path, expected] of cases) {
    test(`${path} is canonical to ${expected}`, async ({ page }) => {
      await page.goto(path);
      expect(await canonicalHref(page)).toBe(expected);
      expect(await robotsMeta(page)).toBeNull();
    });
  }

  test("a product page is canonical to its own handle", async ({ page }) => {
    await page.goto("/products");
    const href = await page.locator('article h3 a[href^="/products/"]').first().getAttribute("href");
    await page.goto(href!);
    expect(await canonicalHref(page)).toBe(`${SITE_URL}${href}`);
  });
});

test.describe("noindex", () => {
  test("search results are noindex but followed, with no canonical", async ({ page }) => {
    await page.goto("/products?q=ring");
    expect(await robotsMeta(page)).toBe("noindex, follow");
    expect(await canonicalHref(page)).toBeNull();
  });

  for (const path of ["/cart", "/wishlist", "/sign-in", "/sign-up"]) {
    test(`${path} is noindex`, async ({ page }) => {
      await page.goto(path);
      expect(await robotsMeta(page)).toBe("noindex, nofollow");
      expect(await canonicalHref(page)).toBeNull();
    });
  }
});

test.describe("collection aliases", () => {
  for (const [from, to] of [
    ["/collections/necklaces", "/collections/pendants"],
    ["/collections/new", "/new-arrivals"],
  ]) {
    test(`${from} redirects permanently to ${to}`, async ({ request }) => {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status()).toBe(308);
      expect(new URL(res.headers()["location"], "http://x").pathname).toBe(to);
    });
  }
});

test("the homepage hero is a preloaded, optimised image", async ({ page }) => {
  await page.goto("/");
  const hero = page.locator('img[src*="Hero-bg.png"]');
  await expect(hero).toHaveCount(1);
  await expect(hero).toHaveAttribute("src", /\/_next\/image\?url=%2Fimages%2FHero-bg\.png/);
  await expect(hero).not.toHaveAttribute("loading", "lazy");
  // Preloaded from the head, at the same responsive sizes as the image.
  const preload = page.locator('link[rel="preload"][as="image"][imagesrcset*="Hero-bg.png"]');
  await expect(preload).toHaveCount(1);
  await expect(preload).toHaveAttribute("imagesizes", (await hero.getAttribute("sizes"))!);
  await expect(page.locator("video")).toHaveCount(0);
});
