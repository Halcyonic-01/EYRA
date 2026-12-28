# EYRA storefront SEO phase 3

The public shop layout uses a static Clerk provider. Customer lookups and Medusa binding happen on authenticated requests. The launch page has its own layout. Guest carts initialize independently of the session. Search queries, collection filters and variant URLs render on request, so their selections cannot leak into a shared page.

## Pricing and caching

The homepage, products, collections, arrivals, best sellers and product details use 60-second incremental static regeneration (ISR) for the legacy catalogue. The existing authenticated products webhook expires both data and page paths. Next can serve a stale response during time-based regeneration. The sitemap, feed, search, cart suggestions and wishlist use fresh catalogue reads.

Medusa returns the winning price without the Sale list end time. The storefront proxy checks current pricing before selecting a cacheable page. It reads only the product metadata, variant IDs and calculated prices in pages of 100. A Sale price, protected product or failed check routes the request to the live view. Strict mode uses the live view directly. This also covers an expired list when the product still requires a Sale price. Keep the protection flag on each migrated product or enable strict mode on both services.

In the live view, Next caches a projection of titles, descriptions, images and options for 60 seconds with the products tag. A separate uncached request supplies current product IDs, protection metadata, variant IDs, calculated prices and stock. The listing, product details, related products and JSON-LD share that snapshot during a render. Removed variants are excluded. If a new product or variant has no cached details, the storefront reads the full catalogue live. An unsuccessful price read fails closed. The feed reads the full catalogue live.

A single protected product makes shared catalogue HTML private and uncached. A legacy cache hit still costs one Medusa request per batch. An upstream cache must run the proxy before serving HTML. Check the live and cached paths separately in staging, including a scheduled expiry, a cold cache and a webhook failure. Browser history and already open tabs can retain old prices. Checkout still validates the transaction against Medusa.

## Final review with native Medusa pricing

The review used a disposable local Postgres database, Medusa 2.12.3 with the EYRA seed, and a production Next.js build. Both services had `EYRA_REQUIRE_SALE_PRICES=true`. There was no remote staging environment available. The database held nine products and 79 variants with native Sale price lists. The local network proxy forwarded Store API reads unchanged and added 120 ms per response. This models an additional round trip, not measured production latency.

- A scheduled list became active and expired without a webhook. The homepage, products and pendants pages and Merchant feed reflected the same transition. The detail page returned 404 outside the window. The active offer was ₹1,199 against ₹1,499 MRP. Checkout rejected the existing cart after expiry with HTTP 400.
- A Medusa admin product update refreshed the cached title on the first check. The selling-price update reached JSON-LD and the feed. With the scheduled SKU expired, 78 feed entries matched the native prices and all eight eligible detail pages had matching structured offers.
- A cart retained ₹1,299 selling price when the MRP moved from ₹2,799 to ₹3,199. After the selling price changed to ₹1,199, checkout used ₹1,199 and retained ₹3,199 MRP.
- The wallet API lacked an explicit cache policy. API responses now default to `private, no-store`. The launch shell, guest access, authentication dialogs and protected routes passed 56 focused tests. The deferred search and cart drawer worked in mobile and desktop browsers. A second browser context received neither the first guest's cart nor their wishlist.

Five visits per route used the mobile profile below and a warm descriptive cache. The HTML column measures navigation response completion. Median timings in milliseconds include normal local backend processing as well as the added latency.

| Page | TTFB | HTML received | FCP | LCP | Blocking |
|---|---:|---:|---:|---:|---:|
| `/products` | 166 | 205 | 540 | 616 | 49 |
| `/` | 164 | 221 | 560 | 560 | 60 |
| `/collections/rings` | 160 | 199 | 544 | 596 | 48 |
| `/products/celestial-band-ring` | 165 | 217 | 568 | 568 | 68 |

Before enabling the release, confirm these paths against the deployed staging build with real cache headers, webhook delivery, the intended Sale configuration and two separate authenticated test customers. Check that a scheduled expiry removes an item without a webhook, the expired cart cannot proceed, and neither account can see the other's wishlist, wallet, orders or invoices. The local tests did not establish signed-in isolation or production network performance.

## Reproducing the price regression

Use an isolated local build with Clerk development credentials. Set the following values for both build and start. The test owns the local Medusa fixture on port 19090 and invalidates prebuilt pages before checking them.

```sh
export NEXT_PUBLIC_MEDUSA_BACKEND_URL=http://127.0.0.1:19090
export STOREFRONT_REVALIDATE_SECRET=seo3-test
export EYRA_REQUIRE_SALE_PRICES=true
export LAUNCH_MODE=false
npm run build
npm start -- -p 3001
```

In a second terminal run the test against that local build. Repeat the build and test with the flag set to false to check the staged rollout.

```sh
EYRA_REQUIRE_SALE_PRICES=true SEO_PRICE_FIXTURE=1 PLAYWRIGHT_BASE_URL=http://localhost:3001 npm run test:e2e -- tests/e2e/seo-phase3-pricing.spec.ts
```

## Strict pricing comparison

Both builds used `EYRA_REQUIRE_SALE_PRICES=true`, production Next.js, launch mode off and analytics disabled. The starting point was the first Phase 3 working tree with live full-catalogue reads. A read-only local Store API fixture supplied the same 11 products as local Medusa, with native Sale-list response fields on all priced variants. The test retained the local selling amounts and used synthetic MRP values. This exercised strict storefront behavior without changing the database. The mock is representative of the Store API contract, not a measurement of production Medusa or of the scheduler.

