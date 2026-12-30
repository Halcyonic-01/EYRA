import { test, expect, type Page } from "@playwright/test";
import { SITE_URL } from "../../lib/seo";

// Structured data, listing image loading and accessibility fixes.

type Ld = Record<string, unknown> & { "@type": string };

async function jsonLd(page: Page): Promise<Ld[]> {
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  return blocks.flatMap((b) => JSON.parse(b) as Ld | Ld[]);
}

async function firstProductHref(page: Page) {
  await page.goto("/products");
  return (await page.locator('article h3 a[href^="/products/"]').first().getAttribute("href"))!;
}

test.describe("structured data", () => {
  test("the homepage describes the organization and the site search", async ({ page }) => {
    await page.goto("/");
    const ld = await jsonLd(page);
    const org = ld.find((d) => d["@type"] === "Organization")!;
    expect(org).toMatchObject({ name: "EYRA", url: SITE_URL });
    expect(String(org.logo)).toMatch(/^https:\/\//);
    const site = ld.find((d) => d["@type"] === "WebSite")!;
    expect(JSON.stringify(site.potentialAction)).toContain(`${SITE_URL}/products?q={search_term_string}`);
  });

  test("a product page has a product in INR at its real price, with brand, shipping, returns and breadcrumbs", async ({ page }) => {
    const href = await firstProductHref(page);
    await page.goto(href);
    const ld = await jsonLd(page);
    const product = ld.find((d) => d["@type"] === "Product" || d["@type"] === "ProductGroup")!;
    expect(product).toBeTruthy();
    expect(product.brand).toMatchObject({ name: "EYRA" });
    expect(product.url).toBe(`${SITE_URL}${href}`);

    const offers = product["@type"] === "ProductGroup"
      ? (product.hasVariant as Ld[]).map((v) => v.offers as Ld)
      : ([] as Ld[]).concat(product.offers as Ld | Ld[]);
    expect(offers.length).toBeGreaterThan(0);
    for (const o of offers) {
      expect(o.priceCurrency).toBe("INR");
      expect(o.price).toBeGreaterThan(0);
      expect(["https://schema.org/InStock", "https://schema.org/OutOfStock"]).toContain(o.availability);
      expect(o.hasMerchantReturnPolicy).toMatchObject({ merchantReturnDays: 15, applicableCountry: "IN" });
      expect(o.shippingDetails).toMatchObject({ shippingDestination: { addressCountry: "IN" } });
    }

    const crumbs = ld.find((d) => d["@type"] === "BreadcrumbList")!;
    const list = crumbs.itemListElement as { position: number; item: string }[];
    expect(list[0].item).toBe(`${SITE_URL}/`);
    expect(list.at(-1)!.item).toBe(`${SITE_URL}${href}`);
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    expect(await trail.getByRole("link").evaluateAll((links) => links.map((link) => link.getAttribute("href"))))
      .toEqual(list.slice(0, -1).map((entry) => new URL(entry.item).pathname));
    await expect(trail.locator('[aria-current="page"]')).toHaveText(String(product.name));
    await expect(page.getByRole("navigation", { name: "Product guides" }).getByText("Jewellery care"))
      .toHaveAttribute("href", "/authenticity-and-care#care");
  });

  test("no rating is claimed without approved reviews", async ({ page }) => {
    await page.goto(await firstProductHref(page));
    const product = (await jsonLd(page)).find((d) => d["@type"] === "Product" || d["@type"] === "ProductGroup")!;
    const reviewCount = await page.getByText(/\d+ reviews?/i).count();
    if (reviewCount === 0) expect(product.aggregateRating).toBeUndefined();
  });

  test("a collection page has breadcrumbs", async ({ page }) => {
    await page.goto("/collections/rings");
    const trail = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(trail.getByRole("link", { name: "Collections" })).toHaveAttribute("href", "/collections");
    await expect(trail.locator('[aria-current="page"]')).toHaveText("Rings");
    const crumbs = (await jsonLd(page)).find((d) => d["@type"] === "BreadcrumbList")!;
    expect((crumbs.itemListElement as { item: string }[]).map((i) => i.item)).toEqual([
      `${SITE_URL}/`,
      `${SITE_URL}/collections`,
      `${SITE_URL}/collections/rings`,
    ]);
  });
});

test("the first row of product images loads at once, the rest lazily", async ({ page }) => {
  await page.goto("/products");
  const imgs = page.locator("article img:not([aria-hidden])");
  expect(await imgs.count()).toBeGreaterThan(4);
  for (const i of [0, 1]) {
    await expect(imgs.nth(i)).toHaveAttribute("loading", "eager");
    await expect(imgs.nth(i)).toHaveAttribute("fetchpriority", "high");
  }
  for (const i of [2, 3]) {
    await expect(imgs.nth(i)).toHaveAttribute("loading", "eager");
    await expect(imgs.nth(i)).not.toHaveAttribute("fetchpriority", "high");
  }
  await expect(imgs.nth(4)).toHaveAttribute("loading", "lazy");
});

test.describe("accessibility", () => {
  test("product card titles sit under an H2, and the footer columns are H2s", async ({ page }) => {
    await page.goto("/products");
    const levels = await page.locator("main h1, main h2, main h3").evaluateAll((els) => els.map((e) => Number(e.tagName[1])));
    expect(levels.indexOf(2)).toBeGreaterThan(-1);
    expect(levels.indexOf(2)).toBeLessThan(levels.indexOf(3));
    await expect(page.locator("footer h3")).toHaveCount(0);
    await expect(page.locator("footer h2").first()).toBeAttached();
  });

  test("the homepage search box has its own name, apart from the header search button", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("searchbox", { name: "Search the shop" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Search products" })).toBeVisible();
  });

  test("the empty cart page has a level-one heading", async ({ page }) => {
    await page.goto("/cart");
    await expect(page.getByRole("heading", { level: 1, name: "Your cart is empty" })).toBeVisible();
  });
});
