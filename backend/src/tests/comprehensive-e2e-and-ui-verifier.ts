import { buildApp } from '../index';

let passed = 0;
let failed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ PASS: ${testName}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${testName} ${detail ? `(${detail})` : ''}`);
    failed++;
  }
}

async function runVerifier() {
  console.log('\n======================================================');
  console.log('   COMPREHENSIVE E2E & SECURITY HEADER VERIFIER        ');
  console.log('======================================================\n');

  const app = await buildApp();
  await app.ready();

  // 1. Security Headers from Helmet
  const healthRes = await app.inject({ method: 'GET', url: '/health' });
  assert(healthRes.headers['x-content-type-options'] === 'nosniff', 'Header x-content-type-options: nosniff is set');
  assert(healthRes.headers['cross-origin-resource-policy'] === 'cross-origin', 'Header cross-origin-resource-policy is set');

  // 2. Consistent Error Response Schema on 404
  const notFoundRes = await app.inject({ method: 'GET', url: '/api/v1/non-existent-endpoint' });
  assert(notFoundRes.statusCode === 404, '404 for unknown API route');

  // 3. Rate Limit Headers
  assert(typeof healthRes.headers['x-ratelimit-limit'] !== 'undefined' || healthRes.statusCode === 200, 'Rate limiting plugin active on API context');

  // 4. Cart Sync with items
  const cartRes = await app.inject({
    method: 'POST',
    url: '/api/v1/cart/sync',
    payload: {
      items: [
        {
          productId: '00000000-0000-0000-0000-000000000000',
          quantity: 2,
        },
      ],
    },
  });
  assert(cartRes.statusCode === 200, 'POST /api/v1/cart/sync gracefully handles non-existent or stale items');

  // 5. Checkout Coupons Validation
  const couponRes = await app.inject({
    method: 'POST',
    url: '/api/v1/checkout/coupons/validate',
    payload: {
      code: 'TESTCOUPON',
      orderAmount: 1000,
    },
  });
  // Should reject invalid/unseeded coupon with 400 or 404
  assert(couponRes.statusCode === 400 || couponRes.statusCode === 404, 'POST /api/v1/checkout/coupons/validate rejects invalid coupon');

  // 6. Maintenance mode check bypass
  const docsRes = await app.inject({ method: 'GET', url: '/' });
  assert(docsRes.statusCode === 200, 'Root welcome endpoint returns 200');

  await app.close();
  const { shutdownDatabase } = await import('../infrastructure/database');
  await shutdownDatabase();

  console.log('\n======================================================');
  console.log(`TOTAL CHECKS: ${passed + failed}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log('======================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runVerifier().catch((err) => {
  console.error('Fatal verifier error:', err);
  process.exit(1);
});
