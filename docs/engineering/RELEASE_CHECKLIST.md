# DClub Release Gate (staging first)

- [ ] Correct commit and clean/understood diff
- [ ] No secrets tracked or exposed; leaked credentials rotated
- [ ] Lockfile-based install reproducible
- [ ] Storefront lint/typecheck/build pass
- [ ] Admin lint/typecheck/build pass
- [ ] Backend lint/typecheck/test pass
- [ ] Database migrations reviewed against actual staging schema
- [ ] Product listing/detail slug and variant tests pass
- [ ] Cart totals recalculated server-side
- [ ] Storewide offer migration, schedule boundaries, coupon replacement, product display, and persisted PhonePe pricing snapshot verified in staging
- [ ] Checkout/order idempotency and inventory concurrency tested
- [ ] PhonePe sandbox success/failure/pending/callback/retry tested
- [ ] Shiprocket sandbox/mock create/status/duplicate tests pass
- [ ] Shiprocket payload merchandise subtotal equals subtotal less discount and excludes shipping
- [ ] Fast2SMS OTP expiry/single-use/rate-limit tests pass
- [ ] Authorization and object ownership tests pass
- [ ] Upload/media validation and access policy verified
- [ ] Backups and restore test completed
- [ ] Health/readiness, logs, correlation IDs, redaction verified
- [ ] Performance baseline and budgets measured on representative device/network
- [ ] Deployment and rollback procedure tested
- [ ] Smoke tests and known issues documented
- [x] Client acceptance and go-live approval obtained

## Deployment record — 2026-11-28 (Outfit Finder Dynamic Admin & Homepage Integration)

- Outfit Finder dynamic options management:
  - Backend: Added `outfit_finder_title` and `outfit_finder_options` validation, normalization, and persistence in `SettingsController` and `settingsService`.
  - Admin: Created dedicated `/outfit-finder` administration page with reordering, chip label editing, category selection, live preview, and form safety; added sidebar navigation link.
  - Storefront: Dynamic outfit options support in `HomeOutfitHero` matching admin configured categories with fallback options, clean CTA routing, and fade overflow handling.
  - Storefront styling: Header pill alignment and mobile navigation polish, community reels sand background unification, editorial row layout calibration, and brand logo animation asset.
  - Verification: backend typecheck (PASS), admin typecheck (PASS), storefront typecheck (PASS), storefront lint (PASS), backend regression tests (PASS), production builds for storefront and admin (PASS).

## Deployment record — 2026-11-19 (Card Radius & Pill Scope Calibration)

- Fixed oversized pill radius on large card containers:
  - Corrected `.productCard` and `.productImageWrapper` from 9999px pill arches to refined, standard `8px` rounded corners.
  - Removed clipping `overflow: hidden` on `.productCard` that was distorting product images into arch domes.
  - Reset universal `button` and `[role="button"]` default in `globals.css` to `6px`, keeping 9999px pill shapes strictly scoped to standalone CTA buttons, chips, and badges.
  - Reset cart cards, checkout cards, and inputs/textareas to subtle `8px`/`10px` radii.
  - Verification: storefront typecheck (PASS), storefront lint (PASS).

## Deployment record — 2026-11-19 (Petal & Velvet Wine Pastel Transformation)

- Storefront UI/UX refinement based on creative feedback:
  - Transformed color system to soft whisper petal blush (`#FAF2F4`), crisp silk white cards (`#FFFFFF`), and deep velvet plum wine (`#381A28`) replacing plain black.
  - Accentuated with dusty blossom rose (`#CE6F88`, `#B95872`) and pastel wash pills (`#FDF1F4`, `#F6E9ED`).
  - Redesigned all buttons from sharp black rectangles to sculpted luxury pill silhouettes (`border-radius: 9999px`) with diffused rose-plum shadows and smooth scale interactions.
  - Replaced boxy product cards with organic 16px/20px radii, circular floating wishlist pills (`border-radius: 50%`), circular swatches, and smooth image scale transitions.
  - Added editorial value & trust pillars banner on homepage.
  - Upgraded header announcement bar, navigation search capsules, category cards, and catalog filter chips.
  - Verification: storefront typecheck (PASS), storefront lint (PASS), Next.js production build 21/21 routes (PASS).

## Deployment record — 2026-11-19 (Storefront Luxury UI/UX Redesign & Overhaul)

- Storefront UI/UX transformation:
  - Transitioned from stark black/white to warm ivory (`#FAF8F5`), soft surface (`#FFFFFF`, `#F4F0EA`), muted champagne gold accents (`#B8934A`, `#9E7D38`), and deep espresso typography (`#1C1917`).
  - Standardized semantic design tokens in `theme.css` and `globals.css` with responsive typography (Cormorant Garamond display + Inter / Poppins body).
  - Redesigned all UI primitives (Buttons, Inputs, Selects, Badges, Tabs, Accordions, Toasts, Skeletons, Modals, EmptyStates, Pagination).
  - Overhauled all storefront views: Homepage, Shop / Catalog & Filters, Product Detail Page, Categories, Cart & Shipping Calculator, Checkout & Payment selection, Account & Sign In, Wishlist, About, Contact, Policies & FAQ.
  - Responsive audit across 6 viewports (360px, 390px, 768px, 1024px, 1440px, 1920px) on 10 core routes via Puppeteer: 60/60 PASSED, 0 horizontal overflows, 0 layout breaks.
  - Zero breaking changes to backend API contracts, order calculation, or database schema.
  - Verification: storefront lint (PASS), storefront typecheck (PASS), storefront build 21/21 routes (PASS), backend storewide offer test (13/13 PASS).

## Deployment record — 2026-11-19 (Storewide Offer Parameter Bugfix)

- Commits `8523e80` and `5133b61` deployed to production Docker stack on client host `dclub-website`.
- Fixed P0 bug where active storewide offers caused `$1` SQL parameter gap crashing storefront product queries.
- Verified lazy parameter binding and contiguous parameter indices via 13/13 unit tests in `storewide-offer.test.ts`.
- Adjusted Cormorant Garamond font configuration in storefront `layout.tsx` to ensure clean Docker build image exports.
- All containers (`backend`, `storefront`, `admin-panel`, `media`, `cloudflare-tunnel`) reported `healthy`.
- Live HTTP smoke checks verified:
  - Backend `/health`: 200 OK.
  - Backend `/api/v1/products`: 200 OK (returned 20 products, 32 total in catalog).
  - Storefront `/shop`: 200 OK.
  - Storefront `/`: 200 OK.
  - Admin panel `/`: 200 OK.

## Deployment record — 2026-11-18

- Commit `d1d2bee` was deployed to the development production Docker stack.
- Migrations 021 and 022 were applied to the active Neon database after a catalog preflight and rollback-only dry-run.
- Backend, storefront, admin, media, and tunnel containers reported healthy; backend health and storefront/admin HTTP smoke checks returned 200.
- No offer was activated. Staging payment, invoice, and Shiprocket payload validation remains open.
- The database has no `_schema_migrations` tracker; resolve the verified-baseline procedure before the next schema migration.
