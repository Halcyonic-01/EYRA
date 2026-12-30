/**
 * Medusa Store API v2 client.
 *
 * Env vars required in production:
 *   NEXT_PUBLIC_MEDUSA_BACKEND_URL      e.g. https://api.eyra.com
 *   NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY  publishable API key from Medusa dashboard
 *
 * In development, if the backend is unreachable the functions fall back to the
 * static mock data in lib/products.ts so the UI remains fully functional.
 */

import { cache } from "react";
import { unstable_cache } from "next/cache";
import { merchantAttributes } from "@/lib/merchant-attributes";
import { rankSimilar } from "@/lib/similar-products";
import { limitRingSizes } from "@/lib/sizing";
import type { Audience, Product, ProductChoice, ProductVariant } from "@/components/products/types";
import { sellingPrice, requiresSale, type MedusaCalculatedPrice } from "@/lib/selling-price";
import { canonicalProductType } from "@/lib/product-type";
import { orderSizes } from "@/lib/variant-selection";
import type { DetailProduct } from "@/lib/products";

/* ── Config ───────────────────────────────────────────────── */

const BASE_URL = (
  process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL ?? "http://localhost:9000"
).replace(/\/$/, "");

const PUB_KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? "";

/**
 * Medusa v2 stores/returns amounts in MAJOR units, not the smallest currency
 * unit, ₹2,499 is `2499`, not `249900`. (Confirmed against the installed
 * @medusajs/pricing Price model and Medusa's own demo seed script.)
 */
const CURRENCY_CODE = "inr";

/* ── Raw Medusa Store API v2 shapes ───────────────────────── */

interface MedusaImage {
  id: string;
  url: string;
}

interface MedusaProductType {
  id: string;
  value: string;
}

interface MedusaProductTag {
  id: string;
  value: string;
}

interface MedusaProductCategory {
  id: string;
  name: string;
  handle: string;
}

interface MedusaOptionValue {
  id: string;
  value: string;
}

interface MedusaProductOption {
  id: string;
  title: string;
  values: MedusaOptionValue[];
}

interface MedusaVariantOption {
  option_id: string;
  value: string;
}

interface MedusaVariant {
  id: string;
  thumbnail?: string | null;
  metadata?: Record<string, unknown> | null;
  material?: string | null;
  ean?: string | null;
  upc?: string | null;
  title: string;
  inventory_quantity: number;
  calculated_price: MedusaCalculatedPrice | null;
  options: MedusaVariantOption[];
  /** Variants that are not stock-managed are always available. */
  manage_inventory?: boolean;
  allow_backorder?: boolean;
}

interface MedusaProduct {
  id: string;
  title: string;
  handle: string;
  description: string | null;
  thumbnail: string | null;
  images: MedusaImage[];
  type: MedusaProductType | null;
  tags: MedusaProductTag[] | null;
  categories?: MedusaProductCategory[] | null;
  collection?: { title: string } | null;
  options: MedusaProductOption[];
  variants: MedusaVariant[];
  metadata: Record<string, unknown> | null;
}

interface MedusaListResponse {
  products: MedusaProduct[];
  count: number;
  offset: number;
  limit: number;
}

interface MedusaSingleResponse {
  product: MedusaProduct;
}

/* ── Base fetch ───────────────────────────────────────────── */

async function medusaFetch<T>(
  path: string,
  searchParams?: Record<string, string>,
  init?: RequestInit
): Promise<T | null> {
  const url = new URL(`${BASE_URL}${path}`);

  if (searchParams) {
    for (const [k, v] of Object.entries(searchParams)) {
      url.searchParams.set(k, v);
    }
  }

  try {
    const res = await fetch(url.toString(), {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(PUB_KEY ? { "x-publishable-api-key": PUB_KEY } : {}),
        ...(init?.headers ?? {}),
      },
      // Medusa exposes the winning price but not the Sale list's end time.
      // Strict pricing must never reuse a scheduled price after it expires.
      ...(init?.cache === "no-store" || (path.startsWith("/store/products") && requiresSale())
        ? { cache: "no-store", next: undefined }
        : { next: { revalidate: 60, ...init?.next } }),
    });

    if (!res.ok) {
      // 404: a handle that does not exist (an old link, a typo), shown as not found; not an error.
      (res.status === 404 ? console.warn : console.error)(`[medusa] ${res.status} ${res.statusText}, ${url.toString()}`);
      return null;
    }

    return (await res.json()) as T;
  } catch (err) {
    console.error("[medusa] fetch error:", err);
    return null;
  }
}

