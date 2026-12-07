-- =========================================================================
-- PostgreSQL baseline schema for the DClub monorepo
-- Consolidated from the canonical schema and pending repository migrations
-- =========================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. CUSTOM TYPES / ENUMS
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_status') THEN
    CREATE TYPE user_status AS ENUM ('ACTIVE', 'BANNED', 'INACTIVE');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'address_type') THEN
    CREATE TYPE address_type AS ENUM ('BILLING', 'SHIPPING');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'media_entity_type') THEN
    CREATE TYPE media_entity_type AS ENUM ('PRODUCT', 'CATEGORY', 'REVIEW', 'BANNER', 'BRAND');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'product_status') THEN
    CREATE TYPE product_status AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'attribute_type') THEN
    CREATE TYPE attribute_type AS ENUM ('TEXT', 'COLOR_HEX');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'stock_movement_reason') THEN
    CREATE TYPE stock_movement_reason AS ENUM ('PURCHASE', 'RETURN', 'ADJUSTMENT', 'DAMAGE');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'order_status') THEN
    CREATE TYPE order_status AS ENUM ('CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED');
  END IF;
END $$;


DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    CREATE TYPE payment_status AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'refund_status') THEN
    CREATE TYPE refund_status AS ENUM ('PENDING', 'SUCCESS', 'FAILED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'coupon_type') THEN
    CREATE TYPE coupon_type AS ENUM ('PERCENTAGE', 'FIXED_AMOUNT', 'FREE_SHIPPING');
  END IF;
END $$;

-- 3. HELPER FUNCTIONS
CREATE OR REPLACE FUNCTION trigger_set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE OR REPLACE FUNCTION update_modified_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 4. TABLES

-- Table: addresses
CREATE TABLE IF NOT EXISTS public."addresses" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "user_id" uuid NOT NULL,
    "type" address_type DEFAULT 'SHIPPING'::address_type NOT NULL,
    "tag" VARCHAR(50) DEFAULT 'HOME'::character varying,
    "is_default" BOOLEAN DEFAULT false,
    "first_name" VARCHAR(100),
    "last_name" VARCHAR(100),
    "phone" VARCHAR(30),
    "alternative_phone" VARCHAR(30),
    "address_line1" VARCHAR(255) NOT NULL,
    "address_line2" VARCHAR(255) NOT NULL,
    "landmark" text NOT NULL,
    "city" VARCHAR(100) NOT NULL,
    "state" VARCHAR(100) NOT NULL,
    "postal_code" VARCHAR(20) NOT NULL,
    "country" VARCHAR(100) DEFAULT 'India'::character varying NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "deleted_at" TIMESTAMPTZ,
    CONSTRAINT "addresses_pkey" PRIMARY KEY (id)
);

-- Table: admin_permissions
CREATE TABLE IF NOT EXISTS public."admin_permissions" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "resource" VARCHAR NOT NULL,
    "action" VARCHAR NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "admin_permissions_pkey" PRIMARY KEY (id)
);

-- Table: admin_role_permissions
CREATE TABLE IF NOT EXISTS public."admin_role_permissions" (
    "role_id" uuid NOT NULL,
    "permission_id" uuid NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "admin_role_permissions_pkey" PRIMARY KEY (role_id, permission_id)
);

-- Table: admin_roles
CREATE TABLE IF NOT EXISTS public."admin_roles" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "name" VARCHAR NOT NULL,
    "description" text,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "admin_roles_pkey" PRIMARY KEY (id)
);

-- Table: admins
CREATE TABLE IF NOT EXISTS public."admins" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "role_id" uuid NOT NULL,
    "first_name" VARCHAR NOT NULL,
    "last_name" VARCHAR NOT NULL,
    "email" VARCHAR NOT NULL,
    "status" user_status DEFAULT 'ACTIVE'::user_status,
    "last_login_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "admins_pkey" PRIMARY KEY (id)
);

-- Table: attribute_definitions
CREATE TABLE IF NOT EXISTS public."attribute_definitions" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "name" VARCHAR NOT NULL,
    "code" VARCHAR NOT NULL,
    "data_type" VARCHAR DEFAULT 'string'::character varying NOT NULL,
    "is_filterable" BOOLEAN DEFAULT true NOT NULL,
    "sort_order" INTEGER DEFAULT 0 NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "attribute_definitions_pkey" PRIMARY KEY (id)
);

-- Table: audit_logs
CREATE TABLE IF NOT EXISTS public."audit_logs" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "admin_id" uuid,
    "action" VARCHAR NOT NULL,
    "entity_type" VARCHAR NOT NULL,
    "entity_id" uuid NOT NULL,
    "old_values" JSONB,
    "new_values" JSONB,
    "ip_address" inet,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY (id)
);

-- Table: cart_items
CREATE TABLE IF NOT EXISTS public."cart_items" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "cart_id" uuid NOT NULL,
    "variant_id" uuid,
    "quantity" INTEGER NOT NULL,
    "added_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "product_id" uuid,
    "variant_sku" VARCHAR,
    "selected_color" VARCHAR,
    "selected_size" VARCHAR,
    "unit_price" NUMERIC,
    CONSTRAINT "cart_items_pkey" PRIMARY KEY (id),
    CONSTRAINT "cart_items_quantity_check" CHECK ((quantity > 0))
);

