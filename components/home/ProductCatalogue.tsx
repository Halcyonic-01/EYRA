import { ProductsClient } from "@/components/products/ProductsClient";
import { getProducts } from "@/lib/medusa";

/**
 * The full /products catalogue, filters and sorting included, on the homepage.
 * getProducts is the same cached fetch the Most Loved carousel uses, so this
 * adds no extra request to the backend.
 */
export async function ProductCatalogue({ live }: { live?: boolean }) {
  const products = await getProducts(live);

  return (
    <section aria-labelledby="home-catalogue-heading" className="bg-white pt-16 sm:pt-24">
      <ProductsClient products={products} eagerImages={0} headingLevel="h2" headingId="home-catalogue-heading" />
    </section>
  );
}
