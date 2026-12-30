import type { DetailProduct } from "@/lib/products";
import { productPhotos } from "@/lib/product-images";
import { canonicalProductType } from "@/lib/product-type";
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
    const description = product.description?.trim();
    const name = product.name.trim();
    if (!description || !name) continue;
    const variants = (product.variants ?? []).filter((v) => {
      if (!Number.isFinite(v.price) || v.price <= 0) return false;
      if (!product.sizeOptionTitle) return true;
      return product.sizes.includes(v.options[product.sizeOptionTitle]);
    });
    const options = variants.map((v) => Object.entries(v.options)
      .filter(([, value]) => value && !/^default(?: title| option value)?$/i.test(value)));
    // A group must have distinguishable choices, including Pack and Chain.
    const grouped = variants.length > 1 && options.every((entries) => entries.length > 0) &&
      new Set(options.map((entries) => JSON.stringify([...entries].sort()))).size === variants.length;
    const type = canonicalProductType(product.typeLabel);
    const chain = /^(chain|necklace)s?$/i.test(product.typeLabel?.trim() ?? "");
    const couple = product.audiences?.includes("couple");
    const men = product.audiences?.includes("men");
    const women = product.audiences?.includes("women");
    for (const [i, variant] of variants.entries()) {
      const images = productPhotos(product, variant).map(absoluteUrl);
      if (!images.length) continue;
      const size = product.sizeOptionTitle ? variant.options[product.sizeOptionTitle] : undefined;
      const attributes = variant.merchant ?? product.merchant;
      const gender = attributes?.gender ?? (men && !women && !couple ? "male" : women && !men && !couple ? "female" : undefined);
      const labels = options[i].map(([key, value]) => key === product.sizeOptionTitle ? `Size ${value}` : value);
      const suffix = labels.length ? ` (${labels.join(", ")})` : "";
      const title = name.slice(0, Math.max(0, 150 - suffix.length)) + suffix;
      items.push([
        "<item>",
        tag("id", variant.id),
        grouped ? tag("item_group_id", product.id) : "",
        grouped ? tag("item_group_title", name.slice(0, 150)) : "",
        ...(grouped ? options[i].map(([key, value]) =>
          `<g:variant_option>${tag("name", key)}${tag("value", value)}</g:variant_option>`
        ) : []),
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
        attributes?.condition ? tag("condition", attributes.condition) : "",
        attributes?.gtin ? tag("gtin", attributes.gtin) : "",
        attributes?.mpn ? tag("mpn", attributes.mpn) : "",
        attributes?.identifierExists === false && !attributes.gtin && !attributes.mpn ? tag("identifier_exists", "no") : "",
        type ? tag("google_product_category", chain ? 196 : categories[type]) : "",
        product.typeLabel ? tag("product_type", `Jewellery > ${product.typeLabel}`) : "",
        attributes?.material ? tag("material", attributes.material) : "",
        attributes?.color ? tag("color", attributes.color) : "",
        attributes?.ageGroup ? tag("age_group", attributes.ageGroup) : "",
        gender ? tag("gender", gender) : "",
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
