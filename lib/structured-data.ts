import { productPhotos } from "@/lib/product-images";
import type { Product, ProductVariant } from "@/components/products/types";
import { COLLECTIONS } from "@/config/collections";
import { storeConfig } from "@/config/storeConfig";
import { SITE_URL } from "@/lib/seo";

/** schema.org JSON-LD objects for search engines. Prices are only ever what Medusa charges. */

type Json = Record<string, unknown>;

export const BRAND_NAME = "EYRA";
const CURRENCY = "INR";
const ORGANIZATION_ID = `${SITE_URL}/#organization`;
const WEBSITE_ID = `${SITE_URL}/#website`;
/** The profiles the site footer links to. */
const SOCIAL_PROFILES = ["https://www.instagram.com/eyra.org.in", "https://www.linkedin.com/company/eyrajewels"];

/** An absolute URL for a site path or an image that may already be absolute. */
export function absoluteUrl(pathOrUrl: string): string {
  return /^https?:\/\//.test(pathOrUrl) ? pathOrUrl : `${SITE_URL}${pathOrUrl.startsWith("/") ? "" : "/"}${pathOrUrl}`;
}

export function productUrl(handle: string): string {
  return `${SITE_URL}/products/${encodeURIComponent(handle)}`;
}

/** Available when Medusa does not track it, allows backorders, or has stock (see variantStock in lib/medusa.ts). */
export function variantUrl(handle: string, variantId: string): string {
  return `${productUrl(handle)}?variant=${encodeURIComponent(variantId)}`;
}

export function isAvailable(inStock: number): boolean {
  return inStock > 0;
}

export function organizationSchema(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": ORGANIZATION_ID,
    name: BRAND_NAME,
    legalName: storeConfig.seller.legalName,
    url: SITE_URL,
    logo: absoluteUrl("/images/logo-mark-black.png"),
    email: storeConfig.contact.supportEmail,
    sameAs: SOCIAL_PROFILES,
    contactPoint: {
      "@type": "ContactPoint",
      contactType: "customer support",
      email: storeConfig.contact.supportEmail,
      areaServed: "IN",
      availableLanguage: ["en"],
    },
  };
}

export function websiteSchema(): Json {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": WEBSITE_ID,
    name: BRAND_NAME,
    alternateName: "EYRA Jewels",
    url: SITE_URL,
    inLanguage: "en-IN",
    publisher: { "@id": ORGANIZATION_ID },
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: `${SITE_URL}/products?q={search_term_string}` },
      "query-input": "required name=search_term_string",
    },
  };
}

