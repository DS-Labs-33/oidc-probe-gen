import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import jwt from 'jsonwebtoken';
import { buildApp } from '../index';
import { config } from '../config/env';
import { pool } from '../infrastructure/database';

test('Home Banners CRUD, Auth, Reorder & Public Endpoint Suite', async (t) => {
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

  const createdIds: string[] = [];

  after(async () => {
    if (createdIds.length > 0) {
      await pool.query('DELETE FROM public.home_banners WHERE id = ANY($1::uuid[])', [createdIds]);
    }
    await app.close();
  });

  await t.test('1. Rejects unauthenticated admin mutations with 401', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/home-banners',
      payload: {
        desktop_image_url: '/media/site-assets/home-banners/test-desktop.jpg',
        link_url: '/shop',
      },
    });
    assert.equal(res.statusCode, 401);
  });

  await t.test('2. Rejects unsafe link_url or empty images with 400', async () => {
    const badLink = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/home-banners',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        desktop_image_url: '/media/site-assets/home-banners/test.jpg',
        link_url: 'javascript:alert(1)',
      },
    });
    assert.equal(badLink.statusCode, 400);

    const noImages = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/home-banners',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        link_url: '/shop',
      },
    });
    assert.equal(noImages.statusCode, 400);
  });

  await t.test('3. Creates, lists, updates, reorders, and deletes home banners', async () => {
    const create1 = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/home-banners',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        desktop_image_url: '/media/site-assets/home-banners/test-1-desktop.jpg',
        mobile_image_url: '/media/site-assets/home-banners/test-1-mobile.jpg',
        link_url: '/shop?category=bras',
        alt_text: 'Test Banner 1',
        sort_order: 900,
        is_active: true,
      },
    });
    assert.equal(create1.statusCode, 201);
    const id1 = create1.json().data.id as string;
    createdIds.push(id1);

    const create2 = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/home-banners',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        desktop_image_url: '/media/site-assets/home-banners/test-2-desktop.jpg',
        link_url: '/about',
        alt_text: 'Test Banner 2',
        sort_order: 901,
        is_active: false,
      },
    });
    assert.equal(create2.statusCode, 201);
    const id2 = create2.json().data.id as string;
    createdIds.push(id2);

    const publicRes = await app.inject({
      method: 'GET',
      url: '/api/v1/home-banners',
    });
    assert.equal(publicRes.statusCode, 200);
    const publicIds = (publicRes.json().data as Array<{ id: string }>).map((b) => b.id);
    assert.ok(publicIds.includes(id1));
    assert.ok(!publicIds.includes(id2), 'Inactive banner must not appear in public list');

    const reorderRes = await app.inject({
      method: 'PUT',
      url: '/api/v1/admin/home-banners/reorder',
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        updates: [
          { id: id2, sort_order: 800 },
          { id: id1, sort_order: 801 },
        ],
      },
    });
    assert.equal(reorderRes.statusCode, 204);

    const updateRes = await app.inject({
      method: 'PUT',
      url: `/api/v1/admin/home-banners/${id2}`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { is_active: true, link_url: '/shop' },
    });
    assert.equal(updateRes.statusCode, 200);
    assert.equal(updateRes.json().data.is_active, true);
    assert.equal(updateRes.json().data.link_url, '/shop');

    const delRes = await app.inject({
      method: 'DELETE',
      url: `/api/v1/admin/home-banners/${id2}`,
      headers: { authorization: `Bearer ${adminToken}` },
    });
    assert.equal(delRes.statusCode, 204);
  });
});
