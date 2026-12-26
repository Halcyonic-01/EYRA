import type { DetailProduct } from "@/lib/products";
import { SITE_URL } from "@/lib/seo";
import { BRAND_NAME, absoluteUrl, isAvailable, variantUrl } from "@/lib/structured-data";

const categories = { ring: 200, pendant: 192, bracelet: 191, anklet: 189, earring: 194 };

function tag(name: string, value: string | number): string {
  const text = String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&apos;").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");
  return `<g:${name}>${text}</g:${name}>`;
}

/** One listing per purchasable SKU, including out-of-stock sizes. */
export function feedXml(products: DetailProduct[]): string {
  const items: string[] = [];
  for (const product of products) {
    const variants = product.variants ?? [];
    const images = product.images.filter(Boolean).map(absoluteUrl);
    if (!images.length) continue;
    const chain = /chain|necklace/i.test(product.typeLabel ?? "");
    const men = product.audiences?.includes("men");
    const women = product.audiences?.includes("women");
    for (const variant of variants) {
      if (!Number.isFinite(variant.price) || variant.price <= 0) continue;
      const size = product.sizeOptionTitle ? variant.options[product.sizeOptionTitle] : undefined;
      if (size && !product.sizes.includes(size)) continue;
      const options = Object.entries(variant.options)
        .filter(([, value]) => value && !/^default/i.test(value))
        .map(([key, value]) => key === product.sizeOptionTitle ? `Size ${value}` : value);
      const title = options.length ? `${product.name} (${options.join(", ")})` : product.name;
      const description = product.description?.trim() || `${product.name}. 925 sterling silver jewellery by ${BRAND_NAME}.`;
      items.push([
        "<item>",
        tag("id", variant.id),
        variants.length > 1 ? tag("item_group_id", product.id) : "",
        tag("title", title.slice(0, 150)),
        tag("description", description.slice(0, 5000)),
        tag("link", variantUrl(product.id, variant.id)),
        tag("image_link", images[0]),
        ...images.slice(1, 11).map((url) => tag("additional_image_link", url)),
        tag("availability", isAvailable(variant.inStock) ? "in_stock" : "out_of_stock"),
        tag("price", `${variant.price.toFixed(2)} INR`),
        (variant.originalPrice > variant.price || (variant.hasSalePrice && variant.originalPrice === variant.price)) && Number.isFinite(variant.originalPrice)
          ? tag("maximum_retail_price", `${variant.originalPrice.toFixed(2)} INR`) : "",
        tag("brand", BRAND_NAME),
        tag("condition", "new"),
        tag("identifier_exists", "no"),
        tag("google_product_category", chain ? 196 : categories[product.type]),
        tag("product_type", `Jewellery > ${chain ? "Chains" : product.typeLabel || product.type}`),
        tag("material", "925 Sterling Silver"),
        tag("color", "Silver"),
        tag("age_group", "adult"),
        tag("gender", men && !women ? "male" : women && !men ? "female" : "unisex"),
        size ? tag("size", size) : "",
        "<g:shipping><g:country>IN</g:country><g:service>Standard</g:service><g:price>0.00 INR</g:price></g:shipping>",
        "</item>",
      ].join(""));
    }
  }
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
<channel>
<title>${BRAND_NAME}</title>
<link>${SITE_URL}</link>
<description>925 sterling silver jewellery by ${BRAND_NAME}</description>
${items.join("\n")}
</channel>
</rss>
`;
}