/**
 * Resolve the Medusa region ID for CURRENCY_CODE.
 *
 * The Store API's /store/products endpoint takes `region_id`, not
 * `currency_code`, passing currency_code directly is rejected as an
 * unrecognized param. Cached at module scope since regions rarely change.
 */
let cachedRegionId: string | null = null;

async function getRegionId(): Promise<string | undefined> {
  if (cachedRegionId) return cachedRegionId;

  const data = await medusaFetch<{ regions: { id: string; currency_code: string }[] }>(
    "/store/regions",
    { limit: "100" }
  );
  if (!data) return undefined;

  const region = data.regions.find((r) => r.currency_code === CURRENCY_CODE);
  if (region) cachedRegionId = region.id;
  return cachedRegionId ?? undefined;
}

/* ── Normalizers ──────────────────────────────────────────── */

/**
 * Map Medusa's open-ended product type to the types our UI understands.
 * Names are matched ignoring case and plurals ("Rings" is a ring). When the type is
 * missing or unknown it falls back to keyword matching on title/handle before
 * defaulting to "ring".
 */
function normalizeType(p: MedusaProduct): "ring" | "pendant" | "bracelet" | "anklet" | "earring" {
  const known = canonicalProductType(p.type?.value);
  if (known) return known;
  const text = `${p.title} ${p.handle}`.toLowerCase();
  // Anklets are checked first: an "ankle bracelet" is an anklet, not a bracelet.
  if (text.includes("anklet") || text.includes("ankle bracelet")) return "anklet";
  // Earrings are checked before chains and the ring default: "earring" contains
  // "ring", and drop earrings often mention a chain.
  if (/\b(earrings?|ear cuffs?|studs?|hoops?|jhumk[ai]s?)\b/.test(text)) return "earring";
  // Bracelets are checked before pendants: a "bracelet chain" is a bracelet.
  if (text.includes("bracelet") || text.includes("bangle") || text.includes("cuff bracelet")) {
    return "bracelet";
  }
  if (text.includes("chain") || text.includes("link") || text.includes("necklace") || text.includes("pendant")) return "pendant";
  return "ring";
}

function productSizes(product: MedusaProduct) {
  const sizeOption = product.options?.find((option) => option.title.toLowerCase().includes("size"));
  const sizes = sizeOption
    ? limitRingSizes(orderSizes(sizeOption.values.map((v) => v.value)), normalizeType(product), audiencesOf(product))
    : [];
  return { sizeOption, sizes };
}

/** Use the same eligible variants for listings, detail, SEO and the feed. */
function shopProduct(product: MedusaProduct, limitSizes = true): MedusaProduct | null {
  if (isHiddenFromShop(product)) return null;
  const required = requiresSale(product.metadata);
  const { sizeOption, sizes } = productSizes(product);
  const variants = product.variants.filter((v) => {
    if (!sellingPrice(v.calculated_price, required)) return false;
    if (!limitSizes || !sizeOption) return true;
    return v.options.some((option) => option.option_id === sizeOption.id && sizes.includes(option.value));
  });
  return variants.length ? { ...product, variants } : null;
}

/** Build an ordered image URL array. Thumbnail goes first if present. */
function extractImages(p: MedusaProduct): string[] {
  const urls = [p.thumbnail, ...(p.images ?? []).map((image) => image.url)];
  return [...new Set(urls.filter((url): url is string => !!url?.trim()))];
}

/**
 * A variant is available when it is not stock-managed, allows backorders, or has
 * stock. Medusa leaves the quantity out for variants it does not track.
 */
function variantStock(v: MedusaVariant): number {
  if (v.manage_inventory === false || v.allow_backorder === true) return 999;
  return Math.max(0, v.inventory_quantity ?? 0);
}

/** Medusa category names (lower case) that mean "who the product is for". */
const AUDIENCE_BY_CATEGORY: Record<string, Audience> = {
  men: "men",
  women: "women",
  couple: "couple",
  couples: "couple",
};

