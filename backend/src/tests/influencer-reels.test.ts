import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import test, { after } from 'node:test';
import jwt from 'jsonwebtoken';
import { buildApp } from '../index';
import { config } from '../config/env';
import { pool } from '../infrastructure/database';

function buildMultipartPayload(fieldName: string, filename: string, contentType: string, content: Buffer) {
  const boundary = `----DClubTestBoundary${Date.now()}`;
  const header = Buffer.from(
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="${fieldName}"; filename="${filename}"\r\n` +
    `Content-Type: ${contentType}\r\n\r\n`
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
  return {
    boundary,
    payload: Buffer.concat([header, content, footer]),
  };
}

test('Influencer Reels Upload & Settings Persistence Suite', async (t) => {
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

  const existingRes = await pool.query(
    "SELECT value FROM public.site_settings WHERE key = 'influencer_reels' LIMIT 1"
  );
  const hadPreviousSetting = existingRes.rows.length > 0;
  const previousSettingValue = existingRes.rows[0]?.value;

  let uploadedRelativePath: string | null = null;

  try {
    await t.test('1. Rejects unauthenticated video upload with 401', async () => {
      const mp4Header = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x6d, 0x70, 0x34, 0x32]);
      const { boundary, payload } = buildMultipartPayload('file', 'reel.mp4', 'video/mp4', mp4Header);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/media/upload-video',
        headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
        payload,
      });
      assert.equal(res.statusCode, 401);
    });

    await t.test('2. Rejects spoofed video file with invalid magic bytes (422)', async () => {
      const fakePayload = Buffer.from('<svg>not-a-video</svg>');
      const { boundary, payload } = buildMultipartPayload('file', 'spoof.mp4', 'video/mp4', fakePayload);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/media/upload-video',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload,
      });
      assert.equal(res.statusCode, 422);
    });

    await t.test('3. Uploads valid MP4 container to site-assets/reels (201)', async () => {
      const validMp4 = Buffer.from([
        0x00, 0x00, 0x00, 0x18,
        0x66, 0x74, 0x79, 0x70, // ftyp
        0x6d, 0x70, 0x34, 0x32, // mp42
        0x00, 0x00, 0x00, 0x00,
      ]);
      const { boundary, payload } = buildMultipartPayload('file', 'mobile-tryon.mp4', 'video/mp4', validMp4);

      const res = await app.inject({
        method: 'POST',
        url: '/api/v1/media/upload-video',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': `multipart/form-data; boundary=${boundary}`,
        },
        payload,
      });

      assert.equal(res.statusCode, 201);
      const body = res.json();
      assert.ok(body.data?.url, 'Expected uploaded video URL');
      assert.ok(body.data.items?.[0]?.path?.startsWith('reels/'), `Expected reels/ path, got ${body.data.items?.[0]?.path}`);
      uploadedRelativePath = body.data.items[0].path;
    });

    await t.test('4. Rejects invalid influencer_reels payloads with 400', async () => {
      const res = await app.inject({
        method: 'PUT',
        url: '/api/v1/admin/settings',
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          influencer_reels: ['javascript:alert(1)'],
        },
      });
      assert.equal(res.statusCode, 400);
      assert.equal(res.json().error?.code, 'INVALID_INFLUENCER_REELS');
    });

    await t.test('5. Persists influencer_reels and serves via public /api/v1/system/settings', async () => {
      const testUrls = ['/media/site-assets/reels/test-reel-1.mp4', '/media/site-assets/reels/test-reel-2.mp4'];
      const putRes = await app.inject({
        method: 'PUT',
        url: '/api/v1/admin/settings',
        headers: { authorization: `Bearer ${adminToken}` },
        payload: {
          influencer_reels: [...testUrls, testUrls[0]], // includes duplicate to verify deduplication
        },
      });
      assert.equal(putRes.statusCode, 200);
      assert.deepEqual(putRes.json().data?.influencer_reels, testUrls);

      const publicRes = await app.inject({
        method: 'GET',
        url: '/api/v1/system/settings',
      });
      assert.equal(publicRes.statusCode, 200);
      assert.deepEqual(publicRes.json().data?.influencer_reels, testUrls);
    });
  } finally {
    if (uploadedRelativePath) {
      const storageRoot = path.resolve(config.MEDIA_STORAGE_DIR);
      const prefixSegments = config.MEDIA_URL_PREFIX.split(/[\\/]+/).filter(Boolean);
      const fileOnDisk = path.resolve(storageRoot, ...prefixSegments, 'site-assets', uploadedRelativePath);
      await fs.rm(fileOnDisk, { force: true }).catch(() => undefined);
    }

    if (hadPreviousSetting) {
      await pool.query(
        "UPDATE public.site_settings SET value = $1::jsonb, updated_at = NOW() WHERE key = 'influencer_reels'",
        [JSON.stringify(previousSettingValue)]
      );
    } else {
      await pool.query("DELETE FROM public.site_settings WHERE key = 'influencer_reels'");
    }
    await app.close();
  }
});

after(async () => {
  await pool.end();
});
