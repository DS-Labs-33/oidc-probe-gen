# Complete Monorepo Project Map (Audited)

## 1. Repository & Commit Information
- **Branch**: `master`
- **Head Commit**: `448ef2d` (`fix(catalog): harden slug preservation and collision handling for product edits`)
- **Worktree State**: Clean against tracked files. Monorepo documentation and agent configurations untracked.
- **Node & Package Environment**: Node v26.12.1, npm 11.20.0. Each subproject has its own lockfile (`package-lock.json`). `node_modules` currently uninstalled across all projects.

## 2. Runtime & Component Versions
- **Storefront**: Next.js 14.2.3 (App Router), React 18.2.0, TanStack Query 5.101.4, Lucide React (Default Port: 3000)
- **Admin**: Next.js 14.2.3 (App Router), React 18.2.0, Hello Pangea DnD, Lucide React (Default Port: 3001)
- **Backend API**: Node.js, Fastify 5.11.0, TypeScript 5.5.4, Zod Type Provider, PostgreSQL driver `pg` 8.23.0 (Default Port: 3002)
- **Database**: PostgreSQL 16+ with 20 ordered SQL migrations (`database/migrations/001_initial_tables.sql` to `020_drop_reason_and_created_by_from_payment_refunds.sql`)
- **Third-Party Integrations**:
  - Payment: PhonePe Standard Checkout via `@phonepe-pg/pg-sdk-node` v2.0.6
  - Logistics: Shiprocket API (REST v1)
  - SMS / OTP: Fast2SMS API (`https://www.fast2sms.com/dev/otp`)

## 3. Deployment & Network Topology
- **Cloudflare Tunnel**: `cloudflare/cloudflared:2026.10.0` defined in `compose.tunnel.yaml`
- **Frontend Containers**: `storefront` (3000) and `admin-panel` (3001) in `compose.frontends.yaml`
- **Backend Container**: `backend` (3002) in `compose.backend.yaml`
- **Static Media Service**: Nginx 1.28.3 alpine (`media` container) serving `./media` mounted at `/srv/media` on port 80
- **Database Connection**: External / containerized PostgreSQL via `DATABASE_URL`

## 4. End-to-End Flow Mapping

### A. Customer Flow: Product Discovery & Browsing
- **Listing / Filters**:
  - Browser (`/shop`, `/shop?category=...&subcategory=...&size=...&color=...`)
  - Component: `storefront/src/app/shop/page.tsx`
  - Client Hook: `useInfiniteProducts` / `useProductFilters` (`storefront/src/hooks/data/useProducts.ts`)
  - API Client: `apiProductRepository.list()` (`storefront/src/repositories/product-repository.ts`)
  - HTTP Request: `GET /api/v1/products` or `GET /api/v1/products/:categorySlug`
  - Backend: `ProductsController.getProducts` / `getCategoryProducts` (`backend/src/modules/products/products.controller.ts`)
  - Database: `ProductRepository.getProducts()` (`backend/src/modules/products/products.repository.ts`) queries `public.products`, joins `product_variants`, `categories`, and `inventory`
- **Product Detail**:
  - Browser: `/product/[slug]` (`storefront/src/app/product/[slug]/page.tsx`)
  - Client Hook: `useProduct(slug)`
  - HTTP Request: `GET /api/v1/products/item/:idOrSlug`
  - Backend: `ProductsController.getProductById` → `ProductRepository.getProductById`
  - Response: Full product JSON with variants, inventory, and images.

### B. Customer Flow: Cart & Bag Synchronization
- **Bag Management**:
  - Client Store: `useCartStore` (`storefront/src/store/cart/cart-store.tsx`) stores items in `localStorage`.
  - Sync Preflight: `POST /api/v1/cart/sync` (`cart.controller.ts` → `cart.service.ts`).
  - Validation: Server reads live products and variants from `public.products` and `public.inventory`, detects price shifts or out-of-stock items, and returns authoritative line items.

