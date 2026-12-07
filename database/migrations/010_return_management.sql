-- Migration: 010_return_management.sql
-- Description: Add return tracking and reverse logistics columns to orders and shipments tables
-- Preserves existing financial ledgers, strict order statuses, and relational constraints.

-- 1. Add return management columns to public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS return_reason VARCHAR(100),
  ADD COLUMN IF NOT EXISTS return_notes TEXT,
  ADD COLUMN IF NOT EXISTS return_status VARCHAR(50) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS return_requested_at TIMESTAMPTZ DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS return_admin_notes TEXT DEFAULT NULL;

-- 2. Partial index on return_status for fast queries on active return requests
CREATE INDEX IF NOT EXISTS idx_orders_return_status 
  ON public.orders(return_status) 
  WHERE return_status IS NOT NULL;

-- 3. Add reverse shipment flag to public.shipments to distinguish forward vs return shipments
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS is_return BOOLEAN NOT NULL DEFAULT FALSE;

-- 4. Index on reverse shipments for warehouse logistics lookup
CREATE INDEX IF NOT EXISTS idx_shipments_is_return 
  ON public.shipments(order_id, is_return);