/** The audiences a product belongs to, from its Medusa categories. */
function audiencesOf(p: MedusaProduct): Audience[] {
  const found = new Set<Audience>();
  for (const category of p.categories ?? []) {
    const audience = AUDIENCE_BY_CATEGORY[category.name.trim().toLowerCase()];
    if (audience) found.add(audience);
  }
  return [...found];
}

/**
 * Convert a raw Medusa product to the lean Product shape used in listings
 * and the cart/wishlist stores. The `id` field is set to the Medusa handle so
 * product URLs are human-readable (/products/eyra-signature-silver-ring).
 */
function toProduct(p: MedusaProduct): Product {
  const priced = p.variants.map((v) => ({
    id: v.id, ...sellingPrice(v.calculated_price, requiresSale(p.metadata))!,
  }));
  const cheapest = priced.reduce((a, b) => b.price < a.price ? b : a);
  const { price, originalPrice, id: cheapestVariantId } = cheapest;
  const inStock = p.variants.reduce((s, v) => s + variantStock(v), 0);
  const prices = new Set(
    p.variants
      .map((v) => v.calculated_price?.calculated_amount)
      .filter((amount): amount is number => typeof amount === "number")
  );

  const images = extractImages(p);
  const imageAlt: Record<string, string> = {};
  const descriptions = p.metadata?.image_alt;
  if (descriptions && typeof descriptions === "object" && !Array.isArray(descriptions)) {
    const lookup = descriptions as Record<string, unknown>;
    for (const url of [...images, ...p.variants.map((v) => v.thumbnail)]) {
      if (!url) continue;
      const description = lookup[url];
      if (typeof description === "string" && description.trim()) imageAlt[url] = description.trim();
    }
  }
  return {
    id: p.handle,
    name: p.title,
    price,
    originalPrice,
    description: p.description ?? "",
    images: images.length ? images : ["/images/product-1.jpg"],
    hasPlaceholderImage: images.length === 0,
    imageAlt: Object.keys(imageAlt).length ? imageAlt : undefined,
    inStock,
    type: normalizeType(p),
    audiences: audiencesOf(p),
    variantId: cheapestVariantId,
    hasPriceRange: prices.size > 1,
    needsChoice: p.variants.length > 1,
    typeLabel: p.type?.value ?? undefined,
    tags: (p.tags ?? []).map((t) => t.value),
    categories: (p.categories ?? []).map((c) => c.name),
    collections: p.collection?.title ? [p.collection.title] : [],
  };
}

/** Values Medusa writes into the placeholder option of a product with no real options. */
const PLACEHOLDER_OPTION_VALUES = new Set(["Default Title", "Default", "Default option value"]);

/**
 * Convert a raw Medusa product to the richer DetailProduct shape used on the
 * product detail page. Requires the options, options.values, and tags
 * relations to be expanded in the fetch.
 */
