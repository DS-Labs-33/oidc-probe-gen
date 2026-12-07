# Engineering Decisions (ADR)

## ADR-001: Strict Adherence to Monorepo Boundaries and Operating Protocol
- **Date**: 2026-11-04
- **Status**: Accepted
- **Context**: The DClub ecommerce system comprises `storefront/` (Next.js 14), `admin/` (Next.js 14), `backend/` (Fastify 5), and `database/` (PostgreSQL with sequential migrations).
- **Decision**: All engineering work must adhere to `.agents/skills/dclub-production-engineer/SKILL.md` and `AGENTS.md`. No ad-hoc framework migrations or mass formatting. Every substantive change requires an explicit mode, root cause confirmation, regression test, and verification baseline.

## ADR-002: Storewide percentage offers reuse coupon and site-setting records
- **Date**: 2026-11-18
- **Status**: Accepted
- **Schema design justification**:
  - Storewide offer amount, active state, schedule, and public eligibility already fit `public.coupons`; its current readers/writers include `backend/src/modules/coupons/coupon.service.ts` (`validate`, active-offer lookup), `backend/src/modules/coupons/admin-coupons.controller.ts` (admin create/update), `backend/src/modules/cart/cart.service.ts` (`syncCart`), `backend/src/modules/orders/orders.service.ts` (`calculatePricingSnapshot` / `createOrder`), and `backend/src/modules/products/products.controller.ts` (public offer-aware catalog filters).
  - The single new `coupons.is_storewide_auto_apply` column identifies which existing public percentage coupon is selected. A check constraint enforces public percentage eligibility without minimum, cap, or redemption limit, and a partial unique index enforces one selected campaign. Existing `public.coupon_usage` foreign keys retain offer-to-order redemption history.
  - Offer-bar text and visibility use the existing `public.site_settings(key, value)` store, read by `backend/src/modules/settings/settings.service.ts` and written by the admin settings route. No banner table is required.
  - Order item sale prices and payment totals already have durable snapshots in `public.order_items` and `public.payments`. Online checkout additionally persists its trusted pricing snapshot in the existing `public.checkout_sessions.session_data` JSONB before it initializes PhonePe, so delayed payment confirmation uses the amount and discount that the customer accepted. No order, invoice, or Shiprocket payload schema columns are needed.
- **Decision**: Apply one scheduled storewide percentage to each current sale price, with no stacking with a manually entered coupon. Shipping remains outside this campaign. Reuse existing coupon, coupon usage, settings, payment, order item, and checkout session records; add no tables.
- **Migration**: `database/migrations/022_storewide_offer_selector.sql` adds one boolean selector and its constraints/index. It is append-only after application. Rollback for an unapplied deployment is to drop the index, check constraint, and selector column; leave site-setting rows untouched.
- **Release gate**: Verify one selected offer, scheduled activation/expiry, order/invoice totals, and a staging Shiprocket payload before campaign activation. Never send a test shipment to the real provider.
- **Deployment record (2026-11-18)**: Migrations 021 and 022 were applied transactionally to the development production stack after verifying the active database schema matched the pre-021 state. The checkout, storefront, and admin containers were redeployed and their health/HTTP checks passed. No offer campaign was activated.
- **Residual risk**: The active Neon database has no `_schema_migrations` table. The normal migration runner still refuses to infer a baseline on a non-empty database; establish a verified baseline-history procedure before the next schema migration. Staging payment, invoice, and Shiprocket payload scenarios remain unverified.
