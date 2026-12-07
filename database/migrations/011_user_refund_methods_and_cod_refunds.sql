-- Migration: 011_user_refund_methods_and_cod_refunds.sql
-- Description: First-class user refund methods (UPI/Bank) and complete multi-channel refund support (PhonePe, Store Credit, COD UPI/Bank)

-- 1. Create public.user_refund_methods table
CREATE TABLE IF NOT EXISTS public.user_refund_methods (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type VARCHAR(20) NOT NULL CHECK (type IN ('UPI', 'BANK_ACCOUNT')),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  upi_id VARCHAR(100),
  account_holder_name VARCHAR(150),
  account_number VARCHAR(50),
  ifsc_code VARCHAR(20),
  bank_name VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_refund_methods_user ON public.user_refund_methods(user_id);

-- 2. Enhance public.orders with refund preference and details
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS refund_preference VARCHAR(30) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS refund_payment_method_id UUID REFERENCES public.user_refund_methods(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS refund_upi_id VARCHAR(100) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS refund_bank_details JSONB DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS refund_coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS refund_coupon_code VARCHAR(50) DEFAULT NULL;

-- 3. Enhance public.payment_refunds with multi-channel refund metadata
ALTER TABLE public.payment_refunds
  ADD COLUMN IF NOT EXISTS refund_type VARCHAR(30) DEFAULT 'PHONEPE',
  ADD COLUMN IF NOT EXISTS utr_number VARCHAR(100) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(50) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS upi_id VARCHAR(100) DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS bank_details JSONB DEFAULT NULL;

-- Make merchant_refund_id nullable or flexible if needed (already VARCHAR(63))
-- 4. Enhance public.coupons with user_id and source_order_id for store credit vouchers
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS source_order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_coupons_user_id ON public.coupons(user_id);
