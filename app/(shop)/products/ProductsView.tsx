import { ProductsClient } from "@/components/products/ProductsClient";
import { CtaBanner } from "@/components/home/CtaBanner";
import { NewsletterBanner } from "@/components/home/NewsletterBanner";
import { getProducts } from "@/lib/medusa";

export async function ProductsView({ query = "", live }: { live?: boolean; query?: string }) {
  const products = await getProducts(live);
  return (
    <>
      <ProductsClient products={products} initialQuery={query} />
      <CtaBanner />
      <NewsletterBanner />
    </>
  );
}
