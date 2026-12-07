# DClub Backend Architecture Blueprint

## 1. Overview
DClub is an enterprise-grade e-commerce platform for women's fashion and undergarments. This blueprint defines the architecture for a scalable, secure, and maintainable backend capable of supporting millions of users and products, with future-proofing for mobile applications, ERP integrations, multi-vendor support, and internationalization.

### Tech Stack
- **Backend Framework**: Node.js + Fastify (TypeScript)
- **Database**: Local PostgreSQL through the standard `pg` driver
- **Storage**: Local filesystem under the project-root `media` directory, served by Nginx and the Cloudflare Tunnel
- **Authentication**: Fast2SMS OTP with API-issued JWTs and user records in PostgreSQL
- **Payments**: Razorpay
- **Shipping**: Shiprocket
- **Deployment**: Fastify and PostgreSQL run on the same Windows host

---

## 2. Database Design (PostgreSQL)

The database will rely on UUIDs for primary keys, `created_at` / `updated_at` timestamps for all tables, and `deleted_at` for soft deletes on critical entities (e.g., Users, Products, Orders) to maintain historical integrity.

### Core Entities & Relationships

#### 2.1 Identity & Access Management
*   **users**: Core identity. (id: uuid, phone_number, name, email, created_at, updated_at, deleted_at)
*   **roles**: (id, name, description) - e.g., 'super_admin', 'catalog_manager', 'customer'.
*   **permissions**: (id, name, description) - Granular actions e.g., 'products:write'.
*   **role_permissions**: Many-to-many map between roles and permissions.
*   **user_roles**: Maps users to roles. (user_id, role_id). Customers won't typically need explicit entries here if 'customer' is the fallback.
*   **addresses**: (id, user_id, type [billing, shipping], line1, line2, city, state, country, zip, is_default).

#### 2.2 Catalog & Taxonomy
*   **categories**: Hierarchical taxonomy. (id, parent_id, name, slug, description, image_url, is_active). `parent_id` allows infinite depth.
*   **brands**: (id, name, slug, logo_url, description).
*   **collections**: Curated lists. (id, name, slug, rule_based, rules_json).
*   **products**: The base product entity. (id, brand_id, category_id, name, slug, description, base_price, is_published).
*   **product_variants**: Specific SKUs (e.g., Size M, Color Red). (id, product_id, sku, price, compare_at_price, weight, dimensions).
*   **product_attributes**: (id, name) e.g., "Color", "Size".
*   **product_variant_attributes**: Mapping values to variants. (variant_id, attribute_id, value) e.g., {variant_id, attr: "Size", value: "34B"}.
*   **product_images**: (id, product_id, variant_id (optional), url, alt_text, display_order).

#### 2.3 Inventory & Fulfillment
*   **warehouses**: (id, name, location_code, address_json). Future-proofing for multi-warehouse.
*   **inventory**: Tracks stock per SKU per warehouse. (variant_id, warehouse_id, quantity_available, quantity_reserved).
*   **shipping_rules**: (id, name, condition_json, cost, is_active).
*   **tax_rules**: (id, country, state, rate, is_active).

#### 2.4 Shopping & Orders
*   **carts**: (id, user_id, session_id).
*   **cart_items**: (id, cart_id, variant_id, quantity).
*   **orders**: (id, user_id, status, subtotal, tax, shipping, total, shipping_address_id, billing_address_id, tracking_number).
*   **order_items**: Snapshot of price and details. (id, order_id, variant_id, product_name, sku, quantity, unit_price).
*   **payments**: Tracks Razorpay intents/captures. (id, order_id, provider_payment_id, status, amount, currency).
*   **transactions**: Ledger of financial movements (refunds, partial payments).
*   **coupons**: (id, code, type [percentage, fixed], value, start_date, end_date, usage_limit).
*   **coupon_usage**: (id, coupon_id, user_id, order_id).
*   **wishlists**: (id, user_id).
*   **wishlist_items**: (id, wishlist_id, product_id).

#### 2.5 Engagement & Content
*   **reviews**: (id, user_id, product_id, rating, title, content, is_approved).
*   **homepage_sections**: (id, name, type [banner_carousel, product_grid], data_json, display_order, is_active).
*   **homepage_banners**: (id, section_id, image_url, target_url).
*   **faqs**: (id, question, answer, category).
*   **support_tickets**: (id, user_id, subject, message, status, priority).
*   **policies**: (id, type [privacy, terms, refund], content_html, version).
*   **seo_metadata**: (id, entity_type [product, category], entity_id, title, description, keywords).

