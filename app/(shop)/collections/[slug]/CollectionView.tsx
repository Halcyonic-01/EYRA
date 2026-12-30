import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { CollectionFilter } from "@/components/collections/CollectionFilter";
import { CtaBanner } from "@/components/home/CtaBanner";
import { NewsletterBanner } from "@/components/home/NewsletterBanner";
import { ProductGrid } from "@/components/products/ProductGrid";
import {
  canonicalSlug,
  filterByCollection,
  getCollection,
  getNarrowingCollections,
} from "@/config/collections";
import { getProducts } from "@/lib/medusa";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";

export async function CollectionView({ slug, filter, live }: { live?: boolean; slug: string; filter?: string }) {
  // "New" is a recency view rather than a product type, and lives at its own
  // top-level route. The homepage hero still links here, so keep it resolving.
  if (slug === "new") permanentRedirect("/new-arrivals");

  // Send aliases (/collections/necklaces, /collections/chains) to the canonical URL so there is a
  // single indexable address per collection.
  const canonicalTo = canonicalSlug(slug);
  if (canonicalTo) permanentRedirect(`/collections/${canonicalTo}`);

  const collection = getCollection(slug);
  if (!collection) notFound();

  // The narrowing buttons: For Her / For Him on a product-type page, and the
  // product types on an audience page. Only a known option can narrow the list.
  const narrowers = getNarrowingCollections(collection);
  const active = narrowers.find((c) => c.slug === filter) ?? null;

  const allProducts = await getProducts(live);
  let products = filterByCollection(allProducts, collection);
  if (active) products = filterByCollection(products, active);

  return (
    <>
      <section className="bg-white">
        <div className="max-w-screen-xl mx-auto px-6 lg:px-10 pt-10 pb-16">
          <Breadcrumbs items={[
            { name: "Home", path: "/" },
            { name: "Collections", path: "/collections" },
            { name: collection.label, path: `/collections/${collection.slug}` },
          ]} />
          <div className="max-w-[560px] mb-10">
            <h1 className="font-display font-light italic text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.1] text-black">
              <Link
                href={`/collections/${collection.slug}`}
                scroll={false}
                className="hover:opacity-70 transition-opacity duration-200"
              >
                {collection.label}
              </Link>
            </h1>
            <p className="mt-4 font-sans font-light text-base leading-7 text-[#505050]">
              {collection.intro || collection.description}
            </p>
            <CollectionFilter
              base={collection}
              options={narrowers}
              active={active}
            />
          </div>

          {/* Count + link to full catalogue */}
          <div className="flex items-end justify-between mb-6">
            <p className="font-sans font-normal text-[14px] sm:text-[16px] text-[#626262]">
              {products.length} {products.length === 1 ? "result" : "results"}
            </p>
            <Link
              href="/products"
              className="font-sans font-light text-[14px] sm:text-[16px] text-[#505050] underline underline-offset-2 hover:text-black transition-colors duration-200"
            >
              View all jewellery
            </Link>
          </div>

          <ProductGrid eagerImages={4} heading="Products" products={products} />
        </div>
      </section>

      <CtaBanner />
      <NewsletterBanner />
    </>
  );
}
