import { expect, test } from "@playwright/test";
import type { DetailProduct } from "../../lib/products";
import { feedXml } from "../../lib/merchant-feed";
import { merchantAttributes } from "../../lib/merchant-attributes";
import { productSchema } from "../../lib/structured-data";

const product: DetailProduct = {
  id: "sample", name: "Sample", description: "Description from Medusa",
  price: 100, originalPrice: 150, type: "anklet", inStock: 1,
  images: ["/images/front.jpg"], sizes: [], specs: [], rating: 0, reviewCount: 0,
  variants: [
    { id: "a", title: "Single", options: { Pack: "Single" }, price: 100, originalPrice: 150, inStock: 1 },
    { id: "b", title: "Pair", options: { Pack: "Pair" }, price: 200, originalPrice: 200, inStock: 0 },
  ],
};

test("missing photographs and descriptions never produce invented listings", () => {
  const missing = { ...product, hasPlaceholderImage: true };
  expect(feedXml([missing, { ...product, description: " " }])).not.toContain("<item>");
  expect(productSchema(missing, null)).not.toHaveProperty("image");
  const xml = feedXml([{ ...missing, variants: [{ ...product.variants![0], thumbnail: "/real.jpg" }] }]);
  expect(xml).toContain("<g:image_link>https://www.eyra.org.in/real.jpg</g:image_link>");
  expect(xml).not.toContain("front.jpg");
  const selected = { ...product, variants: [{ ...product.variants![0], thumbnail: "/real.jpg" }] };
  expect(productSchema(selected, null, "a").image).toEqual([
    "https://www.eyra.org.in/real.jpg", "https://www.eyra.org.in/images/front.jpg",
  ]);
});

test("only supplied attributes are published and variant identifiers are validated", () => {
  const xml = feedXml([product]);
  for (const tag of ["color", "material", "age_group", "gender", "condition", "identifier_exists", "gtin", "mpn"]) {
    expect(xml).not.toContain(`<g:${tag}>`);
  }
  const merchant = merchantAttributes({ color: "Blue", age_group: "adult", condition: "used", identifier_exists: false },
    { ean: "4006381333931", material: "Steel" });
  const verified = feedXml([{ ...product, variants: [{ ...product.variants![0], merchant }] }]);
  expect(verified).toContain("<g:gtin>4006381333931</g:gtin>");
  expect(verified).toContain("<g:color>Blue</g:color>");
  expect(verified).toContain("<g:material>Steel</g:material>");
  expect(verified).not.toContain("<g:identifier_exists>no");
  expect(merchantAttributes({ gtin: "4006381333932" }).gtin).toBeUndefined();
});

test("variant URLs, prices, availability and grouping match the selected options", () => {
  const xml = feedXml([product]);
  const items = xml.split("<item>").slice(1);
  expect(items).toHaveLength(2);
  for (const item of items) {
    expect(item).toContain("<g:item_group_id>sample</g:item_group_id>");
    expect(item).toContain("<g:item_group_title>Sample</g:item_group_title>");
  }
  expect(items[1]).toContain("<g:variant_option><g:name>Pack</g:name><g:value>Pair</g:value></g:variant_option>");
  expect(items[1]).toContain("/products/sample?variant=b");
  expect(items[1]).toContain("<g:price>200.00 INR</g:price>");
  expect(items[1]).toContain("<g:availability>out_of_stock</g:availability>");
  expect(items[1]).not.toContain("maximum_retail_price");
  expect(items[0]).toContain("<g:maximum_retail_price>150.00 INR</g:maximum_retail_price>");
  expect(xml).not.toContain("sale_price");
});

test("every Merchant link shows the advertised variant, price, stock and primary photo", async ({ page }) => {
  test.skip(process.env.SEO_FEED_AUDIT !== "1", "run against the launch-ready catalogue");
  test.setTimeout(180_000);
  await page.goto("/products");
  const items = await page.evaluate(async () => {
    const response = await fetch("/feeds/google.xml");
    const xml = new DOMParser().parseFromString(await response.text(), "application/xml");
    if (!response.ok || xml.querySelector("parsererror")) throw new Error("Invalid Merchant XML");
    return Array.from(xml.querySelectorAll("item"), (item) => {
      const value = (name: string) => item.getElementsByTagName("g:" + name)[0]?.textContent;
      return {
        id: value("id"), link: value("link"), image: value("image_link"),
        price: value("price"), mrp: value("maximum_retail_price"), stock: value("availability"),
        options: Array.from(item.getElementsByTagName("g:variant_option"), (option) =>
          option.getElementsByTagName("g:value")[0].textContent),
      };
    });
  });
  expect(items.length).toBeGreaterThan(0);
  expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
  for (const item of items) {
    const url = new URL(item.link!);
    expect(url.origin).toBe("https://www.eyra.org.in");
    expect(url.searchParams.get("variant")).toBe(item.id);
    const response = await page.goto(url.pathname + url.search, { waitUntil: "domcontentloaded" });
    expect(response?.status(), url.pathname).toBe(200);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", url.origin + url.pathname);
    const offers = await page.locator('script[type="application/ld+json"]').evaluateAll((scripts) =>
      scripts.flatMap((script) => JSON.parse(script.textContent!))
        .flatMap((data) => data.hasVariant?.map((v: { offers: unknown }) => v.offers) ?? data.offers ?? [])
    );
    const offer = offers.find((entry) => entry.sku === item.id);
    expect(offer).toMatchObject({
      url: item.link, priceCurrency: "INR", price: Number.parseFloat(item.price!),
      availability: item.stock === "in_stock" ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    });
    const details = page.locator("main section").first();
    const price = Number.parseFloat(item.price!);
    await expect(details.getByText(`₹${price.toLocaleString("en-IN")}`, { exact: true }).first()).toBeVisible();
    expect(item.price).toMatch(/^\d+\.\d{2} INR$/);
    if (item.mrp) expect(item.mrp).toMatch(/^\d+\.\d{2} INR$/);
    if (item.mrp && Number.parseFloat(item.mrp) > price) {
      await expect(details.locator("s").first()).toContainText(Number.parseFloat(item.mrp).toLocaleString("en-IN"));
    } else {
      await expect(details.locator("s")).toHaveCount(0);
    }
    const photo = details.getByRole("button", { name: "View image full screen" }).locator("img:not([aria-hidden=true])");
    const src = new URL((await photo.getAttribute("src"))!, url.origin);
    expect(new URL(src.searchParams.get("url") ?? src.href, url.origin).href).toBe(item.image);
    for (const option of item.options) {
      await expect(details.locator('[role="radio"][aria-checked="true"]').filter({ hasText: option! })).toHaveCount(1);
    }
    await expect(details.getByRole("button", { name: "Buy now" })).toHaveCount(item.stock === "in_stock" ? 1 : 0);
  }
});
