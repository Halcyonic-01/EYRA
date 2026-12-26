import { readFileSync } from "node:fs";
import { test, expect, type APIRequestContext } from "@playwright/test";

// Tax-inclusive prices a customer sees on the product page and in the cart, against the
// real Medusa backend. Skipped when the backend is not running.

function localEnv(key: string): string {
  if (process.env[key]) return process.env[key] as string;
  try {
    const line = readFileSync(".env.local", "utf8")
      .split("\n")
      .find((entry) => entry.startsWith(`${key}=`));
    return line ? line.slice(key.length + 1).trim().replace(/^"|"$/g, "") : "";
  } catch {
    return "";
  }
}

const BACKEND = localEnv("NEXT_PUBLIC_MEDUSA_BACKEND_URL") || "http://localhost:9000";

async function backendReady(request: APIRequestContext): Promise<boolean> {
  try {
    return (await request.get(`${BACKEND}/health`, { timeout: 5000 })).ok();
  } catch {
    return false;
  }
}

test.beforeEach(async ({ request }) => {
  test.skip(!(await backendReady(request)), "the Medusa backend is not running");
});

test("the feed selects the linked variant, and its selling price matches the page", async ({ page, request }) => {
  const res = await request.get("/feeds/google.xml");
  expect(res.status()).toBe(200);
  const xml = await res.text();
  expect(xml).not.toContain("g:sale_price");
  const pair = xml.split("<item>").find((item) => item.includes("/products/luna-anklet?variant=") && item.includes("Pair"));
  expect(pair).toBeTruthy();
  const link = new URL(pair!.match(/<g:link>(.*?)<\/g:link>/)![1]);
  await page.goto(link.pathname + link.search);
  await expect(page.getByRole("radio", { name: /Pair/ })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByText("₹3,800", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("Incl. of all taxes").first()).toBeVisible();
  await expect(page.getByText(/% off|You save|Price drop/i)).toHaveCount(0);
});

test("cards, product detail and cart show tax-inclusive prices without invented savings", async ({ page }) => {
  await page.goto("/products");
  await expect(page.locator("article").first()).toContainText("Incl. of all taxes");
  await page.goto("/products/luna-anklet");
  await expect(page.getByText("Incl. of all taxes").first()).toBeVisible();
  await page.getByRole("button", { name: /add to cart/i }).first().click();
  await expect(page.getByRole("button", { name: "Added to cart" }).first()).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByText("Incl. of all taxes").first()).toBeVisible();
  await expect(page.getByText(/% off|You save|Price drop/i)).toHaveCount(0);
});

test("a saved cart discards an invented MRP", async ({ page }) => {
  await page.goto("/products/luna-anklet");
  // A cart as the old storefront saved it: original price = price x 1.6.
  await page.evaluate(() => {
    const product = {
      id: "luna-anklet", name: "Luna Anklet", price: 2000, originalPrice: 3200,
      description: "", images: [], inStock: 5, type: "anklet", audiences: [],
    };
    localStorage.setItem(
      "eyra-cart-storage",
      JSON.stringify({
        state: { cartId: null, items: [{ product, size: null, quantity: 1, unitPrice: 2000, originalUnitPrice: 3200, variantLabel: null }] },
        version: 3,
      })
    );
  });
  await page.goto("/cart");
  await expect(page.getByText("Luna Anklet").first()).toBeVisible();
  await expect(page.getByText("MRP ₹3,200")).toHaveCount(0);
});
