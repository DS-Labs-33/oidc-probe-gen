-- Migration 024: Add RETURN_VERIFIED to orders.status CHECK constraint
-- Justification: Supports strict warehouse physical verification before refund issuance.
-- Reverse shipments transition from RETURN_DELIVERED (dock drop-off) to RETURN_VERIFIED (warehouse quality inspection completed).
-- Only RETURN_VERIFIED orders qualify for PhonePe or manual refunds.

BEGIN;

ALTER TABLE public.orders 
  DROP CONSTRAINT IF EXISTS chk_orders_status;

ALTER TABLE public.orders 
  ADD CONSTRAINT chk_orders_status CHECK (
    status IN (
      'CONFIRMED',
      'PROCESSING',
      'PICKUP_SCHEDULED',
      'PICKED_UP',
      'IN_TRANSIT',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'UNDELIVERED',
      'DELAYED',
      'RTO_INITIATED',
      'RTO_IN_TRANSIT',
      'RTO_OUT_FOR_DELIVERY',
      'RTO_DELIVERED',
      'RETURN_REQUESTED',
      'RETURN_APPROVED',
      'RETURN_PICKUP_SCHEDULED',
      'RETURN_PICKED_UP',
      'RETURN_IN_TRANSIT',
      'RETURN_OUT_FOR_DELIVERY',
      'RETURN_DELIVERED',
      'RETURN_VERIFIED',
      'RETURN_REJECTED',
      'REFUNDED',
      'CANCELLED'
    )
  );

COMMIT;
