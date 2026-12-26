import { rupees } from "@/config/offers";

type Props = {
  price: number;
  originalPrice?: number | null;
  hasPriceRange?: boolean;
  className?: string;
  priceClass?: string;
};

/** The two amounts always describe the same variant and quantity. */
export function ProductPrice({ price, originalPrice, hasPriceRange, className, priceClass }: Props) {
  return (
    <span className={`flex flex-col font-sans tabular-nums ${className ?? ""}`}>
      <span className={`font-medium text-black ${priceClass ?? "text-[15px] leading-[22px]"}`}>
        {hasPriceRange ? "From " : ""}{rupees(price)}
      </span>
      <span className="flex flex-wrap items-baseline gap-x-1.5 text-[11px] leading-[17px] text-[#6F6F6F]">
        {originalPrice != null && originalPrice > price && (
          <s className="whitespace-nowrap">MRP {rupees(originalPrice)}</s>
        )}
        <span className="whitespace-nowrap">Incl. of all taxes</span>
      </span>
    </span>
  );
}
