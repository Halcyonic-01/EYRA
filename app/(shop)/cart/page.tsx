import type { Metadata } from "next";
import { CartClient } from "@/components/cart/CartClient";
import { PRIVATE_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  robots: PRIVATE_ROBOTS,
  title: "Cart",
  description: "Review your cart and proceed to checkout.",
};

export default function CartPage() {
  return <CartClient />;
}
