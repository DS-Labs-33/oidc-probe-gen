import { randomUUID } from 'crypto';
import path from 'path';
import { uploadToStorage } from '../../lib/storage';
import { pool } from '../../infrastructure/database';
import { 
  Product, 
  ProductStatus, 
  ProductVariant, 
  Category, 
  Subcategory, 
  ProductFiltersData, 
  SearchFilters 
} from '@dclub/types';
import { AppError } from '../../errors/AppError';

export type ProductQueryFilters = SearchFilters & { isAdmin?: boolean; priceMultiplier?: number };

function normalizedPriceMultiplier(value: number | undefined): number {
  return Number.isFinite(value) ? Math.max(0, Math.min(1, Number(value))) : 1;
}

const APPAREL_SIZE_ORDER: Record<string, number> = {
  XXS: 1,
  XS: 2,
  S: 3,
  M: 4,
  L: 5,
  XL: 6,
  XXL: 7,
  '2XL': 7,
  '3XL': 8,
  '4XL': 9,
  '5XL': 10,
  FREESIZE: 999,
};

function normalizeSizeKey(value: string): string {
  return value.trim().replace(/\s+/g, '').toUpperCase();
}

function formatSizeLabel(rawValues: string[]): string {
  // Prefer mixed-case/clean labels like "Free Size" over "FREE SIZE", and compact units like "10mm"
  const sorted = [...rawValues].sort((a, b) => {
    const aHasLower = /[a-z]/.test(a);
    const bHasLower = /[a-z]/.test(b);
    if (aHasLower !== bHasLower) return aHasLower ? -1 : 1;
    return a.length - b.length;
  });
  return sorted[0].trim();
}

function compareSizes(a: string, b: string): number {
  const keyA = normalizeSizeKey(a);
  const keyB = normalizeSizeKey(b);
  const orderA = APPAREL_SIZE_ORDER[keyA];
  const orderB = APPAREL_SIZE_ORDER[keyB];
  if (orderA !== undefined && orderB !== undefined) return orderA - orderB;
  if (orderA !== undefined) return orderA === 999 ? 1 : -1;
  if (orderB !== undefined) return orderB === 999 ? -1 : 1;

  const numA = parseFloat(keyA);
  const numB = parseFloat(keyB);
  if (Number.isFinite(numA) && Number.isFinite(numB) && numA !== numB) {
    return numA - numB;
  }
  return keyA.localeCompare(keyB, undefined, { numeric: true, sensitivity: 'base' });
}

export class ProductRepository {
  private filtersCache = new Map<string, { data: ProductFiltersData; expiresAt: number }>();
  private readonly FILTERS_TTL_MS = 60 * 1000;

  invalidateFiltersCache(): void {
    this.filtersCache.clear();
  }

  private productListSelectSql(): string {
    return `SELECT p.id, p.brand, p.slug, p.name, p.sku, p.short_description,
      p.mrp, p.selling_price, p.discount_percentage, p.gst, p.status,
      p.created_at, p.updated_at,
      COUNT(*) OVER() AS total_count,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object('is_primary', pc.is_primary, 'categories', to_jsonb(c)) ORDER BY pc.is_primary DESC, c.sort_order ASC)
        FROM public.product_categories pc
        JOIN public.categories c ON c.id = pc.category_id
        WHERE pc.product_id = p.id
      ), '[]'::jsonb) AS product_categories,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object('subcategories', to_jsonb(sc)) ORDER BY sc.sort_order ASC)
        FROM public.product_subcategories psc
        JOIN public.subcategories sc ON sc.id = psc.subcategory_id
        WHERE psc.product_id = p.id
      ), '[]'::jsonb) AS product_subcategories,
      COALESCE((
        SELECT jsonb_agg(
          jsonb_build_object(
            'id', pv.id,
            'product_id', pv.product_id,
            'sku', pv.sku,
            'color_name', pv.color_name,
            'color_hex', pv.color_hex,
            'size_value', pv.size_value,
            'price_override', pv.price_override,
            'sort_order', pv.sort_order,
            'media', CASE
              WHEN jsonb_typeof(pv.media) = 'array' AND jsonb_array_length(pv.media) > 0
                THEN jsonb_build_array(pv.media->0)
              ELSE '[]'::jsonb
            END,
            'inventory', CASE WHEN i.id IS NOT NULL THEN jsonb_build_array(jsonb_build_object('id', i.id, 'variant_id', i.variant_id, 'quantity_available', i.quantity_available)) ELSE '[]'::jsonb END
          )
          ORDER BY pv.sort_order ASC, pv.sku ASC
        )
        FROM public.product_variants pv
        LEFT JOIN public.inventory i ON i.variant_id = pv.id
        WHERE pv.product_id = p.id
      ), '[]'::jsonb) AS product_variants
      FROM public.products p`;
  }

