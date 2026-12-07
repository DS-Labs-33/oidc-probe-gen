DO $$
BEGIN
    INSERT INTO public.coupon_usage (id, coupon_id, user_id, order_id, discount_applied, created_at)
    SELECT
        gen_random_uuid(),
        o.coupon_id,
        o.user_id,
        o.id,
        COALESCE(p.discount_amount, c.value, 0),
        COALESCE(o.created_at, NOW())
    FROM public.orders o
    JOIN public.coupons c ON c.id = o.coupon_id
    LEFT JOIN public.payments p ON p.order_id = o.id
    WHERE o.coupon_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM public.coupon_usage cu WHERE cu.order_id = o.id AND cu.coupon_id = o.coupon_id
      );

    ALTER TABLE public.orders DROP CONSTRAINT IF EXISTS orders_coupon_id_fkey;
    ALTER TABLE public.orders DROP COLUMN IF EXISTS coupon_id;
    ALTER TABLE public.orders DROP COLUMN IF EXISTS coupon_code;
END $$;
