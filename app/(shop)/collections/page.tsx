import type { Metadata } from "next";
import Link from "next/link";
import { CtaBanner } from "@/components/home/CtaBanner";
import { NewsletterBanner } from "@/components/home/NewsletterBanner";
import { COLLECTIONS, filterByCollection } from "@/config/collections";
import { getProducts } from "@/lib/medusa";
import { tileWidths } from "@/lib/tile-grid";
import { TileImage } from "@/components/ui/TileImage";
import { canonical } from "@/lib/seo";

// One tile per row on phones, two from sm and three from lg. Tiles in a short
// last row share it at the height of a normal tile, worked out from the grid's
// width (gap 20px). lg uses six columns so a row of two can split it evenly.
const SM_TILE: Record<number, string> = {
  1: "sm:col-span-1",
  2: "sm:col-span-2 sm:aspect-auto sm:h-[calc((100cqw_-_20px)*2/3)]",
};
const LG_TILE: Record<number, string> = {
  1: "lg:col-span-2 lg:aspect-[3/4] lg:h-auto",
  1.5: "lg:col-span-3 lg:aspect-auto lg:h-[calc((100cqw_-_40px)*4/9)]",
  3: "lg:col-span-6 lg:aspect-auto lg:h-[calc((100cqw_-_40px)*4/9)]",
};
const SM_WIDTHS = tileWidths(COLLECTIONS.length, 2);
const LG_WIDTHS = tileWidths(COLLECTIONS.length, 3);

// A stretched tile shows its whole photo over a blurred copy (TileImage), only at
// the sizes where it is stretched: keyed by [stretched from sm, stretched from lg].
const FIT: Record<string, { stretched?: string; normal?: string }> = {
  "false,false": {},
  "true,false": { stretched: "hidden sm:block lg:hidden", normal: "sm:hidden lg:block" },
  "false,true": { stretched: "hidden lg:block", normal: "lg:hidden" },
  "true,true": { stretched: "hidden sm:block", normal: "sm:hidden" },
};

export const metadata: Metadata = {
  alternates: canonical("/collections"),
  title: "Collections",
  description:
    "Explore every EYRA collection of 925 sterling silver jewellery, from stacking rings to layered chains and delicate anklets.",
};

export default function CollectionsPage() {
  return <CollectionsPageView />;
}

export async function CollectionsPageView({ live }: { live?: boolean }) {
  const products = await getProducts(live);

  return (
    <>
      <section className="bg-white">
        <div className="max-w-screen-xl mx-auto px-6 lg:px-10 pt-10 pb-16">
          {/* Heading */}
          <div className="max-w-[560px] mb-12">
            <h1 className="font-display font-light italic text-[clamp(2.25rem,5vw,3.5rem)] leading-[1.1] text-black mb-4">
              Collections
            </h1>
            <p className="font-sans font-light text-[18px] leading-[27px] text-[#505050]">
              Every piece is cut from 925 sterling silver, hallmarked and
              finished to resist tarnish. Find the shape that fits you.
            </p>
          </div>

          {/* Collection tiles */}
          <div className="@container grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-5">
            {COLLECTIONS.map((collection, i) => {
              const count = filterByCollection(products, collection).length;
              const fit = FIT[`${SM_WIDTHS[i] > 1},${LG_WIDTHS[i] > 1}`];
              return (
                <Link
                  key={collection.slug}
                  href={`/collections/${collection.slug}`}
                  className={`group block relative overflow-hidden bg-pewter aspect-[3/4] ${SM_TILE[SM_WIDTHS[i]]} ${LG_TILE[LG_WIDTHS[i]]}`}
                >
                  <TileImage
                    src={collection.image}
                    alt={collection.imageAlt || collection.label}
                    stretchedClass={fit.stretched}
                    normalClass={fit.normal}
                    sizes={`(max-width: 640px) 100vw, (max-width: 1024px) ${SM_WIDTHS[i] * 50}vw, ${Math.round(LG_WIDTHS[i] * 33)}vw`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/15 to-transparent pointer-events-none" />

                  <div className="absolute bottom-8 left-7 right-7">
                    <h2 className="font-display font-light text-[1.75rem] leading-tight text-white mb-2">
                      {collection.label}
                    </h2>
                    <p className="font-sans font-light text-[0.82rem] leading-relaxed text-white/80 mb-3">
                      {collection.description}
                    </p>
                    <span className="font-sans font-light text-[0.7rem] tracking-[0.2em] uppercase text-white/70">
                      {count} {count === 1 ? "piece" : "pieces"}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <CtaBanner />
      <NewsletterBanner />
    </>
  );
}
