# SEO Phase 4 launch readiness

The storefront on `feat/seo-phase4` passed local release checks on 30 December 2026. The next gate is a staging run with the intended catalogue and pricing policy. Use the [checklist for Aman](seo-phase4-launch.md) for content and dashboard checks.

## Results

| Check | Result |
| --- | --- |
| Next.js production build and TypeScript | Passed |
| Launch mode on | Countdown and noindex appeared on all five sampled routes. Robots allowed crawling, the sitemap was empty and the feed contained no items. |
| Launch mode off | Storefront and canonical URLs passed. Rings, pendants and anklets appeared in the sitemap. Earrings, bracelets, for-her and for-him were browsable with noindex, follow and excluded from the sitemap. |
| Merchant audit | 83 unique variants across 11 products matched the local Store API. All 83 URLs opened the correct product and selected options. Prices in INR, availability, primary photos, canonical URLs and structured offers matched. |
| Images | All eight distinct URLs referenced by the local XML returned decodable images. Confirm photo accuracy with the final catalogue. |
| Metadata | Product and collection breadcrumbs, structured data, optional title, description, image alt text and fallback behaviour passed. |
| Pricing | Strict and staged fixtures passed. Price changes, cache refresh, Sale expiry, MRP display, sold-out controls and feed failure handling were exercised. |
| Storefront regression | 574 distinct Playwright tests passed. The default run passed 549. Separate runs covered all 25 opt-ins, including 13 email, 10 analytics, the full feed audit and the pricing fixture. Both launch modes and both pricing policies were tested. |
| Backend | 399 unit tests passed across 39 suites. |
| Lint | Changed TypeScript files passed. Repository lint reports two existing React effect errors in `components/checkout/CheckoutClient.tsx` at lines 1093 and 1104. |

The review fixed negative stock handling and disabled purchase controls for sold-out products. It also aligned selected variant photos and material with structured data and avoided inferring gender from conflicting audiences.

The local catalogue had only base prices and in-stock variants. The isolated fixture covered a ₹1,499 selling price with ₹3,999 MRP and negative stock. The local feed lacked optional attributes such as material, colour and identifiers. Verify those fields against the actual catalogue before submission. Merchant approval, actual production pricing and signed-in staging flows remain unverified.

## Release verification


Use a production build on an isolated local or staging origin with the intended pricing flags. Run the launch checks against each mode separately. The countdown date does not switch `LAUNCH_MODE`.

```sh
SEO_LAUNCH_SMOKE=on PLAYWRIGHT_BASE_URL=http://localhost:3000 npm run test:e2e -- tests/e2e/seo-phase4-launch.spec.ts
PLAYWRIGHT_BASE_URL=http://localhost:3000 npm run test:e2e -- tests/e2e/seo-phase4-launch.spec.ts tests/e2e/seo.spec.ts
SEO_FEED_AUDIT=1 PLAYWRIGHT_BASE_URL=http://localhost:3000 npm run test:e2e -- tests/e2e/seo-phase4-feed.spec.ts
```

The first command expects launch mode on. The others expect launch mode off and a populated catalogue.
Repeat the audit with the intended strict pricing flags. Compare the complete variant ID set to Medusa and fetch each unique photo. Stop the release if a protected variant falls back to MRP, the feed is incomplete or checkout accepts a stale price.
