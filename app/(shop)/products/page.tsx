import { ProductsView } from "./ProductsView";
import type { Metadata } from "next";
import { canonical } from "@/lib/seo";

const METADATA: Metadata = {
  title: "Products",
  description: "Browse our full collection of premium 925 sterling silver jewellery: rings, chains, anklets and more.",
};

export const metadata: Metadata = { ...METADATA, alternates: canonical("/products") };
export const revalidate = 60;

export default function ProductsPage() {
  return <ProductsView />;
}
