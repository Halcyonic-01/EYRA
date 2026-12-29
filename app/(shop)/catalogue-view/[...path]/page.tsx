import { connection } from "next/server";
import { notFound } from "next/navigation";
import { SEARCH_RESULTS_ROBOTS, canonical } from "@/lib/seo";
import { metadata as productsMetadata } from "../../products/page";
import { ProductsView } from "../../products/ProductsView";
import { ProductView } from "../../products/[id]/ProductView";
import { productMetadata } from "../../products/[id]/page";
import { CollectionView } from "../../collections/[slug]/CollectionView";
import { generateMetadata as collectionMetadata } from "../../collections/[slug]/page";

import { HomeView, metadata as homeMetadata } from "../../page";
import { CollectionsPageView, metadata as collectionsMetadata } from "../../collections/page";
import { BestSellersPageView, metadata as bestSellersMetadata } from "../../best-sellers/page";
import { NewArrivalsPageView, metadata as newArrivalsMetadata } from "../../new-arrivals/page";

type Props = {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params, searchParams }: Props) {
  await connection();
  const [section, id] = (await params).path;
  if (section === "home") return homeMetadata;
  if (section === "best-sellers") return bestSellersMetadata;
  if (section === "new-arrivals") return newArrivalsMetadata;
  if (section === "collections") return id ? collectionMetadata({ params: Promise.resolve({ slug: id }) }) : collectionsMetadata;
  if (id) return productMetadata(id, true);
  const { q } = await searchParams;
  return {
    ...productsMetadata,
    ...(String(q ?? "").trim() ? { robots: SEARCH_RESULTS_ROBOTS, alternates: null } : { alternates: canonical("/products") }),
  };
}

export default async function CatalogueView({ params, searchParams }: Props) {
  await connection();
  const [section, id] = (await params).path;
  const { q, variant, filter } = await searchParams;
  if (section === "home") return <HomeView live />;
  if (section === "best-sellers") return <BestSellersPageView live />;
  if (section === "new-arrivals") return <NewArrivalsPageView live />;
  if (section === "collections") return id
    ? <CollectionView live slug={id} filter={String(filter ?? "")} />
    : <CollectionsPageView live />;
  if (section !== "products") notFound();
  if (id) return <ProductView live id={id} variant={String(variant ?? "")} />;
  return <ProductsView live query={typeof q === "string" ? q : ""} />;
}
