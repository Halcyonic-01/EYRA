import { test, expect } from "@playwright/test";
import { sellingPrice } from "../../lib/selling-price";
import { feedXml } from "../../lib/merchant-feed";
import { productSchema } from "../../lib/structured-data";
import type { DetailProduct } from "../../lib/products";

const sale = {
  currency_code: "inr", calculated_amount: 1399, original_amount: 2999,
  calculated_price: { price_list_type: "sale", price_list_id: "pl_active" },
};

test("only genuine Sale prices supply MRP, with no markup on older products", () => {
  expect(sellingPrice(sale, true)).toEqual({ price: 1399, originalPrice: 2999 });
  const base = { ...sale, calculated_price: undefined, calculated_amount: 2999 };
  expect(sellingPrice(base, false)).toEqual({ price: 2999, originalPrice: 2999 });
  expect(sellingPrice(base, true)).toBeNull();
  expect(sellingPrice({ ...sale, original_amount: 1000 }, true)).toBeNull();
  expect(sellingPrice({ ...sale, currency_code: "usd" }, false)).toBeNull();
  expect(sellingPrice(null, true)).toBeNull();
});

test("search strikes through genuine MRP and hides an equal price", async ({ page }) => {
  await page.route("**/api/search?*", (route) => route.fulfill({
    json: {
      query: "ring", total: 2, mode: "exact",
      suggestions: [
        { id: "a", name: "Ring A", price: 1399, originalPrice: 2999, image: null },
        { id: "b", name: "Ring B", price: 1399, originalPrice: 1399, image: null },
      ],
    },
  }));
  await page.goto("/");
  await page.getByRole("button", { name: "Search products" }).click();
  await page.getByRole("searchbox", { name: "Search the store" }).fill("ring");
  const first = page.locator('header a[href="/products/a"]');
  await expect(first).toContainText("₹1,399");
  await expect(first.locator("s")).toHaveText("MRP ₹2,999");
  await expect(first).toContainText("Incl. of all taxes");
  const second = page.locator('header a[href="/products/b"]');
  await expect(second).toContainText("₹1,399");
  await expect(second.locator("s")).toHaveCount(0);
});

test("feed and SEO use the selling price for each variant, including sold-out sizes", () => {
  const product = {
    id: "ring", name: "A & B", description: "Ring", type: "ring", images: ["/image.jpg"], sizes: ["10", "12"],
    sizeOptionTitle: "Size", variants: [
      { id: "a", price: 1399, originalPrice: 2999, inStock: 2, options: { Size: "10" } },
      { id: "b", price: 1599.5, originalPrice: 1599.5, inStock: 0, options: { Size: "12" } },
    ],
  } as unknown as DetailProduct;
  const xml = feedXml([product]);
  expect(xml).toContain("A &amp; B");
  expect(xml).toContain("<g:price>1399.00 INR</g:price>");
  expect(xml).toContain("<g:price>1599.50 INR</g:price>");
  expect(xml).toContain("<g:maximum_retail_price>2999.00 INR</g:maximum_retail_price>");
  expect(xml.match(/<g:maximum_retail_price>/g)).toHaveLength(1);
  expect(xml).not.toContain("g:sale_price");
  expect(xml).toContain("out_of_stock");
  const schema = productSchema(product, null);
  const variants = schema.hasVariant as { offers: { price: number; url: string } }[];
  expect(variants.map((v) => v.offers.price)).toEqual([1399, 1599.5]);
  for (const v of variants) expect(xml).toContain(v.offers.url);
});
