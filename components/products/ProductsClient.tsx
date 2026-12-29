"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { ProductCard } from "./ProductCard";
import { cardImageLoading } from "./cardImageLoading";
import { Dropdown } from "@/components/ui/Dropdown";
import type { Audience, Product } from "./types";
import { buildSearchIndex, searchProducts } from "@/lib/search";

type ProductType = "ring" | "pendant" | "bracelet" | "anklet" | "earring";
type SortOption = "trending" | "price-asc" | "price-desc" | "newest";
type PriceRange = "all" | "under-1500" | "1500-2500" | "2500-4000" | "above-4000";

const PRICE_RANGES: { label: string; value: PriceRange }[] = [
  { label: "All prices", value: "all" },
  { label: "Under ₹1,500", value: "under-1500" },
  { label: "₹1,500 – ₹2,500", value: "1500-2500" },
  { label: "₹2,500 – ₹4,000", value: "2500-4000" },
  { label: "Above ₹4,000", value: "above-4000" },
];

const SORT_OPTIONS: { label: string; value: SortOption }[] = [
  { label: "Trending", value: "trending" },
  { label: "Price: Low to High", value: "price-asc" },
  { label: "Price: High to Low", value: "price-desc" },
  { label: "Newest", value: "newest" },
];

const TYPE_OPTIONS: { label: string; value: ProductType }[] = [
  { label: "Rings", value: "ring" },
  { label: "Pendants", value: "pendant" },
  { label: "Bracelets", value: "bracelet" },
  { label: "Anklets", value: "anklet" },
  { label: "Earrings", value: "earring" },
];

const AUDIENCE_OPTIONS: { label: string; value: Audience }[] = [
  { label: "Men", value: "men" },
  { label: "Women", value: "women" },
  { label: "Couple", value: "couple" },
];

function priceInRange(price: number, range: PriceRange): boolean {
  switch (range) {
    case "under-1500": return price < 1500;
    case "1500-2500": return price >= 1500 && price <= 2500;
    case "2500-4000": return price > 2500 && price <= 4000;
    case "above-4000": return price > 4000;
    default: return true;
  }
}

