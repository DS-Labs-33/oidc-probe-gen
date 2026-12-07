import { pool } from '../../infrastructure/database';
import { Product, ToggleWishlistResponseDto } from '@dclub/types';
import { AppError } from '../../errors/AppError';
import { logger } from '../../logger';

export class WishlistService {
  /**
   * Populate full Product objects for an array of product IDs
   */
  async populateProducts(productIds: string[]): Promise<Product[]> {
    if (!productIds || productIds.length === 0) {
      return [];
    }

    let products;
    try {
      const result = await pool.query(
        `SELECT p.id, p.name, p.slug, p.sku, p.short_description, p.status, p.brand,
                p.mrp, p.selling_price, p.discount_percentage, p.gst,
                p.promotional_banners, p.created_at, p.updated_at,
                COALESCE((
                  SELECT pc.category_id
                  FROM public.product_categories pc
                  WHERE pc.product_id = p.id
                  ORDER BY pc.is_primary DESC
                  LIMIT 1
                ), NULL) AS category_id,
                COALESCE((
                  SELECT jsonb_agg(jsonb_build_object('slug', c.slug))
                  FROM public.product_categories pc
                  JOIN public.categories c ON c.id = pc.category_id
                  WHERE pc.product_id = p.id
                ), '[]'::jsonb) AS categories,
                COALESCE((
                  SELECT jsonb_agg(to_jsonb(pv))
                  FROM public.product_variants pv
                  WHERE pv.product_id = p.id
                ), '[]'::jsonb) AS variants
         FROM public.products p
         WHERE p.id = ANY($1::uuid[])`,
        [productIds]
      );
      products = result.rows;
    } catch (error) {
      logger.error({ error, productIds }, 'Failed to populate wishlist products');
      return [];
    }

    return products.map((raw: any) => ({
      id: raw.id,
      brand: raw.brand,
      slug: raw.slug,
      name: raw.name,
      sku: raw.sku,
      shortDescription: raw.short_description,
      categoryId: raw.category_id,
      mrp: raw.mrp,
      sellingPrice: raw.selling_price,
      discountPercentage: raw.discount_percentage,
      gst: raw.gst,
      status: raw.status,
      variants: raw.variants || [],
      categories: raw.categories ? (Array.isArray(raw.categories) ? raw.categories : [raw.categories]) : [],
      createdAt: raw.created_at,
      updatedAt: raw.updated_at,
    }));
  }

  /**
   * Get all wishlisted products for a user from public.wishlists table
   */
  async getWishlist(userId: string): Promise<Product[]> {
    const { rows } = await pool.query(
      'SELECT product_id FROM public.wishlists WHERE user_id = $1 ORDER BY created_at DESC',
      [userId]
    );

    if (!rows || rows.length === 0) {
      return [];
    }

    const productIds = rows.map((r: any) => r.product_id);
    return this.populateProducts(productIds);
  }

  /**
   * Toggle product in/out of customer wishlist in public.wishlists table
   */
  async toggleWishlist(userId: string, productId: string): Promise<ToggleWishlistResponseDto> {
    const { rows: existing } = await pool.query(
      'SELECT id FROM public.wishlists WHERE user_id = $1 AND product_id = $2 LIMIT 1',
      [userId, productId]
    );

    if (existing.length > 0) {
      await pool.query(
        'DELETE FROM public.wishlists WHERE user_id = $1 AND product_id = $2',
        [userId, productId]
      );
      return { inWishlist: false, productId };
    }

    // Verify product exists
    const { rows: prod } = await pool.query('SELECT id FROM public.products WHERE id = $1 LIMIT 1', [productId]);
    if (!prod.length) {
      throw new AppError({ message: 'Product not found', statusCode: 404, code: 'PRODUCT_NOT_FOUND' });
    }

    await pool.query(
      `INSERT INTO public.wishlists (user_id, product_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, product_id) DO NOTHING`,
      [userId, productId]
    );

    return { inWishlist: true, productId };
  }

  /**
   * Add product to customer wishlist
   */
  async addItem(userId: string, productId: string): Promise<ToggleWishlistResponseDto> {
    const { rows: prod } = await pool.query('SELECT id FROM public.products WHERE id = $1 LIMIT 1', [productId]);
    if (!prod.length) {
      throw new AppError({ message: 'Product not found', statusCode: 404, code: 'PRODUCT_NOT_FOUND' });
    }

    await pool.query(
      `INSERT INTO public.wishlists (user_id, product_id)
       VALUES ($1, $2)
       ON CONFLICT (user_id, product_id) DO NOTHING`,
      [userId, productId]
    );

    return { inWishlist: true, productId };
  }

  /**
   * Remove product from customer wishlist
   */
  async removeItem(userId: string, productId: string): Promise<ToggleWishlistResponseDto> {
    await pool.query(
      'DELETE FROM public.wishlists WHERE user_id = $1 AND product_id = $2',
      [userId, productId]
    );

    return { inWishlist: false, productId };
  }

  /**
   * Merge guest wishlist product IDs into customer's public.wishlists table
   */
  async mergeWishlist(userId: string, productIds: string[]): Promise<Product[]> {
    if (productIds && productIds.length > 0) {
      for (const pid of productIds) {
        const { rows: prod } = await pool.query('SELECT id FROM public.products WHERE id = $1 LIMIT 1', [pid]);
        if (prod.length > 0) {
          await pool.query(
            `INSERT INTO public.wishlists (user_id, product_id)
             VALUES ($1, $2)
             ON CONFLICT (user_id, product_id) DO NOTHING`,
            [userId, pid]
          );
        }
      }
    }

    return this.getWishlist(userId);
  }
}

export const wishlistService = new WishlistService();
