import { CollectionView } from "./CollectionView";
import type { Metadata } from "next";
import {
  ROUTABLE_SLUGS,
  filterByCollection,
  getCollection,
} from "@/config/collections";
import { getProducts } from "@/lib/medusa";
import { catalogueMetadata, SEARCH_RESULTS_ROBOTS } from "@/lib/seo";

// Collections are a fixed, known set, so anything outside it is a genuine 404.
// Without this, Next streams a 200 shell (the root loading.tsx opens a Suspense
// boundary before this component runs) and an unknown slug becomes a soft 404
// that crawlers index as a real page.
export const dynamicParams = false;
export const revalidate = 60;

export function generateStaticParams() {
  return ROUTABLE_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  return collectionMetadata(slug);
}

export async function collectionMetadata(slug: string, live?: boolean): Promise<Metadata> {
  const collection = getCollection(slug);
  if (!collection) return { title: "Collection Not Found" };
  // Index eligibility follows the canonical collection, even on filtered URLs.
  const products = await getProducts(live);
  const empty = filterByCollection(products, collection).length === 0;
  return {
    ...(empty ? { robots: SEARCH_RESULTS_ROBOTS } : {}),
    ...catalogueMetadata(
      `/collections/${collection.slug}`,
      collection.seoTitle || collection.label,
      collection.seoDescription || collection.description,
      collection.seoImage,
      collection.imageAlt
    ),
  };
}

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  return <CollectionView slug={(await params).slug} />;
}
