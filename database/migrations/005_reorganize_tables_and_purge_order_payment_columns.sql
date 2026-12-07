-- Migration: 005_reorganize_tables_and_purge_order_payment_columns.sql
-- Description: Completely eliminate payment columns from public.orders, consolidate all payment data into public.payments,
-- and reorder all table columns sequentially with zero ordinal gaps for clean schema inspection.

-- 1. Create orders_new with pristine column ordering and zero payment fields
CREATE TABLE public.orders_new (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_number VARCHAR(100) NOT NULL UNIQUE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status order_status DEFAULT 'PENDING'::order_status,
  coupon_code VARCHAR(50),
  customer_notes TEXT,
  shipping_address_snapshot JSONB DEFAULT '{}'::jsonb,
  billing_address_snapshot JSONB DEFAULT '{}'::jsonb,
  carrier VARCHAR(100),
  tracking_number VARCHAR(100),
  awb_code VARCHAR(100),
  shiprocket_order_id VARCHAR(100),
  shiprocket_shipment_id VARCHAR(100),
  shiprocket_courier_id BIGINT,
  package_weight_kg NUMERIC(10,3),
  package_length_cm NUMERIC(10,2),
  package_breadth_cm NUMERIC(10,2),
  package_height_cm NUMERIC(10,2),
  pickup_status VARCHAR(50),
  pickup_scheduled_at TIMESTAMPTZ,
  label_url TEXT,
  manifest_url TEXT,
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  currency VARCHAR(10) DEFAULT 'INR',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

INSERT INTO public.orders_new (
  id, order_number, user_id, status, coupon_code, customer_notes,
  shipping_address_snapshot, billing_address_snapshot, carrier, tracking_number,
  awb_code, shiprocket_order_id, shiprocket_shipment_id, shiprocket_courier_id,
  package_weight_kg, package_length_cm, package_breadth_cm, package_height_cm,
  pickup_status, pickup_scheduled_at, label_url, manifest_url,
  shipped_at, delivered_at, currency, created_at, updated_at
)
SELECT
  id, order_number, user_id, status, coupon_code, customer_notes,
  shipping_address_snapshot, billing_address_snapshot, carrier, tracking_number,
  awb_code, shiprocket_order_id, shiprocket_shipment_id, shiprocket_courier_id,
  package_weight_kg, package_length_cm, package_breadth_cm, package_height_cm,
  pickup_status, pickup_scheduled_at, label_url, manifest_url,
  shipped_at, delivered_at, currency, created_at, updated_at
FROM public.orders;

-- 2. Create payments_new with pristine column ordering
CREATE TABLE public.payments_new (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders_new(id) ON DELETE RESTRICT,
  payment_method VARCHAR(50) DEFAULT 'ONLINE',
  gateway VARCHAR(50) NOT NULL DEFAULT 'PHONEPE',
  gateway_transaction_id VARCHAR(100),
  payment_session_id TEXT,
  status VARCHAR(32) DEFAULT 'PENDING',
  subtotal NUMERIC(12,2) DEFAULT 0,
  discount_amount NUMERIC(12,2) DEFAULT 0,
  shipping_fee NUMERIC(12,2) DEFAULT 0,
  tax_amount NUMERIC(12,2) DEFAULT 0,
  grand_total NUMERIC(12,2) DEFAULT 0,
  amount NUMERIC(12,2) DEFAULT 0 NOT NULL,
  shipping_cost_courier NUMERIC(12,2) DEFAULT 0,
  currency VARCHAR(10) DEFAULT 'INR',
  paid_at TIMESTAMPTZ,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT payments_amount_check CHECK (amount >= (0)::numeric)
);

INSERT INTO public.payments_new (
  id, order_id, payment_method, gateway, gateway_transaction_id,
  payment_session_id, status, subtotal, discount_amount, shipping_fee,
  tax_amount, grand_total, amount, shipping_cost_courier, currency,
  paid_at, error_message, created_at, updated_at
)
SELECT
  id, order_id, payment_method, gateway, gateway_transaction_id,
  payment_session_id, status, subtotal, discount_amount, shipping_fee,
  tax_amount, COALESCE(grand_total, amount, 0), COALESCE(amount, grand_total, 0),
  COALESCE(shipping_cost_courier, 0), currency, paid_at, error_message, created_at, updated_at
FROM public.payments;

-- 3. Create order_items_new with pristine column ordering
CREATE TABLE public.order_items_new (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders_new(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name VARCHAR(255) NOT NULL,
  product_sku VARCHAR(100),
  variant_sku VARCHAR(100),
  selected_color VARCHAR(50),
  selected_size VARCHAR(50),
  product_image TEXT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= (0)::numeric),
  total_price NUMERIC(12,2) NOT NULL CHECK (total_price >= (0)::numeric),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

INSERT INTO public.order_items_new (
  id, order_id, product_id, variant_id, product_name, product_sku,
  variant_sku, selected_color, selected_size, product_image,
  quantity, unit_price, total_price, created_at
)
SELECT
  id, order_id, product_id, variant_id, product_name, product_sku,
  variant_sku, selected_color, selected_size, product_image,
  quantity, unit_price, total_price, now()
FROM public.order_items;

-- 4. Create payment_refunds_new with pristine column ordering
CREATE TABLE public.payment_refunds_new (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL REFERENCES public.orders_new(id) ON DELETE RESTRICT,
  payment_id UUID REFERENCES public.payments_new(id) ON DELETE SET NULL,
  merchant_refund_id VARCHAR(100) NOT NULL UNIQUE,
  phonepe_refund_id VARCHAR(100),
  idempotency_key UUID NOT NULL UNIQUE,
  state VARCHAR(32) NOT NULL DEFAULT 'PENDING' CHECK (state = ANY (ARRAY['PENDING'::character varying, 'COMPLETED'::character varying, 'FAILED'::character varying])),
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  amount_paise BIGINT NOT NULL CHECK (amount_paise >= 100),
  item_refund_amount NUMERIC(12,2) DEFAULT 0,
  shipping_refund_amount NUMERIC(12,2) DEFAULT 0,
  items_breakdown JSONB DEFAULT '[]'::jsonb,
  reason TEXT,
  error_message TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

INSERT INTO public.payment_refunds_new (
  id, order_id, payment_id, merchant_refund_id, phonepe_refund_id,
  idempotency_key, state, amount, amount_paise, item_refund_amount,
  shipping_refund_amount, items_breakdown, reason, error_message,
  created_by, created_at, updated_at
)
SELECT
  id, order_id, payment_id, merchant_refund_id, phonepe_refund_id,
  idempotency_key, state, amount, amount_paise, item_refund_amount,
  shipping_refund_amount, items_breakdown, reason, error_message,
  created_by, created_at, updated_at
FROM public.payment_refunds;

-- 5. Create addresses_new with pristine column ordering
CREATE TABLE public.addresses_new (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type address_type DEFAULT 'SHIPPING'::address_type NOT NULL,
  tag VARCHAR(50) DEFAULT 'HOME',
  is_default BOOLEAN DEFAULT false,
  first_name VARCHAR(100),
  last_name VARCHAR(100),
  phone VARCHAR(30),
  alternative_phone VARCHAR(30),
  address_line1 VARCHAR(255) NOT NULL,
  address_line2 VARCHAR(255) NOT NULL,
  landmark TEXT NOT NULL,
  city VARCHAR(100) NOT NULL,
  state VARCHAR(100) NOT NULL,
  postal_code VARCHAR(20) NOT NULL,
  country VARCHAR(100) NOT NULL DEFAULT 'India',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  deleted_at TIMESTAMPTZ
);

INSERT INTO public.addresses_new (
  id, user_id, type, tag, is_default, first_name, last_name, phone,
  alternative_phone, address_line1, address_line2, landmark,
  city, state, postal_code, country, created_at, updated_at, deleted_at
)
SELECT
  id, user_id, type, COALESCE(tag, 'HOME'), COALESCE(is_default, false), first_name, last_name, phone,
  alternative_phone, address_line1, address_line2, landmark,
  city, state, postal_code, country, created_at, updated_at, deleted_at
FROM public.addresses;

-- 6. Create inventory_new with pristine column ordering
CREATE TABLE public.inventory_new (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id UUID NOT NULL REFERENCES public.product_variants(id) ON DELETE CASCADE,
  quantity_available INTEGER DEFAULT 0 NOT NULL CHECK (quantity_available >= 0),
  quantity_reserved INTEGER DEFAULT 0 NOT NULL CHECK (quantity_reserved >= 0),
  reorder_point INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT timezone('utc'::text, now()) NOT NULL
);

INSERT INTO public.inventory_new (
  id, variant_id, quantity_available, quantity_reserved, reorder_point, created_at, updated_at
)
SELECT
  id, variant_id, quantity_available, quantity_reserved, reorder_point, created_at, updated_at
FROM public.inventory;

-- 7. Drop dependent foreign key constraints
ALTER TABLE public.order_status_history DROP CONSTRAINT IF EXISTS order_status_history_order_id_fkey;
ALTER TABLE public.coupon_usage DROP CONSTRAINT IF EXISTS coupon_usage_order_id_fkey;

-- 8. Drop old tables CASCADE
DROP TABLE public.payment_refunds CASCADE;
DROP TABLE public.payments CASCADE;
DROP TABLE public.order_items CASCADE;
DROP TABLE public.orders CASCADE;
DROP TABLE public.addresses CASCADE;
DROP TABLE public.inventory CASCADE;

-- 9. Rename pristine tables to official names
ALTER TABLE public.orders_new RENAME TO orders;
ALTER TABLE public.payments_new RENAME TO payments;
ALTER TABLE public.order_items_new RENAME TO order_items;
ALTER TABLE public.payment_refunds_new RENAME TO payment_refunds;
ALTER TABLE public.addresses_new RENAME TO addresses;
ALTER TABLE public.inventory_new RENAME TO inventory;

-- 10. Re-link foreign keys to official tables
ALTER TABLE public.order_status_history
  ADD CONSTRAINT order_status_history_order_id_fkey
  FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

ALTER TABLE public.coupon_usage
  ADD CONSTRAINT coupon_usage_order_id_fkey
  FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;

-- 11. Create high-performance indexes
CREATE INDEX idx_orders_user_id ON public.orders(user_id);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_orders_user_created ON public.orders(user_id, created_at DESC);
CREATE INDEX idx_orders_status_created ON public.orders(status, created_at DESC);
CREATE INDEX idx_orders_awb_code ON public.orders(awb_code);
CREATE INDEX idx_orders_shiprocket_shipment_id ON public.orders(shiprocket_shipment_id);

CREATE INDEX idx_payments_order_id ON public.payments(order_id);
CREATE INDEX idx_payments_status ON public.payments(status);
CREATE INDEX idx_payments_gateway_txn ON public.payments(gateway_transaction_id);

CREATE INDEX idx_order_items_order_id ON public.order_items(order_id);
CREATE INDEX idx_order_items_product ON public.order_items(product_id);
CREATE INDEX idx_order_items_variant ON public.order_items(variant_id);

CREATE INDEX idx_payment_refunds_order_id ON public.payment_refunds(order_id, created_at DESC);
CREATE INDEX idx_payment_refunds_payment_id ON public.payment_refunds(payment_id);
CREATE INDEX idx_payment_refunds_state ON public.payment_refunds(state);

CREATE INDEX idx_addresses_user_id ON public.addresses(user_id);
CREATE UNIQUE INDEX idx_addresses_default ON public.addresses(user_id, type) WHERE (is_default = true AND deleted_at IS NULL);
CREATE INDEX idx_addresses_user_active ON public.addresses(user_id) WHERE (deleted_at IS NULL);

CREATE INDEX idx_inventory_variant_id ON public.inventory(variant_id);
CREATE INDEX idx_inventory_qty_available ON public.inventory(quantity_available);

-- 12. Re-attach updated_at triggers
CREATE TRIGGER trigger_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER trigger_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER trigger_addresses_updated_at BEFORE UPDATE ON public.addresses FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
