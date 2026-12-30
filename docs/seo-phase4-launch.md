# SEO Phase 4 checklist for Aman

## Catalogue inputs for Aman

Product metadata in Medusa accepts the optional strings `seo_title` and `seo_description`. The product name and description remain the fallbacks. Use `image_alt` as an object keyed by the exact original photo URL, with approved descriptions as values. A variant thumbnail takes priority on its linked product page.

Merchant attributes come from verified data. Use product metadata for common attributes and variant metadata for overrides. Supported fields are `material`, `color`, `age_group`, `gender`, `condition`, `gtin`, `mpn` and `identifier_exists`. Native variant material, EAN and UPC are also read. Supply identifiers as strings to preserve leading zeroes. Set `identifier_exists` to false only when the absence of assigned identifiers has been confirmed. Use variant-level identifiers for sizes and packs.

Products without a description or a real photo are excluded from the feed. An image supplied by a variant can qualify that variant even when the parent gallery is empty. Check image URLs for public access and correct content. Confirm that the existing store-wide brand and prepaid delivery policy apply to all listed items.

For each collection, provide an approved introduction, SEO title, description and photo with alt text for the optional `intro`, `seoTitle`, `seoDescription`, `seoImage` and `imageAlt` fields in `config/collections.ts`. The landing page uses the existing description when there is no longer introduction. Empty collections remain browsable with `noindex, follow` and are omitted from the sitemap.

## Before opening the shop

- [ ] Confirm the published products, variants and stock in Medusa. Verify the product descriptions, identifiers, materials, colours and other attributes against supplier records.
- [ ] Check that each variant has the correct public photo and that the main photo matches the selected size or pack. Replace any reused sample images.
- [ ] Verify the selling price, genuine MRP and Sale list dates for each protected variant. Confirm the same pricing policy on the storefront and backend. Check coverage across scheduled price changes.
- [ ] Approve the product and collection copy, image descriptions and internal links. Confirm the intended empty collections.
- [ ] Check the verified domain, India shipping rates, return policy and feed source in Merchant Center. Confirm the launch time with the release owner. The countdown does not switch `LAUNCH_MODE`.

## After the approved launch

- [ ] Confirm the shop opens and `/robots.txt` points to `/sitemap.xml`. Check the sitemap for the intended products and populated collections.
- [ ] Compare `/feeds/google.xml` with the published variant list. Open links for each option type and compare the selected item, photo, stock, selling price and MRP with Medusa.
- [ ] Refresh the Merchant Center feed and review diagnostics for missing items, disapprovals and price or availability mismatches. Resolve discrepancies before promoting those items.
- [ ] Submit the sitemap in Search Console. Inspect a product, a populated collection and an empty collection. Confirm canonical URLs and the expected indexing directives.
