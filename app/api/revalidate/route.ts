import { NextRequest, NextResponse } from "next/server";
import { revalidatePath, revalidateTag } from "next/cache";

import { COLLECTIONS } from "@/config/collections";
import { checkInternalRequest } from "@/lib/internal-auth";

/**
 * On-demand ISR revalidation, called by the Medusa backend's
 * revalidate-storefront subscriber whenever a product, variant, or price
 * changes in the admin. Without this, edits only show up once the
 * storefront's time-based revalidation window happens to expire.
 */
export async function POST(req: NextRequest) {
  // Constant-time check, so response timing reveals nothing about the secret.
  if (checkInternalRequest(req) !== "ok") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { tag } = (await req.json().catch(() => ({}))) as { tag?: unknown };
  const target = typeof tag === "string" && tag ? tag : "products";

  // A webhook needs data to expire immediately, not just be marked stale,
  // see revalidateTag's docs on { expire: 0 } for external-caller triggers.
  revalidateTag(target, { expire: 0 });
  if (target === "products") {
    // Include route HTML and JSON-LD, including previously missing products.
    for (const path of ["/", "/products", "/collections", "/new-arrivals", "/best-sellers"]) revalidatePath(path);
    revalidatePath("/products/[id]", "page");
    // These pages are built for each slug, even if Medusa was offline at build time.
    for (const { slug } of COLLECTIONS) revalidatePath(`/collections/${slug}`);
  }

  return NextResponse.json({ revalidated: true, tag: target });
}