/** Breadcrumbs from Home to the current page; the last item is the page itself. */
export function breadcrumbSchema(items: { name: string; path: string }[]): Json {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/** The product-type collection a product is listed in (Rings, Pendants, ...), if any. */
export function typeCollection(type: Product["type"]): { label: string; slug: string } | null {
  const c = COLLECTIONS.find((col) => !col.audiences && col.types?.includes(type));
  return c ? { label: c.label, slug: c.slug } : null;
}

/** Home > Rings > The Product. */
export function productTrail(product: Pick<Product, "id" | "name" | "type">) {
  const collection = typeCollection(product.type);
  return [
    { name: "Home", path: "/" },
    ...(collection ? [{ name: collection.label, path: `/collections/${collection.slug}` }] : [{ name: "Products", path: "/products" }]),
    { name: product.name, path: `/products/${encodeURIComponent(product.id)}` },
  ];
}

/** Free standard delivery on prepaid orders across India (shipping policy), with dispatch and transit times. */
export function shippingDetails(): Json {
  const p = storeConfig.policy;
  return {
    "@type": "OfferShippingDetails",
    shippingRate: { "@type": "MonetaryAmount", value: 0, currency: CURRENCY },
    shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
    deliveryTime: {
      "@type": "ShippingDeliveryTime",
      handlingTime: { "@type": "QuantitativeValue", minValue: Math.ceil(p.dispatchHoursMin / 24), maxValue: Math.ceil(p.dispatchHoursMax / 24), unitCode: "DAY" },
      transitTime: { "@type": "QuantitativeValue", minValue: p.metroDaysMin, maxValue: p.indiaDaysMax, unitCode: "DAY" },
    },
  };
}

/** Returns within the policy window, by reverse pickup, settled as store credit, less the return fee. */
export function returnPolicy(): Json {
  const p = storeConfig.policy;
  return {
    "@type": "MerchantReturnPolicy",
    applicableCountry: "IN",
    returnPolicyCountry: "IN",
    returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
    merchantReturnDays: p.returnDays,
    returnMethod: "https://schema.org/ReturnByMail",
    returnFees: "https://schema.org/ReturnShippingFees",
    returnShippingFeesAmount: { "@type": "MonetaryAmount", value: p.reverseLogisticsFee, currency: CURRENCY },
    refundType: "https://schema.org/StoreCreditRefund",
  };
}

function offer(url: string, price: number, inStock: number, sku?: string): Json {
  return {
    "@type": "Offer",
    url,
    ...(sku ? { sku } : {}),
    price,
    priceCurrency: CURRENCY,
    availability: isAvailable(inStock) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    seller: { "@id": ORGANIZATION_ID },
    shippingDetails: shippingDetails(),
    hasMerchantReturnPolicy: returnPolicy(),
  };
}

export interface ProductSchemaInput extends Product {
  /** Title of the size option in Medusa, when the product has sizes. */
  sizeOptionTitle?: string;
}

/** Only approved customer reviews count; with none, no rating is claimed. */
export type ReviewSummary = { average: number; count: number } | null;

/** A ProductGroup when variants differ only by size; otherwise a Product with one offer per variant (Single, Pair). */
export function productSchema(product: ProductSchemaInput, reviews: ReviewSummary, variantId?: string): Json {
  const url = productUrl(product.id);
  const priced = (product.variants ?? []).filter((v) => v.price > 0);
  const selected = priced.find((variant) => variant.id === variantId);
  const photos = productPhotos(product, selected);
  const common: Json = {
    name: product.name,
    ...(product.description ? { description: product.description } : {}),
    ...(photos.length ? { image: photos.map(absoluteUrl) } : {}),
    brand: { "@type": "Brand", name: BRAND_NAME },
    ...(selected?.merchant?.material || product.merchant?.material
      ? { material: selected?.merchant?.material || product.merchant?.material } : {}),
    ...(reviews && reviews.count > 0
      ? { aggregateRating: { "@type": "AggregateRating", ratingValue: reviews.average, reviewCount: reviews.count, bestRating: 5, worstRating: 1 } }
      : {}),
  };

  const sizeTitle = product.sizeOptionTitle;
  const sizeOnly =
    priced.length > 1 && !!sizeTitle && priced.every((v) => Object.keys(v.options).length === 1 && v.options[sizeTitle] !== undefined);

  if (sizeOnly) {
    return {
      "@context": "https://schema.org",
      "@type": "ProductGroup",
      "@id": `${url}#product`,
      url,
      productGroupID: product.id,
      variesBy: ["https://schema.org/size"],
      ...common,
      hasVariant: priced.map((v: ProductVariant) => ({
        "@type": "Product",
        sku: v.id,
        name: `${product.name}, size ${v.options[sizeTitle!]}`,
        size: v.options[sizeTitle!],
        ...(productPhotos(product, v).length ? { image: productPhotos(product, v).map(absoluteUrl) } : {}),
        offers: offer(variantUrl(product.id, v.id), v.price, v.inStock, v.id),
      })),
    };
  }

  const offers =
    priced.length > 0
      ? priced.map((v) => ({ ...offer(variantUrl(product.id, v.id), v.price, v.inStock, v.id), ...(priced.length > 1 ? { name: v.title } : {}) }))
      : [offer(url, product.price, product.inStock, product.variantId)];

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    "@id": `${url}#product`,
    url,
    sku: product.variantId ?? product.id,
    ...common,
    offers: offers.length === 1 ? offers[0] : offers,
  };
}

/** A JSON-LD payload, safe to put inside a <script> tag. */
export function jsonLdString(data: Json | Json[]): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