function CheckboxRow({
  label,
  checked,
  onClick,
}: {
  label: string;
  checked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="w-full flex items-center gap-3 cursor-pointer group text-left py-1.5"
      onClick={onClick}
    >
      <span
        className={`w-4 h-4 border rounded-sm flex items-center justify-center shrink-0 transition-colors duration-150 ${
          checked ? "bg-black border-black" : "border-[#CFCFCF] group-hover:border-black"
        }`}
      >
        {checked && (
          <svg width="9" height="7" viewBox="0 0 9 7" fill="none" aria-hidden="true">
            <path d="M1 3.5L3.5 6L8 1" stroke="white" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </span>
      <span className="font-sans font-light text-[12px] leading-[18px] sm:text-[14px] sm:leading-[21px] text-[#3D3D3D] group-hover:text-black transition-colors duration-150">
        {label}
      </span>
    </button>
  );
}

function RadioRow({
  label,
  checked,
  onClick,
}: {
  label: string;
  checked: boolean;
  onClick: () => void;
}) {
  return (
    <button
      className="w-full flex items-center gap-3 cursor-pointer group text-left py-1.5"
      onClick={onClick}
    >
      <span
        className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors duration-150 ${
          checked ? "border-black" : "border-[#CFCFCF] group-hover:border-black"
        }`}
      >
        {checked && <span className="w-2 h-2 rounded-full bg-black block" />}
      </span>
      <span className="font-sans font-light text-[14px] leading-[21px] text-[#3D3D3D] group-hover:text-black transition-colors duration-150">
        {label}
      </span>
    </button>
  );
}

export function ProductsClient({
  products,
  initialQuery = "",
  eagerImages = 4,
  headingLevel = "h1",
  headingId,
}: {
  products: Product[];
  initialQuery?: string;
  /** Cards whose main photo loads at once: the first row. 0 when the grid starts below the fold. */
  eagerImages?: number;
  /** h2 when embedded in a page that already has its own h1, such as the homepage. */
  headingLevel?: "h1" | "h2";
  headingId?: string;
}) {
  const Heading = headingLevel;
  const [selectedTypes, setSelectedTypes] = useState<ProductType[]>([]);
  const [selectedAudiences, setSelectedAudiences] = useState<Audience[]>([]);
  const [priceRange, setPriceRange] = useState<PriceRange>("all");
  const [sortBy, setSortBy] = useState<SortOption>("trending");
  const [query, setQuery] = useState(initialQuery);

  // Browsing and filtering need no search index. Build it on the first
  // non-empty query and reuse it for subsequent keystrokes.
  const deferredQuery = useDeferredValue(query);
  const searching = Boolean(deferredQuery.trim());
  const index = useMemo(() => searching ? buildSearchIndex(products) : null, [products, searching]);
  const search = useMemo(
    () => index ? searchProducts(index, deferredQuery) : null,
    [index, deferredQuery]
  );

  const filtered = useMemo(() => {
    // With a query, results come in order of relevance; without one, in catalogue order.
    let result = search ? [...search.products] : [...products];
    if (selectedTypes.length > 0) {
      result = result.filter((p) => selectedTypes.includes(p.type));
    }
    if (selectedAudiences.length > 0) {
      result = result.filter((p) => (p.audiences ?? []).some((a) => selectedAudiences.includes(a)));
    }
    result = result.filter((p) => priceInRange(p.price, priceRange));
    if (sortBy === "price-asc") result.sort((a, b) => a.price - b.price);
    if (sortBy === "price-desc") result.sort((a, b) => b.price - a.price);
    // getProducts returns the catalogue in Medusa's creation order, so the
    // newest stock is last; that is how /new-arrivals decides what is new.
    if (sortBy === "newest") {
      const position = new Map(products.map((p, i) => [p.id, i]));
      result.sort((a, b) => (position.get(b.id) ?? 0) - (position.get(a.id) ?? 0));
    }
    return result;
  }, [products, search, selectedTypes, selectedAudiences, priceRange, sortBy]);

  // Tells the shopper when the results are not a straight match for what they typed.
  const searchNotice =
    search && filtered.length > 0
      ? search.mode === "corrected" && search.correctedQuery
        ? `Showing results for “${search.correctedQuery}”`
        : search.mode === "partial" || search.mode === "closest"
          ? `No exact matches for “${deferredQuery.trim()}”. Showing the closest products.`
          : null
      : null;

  function toggleType(type: ProductType) {
    setSelectedTypes((prev) =>
      prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
    );
  }

  function toggleAudience(audience: Audience) {
    setSelectedAudiences((prev) =>
      prev.includes(audience) ? prev.filter((a) => a !== audience) : [...prev, audience]
    );
  }

  function clearFilters() {
    setSelectedTypes([]);
    setSelectedAudiences([]);
    setPriceRange("all");
    setSortBy("trending");
    setQuery("");
  }

  // clearFilters resets sortBy too, so sort has to count as "active" here or
  // the only control that undoes it stays hidden while it is in effect.
  const typeCount = selectedTypes.length + selectedAudiences.length;
  const hasActiveFilters =
    typeCount > 0 || priceRange !== "all" || query.trim() !== "" || sortBy !== "trending";
  const typeLabel = typeCount === 0
    ? "Type"
    : typeCount === 1
      ? [...TYPE_OPTIONS, ...AUDIENCE_OPTIONS].find(
          (o) => o.value === selectedTypes[0] || o.value === selectedAudiences[0]
        )?.label
      : `Type (${typeCount})`;
  const priceLabel = priceRange === "all" ? "Price" : PRICE_RANGES.find((p) => p.value === priceRange)?.label;
  const sortLabel = sortBy === "trending" ? "Sort by" : SORT_OPTIONS.find((s) => s.value === sortBy)?.label;

  return (
    <div className="max-w-screen-xl mx-auto px-6 lg:px-10">

      <div className="w-full h-px bg-[#CFCFCF]" />

      {/* Search */}
      <div className="py-5 flex items-center gap-3 max-w-[420px]">
        <Search size={16} strokeWidth={1.5} className="text-[#6F6F6F] shrink-0" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search rings, chains, anklets…"
          aria-label="Search products"
          className="flex-1 bg-transparent font-sans font-light text-[15px] text-black placeholder:text-[#909090] focus:outline-none [&::-webkit-search-cancel-button]:hidden border-b border-[#CFCFCF] focus:border-black pb-1.5 transition-colors duration-200"
        />
        {query && (
          <button
            aria-label="Clear search"
            onClick={() => setQuery("")}
            className="text-[#6F6F6F] hover:text-black transition-colors duration-200 shrink-0"
          >
            <X size={16} strokeWidth={1.5} />
          </button>
        )}
      </div>

      <div className="w-full h-px bg-[#CFCFCF]" />

      {/* Page title */}
      <div className="py-5">
        <Heading id={headingId} className="font-sans font-normal text-[28px] leading-[42px] text-black">
          All Products ({filtered.length} results)
        </Heading>
        {searchNotice && (
          <p role="status" className="mt-1 font-sans font-normal text-[14px] text-[#626262]">
            {searchNotice}
          </p>
        )}
      </div>

      {/* Filter bar */}
      <div className="flex items-center gap-2 sm:gap-3 pb-5 overflow-x-auto">
        <Dropdown label={typeLabel ?? "Type"} active={typeCount > 0} compact closeArrow>
          {() => (
            <div className="flex flex-col min-w-[180px]">
              {TYPE_OPTIONS.map(({ label, value }) => (
                <CheckboxRow
                  key={value}
                  label={label}
                  checked={selectedTypes.includes(value)}
                  onClick={() => toggleType(value)}
                />
              ))}
              <div className="my-1.5 h-px bg-[#CFCFCF]" aria-hidden="true" />
              {AUDIENCE_OPTIONS.map(({ label, value }) => (
                <CheckboxRow
                  key={value}
                  label={label}
                  checked={selectedAudiences.includes(value)}
                  onClick={() => toggleAudience(value)}
                />
              ))}
            </div>
          )}
        </Dropdown>

        <Dropdown label={priceLabel ?? "Price"} active={priceRange !== "all"} compact>
          {(close) => (
            <div className="flex flex-col min-w-[190px]">
              {PRICE_RANGES.map(({ label, value }) => (
                <RadioRow
                  key={value}
                  label={label}
                  checked={priceRange === value}
                  onClick={() => {
                    setPriceRange(value);
                    close();
                  }}
                />
              ))}
            </div>
          )}
        </Dropdown>

        <Dropdown label={sortLabel ?? "Sort by"} active={sortBy !== "trending"} compact>
          {(close) => (
            <div className="flex flex-col min-w-[190px]">
              {SORT_OPTIONS.map(({ label, value }) => (
                <RadioRow
                  key={value}
                  label={label}
                  checked={sortBy === value}
                  onClick={() => {
                    setSortBy(value);
                    close();
                  }}
                />
              ))}
            </div>
          )}
        </Dropdown>

        {hasActiveFilters && (
          <button
            className="font-sans font-light text-[12px] sm:text-[13px] text-[#6F6F6F] hover:text-black underline underline-offset-2 transition-colors duration-200 shrink-0 whitespace-nowrap"
            onClick={clearFilters}
          >
            Clear all
          </button>
        )}
      </div>

      <div className="w-full h-px bg-[#CFCFCF]" />

      {/* Product grid */}
      <div className="py-8">
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4">
            <p className="font-sans font-normal text-[18px] text-[#6F6F6F] text-center">
              No products match your filters.
            </p>
            <button
              className="font-sans font-medium text-[14px] text-black underline underline-offset-2 hover:text-[#626262] transition-colors duration-200"
              onClick={clearFilters}
            >
              Clear all filters
            </button>
          </div>
        ) : (
          <>
            {headingLevel === "h1" && <h2 className="sr-only">Products</h2>}
            <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-6">
              {filtered.map((product, i) => (
                <div key={product.id}>
                  <ProductCard product={product} imageLoading={cardImageLoading(i, eagerImages)} />
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
