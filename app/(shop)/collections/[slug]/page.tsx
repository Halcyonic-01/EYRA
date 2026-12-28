import { CollectionView } from "./CollectionView";
import type { Metadata } from "next";
import {
  ROUTABLE_SLUGS,
  getCollection,
} from "@/config/collections";
import { canonical } from "@/lib/seo";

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
  const collection = getCollection(slug);
  if (!collection) return { title: "Collection Not Found" };
  return {
    title: collection.label,
    description: collection.description,
    // Filtered views (?filter=for-her) and aliases point at the collection itself.
    alternates: canonical(`/collections/${collection.slug}`),
  };
}

export default async function CollectionPage({ params }: { params: Promise<{ slug: string }> }) {
  return <CollectionView slug={(await params).slug} />;
}
