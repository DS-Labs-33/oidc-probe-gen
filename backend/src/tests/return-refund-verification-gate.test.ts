import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { pool } from '../infrastructure/database';
import { ordersService } from '../modules/orders/orders.service';
import { refundsService } from '../modules/checkout/refunds.service';
import { shiprocketService } from '../modules/shipping/shiprocket.service';
import { AppError } from '../errors/AppError';

test('Order Lifecycle & Refund Eligibility Verification Suite', async (t) => {
  const userId = randomUUID();
  const phoneSuffix = Math.floor(100000 + Math.random() * 900000);
  const userPhone = `97${phoneSuffix}`;

  // Seed test user
  await pool.query(
    `INSERT INTO public.users (id, phone, email, first_name, last_name, created_at, updated_at)
     VALUES ($1, $2, $3, 'Refund', 'Tester', NOW(), NOW())`,
    [userId, userPhone, `refund-test-${phoneSuffix}@dclub.test`]
  );

  const testOrders: Record<string, string> = {
    CONFIRMED_PREPAID: randomUUID(),
    ACTIVE_FORWARD: randomUUID(),
    RETURN_REQUESTED: randomUUID(),
    RETURN_IN_TRANSIT: randomUUID(),
    RETURN_REJECTED: randomUUID(),
    RETURN_DELIVERED: randomUUID(),
    CANCELLED_PREPAID: randomUUID(),
    RTO_DELIVERED: randomUUID(),
    COD_ACTIVE: randomUUID(),
  };

  // 1. CONFIRMED_PREPAID: Active prepaid order sitting in warehouse awaiting dispatch
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, created_at, updated_at)
     VALUES ($1, $2, $3, 'CONFIRMED', 'AWB_PENDING', NOW(), NOW())`,
    [testOrders.CONFIRMED_PREPAID, `ORD-CONF-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, paid_at, created_at, updated_at)
     VALUES ($1, $2, 'ONLINE', 'PAID', 499.00, 499.00, NOW(), NOW(), NOW())`,
    [randomUUID(), testOrders.CONFIRMED_PREPAID]
  );

  // 2. ACTIVE_FORWARD: Prepaid order in forward transit
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, awb_code, carrier, created_at, updated_at)
     VALUES ($1, $2, $3, 'IN_TRANSIT', 'IN_TRANSIT', 'AWB-FWD-123', 'BlueDart', NOW(), NOW())`,
    [testOrders.ACTIVE_FORWARD, `ORD-FWD-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, paid_at, created_at, updated_at)
     VALUES ($1, $2, 'ONLINE', 'PAID', 499.00, 499.00, NOW(), NOW(), NOW())`,
    [randomUUID(), testOrders.ACTIVE_FORWARD]
  );

  // 3. RETURN_REQUESTED: Return requested by customer
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, return_reason, created_at, updated_at)
     VALUES ($1, $2, $3, 'RETURN_REQUESTED', 'AWB_PENDING', 'SIZE_FIT_ISSUE', NOW(), NOW())`,
    [testOrders.RETURN_REQUESTED, `ORD-REQ-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, paid_at, created_at, updated_at)
     VALUES ($1, $2, 'ONLINE', 'PAID', 499.00, 499.00, NOW(), NOW(), NOW())`,
    [randomUUID(), testOrders.RETURN_REQUESTED]
  );

  // 4. RETURN_IN_TRANSIT: Reverse shipment with courier
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, return_reason, awb_code, created_at, updated_at)
     VALUES ($1, $2, $3, 'RETURN_IN_TRANSIT', 'RETURN_IN_TRANSIT', 'SIZE_FIT_ISSUE', 'AWB-RET-123', NOW(), NOW())`,
    [testOrders.RETURN_IN_TRANSIT, `ORD-RETIN-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, paid_at, created_at, updated_at)
     VALUES ($1, $2, 'ONLINE', 'PAID', 499.00, 499.00, NOW(), NOW(), NOW())`,
    [randomUUID(), testOrders.RETURN_IN_TRANSIT]
  );

  // 5. RETURN_REJECTED: Rejected return
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, return_reason, created_at, updated_at)
     VALUES ($1, $2, $3, 'RETURN_REJECTED', 'RETURN_REJECTED', 'WRONG_ITEM', NOW(), NOW())`,
    [testOrders.RETURN_REJECTED, `ORD-RETRJ-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, paid_at, created_at, updated_at)
     VALUES ($1, $2, 'ONLINE', 'PAID', 499.00, 499.00, NOW(), NOW(), NOW())`,
    [randomUUID(), testOrders.RETURN_REJECTED]
  );

  // 6. RETURN_DELIVERED: Return package physically arrived at warehouse dock
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, return_reason, created_at, updated_at)
     VALUES ($1, $2, $3, 'RETURN_DELIVERED', 'RETURN_DELIVERED', 'DEFECTIVE_DAMAGED', NOW(), NOW())`,
    [testOrders.RETURN_DELIVERED, `ORD-RETDEL-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, paid_at, created_at, updated_at)
     VALUES ($1, $2, 'COD', 'PAID', 499.00, 499.00, NOW(), NOW(), NOW())`,
    [randomUUID(), testOrders.RETURN_DELIVERED]
  );

  // 7. CANCELLED_PREPAID: Prepaid order cancelled before dispatch
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, created_at, updated_at)
     VALUES ($1, $2, $3, 'CANCELLED', 'AWB_PENDING', NOW(), NOW())`,
    [testOrders.CANCELLED_PREPAID, `ORD-CNL-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, paid_at, created_at, updated_at)
     VALUES ($1, $2, 'ONLINE', 'PAID', 499.00, 499.00, NOW(), NOW(), NOW())`,
    [randomUUID(), testOrders.CANCELLED_PREPAID]
  );

  // 8. RTO_DELIVERED: Undelivered parcel returned back to warehouse dock
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, created_at, updated_at)
     VALUES ($1, $2, $3, 'RTO_DELIVERED', 'RTO_DELIVERED', NOW(), NOW())`,
    [testOrders.RTO_DELIVERED, `ORD-RTO-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, paid_at, created_at, updated_at)
     VALUES ($1, $2, 'ONLINE', 'PAID', 499.00, 499.00, NOW(), NOW(), NOW())`,
    [randomUUID(), testOrders.RTO_DELIVERED]
  );

  // 9. COD_ACTIVE: Active unshipped COD order
  await pool.query(
    `INSERT INTO public.orders (id, order_number, user_id, status, shipment_status, created_at, updated_at)
     VALUES ($1, $2, $3, 'CONFIRMED', 'AWB_PENDING', NOW(), NOW())`,
    [testOrders.COD_ACTIVE, `ORD-CODACT-${Date.now()}`, userId]
  );
  await pool.query(
    `INSERT INTO public.payments (id, order_id, payment_method, status, amount, grand_total, created_at, updated_at)
     VALUES ($1, $2, 'COD', 'PENDING', 499.00, 499.00, NOW(), NOW())`,
    [randomUUID(), testOrders.COD_ACTIVE]
  );

  // Subtest 1: Rejection of refund on active unshipped prepaid order
  await t.test('1. Prepaid order, not shipped: Refund must not be allowed while active', async () => {
    const order = await ordersService.getOrderById(testOrders.CONFIRMED_PREPAID);
    assert.ok(order);
    assert.throws(
      () => refundsService.assertRefundEligibility(order),
      (err: any) => {
        assert.equal(err instanceof AppError, true);
        assert.equal(err.code, 'ACTIVE_ORDER_NOT_CANCELLED');
        assert.equal(err.statusCode, 400);
        return true;
      }
    );
  });

  // Subtest 2: Rejection of refund on forward shipment in transit
  await t.test('2. Prepaid order, shipped/in transit: Refund must not be allowed', async () => {
    const order = await ordersService.getOrderById(testOrders.ACTIVE_FORWARD);
    assert.ok(order);
    assert.throws(
      () => refundsService.assertRefundEligibility(order),
      (err: any) => {
        assert.equal(err instanceof AppError, true);
        assert.equal(err.code, 'ACTIVE_SHIPMENT_REFUND_BLOCKED');
        assert.equal(err.statusCode, 400);
        return true;
      }
    );
  });

  // Subtest 3: Rejection of refund when return is in progress (not yet at warehouse)
  await t.test('3. Prepaid order, customer return initiated: Refund blocked until return reaches warehouse', async () => {
    for (const key of ['RETURN_REQUESTED', 'RETURN_IN_TRANSIT']) {
      const order = await ordersService.getOrderById(testOrders[key]);
      assert.ok(order);
      assert.throws(
        () => refundsService.assertRefundEligibility(order),
        (err: any) => {
          assert.equal(err instanceof AppError, true);
          assert.equal(err.code, 'RETURN_NOT_VERIFIED');
          assert.equal(err.statusCode, 400);
          return true;
        }
      );
    }
  });

  // Subtest 4: Rejection of refund on rejected return
  await t.test('4. Return rejected: Refund is strictly blocked', async () => {
    const order = await ordersService.getOrderById(testOrders.RETURN_REJECTED);
    assert.ok(order);
    assert.throws(
      () => refundsService.assertRefundEligibility(order),
      (err: any) => {
        assert.equal(err instanceof AppError, true);
        assert.equal(err.code, 'RETURN_REJECTED');
        assert.equal(err.statusCode, 400);
        return true;
      }
    );
  });

  // Subtest 5: Prepaid order cancelled before shipment qualifies for refund
  await t.test('5. Prepaid order, cancelled before shipment: Refund is allowed', async () => {
    const order = await ordersService.getOrderById(testOrders.CANCELLED_PREPAID);
    assert.ok(order);
    // Should NOT throw
    assert.doesNotThrow(() => refundsService.assertRefundEligibility(order));
  });

  // Subtest 6: Return delivered to warehouse dock qualifies for refund
  await t.test('6. Return received at warehouse (RETURN_DELIVERED): Refund is allowed', async () => {
    const order = await ordersService.getOrderById(testOrders.RETURN_DELIVERED);
    assert.ok(order);
    // Should NOT throw
    assert.doesNotThrow(() => refundsService.assertRefundEligibility(order));

    // Verify Store Credit refund succeeds
    const result = await refundsService.processCodStoreCreditRefund(testOrders.RETURN_DELIVERED, randomUUID(), {
      amount: 499,
      reason: 'Customer accepted store credit coupon for returned item',
    });
    assert.ok(result.coupon);
    assert.equal(result.coupon.value, 499);
    assert.equal(result.refund.state, 'COMPLETED');
  });

  // Subtest 7: RTO delivered to warehouse dock qualifies for refund
  await t.test('7. RTO received at warehouse (RTO_DELIVERED): Refund is allowed', async () => {
    const order = await ordersService.getOrderById(testOrders.RTO_DELIVERED);
    assert.ok(order);
    assert.doesNotThrow(() => refundsService.assertRefundEligibility(order));
  });

  // Subtest 8: COD order rejects PhonePe online refund
  await t.test('8. COD order: PhonePe refund is strictly prohibited', async () => {
    await assert.rejects(
      async () => {
        await refundsService.createForOrder(testOrders.COD_ACTIVE, randomUUID(), {
          amount: 499,
        });
      },
      (err: any) => {
        assert.equal(err instanceof AppError, true);
        // Either blocked because ACTIVE_ORDER_NOT_CANCELLED or ORDER_NOT_REFUNDABLE
        assert.ok(err.code === 'ACTIVE_ORDER_NOT_CANCELLED' || err.code === 'ORDER_NOT_REFUNDABLE');
        return true;
      }
    );
  });
});
