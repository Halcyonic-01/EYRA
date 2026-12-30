import Link from "next/link";
import { notFound } from "next/navigation";
import { ProductDetailClient } from "@/components/products/ProductDetailClient";
import { ProductGrid } from "@/components/products/ProductGrid";
import { CtaBanner } from "@/components/home/CtaBanner";
import { NewsletterBanner } from "@/components/home/NewsletterBanner";
import { getProductByHandle, getSimilarProducts } from "@/lib/medusa";
import { storeConfig } from "@/config/storeConfig";
import { productTrail, productSchema } from "@/lib/structured-data";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";
import { JsonLd } from "@/components/seo/JsonLd";
import { ProductReviews } from "@/components/reviews/ProductReviews";
import { getProductReviews } from "@/lib/reviews";

export async function ProductView({ id, variant, live }: { live?: boolean; id: string; variant?: string }) {
  const [product, similar, reviews] = await Promise.all([
    getProductByHandle(id, live),
    getSimilarProducts(id, 8, live),
    getProductReviews(id),
  ]);
  if (!product || (variant && !product.variants?.some((v) => v.id === variant))) notFound();
  // Ratings come only from approved customer reviews; with none, no rating is shown or claimed.
  const reviewSummary = reviews ? { average: reviews.summary.average, count: reviews.summary.count } : null;

  return (
    <>
      <JsonLd data={[productSchema(product, reviewSummary, variant)]} />
      <div className="bg-[#F7F7F7] pt-5">
        <div className="max-w-screen-xl mx-auto px-6 lg:px-10">
          <Breadcrumbs items={productTrail(product)} />
        </div>
      </div>
      <ProductDetailClient
        key={variant}
        product={product}
        initialVariantId={typeof variant === "string" ? variant : undefined}
        reviewSummary={reviewSummary}
        policy={{
          returnDays: storeConfig.policy.returnDays,
          exchangeDays: storeConfig.policy.exchangeDays,
        }}
      />

      <ProductReviews handle={id} initial={reviews} />

      {/* ── Similar products ─────────────────────── */}
      <section className="bg-white py-16">
        <div className="max-w-screen-xl mx-auto px-6 lg:px-10">

          {/* Section header */}
          <div className="flex items-end justify-between mb-10">
            <h2 className="font-display font-light italic text-[clamp(2rem,4vw,3rem)] leading-[1.1] text-black">
              Similar products
            </h2>
            <Link
              href="/products"
              className="font-sans font-light text-[18px] leading-[27px] text-[#505050] underline underline-offset-2 hover:text-black transition-colors duration-200 hidden sm:block"
            >
              View more jewellery
            </Link>
          </div>

          {/* Same cards as the products page: hover, swipe, offer line */}
          <ProductGrid products={similar} />

          {/* Mobile "view more" link */}
          <div className="mt-8 flex justify-center sm:hidden">
            <Link
              href="/products"
              className="font-sans font-light text-[16px] text-[#505050] underline underline-offset-2 hover:text-black transition-colors duration-200"
            >
              View more jewellery
            </Link>
          </div>
        </div>
      </section>

      <CtaBanner />
      <NewsletterBanner />
    </>
  );
}
