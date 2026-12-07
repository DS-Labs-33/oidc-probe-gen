-- Migration 023: Purge unused logistics columns from public.orders
-- Justification: pickup_scheduled_at, label_url, and manifest_url are obsolete in the application layer.
-- Operational progression is authoritatively tracked via orders.shipment_status, awb_code, carrier, and Shiprocket IDs.
-- Label printing and batch manifests are managed directly inside the Shiprocket dashboard.

BEGIN;

ALTER TABLE public.orders
  DROP COLUMN IF EXISTS pickup_scheduled_at,
  DROP COLUMN IF EXISTS label_url,
  DROP COLUMN IF EXISTS manifest_url;

COMMIT;
