import assert from 'node:assert/strict';
import test, { after } from 'node:test';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { buildApp } from '../index';
import { config } from '../config/env';
import { pool } from '../infrastructure/database';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  SESSION_HINT_COOKIE_NAME,
} from '../middleware/auth';

test('Customer Session Persistence, Cookie Auth, and Refresh Rotation Suite', async (t) => {
  const app = await buildApp();
  const userId = randomUUID();
  const bannedUserId = randomUUID();
  const testPhone = `+9198${String(Date.now()).slice(-8)}`;
  const bannedPhone = `+9197${String(Date.now()).slice(-8)}`;

  try {
    await pool.query(
      `INSERT INTO public.users (id, phone, first_name, status)
       VALUES ($1, $2, 'SessionTest', 'ACTIVE'), ($3, $4, 'BannedTest', 'BANNED')`,
      [userId, testPhone, bannedUserId, bannedPhone]
    );

    const accessToken = jwt.sign(
      { sub: userId, id: userId, phone: testPhone, role: 'authenticated', aud: 'authenticated', type: 'access' },
      config.JWT_SECRET,
      { expiresIn: '2h' }
    );

    const refreshToken = jwt.sign(
      { sub: userId, id: userId, phone: testPhone, role: 'authenticated', aud: 'authenticated', type: 'refresh' },
      config.JWT_SECRET,
      { expiresIn: '30d' }
    );

    await t.test('1. Authenticates GET /api/v1/auth/me with HttpOnly access cookie (no Bearer header)', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: {
          cookie: `${ACCESS_COOKIE_NAME}=${encodeURIComponent(accessToken)}`,
        },
      });
      assert.equal(res.statusCode, 200);
      const body = res.json();
      assert.equal(body.data.id, userId);
      assert.equal(body.data.firstName, 'SessionTest');
    });

    await t.test('2. Rejects using a refresh token directly as Bearer access token', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: {
          authorization: `Bearer ${refreshToken}`,
        },
      });
      assert.equal(res.statusCode, 401);
    });

    await t.test('3. Rotates access + refresh HttpOnly cookies on POST /api/v1/auth/refresh', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/refresh',
        headers: {
          origin: 'http://localhost:3000',
          cookie: `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}`,
        },
      });
      assert.equal(res.statusCode, 200);
      const body = res.json();
      assert.ok(typeof body.data.accessToken === 'string' && body.data.accessToken.length > 20);
      assert.equal(body.data.user.id, userId);

      const setCookieHeader = res.headers['set-cookie'];
      const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [String(setCookieHeader || '')];
      assert.ok(cookies.some((c) => c.startsWith(`${ACCESS_COOKIE_NAME}=`) && c.includes('HttpOnly') && c.includes('SameSite=Lax')));
      assert.ok(cookies.some((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`) && c.includes('HttpOnly') && c.includes('Max-Age=2592000')));
      assert.ok(cookies.some((c) => c.startsWith(`${SESSION_HINT_COOKIE_NAME}=1`) && !c.includes('HttpOnly')));
    });

    await t.test('4. Rejects passing an access token to /api/v1/auth/refresh with 401', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/refresh',
        headers: {
          cookie: `${REFRESH_COOKIE_NAME}=${encodeURIComponent(accessToken)}`,
        },
      });
      assert.equal(res.statusCode, 401);
    });

    await t.test('5. Rejects untrusted cross-site Origin on /api/v1/auth/refresh with 403', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/refresh',
        headers: {
          origin: 'https://evil-attacker.example.com',
          cookie: `${REFRESH_COOKIE_NAME}=${encodeURIComponent(refreshToken)}`,
        },
      });
      assert.equal(res.statusCode, 403);
    });

    await t.test('6. Rejects BANNED and soft-deleted users across /me and /refresh', async () => {
      const bannedRefresh = jwt.sign(
        { sub: bannedUserId, id: bannedUserId, phone: bannedPhone, type: 'refresh' },
        config.JWT_SECRET,
        { expiresIn: '30d' }
      );
      const bannedRefreshRes = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/refresh',
        headers: { cookie: `${REFRESH_COOKIE_NAME}=${encodeURIComponent(bannedRefresh)}` },
      });
      assert.equal(bannedRefreshRes.statusCode, 403);

      await pool.query('UPDATE public.users SET deleted_at = NOW() WHERE id = $1', [userId]);
      const deletedMeRes = await app.inject({
        method: 'GET',
        url: '/api/v1/auth/me',
        headers: { authorization: `Bearer ${accessToken}` },
      });
      assert.equal(deletedMeRes.statusCode, 401);
    });

    await t.test('7. Clears customer session cookies on POST /api/v1/auth/logout', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/auth/logout',
      });
      assert.equal(res.statusCode, 200);
      const setCookieHeader = res.headers['set-cookie'];
      const cookies = Array.isArray(setCookieHeader) ? setCookieHeader : [String(setCookieHeader || '')];
      assert.ok(cookies.some((c) => c.startsWith(`${ACCESS_COOKIE_NAME}=`) && c.includes('Max-Age=0')));
      assert.ok(cookies.some((c) => c.startsWith(`${REFRESH_COOKIE_NAME}=`) && c.includes('Max-Age=0')));
      assert.ok(cookies.some((c) => c.startsWith(`${SESSION_HINT_COOKIE_NAME}=`) && c.includes('Max-Age=0')));
    });
  } finally {
    await pool.query('DELETE FROM public.users WHERE id = ANY($1::uuid[])', [[userId, bannedUserId]]);
    await app.close();
  }
});

after(async () => {
  await pool.end();
});
