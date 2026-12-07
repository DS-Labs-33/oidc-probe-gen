import { pool } from '../../infrastructure/database';
import { Category, Subcategory } from '@dclub/types';
import { AppError } from '../../errors/AppError';

export class CategoryRepository {
  private categoriesCache: { data: Category[]; expiresAt: number } | null = null;
  private readonly CACHE_TTL_MS = 60 * 1000;

  invalidateCache(): void {
    this.categoriesCache = null;
  }

  async listCategories(): Promise<Category[]> {
    if (this.categoriesCache && this.categoriesCache.expiresAt > Date.now()) {
      return this.categoriesCache.data;
    }

    const [{ rows: categories }, { rows: subcategories }, { rows: catCounts }, { rows: subCounts }] = await Promise.all([
      pool.query('SELECT * FROM public.categories ORDER BY sort_order ASC'),
      pool.query('SELECT * FROM public.subcategories ORDER BY sort_order ASC'),
      pool.query(
        `SELECT pc.category_id, COUNT(*)::int AS count
         FROM public.product_categories pc
         JOIN public.products p ON p.id = pc.product_id AND p.deleted_at IS NULL
         GROUP BY pc.category_id`
      ),
      pool.query(
        `SELECT ps.subcategory_id, COUNT(*)::int AS count
         FROM public.product_subcategories ps
         JOIN public.products p ON p.id = ps.product_id AND p.deleted_at IS NULL
         GROUP BY ps.subcategory_id`
      ),
    ]);

    const catCountMap = new Map<string, number>();
    for (const row of catCounts || []) {
      catCountMap.set(row.category_id, Number(row.count) || 0);
    }

    const subCountMap = new Map<string, number>();
    for (const row of subCounts || []) {
      subCountMap.set(row.subcategory_id, Number(row.count) || 0);
    }

    const subMap = new Map<string, Subcategory[]>();
    for (const sub of (subcategories || [])) {
      const list = subMap.get(sub.category_id) || [];
      list.push({
        id: sub.id,
        categoryId: sub.category_id,
        name: sub.name,
        slug: sub.slug,
        description: sub.description,
        sort_order: sub.sort_order,
        productCount: subCountMap.get(sub.id) ?? 0,
        created_at: sub.created_at,
        updated_at: sub.updated_at,
      });
      subMap.set(sub.category_id, list);
    }

    const result = (categories || []).map((cat: any) => ({
      id: cat.id,
      name: cat.name,
      slug: cat.slug,
      description: cat.description,
      sort_order: cat.sort_order,
      image_url: cat.image_url,
      productCount: catCountMap.get(cat.id) ?? 0,
      subcategories: subMap.get(cat.id) || [],
      created_at: cat.created_at,
      updated_at: cat.updated_at,
    }));

    this.categoriesCache = { data: result, expiresAt: Date.now() + this.CACHE_TTL_MS };
    return result;
  }

  async getNavigation(): Promise<Category[]> {
    return this.listCategories();
  }