-- Table: carts
CREATE TABLE IF NOT EXISTS public."carts" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "user_id" uuid,
    "session_id" VARCHAR,
    "expires_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "applied_coupon_code" VARCHAR,
    CONSTRAINT "carts_pkey" PRIMARY KEY (id)
);

-- Table: categories
CREATE TABLE IF NOT EXISTS public."categories" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "name" VARCHAR NOT NULL,
    "slug" VARCHAR NOT NULL,
    "description" text,
    "is_active" BOOLEAN DEFAULT true,
    "sort_order" INTEGER DEFAULT 0,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "image_url" text,
    CONSTRAINT "categories_pkey" PRIMARY KEY (id)
);

-- Table: home_banners
CREATE TABLE IF NOT EXISTS public."home_banners" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "desktop_image_url" text,
    "mobile_image_url" text,
    "link_url" text NOT NULL DEFAULT '/shop',
    "alt_text" text,
    "sort_order" integer NOT NULL DEFAULT 0,
    "is_active" boolean NOT NULL DEFAULT true,
    "created_at" timestamptz NOT NULL DEFAULT now() NOT NULL,
    "updated_at" timestamptz NOT NULL DEFAULT now() NOT NULL,
    CONSTRAINT "home_banners_pkey" PRIMARY KEY (id),
    CONSTRAINT "home_banners_media_required_check" CHECK (
        "desktop_image_url" IS NOT NULL OR "mobile_image_url" IS NOT NULL
    )
);

-- Table: category_attributes
CREATE TABLE IF NOT EXISTS public."category_attributes" (
    "category_id" uuid NOT NULL,
    "attribute_id" uuid NOT NULL,
    "is_required" BOOLEAN DEFAULT false NOT NULL,
    CONSTRAINT "category_attributes_pkey" PRIMARY KEY (category_id, attribute_id)
);

-- Table: collections
CREATE TABLE IF NOT EXISTS public."collections" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "name" VARCHAR NOT NULL,
    "slug" VARCHAR NOT NULL,
    "description" text,
    "start_date" TIMESTAMPTZ,
    "end_date" TIMESTAMPTZ,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "collections_pkey" PRIMARY KEY (id)
);

-- Table: coupon_usage
CREATE TABLE IF NOT EXISTS public."coupon_usage" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "coupon_id" uuid NOT NULL,
    "user_id" uuid,
    "order_id" uuid NOT NULL,
    "discount_applied" NUMERIC NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "coupon_usage_pkey" PRIMARY KEY (id),
    CONSTRAINT "coupon_usage_discount_applied_check" CHECK ((discount_applied >= (0)::numeric))
);

-- Table: coupons
CREATE TABLE IF NOT EXISTS public."coupons" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "code" VARCHAR NOT NULL,
    "type" coupon_type NOT NULL,
    "value" NUMERIC NOT NULL,
    "min_order_value" NUMERIC DEFAULT 0,
    "max_discount_amount" NUMERIC,
    "usage_limit" INTEGER,
    "used_count" INTEGER DEFAULT 0,
    "start_date" TIMESTAMPTZ,
    "end_date" TIMESTAMPTZ,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "coupons_pkey" PRIMARY KEY (id),
    CONSTRAINT "coupons_value_check" CHECK ((value > (0)::numeric)),
    CONSTRAINT "coupons_min_order_value_check" CHECK ((min_order_value >= (0)::numeric)),
    CONSTRAINT "coupons_max_discount_amount_check" CHECK ((max_discount_amount > (0)::numeric)),
    CONSTRAINT "coupons_used_count_check" CHECK ((used_count >= 0))
);

-- Table: homepage_banners
CREATE TABLE IF NOT EXISTS public."homepage_banners" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "title" VARCHAR,
    "subtitle" text,
    "cta_text" VARCHAR,
    "cta_url" VARCHAR,
    "media_id" uuid,
    "sort_order" INTEGER DEFAULT 0,
    "is_active" BOOLEAN DEFAULT true,
    "start_date" TIMESTAMPTZ,
    "end_date" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "homepage_banners_pkey" PRIMARY KEY (id)
);

-- Table: inventory
CREATE TABLE IF NOT EXISTS public."inventory" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "variant_id" uuid NOT NULL,
    "quantity_available" INTEGER DEFAULT 0 NOT NULL,
    "quantity_reserved" INTEGER DEFAULT 0 NOT NULL,
    "reorder_point" INTEGER DEFAULT 0 NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "inventory_pkey" PRIMARY KEY (id),
    CONSTRAINT "inventory_quantity_available_check" CHECK ((quantity_available >= 0)),
    CONSTRAINT "inventory_quantity_reserved_check" CHECK ((quantity_reserved >= 0))
);