### C. Customer Flow: Checkout & Payment
- **Session Initiation**:
  - Browser: `/checkout` (`storefront/src/app/checkout/page.tsx`).
  - Payload: `{ items: [{ productId, variantId, quantity }], addressId, paymentMethod, couponCode, customerNotes }`.
  - HTTP Request: `POST /api/v1/checkout/create-session` (Requires `verifyUser`).
  - Backend Service: `checkoutService.createSession` (`backend/src/modules/checkout/checkout.service.ts`):
    - Re-reads items from DB.
    - Validates delivery address belongs to authenticated `userId`.
    - Validates coupon against DB rules (`couponService.validate`).
    - Calculates server-authoritative subtotal, shipping fee, discount, and grand total.
    - Online Payment: Calls PhonePe SDK `pay()`, stores session in memory `activeSessions`, returns PhonePe redirect URL.
    - COD: Directly invokes `ordersService.createOrder` with status `CONFIRMED`.
- **Payment Reconciliation**:
  - Webhook: PhonePe posts to `POST /api/v1/checkout/webhook`.
  - Verification: `checkoutService.handleWebhook` validates signature with PhonePe SDK, retrieves session, checks amount match, and invokes `ordersService.createOrder` or `ordersService.updateOrderPaymentStatus`.
  - User Redirect: User returns to `/checkout?gatewayReturn=1` → `POST /api/v1/checkout/verify-payment`.

### D. Logistics & Order Tracking Flow
- **Order Dispatch & Shiprocket**:
  - Admin clicks "Prepare shipment" / "Sync to Shiprocket".
  - Endpoint: `POST /api/v1/shipping/shiprocket/sync-order`.
  - Backend: `shiprocketService.pushOrder` sends order payload to Shiprocket API.
  - AWB Assignment: `shiprocketService.generateAwb`.
- **Customer Tracking**:
  - Browser: `/account` (Shipment Live Tracking Modal).
  - Endpoint: `GET /api/v1/shipping/orders/:orderId/track`.
  - Backend: `ShippingController.trackCustomerOrder` queries `order.awbCode` and calls `shiprocketService.trackShipment`.

### E. Customer Flow: Returns & Refunds
- **Return Request**:
  - Customer triggers return within 7-day window via `POST /api/v1/orders/:id/return`.
  - Backend: `ordersService.requestReturn` verifies delivery date <= 7 days, payment status, creates `payment_refunds` record transactionally, and sets status to `RETURN_REQUESTED`.
- **Admin Return Processing**:
  - Admin approves: `POST /api/v1/admin/orders/:id/return/approve` schedules reverse pickup with Shiprocket (`createReturnOrder`) and updates status to `RETURN_PICKUP_SCHEDULED`.
  - Admin rejects: `POST /api/v1/admin/orders/:id/return/reject` sets status to `RETURN_REJECTED`.

### F. Administrative Flows
- **Admin Auth**: `POST /api/v1/admin/login` (`AdminController.login` → `authService.adminLogin` checks `public.admins` with bcrypt).
- **Admin Guard**: Fastify middleware `verifyAdmin` validates JWT and verifies active status in `public.admins`.
- **Catalog Management**: Admin routes in `/api/v1/products`, `/api/v1/categories`, `/api/v1/media/upload`, and `/api/v1/admin/coupons`.
- **Order & Refund Operations**:
  - List / Search: `GET /api/v1/admin/orders`
  - Detail: `GET /api/v1/admin/orders/:id`
  - Status Update: `PUT /api/v1/admin/orders/:id/status`
  - Payment Status Override: `PUT /api/v1/admin/orders/:id/payment-status`
  - Refund Execution: `POST /api/v1/checkout/refunds/:orderId` (PhonePe refund, Store Credit, or COD Manual).

## 5. Database Schema & Migration Architecture
- Ordered migrations: `001_initial_tables.sql` through `020_drop_reason_and_created_by_from_payment_refunds.sql`.
- Applied migrations tracked in `public._schema_migrations`.
- Core relational tables:
  - `public.users` (Phone-based customer accounts)
  - `public.admins` & `public.admin_roles` (Role-based administrative credentials)
  - `public.addresses` (Customer address book with soft deletes)
  - `public.categories` & `public.subcategories` (Catalog hierarchy)
  - `public.products` & `public.product_variants` & `public.inventory` (Catalog and stock tracking)
  - `public.orders` & `public.order_items` & `public.order_status_history` (Order management)
  - `public.payments` & `public.payment_refunds` (Payment states and refund transactions)
  - `public.coupons` & `public.coupon_usage` (Promotional discount engine)
  - `public.site_settings` & `public.pages` (Store CMS & configuration)
- Critical Schema Finding: Migration 017 dropped `public.shipments`. Shipment metadata (AWB, Shiprocket order/shipment IDs, courier name) currently lacks DB persistence.
