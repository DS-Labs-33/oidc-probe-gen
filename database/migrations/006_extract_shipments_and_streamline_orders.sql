-- Migration: 006_extract_shipments_and_streamline_orders.sql
-- Description: Extract all shipment execution fields from public.orders into dedicated first-class
-- public.shipments and public.shipment_items tables for high-performance production logistics.

-- 1. Create public.shipments table with clean sequential columns
CREATE TABLE public.shipments (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_id UUID NOT NULL,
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
  status VARCHAR(50) DEFAULT 'PENDING' NOT NULL,
  pickup_status VARCHAR(50),
  pickup_scheduled_at TIMESTAMPTZ,
  label_url TEXT,
  manifest_url TEXT,
  delivery_address JSONB DEFAULT '{}'::jsonb,
  shipped_at TIMESTAMPTZ,
  delivered_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 2. Create public.shipment_items table
CREATE TABLE public.shipment_items (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  order_item_id UUID NOT NULL REFERENCES public.order_items(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  CONSTRAINT shipment_items_unique UNIQUE (shipment_id, order_item_id)
);

-- 3. Migrate any existing shipment data from orders to shipments
INSERT INTO public.shipments (
  id, order_id, carrier, tracking_number, awb_code,
  shiprocket_order_id, shiprocket_shipment_id, shiprocket_courier_id,
  package_weight_kg, package_length_cm, package_breadth_cm, package_height_cm,
  status, pickup_status, pickup_scheduled_at, label_url, manifest_url,
  delivery_address, shipped_at, delivered_at, created_at, updated_at
)
SELECT
  uuid_generate_v4(), id, carrier, tracking_number, awb_code,
  shiprocket_order_id, shiprocket_shipment_id, shiprocket_courier_id,
  package_weight_kg, package_length_cm, package_breadth_cm, package_height_cm,
  CASE 
    WHEN delivered_at IS NOT NULL THEN 'DELIVERED'
    WHEN shipped_at IS NOT NULL THEN 'SHIPPED'
    WHEN awb_code IS NOT NULL THEN 'PROCESSING'
    ELSE 'PENDING'
  END,
  pickup_status, pickup_scheduled_at, label_url, manifest_url,
  COALESCE(shipping_address_snapshot, '{}'::jsonb),
  shipped_at, delivered_at, created_at, updated_at
FROM public.orders
WHERE awb_code IS NOT NULL OR shiprocket_order_id IS NOT NULL;

-- 4. Rebuild orders table into streamlined 11 sequential columns
CREATE TABLE public.orders_streamlined (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  order_number VARCHAR(100) NOT NULL UNIQUE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  status order_status DEFAULT 'PENDING'::order_status,
  coupon_code VARCHAR(50),
  customer_notes TEXT,
  shipping_address_snapshot JSONB DEFAULT '{}'::jsonb,
  billing_address_snapshot JSONB DEFAULT '{}'::jsonb,
  currency VARCHAR(10) DEFAULT 'INR',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

INSERT INTO public.orders_streamlined (
  id, order_number, user_id, status, coupon_code, customer_notes,
  shipping_address_snapshot, billing_address_snapshot, currency, created_at, updated_at
)
SELECT
  id, order_number, user_id, status, coupon_code, customer_notes,
  shipping_address_snapshot, billing_address_snapshot, currency, created_at, updated_at
FROM public.orders;

-- 5. Drop old FK constraints referencing orders
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_order_id_fkey;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_order_id_fkey;
ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_order_id_fkey;
ALTER TABLE public.order_status_history DROP CONSTRAINT IF EXISTS order_status_history_order_id_fkey;
ALTER TABLE public.coupon_usage DROP CONSTRAINT IF EXISTS coupon_usage_order_id_fkey;

-- 6. Replace orders table
DROP TABLE public.orders CASCADE;
ALTER TABLE public.orders_streamlined RENAME TO orders;

-- 7. Re-link all FK constraints
ALTER TABLE public.order_items ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
ALTER TABLE public.payments ADD CONSTRAINT payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;
ALTER TABLE public.payment_refunds ADD CONSTRAINT payment_refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;
ALTER TABLE public.order_status_history ADD CONSTRAINT order_status_history_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;
ALTER TABLE public.coupon_usage ADD CONSTRAINT coupon_usage_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;
ALTER TABLE public.shipments ADD CONSTRAINT shipments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

-- 8. Indexes on orders
CREATE INDEX idx_orders_user_id ON public.orders(user_id);
CREATE INDEX idx_orders_status ON public.orders(status);
CREATE INDEX idx_orders_user_created ON public.orders(user_id, created_at DESC);
CREATE INDEX idx_orders_status_created ON public.orders(status, created_at DESC);

-- 9. Indexes on shipments and shipment_items
CREATE INDEX idx_shipments_order_id ON public.shipments(order_id);
CREATE INDEX idx_shipments_awb_code ON public.shipments(awb_code);
CREATE INDEX idx_shipments_shiprocket_shipment_id ON public.shipments(shiprocket_shipment_id);
CREATE INDEX idx_shipments_status ON public.shipments(status);

CREATE INDEX idx_shipment_items_shipment_id ON public.shipment_items(shipment_id);
CREATE INDEX idx_shipment_items_order_item_id ON public.shipment_items(order_item_id);

-- 10. Triggers
CREATE TRIGGER trigger_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
CREATE TRIGGER trigger_shipments_updated_at BEFORE UPDATE ON public.shipments FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();
