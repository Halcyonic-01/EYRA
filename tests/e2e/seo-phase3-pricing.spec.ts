import { createServer } from "node:http";
import { expect, test } from "@playwright/test";

// Run against a production build pointed at the local read-only fixture.
// The fixture starts after the build, so invalidate any prebuilt HTML first.
test.skip(process.env.SEO_PRICE_FIXTURE !== "1", "requires the isolated pricing build");

test("price changes and expiry reach the catalogue, offers and feed", async ({ request, page }) => {
  const strict = process.env.EYRA_REQUIRE_SALE_PRICES === "true";
  let title = "Fixture Anklet";
  let contentReads = 0;
  let priceReads = 0;
  let unavailable = false;
  let price = 1711;
  let mrp = price;
  let protectedProduct = false;
  let active = false;
  let soldOut = false;
  const server = createServer((req, res) => {
    const url = new URL(req.url!, "http://localhost");
    const product = {
      id: "prod_fixture",
      title,
      description: "Anklet for the pricing fixture.",
      handle: "fixture-anklet",
      type: { value: "Anklets" },
      thumbnail: "/images/product-1.jpg",
      metadata: {
        eyra_require_sale: protectedProduct,
        seo_title: "Fixture title",
        seo_description: "Fixture description",
        image_alt: { "/images/product-1.jpg": "Anklet detail" },
      },
      options: soldOut ? [{ id: "size", title: "Size", values: [{ value: "12" }] }] : [],
      variants: [{
        id: "variant_fixture",
        title: "Default",
        options: soldOut ? [{ option_id: "size", value: "12" }] : [],
        manage_inventory: soldOut,
        inventory_quantity: soldOut ? -1 : 0,
        calculated_price: {
          currency_code: "inr",
          original_amount: mrp,
          calculated_amount: price,
          calculated_price: active ? { price_list_type: "sale", price_list_id: "pl_fixture" } : {},
        },
      }],
    };
    res.setHeader("Content-Type", "application/json");
    if (url.pathname === "/store/regions") {
      res.end(JSON.stringify({ regions: [{ id: "reg_fixture", currency_code: "inr" }] }));
    } else if (url.pathname === "/store/products") {
      const fields = url.searchParams.get("fields") ?? "";
      if (unavailable && fields.includes("calculated_price")) {
        res.writeHead(503).end("{}");
        return;
      }
      if (!fields.includes("calculated_price")) {
        contentReads++;
        // The unpriced projection cannot supply a transaction price.
        res.end(JSON.stringify({ products: [{ ...product, variants: [{ id: "variant_fixture", title: "Default", options: product.variants[0].options }] }], count: 1 }));
        return;
      }
      if (fields.includes("variants.id")) priceReads++;
      res.end(JSON.stringify({ products: [product], count: 1 }));
    } else {
      res.writeHead(404).end("{}");
    }
  });

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(19090, "127.0.0.1", resolve);
  });

  const invalidate = async () => {
    const result = await request.post("/api/revalidate", {
      headers: { "x-revalidate-secret": "seo3-test" },
      data: { tag: "products" },
    });
    expect(result.status()).toBe(200);
  };
  const check = async () => {
    for (const path of ["/", "/products", "/collections/anklets", "/products/fixture-anklet"]) {
      const response = await request.get(path);
      const html = await response.text();
      if (protectedProduct) expect(response.headers()["cache-control"]).toContain("no-store");
      if (protectedProduct && !active) {
        expect(response.status()).toBe(path.startsWith("/products/") ? 404 : 200);
        expect(html).not.toContain(title);
        if (path === "/collections/anklets") expect(html).toContain('content="noindex, follow"');
        continue;
      }
      expect(response.status()).toBe(200);
      expect(html.includes(title), path).toBe(true);
      expect(html).toContain(String(price));
      if (active) expect(html).toContain(String(mrp));
      if (path.startsWith("/products/")) {
        const schema = html.match(/<script type="application\/ld\+json">(.*?)<\/script>/);
        expect(JSON.parse(schema![1])[0].offers).toMatchObject({ price, priceCurrency: "INR" });
      }
    }
    const sitemap = await request.get("/sitemap.xml");
    expect((await sitemap.text()).includes("/collections/anklets")).toBe(!protectedProduct || active);
    const feed = await request.get("/feeds/google.xml");
    expect(feed.headers()["cache-control"]).toContain("no-store");
    const xml = await feed.text();
    if (protectedProduct && !active) {
      expect(xml).not.toContain("variant_fixture");
      return;
    }
    expect(xml).toContain(`<g:price>${price}.00 INR</g:price>`);
    if (active) expect(xml).toContain(`<g:maximum_retail_price>${mrp}.00 INR</g:maximum_retail_price>`);
  };

  try {
    if (strict) {
      protectedProduct = active = true;
      mrp = 2999;
      price = 1399;
    }
    await invalidate();
    await check();
    const redirect = await request.get("/collections/necklaces", { maxRedirects: 0 });
    expect(redirect.status()).toBe(308);
    expect(new URL(redirect.headers().location, "http://localhost").pathname).toBe("/collections/pendants");
    if (!strict) {
      expect((await request.get("/products")).headers()["x-nextjs-cache"]).toBe("HIT");
      price = mrp = 1811;
      await invalidate();
      await check();
    }
    protectedProduct = active = true;
    mrp = 2999;
    price = 1399;
    await check();
    const previousContentReads = contentReads;
    const previousPriceReads = priceReads;
    mrp = 3999;
    price = 1499;
    await check();
    expect(contentReads).toBe(previousContentReads);
    expect(priceReads).toBeGreaterThan(previousPriceReads);
    title = "Updated Anklet";
    await invalidate();
    await check();
    expect(contentReads).toBeGreaterThan(previousContentReads);
    soldOut = true;
    await invalidate();
    await page.goto("/products");
    await expect(page.locator("article").getByRole("button", { name: "Sold out" })).toBeDisabled();
    await page.goto("/products/fixture-anklet");
    await expect(page.getByRole("button", { name: "Buy now" })).toHaveCount(0);
    await page.goto("/products/fixture-anklet?variant=variant_fixture");
    await expect(page).toHaveTitle("Fixture title | EYRA");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", "Fixture description");
    await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute("content", "Anklet detail");
    await expect(page.getByRole("img", { name: "Anklet detail" }).first()).toBeVisible();
    await expect(page.getByRole("radio", { name: /12, sold out/ })).toHaveAttribute("aria-checked", "true");
    await expect(page.getByRole("button", { name: "Buy now" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sold out" }).first()).toBeDisabled();
    await expect(page.getByText("₹1,499", { exact: true }).first()).toBeVisible();
    await expect(page.locator("main section").first().locator("s")).toContainText("₹3,999");
    expect(await (await request.get("/feeds/google.xml")).text()).toContain("<g:availability>out_of_stock</g:availability>");
    soldOut = false;
    unavailable = true;
    const unavailablePage = await request.get("/products");
    expect(await unavailablePage.text()).not.toContain(title);
    expect((await request.get("/feeds/google.xml")).status()).toBe(503);
    unavailable = false;
    active = false;
    price = mrp;
    await check();
  } finally {
    server.closeAllConnections();
    server.close();
  }
});
