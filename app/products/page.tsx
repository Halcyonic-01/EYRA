import type { Metadata } from "next";
import { ProductsClient } from "@/components/products/ProductsClient";
import { CtaBanner } from "@/components/home/CtaBanner";
import { NewsletterBanner } from "@/components/home/NewsletterBanner";
import { getProducts } from "@/lib/medusa";
import { SEARCH_RESULTS_ROBOTS, canonical } from "@/lib/seo";

const METADATA: Metadata = {
  title: "Products",
  description: "Browse our full collection of premium 925 sterling silver jewellery: rings, chains, anklets and more.",
};

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}): Promise<Metadata> {
  const { q } = await searchParams;
  // Search results (/products?q=...) stay out of the index; every other address points at /products.
  const searching = (Array.isArray(q) ? q.join("") : q ?? "").trim() !== "";
  return searching
    ? { ...METADATA, robots: SEARCH_RESULTS_ROBOTS }
    : { ...METADATA, alternates: canonical("/products") };
}

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const products = await getProducts();
  const { q } = await searchParams;

  return (
    <>
      <ProductsClient products={products} initialQuery={q ?? ""} />
      <CtaBanner />
      <NewsletterBanner />
    </>
  );
}
