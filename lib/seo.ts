import type { Metadata } from "next";

/** The store's one public address, used for canonicals, the sitemap and robots.txt. */
export const SITE_URL = "https://www.eyra.org.in";

/** Pages that must never appear in search: carts, checkout, accounts, orders. */
export const PRIVATE_ROBOTS: Metadata["robots"] = { index: false, follow: false };

/** Search results pages: kept out of the index, but their product links are followed. */
export const SEARCH_RESULTS_ROBOTS: Metadata["robots"] = { index: false, follow: true };

/** Canonical address for a site path, relative to metadataBase. */
export function canonical(path: string): Metadata["alternates"] {
  return { canonical: path };
}

/** Page-specific previews retain the root Open Graph site and locale. */
export function catalogueMetadata(path: string, title: string, description: string, image?: string, alt?: string): Metadata {
  return {
    title,
    description: description || undefined,
    alternates: canonical(path),
    openGraph: {
      title,
      description: description || undefined,
      url: path,
      siteName: "EYRA",
      locale: "en_IN",
      type: "website",
      ...(image && { images: [{ url: image, alt: alt || title }] }),
    },
  };
}

/** Every indexable page that is not a collection or a product. */
export const STATIC_PATHS = [
  "/",
  "/products",
  "/collections",
  "/new-arrivals",
  "/best-sellers",
  "/about",
  "/craftsmanship",
  "/sustainability",
  "/authenticity-and-care",
  "/careers",
  "/contact",
  "/support",
  "/shipping-policy",
  "/refund-policy",
  "/privacy-policy",
  "/terms-of-service",
  "/review-policy",
  "/grievance-redressal",
] as const;
