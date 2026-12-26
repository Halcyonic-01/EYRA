import { isLaunchMode } from "@/lib/launch-mode";
import { getProductsWithVariants } from "@/lib/medusa";
import { feedXml } from "@/lib/merchant-feed";

export const dynamic = "force-dynamic";

export async function GET() {
  const products = isLaunchMode() ? [] : await getProductsWithVariants();
  // Avoid replacing a healthy catalogue with an empty one after a backend outage.
  if (!products) return new Response("Catalogue unavailable", { status: 503 });
  return new Response(feedXml(products), {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "no-store" },
  });
}
