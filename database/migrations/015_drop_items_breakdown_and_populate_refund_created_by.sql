-- ==============================================================================
-- Migration: 015_drop_items_breakdown_and_populate_refund_created_by.sql
-- Description:
--   1. Populate created_by in payment_refunds from orders.user_id if NULL.
--   2. Drop redundant items_breakdown JSONB column from payment_refunds (items live in order_items).
-- ==============================================================================

BEGIN;

UPDATE public.payment_refunds pr
SET created_by = o.user_id
FROM public.orders o
WHERE pr.order_id = o.id AND pr.created_by IS NULL AND o.user_id IS NOT NULL;

ALTER TABLE public.payment_refunds
  DROP COLUMN IF EXISTS items_breakdown;

COMMIT;
