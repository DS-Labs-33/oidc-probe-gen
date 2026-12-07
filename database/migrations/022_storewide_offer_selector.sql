BEGIN;

ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS is_storewide_auto_apply BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'coupons_storewide_auto_apply_check'
      AND conrelid = 'public.coupons'::regclass
  ) THEN
    ALTER TABLE public.coupons
      ADD CONSTRAINT coupons_storewide_auto_apply_check
      CHECK (
        NOT is_storewide_auto_apply
        OR (
          user_id IS NULL
          AND type = 'PERCENTAGE'
          AND value > 0
          AND value <= 100
          AND COALESCE(min_order_value, 0) = 0
          AND max_discount_amount IS NULL
          AND usage_limit IS NULL
        )
      );
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS uq_coupons_single_storewide_auto_apply
  ON public.coupons (is_storewide_auto_apply)
  WHERE is_storewide_auto_apply IS TRUE;

COMMIT;
