import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { pool } from '../infrastructure/database';
import { config } from '../config/env';

test('Customer Order Address Edit Validation & Security Gate', async (t) => {
  const userId = randomUUID();
  const otherUserId = randomUUID();
  const testOrderId = randomUUID();
  const testOrderWithAwbId = randomUUID();
  const testOrderDeliveredId = randomUUID();

  const phoneSuffix = Math.floor(100000 + Math.random() * 900000);
  const user1Phone = `98${phoneSuffix}`;
  const user2Phone = `99${phoneSuffix}`;

  // 1. Seed test users
  await pool.query(
    `INSERT INTO public.users (id, phone, email, first_name, last_name, created_at, updated_at)
     VALUES 
     ($1, $2, $3, 'Customer', 'One', NOW(), NOW()),
     ($4, $5, $6, 'Customer', 'Two', NOW(), NOW())`,
    [userId, user1Phone, `cust1-${phoneSuffix}@dclub.test`, otherUserId, user2Phone, `cust2-${phoneSuffix}@dclub.test`]
  );

  // Create mock user tokens
  const validUserToken = jwt.sign(
    { id: userId, email: 'cust1@dclub.test', role: 'CUSTOMER' },
    config.JWT_SECRET || 'test-secret',
    { expiresIn: '1h' }
  );

  const otherUserToken = jwt.sign(
    { id: otherUserId, email: 'cust2@dclub.test', role: 'CUSTOMER' },
    config.JWT_SECRET || 'test-secret',
    { expiresIn: '1h' }
  );

  const initialAddress = {
    fullName: 'Initial Customer',
    phone: '9876543210',
    addressLine1: 'Old Street',
    city: 'Surat',
    state: 'Gujarat',
    postalCode: '395006',
    country: 'India',
  };

  // 2. Seed test orders
  await pool.query(
    `INSERT INTO public.orders (
      id, order_number, user_id, status, shipment_status, created_at, updated_at
    ) VALUES 
    ($1, $2, $3, 'CONFIRMED', 'AWB_PENDING', NOW(), NOW()),
    ($4, $5, $3, 'CONFIRMED', 'AWB_ASSIGNED', NOW(), NOW()),
    ($6, $7, $3, 'DELIVERED', 'DELIVERED', NOW(), NOW())`,
    [
      testOrderId, `ORD-ADDR-${Date.now()}-1`, userId,
      testOrderWithAwbId, `ORD-ADDR-${Date.now()}-2`,
      testOrderDeliveredId, `ORD-ADDR-${Date.now()}-3`,
    ]
  );

  // 3. Seed payments for each order
  await pool.query(
    `INSERT INTO public.payments (
      id, order_id, payment_method, gateway, status, amount, billing_address, created_at, updated_at
    ) VALUES
    ($1, $2, 'ONLINE', 'PHONEPE', 'PAID', 499.00, $3, NOW(), NOW()),
    ($4, $5, 'ONLINE', 'PHONEPE', 'PAID', 499.00, $6, NOW(), NOW()),
    ($7, $8, 'ONLINE', 'PHONEPE', 'PAID', 499.00, $9, NOW(), NOW())`,
    [
      randomUUID(), testOrderId, JSON.stringify(initialAddress),
      randomUUID(), testOrderWithAwbId, JSON.stringify(initialAddress),
      randomUUID(), testOrderDeliveredId, JSON.stringify(initialAddress),
    ]
  );

  // Set awb_code on the second order
  await pool.query(
    `UPDATE public.orders SET awb_code = 'AWB-DELIV-99999' WHERE id = $1`,
    [testOrderWithAwbId]
  );

  const baseUrl = 'http://localhost:3002/api/v1/orders';

  async function putAddress(orderId: string, payload: Record<string, any>, token?: string) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const res = await fetch(`${baseUrl}/${orderId}/address`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  }

  const validAddressPayload = {
    fullName: 'Updated Customer Name',
    phone: '9123456789',
    addressLine1: 'Flat 402, Sunshine Towers',
    addressLine2: 'Near Ring Road',
    city: 'Ahmedabad',
    state: 'Gujarat',
    postalCode: '380015',
  };

  try {
    await t.test('1. Rejects unauthenticated request with 401', async () => {
      const res = await putAddress(testOrderId, validAddressPayload);
      assert.equal(res.status, 401);
    });

    await t.test('2. Rejects request from different customer with 404', async () => {
      const res = await putAddress(testOrderId, validAddressPayload, otherUserToken);
      assert.equal(res.status, 404);
    });

    await t.test('3. Allows address update when order has no AWB assigned', async () => {
      const res = await putAddress(testOrderId, validAddressPayload, validUserToken);
      assert.equal(res.status, 200);
      assert.ok(res.data.data, 'Response should contain data');
      assert.equal(res.data.data.shippingAddress.fullName, 'Updated Customer Name');
      assert.equal(res.data.data.shippingAddress.city, 'Ahmedabad');

      // Verify database persistence in payments.billing_address
      const { rows } = await pool.query(
        'SELECT billing_address FROM public.payments WHERE order_id = $1',
        [testOrderId]
      );
      assert.equal(rows[0].billing_address.fullName, 'Updated Customer Name');
      assert.equal(rows[0].billing_address.postalCode, '380015');
    });

    await t.test('4. Blocks address update with 400 when AWB is already assigned', async () => {
      const res = await putAddress(testOrderWithAwbId, validAddressPayload, validUserToken);
      assert.equal(res.status, 400);
      assert.equal(res.data.error?.code, 'AWB_ALREADY_ASSIGNED');
    });

    await t.test('5. Blocks address update with 400 when order is in terminal DELIVERED status', async () => {
      const res = await putAddress(testOrderDeliveredId, validAddressPayload, validUserToken);
      assert.equal(res.status, 400);
      assert.equal(res.data.error?.code, 'ORDER_STATUS_IMMUTABLE');
    });
  } finally {
    // Cleanup seeded records
    await pool.query(
      `DELETE FROM public.order_status_history WHERE order_id IN ($1, $2, $3)`,
      [testOrderId, testOrderWithAwbId, testOrderDeliveredId]
    );
    await pool.query(
      `DELETE FROM public.payments WHERE order_id IN ($1, $2, $3)`,
      [testOrderId, testOrderWithAwbId, testOrderDeliveredId]
    );
    await pool.query(
      `DELETE FROM public.orders WHERE id IN ($1, $2, $3)`,
      [testOrderId, testOrderWithAwbId, testOrderDeliveredId]
    );
    await pool.query(
      `DELETE FROM public.users WHERE id IN ($1, $2)`,
      [userId, otherUserId]
    );
  }
});