-- Table: media
CREATE TABLE IF NOT EXISTS public."media" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "bucket_path" VARCHAR NOT NULL,
    "file_name" VARCHAR NOT NULL,
    "mime_type" VARCHAR,
    "size_bytes" BIGINT,
    "alt_text" VARCHAR,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "media_pkey" PRIMARY KEY (id)
);

-- Table: media_attachments
CREATE TABLE IF NOT EXISTS public."media_attachments" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "media_id" uuid NOT NULL,
    "entity_type" media_entity_type NOT NULL,
    "entity_id" uuid NOT NULL,
    "sort_order" INTEGER DEFAULT 0,
    "is_primary" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "media_attachments_pkey" PRIMARY KEY (id)
);

-- Table: order_items
CREATE TABLE IF NOT EXISTS public."order_items" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "order_id" uuid NOT NULL,
    "product_id" uuid,
    "variant_id" uuid,
    "product_name" VARCHAR(255) NOT NULL,
    "product_sku" VARCHAR(100),
    "variant_sku" VARCHAR(100),
    "selected_color" VARCHAR(50),
    "selected_size" VARCHAR(50),
    "product_image" text,
    "quantity" INTEGER NOT NULL,
    "unit_price" NUMERIC(12,2) NOT NULL,
    "total_price" NUMERIC(12,2) NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "order_items_pkey" PRIMARY KEY (id),
    CONSTRAINT "order_items_quantity_check" CHECK ((quantity > 0)),
    CONSTRAINT "order_items_unit_price_check" CHECK ((unit_price >= (0)::numeric)),
    CONSTRAINT "order_items_total_price_check" CHECK ((total_price >= (0)::numeric))
);

-- Table: order_status_history
CREATE TABLE IF NOT EXISTS public."order_status_history" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "order_id" uuid NOT NULL,
    "previous_status" VARCHAR(50),
    "new_status" VARCHAR(50) NOT NULL,
    "notes" text,
    "created_by" uuid,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "order_status_history_pkey" PRIMARY KEY (id)
);

-- Table: orders
CREATE TABLE IF NOT EXISTS public."orders" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "order_number" VARCHAR(100) NOT NULL,
    "user_id" uuid,
    "status" VARCHAR(50) DEFAULT 'CONFIRMED' NOT NULL,
    "customer_notes" text,
    "return_reason" VARCHAR(100),
    "return_notes" text,
    "return_requested_at" TIMESTAMPTZ DEFAULT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "orders_pkey" PRIMARY KEY (id),
    CONSTRAINT "chk_orders_status" CHECK (
      status IN (
        'CONFIRMED', 'PROCESSING', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'UNDELIVERED', 'DELAYED',
        'RTO_INITIATED', 'RTO_IN_TRANSIT', 'RTO_OUT_FOR_DELIVERY', 'RTO_DELIVERED',
        'RETURN_REQUESTED', 'RETURN_APPROVED', 'RETURN_PICKUP_SCHEDULED', 'RETURN_PICKED_UP', 'RETURN_IN_TRANSIT', 'RETURN_OUT_FOR_DELIVERY', 'RETURN_DELIVERED', 'RETURN_VERIFIED', 'RETURN_REJECTED',
        'REFUNDED', 'CANCELLED'
      )
    )
);


-- Table: pages
CREATE TABLE IF NOT EXISTS public."pages" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "slug" VARCHAR NOT NULL,
    "title" VARCHAR NOT NULL,
    "content" JSONB DEFAULT '{}'::jsonb,
    "meta_title" VARCHAR,
    "meta_description" text,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "pages_pkey" PRIMARY KEY (id)
);

-- Table: payments
CREATE TABLE IF NOT EXISTS public."payments" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "order_id" uuid NOT NULL,
    "payment_method" VARCHAR(50) DEFAULT 'ONLINE'::character varying,
    "gateway" VARCHAR(50) NOT NULL,
    "gateway_transaction_id" VARCHAR(100),
    "payment_session_id" text,
    "status" VARCHAR(32) DEFAULT 'PENDING'::character varying,
    "subtotal" NUMERIC(12,2) DEFAULT 0,
    "discount_amount" NUMERIC(12,2) DEFAULT 0,
    "shipping_fee" NUMERIC(12,2) DEFAULT 0,
    "shipping_cost_courier" NUMERIC(12,2) DEFAULT 0,
    "tax_amount" NUMERIC(12,2) DEFAULT 0,
    "grand_total" NUMERIC(12,2) DEFAULT 0,
    "amount" NUMERIC(12,2) DEFAULT 0 NOT NULL,
    "currency" VARCHAR(10) DEFAULT 'INR'::character varying,
    "billing_address" JSONB DEFAULT '{}'::jsonb NOT NULL,
    "paid_at" TIMESTAMPTZ,
    "error_message" text,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "payments_pkey" PRIMARY KEY (id),
    CONSTRAINT "payments_amount_check" CHECK ((amount >= (0)::numeric))
);

-- Table: product_attribute_values
CREATE TABLE IF NOT EXISTS public."product_attribute_values" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "product_id" uuid NOT NULL,
    "attribute_id" uuid NOT NULL,
    "value" text NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "product_attribute_values_pkey" PRIMARY KEY (id)
);