function toDetailProduct(p: MedusaProduct): DetailProduct {
  const base = toProduct(p);

  // Sizes come from a product option whose title has "size" in it ("Size",
  // "Ring Size"), on any product type. Values are kept as entered, so "7.5" and
  // "S" work as well as "7"; numbers are shown smallest first.
  const { sizeOption, sizes } = productSizes(p);

  // Quality badges come from Medusa product tags; fall back to sensible defaults
  const defaultSpecs: Record<"ring" | "pendant" | "bracelet" | "anklet" | "earring", string[]> = {
    ring: ["925 Sterling", "Hallmarked", "BIS Certified", "Anti-tarnish"],
    pendant: ["925 Sterling", "Nickel Free", "Hallmarked", "Anti-tarnish"],
    bracelet: ["925 Sterling", "Hallmarked", "BIS Certified", "Anti-tarnish"],
    anklet: ["925 Sterling", "Hallmarked", "BIS Certified", "Anti-tarnish"],
    earring: ["925 Sterling", "Hypoallergenic", "Hallmarked", "Anti-tarnish"],
  };
  const specs =
    p.tags && p.tags.length > 0
      ? p.tags.map((t) => t.value)
      : defaultSpecs[base.type];

  // Ratings and review counts are stored in Medusa product metadata
  const rating =
    typeof p.metadata?.rating === "number" ? p.metadata.rating : 0;
  const reviewCount =
    typeof p.metadata?.review_count === "number" ? p.metadata.review_count : 0;

  // Build size → variant_id lookup so the detail page can pass the correct
  // variantId to addToCart when the user selects a ring size.
  const sizeVariantMap: Record<string, string> = {};
  if (sizeOption) {
    for (const variant of p.variants) {
      const sizeOpt = variant.options.find((o) => o.option_id === sizeOption.id);
      if (sizeOpt && sizes.includes(sizeOpt.value)) sizeVariantMap[sizeOpt.value] = variant.id;
    }
  }

  // Every variant with its own price, so the page and the cart show what Medusa charges.
  const optionTitleById = new Map(p.options.map((o) => [o.id, o.title]));
  const variants: ProductVariant[] = p.variants.map((v) => {
    const pair = sellingPrice(v.calculated_price, requiresSale(p.metadata))!;
    const options: Record<string, string> = {};
    for (const o of v.options) {
      const title = optionTitleById.get(o.option_id);
      if (title) options[title] = o.value;
    }
    return {
      id: v.id,
      title: v.title,
      thumbnail: v.thumbnail?.trim() || undefined,
      merchant: merchantAttributes({
        ...p.metadata,
        // An identifier for the parent cannot identify each size or pack.
        ...(p.variants.length > 1 && { gtin: undefined, mpn: undefined }),
        ...v.metadata,
      }, v),
      ...pair,
      hasSalePrice: v.calculated_price?.calculated_price?.price_list_type === "sale",
      inStock: variantStock(v),
      options,
    };
  });

  // Choices other than ring size. Medusa fills a product that has no real
  // options with a placeholder option ("Title", or "Default option" whose only
  // value is "Default option value"). Those are not choices, so they must not
  // reach the page as a selectable button.
  const isPlaceholderOption = (o: MedusaProductOption) =>
    (o.title === "Title" && o.values.length <= 1) ||
    o.values.every((v) => PLACEHOLDER_OPTION_VALUES.has(v.value));
  const choices: ProductChoice[] = p.options
    .filter((o) => o !== sizeOption && !isPlaceholderOption(o))
    .map((o) => ({ title: o.title, values: o.values.map((v) => v.value) }))
    .filter((c) => c.values.length > 0);

  return {
    ...base,
    seoTitle: typeof p.metadata?.seo_title === "string" ? p.metadata.seo_title.trim() : undefined,
    seoDescription: typeof p.metadata?.seo_description === "string" ? p.metadata.seo_description.trim() : undefined,
    merchant: merchantAttributes(p.metadata),
    specs,
    sizes,
    rating,
    reviewCount,
    sizeVariantMap,
    variants,
    choices,
    sizeOptionTitle: sizeOption?.title,
  };
}

/* ── Fallback helpers (development only) ─────────────────── */

async function mockProducts(): Promise<Product[]> {
  const { PRODUCTS } = await import("@/lib/products");
  return PRODUCTS;
}

async function mockDetailProduct(handle: string): Promise<DetailProduct | null> {
  const { getProductById } = await import("@/lib/products");
  return getProductById(handle) ?? null;
}

/* ── Public API ───────────────────────────────────────────── */

/**
 * Products that exist only to travel with an order, such as the complimentary
 * tote bag, carry metadata.hidden_from_shop. They are published (Medusa only
 * lets a published product into a cart) but are never listed or opened.
 */
function isHiddenFromShop(product: { metadata?: Record<string, unknown> | null }): boolean {
  const flag = product.metadata?.hidden_from_shop;
  return flag === true || flag === "true";
}

const DETAIL_FIELDS = [
  "id", "title", "handle", "description", "thumbnail", "metadata",
  "*images", "*type", "*tags", "*categories", "*options", "*options.values",
  "*variants", "+variants.inventory_quantity", "*variants.options", "*variants.calculated_price",
].join(",");

