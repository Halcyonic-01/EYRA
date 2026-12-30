import type { MetadataRoute } from "next";
import { COLLECTIONS, filterByCollection } from "@/config/collections";
import { isLaunchMode } from "@/lib/launch-mode";
import { getProducts } from "@/lib/medusa";
import { SITE_URL, STATIC_PATHS } from "@/lib/seo";

// LAUNCH_MODE is read per request. Read the live catalogue so expired listings disappear.
export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Nothing is indexable while every URL serves the launch page.
  if (isLaunchMode()) return [];

  // Published products shown in the shop; hidden ones (the tote) are already left out.
  const products = await getProducts(true);

  return [
    ...STATIC_PATHS.map((path) => ({ url: `${SITE_URL}${path === "/" ? "" : path}` })),
    ...COLLECTIONS.filter((c) => filterByCollection(products, c).length > 0)
      .map((c) => ({ url: `${SITE_URL}/collections/${c.slug}` })),
    ...products.map((p) => ({ url: `${SITE_URL}/products/${encodeURIComponent(p.id)}` })),
  ];
}
