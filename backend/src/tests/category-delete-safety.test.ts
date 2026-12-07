import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { buildApp } from '../index';
import { config } from '../config/env';
import { pool } from '../infrastructure/database';

test('Category Delete Safety, Validation, and Force Cleanup Suite', async (t) => {
  const app = await buildApp();

  const { rows: adminRows } = await pool.query(
    "SELECT id, email FROM public.admins WHERE status = 'ACTIVE' LIMIT 1"
  );
  assert.ok(adminRows.length > 0, 'Expected at least one ACTIVE admin in database for integration test');

  const adminToken = jwt.sign(
    { sub: adminRows[0].id, email: adminRows[0].email },
    config.JWT_SECRET,
    { expiresIn: '15m' }
  );

  const emptyCategoryId = randomUUID();
  const occupiedCategoryId = randomUUID();
  const occupiedSubcategoryId = randomUUID();
  const productId = randomUUID();
  const suffix = Date.now();

  try {
    // Seed an empty test category, an occupied test category with 1 subcategory, and 1 product
    await pool.query(
      `INSERT INTO public.categories (id, name, slug, sort_order)
       VALUES ($1, $2, $3, 998), ($4, $5, $6, 999)`,
      [
        emptyCategoryId,
        `Test Empty Cat ${suffix}`,
        `test-empty-cat-${suffix}`,
        occupiedCategoryId,
        `Test Occupied Cat ${suffix}`,
        `test-occupied-cat-${suffix}`,
      ]
    );

    await pool.query(
      `INSERT INTO public.subcategories (id, category_id, name, slug, sort_order)
       VALUES ($1, $2, $3, $4, 0)`,
      [
        occupiedSubcategoryId,
        occupiedCategoryId,
        `Test Sub ${suffix}`,
        `test-sub-${suffix}`,
      ]
    );

    await pool.query(
      `INSERT INTO public.products (id, name, slug, sku, status, mrp, selling_price)
       VALUES ($1, $2, $3, $4, 'DRAFT', 999, 799)`,
      [
        productId,
        `Test Cat Delete Product ${suffix}`,
        `test-cat-delete-prod-${suffix}`,
        `SKU-CATDEL-${suffix}`,
      ]
    );

    await pool.query(
      `INSERT INTO public.product_categories (product_id, category_id, is_primary) VALUES ($1, $2, true)`,
      [productId, occupiedCategoryId]
    );
    await pool.query(
      `INSERT INTO public.product_subcategories (product_id, subcategory_id) VALUES ($1, $2)`,
      [productId, occupiedSubcategoryId]
    );

    await t.test('1. Rejects unauthenticated DELETE with 401', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/api/v1/categories/${emptyCategoryId}`,
      });
      assert.equal(res.statusCode, 401);
    });

    await t.test('2. Rejects invalid UUID with 400', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: '/api/v1/categories/not-a-valid-uuid',
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(res.statusCode, 400);
    });

    await t.test('3. Returns 404 when deleting non-existent category UUID', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/api/v1/categories/${randomUUID()}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(res.statusCode, 404);
      const body = res.json();
      assert.equal(body.error?.code, 'NOT_FOUND');
    });

    await t.test('4. Deletes empty category cleanly without force flag', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/api/v1/categories/${emptyCategoryId}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(res.statusCode, 204);

      const check = await pool.query('SELECT id FROM public.categories WHERE id = $1', [emptyCategoryId]);
      assert.equal(check.rowCount, 0);
    });

    await t.test('5. Lists accurate productCount on GET /api/v1/categories', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/categories',
      });
      assert.equal(res.statusCode, 200);
      const body = res.json();
      const found = (body.data || []).find((c: any) => c.id === occupiedCategoryId);
      assert.ok(found, 'Occupied category should be present in list');
      assert.equal(found.productCount, 1);
      assert.equal(found.subcategories.length, 1);
      assert.equal(found.subcategories[0].productCount, 1);
    });

    await t.test('6. Blocks unforced delete with 409 CATEGORY_IN_USE and accurate counts', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/api/v1/categories/${occupiedCategoryId}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(res.statusCode, 409);
      const body = res.json();
      assert.equal(body.error?.code, 'CATEGORY_IN_USE');
      assert.equal(body.error?.details?.subcategoryCount, 1);
      assert.equal(body.error?.details?.productCount, 1);
      assert.equal(body.error?.details?.orphanedProductCount, 1);

      const check = await pool.query('SELECT id FROM public.categories WHERE id = $1', [occupiedCategoryId]);
      assert.equal(check.rowCount, 1);
    });

    await t.test('7. Force delete removes category and links while preserving products', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/api/v1/categories/${occupiedCategoryId}?force=true`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(res.statusCode, 204);

      const [catCheck, subCheck, pcCheck, psCheck, prodCheck] = await Promise.all([
        pool.query('SELECT id FROM public.categories WHERE id = $1', [occupiedCategoryId]),
        pool.query('SELECT id FROM public.subcategories WHERE id = $1', [occupiedSubcategoryId]),
        pool.query('SELECT 1 FROM public.product_categories WHERE category_id = $1', [occupiedCategoryId]),
        pool.query('SELECT 1 FROM public.product_subcategories WHERE subcategory_id = $1', [occupiedSubcategoryId]),
        pool.query('SELECT id FROM public.products WHERE id = $1', [productId]),
      ]);

      assert.equal(catCheck.rowCount, 0);
      assert.equal(subCheck.rowCount, 0);
      assert.equal(pcCheck.rowCount, 0);
      assert.equal(psCheck.rowCount, 0);
      assert.equal(prodCheck.rowCount, 1, 'Product itself must not be deleted');
    });

    await t.test('8. Returns 404 when deleting non-existent subcategory UUID', async () => {
      const res = await app.inject({
        method: 'DELETE',
        url: `/api/v1/categories/subcategories/${randomUUID()}`,
        headers: { authorization: `Bearer ${adminToken}` },
      });
      assert.equal(res.statusCode, 404);
    });
  } finally {
    await pool.query('DELETE FROM public.product_subcategories WHERE product_id = $1', [productId]);
    await pool.query('DELETE FROM public.product_categories WHERE product_id = $1', [productId]);
    await pool.query('DELETE FROM public.products WHERE id = $1', [productId]);
    await pool.query('DELETE FROM public.subcategories WHERE category_id IN ($1, $2)', [emptyCategoryId, occupiedCategoryId]);
    await pool.query('DELETE FROM public.categories WHERE id IN ($1, $2)', [emptyCategoryId, occupiedCategoryId]);
    await app.close();
  }
});

after(async () => {
  await pool.end();
});
