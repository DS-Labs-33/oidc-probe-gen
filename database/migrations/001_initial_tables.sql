-- Phase 1: Extensions, Types, Functions, and Tables

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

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
    CREATE TYPE order_status AS ENUM ('PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED');
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'shipment_status') THEN
    CREATE TYPE shipment_status AS ENUM ('PENDING', 'SHIPPED', 'IN_TRANSIT', 'DELIVERED', 'FAILED');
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

CREATE TABLE IF NOT EXISTS public."addresses" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "user_id" uuid NOT NULL,
    "type" address_type DEFAULT 'SHIPPING'::address_type NOT NULL,
    "is_default" BOOLEAN DEFAULT false,
    "first_name" VARCHAR,
    "last_name" VARCHAR,
    "phone" VARCHAR,
    "address_line1" VARCHAR NOT NULL,
    "address_line2" VARCHAR,
    "city" VARCHAR NOT NULL,
    "state" VARCHAR NOT NULL,
    "postal_code" VARCHAR NOT NULL,
    "country" VARCHAR NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "deleted_at" TIMESTAMPTZ,
    "full_name" VARCHAR,
    "tag" VARCHAR DEFAULT 'HOME'::character varying,
    "alternative_phone" VARCHAR,
    "landmark" text,
    CONSTRAINT "addresses_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."admin_permissions" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "resource" VARCHAR NOT NULL,
    "action" VARCHAR NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "admin_permissions_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."admin_role_permissions" (
    "role_id" uuid NOT NULL,
    "permission_id" uuid NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "admin_role_permissions_pkey" PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS public."admin_roles" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "name" VARCHAR NOT NULL,
    "description" text,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "admin_roles_pkey" PRIMARY KEY (id)
);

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

CREATE TABLE IF NOT EXISTS public."categories" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "name" VARCHAR NOT NULL,
    "slug" VARCHAR NOT NULL,
    "description" text,
    "is_active" BOOLEAN DEFAULT true,
    "sort_order" INTEGER DEFAULT 0,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "headline" text,
    "tagline" text,
    "banner_desktop_url" text,
    "banner_mobile_url" text,
    CONSTRAINT "categories_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."category_attributes" (
    "category_id" uuid NOT NULL,
    "attribute_id" uuid NOT NULL,
    "is_required" BOOLEAN DEFAULT false NOT NULL,
    CONSTRAINT "category_attributes_pkey" PRIMARY KEY (category_id, attribute_id)
);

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

CREATE TABLE IF NOT EXISTS public."inventory" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "variant_id" uuid NOT NULL,
    "warehouse_id" uuid,
    "quantity_available" INTEGER DEFAULT 0 NOT NULL,
    "quantity_reserved" INTEGER DEFAULT 0 NOT NULL,
    "reorder_point" INTEGER DEFAULT 0 NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "inventory_pkey" PRIMARY KEY (id),
    CONSTRAINT "inventory_quantity_available_check" CHECK ((quantity_available >= 0)),
    CONSTRAINT "inventory_quantity_reserved_check" CHECK ((quantity_reserved >= 0))
);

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

CREATE TABLE IF NOT EXISTS public."order_items" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "order_id" uuid NOT NULL,
    "variant_id" uuid,
    "product_name_snapshot" VARCHAR,
    "variant_name_snapshot" VARCHAR,
    "sku_snapshot" VARCHAR,
    "quantity" INTEGER NOT NULL,
    "unit_price" NUMERIC NOT NULL,
    "total_price" NUMERIC NOT NULL,
    "product_id" uuid,
    "product_name" VARCHAR,
    "product_sku" VARCHAR,
    "variant_sku" VARCHAR,
    "selected_color" VARCHAR,
    "selected_size" VARCHAR,
    "product_image" text,
    CONSTRAINT "order_items_pkey" PRIMARY KEY (id),
    CONSTRAINT "order_items_quantity_check" CHECK ((quantity > 0)),
    CONSTRAINT "order_items_unit_price_check" CHECK ((unit_price >= (0)::numeric)),
    CONSTRAINT "order_items_total_price_check" CHECK ((total_price >= (0)::numeric))
);

CREATE TABLE IF NOT EXISTS public."order_status_history" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "order_id" uuid NOT NULL,
    "previous_status" order_status,
    "new_status" order_status NOT NULL,
    "notes" text,
    "created_by" uuid,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "order_status_history_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."orders" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "user_id" uuid,
    "order_number" VARCHAR NOT NULL,
    "status" order_status DEFAULT 'PENDING'::order_status,
    "currency" VARCHAR DEFAULT 'INR'::character varying,
    "subtotal" NUMERIC DEFAULT 0 NOT NULL,
    "tax_total" NUMERIC DEFAULT 0,
    "shipping_total" NUMERIC DEFAULT 0,
    "discount_total" NUMERIC DEFAULT 0,
    "grand_total" NUMERIC DEFAULT 0 NOT NULL,
    "shipping_address_snapshot" JSONB DEFAULT '{}'::jsonb,
    "billing_address_snapshot" JSONB DEFAULT '{}'::jsonb,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "payment_status" VARCHAR DEFAULT 'PENDING'::character varying,
    "payment_method" VARCHAR DEFAULT 'ONLINE'::character varying,
    "payment_gateway" VARCHAR DEFAULT 'CASHFREE'::character varying,
    "payment_order_id" VARCHAR,
    "payment_session_id" text,
    "coupon_code" VARCHAR,
    "customer_notes" text,
    "shipping_address" JSONB DEFAULT '{}'::jsonb,
    "billing_address" JSONB DEFAULT '{}'::jsonb,
    "total" NUMERIC DEFAULT 0,
    "shipping" NUMERIC DEFAULT 0,
    "discount" NUMERIC DEFAULT 0,
    "tax" NUMERIC DEFAULT 0,
    "tracking_number" VARCHAR,
    "carrier" VARCHAR,
    "shiprocket_order_id" VARCHAR,
    "shiprocket_shipment_id" VARCHAR,
    "awb_code" VARCHAR,
    CONSTRAINT "orders_pkey" PRIMARY KEY (id)
);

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

