-- Migration: 020_drop_reason_and_created_by_from_payment_refunds.sql
-- Description:
--   1. Drop redundant reason and created_by columns from public.payment_refunds.
--   2. Refresh reserve_payment_refund function to remove reason and created_by arguments and insertions.

BEGIN;

-- 1. Drop redundant columns from public.payment_refunds
ALTER TABLE public.payment_refunds
  DROP COLUMN IF EXISTS reason,
  DROP COLUMN IF EXISTS created_by;

-- 2. Drop existing function signature with reason and created_by
DROP FUNCTION IF EXISTS public.reserve_payment_refund(UUID, VARCHAR, UUID, BIGINT, TEXT, UUID);

-- 3. Re-create modernized reserve_payment_refund function
CREATE OR REPLACE FUNCTION public.reserve_payment_refund(
  p_order_id UUID,
  p_merchant_refund_id VARCHAR,
  p_idempotency_key UUID,
  p_amount_paise BIGINT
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
    NOW(),
    NOW()
  )
  RETURNING * INTO new_refund;

  RETURN NEXT new_refund;
  RETURN;
END;
$$;

COMMIT;
