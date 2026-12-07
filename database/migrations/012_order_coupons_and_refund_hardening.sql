-- Migration: 012_order_coupons_and_refund_hardening.sql
-- Description: Synchronize coupon_id/coupon_code on orders, enforce strict check constraints
-- on payment_refunds and order return statuses, add missing relational indexes,
-- and harden financial ledger invariants.

-- 1. Ensure orders has both coupon_id (FK to coupons) and coupon_code (snapshot)
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS coupon_id UUID REFERENCES public.coupons(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(50) DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_coupon_id ON public.orders(coupon_id);

-- 2. Enforce strict CHECK constraints on orders refund_preference and return_status
ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_refund_preference_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_refund_preference_check
  CHECK (refund_preference IS NULL OR refund_preference IN ('ORIGINAL_SOURCE', 'STORE_CREDIT', 'UPI', 'BANK_ACCOUNT'));

ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_return_status_check;
ALTER TABLE public.orders
  ADD CONSTRAINT orders_return_status_check
  CHECK (return_status IS NULL OR return_status IN ('REQUESTED', 'APPROVED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'DELIVERED_TO_WAREHOUSE', 'REJECTED', 'REFUNDED'));

-- 3. Enforce strict CHECK constraints on payment_refunds
ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_amount_consistency_check;
ALTER TABLE public.payment_refunds
  ADD CONSTRAINT payment_refunds_amount_consistency_check
  CHECK (amount > 0 AND amount_paise = ROUND(amount * 100)::bigint);

ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_refund_type_check;
ALTER TABLE public.payment_refunds
  ADD CONSTRAINT payment_refunds_refund_type_check
  CHECK (refund_type IS NULL OR refund_type IN ('PHONEPE', 'STORE_CREDIT', 'UPI_MANUAL', 'BANK_MANUAL'));

-- 4. Ensure payment_refunds foreign keys and indexes
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'payment_refunds_payment_id_fkey'
  ) THEN
    ALTER TABLE public.payment_refunds
      ADD CONSTRAINT payment_refunds_payment_id_fkey
      FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_payment_refunds_order_state
  ON public.payment_refunds(order_id, state);

-- 5. Modernize reserve_payment_refund function to reference public.payments
CREATE OR REPLACE FUNCTION public.reserve_payment_refund(
  p_order_id UUID,
  p_merchant_refund_id VARCHAR,
  p_idempotency_key UUID,
  p_amount_paise BIGINT,
  p_reason TEXT,
  p_created_by UUID
)
RETURNS SETOF public.payment_refunds
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  order_total_paise BIGINT;
  reserved_amount_paise BIGINT;
  v_payment_id UUID;
  existing_refund public.payment_refunds%ROWTYPE;
  new_refund public.payment_refunds%ROWTYPE;
BEGIN
  -- Lock the order row to serialize concurrent refund requests for this order
  PERFORM 1 FROM public.orders WHERE id = p_order_id FOR UPDATE;

  -- Verify eligible paid payment from public.payments
  SELECT id, ROUND(grand_total * 100)::BIGINT
    INTO v_payment_id, order_total_paise
    FROM public.payments
   WHERE order_id = p_order_id
     AND status = 'PAID'
   ORDER BY created_at DESC
   LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only paid orders can be refunded';
  END IF;

  -- Check existing idempotency key
  SELECT *
    INTO existing_refund
    FROM public.payment_refunds
   WHERE idempotency_key = p_idempotency_key;

  IF FOUND THEN
    IF existing_refund.order_id <> p_order_id OR existing_refund.amount_paise <> p_amount_paise THEN
      RAISE EXCEPTION 'Refund idempotency key was already used for a different request';
    END IF;
    RETURN NEXT existing_refund;
    RETURN;
  END IF;

  -- Calculate total existing in-flight and completed refunds
  SELECT COALESCE(SUM(amount_paise), 0)::BIGINT
    INTO reserved_amount_paise
    FROM public.payment_refunds
   WHERE order_id = p_order_id
     AND state <> 'FAILED';

  IF p_amount_paise < 100 OR reserved_amount_paise + p_amount_paise > order_total_paise THEN
    RAISE EXCEPTION 'Refund amount is invalid or exceeds the remaining refundable amount';
  END IF;

  INSERT INTO public.payment_refunds (
    order_id,
    payment_id,
    merchant_refund_id,
    idempotency_key,
    amount_paise,
    amount,
    state,
    refund_type,
    reason,
    created_by,
    created_at,
    updated_at
  ) VALUES (
    p_order_id,
    v_payment_id,
    p_merchant_refund_id,
    p_idempotency_key,
    p_amount_paise,
    (p_amount_paise::numeric / 100.0),
    'PENDING',
    'PHONEPE',
    p_reason,
    p_created_by,
    NOW(),
    NOW()
  )
  RETURNING * INTO new_refund;

  RETURN NEXT new_refund;
  RETURN;
END;
$$;
