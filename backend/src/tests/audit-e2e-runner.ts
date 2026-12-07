import { buildApp } from '../index';
import { normalizePhone, formatDob } from '../modules/auth/auth.service';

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

async function runTests() {
  console.log('\n========================================');
  console.log('   DCLUB REGRESSION & AUDIT TEST RUNNER  ');
  console.log('========================================\n');

  // --- UNIT TESTS ---
  console.log('--- Suite 1: Pure Logic & Normalization ---');

  // Phone normalization
  assert(normalizePhone('9876543210') === '+919876543210', 'Normalizes 10-digit Indian phone');
  assert(normalizePhone('+919876543210') === '+919876543210', 'Normalizes +91 prefixed phone');
  assert(normalizePhone('919876543210') === '+919876543210', 'Normalizes 91 prefixed phone without plus');
  let invalidPhoneRejected = false;
  try {
    normalizePhone('12345');
  } catch {
    invalidPhoneRejected = true;
  }
  assert(invalidPhoneRejected, 'Rejects invalid phone number (too short)');

  // DOB formatting
  assert(formatDob(new Date('1995-05-15T00:00:00Z')) === '1995-05-15', 'Formats Date instance to YYYY-MM-DD');
  assert(formatDob('2000-12-25T14:30:00Z') === '2000-12-25', 'Formats ISO string to YYYY-MM-DD');
  assert(formatDob(null) === null, 'Returns null for empty DOB');

  // --- INTEGRATION TESTS (FASTIFY INJECT) ---
  console.log('\n--- Suite 2: Fastify Application Endpoints ---');

  const app = await buildApp();
  await app.ready();

  // 1. Health check
  const healthRes = await app.inject({ method: 'GET', url: '/health' });
  assert(healthRes.statusCode === 200, 'GET /health returns 200 OK');
  const healthData = JSON.parse(healthRes.body);
  assert(healthData.status === 'ok', 'GET /health body contains status: ok');

  // 2. System endpoints
  const sysHealthRes = await app.inject({ method: 'GET', url: '/api/v1/system/health' });
  assert(sysHealthRes.statusCode === 200, 'GET /api/v1/system/health returns 200 OK');

  // 3. Security: OTP endpoint validation
  const otpInvalidRes = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/otp/send',
    payload: { phone: '123' },
  });
  assert(otpInvalidRes.statusCode === 400, 'POST /api/v1/auth/otp/send rejects invalid phone with 400');

  // 4. Security: Admin route protection
  const adminUnauthRes = await app.inject({ method: 'GET', url: '/api/v1/admin/orders' });
  assert(adminUnauthRes.statusCode === 401, 'GET /api/v1/admin/orders rejects unauthenticated caller with 401');

  // 5. Security: x-admin-override header is not an authorization bypass
  const fakeAdminRes = await app.inject({
    method: 'GET',
    url: '/api/v1/admin/orders',
    headers: { 'x-admin-override': 'true' },
  });
  assert(fakeAdminRes.statusCode === 401, 'x-admin-override header rejected on protected admin route');

  // 6. Checkout config
  const configRes = await app.inject({ method: 'GET', url: '/api/v1/checkout/config' });
  assert(configRes.statusCode === 200, 'GET /api/v1/checkout/config returns 200 OK');

  // 7. Cart sync schema validation
  const cartSyncRes = await app.inject({
    method: 'POST',
    url: '/api/v1/cart/sync',
    payload: { items: [] },
  });
  assert(cartSyncRes.statusCode === 200, 'POST /api/v1/cart/sync accepts valid empty cart array');

  await app.close();
  const { shutdownDatabase } = await import('../infrastructure/database');
  await shutdownDatabase();

  // --- REPORT ---
  console.log('\n========================================');
  console.log(`TOTAL TESTS: ${passed + failed}`);
  console.log(`PASSED: ${passed}`);
  console.log(`FAILED: ${failed}`);
  console.log('========================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((err) => {
  console.error('Fatal test runner error:', err);
  process.exit(1);
});
