import { test, expect } from "@playwright/test";

test("the launch shell has no shop chrome or Clerk scripts", async ({ page }) => {
  await page.goto("/launching-soon");
  await expect(page.getByRole("timer")).toBeVisible();
  await expect(page.locator("nav, footer, script[src*='clerk']")).toHaveCount(0);
});

test("a search URL cannot change the default catalogue or its indexing rules", async ({ page }) => {
  await page.goto("/products?q=anklet");
  await expect(page.getByRole("searchbox", { name: "Search products" })).toHaveValue("anklet");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex, follow");
  await page.goto("/products");
  await expect(page.getByRole("searchbox", { name: "Search products" })).toHaveValue("");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
});

test("the public HTML does not reflect a visitor's cookie or authorize a private page", async ({ request }) => {
  const value = "private-customer-marker";
  const response = await request.get("/", { headers: { cookie: `test=${value}` } });
  expect(await response.text()).not.toContain(value);
  expect(response.headers()["set-cookie"]).toBeUndefined();
  const wishlist = await request.get("/api/wishlist");
  expect(wishlist.headers()["cache-control"]).toContain("no-store");
  expect(await wishlist.json()).toEqual({ items: [] });
  const wallet = await request.get("/api/wallet?summary=1");
  expect(wallet.headers()["cache-control"]).toContain("private");
  expect(wallet.headers()["cache-control"]).toContain("no-store");
  expect(await wallet.json()).toMatchObject({ signedIn: false, balance: 0 });
  const search = await request.get("/api/search?q=ring");
  expect(search.headers()["cache-control"]).toContain("no-store");
  const account = await request.get("/orders", { maxRedirects: 0 });
  expect(account.status()).toBeGreaterThanOrEqual(300);
  expect(account.headers().location).toContain("sign-in");
});

test("catalogue revalidation rejects anonymous callers and internal views stay private", async ({ request }) => {
  const response = await request.post("/api/revalidate", { data: { tag: "products" } });
  expect(response.status()).toBe(401);
  expect((await request.get("/catalogue-view/products")).status()).toBe(404);
});
