import type { Metadata } from "next";
import { WishlistClient } from "@/components/wishlist/WishlistClient";
import { CtaBanner } from "@/components/home/CtaBanner";
import { NewsletterBanner } from "@/components/home/NewsletterBanner";
import { getProductsWithVariants } from "@/lib/medusa";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  robots: PRIVATE_ROBOTS,
  title: "Wishlist",
  description: "Your saved items. Jewellery you love.",
};

export default async function WishlistPage() {
  const catalogue = await getProductsWithVariants();
  return (
    <>
      <WishlistClient catalogue={catalogue ?? []} />
      <CtaBanner />
      <NewsletterBanner />
    </>
  );
}
