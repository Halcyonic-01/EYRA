import type { MetadataRoute } from "next";
import { isLaunchMode } from "@/lib/launch-mode";
import { SITE_URL } from "@/lib/seo";

// LAUNCH_MODE is read per request, so switching it needs no redeploy.
export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  // Launch mode: crawling stays allowed so the launch page's noindex is seen; no sitemap yet.
  if (isLaunchMode()) {
    return { rules: { userAgent: "*", allow: "/" } };
  }

  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Endpoints and the analytics proxy only; private pages use noindex, which a Disallow would hide.
      disallow: ["/api/", "/ev/"],
    },
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
