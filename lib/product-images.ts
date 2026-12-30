import type { Product, ProductVariant } from "@/components/products/types";

/** Keep the same primary photo on the variant landing page, in JSON-LD and in XML. */
export function productPhotos(product: Product, variant?: ProductVariant | null): string[] {
  const gallery = product.hasPlaceholderImage ? [] : product.images;
  const photos = [variant?.thumbnail, ...gallery];
  return [...new Set(photos.filter((src): src is string => !!src?.trim()))];
}
