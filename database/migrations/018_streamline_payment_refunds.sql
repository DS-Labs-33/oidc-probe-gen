-- Migration: 018_streamline_payment_refunds.sql
-- Description:
--   1. Add payout_details JSONB column to payment_refunds.
--   2. Migrate existing upi_id, utr_number, and bank_details into payout_details.
--   3. Drop redundant columns: coupon_code, upi_id, utr_number, bank_details.
--   4. Re-enforce real foreign key constraint on coupon_id -> public.coupons(id).
--   5. Refresh reserve_payment_refund stored procedure.

BEGIN;

ALTER TABLE public.payment_refunds
  ADD COLUMN IF NOT EXISTS payout_details JSONB DEFAULT NULL;

UPDATE public.payment_refunds
SET payout_details = jsonb_strip_nulls(
  CASE
    WHEN bank_details IS NOT NULL THEN
      (CASE WHEN jsonb_typeof(bank_details) = 'object' THEN bank_details ELSE '{}'::jsonb END) ||
      jsonb_strip_nulls(jsonb_build_object(
        'utrNumber', utr_number,
        'upiId', upi_id
      ))
    WHEN upi_id IS NOT NULL OR utr_number IS NOT NULL THEN
      jsonb_build_object(
        'upiId', upi_id,
        'utrNumber', utr_number
      )
    ELSE NULL
  END
)
WHERE payout_details IS NULL AND (upi_id IS NOT NULL OR utr_number IS NOT NULL OR bank_details IS NOT NULL);

ALTER TABLE public.payment_refunds
  DROP COLUMN IF EXISTS coupon_code,
  DROP COLUMN IF EXISTS upi_id,
  DROP COLUMN IF EXISTS utr_number,
  DROP COLUMN IF EXISTS bank_details;

ALTER TABLE public.payment_refunds
  DROP CONSTRAINT IF EXISTS payment_refunds_coupon_id_fkey;

ALTER TABLE public.payment_refunds
  ADD CONSTRAINT payment_refunds_coupon_id_fkey
  FOREIGN KEY (coupon_id) REFERENCES public.coupons(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_payment_refunds_coupon_id
  ON public.payment_refunds(coupon_id);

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
  PERFORM 1 FROM public.orders WHERE id = p_order_id FOR UPDATE;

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

COMMIT;
