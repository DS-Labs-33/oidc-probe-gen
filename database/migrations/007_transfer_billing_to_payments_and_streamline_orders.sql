-- Migration 007: Transfer billing address to payments, drop currency & address snapshots from orders
-- 1. Transfer billing address to payments
ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS billing_address jsonb;

UPDATE public.payments p
SET billing_address = COALESCE(o.billing_address_snapshot, '{}'::jsonb)
FROM public.orders o
WHERE p.order_id = o.id AND (p.billing_address IS NULL OR p.billing_address = '{}'::jsonb);

-- Ensure default empty json object
UPDATE public.payments SET billing_address = '{}'::jsonb WHERE billing_address IS NULL;

-- 2. Ensure shipments.delivery_address is populated from orders.shipping_address_snapshot
UPDATE public.shipments s
SET delivery_address = COALESCE(o.shipping_address_snapshot, '{}'::jsonb)
FROM public.orders o
WHERE s.order_id = o.id AND (s.delivery_address IS NULL OR s.delivery_address = '{}'::jsonb);

-- 3. Rebuild public.orders to streamline to 8 pristine consecutive columns
CREATE TABLE public.orders_streamlined (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number varchar(64) UNIQUE NOT NULL,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  status public.order_status NOT NULL DEFAULT 'PENDING',
  coupon_code varchar(64),
  customer_notes text,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO public.orders_streamlined (
  id, order_number, user_id, status, coupon_code, customer_notes, created_at, updated_at
)
SELECT
  id, order_number, user_id, status, coupon_code, customer_notes, created_at, updated_at
FROM public.orders
ORDER BY created_at ASC;

-- 4. Rebuild public.payments to 20 pristine consecutive columns (with billing_address)
CREATE TABLE public.payments_streamlined (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL,
  payment_method varchar(32) NOT NULL DEFAULT 'ONLINE',
  gateway varchar(32) NOT NULL DEFAULT 'PHONEPE',
  gateway_transaction_id varchar(128),
  payment_session_id text,
  status varchar(32) NOT NULL DEFAULT 'PENDING',
  subtotal numeric(12,2) NOT NULL DEFAULT 0.00,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  shipping_fee numeric(12,2) NOT NULL DEFAULT 0.00,
  shipping_cost_courier numeric(12,2) NOT NULL DEFAULT 0.00,
  tax_amount numeric(12,2) NOT NULL DEFAULT 0.00,
  grand_total numeric(12,2) NOT NULL DEFAULT 0.00,
  amount numeric(12,2) NOT NULL DEFAULT 0.00,
  currency varchar(10) NOT NULL DEFAULT 'INR',
  billing_address jsonb NOT NULL DEFAULT '{}'::jsonb,
  paid_at timestamptz,
  error_message text,
  created_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO public.payments_streamlined (
  id, order_id, payment_method, gateway, gateway_transaction_id, payment_session_id,
  status, subtotal, discount_amount, shipping_fee, shipping_cost_courier, tax_amount,
  grand_total, amount, currency, billing_address, paid_at, error_message, created_at, updated_at
)
SELECT
  id, order_id, payment_method, gateway, gateway_transaction_id, payment_session_id,
  status, subtotal, discount_amount, shipping_fee, shipping_cost_courier, tax_amount,
  grand_total, amount, currency, COALESCE(billing_address, '{}'::jsonb), paid_at, error_message, created_at, updated_at
FROM public.payments
ORDER BY created_at ASC;

-- 5. Swap orders table
ALTER TABLE public.order_items DROP CONSTRAINT IF EXISTS order_items_order_id_fkey;
ALTER TABLE public.shipments DROP CONSTRAINT IF EXISTS shipments_order_id_fkey;
ALTER TABLE public.order_status_history DROP CONSTRAINT IF EXISTS order_status_history_order_id_fkey;
ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_order_id_fkey;
ALTER TABLE public.payments DROP CONSTRAINT IF EXISTS payments_order_id_fkey;

DROP TABLE public.orders CASCADE;
ALTER TABLE public.orders_streamlined RENAME TO orders;

-- 6. Swap payments table
ALTER TABLE public.payment_refunds DROP CONSTRAINT IF EXISTS payment_refunds_payment_id_fkey;
DROP TABLE public.payments CASCADE;
ALTER TABLE public.payments_streamlined RENAME TO payments;

-- 7. Restore Foreign Key Constraints and Indexes
ALTER TABLE public.payments 
  ADD CONSTRAINT payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

ALTER TABLE public.order_items 
  ADD CONSTRAINT order_items_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

ALTER TABLE public.shipments 
  ADD CONSTRAINT shipments_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

ALTER TABLE public.order_status_history 
  ADD CONSTRAINT order_status_history_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

ALTER TABLE public.payment_refunds 
  ADD CONSTRAINT payment_refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE CASCADE;

ALTER TABLE public.payment_refunds 
  ADD CONSTRAINT payment_refunds_payment_id_fkey FOREIGN KEY (payment_id) REFERENCES public.payments(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders(user_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_order_id ON public.payments(order_id);
CREATE INDEX IF NOT EXISTS idx_payments_status ON public.payments(status);
CREATE INDEX IF NOT EXISTS idx_payments_gateway_transaction_id ON public.payments(gateway_transaction_id);
