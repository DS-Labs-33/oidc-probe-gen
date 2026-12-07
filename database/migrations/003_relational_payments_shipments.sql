-- Migration: 003_relational_payments_shipments.sql
-- Description: First-class relational tables for payments, shipments, shipment_items, and payment_refunds
-- Piece-by-piece financial calculations and physical shipment tracking

-- 1. Drop unused duplicate refunds table
DROP TABLE IF EXISTS public.refunds CASCADE;

-- 2. Enhance payments table
ALTER TABLE public.payments ALTER COLUMN status TYPE VARCHAR(32) USING status::text;
ALTER TABLE public.payments ALTER COLUMN status SET DEFAULT 'PENDING';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50) DEFAULT 'ONLINE';
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS payment_session_id TEXT;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS subtotal NUMERIC(12,2) DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS discount_amount NUMERIC(12,2) DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS shipping_fee NUMERIC(12,2) DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(12,2) DEFAULT 0;
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;

-- 3. Enhance shipments table
ALTER TABLE public.shipments ALTER COLUMN status TYPE VARCHAR(32) USING status::text;
ALTER TABLE public.shipments ALTER COLUMN status SET DEFAULT 'PENDING';
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS shiprocket_shipment_id VARCHAR(100);
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS shiprocket_order_id VARCHAR(100);
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS shiprocket_courier_id BIGINT;
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS awb_code VARCHAR(100);
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS package_weight_kg NUMERIC(10,3);
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS package_length_cm NUMERIC(10,2);
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS package_breadth_cm NUMERIC(10,2);
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS package_height_cm NUMERIC(10,2);
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS pickup_status VARCHAR(50);
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS pickup_scheduled_at TIMESTAMPTZ;
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS label_url TEXT;
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS manifest_url TEXT;
ALTER TABLE public.shipments ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

-- 4. Enhance payment_refunds table
ALTER TABLE public.payment_refunds ADD COLUMN IF NOT EXISTS payment_id UUID REFERENCES public.payments(id) ON DELETE SET NULL;
ALTER TABLE public.payment_refunds ADD COLUMN IF NOT EXISTS amount NUMERIC(12,2);
ALTER TABLE public.payment_refunds ADD COLUMN IF NOT EXISTS item_refund_amount NUMERIC(12,2) DEFAULT 0;
ALTER TABLE public.payment_refunds ADD COLUMN IF NOT EXISTS shipping_refund_amount NUMERIC(12,2) DEFAULT 0;
ALTER TABLE public.payment_refunds ADD COLUMN IF NOT EXISTS items_breakdown JSONB DEFAULT '[]'::jsonb;
ALTER TABLE public.payment_refunds ADD COLUMN IF NOT EXISTS error_message TEXT;

-- 5. Backfill historical orders into payments table
INSERT INTO public.payments (
  id,
  order_id,
  payment_method,
  gateway,
  gateway_transaction_id,
  payment_session_id,
  subtotal,
  discount_amount,
  shipping_fee,
  tax_amount,
  amount,
  currency,
  status,
  paid_at,
  created_at,
  updated_at
)
SELECT
  gen_random_uuid(),
  o.id,
  COALESCE(o.payment_method, 'ONLINE'),
  COALESCE(o.payment_gateway, 'PHONEPE'),
  o.payment_order_id,
  o.payment_session_id,
  COALESCE(o.subtotal, 0),
  COALESCE(o.discount_total, 0),
  COALESCE(o.shipping_total, 0),
  COALESCE(o.tax_total, 0),
  COALESCE(o.grand_total, 0),
  COALESCE(o.currency, 'INR'),
  COALESCE(o.payment_status, 'PENDING'),
  CASE WHEN o.payment_status = 'PAID' THEN o.updated_at ELSE NULL END,
  o.created_at,
  o.updated_at
FROM public.orders o
WHERE NOT EXISTS (
  SELECT 1 FROM public.payments p WHERE p.order_id = o.id
);

-- 6. High-Performance Relational Indexes
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_gateway_tx_id ON public.payments(gateway_transaction_id);

CREATE INDEX IF NOT EXISTS idx_shipments_order_id ON public.shipments(order_id);
CREATE INDEX IF NOT EXISTS idx_shipments_awb_code ON public.shipments(awb_code);
CREATE INDEX IF NOT EXISTS idx_shipments_shiprocket_shipment_id ON public.shipments(shiprocket_shipment_id);
CREATE INDEX IF NOT EXISTS idx_shipments_status ON public.shipments(status);

CREATE INDEX IF NOT EXISTS idx_shipment_items_shipment_id ON public.shipment_items(shipment_id);
CREATE INDEX IF NOT EXISTS idx_shipment_items_order_item_id ON public.shipment_items(order_item_id);

CREATE INDEX IF NOT EXISTS idx_payment_refunds_order_id ON public.payment_refunds(order_id);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_payment_id ON public.payment_refunds(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_state ON public.payment_refunds(state);

-- 7. Remove denormalized shipping columns from orders table
DROP INDEX IF EXISTS idx_orders_awb_code;

ALTER TABLE public.orders
  DROP COLUMN IF EXISTS tracking_number,
  DROP COLUMN IF EXISTS carrier,
  DROP COLUMN IF EXISTS shiprocket_order_id,
  DROP COLUMN IF EXISTS shiprocket_shipment_id,
  DROP COLUMN IF EXISTS awb_code,
  DROP COLUMN IF EXISTS shiprocket_courier_id,
  DROP COLUMN IF EXISTS shiprocket_package_weight_kg,
  DROP COLUMN IF EXISTS shiprocket_package_length_cm,
  DROP COLUMN IF EXISTS shiprocket_package_breadth_cm,
  DROP COLUMN IF EXISTS shiprocket_package_height_cm,
  DROP COLUMN IF EXISTS shiprocket_pickup_status,
  DROP COLUMN IF EXISTS shiprocket_pickup_scheduled_at;