-- Table: product_categories
CREATE TABLE IF NOT EXISTS public."product_categories" (
    "product_id" uuid NOT NULL,
    "category_id" uuid NOT NULL,
    "is_primary" BOOLEAN DEFAULT false NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "product_categories_pkey" PRIMARY KEY (product_id, category_id)
);

-- Table: product_subcategories
CREATE TABLE IF NOT EXISTS public."product_subcategories" (
    "product_id" uuid NOT NULL,
    "subcategory_id" uuid NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "product_subcategories_pkey" PRIMARY KEY (product_id, subcategory_id)
);

-- Table: product_variants
CREATE TABLE IF NOT EXISTS public."product_variants" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "product_id" uuid NOT NULL,
    "sku" VARCHAR NOT NULL,
    "color_name" VARCHAR,
    "color_hex" VARCHAR,
    "size_value" VARCHAR,
    "price_override" NUMERIC,
    "status" product_status DEFAULT 'PUBLISHED'::product_status NOT NULL,
    "media" JSONB DEFAULT '[]'::jsonb,
    "sort_order" INTEGER DEFAULT 0 NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "product_variants_pkey" PRIMARY KEY (id)
);

-- Table: products
CREATE TABLE IF NOT EXISTS public."products" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "name" VARCHAR NOT NULL,
    "slug" VARCHAR NOT NULL,
    "sku" VARCHAR NOT NULL,
    "brand" VARCHAR DEFAULT 'Dclub'::character varying NOT NULL,
    "short_description" text DEFAULT ''::text NOT NULL,
    "full_description" text DEFAULT ''::text NOT NULL,
    "product_story" text,
    "status" product_status DEFAULT 'PUBLISHED'::product_status NOT NULL,
    "mrp" NUMERIC DEFAULT 0 NOT NULL,
    "selling_price" NUMERIC DEFAULT 0 NOT NULL,
    "discount_percentage" NUMERIC DEFAULT 0 NOT NULL,
    "gst" NUMERIC DEFAULT 0 NOT NULL,
    "features" JSONB DEFAULT '[]'::jsonb,
    "care_instructions" JSONB DEFAULT '[]'::jsonb,
    "trust_badges" JSONB DEFAULT '[]'::jsonb,
    "promotional_banners" JSONB DEFAULT '[]'::jsonb,
    "media" JSONB DEFAULT '[]'::jsonb,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    "deleted_at" TIMESTAMPTZ,
    CONSTRAINT "products_pkey" PRIMARY KEY (id)
);

-- Table: site_settings
CREATE TABLE IF NOT EXISTS public."site_settings" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "key" VARCHAR NOT NULL,
    "value" JSONB NOT NULL,
    "description" text,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_by" uuid,
    CONSTRAINT "site_settings_pkey" PRIMARY KEY (id)
);

-- Table: stock_movements
CREATE TABLE IF NOT EXISTS public."stock_movements" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "inventory_level_id" uuid NOT NULL,
    "quantity_change" INTEGER NOT NULL,
    "reason" stock_movement_reason NOT NULL,
    "reference_id" uuid,
    "created_by" uuid,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "stock_movements_pkey" PRIMARY KEY (id)
);

-- Table: subcategories
CREATE TABLE IF NOT EXISTS public."subcategories" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "category_id" uuid NOT NULL,
    "name" VARCHAR NOT NULL,
    "slug" VARCHAR NOT NULL,
    "description" text,
    "sort_order" INTEGER DEFAULT 0 NOT NULL,
    "is_active" BOOLEAN DEFAULT true NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "subcategories_pkey" PRIMARY KEY (id)
);

-- Table: trust_badges
CREATE TABLE IF NOT EXISTS public."trust_badges" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "name" VARCHAR NOT NULL,
    "image_url" VARCHAR,
    "is_active" BOOLEAN DEFAULT true,
    CONSTRAINT "trust_badges_pkey" PRIMARY KEY (id)
);

-- Table: users
CREATE TABLE IF NOT EXISTS public."users" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "first_name" VARCHAR,
    "last_name" VARCHAR,
    "email" VARCHAR,
    "phone" VARCHAR,
    "dob" date,
    "status" user_status DEFAULT 'ACTIVE'::user_status,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "deleted_at" TIMESTAMPTZ,
    "last_login_at" TIMESTAMPTZ,
    "cart" JSONB DEFAULT '{"items": [], "appliedCoupon": null}'::jsonb NOT NULL,
    "wishlist" JSONB DEFAULT '[]'::jsonb NOT NULL,
    "orders" JSONB DEFAULT '[]'::jsonb NOT NULL,
    "addresses" JSONB DEFAULT '[]'::jsonb NOT NULL,
    CONSTRAINT "users_pkey" PRIMARY KEY (id)
);

-- Table: warehouses
CREATE TABLE IF NOT EXISTS public."warehouses" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "name" VARCHAR NOT NULL,
    "address_id" uuid,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "warehouses_pkey" PRIMARY KEY (id)
);

-- Table: wishlist_items
CREATE TABLE IF NOT EXISTS public."wishlist_items" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "wishlist_id" uuid NOT NULL,
    "product_id" uuid NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "wishlist_items_pkey" PRIMARY KEY (id)
);

