import type { Metadata } from "next";
import { HeroSection } from "@/components/home/HeroSection";
import { StatsBar } from "@/components/home/StatsBar";
import { TrendingCarousel } from "@/components/home/TrendingCarousel";
import { CollectionsGrid } from "@/components/home/CollectionsGrid";
import { ProductCatalogue } from "@/components/home/ProductCatalogue";
import { GenderSplit } from "@/components/home/GenderSplit";
import { ValuesSection } from "@/components/home/ValuesSection";
import { CtaBanner } from "@/components/home/CtaBanner";
import { NewsletterBanner } from "@/components/home/NewsletterBanner";
import { canonical } from "@/lib/seo";
import { organizationSchema, websiteSchema } from "@/lib/structured-data";
import { JsonLd } from "@/components/seo/JsonLd";

export const revalidate = 60;
export const metadata: Metadata = { alternates: canonical("/") };

export default function Home() {
  return <HomeView />;
}

export function HomeView({ live }: { live?: boolean }) {
  return (
    <>
      <JsonLd data={[organizationSchema(), websiteSchema()]} />
      <HeroSection />
      <StatsBar />
      <CollectionsGrid />
      <ProductCatalogue live={live} />
      <TrendingCarousel live={live} />
      <GenderSplit />
      <ValuesSection />
      <CtaBanner />
      <NewsletterBanner />
    </>
  );
}