  private productSelectSql(): string {
    return `SELECT p.*,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object('is_primary', pc.is_primary, 'categories', to_jsonb(c)) ORDER BY pc.is_primary DESC, c.sort_order ASC)
        FROM public.product_categories pc
        JOIN public.categories c ON c.id = pc.category_id
        WHERE pc.product_id = p.id
      ), '[]'::jsonb) AS product_categories,
      COALESCE((
        SELECT jsonb_agg(jsonb_build_object('subcategories', to_jsonb(sc)) ORDER BY sc.sort_order ASC)
        FROM public.product_subcategories psc
        JOIN public.subcategories sc ON sc.id = psc.subcategory_id
        WHERE psc.product_id = p.id
      ), '[]'::jsonb) AS product_subcategories,
      COALESCE((
        SELECT jsonb_agg(
          to_jsonb(pv) || jsonb_build_object('inventory', CASE WHEN i.id IS NOT NULL THEN jsonb_build_array(to_jsonb(i)) ELSE '[]'::jsonb END)
          ORDER BY pv.sort_order ASC, pv.sku ASC
        )
        FROM public.product_variants pv
        LEFT JOIN public.inventory i ON i.variant_id = pv.id
        WHERE pv.product_id = p.id
      ), '[]'::jsonb) AS product_variants
      FROM public.products p`;
  }