#### 2.6 System & Operations
*   **audit_logs**: (id, user_id, action, entity, entity_id, old_data, new_data, ip_address).
*   **activity_logs**: General non-critical event logs.

### Relationships Summary
*   A **Product** has many **Variants**.
*   An **Order** has many **Order Items**, and relies on a snapshot of the Variant at purchase time.
*   **Inventory** operates on **Variants**, not Products.
*   **Users** have one or many **Addresses**, one **Cart**, and many **Orders**.

---

## 3. Local Media Storage

The API writes uploads beneath the configured `MEDIA_STORAGE_DIR`, using `MEDIA_URL_PREFIX` and the media bucket as relative path segments. It builds each returned URL from `MEDIA_PUBLIC_URL` and those same path segments. Nginx serves the configured root on local port 80; PostgreSQL stores media URLs, not file contents.

The PostgreSQL listener is bound to `127.0.0.1:5432`. Browsers and frontend applications must use the API; database credentials and direct database access are not exposed to clients. API authorization controls access to customer and administrative records.

---

## 5. Configuration Management

Configuration will be strictly tiered to ensure security, performance, and flexibility.

1.  **Environment Variables (`.env`)**:
    *   *What*: Secrets, connection strings, infrastructure specifics.
    *   *Examples*: `DATABASE_URL`, `RAZORPAY_KEY_SECRET`, `SHIPROCKET_TOKEN`, `JWT_SECRET`.
    *   *Why*: Security. These should never be checked into version control.
2.  **Code-Level Configuration (Config Files / Constants)**:
    *   *What*: Static application behavior, fallback defaults, internal module mappings.
    *   *Examples*: Pagination defaults (`LIMIT = 50`), supported languages (`['en', 'hi']`), route prefixing.
    *   *Why*: Fast access, type safety, tied to application deployment lifecycle.
3.  **Database Configuration (`site_configuration` table)**:
    *   *What*: Dynamic business rules that change without deployments.
    *   *Examples*: "Free shipping threshold", "Enable holiday banner", "Maintenance mode toggle", "Return window days".
    *   *Why*: Allows non-technical Admins to control business operations via the Admin Dashboard.

---

## 6. API Design (REST)

The API will be built on Fastify, grouped by feature, utilizing API versioning (e.g., `/api/v1/`).

### Endpoint Groups (Examples)

*   **Auth**:
    *   `POST /auth/otp/send`
    *   `POST /auth/otp/verify`
    *   `POST /auth/logout`
*   **Products (Public)**:
    *   `GET /products` (Search, filter, paginate)
    *   `GET /products/:slug`
    *   `GET /categories`
*   **Cart & Checkout (Customer)**:
    *   `GET /cart`
    *   `POST /cart/items`
    *   `POST /checkout/init` (Creates order + Razorpay intent)
    *   `POST /checkout/verify` (Razorpay webhook/callback)
*   **Orders (Customer)**:
    *   `GET /orders`
    *   `GET /orders/:id`
*   **User & Wishlist (Customer)**:
    *   `GET /user/profile`
    *   `PUT /user/profile`
    *   `GET /wishlist`
    *   `POST /wishlist/:productId`
*   **Admin (Protected by RBAC)**:
    *   `GET /admin/users`
    *   `POST /admin/products`
    *   `PUT /admin/orders/:id/status`
    *   `GET /admin/analytics/sales`
    *   `GET /admin/audit-logs`

**Conventions**:
*   Use standard HTTP methods (`GET`, `POST`, `PUT`, `PATCH`, `DELETE`).
*   Standardized JSON response envelope: `{ "data": T, "meta": { "pagination": ... } }` or `{ "error": { "code", "message" } }`.

---

## 7. Module Architecture

The backend will follow a modular, domain-driven design (DDD). Each module encapsulates its own routes, controllers, services, and repositories.

