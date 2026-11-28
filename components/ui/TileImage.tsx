"use client";

import { useState } from "react";
import Image from "next/image";

/** Fades the photo's left and right edges into the blurred fill behind it. */
const EDGE_FADE = "linear-gradient(to right, transparent, #000 16%, #000 84%, transparent)";

/**
 * A collection tile's photo. A normal tile fills with the photo (object-cover).
 * Where a tile is stretched across a row, the whole photo is shown instead, in a
 * frame of its own proportions centred in the tile, over a blurred, darkened
 * copy that fills the rest; the frame's sides fade into that copy so there is
 * no hard edge.
 *
 * `stretchedClass` shows the stretched version (for example "hidden sm:block")
 * and `normalClass` the normal one ("sm:hidden"): literal class strings at the
 * call site so Tailwind finds them. Without them the tile is always normal.
 */
export function TileImage({
  src,
  alt,
  sizes,
  stretchedClass,
  normalClass = "",
}: {
  src: string;
  alt: string;
  sizes: string;
  stretchedClass?: string;
  normalClass?: string;
}) {
  // Width over height of the photo, read once it loads; most tiles are about 3:4.
  const [ratio, setRatio] = useState(3 / 4);
  const zoom = "transition-transform duration-700 ease-out group-hover:scale-105";

  return (
    <>
      <div data-tile-image="normal" className={`absolute inset-0 ${normalClass}`}>
        <Image src={src} alt={alt} fill sizes={sizes} className={`object-cover object-center ${zoom}`} />
      </div>
      {stretchedClass && (
        <div data-tile-image="stretched" className={`absolute inset-0 ${stretchedClass}`}>
          <Image
            src={src}
            alt=""
            aria-hidden="true"
            fill
            sizes={sizes}
            // Scaled well past the tile so the blur's soft edges stay outside it.
            className="object-cover scale-[1.3] blur-2xl brightness-[0.5] saturate-[0.8]"
          />
          <div
            data-tile-image="frame"
            className={`absolute inset-y-0 left-1/2 h-full max-w-full -translate-x-1/2 ${zoom}`}
            style={{ aspectRatio: ratio, maskImage: EDGE_FADE, WebkitMaskImage: EDGE_FADE }}
          >
            <Image
              src={src}
              alt={alt}
              fill
              sizes={sizes}
              className="object-contain"
              onLoad={(event) => {
                const img = event.currentTarget;
                if (img.naturalWidth && img.naturalHeight) setRatio(img.naturalWidth / img.naturalHeight);
              }}
            />
          </div>
        </div>
      )}
    </>
  );
}