-- Table: wishlists
CREATE TABLE IF NOT EXISTS public."wishlists" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "user_id" uuid NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "wishlists_pkey" PRIMARY KEY (id)
);


-- Table: payment_refunds
CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE RESTRICT,
  payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL,
  merchant_refund_id VARCHAR(63) NOT NULL UNIQUE,
  idempotency_key UUID NOT NULL UNIQUE,
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 100),
  amount NUMERIC(12,2) NOT NULL CHECK (amount > 0 AND amount_paise = ROUND(amount * 100)::bigint),
  item_refund_amount NUMERIC(12,2) DEFAULT 0,
  shipping_refund_amount NUMERIC(12,2) DEFAULT 0,
  state VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'COMPLETED', 'FAILED')),
  refund_type VARCHAR(30) DEFAULT 'PHONEPE' CHECK (refund_type IN ('PHONEPE', 'STORE_CREDIT', 'UPI_MANUAL', 'BANK_MANUAL')),
  payout_details JSONB DEFAULT NULL,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

-- Shipping dimensions on products
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS shipping_weight_kg NUMERIC(10,3),
  ADD COLUMN IF NOT EXISTS shipping_length_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS shipping_breadth_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS shipping_height_cm NUMERIC(10,2);

-- Function: reserve_payment_refund
CREATE OR REPLACE FUNCTION public.reserve_payment_refund(
  p_order_id UUID,
  p_merchant_refund_id VARCHAR,
  p_idempotency_key UUID,
  p_amount_paise BIGINT
)
RETURNS SETOF public.payment_refunds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  order_total_paise BIGINT;
  reserved_amount_paise BIGINT;
  v_payment_id UUID;
  existing_refund public.payment_refunds%ROWTYPE;
  new_refund public.payment_refunds%ROWTYPE;
BEGIN
  PERFORM 1 FROM public.orders WHERE id = p_order_id FOR UPDATE;

  SELECT id, ROUND(grand_total * 100)::BIGINT
    INTO v_payment_id, order_total_paise
    FROM public.payments
   WHERE order_id = p_order_id
     AND status = 'PAID'
   ORDER BY created_at DESC
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only paid orders can be refunded';
  END IF;

  SELECT *
    INTO existing_refund
    FROM public.payment_refunds
   WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF existing_refund.order_id <> p_order_id OR existing_refund.amount_paise <> p_amount_paise THEN
      RAISE EXCEPTION 'Refund idempotency key was already used for a different request';
    END IF;
    RETURN NEXT existing_refund;
    RETURN;
  END IF;

  SELECT COALESCE(SUM(amount_paise), 0)::BIGINT
    INTO reserved_amount_paise
    FROM public.payment_refunds
   WHERE order_id = p_order_id
     AND state <> 'FAILED';

  IF p_amount_paise < 100 OR reserved_amount_paise + p_amount_paise > order_total_paise THEN
    RAISE EXCEPTION 'Refund amount is invalid or exceeds the remaining refundable amount';
  END IF;

  INSERT INTO public.payment_refunds (
    order_id,
    payment_id,
    merchant_refund_id,
    idempotency_key,
    amount_paise,
    amount,
    state,
    refund_type,
    created_at,
    updated_at
  ) VALUES (
    p_order_id,
    v_payment_id,
    p_merchant_refund_id,
    p_idempotency_key,
    p_amount_paise,
    (p_amount_paise::numeric / 100.0),
    'PENDING',
    'PHONEPE',
    NOW(),
    NOW()
  )
  RETURNING * INTO new_refund;

  RETURN NEXT new_refund;
  RETURN;
END;
$$;