CREATE TABLE IF NOT EXISTS public."payments" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "order_id" uuid NOT NULL,
    "gateway" VARCHAR NOT NULL,
    "gateway_transaction_id" VARCHAR,
    "amount" NUMERIC NOT NULL,
    "currency" VARCHAR DEFAULT 'INR'::character varying,
    "status" payment_status DEFAULT 'PENDING'::payment_status,
    "error_message" text,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "payments_pkey" PRIMARY KEY (id),
    CONSTRAINT "payments_amount_check" CHECK ((amount >= (0)::numeric))
);

CREATE TABLE IF NOT EXISTS public."product_attribute_values" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "product_id" uuid NOT NULL,
    "attribute_id" uuid NOT NULL,
    "value" text NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "product_attribute_values_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."product_categories" (
    "product_id" uuid NOT NULL,
    "category_id" uuid NOT NULL,
    "is_primary" BOOLEAN DEFAULT false NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "product_categories_pkey" PRIMARY KEY (product_id, category_id)
);

CREATE TABLE IF NOT EXISTS public."product_subcategories" (
    "product_id" uuid NOT NULL,
    "subcategory_id" uuid NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
    CONSTRAINT "product_subcategories_pkey" PRIMARY KEY (product_id, subcategory_id)
);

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

CREATE TABLE IF NOT EXISTS public."refunds" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "payment_id" uuid NOT NULL,
    "amount" NUMERIC NOT NULL,
    "reason" text,
    "status" refund_status DEFAULT 'PENDING'::refund_status,
    "gateway_refund_id" VARCHAR,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "refunds_pkey" PRIMARY KEY (id),
    CONSTRAINT "refunds_amount_check" CHECK ((amount > (0)::numeric))
);

CREATE TABLE IF NOT EXISTS public."shipment_items" (
    "shipment_id" uuid NOT NULL,
    "order_item_id" uuid NOT NULL,
    "quantity" INTEGER NOT NULL,
    CONSTRAINT "shipment_items_pkey" PRIMARY KEY (shipment_id, order_item_id),
    CONSTRAINT "shipment_items_quantity_check" CHECK ((quantity > 0))
);

CREATE TABLE IF NOT EXISTS public."shipments" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "order_id" uuid NOT NULL,
    "carrier" VARCHAR,
    "tracking_number" VARCHAR,
    "status" shipment_status DEFAULT 'PENDING'::shipment_status,
    "shipped_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "shipments_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."site_settings" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "key" VARCHAR NOT NULL,
    "value" JSONB NOT NULL,
    "description" text,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_by" uuid,
    CONSTRAINT "site_settings_pkey" PRIMARY KEY (id)
);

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

CREATE TABLE IF NOT EXISTS public."trust_badges" (
    "id" uuid DEFAULT gen_random_uuid() NOT NULL,
    "name" VARCHAR NOT NULL,
    "image_url" VARCHAR,
    "is_active" BOOLEAN DEFAULT true,
    CONSTRAINT "trust_badges_pkey" PRIMARY KEY (id)
);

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

CREATE TABLE IF NOT EXISTS public."warehouses" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "name" VARCHAR NOT NULL,
    "address_id" uuid,
    "is_active" BOOLEAN DEFAULT true,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    "updated_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "warehouses_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."wishlist_items" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "wishlist_id" uuid NOT NULL,
    "product_id" uuid NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "wishlist_items_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public."wishlists" (
    "id" uuid DEFAULT uuid_generate_v4() NOT NULL,
    "user_id" uuid NOT NULL,
    "created_at" TIMESTAMPTZ DEFAULT now() NOT NULL,
    CONSTRAINT "wishlists_pkey" PRIMARY KEY (id)
);

CREATE TABLE IF NOT EXISTS public.payment_refunds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL,
  merchant_refund_id VARCHAR(63) NOT NULL UNIQUE,
  idempotency_key UUID NOT NULL UNIQUE,
  phonepe_refund_id VARCHAR(128),
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 100),
  state VARCHAR(16) NOT NULL DEFAULT 'PENDING' CHECK (state IN ('PENDING', 'COMPLETED', 'FAILED')),
  reason TEXT,
  created_by UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS shipping_weight_kg NUMERIC(10,3),
  ADD COLUMN IF NOT EXISTS shipping_length_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS shipping_breadth_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS shipping_height_cm NUMERIC(10,2);

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS shiprocket_courier_id BIGINT,
  ADD COLUMN IF NOT EXISTS shiprocket_package_weight_kg NUMERIC(10,3),
  ADD COLUMN IF NOT EXISTS shiprocket_package_length_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS shiprocket_package_breadth_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS shiprocket_package_height_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS shiprocket_pickup_status VARCHAR(32),
  ADD COLUMN IF NOT EXISTS shiprocket_pickup_scheduled_at TIMESTAMPTZ;