Run `node scripts/seo-phase3-metrics.mjs --strict` with the local production build on port 3000 and an active Sale catalogue. The same mobile profile described below was used with five fresh browser contexts per page. Times are medians in milliseconds. The request column counts Next.js requests with the `_rsc` parameter during the initial visit.

| Page | TTFB | FCP | LCP | Blocking | RSC requests |
|---|---:|---:|---:|---:|---:|
| `/products` | 100.5 → 100.6 | 496 → 492 | 552 → 552 | 65 → 56 | 25 → 2 |
| `/` | 100.7 → 100.7 | 528 → 508 | 528 → 508 | 85 → 65 | 15 → 2 |
| `/collections/rings` | 100.6 → 100.6 | 488 → 484 | 532 → 524 | 59 → 53 | 31 → 8 |
| `/products/luna-anklet` | 100.6 → 100.6 | 528 → 516 | 528 → 516 | 89 → 72 | 17 → 2 |
| All 20 visits | 100.6 → 100.7 | 502 → 504 | 532 → 524 | 76 → 64 | 21 → 2 |

The Products page made 92% fewer background route requests and its blocking estimate fell 14%. LCP was unchanged. The 30% blocking reduction target remains unmet. The initial Chrome DevTools CPU profile attributed about 66 ms to `clerk.browser.js`, 45 ms to `ui.browser.js`, 65 ms to the Turbopack runtime and 58 ms to the main React chunk. These are sampled self times from one run, not contributions to blocking time. The post-change profile still showed Clerk and the runtime among the largest costs.

The storefront now waits for a click before loading the bag drawer and header search. It builds the search index only when a query needs it. Product and hidden mobile navigation links no longer automatically prefetch destinations. This reduces background work at the cost of fetching those routes when selected.

The strict test checks repeated reads of live prices without reloading descriptions, title invalidation by webhook, expiry without a webhook, and a price service outage. There is no independent timer at the storefront. The next request reflects the price returned by Medusa, so a delayed backend price transition or a stale browser tab can still show an outdated amount. Checkout applies its own validation.

## Legacy mobile measurements

The baseline was storefront main at `dd86785`. The comparison used the working tree on `feat/seo-phase3`. Both ran with `next build` and `next start` against local Medusa, launch mode off, no Sale-priced products and analytics disabled. Run `node scripts/seo-phase3-metrics.mjs` against localhost port 3000 with Chrome installed.

Each URL had five navigations with a fresh Playwright Pixel 7 context, Chrome, 4× CPU slowdown, 100 ms network latency, 500 kB/s down and 200 kB/s up. The browser observed each page for 4.5 seconds after DOMContentLoaded. Figures below are medians in milliseconds. Blocking time sums the part of each observed long task over 50 ms. This is a lab proxy for TBT with a fixed observation window. Local measurements cannot establish production field percentiles or Vercel cache behavior.

| Page | TTFB | FCP | LCP | Blocking |
|---|---:|---:|---:|---:|
| `/` | 1143 → 101 | 1576 → 512 | 1576 → 512 | 66 → 58 |
| `/products` | 1434 → 101 | 1816 → 492 | 1900 → 560 | 19 → 48 |
| `/collections/rings` | 1192 → 101 | 1596 → 484 | 1664 → 532 | 46 → 45 |
| `/collections/for-her` | 1176 → 101 | 1528 → 444 | 1844 → 660 | 13 → 12 |
| `/new-arrivals` | 1114 → 101 | 1540 → 484 | 1540 → 484 | 48 → 46 |
| `/products/celestial-band-ring` | 1104 → 100 | 1532 → 504 | 1532 → 504 | 58 → 59 |
| `/products/luna-anklet` | 1078 → 101 | 1512 → 512 | 1512 → 512 | 71 → 66 |
| Home, Clerk requests blocked | 1077 → 102 | 1516 → 512 | 1516 → 512 | 62 → 59 |
| All 35 visits | 1137 → 101 | 1552 → 496 | 1644 → 520 | 46 → 51 |

The regular visits returned 22 Next cache hits and 13 stale responses during background revalidation. Median TTFB fell by 91% and LCP by 68%. The blocking estimate rose 11%, missing the 30% reduction target. The larger increase on the products page warrants a browser trace before drawing conclusions about individual scripts.

## Clerk comparison

An additional five homepage visits per build blocked requests matching `clerk` in the browser. The post-change run blocked seven requests per visit. Blocking changed the homepage median from 66 to 62 ms before the changes and from 58 to 59 ms afterwards. The small differences vary in direction. This experiment leaves bundled Clerk code in place and cannot attribute CPU time to individual scripts. The first baseline homepage visit recorded no Clerk resources.

Sign-in, sign-up and account profile components load on their own routes, with automatic prefetch disabled for the header and mobile menu links. The shared provider still supports session state, the wallet indicator and wishlist reconciliation. Turning off the SDK's UI prefetch caused the sign-in and sign-up windows to fail with a missing UI constructor, so the storefront retains the SDK default.

## Regression results

The production build and TypeScript checks passed. The standard Playwright run passed 545 tests with 24 opt-in cases skipped. Separate runs covered all 24. Email passed 13 cases, analytics passed 13 including three repeated cases, and the pricing fixture passed one. This gives 569 distinct passing tests. The pricing fixture passed under both staged and strict pricing. All 399 Medusa unit tests passed across 39 suites, including the three Sale-policy tests. The analytics run on port 3001 missed cart events. All 13 passed on the configured local origin at port 3000. The earlier launch smoke check verified the launch shell on public and protected URLs with the feed, sitemap and robots endpoints still accessible.

ESLint reported two existing React effect errors in `components/checkout/CheckoutClient.tsx` at lines 1093 and 1104.
