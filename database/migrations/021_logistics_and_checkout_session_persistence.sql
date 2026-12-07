-- ==============================================================================
-- Migration: 021_logistics_and_checkout_session_persistence.sql
-- Description:
--   1. Add logistics tracking columns to public.orders (restoring persistence
--      lost after shipments table cleanup).
--   2. Create public.checkout_sessions table to ensure pending PhonePe checkout
--      sessions survive process restarts and multi-instance scaling.
-- ==============================================================================

BEGIN;

-- 1. Add logistics fields to public.orders
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS awb_code VARCHAR(100),
  ADD COLUMN IF NOT EXISTS carrier VARCHAR(100),
  ADD COLUMN IF NOT EXISTS shiprocket_order_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS shiprocket_shipment_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS shipment_status VARCHAR(50),
  ADD COLUMN IF NOT EXISTS pickup_scheduled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS label_url TEXT,
  ADD COLUMN IF NOT EXISTS manifest_url TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_awb_code ON public.orders(awb_code);
CREATE INDEX IF NOT EXISTS idx_orders_shiprocket_order_id ON public.orders(shiprocket_order_id);

-- 2. Create public.checkout_sessions table
CREATE TABLE IF NOT EXISTS public.checkout_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  session_id UUID NOT NULL UNIQUE,
  merchant_order_id VARCHAR(100) NOT NULL UNIQUE,
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL,
  status VARCHAR(32) NOT NULL DEFAULT 'PENDING',
  session_data JSONB NOT NULL DEFAULT '{}'::jsonb,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_checkout_sessions_lookup ON public.checkout_sessions(merchant_order_id, session_id);
CREATE INDEX IF NOT EXISTS idx_checkout_sessions_status ON public.checkout_sessions(status, expires_at);

COMMIT;
