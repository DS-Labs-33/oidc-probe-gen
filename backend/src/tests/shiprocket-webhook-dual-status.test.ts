import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { pool } from '../infrastructure/database';
import { config } from '../config/env';

test('Shiprocket Webhook: Dual-Status Mapping & Multi-Identifier Resolution', async (t) => {
  const testOrderId = randomUUID();
  const testOrderNumber = `TEST-SR-${Date.now()}`;
  const testSrOrderId = `SR-ORD-${Date.now()}`;
  const testAwb = `AWB-${Date.now()}`;

  // 1. Seed forward test order into database
  await pool.query(
    `INSERT INTO public.orders (
      id, order_number, status, shipment_status, shiprocket_order_id, awb_code, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
    [testOrderId, testOrderNumber, 'CONFIRMED', 'AWB_PENDING', testSrOrderId, testAwb]
  );

  const webhookUrl = 'http://localhost:3002/api/v1/shipping/tracking-events';
  const token = config.SHIPROCKET_WEBHOOK_TOKEN || 'local_token';

  async function postWebhook(payload: Record<string, any>) {
    const res = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': token,
      },
      body: JSON.stringify(payload),
    });
    return res.json() as Promise<any>;
  }

  async function getOrderState(id = testOrderId) {
    const { rows } = await pool.query(
      'SELECT status, shipment_status, awb_code, carrier FROM public.orders WHERE id = $1',
      [id]
    );
    return rows[0];
  }

  try {
    await t.test('Matched by order_number: advances to AWB_ASSIGNED while commercial status remains CONFIRMED', async () => {
      const res = await postWebhook({
        order_id: testOrderNumber,
        current_status: 'AWB ASSIGNED',
        courier_name: 'Delhivery Surface',
      });
      assert.equal(res.received, true);
      assert.equal(res.verified, true);

      const state = await getOrderState();
      assert.equal(state.status, 'CONFIRMED', 'Commercial status must remain CONFIRMED');
      assert.equal(state.shipment_status, 'AWB_ASSIGNED', 'Logistics status must be AWB_ASSIGNED');
      assert.equal(state.carrier, 'Delhivery Surface');
    });

    await t.test('Matched by shiprocket_order_id: advances to PICKUP_SCHEDULED while commercial status remains CONFIRMED', async () => {
      const res = await postWebhook({
        order_id: testSrOrderId,
        current_status: 'PICKUP SCHEDULED',
      });
      assert.equal(res.received, true);

      const state = await getOrderState();
      assert.equal(state.status, 'CONFIRMED', 'Commercial status must remain CONFIRMED');
      assert.equal(state.shipment_status, 'PICKUP_SCHEDULED', 'Logistics status must be PICKUP_SCHEDULED');
    });

    await t.test('Matched by awb_code: advances to IN_TRANSIT for both logistics and customer view', async () => {
      const res = await postWebhook({
        awb: testAwb,
        current_status: 'IN TRANSIT',
        location: 'Surat Central Hub',
      });
      assert.equal(res.received, true);

      const state = await getOrderState();
      assert.equal(state.status, 'IN_TRANSIT', 'Customer-facing order status must advance to IN_TRANSIT');
      assert.equal(state.shipment_status, 'IN_TRANSIT', 'Logistics status must be IN_TRANSIT');
    });

    await t.test('Out-of-order webhook packet cannot regress IN_TRANSIT backwards to PICKUP_SCHEDULED', async () => {
      await postWebhook({
        awb: testAwb,
        current_status: 'PICKUP SCHEDULED',
      });

      const state = await getOrderState();
      assert.equal(state.status, 'IN_TRANSIT', 'Customer-facing status must not regress');
      assert.equal(state.shipment_status, 'IN_TRANSIT', 'Monotonic rank protection must prevent regression');
    });

    await t.test('Advances to OUT_FOR_DELIVERY for both customer and logistics', async () => {
      await postWebhook({
        awb: testAwb,
        current_status: 'OUT FOR DELIVERY',
      });

      const state = await getOrderState();
      assert.equal(state.status, 'OUT_FOR_DELIVERY', 'Customer sees OUT_FOR_DELIVERY');
      assert.equal(state.shipment_status, 'OUT_FOR_DELIVERY');
    });

    await t.test('Delivery exception updates status to UNDELIVERED without cancelling commercial order', async () => {
      await postWebhook({
        awb: testAwb,
        current_status: 'UNDELIVERED',
        location: 'Customer doorstep',
      });

      const state = await getOrderState();
      assert.equal(state.status, 'UNDELIVERED', 'Customer sees delivery attempt failed, order is not cancelled');
      assert.equal(state.shipment_status, 'UNDELIVERED_NDR', 'Logistics status must reflect NDR exception');
    });

    await t.test('Reattempt advances back to OUT_FOR_DELIVERY', async () => {
      await postWebhook({
        awb: testAwb,
        current_status: 'OUT FOR DELIVERY',
      });

      const state = await getOrderState();
      assert.equal(state.status, 'OUT_FOR_DELIVERY', 'Customer sees reattempt out for delivery');
      assert.equal(state.shipment_status, 'OUT_FOR_DELIVERY');
    });

    await t.test('DELIVERED updates both shipment_status and commercial status to DELIVERED', async () => {
      await postWebhook({
        awb: testAwb,
        current_status: 'DELIVERED',
        location: 'Delivered to recipient',
      });

      const state = await getOrderState();
      assert.equal(state.status, 'DELIVERED', 'Commercial status must become DELIVERED on final delivery');
      assert.equal(state.shipment_status, 'DELIVERED', 'Logistics status must become DELIVERED');
    });
  } finally {
    await pool.query('DELETE FROM public.order_status_history WHERE order_id = $1', [testOrderId]);
    await pool.query('DELETE FROM public.orders WHERE id = $1', [testOrderId]);
  }

  // 2. Test Return to Origin (RTO) Flow on separate test order
  const rtoOrderId = randomUUID();
  const rtoOrderNumber = `TEST-RTO-${Date.now()}`;
  const rtoAwb = `AWB-RTO-${Date.now()}`;

  await pool.query(
    `INSERT INTO public.orders (
      id, order_number, status, shipment_status, awb_code, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
    [rtoOrderId, rtoOrderNumber, 'CONFIRMED', 'OUT_FOR_DELIVERY', rtoAwb]
  );

  try {
    await t.test('RTO INITIATED updates both shipment_status and status to RTO_INITIATED', async () => {
      await postWebhook({
        awb: rtoAwb,
        current_status: 'RTO INITIATED',
        location: 'Delivery hub',
      });

      const state = await getOrderState(rtoOrderId);
      assert.equal(state.shipment_status, 'RTO_INITIATED');
      assert.equal(state.status, 'RTO_INITIATED');
    });

    await t.test('RTO DELIVERED marks parcel returned to warehouse', async () => {
      await postWebhook({
        awb: rtoAwb,
        current_status: 'RTO DELIVERED',
        location: 'Surat return dock',
      });

      const state = await getOrderState(rtoOrderId);
      assert.equal(state.shipment_status, 'RTO_DELIVERED');
      assert.equal(state.status, 'RTO_DELIVERED');
    });
  } finally {
    await pool.query('DELETE FROM public.order_status_history WHERE order_id = $1', [rtoOrderId]);
    await pool.query('DELETE FROM public.orders WHERE id = $1', [rtoOrderId]);
  }

  // 3. Test Customer Reverse Return Flow
  const retOrderId = randomUUID();
  const retOrderNumber = `TEST-RET-${Date.now()}`;
  const retAwb = `AWB-RET-${Date.now()}`;

  await pool.query(
    `INSERT INTO public.orders (
      id, order_number, status, shipment_status, awb_code, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
    [retOrderId, retOrderNumber, 'RETURN_APPROVED', 'AWB_ASSIGNED', retAwb]
  );

  try {
    await t.test('Reverse Pickup scan advances status to RETURN_PICKED_UP', async () => {
      await postWebhook({
        awb: retAwb,
        current_status: 'PICKED UP',
        is_return: 1,
      });

      const state = await getOrderState(retOrderId);
      assert.equal(state.status, 'RETURN_PICKED_UP');
      assert.equal(state.shipment_status, 'RETURN_PICKED_UP');
    });

    await t.test('Reverse delivery to dock advances to RETURN_DELIVERED', async () => {
      await postWebhook({
        awb: retAwb,
        current_status: 'DELIVERED',
        is_return: 1,
      });

      const state = await getOrderState(retOrderId);
      assert.equal(state.status, 'RETURN_DELIVERED');
      assert.equal(state.shipment_status, 'RETURN_DELIVERED');
    });

    await t.test('Reverse courier cancellation does not reject the customer return', async () => {
      // Seed another return order in RETURN_APPROVED
      const cancelRetId = randomUUID();
      const cancelRetNumber = `TEST-RET-CNL-${Date.now()}`;
      const cancelRetAwb = `AWB-RET-CNL-${Date.now()}`;

      await pool.query(
        `INSERT INTO public.orders (
          id, order_number, status, shipment_status, awb_code, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, NOW(), NOW())`,
        [cancelRetId, cancelRetNumber, 'RETURN_APPROVED', 'RETURN_PICKUP_SCHEDULED', cancelRetAwb]
      );

      try {
        await postWebhook({
          awb: cancelRetAwb,
          current_status: 'CANCELLED',
          is_return: 1,
        });

        const state = await getOrderState(cancelRetId);
        assert.equal(state.status, 'RETURN_APPROVED', 'Cancelled reverse pickup must not reject customer return');
      } finally {
        await pool.query('DELETE FROM public.orders WHERE id = $1', [cancelRetId]);
      }
    });
  } finally {
    await pool.query('DELETE FROM public.order_status_history WHERE order_id = $1', [retOrderId]);
    await pool.query('DELETE FROM public.orders WHERE id = $1', [retOrderId]);
  }

  // 4. Test Shipment Cancellation: Logistics AWB is cancelled, but commercial order remains CONFIRMED
  const cancelTestOrderId = randomUUID();
  const cancelTestOrderNumber = `TEST-CNL-${Date.now()}`;
  const cancelTestAwb = `AWB-CNL-${Date.now()}`;

  await pool.query(
    `INSERT INTO public.orders (
      id, order_number, status, shipment_status, awb_code, carrier, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, NOW(), NOW())`,
    [cancelTestOrderId, cancelTestOrderNumber, 'CONFIRMED', 'AWB_ASSIGNED', cancelTestAwb, 'Shadowfax Surface']
  );

  try {
    await t.test('Shipment cancellation scan resets shipment_status to AWB_PENDING and clears AWB while keeping commercial CONFIRMED', async () => {
      await postWebhook({
        awb: cancelTestAwb,
        current_status: 'CANCELLATION REQUESTED',
        activity: 'AWB cancelled by user',
      });

      const state = await getOrderState(cancelTestOrderId);
      assert.equal(state.status, 'CONFIRMED', 'Commercial order must remain CONFIRMED when shipment is cancelled');
      assert.equal(state.shipment_status, 'AWB_PENDING', 'Logistics status must reset to AWB_PENDING');
      assert.equal(state.awb_code, null, 'AWB code must be cleared');
      assert.equal(state.carrier, null, 'Carrier must be cleared');
    });
  } finally {
    await pool.query('DELETE FROM public.order_status_history WHERE order_id = $1', [cancelTestOrderId]);
    await pool.query('DELETE FROM public.orders WHERE id = $1', [cancelTestOrderId]);
  }
});
