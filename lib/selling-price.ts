export interface MedusaCalculatedPrice {
  calculated_amount: number | null;
  original_amount: number | null;
  currency_code: string;
  calculated_price?: { price_list_id?: string | null; price_list_type?: string | null };
}

export function requiresSale(metadata?: Record<string, unknown> | null) {
  return process.env.EYRA_REQUIRE_SALE_PRICES === "true" ||
    metadata?.eyra_require_sale === true || metadata?.eyra_require_sale === "true";
}

/** Medusa amounts are in rupees. The base price alone is only safe for legacy products. */
export function sellingPrice(value: MedusaCalculatedPrice | null, required: boolean) {
  const price = value?.calculated_amount;
  const mrp = value?.original_amount;
  if (value?.currency_code?.toLowerCase() !== "inr" || !price || !Number.isFinite(price) || price <= 0) return null;
  const sale = value.calculated_price?.price_list_type === "sale" && !!value.calculated_price.price_list_id;
  if (required && !sale) return null;
  if (sale && (!mrp || !Number.isFinite(mrp) || mrp < price)) return null;
  return { price, originalPrice: sale ? mrp! : price };
}
