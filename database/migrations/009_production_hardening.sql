-- Migration: 009_production_hardening.sql
-- Description: Enforce RESTRICT on financial ledgers (payments, refunds), add missing high-scale indexes,
-- and add unique constraint on inventory variant_id.

-- 1. Enforce ON DELETE RESTRICT on payments and refunds to protect financial transaction history
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_order_id_fkey;
ALTER TABLE public.payments
  ADD CONSTRAINT payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;

ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_order_id_fkey;
ALTER TABLE public.payment_refunds
  ADD CONSTRAINT payment_refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;

-- 2. Shiprocket order identifier index for webhook lookups
CREATE INDEX IF NOT EXISTS idx_shipments_shiprocket_order_id ON public.shipments(shiprocket_order_id);

-- 3. Composite indexes for high-frequency lateral joins & order history sorting
CREATE INDEX IF NOT EXISTS idx_payments_order_created_at ON public.payments(order_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_shipments_order_created_at ON public.shipments(order_id, created_at DESC);

-- 4. Enforce 1:1 inventory record per variant at DBMS level
CREATE UNIQUE INDEX IF NOT EXISTS idx_inventory_variant_unique ON public.inventory(variant_id);