  private mapRawToProduct(raw: any): Product {
    const categories: Category[] = (raw.product_categories || [])
      .map((pc: any) => pc.categories)
      .filter(Boolean)
      .map((c: any) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        description: c.description,
        sort_order: c.sort_order,
        image_url: c.image_url,
        created_at: c.created_at,
        updated_at: c.updated_at,
      }));

    const primaryCategoryPc = (raw.product_categories || []).find((pc: any) => pc.is_primary);
    const primaryCategory = primaryCategoryPc?.categories || categories[0] || undefined;

    const subcategories: Subcategory[] = (raw.product_subcategories || [])
      .map((psc: any) => psc.subcategories)
      .filter(Boolean)
      .map((sc: any) => ({
        id: sc.id,
        categoryId: sc.category_id,
        name: sc.name,
        slug: sc.slug,
        description: sc.description,
        sort_order: sc.sort_order,
        created_at: sc.created_at,
        updated_at: sc.updated_at,
      }));

    const primarySubcategory = subcategories.find((sc) => sc.categoryId === primaryCategory?.id) || subcategories[0] || null;

    const variants: ProductVariant[] = (raw.product_variants || []).map((pv: any) => {
      const inv = Array.isArray(pv.inventory) ? pv.inventory[0] : pv.inventory;
      const colorVal = pv.color_name && pv.color_hex 
        ? `${pv.color_name}|${pv.color_hex}` 
        : (pv.color_name || pv.color_hex || '');

      return {
        id: pv.id,
        productId: pv.product_id,
        sku: pv.sku,
        colorName: pv.color_name,
        colorHex: pv.color_hex,
        colorValue: colorVal,
        sizeValue: pv.size_value,
        priceOverride: pv.price_override != null ? Number(pv.price_override) : undefined,
        media: pv.media || [],
        sortOrder: pv.sort_order || 0,
        inventory: inv ? {
          id: inv.id,
          variantId: inv.variant_id,
          warehouseId: inv.warehouse_id,
          quantityAvailable: Number(inv.quantity_available) || 0,
          stockStatus: (Number(inv.quantity_available) || 0) > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK',
        } : {
          quantityAvailable: 0,
          stockStatus: 'OUT_OF_STOCK',
        },
        createdAt: pv.created_at,
        updatedAt: pv.updated_at,
      };
    });

    const specifications: Record<string, string> = (raw.specifications && typeof raw.specifications === 'object') ? raw.specifications : {};
    const attributes = Object.entries(specifications).map(([key, value]) => ({
      attributeId: key.toLowerCase().replace(/\s+/g, '_'),
      attributeName: key,
      attributeCode: key.toLowerCase().replace(/\s+/g, '_'),
      value: String(value),
    }));

    return {
      id: raw.id,
      brand: raw.brand || 'Dclub',
      slug: raw.slug,
      name: raw.name,
      sku: raw.sku,
      shortDescription: raw.short_description || '',
      fullDescription: raw.full_description || '',
      productStory: raw.product_story,
      mrp: Number(raw.mrp) || 0,
      sellingPrice: Number(raw.selling_price) || 0,
      discountPercentage: Number(raw.discount_percentage) || 0,
      gst: Number(raw.gst) || 0,
      shippingWeightKg: null,
      shippingLengthCm: null,
      shippingBreadthCm: null,
      shippingHeightCm: null,
      status: raw.status,

      categoryIds: categories.map((c) => c.id),
      categories,
      subcategoryIds: subcategories.map((s) => s.id),
      subcategories,

      // Convenience & backward-compatible breadcrumb helpers
      categoryId: primaryCategory?.id,
      subcategoryId: primarySubcategory?.id || null,
      categorySlug: primaryCategory?.slug,
      subcategorySlug: primarySubcategory?.slug,
      category: primaryCategory,
      subcategory: primarySubcategory,

      variants,
      attributes,
      specifications: Object.keys(specifications).length > 0 ? specifications : (raw.specifications || {}),
      features: raw.features || [],
      careInstructions: raw.care_instructions || [],
      promotionalBanners: raw.promotional_banners || [],
      createdAt: raw.created_at,
      updatedAt: raw.updated_at,
    };
  }

  buildProductsQuery(filters: ProductQueryFilters): { sql: string; values: unknown[] } {
    const limit = parseInt(filters.limit as any, 10) || 20;
    const page = parseInt(filters.page as any, 10) || 1;
    const offset = (page - 1) * limit;

    const rawCatSlugs = filters.categorySlugs || (filters.categorySlug ? filters.categorySlug.split(',').map(s => s.trim()).filter(Boolean) : []);
    const catIds = filters.categoryIds || [];

    const rawSubSlugs = filters.subcategorySlugs || (filters.subcategorySlug ? filters.subcategorySlug.split(',').map(s => s.trim()).filter(Boolean) : []);
    const subIds = filters.subcategoryIds || [];

    const where: string[] = [];
    const values: unknown[] = [];
    const addValue = (value: unknown) => {
      values.push(value);
      return `$${values.length}`;
    };

    const priceMultiplier = filters.isAdmin ? 1 : normalizedPriceMultiplier(filters.priceMultiplier);
    let priceParam: string | null = null;
    const getPriceExpression = () => {
      if (priceMultiplier === 1) return 'p.selling_price';
      if (!priceParam) {
        priceParam = addValue(priceMultiplier);
      }
      return `ROUND(p.selling_price * ${priceParam}::numeric, 2)`;
    };

    if (rawCatSlugs.length > 0) {
      const lowerCatSlugs = rawCatSlugs.map(s => s.toLowerCase());
      const parameter = addValue(lowerCatSlugs);
      where.push(`EXISTS (SELECT 1 FROM public.product_categories pc JOIN public.categories c ON c.id = pc.category_id WHERE pc.product_id = p.id AND LOWER(c.slug) = ANY(${parameter}::text[]))`);
    }
    if (catIds.length > 0) {
      const parameter = addValue(catIds);
      where.push(`EXISTS (SELECT 1 FROM public.product_categories pc WHERE pc.product_id = p.id AND pc.category_id = ANY(${parameter}::uuid[]))`);
    }
    if (rawSubSlugs.length > 0) {
      const lowerSubSlugs = rawSubSlugs.map(s => s.toLowerCase());
      const parameter = addValue(lowerSubSlugs);
      where.push(`EXISTS (SELECT 1 FROM public.product_subcategories psc JOIN public.subcategories sc ON sc.id = psc.subcategory_id WHERE psc.product_id = p.id AND LOWER(sc.slug) = ANY(${parameter}::text[]))`);
    }
    if (subIds.length > 0) {
      const parameter = addValue(subIds);
      where.push(`EXISTS (SELECT 1 FROM public.product_subcategories psc WHERE psc.product_id = p.id AND psc.subcategory_id = ANY(${parameter}::uuid[]))`);
    }
    if (filters.sizes?.length) {
      const normalizedSizes = filters.sizes.map((s) => normalizeSizeKey(s)).filter(Boolean);
      if (normalizedSizes.length > 0) {
        const parameter = addValue(normalizedSizes);
        where.push(
          `EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = p.id AND UPPER(REGEXP_REPLACE(TRIM(pv.size_value), '\\s+', '', 'g')) = ANY(${parameter}::text[]))`
        );
      }
    }
    if (filters.colors?.length) {
      const normalizedColors = filters.colors.map((c) => c.trim().toLowerCase()).filter(Boolean);
      if (normalizedColors.length > 0) {
        const parameter = addValue(normalizedColors);
        where.push(
          `EXISTS (SELECT 1 FROM public.product_variants pv WHERE pv.product_id = p.id AND (LOWER(TRIM(pv.color_name)) = ANY(${parameter}::text[]) OR LOWER(TRIM(pv.color_hex)) = ANY(${parameter}::text[])))`
        );
      }
    }
    if (filters.inStock) {
      where.push('EXISTS (SELECT 1 FROM public.product_variants pv JOIN public.inventory i ON i.variant_id = pv.id WHERE pv.product_id = p.id AND i.quantity_available > 0)');
    }
    if (filters.excludeId) where.push(`p.id <> ${addValue(filters.excludeId)}`);
    if (filters.query) {
      const parameter = addValue(`%${filters.query}%`);
      where.push(`(p.name ILIKE ${parameter} OR p.full_description ILIKE ${parameter} OR p.brand ILIKE ${parameter})`);
    }
    if (filters.brand) where.push(`p.brand = ${addValue(filters.brand)}`);
    if (filters.minPrice !== undefined) where.push(`${getPriceExpression()} >= ${addValue(filters.minPrice)}`);
    if (filters.maxPrice !== undefined) where.push(`${getPriceExpression()} <= ${addValue(filters.maxPrice)}`);
    if (filters.isAdmin) {
      if (filters.status) where.push(`p.status = ${addValue(filters.status)}`);
    } else {
      where.push("p.status = 'PUBLISHED'");
      where.push('p.deleted_at IS NULL');
    }

    const sortKey = String(filters.sort || '');
    const sort = sortKey === 'price_asc' || sortKey === 'price-asc'
      ? `${getPriceExpression()} ASC`
      : sortKey === 'price_desc' || sortKey === 'price-desc'
        ? `${getPriceExpression()} DESC`
        : sortKey === 'best-selling' || sortKey === 'best_selling'
          ? `COALESCE((SELECT SUM(oi.quantity) FROM public.order_items oi JOIN public.orders o ON o.id = oi.order_id WHERE oi.product_id = p.id AND o.status NOT IN ('CANCELLED', 'REFUNDED')), 0) DESC, p.created_at DESC`
          : 'p.created_at DESC';
    const limitParam = addValue(limit);
    const offsetParam = addValue(offset);
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const baseSelect = filters.isAdmin
      ? this.productSelectSql().replace('SELECT p.*', 'SELECT p.*, COUNT(*) OVER() AS total_count')
      : this.productListSelectSql();
    const sql = `${baseSelect}
       ${whereClause}
       ORDER BY ${sort}, p.id ASC
       LIMIT ${limitParam} OFFSET ${offsetParam}`;

    return { sql, values };
  }

  async getProducts(filters: ProductQueryFilters): Promise<{ data: Product[]; total: number }> {
    const { sql, values } = this.buildProductsQuery(filters);
    const { rows } = await pool.query(sql, values);

    return {
      data: rows.map((raw) => this.mapRawToProduct(raw)),
      total: rows.length > 0 ? Number(rows[0].total_count) : 0,
    };
  }

  async getCategoryProducts(
    categorySlug: string,
    filters: ProductQueryFilters
  ): Promise<{ data: Product[]; total: number }> {
    return this.getProducts({ ...filters, categorySlug });
  }

  async getSubcategoryProducts(
    subcategorySlug: string,
    filters: ProductQueryFilters
  ): Promise<{ data: Product[]; total: number }> {
    return this.getProducts({ ...filters, subcategorySlug });
  }

  async getProductById(idOrSlug: string, isAdmin?: boolean): Promise<Product | null> {
    const clean = (idOrSlug || '').trim();
    if (!clean) return null;

    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean);
    let decoded = clean;
    try {
      decoded = decodeURIComponent(clean);
    } catch {
      // keep clean
    }

    const statusClause = isAdmin ? '' : " AND p.status = 'PUBLISHED' AND p.deleted_at IS NULL";

    let query: string;
    let params: any[];

    if (isUUID) {
      query = `${this.productSelectSql()} WHERE p.id = $1${statusClause} LIMIT 1`;
      params = [clean];
    } else {
      query = `${this.productSelectSql()} WHERE (p.slug = $1 OR LOWER(p.slug) = LOWER($1) OR p.slug = $2 OR LOWER(p.slug) = LOWER($2) OR LOWER(p.name) = LOWER($2))${statusClause} LIMIT 1`;
      params = [clean, decoded];
    }

    const { rows } = await pool.query(query, params);
    const data = rows[0];
    if (!data) return null;

    return this.mapRawToProduct(data);
  }

  async getFilters(categorySlug?: string, priceMultiplier = 1): Promise<ProductFiltersData> {
    const safeMultiplier = normalizedPriceMultiplier(priceMultiplier);
    const cacheKey = `${(categorySlug || 'all').toLowerCase()}:${safeMultiplier}`;
    const cached = this.filtersCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }

    const [{ rows: rawCats }, { rows: rawVariants }, { rows: priceData }, { rows: specRows }] = await Promise.all([
      pool.query(
        `SELECT c.*,
                COALESCE((
                  SELECT jsonb_agg(to_jsonb(s) ORDER BY s.sort_order ASC)
                  FROM public.subcategories s
                  WHERE s.category_id = c.id
                ), '[]'::jsonb) AS subcategories
         FROM public.categories c
         ORDER BY c.sort_order ASC`
      ),
      pool.query(
        `SELECT pv.size_value, pv.color_name, pv.color_hex
         FROM public.product_variants pv
         JOIN public.products p ON p.id = pv.product_id
         WHERE p.status = 'PUBLISHED' AND p.deleted_at IS NULL`
      ),
      pool.query(
        `SELECT MIN(ROUND(selling_price * $1::numeric, 2)) AS min_price,
                MAX(ROUND(selling_price * $1::numeric, 2)) AS max_price
         FROM public.products
         WHERE status = 'PUBLISHED' AND deleted_at IS NULL`,
        [safeMultiplier]
      ),
      pool.query(
        `SELECT kv.key, array_agg(DISTINCT kv.value ORDER BY kv.value) AS values
         FROM public.products p,
         LATERAL jsonb_each_text(COALESCE(p.specifications, '{}'::jsonb)) AS kv(key, value)
         WHERE p.status = 'PUBLISHED' AND p.deleted_at IS NULL AND kv.value <> ''
         GROUP BY kv.key
         ORDER BY kv.key`
      ),
    ]);

    const categories: Category[] = rawCats.map((c: any) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      sort_order: c.sort_order,
      image_url: c.image_url,
      subcategories: (c.subcategories || [])
        .sort((a: any, b: any) => a.sort_order - b.sort_order)
        .map((s: any) => ({
          id: s.id,
          categoryId: s.category_id,
          name: s.name,
          slug: s.slug,
          description: s.description,
          sort_order: s.sort_order,
        })),
    }));

    let allSubcategories: Subcategory[] = [];
    if (categorySlug) {
      const activeCat = categories.find(c => c.slug.toLowerCase() === categorySlug.toLowerCase());
      allSubcategories = activeCat?.subcategories || [];
    } else {
      allSubcategories = categories.flatMap(c => c.subcategories || []);
    }

    const sizeGroups = new Map<string, string[]>();
    const colorMap = new Map<string, { name: string; hex: string; count: number }>();

    rawVariants.forEach((v: any) => {
      if (v.size_value && typeof v.size_value === 'string' && v.size_value.trim()) {
        const key = normalizeSizeKey(v.size_value);
        const list = sizeGroups.get(key);
        if (list) {
          list.push(v.size_value.trim());
        } else {
          sizeGroups.set(key, [v.size_value.trim()]);
        }
      }
      if (v.color_name && typeof v.color_name === 'string' && v.color_name.trim()) {
        const trimmedName = v.color_name.trim();
        const hex = v.color_hex || '#000000';
        const key = trimmedName.toLowerCase();
        const existing = colorMap.get(key);
        if (existing) {
          existing.count += 1;
        } else {
          colorMap.set(key, { name: trimmedName, hex, count: 1 });
        }
      }
    });

    const sizes = Array.from(sizeGroups.entries())
      .map(([key, rawList]) => {
        const label = formatSizeLabel(rawList);
        return { value: key, label };
      })
      .sort((a, b) => compareSizes(a.label, b.label));
    const colors = Array.from(colorMap.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));

    let minPrice = 0;
    let maxPrice = 5000;
    if (priceData[0]?.min_price !== null) {
      minPrice = Math.floor(Number(priceData[0].min_price) || 0);
      maxPrice = Math.ceil(Number(priceData[0].max_price) || 5000);
    }

    const attributes = specRows.map((r: any) => ({
      code: r.key.toLowerCase().replace(/\s+/g, '_'),
      name: r.key,
      values: (r.values || []).map((v: string) => ({ value: v, label: v })),
    })).filter((a: any) => a.values.length > 0);

    const result: ProductFiltersData = {
      categories,
      subcategories: allSubcategories,
      sizes,
      colors,
      priceRange: { min: minPrice, max: maxPrice },
      attributes,
    };

    this.filtersCache.set(cacheKey, { data: result, expiresAt: Date.now() + this.FILTERS_TTL_MS });
    return result;
  }

  async getBrands() {
    const { rows: data } = await pool.query(
      "SELECT DISTINCT brand FROM public.products WHERE status = 'PUBLISHED' AND deleted_at IS NULL"
    );

    const brands = Array.from(new Set((data || []).map((p: any) => p.brand).filter(Boolean)));
    if (brands.length === 0) return [{ id: '1', name: 'Dclub' }];
    return brands.map((b, idx) => ({ id: String(idx + 1), name: b }));
  }

  private handleDatabaseError(error: any): never {
    if (error.code === '23505') {
      if (error.message?.includes('sku')) {
        throw new AppError({ message: 'A product or variant with this SKU already exists.', statusCode: 400, code: 'DUPLICATE_SKU' });
      }
      if (error.message?.includes('slug')) {
        throw new AppError({ message: 'A product with this Slug already exists.', statusCode: 400, code: 'DUPLICATE_SLUG' });
      }
    }
    if (error.code === '23503') {
      throw new AppError({ message: 'Foreign key reference violation: ' + error.message, statusCode: 400, code: 'FK_VIOLATION' });
    }
    throw new Error(error.message);
  }

  private async ensureUniqueSlug(desiredSlug: string, currentProductId?: string): Promise<string> {
    const raw = (desiredSlug || '')
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/[\s_-]+/g, '-')
      .slice(0, 200)
      .replace(/-+$/, '');
    const cleanSlug = raw || 'product';
    let candidate = cleanSlug;
    let counter = 1;

    while (true) {
      const query = currentProductId
        ? 'SELECT 1 FROM public.products WHERE slug = $1 AND id != $2 LIMIT 1'
        : 'SELECT 1 FROM public.products WHERE slug = $1 LIMIT 1';
      const params = currentProductId ? [candidate, currentProductId] : [candidate];
      const { rows } = await pool.query(query, params);
      if (rows.length === 0) {
        return candidate;
      }
      counter++;
      candidate = `${cleanSlug.slice(0, 190)}-${counter}`;
    }
  }

  async createProduct(payload: Partial<Product>): Promise<Product> {
    const rawSlug = payload.slug || payload.name?.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-') || 'product';
    const slug = await this.ensureUniqueSlug(rawSlug);
    const sku = payload.sku || 'SKU-' + Date.now();

    const insertData: Record<string, any> = {
      name: payload.name,
      slug,
      sku,
      brand: payload.brand || 'Dclub',
      short_description: payload.shortDescription || '',
      full_description: payload.fullDescription || '',
      product_story: payload.productStory || null,
      status: payload.status || 'PUBLISHED',
      mrp: payload.mrp || 0,
      selling_price: payload.sellingPrice || 0,
      discount_percentage: payload.discountPercentage || 0,
      gst: payload.gst || 0,
      features: payload.features || [],
      care_instructions: payload.careInstructions || [],
      promotional_banners: payload.promotionalBanners || [],
      specifications: payload.specifications || {},
    };

    const client = await pool.connect();
    let productId: string;
    try {
      await client.query('BEGIN');
      const productColumns = Object.keys(insertData);
      const jsonColumns = new Set(['features', 'care_instructions', 'promotional_banners', 'specifications']);
      const productValues = productColumns.map((column) =>
        jsonColumns.has(column) ? JSON.stringify(insertData[column]) : insertData[column]
      );
      const productPlaceholders = productValues.map((_, index) => `$${index + 1}`).join(', ');
      const { rows: createdProducts } = await client.query(
        `INSERT INTO public.products (${productColumns.join(', ')}) VALUES (${productPlaceholders}) RETURNING id`,
        productValues
      );
      productId = createdProducts[0].id;

    // Multi-Category assignment
    const categoryIds = Array.from(new Set([
      ...(payload.categoryIds || []),
      ...(payload.categoryId ? [payload.categoryId] : [])
    ])).filter(Boolean);

    if (categoryIds.length > 0) {
      const pcRows = categoryIds.map((catId, idx) => ({
        product_id: productId,
        category_id: catId,
        is_primary: idx === 0,
      }));
      for (const row of pcRows) {
        await client.query(
          'INSERT INTO public.product_categories (product_id, category_id, is_primary) VALUES ($1, $2, $3)',
          [row.product_id, row.category_id, row.is_primary]
        );
      }
    }

    // Multi-Subcategory assignment
    const subcategoryIds = Array.from(new Set([
      ...(payload.subcategoryIds || []),
      ...(payload.subcategoryId ? [payload.subcategoryId] : [])
    ])).filter(Boolean);

    if (subcategoryIds.length > 0) {
      const pscRows = subcategoryIds.map(subId => ({
        product_id: productId,
        subcategory_id: subId,
      }));
      for (const row of pscRows) {
        await client.query(
          'INSERT INTO public.product_subcategories (product_id, subcategory_id) VALUES ($1, $2)',
          [row.product_id, row.subcategory_id]
        );
      }
    }

    // Relational Variants & Inventory
    const rawVariants = payload.variants || [];
    if (rawVariants.length > 0) {
      for (let i = 0; i < rawVariants.length; i++) {
        const v = rawVariants[i];
        const vSku = v.sku || `${sku}-${i + 1}`;
        let colorName = v.colorName;
        let colorHex = v.colorHex;
        if (!colorName && v.colorValue) {
          const parts = v.colorValue.split('|');
          colorName = parts[0]?.trim();
          colorHex = parts[1]?.trim();
        }

        const { rows: insertedVariants } = await client.query(
          `INSERT INTO public.product_variants (
            product_id, sku, color_name, color_hex, size_value, price_override, media, sort_order
          ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8) RETURNING id`,
          [productId, vSku, colorName || null, colorHex || null, v.sizeValue || null,
            v.priceOverride != null ? v.priceOverride : null, JSON.stringify(v.media || []), i]
        );
        const qty = v.inventory?.quantityAvailable ?? 50;
        await client.query(
          `INSERT INTO public.inventory (variant_id, quantity_available)
           VALUES ($1, $2)`,
          [insertedVariants[0].id, qty]
        );
      }
    }

      await client.query('COMMIT');
    } catch (error: unknown) {
      await client.query('ROLLBACK').catch(() => undefined);
      this.handleDatabaseError(error);
    } finally {
      client.release();
    }

    const fullProduct = await this.getProductById(productId, true);
    return fullProduct!;
  }

  async updateProduct(id: string, payload: Partial<Product>): Promise<Product> {
    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (payload.name !== undefined) updates.name = payload.name;
    if (payload.slug !== undefined) {
      updates.slug = await this.ensureUniqueSlug(payload.slug, id);
    }
    if (payload.sku !== undefined) {
      const cleanSku = payload.sku.trim();
      const { rows: duplicateSku } = await pool.query(
        'SELECT 1 FROM public.products WHERE LOWER(sku) = LOWER($1) AND id != $2 LIMIT 1',
        [cleanSku, id]
      );
      if (duplicateSku.length > 0) {
        throw new AppError({ message: 'A product with this Base SKU already exists.', statusCode: 400, code: 'DUPLICATE_SKU' });
      }
      updates.sku = cleanSku;
    }
    if (payload.brand !== undefined) updates.brand = payload.brand;
    if (payload.shortDescription !== undefined) updates.short_description = payload.shortDescription;
    if (payload.fullDescription !== undefined) updates.full_description = payload.fullDescription;
    if (payload.productStory !== undefined) updates.product_story = payload.productStory;
    if (payload.status !== undefined) updates.status = payload.status;
    if (payload.mrp !== undefined) updates.mrp = payload.mrp;
    if (payload.sellingPrice !== undefined) updates.selling_price = payload.sellingPrice;
    if (payload.discountPercentage !== undefined) updates.discount_percentage = payload.discountPercentage;
    if (payload.gst !== undefined) updates.gst = payload.gst;
    if (payload.features !== undefined) updates.features = payload.features;
    if (payload.careInstructions !== undefined) updates.care_instructions = payload.careInstructions;
    if (payload.promotionalBanners !== undefined) updates.promotional_banners = payload.promotionalBanners;
    if (payload.specifications !== undefined) updates.specifications = payload.specifications;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const updateEntries = Object.entries(updates);
      const jsonColumns = new Set(['features', 'care_instructions', 'promotional_banners', 'specifications']);
      const updateValues = updateEntries.map(([column, value]) =>
        jsonColumns.has(column) ? JSON.stringify(value) : value
      );
      updateValues.push(id);
      const setClause = updateEntries.map(([column], index) => `${column} = $${index + 1}${jsonColumns.has(column) ? '::jsonb' : ''}`).join(', ');
      await client.query(`UPDATE public.products SET ${setClause} WHERE id = $${updateValues.length}`, updateValues);

    // Update categories if supplied
    if (payload.categoryIds !== undefined || payload.categoryId !== undefined) {
      const categoryIds = Array.from(new Set([
        ...(payload.categoryIds || []),
        ...(payload.categoryId ? [payload.categoryId] : [])
      ])).filter(Boolean);

      await client.query('DELETE FROM public.product_categories WHERE product_id = $1', [id]);
      if (categoryIds.length > 0) {
        const pcRows = categoryIds.map((catId, idx) => ({
          product_id: id,
          category_id: catId,
          is_primary: idx === 0,
        }));
        for (const row of pcRows) {
          await client.query(
            'INSERT INTO public.product_categories (product_id, category_id, is_primary) VALUES ($1, $2, $3)',
            [row.product_id, row.category_id, row.is_primary]
          );
        }
      }
    }

    // Update subcategories if supplied
    if (payload.subcategoryIds !== undefined || payload.subcategoryId !== undefined) {
      const subcategoryIds = Array.from(new Set([
        ...(payload.subcategoryIds || []),
        ...(payload.subcategoryId ? [payload.subcategoryId] : [])
      ])).filter(Boolean);

      await client.query('DELETE FROM public.product_subcategories WHERE product_id = $1', [id]);
      if (subcategoryIds.length > 0) {
        const pscRows = subcategoryIds.map(subId => ({
          product_id: id,
          subcategory_id: subId,
        }));
        for (const row of pscRows) {
          await client.query(
            'INSERT INTO public.product_subcategories (product_id, subcategory_id) VALUES ($1, $2)',
            [row.product_id, row.subcategory_id]
          );
        }
      }
    }

    // Update variants if supplied
    if (payload.variants && payload.variants.length > 0) {
      const { rows: currentVariants } = await client.query(
        'SELECT id, sku FROM public.product_variants WHERE product_id = $1',
        [id]
      );
      const existingById = new Map<string, any>(currentVariants.map(v => [v.id, v]));
      const existingBySku = new Map<string, any>(currentVariants.map(v => [v.sku, v]));
      const processedVariantIds = new Set<string>();

      for (let i = 0; i < payload.variants.length; i++) {
        const v = payload.variants[i];
        const vSku = v.sku || `${payload.sku || 'SKU'}-${i + 1}`;
        let colorName = v.colorName;
        let colorHex = v.colorHex;
        if (!colorName && v.colorValue) {
          const parts = v.colorValue.split('|');
          colorName = parts[0]?.trim();
          colorHex = parts[1]?.trim();
        }

        const matched = (v.id && existingById.get(v.id)) || existingBySku.get(vSku);

        if (matched) {
          const variantId = matched.id;
          processedVariantIds.add(variantId);
          await client.query(
            `UPDATE public.product_variants SET
              sku = $1,
              color_name = $2,
              color_hex = $3,
              size_value = $4,
              price_override = $5,
              media = $6::jsonb,
              sort_order = $7,
              updated_at = NOW()
            WHERE id = $8`,
            [
              vSku,
              colorName || null,
              colorHex || null,
              v.sizeValue || null,
              v.priceOverride != null ? v.priceOverride : null,
              JSON.stringify(v.media || []),
              v.sortOrder ?? i,
              variantId,
            ]
          );

          if (v.inventory?.quantityAvailable !== undefined) {
            const qty = Number(v.inventory.quantityAvailable);
            const { rowCount } = await client.query(
              `UPDATE public.inventory SET
                quantity_available = $1,
                updated_at = NOW()
              WHERE variant_id = $2`,
              [qty, variantId]
            );
            if (rowCount === 0) {
              await client.query(
                `INSERT INTO public.inventory (variant_id, quantity_available)
                 VALUES ($1, $2)`,
                [variantId, qty]
              );
            }
          }
        } else {
          const { rows: insertedVariants } = await client.query(
            `INSERT INTO public.product_variants (
              product_id, sku, color_name, color_hex, size_value, price_override, media, sort_order
            ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8) RETURNING id`,
            [
              id,
              vSku,
              colorName || null,
              colorHex || null,
              v.sizeValue || null,
              v.priceOverride != null ? v.priceOverride : null,
              JSON.stringify(v.media || []),
              v.sortOrder ?? i,
            ]
          );
          const newVariantId = insertedVariants[0].id;
          processedVariantIds.add(newVariantId);

          const qty = Number(v.inventory?.quantityAvailable ?? 50);
          await client.query(
            `INSERT INTO public.inventory (variant_id, quantity_available)
             VALUES ($1, $2)`,
            [newVariantId, qty]
          );
        }
      }

      for (const cur of currentVariants) {
        if (!processedVariantIds.has(cur.id)) {
          await client.query('DELETE FROM public.inventory WHERE variant_id = $1', [cur.id]);
          await client.query('DELETE FROM public.product_variants WHERE id = $1', [cur.id]);
        }
      }
    }

      await client.query('COMMIT');
    } catch (error: unknown) {
      await client.query('ROLLBACK').catch(() => undefined);
      this.handleDatabaseError(error);
    } finally {
      client.release();
    }

    const updated = await this.getProductById(id, true);
    return updated!;
  }

  async archiveProduct(id: string): Promise<void> {
    const now = new Date().toISOString();
    await pool.query("UPDATE public.products SET status = 'ARCHIVED', deleted_at = $1 WHERE id = $2", [now, id]);
  }

  async bulkUpdateStatus(productIds: string[], status: ProductStatus): Promise<void> {
    const now = new Date().toISOString();
    await pool.query('UPDATE public.products SET status = $1, updated_at = $2 WHERE id = ANY($3::uuid[])', [status, now, productIds]);
  }

  async bulkDelete(productIds: string[]): Promise<void> {
    await pool.query('DELETE FROM public.products WHERE id = ANY($1::uuid[])', [productIds]);
  }

  async uploadImage(productId: string, file: Buffer, filename: string, mimeType: string, type?: string, colorName?: string): Promise<string> {
    const rawExt = path.extname(filename).toLowerCase();
    const ext = rawExt.replace(/[^a-z0-9.]/g, '') || '.jpg';
    const baseName = path.basename(filename, rawExt).toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/-+/g, '-');
    const cleanFilename = `${baseName || 'image'}-${randomUUID()}${ext}`;

    const cleanColor = colorName ? colorName.replace(/[^a-zA-Z0-9_-]/g, '') : 'default';
    const filePath = type === 'variant'
      ? `products/${productId}/variants/${cleanColor}/${cleanFilename}`
      : type?.startsWith('banner_')
        ? `products/${productId}/banners/${cleanFilename}`
        : `products/${productId}/${cleanFilename}`;

    const result = await uploadToStorage(filePath, file, 'product-media');
    return result.url;
  }
}
