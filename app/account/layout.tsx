import type { Metadata } from "next";
import { PRIVATE_ROBOTS } from "@/lib/seo";

// The account page is a client component, so its metadata lives here.
export const metadata: Metadata = { robots: PRIVATE_ROBOTS };

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
