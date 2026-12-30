/** Who a product is made for. Set by the product's category in Medusa. */
export type Audience = "men" | "women" | "couple";

/**
 * A size the customer chose, exactly as written in Medusa ("7", "7.5", "S").
 * A number is an older cart or wishlist line saved before sizes were text.
 */
export type ChosenSize = string | number | null;

/** One purchasable variant of a product, priced by Medusa. */
export interface ProductVariant {
  id: string;
  title: string;
  price: number;
  originalPrice: number;
  /** Distinguishes an explicit equal-price Sale from a legacy base-only price. */
  hasSalePrice?: boolean;
  inStock: number;
  thumbnail?: string;
  merchant?: MerchantAttributes;
  /** Option title → chosen value, for example { Size: "12" } or { Pack: "Pair" }. */
  options: Record<string, string>;
}

/** A choice the customer makes on the product page, besides ring size. */
export interface ProductChoice {
  title: string;
  values: string[];
}

/** Only attributes supplied by Medusa. Missing values are omitted from the feed. */
export interface MerchantAttributes {
  material?: string;
  color?: string;
  ageGroup?: "newborn" | "infant" | "toddler" | "kids" | "adult";
  gender?: "male" | "female" | "unisex";
  condition?: "new" | "used" | "refurbished";
  gtin?: string;
  mpn?: string;
  identifierExists?: boolean;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  originalPrice: number;
  description: string;
  images: string[];
  /** A UI-only fallback must never be advertised as a product photograph. */
  hasPlaceholderImage?: boolean;
  /** Approved descriptions keyed by the original image URL. */
  imageAlt?: Record<string, string>;
  seoTitle?: string;
  seoDescription?: string;
  merchant?: MerchantAttributes;
  inStock: number;
  type: "ring" | "pendant" | "bracelet" | "anklet" | "earring";
  /** Who the product is for, from its Medusa categories. Empty when none are set. */
  audiences?: Audience[];
  /** Medusa variant ID for the cheapest/default variant. Undefined for mock data. */
  variantId?: string;
  /** True when variants differ in price, so listings show "From ₹x". */
  hasPriceRange?: boolean;
  /** True when the customer must choose (size, pack, chain) before adding to the cart. */
  needsChoice?: boolean;
  /** Every variant. Only filled on the product page, where the choice is made. */
  variants?: ProductVariant[];
  /** The product type as named in Medusa ("chain"), which `type` may group under another. Used by search. */
  typeLabel?: string;
  /** Medusa tags ("925 Sterling", "Anti-tarnish"). Used by search. */
  tags?: string[];
  /** Medusa category names. Used by search. */
  categories?: string[];
  /** Medusa collection titles. Used by search, with the storefront collections the product falls in. */
  collections?: string[];
}
