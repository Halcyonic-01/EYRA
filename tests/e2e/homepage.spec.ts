import { test, expect } from "@playwright/test";

test("homepage loads with nav and branding", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBeLessThan(400);

  await expect(page).toHaveTitle(/EYRA/i);
  await expect(page.getByRole("link", { name: /EYRA/i }).first()).toBeVisible();

  // Primary nav is present
  await expect(
    page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Collections" })
  ).toBeVisible();
});

test("nav links to cart, wishlist, and products work", async ({ page }) => {
  await page.goto("/");

  // The bag icon opens the slide-out bag over the page; the link itself still points at /cart.
  const cart = page.getByRole("link", { name: "Cart" });
  await expect(cart).toHaveAttribute("href", "/cart");
  await cart.click();
  await expect(page.getByRole("dialog", { name: "Your bag" })).toBeVisible();
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/");
  await page.getByRole("link", { name: "Wishlist" }).click();
  await expect(page).toHaveURL(/\/wishlist$/);
});

test.describe("product catalogue on the homepage", () => {
  test("sits between the signature collections and Most Loved Pieces, with every product", async ({ page }) => {
    await page.goto("/products");
    const productsPageCount = await page.locator("article").count();

    await page.goto("/");
    const heading = page.getByRole("heading", { level: 2, name: /All Products/i });
    await expect(heading).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);

    const catalogue = page.getByRole("region", { name: /All Products/i });
    expect(await catalogue.locator("article").count()).toBe(productsPageCount);

    // Document order: signature collections, then the catalogue, then Most Loved Pieces.
    const order = await page.evaluate(() => {
      const find = (text: string) =>
        [...document.querySelectorAll("main *")].find((el) => el.childElementCount === 0 && el.textContent?.trim().startsWith(text));
      const els = [find("Explore our signature collections"), document.getElementById("home-catalogue-heading"), find("Most Loved Pieces")];
      return els.every(Boolean) &&
        !!(els[0]!.compareDocumentPosition(els[1]!) & Node.DOCUMENT_POSITION_FOLLOWING) &&
        !!(els[1]!.compareDocumentPosition(els[2]!) & Node.DOCUMENT_POSITION_FOLLOWING);
    });
    expect(order).toBe(true);
  });

  test("filters and sorting work as on /products", async ({ page }) => {
    await page.goto("/");
    const catalogue = page.getByRole("region", { name: /All Products/i });

    await catalogue.getByRole("button", { name: "Type" }).click();
    await page.getByRole("menu").getByText("Rings", { exact: true }).click();
    await page.keyboard.press("Escape");

    await catalogue.getByRole("button", { name: "Sort by" }).click();
    await page.getByRole("menu").getByText("Price: High to Low", { exact: true }).click();

    const titles = await catalogue.locator("article h3").allInnerTexts();
    expect(titles.length).toBeGreaterThan(0);
    for (const title of titles) expect(title.toLowerCase()).toContain("ring");

    await catalogue.getByRole("button", { name: "Clear all" }).click();
    expect(await catalogue.locator("article").count()).toBeGreaterThan(titles.length);
  });
});
