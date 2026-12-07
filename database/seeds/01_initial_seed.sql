-- =========================================================================
-- DClub Initial Seed Data
-- Admin Roles, Core Categories, Default Site Settings & Variation Attributes
-- =========================================================================

-- 1. Default Admin Roles
INSERT INTO public.admin_roles (id, name, description) VALUES
  ('a0000000-0000-0000-0000-000000000001', 'Super Admin', 'Full access to all systems'),
  ('a0000000-0000-0000-0000-000000000002', 'Catalog Manager', 'Can manage products, categories, and inventory'),
  ('a0000000-0000-0000-0000-000000000003', 'Support Agent', 'Can view orders and users, and process refunds')
ON CONFLICT (name) DO NOTHING;

-- 2. Core Categories
INSERT INTO public.categories (id, name, slug, description, sort_order) VALUES
  ('c0000000-0000-0000-0000-000000000001', 'New Arrivals', 'new-arrivals', 'Latest additions to the store', 10),
  ('c0000000-0000-0000-0000-000000000002', 'Best Sellers', 'best-sellers', 'Most popular items', 20),
  ('c0000000-0000-0000-0000-000000000003', 'Lingerie', 'lingerie', 'Premium intimate wear', 30),
  ('c0000000-0000-0000-0000-000000000004', 'Sleepwear', 'sleepwear', 'Comfortable nightwear', 40),
  ('c0000000-0000-0000-0000-000000000005', 'Activewear', 'activewear', 'For the active lifestyle', 50)
ON CONFLICT (slug) DO NOTHING;

-- 3. Initial Site Settings
INSERT INTO public.site_settings (key, value, description) VALUES
  ('store_name', '"DClub"', 'Global store name'),
  ('contact_email', '"support@dclub.com"', 'Customer support email address'),
  ('maintenance_mode', 'false', 'Enable to block public access'),
  ('currency', '"INR"', 'Default store currency'),
  ('free_shipping_threshold', '999', 'Amount above which shipping is free')
ON CONFLICT (key) DO NOTHING;

-- 4. Core Product Attributes
INSERT INTO public.attribute_definitions (id, name, code, data_type, is_filterable, sort_order) VALUES
  ('b0000000-0000-0000-0000-000000000001', 'Size', 'size', 'string', true, 1),
  ('b0000000-0000-0000-0000-000000000002', 'Color', 'color', 'string', true, 2),
  ('b0000000-0000-0000-0000-000000000003', 'Material', 'material', 'string', true, 3)
ON CONFLICT (id) DO NOTHING;