// Only descriptive fields can enter the shared cache when Sale prices are required.
const CONTENT_FIELDS = [
  "id", "title", "handle", "description", "thumbnail", "metadata",
  "*images", "*type", "*tags", "*categories", "*collection", "*options", "*options.values",
  "variants.id", "variants.title", "variants.thumbnail", "variants.metadata",
  "variants.material", "variants.ean", "variants.upc", "*variants.options",
].join(",");
const PRICE_FIELDS = [
  "id", "handle", "metadata", "variants.id", "variants.manage_inventory",
  "variants.allow_backorder", "+variants.inventory_quantity", "*variants.calculated_price",
].join(",");

function needsLivePrice(product: MedusaProduct) {
  return requiresSale(product.metadata) || product.variants.some((v) =>
    v.calculated_price?.calculated_price?.price_list_type === "sale"
  );
}

// A static Next route cannot opt out of ISR during regeneration. Before route
// selection check only pricing fields, including hidden and expired variants.
// Defaults to the live route when the check fails or cannot be completed.
export async function needsLiveCatalogue(): Promise<boolean> {
  if (requiresSale()) return true;
  const regionId = await getRegionId();
  if (!regionId) return true;
  const limit = 100;
  let offset = 0;
  do {
    const data = await medusaFetch<MedusaListResponse>("/store/products", {
      limit: String(limit), offset: String(offset), region_id: regionId,
      fields: "id,metadata,variants.id,*variants.calculated_price",
    }, { cache: "no-store", signal: AbortSignal.timeout(5000) });
    if (!data?.products.length || data.products.some(needsLivePrice)) return true;
    offset += data.products.length;
    if (offset >= data.count) return false;
  } while (true);
}

async function readCatalogue(fields: string, fresh: boolean): Promise<MedusaProduct[] | null> {
  const regionId = await getRegionId();
  if (!regionId) return null;
  const products: MedusaProduct[] = [];
  const limit = 100;
  do {
    const data = await medusaFetch<MedusaListResponse>(
      "/store/products", { limit: String(limit), offset: String(products.length), region_id: regionId, fields },
      fresh ? { cache: "no-store" } : { next: { tags: ["products"] } }
    );
    if (!data || (!data.products.length && products.length < data.count)) return null;
    products.push(...data.products);
    if (products.length >= data.count || !data.products.length) break;
  } while (true);
  return products;
}

async function catalogue(fields: string, fresh: boolean, limitSizes = true): Promise<MedusaProduct[] | null> {
  const products = await readCatalogue(fields, fresh);
  return products?.map((product) => shopProduct(product, limitSizes)).filter((p) => p !== null) ?? null;
}

// Medusa can append calculated_price even when omitted from fields. Cache
// only a sanitized projection, never the raw response or a failed read.
const cachedContent = unstable_cache(async () => {
  const products = await readCatalogue(CONTENT_FIELDS, true);
  if (!products) throw new Error("Catalogue content unavailable");
  return products.map((product) => ({
    ...product,
    variants: product.variants.map((variant) => ({ ...variant, calculated_price: null })),
  }));
}, ["catalogue-content", BASE_URL, PUB_KEY], { revalidate: 60, tags: ["products"] });

// Share one live snapshot between the cards, detail page and JSON-LD in this
// render. The cache holds only descriptions and option labels. A removed SKU
// cannot return via an old cache entry. On a new SKU, fetch current content.
const liveCatalogue = cache(async (): Promise<MedusaProduct[] | null> => {
  const [current, content] = await Promise.all([
    readCatalogue(PRICE_FIELDS, true),
    cachedContent().catch(() => null),
  ]);
  if (!current) return null;
  const byId = new Map(content?.map((product) => [product.id, product]));
  const result: MedusaProduct[] = [];
  for (const product of current) {
    const cached = byId.get(product.id);
    if (!cached || cached.handle !== product.handle) return catalogue(DETAIL_FIELDS, true);
    const variants = new Map(cached.variants.map((variant) => [variant.id, variant]));
    const priced: MedusaVariant[] = [];
    for (const variant of product.variants) {
      const details = variants.get(variant.id);
      if (!details) return catalogue(DETAIL_FIELDS, true);
      priced.push({
        ...details,
        ...variant,
        calculated_price: variant.calculated_price ?? null,
      });
    }
    const visible = shopProduct({ ...cached, metadata: product.metadata, variants: priced });
    if (visible) result.push(visible);
  }
  return result;
});

