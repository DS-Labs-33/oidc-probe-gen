-- ==============================================================================
-- Migration: 014_unify_order_status_history_types.sql
-- Description:
--   Convert order_status_history.previous_status and new_status to VARCHAR(50)
--   to seamlessly support all unified order lifecycle stages (forward, RTO, and reverse returns).
-- ==============================================================================

BEGIN;

ALTER TABLE public.order_status_history 
  ALTER COLUMN previous_status TYPE VARCHAR(50) USING previous_status::text;

ALTER TABLE public.order_status_history 
  ALTER COLUMN new_status TYPE VARCHAR(50) USING new_status::text;

COMMIT;
