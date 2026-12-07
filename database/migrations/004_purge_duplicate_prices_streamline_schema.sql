-- Migration: 004_purge_duplicate_prices_streamline_schema.sql
-- Description: Eliminate duplicate prices across tables, store all financial calculations in payments,
-- streamline shipping directly onto orders, and drop unused shipment tables.

-- 1. Ensure all historical orders have exact price data preserved in payments before dropping from orders
UPDATE public.payments p
SET 
  subtotal = COALESCE(o.subtotal, p.subtotal, 0),
  discount_amount = COALESCE(o.discount_total, p.discount_amount, 0),
  shipping_fee = COALESCE(o.shipping_total, p.shipping_fee, 0),
  tax_amount = COALESCE(o.tax_total, p.tax_amount, 0),
  amount = COALESCE(o.grand_total, p.amount, 0)
FROM public.orders o
WHERE p.order_id = o.id;

-- 2. Add shipping_cost_courier and grand_total to payments table
ALTER TABLE public.payments 
  ADD COLUMN IF NOT EXISTS shipping_cost_courier NUMERIC(12,2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grand_total NUMERIC(12,2) DEFAULT 0;

UPDATE public.payments 
SET grand_total = amount
WHERE grand_total = 0 AND amount > 0;

-- 3. Add direct shipping tracking columns to orders table
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS carrier VARCHAR(100),
  ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(100),
  ADD COLUMN IF NOT EXISTS awb_code VARCHAR(100),
  ADD COLUMN IF NOT EXISTS shiprocket_order_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS shiprocket_shipment_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS shiprocket_courier_id BIGINT,
  ADD COLUMN IF NOT EXISTS package_weight_kg NUMERIC(10,3),
  ADD COLUMN IF NOT EXISTS package_length_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS package_breadth_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS package_height_cm NUMERIC(10,2),
  ADD COLUMN IF NOT EXISTS pickup_status VARCHAR(50),
  ADD COLUMN IF NOT EXISTS pickup_scheduled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS label_url TEXT,
  ADD COLUMN IF NOT EXISTS manifest_url TEXT,
  ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

-- 4. Migrate any data from shipments table to orders table if any exists
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'shipments') THEN
    UPDATE public.orders o
    SET
      carrier = COALESCE(o.carrier, s.carrier),
      tracking_number = COALESCE(o.tracking_number, s.tracking_number),
      awb_code = COALESCE(o.awb_code, s.awb_code),
      shiprocket_order_id = COALESCE(o.shiprocket_order_id, s.shiprocket_order_id),
      shiprocket_shipment_id = COALESCE(o.shiprocket_shipment_id, s.shiprocket_shipment_id),
      shiprocket_courier_id = COALESCE(o.shiprocket_courier_id, s.shiprocket_courier_id),
      package_weight_kg = COALESCE(o.package_weight_kg, s.package_weight_kg),
      package_length_cm = COALESCE(o.package_length_cm, s.package_length_cm),
      package_breadth_cm = COALESCE(o.package_breadth_cm, s.package_breadth_cm),
      package_height_cm = COALESCE(o.package_height_cm, s.package_height_cm),
      pickup_status = COALESCE(o.pickup_status, s.pickup_status),
      pickup_scheduled_at = COALESCE(o.pickup_scheduled_at, s.pickup_scheduled_at),
      label_url = COALESCE(o.label_url, s.label_url),
      manifest_url = COALESCE(o.manifest_url, s.manifest_url),
      shipped_at = COALESCE(o.shipped_at, s.shipped_at),
      delivered_at = COALESCE(o.delivered_at, s.delivered_at)
    FROM public.shipments s
    WHERE s.order_id = o.id;
  END IF;
END $$;

-- 5. Drop unnecessary shipment tables
DROP TABLE IF EXISTS public.shipment_items CASCADE;
DROP TABLE IF EXISTS public.shipments CASCADE;

-- 6. Drop price columns from orders table (SINGLE SOURCE OF TRUTH: payments)
ALTER TABLE public.orders
  DROP COLUMN IF EXISTS subtotal,
  DROP COLUMN IF EXISTS discount_total,
  DROP COLUMN IF EXISTS shipping_total,
  DROP COLUMN IF EXISTS tax_total,
  DROP COLUMN IF EXISTS grand_total;

-- 7. High-Performance Indexes
CREATE INDEX IF NOT EXISTS idx_orders_awb_code ON public.orders(awb_code);
CREATE INDEX IF NOT EXISTS idx_orders_shiprocket_shipment_id ON public.orders(shiprocket_shipment_id);
CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_order_id ON public.payment_refunds(order_id);