1.  **Auth Module**: Handles Phone OTP generation/verification via Fast2SMS and API-issued JWTs.
2.  **User Module**: Manages profiles, addresses, and preferences.
3.  **Product Module**: Manages catalog, categories, brands, variants, and pricing logic.
4.  **Inventory Module**: Manages stock levels across warehouses. *Crucial for future ERP/WMS integration.*
5.  **Order Module**: The core state machine for order processing (Pending -> Paid -> Processing -> Shipped -> Delivered).
6.  **Payment Module**: Abstracted adapter for Razorpay. Handles intents, verifications, webhooks, and refunds.
7.  **Shipping Module**: Abstracted adapter for Shiprocket. Handles AWB generation, label fetching, and tracking.
8.  **Cart & Wishlist Module**: Ephemeral shopping state management.
9.  **Notification Module**: Abstraction for SMS, Email, and Push Notifications.
10. **Admin & RBAC Module**: Enforces roles/permissions across other modules.
11. **Audit & Logging Module**: Intercepts critical actions and writes to `audit_logs`.
12. **Analytics Module**: Aggregates sales and user behavior data for Admin dashboards.

*Decoupling Rule*: Modules communicate via Services or internal Events (e.g., Event Emitter), avoiding cross-repository imports to maintain boundary integrity.

---

## 8. Security Strategy

*   **Authentication**: Passwordless Phone OTP via Fast2SMS. The API issues and verifies JWTs; customer profiles are stored in `public.users`.
*   **Authorization**: Strict Role-Based Access Control (RBAC). Admin routes require middleware verifying `req.user.permissions`.
*   **Rate Limiting**: Fastify rate limiting applied globally, with stricter limits on Auth (OTP endpoints) and Checkout to prevent abuse/carding.
*   **Input Validation**: `TypeBox` or `Zod` combined with Fastify's schema validation to strictly validate all incoming payloads, preventing NoSQL/SQL injection and XSS.
*   **File Uploads**: Files are written to the configured local media directory and served by Nginx. Keep that directory accessible only to the backend and media server.
*   **Secrets**: Keep credentials in ignored local environment files or a trusted secret manager. Never hardcode or commit them.
*   **Webhooks**: Razorpay and Shiprocket webhooks must validate cryptographic signatures before processing.

---

## 9. Scalability & Future-Proofing

*   **Stateless Backend**: Fastify instances will be completely stateless, allowing horizontal auto-scaling.
*   **Event-Driven Hooks**: Actions like "Order Placed" emit internal events. Future integrations (ERP sync, Loyalty points) will subscribe to these events rather than cluttering the core checkout flow.
*   **Interface Segregation**: The Payment and Shipping modules rely on interfaces (e.g., `IPaymentProvider`). Switching from Razorpay to Stripe requires a new adapter, not a module rewrite.
*   **Multi-Lingual / Multi-Currency Readiness**: Product descriptions can be shifted to JSONB structures (`{ "en": "...", "hi": "..." }`) and prices will be stored as base integers (e.g., paise/cents) with currency flags.
*   **Background Jobs**: A dedicated worker queue (e.g., BullMQ + Redis) will be introduced for heavy tasks (bulk imports, daily syncs, delayed emails) to keep HTTP response times low.

---

## 10. Documentation & Conventions

### Folder Structure (Monorepo context)

```text
packages/backend/
├── src/
│   ├── modules/
│   │   ├── auth/         # Routes, Controllers, Services, Schemas
│   │   ├── products/
│   │   ├── orders/
│   │   └── payments/
│   ├── core/             # Shared DB config, Logger, Error Handlers
│   ├── plugins/          # Fastify plugins (Auth middleware, Swagger)
│   └── server.ts         # Fastify initialization
└── package.json
```

### Migration Strategy
*   Store ordered SQL migrations in `database/migrations/` and apply them with `database/scripts/migrate.js`.
*   Migrations must be strictly versioned (`timestamp_name.sql`).
*   Avoid destructive migrations (e.g., dropping columns) in production without a multi-phase deployment.

### Trade-offs & Reasoning
*   **Fastify vs. Express**: Fastify chosen for significantly higher throughput and native schema validation.
*   **Local PostgreSQL**: Standard PostgreSQL keeps SQL portable, while backups, availability, and machine security are the operator's responsibility.
*   **Soft Deletes vs. Hard Deletes**: Soft deletes adopted to preserve historical order accuracy (e.g., an order requires product details even if the product is removed from the catalog).
