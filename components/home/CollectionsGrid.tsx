import Link from "next/link";
import { FadeIn } from "@/components/ui/FadeIn";
import { COLLECTIONS as ALL_COLLECTIONS } from "@/config/collections";
import { tileWidths } from "@/lib/tile-grid";
import { TileImage } from "@/components/ui/TileImage";

// The product-type collections, taken from the shared config so the homepage
// and the footer always offer the same categories.
const COLLECTIONS = ALL_COLLECTIONS.filter((c) =>
  ["rings", "pendants", "anklets", "earrings", "bracelets"].includes(c.slug)
).map((c) => ({
  src: c.image,
  label: c.label,
  href: `/collections/${c.slug}`,
}));

// Below lg the grid has two per row; an odd tile out takes the whole row at the
// height of a normal tile, worked out from the grid's width (gap 8px, 16px from
// sm). Five fit one row on large screens.
const PHONE_WIDTHS = tileWidths(COLLECTIONS.length, 2);
const PHONE_TILE: Record<number, string> = {
  1: "aspect-[3/4]",
  2: "col-span-2 h-[calc((100cqw_-_8px)*2/3)] sm:h-[calc((100cqw_-_16px)*2/3)] lg:col-span-1 lg:h-auto lg:aspect-[3/4]",
};

export function CollectionsGrid() {
  return (
    <section className="bg-ivory py-24">
      <div className="max-w-screen-xl mx-auto px-6 lg:px-16">

        {/* Section heading */}
        <FadeIn className="mb-4">
          <p className="font-display italic font-light leading-[1.05] text-[clamp(2.2rem,4.5vw,4rem)] text-jet">
            Explore our signature collections
          </p>
        </FadeIn>

        {/* View all */}
        <FadeIn delay={80} className="mb-14 flex">
          <Link
            href="/collections"
            className="text-[0.78rem] font-sans font-light tracking-[0.14em] uppercase text-carbon border-b border-carbon pb-px hover:text-jet hover:border-jet transition-colors duration-300"
          >
            View all
          </Link>
        </FadeIn>

        {/* One row of five on large screens */}
        <div className="@container grid grid-cols-2 lg:grid-cols-5 gap-2 sm:gap-4">
          {COLLECTIONS.map((col, i) => (
            <FadeIn key={col.label} delay={i * 80} className={PHONE_TILE[PHONE_WIDTHS[i]]}>
              <Link href={col.href} className="group block relative overflow-hidden rounded-2xl bg-pewter h-full">
                {PHONE_WIDTHS[i] > 1 ? (
                  // Stretched below lg: show the whole photo there, a normal tile from lg.
                  <TileImage
                    src={col.src}
                    alt={col.label}
                    sizes="(max-width: 1024px) 100vw, 20vw"
                    stretchedClass="lg:hidden"
                    normalClass="hidden lg:block"
                  />
                ) : (
                  <TileImage src={col.src} alt={col.label} sizes="(max-width: 1024px) 50vw, 20vw" />
                )}
                <div className="absolute inset-0 bg-black/15 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/50 to-transparent px-3 pb-3 pt-10 sm:px-6 sm:pb-6 sm:pt-16">
                  <p className="font-display font-light text-[0.95rem] sm:text-[1.3rem] leading-tight tracking-[0.04em] sm:tracking-[0.06em] text-white">
                    {col.label}
                  </p>
                </div>
              </Link>
            </FadeIn>
          ))}
        </div>

      </div>
    </section>
  );
}
