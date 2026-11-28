import { test, expect } from "@playwright/test";
import type { Product } from "../../components/products/types";
import {
  COLLECTIONS,
  ROUTABLE_SLUGS,
  canonicalSlug,
  filterByCollection,
  getCollection,
  getNarrowingCollections,
} from "../../config/collections";
import { buildSearchIndex, searchProducts } from "../../lib/search";

// The Earrings category: config, filtering and search are pure logic; the page
// checks need the server.

function product(name: string, over: Partial<Product> = {}): Product {
  return {
    id: name.toLowerCase().replace(/\s+/g, "-"),
    name,
    price: 2000,
    originalPrice: 3200,
    description: "",
    images: [],
    inStock: 10,
    type: "ring",
    audiences: [],
    tags: [],
    categories: [],
    collections: [],
    ...over,
  };
}

const CATALOGUE: Product[] = [
  product("Celestial Band Ring", { typeLabel: "ring", audiences: ["women"] }),
  product("Eternity Stacking Ring", { typeLabel: "ring" }),
  product("Luna Anklet", { type: "anklet", typeLabel: "anklet", audiences: ["women"] }),
  product("Moonstone Pendant", { type: "pendant", typeLabel: "pendant" }),
  product("Crescent Hoop Earrings", { type: "earring", typeLabel: "Earrings", audiences: ["women"], description: "Small hoops in 925 sterling silver." }),
  product("Onyx Stud Earrings", { type: "earring", typeLabel: "Earrings", audiences: ["men"], description: "A pair of black onyx studs." }),
];

test.describe("Earrings collection config", () => {
  test("is a product-type collection for earrings", () => {
    const earrings = getCollection("earrings");
    expect(earrings?.label).toBe("Earrings");
    expect(earrings?.types).toEqual(["earring"]);
    expect(earrings?.audiences).toBeUndefined();
    expect(COLLECTIONS.filter((c) => c.slug === "earrings")).toHaveLength(1);
  });

  test("the singular slug is an alias that redirects to the plural", () => {
    expect(getCollection("earring")?.slug).toBe("earrings");
    expect(canonicalSlug("earring")).toBe("earrings");
    expect(canonicalSlug("earrings")).toBeNull();
    expect(ROUTABLE_SLUGS).toEqual(expect.arrayContaining(["earrings", "earring"]));
  });

  test("holds only earrings, and audience pages still include them", () => {
    const earrings = filterByCollection(CATALOGUE, getCollection("earrings")!).map((p) => p.name);
    expect(earrings.sort()).toEqual(["Crescent Hoop Earrings", "Onyx Stud Earrings"]);
    const rings = filterByCollection(CATALOGUE, getCollection("rings")!).map((p) => p.name);
    expect(rings).not.toContain("Crescent Hoop Earrings");
    expect(filterByCollection(CATALOGUE, getCollection("for-her")!).map((p) => p.name)).toContain("Crescent Hoop Earrings");
    expect(filterByCollection(CATALOGUE, getCollection("for-him")!).map((p) => p.name)).toContain("Onyx Stud Earrings");
  });

  test("For Her and For Him can be narrowed to Earrings, and Earrings by audience", () => {
    for (const slug of ["for-her", "for-him"]) {
      expect(getNarrowingCollections(getCollection(slug)!).map((c) => c.slug)).toContain("earrings");
    }
    expect(getNarrowingCollections(getCollection("earrings")!).map((c) => c.slug)).toEqual(["for-her", "for-him"]);
  });
});

test.describe("Earrings in search", () => {
  const index = buildSearchIndex(CATALOGUE);
  const names = (query: string) => searchProducts(index, query).products.map((p) => p.name);

  test("the type, its plural and the collection name find earrings only", () => {
    for (const query of ["earring", "Earrings", "earr"]) {
      expect(names(query).sort(), query).toEqual(["Crescent Hoop Earrings", "Onyx Stud Earrings"]);
    }
  });

  test("ring does not match inside earring", () => {
    const rings = names("ring");
    expect(rings.length).toBeGreaterThan(0);
    for (const name of rings) expect(name).toMatch(/Ring$/);
  });

  test("Hindi and style words find earrings", () => {
    for (const query of ["jhumka", "bali", "studs"]) {
      expect(names(query), query).toEqual(expect.arrayContaining(["Onyx Stud Earrings"]));
    }
  });

  test("a misspelling is corrected to earrings", () => {
    const result = searchProducts(index, "earing");
    expect(result.products.map((p) => p.type)).toEqual(["earring", "earring"]);
  });
});

test.describe("Earrings on the site", () => {
  test("the collection page renders and the singular slug redirects to it", async ({ page }) => {
    const response = await page.goto("/collections/earrings");
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1, name: "Earrings" })).toBeVisible();

    await page.goto("/collections/earring");
    await expect(page).toHaveURL(/\/collections\/earrings$/);
  });

  test("the collections index, home grid and footer link to it", async ({ page }) => {
    await page.goto("/collections");
    await expect(page.locator('main a[href="/collections/earrings"]').first()).toBeVisible();

    await page.goto("/");
    await expect(page.locator('a[href="/collections/earrings"]').first()).toBeAttached();
    await expect(page.locator('footer a[href="/collections/earrings"]')).toHaveText("Earrings");
  });

  test("the products Type filter offers Earrings", async ({ page }) => {
    await page.goto("/products");
    await page.getByRole("button", { name: "Type" }).click();
    await expect(page.getByRole("menu").getByText("Earrings", { exact: true })).toBeVisible();
  });

  test("the mobile menu lists Earrings under products", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    const nav = page.getByRole("dialog", { name: "Site menu" });
    await nav.getByRole("button", { name: "Product Type" }).click();
    await expect(nav.getByRole("link", { name: "Earrings" })).toHaveAttribute("href", "/collections/earrings");
  });
});