-- 5. UNIQUE CONSTRAINTS
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_key') THEN
    ALTER TABLE public."users" ADD CONSTRAINT "users_email_key" UNIQUE (email);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_phone_key') THEN
    ALTER TABLE public."users" ADD CONSTRAINT "users_phone_key" UNIQUE (phone);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_roles_name_key') THEN
    ALTER TABLE public."admin_roles" ADD CONSTRAINT "admin_roles_name_key" UNIQUE (name);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_permissions_resource_action_key') THEN
    ALTER TABLE public."admin_permissions" ADD CONSTRAINT "admin_permissions_resource_action_key" UNIQUE (resource, action);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admins_email_key') THEN
    ALTER TABLE public."admins" ADD CONSTRAINT "admins_email_key" UNIQUE (email);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'categories_slug_key') THEN
    ALTER TABLE public."categories" ADD CONSTRAINT "categories_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'collections_slug_key') THEN
    ALTER TABLE public."collections" ADD CONSTRAINT "collections_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_inventory_variant_warehouse') THEN
    ALTER TABLE public."inventory" ADD CONSTRAINT "uq_inventory_variant_warehouse" UNIQUE (variant_id, warehouse_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'attribute_definitions_code_key') THEN
    ALTER TABLE public."attribute_definitions" ADD CONSTRAINT "attribute_definitions_code_key" UNIQUE (code);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_product_attribute_val') THEN
    ALTER TABLE public."product_attribute_values" ADD CONSTRAINT "uq_product_attribute_val" UNIQUE (product_id, attribute_id, value);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_order_number_key') THEN
    ALTER TABLE public."orders" ADD CONSTRAINT "orders_order_number_key" UNIQUE (order_number);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cart_items_cart_id_variant_id_key') THEN
    ALTER TABLE public."cart_items" ADD CONSTRAINT "cart_items_cart_id_variant_id_key" UNIQUE (cart_id, variant_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wishlists_user_id_key') THEN
    ALTER TABLE public."wishlists" ADD CONSTRAINT "wishlists_user_id_key" UNIQUE (user_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wishlist_items_wishlist_id_product_id_key') THEN
    ALTER TABLE public."wishlist_items" ADD CONSTRAINT "wishlist_items_wishlist_id_product_id_key" UNIQUE (wishlist_id, product_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupons_code_key') THEN
    ALTER TABLE public."coupons" ADD CONSTRAINT "coupons_code_key" UNIQUE (code);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'site_settings_key_key') THEN
    ALTER TABLE public."site_settings" ADD CONSTRAINT "site_settings_key_key" UNIQUE (key);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'trust_badges_name_key') THEN
    ALTER TABLE public."trust_badges" ADD CONSTRAINT "trust_badges_name_key" UNIQUE (name);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pages_slug_key') THEN
    ALTER TABLE public."pages" ADD CONSTRAINT "pages_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_wishlist_items_product') THEN
    ALTER TABLE public."wishlist_items" ADD CONSTRAINT "uq_wishlist_items_product" UNIQUE (wishlist_id, product_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subcategories_slug_key') THEN
    ALTER TABLE public."subcategories" ADD CONSTRAINT "subcategories_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_slug_key') THEN
    ALTER TABLE public."products" ADD CONSTRAINT "products_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_sku_key') THEN
    ALTER TABLE public."products" ADD CONSTRAINT "products_sku_key" UNIQUE (sku);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_variants_sku_key') THEN
    ALTER TABLE public."product_variants" ADD CONSTRAINT "product_variants_sku_key" UNIQUE (sku);
  END IF;
END $$;

-- 6. FOREIGN KEY CONSTRAINTS
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'addresses_user_id_fkey') THEN
    ALTER TABLE public."addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_role_permissions_role_id_fkey') THEN
    ALTER TABLE public."admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_role_id_fkey" FOREIGN KEY (role_id) REFERENCES admin_roles(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_role_permissions_permission_id_fkey') THEN
    ALTER TABLE public."admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_permission_id_fkey" FOREIGN KEY (permission_id) REFERENCES admin_permissions(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admins_role_id_fkey') THEN
    ALTER TABLE public."admins" ADD CONSTRAINT "admins_role_id_fkey" FOREIGN KEY (role_id) REFERENCES admin_roles(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_audit_logs_admin') THEN
    ALTER TABLE public."audit_logs" ADD CONSTRAINT "fk_audit_logs_admin" FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'media_attachments_media_id_fkey') THEN
    ALTER TABLE public."media_attachments" ADD CONSTRAINT "media_attachments_media_id_fkey" FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'inventory_variant_id_fkey') THEN
    ALTER TABLE public."inventory" ADD CONSTRAINT "inventory_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'inventory_warehouse_id_fkey') THEN
    ALTER TABLE public."inventory" ADD CONSTRAINT "inventory_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'category_attributes_category_id_fkey') THEN
    ALTER TABLE public."category_attributes" ADD CONSTRAINT "category_attributes_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'category_attributes_attribute_id_fkey') THEN
    ALTER TABLE public."category_attributes" ADD CONSTRAINT "category_attributes_attribute_id_fkey" FOREIGN KEY (attribute_id) REFERENCES attribute_definitions(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attribute_values_product_id_fkey') THEN
    ALTER TABLE public."product_attribute_values" ADD CONSTRAINT "product_attribute_values_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attribute_values_attribute_id_fkey') THEN
    ALTER TABLE public."product_attribute_values" ADD CONSTRAINT "product_attribute_values_attribute_id_fkey" FOREIGN KEY (attribute_id) REFERENCES attribute_definitions(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_user_id_fkey') THEN
    ALTER TABLE public."orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_items_order_id_fkey') THEN
    ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_status_history_order_id_fkey') THEN
    ALTER TABLE public."order_status_history" ADD CONSTRAINT "order_status_history_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
  END IF;
END $$;


DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_order_id_fkey') THEN
    ALTER TABLE public."payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'refunds_payment_id_fkey') THEN
    ALTER TABLE public."refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'carts_user_id_fkey') THEN
    ALTER TABLE public."carts" ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cart_items_cart_id_fkey') THEN
    ALTER TABLE public."cart_items" ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wishlists_user_id_fkey') THEN
    ALTER TABLE public."wishlists" ADD CONSTRAINT "wishlists_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wishlist_items_wishlist_id_fkey') THEN
    ALTER TABLE public."wishlist_items" ADD CONSTRAINT "wishlist_items_wishlist_id_fkey" FOREIGN KEY (wishlist_id) REFERENCES wishlists(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_usage_coupon_id_fkey') THEN
    ALTER TABLE public."coupon_usage" ADD CONSTRAINT "coupon_usage_coupon_id_fkey" FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_usage_user_id_fkey') THEN
    ALTER TABLE public."coupon_usage" ADD CONSTRAINT "coupon_usage_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_usage_order_id_fkey') THEN
    ALTER TABLE public."coupon_usage" ADD CONSTRAINT "coupon_usage_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homepage_banners_media_id_fkey') THEN
    ALTER TABLE public."homepage_banners" ADD CONSTRAINT "homepage_banners_media_id_fkey" FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subcategories_category_id_fkey') THEN
    ALTER TABLE public."subcategories" ADD CONSTRAINT "subcategories_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_categories_product_id_fkey') THEN
    ALTER TABLE public."product_categories" ADD CONSTRAINT "product_categories_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_categories_category_id_fkey') THEN
    ALTER TABLE public."product_categories" ADD CONSTRAINT "product_categories_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_subcategories_product_id_fkey') THEN
    ALTER TABLE public."product_subcategories" ADD CONSTRAINT "product_subcategories_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_subcategories_subcategory_id_fkey') THEN
    ALTER TABLE public."product_subcategories" ADD CONSTRAINT "product_subcategories_subcategory_id_fkey" FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_variants_product_id_fkey') THEN
    ALTER TABLE public."product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_order_items_product') THEN
    ALTER TABLE public."order_items" ADD CONSTRAINT "fk_order_items_product" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_cart_items_product') THEN
    ALTER TABLE public."cart_items" ADD CONSTRAINT "fk_cart_items_product" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_wishlist_items_product') THEN
    ALTER TABLE public."wishlist_items" ADD CONSTRAINT "fk_wishlist_items_product" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

-- 7. INDEXES
CREATE INDEX idx_orders_user_id ON public.orders USING btree (user_id);
CREATE INDEX idx_orders_number ON public.orders USING btree (order_number);
CREATE INDEX idx_orders_status ON public.orders USING btree (status);
CREATE INDEX idx_orders_awb_code ON public.orders USING btree (awb_code);
CREATE INDEX idx_orders_order_number ON public.orders USING btree (order_number);
CREATE INDEX idx_order_status_history_order_id ON public.order_status_history USING btree (order_id, created_at ASC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs USING btree (entity_type, entity_id);
CREATE INDEX idx_users_email ON public.users USING btree (email);
CREATE INDEX idx_users_phone ON public.users USING btree (phone);
CREATE INDEX idx_users_status ON public.users USING btree (status);
CREATE INDEX idx_admins_email ON public.admins USING btree (email);
CREATE INDEX idx_admins_role ON public.admins USING btree (role_id);
CREATE INDEX idx_categories_slug ON public.categories USING btree (slug);
CREATE INDEX idx_media_attach_entity ON public.media_attachments USING btree (entity_type, entity_id);
CREATE UNIQUE INDEX idx_media_attach_primary ON public.media_attachments USING btree (entity_type, entity_id) WHERE (is_primary = true);
CREATE INDEX idx_collections_slug ON public.collections USING btree (slug);
CREATE INDEX idx_products_slug ON public.products USING btree (slug);
CREATE INDEX idx_products_sku ON public.products USING btree (sku);
CREATE INDEX idx_products_status_deleted ON public.products USING btree (status, deleted_at) WHERE (deleted_at IS NULL);
CREATE INDEX idx_products_selling_price ON public.products USING btree (selling_price);
CREATE INDEX idx_products_created_at ON public.products USING btree (created_at DESC);
CREATE INDEX idx_product_categories_category_id ON public.product_categories USING btree (category_id);
CREATE INDEX idx_product_categories_product_id ON public.product_categories USING btree (product_id);
CREATE INDEX idx_product_subcategories_subcategory_id ON public.product_subcategories USING btree (subcategory_id);
CREATE INDEX idx_product_subcategories_product_id ON public.product_subcategories USING btree (product_id);
CREATE INDEX idx_product_variants_product_id ON public.product_variants USING btree (product_id);
CREATE INDEX idx_product_variants_sku ON public.product_variants USING btree (sku);
CREATE INDEX idx_product_variants_size ON public.product_variants USING btree (size_value);
CREATE INDEX idx_product_variants_color ON public.product_variants USING btree (color_name);
CREATE UNIQUE INDEX uq_inventory_variant_warehouse ON public.inventory USING btree (variant_id, warehouse_id);
CREATE INDEX idx_inventory_variant_id ON public.inventory USING btree (variant_id);
CREATE INDEX idx_inventory_qty_available ON public.inventory USING btree (quantity_available);
CREATE INDEX idx_addresses_user_id ON public.addresses USING btree (user_id);
CREATE UNIQUE INDEX idx_addresses_default ON public.addresses USING btree (user_id, type) WHERE ((is_default = true) AND (deleted_at IS NULL));
CREATE INDEX idx_attr_def_code ON public.attribute_definitions USING btree (code);
CREATE INDEX idx_order_items_order ON public.order_items USING btree (order_id);
CREATE INDEX idx_order_items_order_id ON public.order_items USING btree (order_id);
CREATE UNIQUE INDEX uq_product_attribute_val ON public.product_attribute_values USING btree (product_id, attribute_id, value);
CREATE INDEX idx_prod_attr_val_product ON public.product_attribute_values USING btree (product_id);
CREATE INDEX idx_prod_attr_val_attr_val ON public.product_attribute_values USING btree (attribute_id, value);
CREATE INDEX idx_stock_movements_inventory ON public.stock_movements USING btree (inventory_level_id);
CREATE INDEX idx_carts_user ON public.carts USING btree (user_id);
CREATE INDEX idx_carts_session ON public.carts USING btree (session_id);
CREATE INDEX idx_carts_session_id ON public.carts USING btree (session_id);
CREATE INDEX idx_payments_order ON public.payments USING btree (order_id);
CREATE INDEX idx_payments_gateway_txn ON public.payments USING btree (gateway_transaction_id);
CREATE INDEX idx_refunds_payment ON public.refunds USING btree (payment_id);
CREATE INDEX idx_cart_items_cart_id ON public.cart_items USING btree (cart_id);
CREATE UNIQUE INDEX uq_wishlist_items_product ON public.wishlist_items USING btree (wishlist_id, product_id);
CREATE INDEX idx_wishlist_items_wishlist_id ON public.wishlist_items USING btree (wishlist_id);
CREATE INDEX idx_subcategories_category_id ON public.subcategories USING btree (category_id);
CREATE INDEX idx_subcategories_slug ON public.subcategories USING btree (slug);
CREATE INDEX idx_coupon_usage_user ON public.coupon_usage USING btree (user_id);
CREATE INDEX idx_coupon_usage_coupon ON public.coupon_usage USING btree (coupon_id);
CREATE INDEX idx_coupons_code ON public.coupons USING btree (code);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_order_id ON public.payment_refunds(order_id, created_at DESC);

-- 8. TRIGGERS
DROP TRIGGER IF EXISTS "trigger_users_updated_at" ON public."users";
CREATE TRIGGER trigger_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_addresses_updated_at" ON public."addresses";
CREATE TRIGGER trigger_addresses_updated_at BEFORE UPDATE ON public.addresses FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_admin_roles_updated_at" ON public."admin_roles";
CREATE TRIGGER trigger_admin_roles_updated_at BEFORE UPDATE ON public.admin_roles FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_admins_updated_at" ON public."admins";
CREATE TRIGGER trigger_admins_updated_at BEFORE UPDATE ON public.admins FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_categories_updated_at" ON public."categories";
CREATE TRIGGER trigger_categories_updated_at BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_collections_updated_at" ON public."collections";
CREATE TRIGGER trigger_collections_updated_at BEFORE UPDATE ON public.collections FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "update_pages_modtime" ON public."pages";
CREATE TRIGGER update_pages_modtime BEFORE UPDATE ON public.pages FOR EACH ROW EXECUTE FUNCTION update_modified_column();

DROP TRIGGER IF EXISTS "trigger_warehouses_updated_at" ON public."warehouses";
CREATE TRIGGER trigger_warehouses_updated_at BEFORE UPDATE ON public.warehouses FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_orders_updated_at" ON public."orders";
CREATE TRIGGER trigger_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();


DROP TRIGGER IF EXISTS "trigger_payments_updated_at" ON public."payments";
CREATE TRIGGER trigger_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_refunds_updated_at" ON public."refunds";
CREATE TRIGGER trigger_refunds_updated_at BEFORE UPDATE ON public.refunds FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_carts_updated_at" ON public."carts";
CREATE TRIGGER trigger_carts_updated_at BEFORE UPDATE ON public.carts FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_coupons_updated_at" ON public."coupons";
CREATE TRIGGER trigger_coupons_updated_at BEFORE UPDATE ON public.coupons FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_site_settings_updated_at" ON public."site_settings";
CREATE TRIGGER trigger_site_settings_updated_at BEFORE UPDATE ON public.site_settings FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_homepage_banners_updated_at" ON public."homepage_banners";
CREATE TRIGGER trigger_homepage_banners_updated_at BEFORE UPDATE ON public.homepage_banners FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

CREATE TABLE IF NOT EXISTS public._schema_migrations (
  version VARCHAR(255) PRIMARY KEY,
  applied_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO public._schema_migrations (version) VALUES
  ('001_initial_tables.sql'),
  ('002_constraints_and_indexes.sql'),
  ('003_relational_payments_shipments.sql'),
  ('004_purge_duplicate_prices_streamline_schema.sql'),
  ('005_reorganize_tables_and_purge_order_payment_columns.sql'),
  ('006_extract_shipments_and_streamline_orders.sql'),
  ('007_transfer_billing_to_payments_and_streamline_orders.sql'),
  ('008_streamline_order_status_enum.sql'),
  ('009_production_hardening.sql'),
  ('017_drop_shipments_table.sql')
ON CONFLICT (version) DO NOTHING;