/** Only the development storefront can use mock products when Medusa is unavailable. */
export const getProducts = cache(async (fresh = requiresSale()): Promise<Product[]> => {
  const products = fresh ? await liveCatalogue() : await catalogue([
    "id", "title", "handle", "description", "thumbnail", "metadata",
    "*images", "*type", "*tags", "*categories", "*collection", "*options", "*options.values",
    "*variants", "*variants.options", "+variants.inventory_quantity", "*variants.calculated_price",
  ].join(","), false);
  if (!products) return process.env.NODE_ENV !== "production" && !requiresSale() ? mockProducts() : [];
  return products.map(toProduct);
});

/** Fresh, paginated catalogue. The feed must distinguish an outage from an empty shop. */
export async function getProductsWithVariants(): Promise<DetailProduct[] | null> {
  const products = await catalogue(DETAIL_FIELDS, true);
  return products ? products.map(toDetailProduct).filter((p) => p.variants?.length) : null;
}

/**
 * Fetch a single product by its URL handle (or, as a fallback, by Medusa product ID).
 *
 * Expanding options and their values is required so sizes can be read.
 * Tags are expanded so quality spec badges appear correctly.
 */
export const getProductByHandle = cache(async (handle: string, live = requiresSale()): Promise<DetailProduct | null> => {
  if (live) {
    const products = await liveCatalogue();
    const product = products?.find((p) => p.handle === handle || p.id === handle);
    if (product) return toDetailProduct(product);
    return process.env.NODE_ENV !== "production" && !requiresSale() ? mockDetailProduct(handle) : null;
  }
  const regionId = await getRegionId();
  const fields = { fields: DETAIL_FIELDS, ...(regionId ? { region_id: regionId } : {}) };

  const options: RequestInit = { next: { tags: ["products"] } };
  const byHandle = await medusaFetch<MedusaListResponse>("/store/products", { ...fields, handle }, options);
  // A URL can also contain the Medusa product ID.
  const raw = byHandle?.products[0] ?? (await medusaFetch<MedusaSingleResponse>(
    `/store/products/${handle}`, fields, options
  ))?.product;
  if (raw) {
    const product = shopProduct(raw);
    return product ? toDetailProduct(product) : null;
  }

  // Development fallback
  if (process.env.NODE_ENV !== "production" && !requiresSale()) return mockDetailProduct(handle);

  return null;
});

/**
 * Return up to `limit` products that are similar to the given one: the same
 * type and gender first, then other designs, never leading with the other
 * gender's pieces. See `rankSimilar`.
 */
export async function getSimilarProducts(
  handle: string,
  limit = 8,
  live = requiresSale()
): Promise<Product[]> {
  const [current, all] = await Promise.all([
    getProductByHandle(handle, live),
    getProducts(live),
  ]);

  if (!current) return all.slice(0, limit);

  return rankSimilar(current, all, limit);
}

/* ── Exchange options ─────────────────────────────────────── */

/** One thing a customer can exchange for: a variant that is on sale and in stock. */
export interface ExchangeOption {
  variantId: string;
  /** For example "Celestial Band Ring · 12". */
  label: string;
  price: number;
  /** The product's handle, so options of the same product can be listed first. */
  productId: string;
}

/**
 * Every size and design a customer could exchange for. Only what is on sale
 * (published, not a hidden product like the tote), priced, and in stock is
 * listed. It is a convenience: the backend checks the choice again, and reads
 * the price from Medusa, when the exchange is asked for.
 */
export async function getExchangeOptions(): Promise<ExchangeOption[]> {
  const products = await catalogue("id,title,handle,metadata,*options,*variants,+variants.inventory_quantity,*variants.options,*variants.calculated_price", true, false);
  const options: ExchangeOption[] = [];
  for (const product of products ?? []) {
    for (const variant of product.variants) {
      const price = variant.calculated_price?.calculated_amount;
      if (typeof price !== "number" || price <= 0 || variantStock(variant) < 1) continue;
      const chosen = variant.options
        .map((option) => option.value)
        .filter((value) => value && value !== "Default Title" && value !== "Default");
      options.push({
        variantId: variant.id,
        label: [product.title, ...chosen].join(" · "),
        price,
        productId: product.handle,
      });
    }
  }
  return options;
}
