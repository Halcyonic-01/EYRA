import type { Metadata } from "next";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  robots: PRIVATE_ROBOTS,
  title: "Checkout",
  description: "Complete your purchase with secure checkout.",
};

export default function CheckoutPage() {
  return <CheckoutClient />;
}
