import type { MerchantAttributes } from "@/components/products/types";

type Metadata = Record<string, unknown> | null | undefined;

function text(value: unknown) {
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  const normalized = text(value)?.toLowerCase();
  return allowed.find((entry) => entry === normalized);
}

// Keep leading zeroes. A generic barcode or a Medusa SKU alone is no evidence
// of an assigned GTIN. Check both the permitted lengths and check digit.
function validGtin(value: unknown): value is string {
  if (typeof value !== "string" || !/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(value) || /^0+$/.test(value)) return false;
  const digits = value.split("").reverse();
  return digits.reduce((sum, digit, i) => sum + Number(digit) * (i % 2 ? 3 : 1), 0) % 10 === 0;
}

export function merchantAttributes(metadata: Metadata, variant?: {
  material?: string | null;
  ean?: string | null;
  upc?: string | null;
}): MerchantAttributes {
  const gtin = [metadata?.gtin, variant?.ean, variant?.upc].find(validGtin);
  const mpn = text(metadata?.mpn);
  const exists = metadata?.identifier_exists;
  return {
    material: text(variant?.material) ?? text(metadata?.material),
    color: text(metadata?.color),
    ageGroup: oneOf(metadata?.age_group, ["newborn", "infant", "toddler", "kids", "adult"]),
    gender: oneOf(metadata?.gender, ["male", "female", "unisex"]),
    condition: oneOf(metadata?.condition, ["new", "used", "refurbished"]),
    gtin,
    mpn,
    identifierExists: gtin || mpn || exists === true || exists === "yes" ? true :
      exists === false || exists === "no" ? false : undefined,
  };
}