  async getCategoryByIdOrSlug(idOrSlug: string): Promise<Category | null> {
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const column = isUUID ? 'id' : 'slug';
    const value = isUUID ? idOrSlug : decodeURIComponent(idOrSlug);
    const { rows } = await pool.query(`SELECT * FROM public.categories WHERE ${column} = $1 LIMIT 1`, [value]);
    const data = rows[0];
    if (!data) return null;

    const [{ rows: subcategories }, { rows: countRows }] = await Promise.all([
      pool.query(
        'SELECT * FROM public.subcategories WHERE category_id = $1 ORDER BY sort_order ASC',
        [data.id]
      ),
      pool.query(
        `SELECT COUNT(*)::int AS count
         FROM public.product_categories pc
         JOIN public.products p ON p.id = pc.product_id AND p.deleted_at IS NULL
         WHERE pc.category_id = $1`,
        [data.id]
      ),
    ]);

    return {
      id: data.id,
      name: data.name,
      slug: data.slug,
      description: data.description,
      sort_order: data.sort_order,
      image_url: data.image_url,
      productCount: Number(countRows[0]?.count) || 0,
      subcategories: (subcategories || []).map((sub: any) => ({
        id: sub.id,
        categoryId: sub.category_id,
        name: sub.name,
        slug: sub.slug,
        description: sub.description,
        sort_order: sub.sort_order,
        created_at: sub.created_at,
        updated_at: sub.updated_at,
      })),
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  }

  async createCategory(payload: any): Promise<Category> {
    const slug = payload.slug || payload.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

    let data;
    try {
      const result = await pool.query(
        `INSERT INTO public.categories (
          name, slug, description, sort_order, image_url
        ) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [
          payload.name,
          slug,
          payload.description,
          payload.sort_order ?? 0,
          payload.image_url ?? null,
        ]
      );
      data = result.rows[0];
    } catch (error) {
      const databaseError = error as { code?: string; message?: string };
      if (databaseError.code === '23505') {
        throw new AppError({ message: 'A category with this slug already exists', statusCode: 400, code: 'DUPLICATE_SLUG' });
      }
      throw new Error(databaseError.message || 'Failed to create category');
    }

    return {
      ...data,
      subcategories: [],
    };
  }

  async updateCategory(id: string, payload: any): Promise<Category> {
    const updates: Record<string, any> = {};
    if (payload.name !== undefined) updates.name = payload.name;
    if (payload.slug !== undefined) updates.slug = payload.slug;
    if (payload.description !== undefined) updates.description = payload.description;
    if (payload.sort_order !== undefined) updates.sort_order = payload.sort_order;
    if (payload.image_url !== undefined) updates.image_url = payload.image_url;
    updates.updated_at = new Date().toISOString();

    const entries = Object.entries(updates);
    const values = entries.map(([, value]) => value);
    values.push(id);
    const setClause = entries.map(([column], index) => `${column} = $${index + 1}`).join(', ');
    try {
      const result = await pool.query(`UPDATE public.categories SET ${setClause} WHERE id = $${values.length}`, values);
      if (result.rowCount === 0) {
        throw new AppError({ message: 'Category not found', statusCode: 404, code: 'NOT_FOUND' });
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      const databaseError = error as { code?: string; message?: string };
      if (databaseError.code === '23505') {
        throw new AppError({ message: 'A category with this slug already exists', statusCode: 400, code: 'DUPLICATE_SLUG' });
      }
      throw new Error(databaseError.message || 'Failed to update category');
    }

    const updated = await this.getCategoryByIdOrSlug(id);
    if (!updated) {
      throw new AppError({ message: 'Category not found', statusCode: 404, code: 'NOT_FOUND' });
    }
    return updated;
  }

  async deleteCategory(id: string, options: { force?: boolean } = {}): Promise<void> {
    const force = Boolean(options.force);
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const { rows: existingRows } = await client.query(
        'SELECT id, name, slug FROM public.categories WHERE id = $1 FOR UPDATE',
        [id]
      );
      const category = existingRows[0];
      if (!category) {
        throw new AppError({ message: 'Category not found', statusCode: 404, code: 'NOT_FOUND' });
      }

      const { rows: usageRows } = await client.query(
        `SELECT
           (SELECT COUNT(*)::int FROM public.subcategories WHERE category_id = $1) AS subcategory_count,
           (SELECT COUNT(*)::int
            FROM public.product_categories pc
            JOIN public.products p ON p.id = pc.product_id AND p.deleted_at IS NULL
            WHERE pc.category_id = $1) AS product_count,
           (SELECT COUNT(*)::int
            FROM public.product_categories pc
            JOIN public.products p ON p.id = pc.product_id AND p.deleted_at IS NULL
            WHERE pc.category_id = $1
              AND NOT EXISTS (
                SELECT 1 FROM public.product_categories other
                WHERE other.product_id = pc.product_id AND other.category_id <> $1
              )) AS orphaned_product_count`,
        [id]
      );

      const subcategoryCount = Number(usageRows[0]?.subcategory_count) || 0;
      const productCount = Number(usageRows[0]?.product_count) || 0;
      const orphanedProductCount = Number(usageRows[0]?.orphaned_product_count) || 0;

      if ((subcategoryCount > 0 || productCount > 0) && !force) {
        throw new AppError({
          message: `Category "${category.name}" has ${subcategoryCount} subcategories and ${productCount} linked products. Confirm force deletion to proceed.`,
          statusCode: 409,
          code: 'CATEGORY_IN_USE',
          details: {
            categoryId: category.id,
            categoryName: category.name,
            subcategoryCount,
            productCount,
            orphanedProductCount,
          },
        });
      }

      // Clean join references explicitly inside the transaction before deleting the category
      await client.query(
        `DELETE FROM public.product_subcategories
         WHERE subcategory_id IN (SELECT id FROM public.subcategories WHERE category_id = $1)`,
        [id]
      );
      await client.query('DELETE FROM public.product_categories WHERE category_id = $1', [id]);
      await client.query('DELETE FROM public.subcategories WHERE category_id = $1', [id]);
      await client.query('DELETE FROM public.categories WHERE id = $1', [id]);

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  async reorderCategories(updates: { id: string; sort_order: number }[]): Promise<void> {
    if (!updates.length) return;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const now = new Date().toISOString();
      for (const update of updates) {
        await client.query(
          'UPDATE public.categories SET sort_order = $1, updated_at = $2 WHERE id = $3',
          [update.sort_order, now, update.id]
        );
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw new Error(`Failed to reorder categories: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      client.release();
    }
  }

  async listSubcategories(categoryId?: string): Promise<Subcategory[]> {
    const { rows: data } = categoryId
      ? await pool.query('SELECT * FROM public.subcategories WHERE category_id = $1 ORDER BY sort_order ASC', [categoryId])
      : await pool.query('SELECT * FROM public.subcategories ORDER BY sort_order ASC');

    return (data || []).map((s: any) => ({
      id: s.id,
      categoryId: s.category_id,
      name: s.name,
      slug: s.slug,
      description: s.description,
      sort_order: s.sort_order,
      created_at: s.created_at,
      updated_at: s.updated_at,
    }));
  }

  async getSubcategoriesByCategory(categorySlugOrId: string): Promise<Subcategory[]> {
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(categorySlugOrId);
    let catId = categorySlugOrId;

    if (!isUUID) {
      const { rows } = await pool.query(
        'SELECT id FROM public.categories WHERE slug = $1 LIMIT 1',
        [decodeURIComponent(categorySlugOrId)]
      );
      const cat = rows[0];
      if (!cat) return [];
      catId = cat.id;
    }

    return this.listSubcategories(catId);
  }

  async getSubcategoryByIdOrSlug(idOrSlug: string): Promise<Subcategory | null> {
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);
    const column = isUUID ? 'id' : 'slug';
    const value = isUUID ? idOrSlug : decodeURIComponent(idOrSlug);
    const { rows } = await pool.query(`SELECT * FROM public.subcategories WHERE ${column} = $1 LIMIT 1`, [value]);
    const data = rows[0];
    if (!data) return null;

    return {
      id: data.id,
      categoryId: data.category_id,
      name: data.name,
      slug: data.slug,
      description: data.description,
      sort_order: data.sort_order,
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  }

  async createSubcategory(payload: any): Promise<Subcategory> {
    const slug = payload.slug || payload.name?.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

    let data;
    try {
      const result = await pool.query(
        `INSERT INTO public.subcategories (category_id, name, slug, description, sort_order)
         VALUES ($1, $2, $3, $4, $5) RETURNING *`,
        [payload.categoryId, payload.name, slug, payload.description, payload.sort_order ?? 0]
      );
      data = result.rows[0];
    } catch (error) {
      const databaseError = error as { code?: string; message?: string };
      if (databaseError.code === '23505') {
        throw new AppError({ message: 'A subcategory with this slug already exists', statusCode: 400, code: 'DUPLICATE_SLUG' });
      }
      throw new Error(databaseError.message || 'Failed to create subcategory');
    }

    return {
      id: data.id,
      categoryId: data.category_id,
      name: data.name,
      slug: data.slug,
      description: data.description,
      sort_order: data.sort_order,
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  }

  async updateSubcategory(id: string, payload: any): Promise<Subcategory> {
    const updates: Record<string, any> = {};
    if (payload.categoryId !== undefined) updates.category_id = payload.categoryId;
    if (payload.name !== undefined) updates.name = payload.name;
    if (payload.slug !== undefined) updates.slug = payload.slug;
    if (payload.description !== undefined) updates.description = payload.description;
    if (payload.sort_order !== undefined) updates.sort_order = payload.sort_order;
    updates.updated_at = new Date().toISOString();

    const entries = Object.entries(updates);
    const values = entries.map(([, value]) => value);
    values.push(id);
    const setClause = entries.map(([column], index) => `${column} = $${index + 1}`).join(', ');
    let data;
    try {
      const result = await pool.query(
        `UPDATE public.subcategories SET ${setClause} WHERE id = $${values.length} RETURNING *`,
        values
      );
      data = result.rows[0];
      if (!data) {
        throw new AppError({ message: 'Subcategory not found', statusCode: 404, code: 'NOT_FOUND' });
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      const databaseError = error as { code?: string; message?: string };
      if (databaseError.code === '23505') {
        throw new AppError({ message: 'A subcategory with this slug already exists', statusCode: 400, code: 'DUPLICATE_SLUG' });
      }
      throw new Error(databaseError.message || 'Failed to update subcategory');
    }

    return {
      id: data.id,
      categoryId: data.category_id,
      name: data.name,
      slug: data.slug,
      description: data.description,
      sort_order: data.sort_order,
      created_at: data.created_at,
      updated_at: data.updated_at,
    };
  }

  async deleteSubcategory(id: string): Promise<void> {
    const result = await pool.query('DELETE FROM public.subcategories WHERE id = $1', [id]);
    if (result.rowCount === 0) {
      throw new AppError({ message: 'Subcategory not found', statusCode: 404, code: 'NOT_FOUND' });
    }
  }

  async reorderSubcategories(updates: { id: string; sort_order: number }[]): Promise<void> {
    try {
      await Promise.all(updates.map((update) =>
        pool.query('UPDATE public.subcategories SET sort_order = $1, updated_at = $2 WHERE id = $3', [update.sort_order, new Date().toISOString(), update.id])
      ));
    } catch (error) {
      throw new Error(`Failed to reorder subcategories: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}
