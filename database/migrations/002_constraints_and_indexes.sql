-- Phase 3: Unique, FKs, Indexes, Triggers

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_email_key') THEN
    ALTER TABLE public."users" ADD CONSTRAINT "users_email_key" UNIQUE (email);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_phone_key') THEN
    ALTER TABLE public."users" ADD CONSTRAINT "users_phone_key" UNIQUE (phone);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_roles_name_key') THEN
    ALTER TABLE public."admin_roles" ADD CONSTRAINT "admin_roles_name_key" UNIQUE (name);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_permissions_resource_action_key') THEN
    ALTER TABLE public."admin_permissions" ADD CONSTRAINT "admin_permissions_resource_action_key" UNIQUE (resource, action);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admins_email_key') THEN
    ALTER TABLE public."admins" ADD CONSTRAINT "admins_email_key" UNIQUE (email);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'categories_slug_key') THEN
    ALTER TABLE public."categories" ADD CONSTRAINT "categories_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'collections_slug_key') THEN
    ALTER TABLE public."collections" ADD CONSTRAINT "collections_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_inventory_variant_warehouse') THEN
    ALTER TABLE public."inventory" ADD CONSTRAINT "uq_inventory_variant_warehouse" UNIQUE (variant_id, warehouse_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'attribute_definitions_code_key') THEN
    ALTER TABLE public."attribute_definitions" ADD CONSTRAINT "attribute_definitions_code_key" UNIQUE (code);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_product_attribute_val') THEN
    ALTER TABLE public."product_attribute_values" ADD CONSTRAINT "uq_product_attribute_val" UNIQUE (product_id, attribute_id, value);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_order_number_key') THEN
    ALTER TABLE public."orders" ADD CONSTRAINT "orders_order_number_key" UNIQUE (order_number);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cart_items_cart_id_variant_id_key') THEN
    ALTER TABLE public."cart_items" ADD CONSTRAINT "cart_items_cart_id_variant_id_key" UNIQUE (cart_id, variant_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wishlists_user_id_key') THEN
    ALTER TABLE public."wishlists" ADD CONSTRAINT "wishlists_user_id_key" UNIQUE (user_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wishlist_items_wishlist_id_product_id_key') THEN
    ALTER TABLE public."wishlist_items" ADD CONSTRAINT "wishlist_items_wishlist_id_product_id_key" UNIQUE (wishlist_id, product_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupons_code_key') THEN
    ALTER TABLE public."coupons" ADD CONSTRAINT "coupons_code_key" UNIQUE (code);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'site_settings_key_key') THEN
    ALTER TABLE public."site_settings" ADD CONSTRAINT "site_settings_key_key" UNIQUE (key);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'trust_badges_name_key') THEN
    ALTER TABLE public."trust_badges" ADD CONSTRAINT "trust_badges_name_key" UNIQUE (name);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'pages_slug_key') THEN
    ALTER TABLE public."pages" ADD CONSTRAINT "pages_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'uq_wishlist_items_product') THEN
    ALTER TABLE public."wishlist_items" ADD CONSTRAINT "uq_wishlist_items_product" UNIQUE (wishlist_id, product_id);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subcategories_slug_key') THEN
    ALTER TABLE public."subcategories" ADD CONSTRAINT "subcategories_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_slug_key') THEN
    ALTER TABLE public."products" ADD CONSTRAINT "products_slug_key" UNIQUE (slug);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'products_sku_key') THEN
    ALTER TABLE public."products" ADD CONSTRAINT "products_sku_key" UNIQUE (sku);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_variants_sku_key') THEN
    ALTER TABLE public."product_variants" ADD CONSTRAINT "product_variants_sku_key" UNIQUE (sku);
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'addresses_user_id_fkey') THEN
    ALTER TABLE public."addresses" ADD CONSTRAINT "addresses_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_role_permissions_role_id_fkey') THEN
    ALTER TABLE public."admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_role_id_fkey" FOREIGN KEY (role_id) REFERENCES admin_roles(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_role_permissions_permission_id_fkey') THEN
    ALTER TABLE public."admin_role_permissions" ADD CONSTRAINT "admin_role_permissions_permission_id_fkey" FOREIGN KEY (permission_id) REFERENCES admin_permissions(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admins_role_id_fkey') THEN
    ALTER TABLE public."admins" ADD CONSTRAINT "admins_role_id_fkey" FOREIGN KEY (role_id) REFERENCES admin_roles(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_audit_logs_admin') THEN
    ALTER TABLE public."audit_logs" ADD CONSTRAINT "fk_audit_logs_admin" FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'media_attachments_media_id_fkey') THEN
    ALTER TABLE public."media_attachments" ADD CONSTRAINT "media_attachments_media_id_fkey" FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'inventory_variant_id_fkey') THEN
    ALTER TABLE public."inventory" ADD CONSTRAINT "inventory_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'inventory_warehouse_id_fkey') THEN
    ALTER TABLE public."inventory" ADD CONSTRAINT "inventory_warehouse_id_fkey" FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'category_attributes_category_id_fkey') THEN
    ALTER TABLE public."category_attributes" ADD CONSTRAINT "category_attributes_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'category_attributes_attribute_id_fkey') THEN
    ALTER TABLE public."category_attributes" ADD CONSTRAINT "category_attributes_attribute_id_fkey" FOREIGN KEY (attribute_id) REFERENCES attribute_definitions(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attribute_values_product_id_fkey') THEN
    ALTER TABLE public."product_attribute_values" ADD CONSTRAINT "product_attribute_values_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_attribute_values_attribute_id_fkey') THEN
    ALTER TABLE public."product_attribute_values" ADD CONSTRAINT "product_attribute_values_attribute_id_fkey" FOREIGN KEY (attribute_id) REFERENCES attribute_definitions(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'orders_user_id_fkey') THEN
    ALTER TABLE public."orders" ADD CONSTRAINT "orders_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_items_order_id_fkey') THEN
    ALTER TABLE public."order_items" ADD CONSTRAINT "order_items_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'order_status_history_order_id_fkey') THEN
    ALTER TABLE public."order_status_history" ADD CONSTRAINT "order_status_history_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shipments_order_id_fkey') THEN
    ALTER TABLE public."shipments" ADD CONSTRAINT "shipments_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shipment_items_shipment_id_fkey') THEN
    ALTER TABLE public."shipment_items" ADD CONSTRAINT "shipment_items_shipment_id_fkey" FOREIGN KEY (shipment_id) REFERENCES shipments(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'shipment_items_order_item_id_fkey') THEN
    ALTER TABLE public."shipment_items" ADD CONSTRAINT "shipment_items_order_item_id_fkey" FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payments_order_id_fkey') THEN
    ALTER TABLE public."payments" ADD CONSTRAINT "payments_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'refunds_payment_id_fkey') THEN
    ALTER TABLE public."refunds" ADD CONSTRAINT "refunds_payment_id_fkey" FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'carts_user_id_fkey') THEN
    ALTER TABLE public."carts" ADD CONSTRAINT "carts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'cart_items_cart_id_fkey') THEN
    ALTER TABLE public."cart_items" ADD CONSTRAINT "cart_items_cart_id_fkey" FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wishlists_user_id_fkey') THEN
    ALTER TABLE public."wishlists" ADD CONSTRAINT "wishlists_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'wishlist_items_wishlist_id_fkey') THEN
    ALTER TABLE public."wishlist_items" ADD CONSTRAINT "wishlist_items_wishlist_id_fkey" FOREIGN KEY (wishlist_id) REFERENCES wishlists(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_usage_coupon_id_fkey') THEN
    ALTER TABLE public."coupon_usage" ADD CONSTRAINT "coupon_usage_coupon_id_fkey" FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_usage_user_id_fkey') THEN
    ALTER TABLE public."coupon_usage" ADD CONSTRAINT "coupon_usage_user_id_fkey" FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'coupon_usage_order_id_fkey') THEN
    ALTER TABLE public."coupon_usage" ADD CONSTRAINT "coupon_usage_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'homepage_banners_media_id_fkey') THEN
    ALTER TABLE public."homepage_banners" ADD CONSTRAINT "homepage_banners_media_id_fkey" FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'subcategories_category_id_fkey') THEN
    ALTER TABLE public."subcategories" ADD CONSTRAINT "subcategories_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_categories_product_id_fkey') THEN
    ALTER TABLE public."product_categories" ADD CONSTRAINT "product_categories_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_categories_category_id_fkey') THEN
    ALTER TABLE public."product_categories" ADD CONSTRAINT "product_categories_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_subcategories_product_id_fkey') THEN
    ALTER TABLE public."product_subcategories" ADD CONSTRAINT "product_subcategories_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_subcategories_subcategory_id_fkey') THEN
    ALTER TABLE public."product_subcategories" ADD CONSTRAINT "product_subcategories_subcategory_id_fkey" FOREIGN KEY (subcategory_id) REFERENCES subcategories(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'product_variants_product_id_fkey') THEN
    ALTER TABLE public."product_variants" ADD CONSTRAINT "product_variants_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_order_items_product') THEN
    ALTER TABLE public."order_items" ADD CONSTRAINT "fk_order_items_product" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE SET NULL;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_cart_items_product') THEN
    ALTER TABLE public."cart_items" ADD CONSTRAINT "fk_cart_items_product" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fk_wishlist_items_product') THEN
    ALTER TABLE public."wishlist_items" ADD CONSTRAINT "fk_wishlist_items_product" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'payment_refunds_order_id_fkey') THEN
    ALTER TABLE public.payment_refunds ADD CONSTRAINT payment_refunds_order_id_fkey FOREIGN KEY (order_id) REFERENCES public.orders(id) ON DELETE RESTRICT;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_user_id ON public.orders USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_orders_number ON public.orders USING btree (order_number);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders USING btree (status);
