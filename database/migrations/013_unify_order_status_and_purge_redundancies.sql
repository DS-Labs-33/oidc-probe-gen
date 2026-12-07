-- ==============================================================================
-- Migration: 013_unify_order_status_and_purge_redundancies.sql
-- Description:
--   1. Convert orders.status to VARCHAR(50) with comprehensive CHECK constraint
--      supporting all forward, RTO, and reverse return statuses.
--   2. Drop redundant return_status and return_admin_notes columns from orders.
--   3. Drop redundant refund columns from orders (refunds live in payment_refunds).
--   4. Drop user_refund_methods table.
--   5. Enforce 1:1 relationship on shipments(order_id) and clean up duplicates.
-- ==============================================================================

BEGIN;

-- 1. Convert orders.status to VARCHAR(50)
ALTER TABLE public.orders 
  ALTER COLUMN status TYPE VARCHAR(50) USING status::text;

-- 2. Drop redundant return_status column
ALTER TABLE public.orders 
  DROP COLUMN IF EXISTS return_status;

-- 3. Drop redundant return_admin_notes column
ALTER TABLE public.orders 
  DROP COLUMN IF EXISTS return_admin_notes;

-- 4. Drop redundant refund columns from orders
ALTER TABLE public.orders 
  DROP COLUMN IF EXISTS refund_preference,
  DROP COLUMN IF EXISTS refund_payment_method_id,
  DROP COLUMN IF EXISTS refund_upi_id,
  DROP COLUMN IF EXISTS refund_bank_details,
  DROP COLUMN IF EXISTS refund_coupon_id,
  DROP COLUMN IF EXISTS refund_coupon_code;

-- 5. Drop user_refund_methods table
DROP TABLE IF EXISTS public.user_refund_methods CASCADE;

-- 6. Clean up any duplicate shipments per order, keeping the most recently updated one
DELETE FROM public.shipments a USING public.shipments b
WHERE a.order_id = b.order_id AND a.created_at < b.created_at;

-- Create unique index on shipments(order_id) to enforce strict 1:1 relationship
DROP INDEX IF EXISTS idx_shipments_order_id;
CREATE UNIQUE INDEX IF NOT EXISTS idx_shipments_order_id_unique ON public.shipments(order_id);

-- 7. Add comprehensive CHECK constraint for unified order status
ALTER TABLE public.orders 
  DROP CONSTRAINT IF EXISTS chk_orders_status;

ALTER TABLE public.orders 
  ADD CONSTRAINT chk_orders_status CHECK (
    status IN (
      'CONFIRMED',
      'PROCESSING',
      'PICKUP_SCHEDULED',
      'PICKED_UP',
      'IN_TRANSIT',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'UNDELIVERED',
      'DELAYED',
      'RTO_INITIATED',
      'RTO_IN_TRANSIT',
      'RTO_OUT_FOR_DELIVERY',
      'RTO_DELIVERED',
      'RETURN_REQUESTED',
      'RETURN_APPROVED',
      'RETURN_PICKUP_SCHEDULED',
      'RETURN_PICKED_UP',
      'RETURN_IN_TRANSIT',
      'RETURN_OUT_FOR_DELIVERY',
      'RETURN_DELIVERED',
      'RETURN_REJECTED',
      'REFUNDED',
      'CANCELLED'
    )
  );

CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);

COMMIT;
