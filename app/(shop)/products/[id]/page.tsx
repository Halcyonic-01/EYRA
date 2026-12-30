import { ProductView } from "./ProductView";
import { getProductByHandle } from "@/lib/medusa";
import type { Metadata } from "next";
import { catalogueMetadata } from "@/lib/seo";
import { productPhotos } from "@/lib/product-images";

export const revalidate = 60;

// Generate on first visit so a build never pins catalogue prices.
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  return productMetadata(id);
}

export async function productMetadata(id: string, live?: boolean): Promise<Metadata> {
  const product = await getProductByHandle(id, live);
  if (!product) return { title: "Product Not Found" };
  const [image] = productPhotos(product);
  return catalogueMetadata(
    `/products/${encodeURIComponent(product.id)}`,
    product.seoTitle || product.name,
    product.seoDescription || product.description,
    image,
    image && product.imageAlt?.[image]
  );
}

export default async function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return <ProductView id={(await params).id} />;
}