CREATE INDEX IF NOT EXISTS idx_orders_awb_code ON public.orders USING btree (awb_code);
CREATE INDEX IF NOT EXISTS idx_orders_order_number ON public.orders USING btree (order_number);
CREATE INDEX IF NOT EXISTS idx_order_status_history_order_id ON public.order_status_history USING btree (order_id, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON public.audit_logs USING btree (entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users USING btree (email);
CREATE INDEX IF NOT EXISTS idx_users_phone ON public.users USING btree (phone);
CREATE INDEX IF NOT EXISTS idx_users_status ON public.users USING btree (status);
CREATE INDEX IF NOT EXISTS idx_admins_email ON public.admins USING btree (email);
CREATE INDEX IF NOT EXISTS idx_admins_role ON public.admins USING btree (role_id);
CREATE INDEX IF NOT EXISTS idx_categories_slug ON public.categories USING btree (slug);
CREATE INDEX IF NOT EXISTS idx_media_attach_entity ON public.media_attachments USING btree (entity_type, entity_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_media_attach_primary ON public.media_attachments USING btree (entity_type, entity_id) WHERE (is_primary = true);
CREATE INDEX IF NOT EXISTS idx_collections_slug ON public.collections USING btree (slug);
CREATE INDEX IF NOT EXISTS idx_products_slug ON public.products USING btree (slug);
CREATE INDEX IF NOT EXISTS idx_products_sku ON public.products USING btree (sku);
CREATE INDEX IF NOT EXISTS idx_products_status_deleted ON public.products USING btree (status, deleted_at) WHERE (deleted_at IS NULL);
CREATE INDEX IF NOT EXISTS idx_products_selling_price ON public.products USING btree (selling_price);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON public.products USING btree (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_product_categories_category_id ON public.product_categories USING btree (category_id);
CREATE INDEX IF NOT EXISTS idx_product_categories_product_id ON public.product_categories USING btree (product_id);
CREATE INDEX IF NOT EXISTS idx_product_subcategories_subcategory_id ON public.product_subcategories USING btree (subcategory_id);
CREATE INDEX IF NOT EXISTS idx_product_subcategories_product_id ON public.product_subcategories USING btree (product_id);
CREATE INDEX IF NOT EXISTS idx_product_variants_product_id ON public.product_variants USING btree (product_id);
CREATE INDEX IF NOT EXISTS idx_product_variants_sku ON public.product_variants USING btree (sku);
CREATE INDEX IF NOT EXISTS idx_product_variants_size ON public.product_variants USING btree (size_value);
CREATE INDEX IF NOT EXISTS idx_product_variants_color ON public.product_variants USING btree (color_name);
CREATE INDEX IF NOT EXISTS idx_inventory_variant_id ON public.inventory USING btree (variant_id);
CREATE INDEX IF NOT EXISTS idx_inventory_qty_available ON public.inventory USING btree (quantity_available);
CREATE INDEX IF NOT EXISTS idx_addresses_user_id ON public.addresses USING btree (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_addresses_default ON public.addresses USING btree (user_id, type) WHERE ((is_default = true) AND (deleted_at IS NULL));
CREATE INDEX IF NOT EXISTS idx_attr_def_code ON public.attribute_definitions USING btree (code);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_prod_attr_val_product ON public.product_attribute_values USING btree (product_id);
CREATE INDEX IF NOT EXISTS idx_prod_attr_val_attr_val ON public.product_attribute_values USING btree (attribute_id, value);
CREATE INDEX IF NOT EXISTS idx_stock_movements_inventory ON public.stock_movements USING btree (inventory_level_id);
CREATE INDEX IF NOT EXISTS idx_carts_user ON public.carts USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_carts_session ON public.carts USING btree (session_id);
CREATE INDEX IF NOT EXISTS idx_carts_session_id ON public.carts USING btree (session_id);
CREATE INDEX IF NOT EXISTS idx_payments_order ON public.payments USING btree (order_id);
CREATE INDEX IF NOT EXISTS idx_payments_gateway_txn ON public.payments USING btree (gateway_transaction_id);
CREATE INDEX IF NOT EXISTS idx_refunds_payment ON public.refunds USING btree (payment_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_cart_id ON public.cart_items USING btree (cart_id);
CREATE INDEX IF NOT EXISTS idx_wishlist_items_wishlist_id ON public.wishlist_items USING btree (wishlist_id);
CREATE INDEX IF NOT EXISTS idx_subcategories_category_id ON public.subcategories USING btree (category_id);
CREATE INDEX IF NOT EXISTS idx_subcategories_slug ON public.subcategories USING btree (slug);
CREATE INDEX IF NOT EXISTS idx_coupon_usage_user ON public.coupon_usage USING btree (user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_usage_coupon ON public.coupon_usage USING btree (coupon_id);
CREATE INDEX IF NOT EXISTS idx_coupons_code ON public.coupons USING btree (code);
CREATE INDEX IF NOT EXISTS idx_payment_refunds_order_id ON public.payment_refunds(order_id, created_at DESC);

DROP TRIGGER IF EXISTS "trigger_users_updated_at" ON public."users";
CREATE TRIGGER trigger_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_addresses_updated_at" ON public."addresses";
CREATE TRIGGER trigger_addresses_updated_at BEFORE UPDATE ON public.addresses FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_admin_roles_updated_at" ON public."admin_roles";
CREATE TRIGGER trigger_admin_roles_updated_at BEFORE UPDATE ON public.admin_roles FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_admins_updated_at" ON public."admins";
CREATE TRIGGER trigger_admins_updated_at BEFORE UPDATE ON public.admins FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_categories_updated_at" ON public."categories";
CREATE TRIGGER trigger_categories_updated_at BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_collections_updated_at" ON public."collections";
CREATE TRIGGER trigger_collections_updated_at BEFORE UPDATE ON public.collections FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "update_pages_modtime" ON public."pages";
CREATE TRIGGER update_pages_modtime BEFORE UPDATE ON public.pages FOR EACH ROW EXECUTE FUNCTION update_modified_column();

DROP TRIGGER IF EXISTS "trigger_warehouses_updated_at" ON public."warehouses";
CREATE TRIGGER trigger_warehouses_updated_at BEFORE UPDATE ON public.warehouses FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_orders_updated_at" ON public."orders";
CREATE TRIGGER trigger_orders_updated_at BEFORE UPDATE ON public.orders FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_shipments_updated_at" ON public."shipments";
CREATE TRIGGER trigger_shipments_updated_at BEFORE UPDATE ON public.shipments FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_payments_updated_at" ON public."payments";
CREATE TRIGGER trigger_payments_updated_at BEFORE UPDATE ON public.payments FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_refunds_updated_at" ON public."refunds";
CREATE TRIGGER trigger_refunds_updated_at BEFORE UPDATE ON public.refunds FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_carts_updated_at" ON public."carts";
CREATE TRIGGER trigger_carts_updated_at BEFORE UPDATE ON public.carts FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_coupons_updated_at" ON public."coupons";
CREATE TRIGGER trigger_coupons_updated_at BEFORE UPDATE ON public.coupons FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_site_settings_updated_at" ON public."site_settings";
CREATE TRIGGER trigger_site_settings_updated_at BEFORE UPDATE ON public.site_settings FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

DROP TRIGGER IF EXISTS "trigger_homepage_banners_updated_at" ON public."homepage_banners";
CREATE TRIGGER trigger_homepage_banners_updated_at BEFORE UPDATE ON public.homepage_banners FOR EACH ROW EXECUTE FUNCTION trigger_set_updated_at();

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
  existing_refund public.payment_refunds%ROWTYPE;
  new_refund public.payment_refunds%ROWTYPE;
BEGIN
  SELECT ROUND(orders.total * 100)::BIGINT
    INTO order_total_paise
    FROM public.orders
   WHERE orders.id = p_order_id
     AND orders.payment_status = 'PAID'
     AND orders.payment_gateway = 'PHONEPE'
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Only paid PhonePe orders can be refunded';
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

  SELECT COALESCE(SUM(payment_refunds.amount_paise), 0)::BIGINT
    INTO reserved_amount_paise
    FROM public.payment_refunds
   WHERE payment_refunds.order_id = p_order_id
     AND payment_refunds.state <> 'FAILED';

  IF p_amount_paise < 100 OR reserved_amount_paise + p_amount_paise > order_total_paise THEN
    RAISE EXCEPTION 'Refund amount is invalid or exceeds the remaining paid amount';
  END IF;

  INSERT INTO public.payment_refunds (
    order_id,
    merchant_refund_id,
    idempotency_key,
    amount_paise,
    reason,
    created_by
  ) VALUES (
    p_order_id,
    p_merchant_refund_id,
    p_idempotency_key,
    p_amount_paise,
    p_reason,
    p_created_by
  )
  RETURNING * INTO new_refund;

  RETURN NEXT new_refund;
END;
$$;

