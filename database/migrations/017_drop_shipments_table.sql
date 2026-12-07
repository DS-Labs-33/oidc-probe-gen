DO $$
BEGIN
    DROP TRIGGER IF EXISTS trigger_shipments_updated_at ON public.shipments;
    DROP TABLE IF EXISTS public.shipment_items CASCADE;
    DROP TABLE IF EXISTS public.shipments CASCADE;
    DROP TYPE IF EXISTS public.shipment_status CASCADE;
END $$;
