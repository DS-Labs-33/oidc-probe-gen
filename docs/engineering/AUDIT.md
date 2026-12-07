# Comprehensive Engineering Audit

Date: 2026-11-04
Commit: 448ef2d fix(catalog): harden slug preservation and collision handling for product edits
Environment: Local Static Audit (Read-Only)

## Executive Status
- **P0 Blocker**: 3
  - Tracked environment files & raw tunnel credentials in Git (`SEC-001`)
  - In-memory PhonePe checkout sessions causing total order loss on restart (`PAY-001`)
  - Logistics tracking/AWB broken due to dropped shipments table without column migration (`LOG-001`)
- **P1 High Priority**: 3
  - Rate limiting completely disabled in Fastify (`SEC-002`)
  - Concurrency race condition on stock during online payments (`INV-001`)
  - Broken test runner scripts and zero automated tests (`TST-001`)
- **P2 Medium Priority**: 6
  - Insecure `x-admin-override` header bypass in product controller (`SEC-003`)
  - Broken database seed script targeting missing table (`DB-001`)
  - Event loop starvation via `bcrypt.compareSync` (`PERF-001`)
  - Client-only product detail page preventing SEO/SSR metadata (`UI-001`)
  - Missing dependencies (`node_modules`) blocking baseline builds (`OPS-001`)
  - SVG upload without strict CSP (`SEC-004`)
- **P3 Low Priority**: 2
  - Dead review repository calling non-existent `/reviews` endpoint (`CLN-001`)
  - Missing `eslint` dependency in backend package scripts (`CLN-002`)

---

## Detailed Findings Table
| ID | Severity | Area | Finding & Evidence | Root Cause Status | Proposed Remediation | Verification & Regression Test |
|---|---|---|---|---|---|---|
| **SEC-001** | P0 | Security | `.env` files tracked in git (`admin/.env`, `backend/.env`, `database/.env`, `storefront/.env`) & raw Cloudflare tunnel token in `compose.tunnel.yaml`. | Confirmed | Untrack from git history (`git rm --cached`), add `.env*` to `.gitignore`, move tunnel token to environment variables, rotate exposed credentials. | `git ls-files '*env*'` returns no secret files. |
| **PAY-001** | P0 | Payments | Pending PhonePe checkout sessions are stored only in an in-memory `Map` (`activeSessions`). Process restarts lose customer order details; customer is charged on PhonePe but no order is created. | Confirmed | Persist pending checkout sessions to database (`public.orders` with pre-allocated `order_number` and `PENDING` payment status) so webhook and redirect can recover orders after restart. | Integration test simulating payment callback after server restart. |
| **LOG-001** | P0 | Logistics | Migration 017 dropped `public.shipments`. Shipment metadata (AWB, carrier, Shiprocket shipment ID) was not added back to `orders`. `mapToOrderDto` returns hardcoded `shipments: []`, breaking tracking in admin and storefront. | Confirmed | Add migration adding logistics fields (`awb_code`, `carrier`, `shiprocket_order_id`, `shiprocket_shipment_id`, `pickup_scheduled_at`, `label_url`) to `public.orders`, and update `mapToOrderDto` & `shipping.controller.ts`. | Integration test verifying Shiprocket order push, AWB assignment, and tracking query. |
| **SEC-002** | P1 | Security | Fastify rate-limiting plugin has `allowList: () => true`, completely bypassing rate-limiting across all routes. | Confirmed | Remove `allowList: () => true` and configure healthy global + route-level rate limits on auth, OTP, and checkout. | Route rate-limit verification test. |
| **INV-001** | P1 | Inventory | Inventory is not reserved during session creation for online payments. If stock depletes before payment webhook arrives, `createOrder` throws `INSUFFICIENT_STOCK`, leaving the customer charged with no order or refund. | Confirmed | Reserve inventory upon checkout session creation with an expiry TTL release, or add automated refund trigger on out-of-stock payment completion. | Concurrent payment mock test for zero stock. |
| **TST-001** | P1 | Testing | `backend/package.json` test scripts point to non-existent `src/tests/` files. Monorepo contains zero automated tests. | Confirmed | Implement a genuine automated test suite covering catalog, cart, checkout recalculation, and auth. | `npm test` executes cleanly and passes. |
| **SEC-003** | P2 | Security | `ProductsController` checks `request.headers['x-admin-override'] === 'true'` to grant access to unpublished/draft products. | Confirmed | Remove the header check; rely strictly on authenticated `request.adminUser`. | Request with `x-admin-override` returns 404 for draft products. |
| **DB-001** | P2 | Database | `database/seeds/01_initial_seed.sql` attempts to insert into `public.attributes`, which does not exist (`attribute_definitions` exists). | Confirmed | Update seed script to target `public.attribute_definitions` with correct column mapping. | `npm run seed` executes without errors. |
| **PERF-001** | P2 | Performance | Admin login uses synchronous `bcrypt.compareSync`, blocking Fastify's event loop. | Confirmed | Replace with asynchronous `await bcrypt.compare(...)`. | Load test login endpoint without event loop lag. |
| **UI-001** | P2 | Storefront | `/product/[slug]` is completely a client component (`'use client'`), preventing SSR and blocking search engine crawlers from reading product metadata. | Confirmed | Refactor page to Server Component for initial data fetch and metadata generation; isolate interactive controls in client subcomponents. | Verify `curl` returns full product HTML with meta tags. |
| **OPS-001** | P2 | Operations | `node_modules` uninstalled in all 4 apps, preventing automated lint/typecheck/build baselines. | Confirmed | Run `npm ci` across all 4 subprojects. | `npm run typecheck` and `npm run build` execute. |
| **SEC-004** | P2 | Security | Media controller accepts `image/svg+xml` without sanitization, and nginx serves it without strict CSP. | Confirmed | Sanitize SVG or serve with `Content-Security-Policy: default-src 'none'`. | Inspect upload handling and headers. |
| **CLN-001** | P3 | Cleanliness | Storefront includes `reviewService` targeting non-existent `/reviews` endpoint. | Confirmed | Remove dead review service or implement backend endpoint. | Code inspection / dead code removal. |
| **CLN-002** | P3 | Tooling | Backend package.json defines `lint` script using `eslint`, but `eslint` is missing from devDependencies. | Confirmed | Add `eslint` and config or remove script. | `npm run lint` executes cleanly. |

---

## Baselines Summary
| Check | Command / Measurement | Result | Status |
|---|---|---|---|
| Git Status | `git status` | Clean worktree on `master` at `448ef2d` | PASS |
| Git Tracked Secrets | `git ls-files '*env*'` | `.env` files actively tracked in Git | FAIL (P0) |
| Hardcoded Credentials | Regex scan in `compose.tunnel.yaml` | Raw Cloudflare token inline | FAIL (P0) |
| Storefront Dependencies | `Test-Path storefront/node_modules` | Directory absent | BLOCKED (OPS-001) |
| Admin Dependencies | `Test-Path admin/node_modules` | Directory absent | BLOCKED (OPS-001) |
| Backend Dependencies | `Test-Path backend/node_modules` | Directory absent | BLOCKED (OPS-001) |
| Database Dependencies | `Test-Path database/node_modules` | Directory absent | BLOCKED (OPS-001) |
| Backend Test Suite | `npm --prefix backend run test:audit` | Points to non-existent `src/tests/` | FAIL (TST-001) |
