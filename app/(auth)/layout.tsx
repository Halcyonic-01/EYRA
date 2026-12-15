import type { Metadata } from "next";
import { PRIVATE_ROBOTS } from "@/lib/seo";

// The sign-in and sign-up pages are client components, so their metadata lives here.
export const metadata: Metadata = { robots: PRIVATE_ROBOTS };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
