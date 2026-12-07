-- Migration 008: Streamline order_status enum to strictly 4 states: CONFIRMED, SHIPPED, DELIVERED, CANCELLED
CREATE TYPE public.order_status_v2 AS ENUM ('CONFIRMED', 'SHIPPED', 'DELIVERED', 'CANCELLED');

ALTER TABLE public.orders ALTER COLUMN status DROP DEFAULT;

ALTER TABLE public.orders 
  ALTER COLUMN status TYPE public.order_status_v2 
  USING (
    CASE 
      WHEN status::text = 'SHIPPED' THEN 'SHIPPED'::public.order_status_v2
      WHEN status::text = 'DELIVERED' THEN 'DELIVERED'::public.order_status_v2
      WHEN status::text = 'CANCELLED' THEN 'CANCELLED'::public.order_status_v2
      ELSE 'CONFIRMED'::public.order_status_v2
    END
  );

ALTER TABLE public.orders ALTER COLUMN status SET DEFAULT 'CONFIRMED'::public.order_status_v2;

ALTER TABLE public.order_status_history 
  ALTER COLUMN new_status TYPE public.order_status_v2 
  USING (
    CASE 
      WHEN new_status::text = 'SHIPPED' THEN 'SHIPPED'::public.order_status_v2
      WHEN new_status::text = 'DELIVERED' THEN 'DELIVERED'::public.order_status_v2
      WHEN new_status::text = 'CANCELLED' THEN 'CANCELLED'::public.order_status_v2
      ELSE 'CONFIRMED'::public.order_status_v2
    END
  );

ALTER TABLE public.order_status_history 
  ALTER COLUMN previous_status TYPE public.order_status_v2 
  USING (
    CASE 
      WHEN previous_status IS NULL THEN NULL
      WHEN previous_status::text = 'SHIPPED' THEN 'SHIPPED'::public.order_status_v2
      WHEN previous_status::text = 'DELIVERED' THEN 'DELIVERED'::public.order_status_v2
      WHEN previous_status::text = 'CANCELLED' THEN 'CANCELLED'::public.order_status_v2
      ELSE 'CONFIRMED'::public.order_status_v2
    END
  );

DROP TYPE public.order_status;
ALTER TYPE public.order_status_v2 RENAME TO order_status;
