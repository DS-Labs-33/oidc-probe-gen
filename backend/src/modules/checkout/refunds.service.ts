import { randomUUID } from 'crypto';
import { Env, RefundRequest, StandardCheckoutClient } from '@phonepe-pg/pg-sdk-node';
import { config } from '../../config/env';
import { AppError } from '../../errors/AppError';
import { logger } from '../../logger';
import { pool } from '../../infrastructure/database';
import { ordersService } from '../orders/orders.service';
import { Order } from '../../types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const UPI_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

function normalizeUuid(val?: string): string {
  if (val && UUID_REGEX.test(val)) return val;
  return randomUUID();
}

function maskAccountNumber(acc?: string | null): string | null {
  if (!acc) return null;
  const clean = String(acc).trim();
  if (clean.length <= 4) return clean;
  return '•'.repeat(clean.length - 4) + clean.slice(-4);
}

interface RefundRow {
  id: string;
  order_id: string;
  payment_id: string | null;
  merchant_refund_id: string;
  idempotency_key: string;
  phonepe_refund_id: string | null;
  amount_paise: number;
  amount: number | string;
  item_refund_amount: number | string;
  shipping_refund_amount: number | string;
  state: 'PENDING' | 'COMPLETED' | 'FAILED';
  refund_type?: 'PHONEPE' | 'STORE_CREDIT' | 'UPI_MANUAL' | 'BANK_MANUAL';
  coupon_id?: string | null;
  coupon_code?: string | null;
  payout_details?: any;
  utr_number?: string | null;
  upi_id?: string | null;
  bank_details?: any;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

function toRefundDto(row: RefundRow, options?: { showFullBankDetails?: boolean }) {
  const payout = (row.payout_details && typeof row.payout_details === 'string')
    ? JSON.parse(row.payout_details)
    : (row.payout_details || {});

  const upiId = payout.upiId || row.upi_id || undefined;
  const utrNumber = payout.utrNumber || row.utr_number || undefined;

  let safeBankDetails: any = payout.accountNumber ? { ...payout } : (row.bank_details ? (typeof row.bank_details === 'string' ? JSON.parse(row.bank_details) : row.bank_details) : undefined);
  if (safeBankDetails && !options?.showFullBankDetails) {
    safeBankDetails = {
      ...safeBankDetails,
      accountNumber: maskAccountNumber(safeBankDetails.accountNumber),
    };
  }

  const safePayoutDetails = safeBankDetails
    ? { ...payout, accountNumber: safeBankDetails.accountNumber }
    : (Object.keys(payout).length > 0 ? payout : undefined);

  return {
    id: row.id,
    orderId: row.order_id,
    paymentId: row.payment_id || undefined,
    merchantRefundId: row.merchant_refund_id,
    phonePeRefundId: payout.phonepeRefundId || row.phonepe_refund_id || undefined,
    amountPaise: Number(row.amount_paise),
    amount: Number(row.amount) || Number(row.amount_paise) / 100,
    itemRefundAmount: Number(row.item_refund_amount) || 0,
    shippingRefundAmount: Number(row.shipping_refund_amount) || 0,
    state: row.state,
    refundType: row.refund_type || 'PHONEPE',
    couponId: payout.couponId || row.coupon_id || undefined,
    couponCode: payout.couponCode || row.coupon_code || undefined,
    payoutDetails: safePayoutDetails,
    utrNumber,
    upiId,
    bankDetails: safeBankDetails,
    errorMessage: row.error_message || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class RefundsService {
  private getPhonePeClient(): StandardCheckoutClient {
    const { PHONEPE_CLIENT_ID, PHONEPE_CLIENT_SECRET, PHONEPE_CLIENT_VERSION } = config;
    if (!PHONEPE_CLIENT_ID || !PHONEPE_CLIENT_SECRET || !PHONEPE_CLIENT_VERSION) {
      throw new AppError({ message: 'PhonePe Standard Checkout credentials are not configured.', statusCode: 503, code: 'PAYMENT_GATEWAY_NOT_CONFIGURED' });
    }

    const environment = config.PHONEPE_ENV === 'PRODUCTION' ? Env.PRODUCTION : Env.SANDBOX;
    return StandardCheckoutClient.getInstance(PHONEPE_CLIENT_ID, PHONEPE_CLIENT_SECRET, PHONEPE_CLIENT_VERSION, environment);
  }

  /**
   * Enforce strict refund eligibility across all refund channels (PhonePe, Store Credit, Manual Payout).
   * Business Rules:
   * 1. If an order has a return lifecycle initiated (RETURN_*), refunds are STRICTLY FORBIDDEN
   *    until the returned product has physically arrived at the warehouse dock and completed
   *    authoritative warehouse quality inspection (status: RETURN_VERIFIED).
   * 2. Returns in stages RETURN_REQUESTED, RETURN_APPROVED, RETURN_PICKUP_SCHEDULED,
   *    RETURN_PICKED_UP, RETURN_IN_TRANSIT, RETURN_OUT_FOR_DELIVERY, or RETURN_DELIVERED
   *    must NEVER qualify.
   * 3. Rejected returns (RETURN_REJECTED) must NEVER qualify.
   * 4. Active forward shipments (CONFIRMED, PROCESSING, PICKUP_SCHEDULED, PICKED_UP, IN_TRANSIT,
   *    OUT_FOR_DELIVERY) must NEVER qualify unless the order was cancelled prior to dispatch.
   * 5. Delivered orders (DELIVERED) where goods are in customer possession require a return
   *    and warehouse verification (RETURN_VERIFIED) before any refund can be issued.
   * 6. RTO shipments in transit (RTO_INITIATED, RTO_IN_TRANSIT, RTO_OUT_FOR_DELIVERY) must NEVER qualify.
   */
  /**
   * Enforce strict refund eligibility across all refund channels (PhonePe, Store Credit, Manual Payout).
   * Business Rules:
   * 1. CANCELLED: Order cancelled prior to dispatch or after confirmed shipment cancellation -> ELIGIBLE.
   * 2. RETURN_DELIVERED / RETURN_VERIFIED: Returned product physically received at warehouse dock -> ELIGIBLE.
   * 3. RTO_DELIVERED: Undelivered shipment returned back to warehouse dock -> ELIGIBLE.
   * 4. CONFIRMED / PROCESSING: Active unshipped order -> BLOCKED (Must cancel order first).
   * 5. Forward shipment in transit (AWB_ASSIGNED, PICKUP_SCHEDULED, PICKED_UP, IN_TRANSIT, OUT_FOR_DELIVERY) -> BLOCKED.
   * 6. DELIVERED: Delivered merchandise in customer hands without returned goods -> BLOCKED.
   * 7. Active reverse shipment in transit (RETURN_REQUESTED .. RETURN_OUT_FOR_DELIVERY) -> BLOCKED.
   * 8. RETURN_REJECTED: Return rejected -> BLOCKED.
   * 9. RTO in transit (RTO_INITIATED .. RTO_OUT_FOR_DELIVERY) -> BLOCKED.
   */
  assertRefundEligibility(order: Order) {
    // 1. Explicitly eligible states
    if (order.status === 'CANCELLED') {
      return; // Order cancelled prior to dispatch or after confirmed shipment cancellation
    }

    if (order.status === 'RETURN_DELIVERED' || order.status === 'RETURN_VERIFIED') {
      return; // Returned product received at warehouse dock
    }

    if (order.status === 'RTO_DELIVERED') {
      return; // Undelivered package returned back to warehouse dock
    }

    // 2. Ineligible states with precise business error codes

    // Active unshipped order awaiting dispatch
    if (order.status === 'CONFIRMED' || order.status === 'PROCESSING') {
      throw new AppError({
        message: `Cannot issue refund for active order (${order.status}): An active unshipped order cannot be refunded while awaiting fulfillment. If the customer requested cancellation or the order cannot be fulfilled, you must cancel the order first before issuing a refund.`,
        statusCode: 400,
        code: 'ACTIVE_ORDER_NOT_CANCELLED',
      });
    }

    // Return in progress, package still in transit with courier
    const activeReturnStatuses = [
      'RETURN_REQUESTED',
      'RETURN_APPROVED',
      'RETURN_PICKUP_SCHEDULED',
      'RETURN_PICKED_UP',
      'RETURN_IN_TRANSIT',
      'RETURN_OUT_FOR_DELIVERY',
    ];
    if (activeReturnStatuses.includes(order.status)) {
      throw new AppError({
        message: `Cannot issue refund for order in status ${order.status}: Customer return is currently in transit with the courier. The returned product must physically reach the warehouse dock (status RETURN_DELIVERED) before a refund can be issued.`,
        statusCode: 400,
        code: 'RETURN_NOT_VERIFIED',
      });
    }

    // Return rejected
    if (order.status === 'RETURN_REJECTED') {
      throw new AppError({
        message: 'Cannot issue refund: The customer return request was rejected and does not qualify for a refund.',
        statusCode: 400,
        code: 'RETURN_REJECTED',
      });
    }

    // Active forward shipment in transit with courier
    const activeForwardStatuses = [
      'AWB_ASSIGNED',
      'PICKUP_SCHEDULED',
      'PICKED_UP',
      'SHIPPED',
      'IN_TRANSIT',
      'OUT_FOR_DELIVERY',
    ];
    if (
      activeForwardStatuses.includes(order.status) ||
      order.shipmentStatus === 'IN_TRANSIT' ||
      order.shipmentStatus === 'OUT_FOR_DELIVERY' ||
      order.shipmentStatus === 'PICKED_UP'
    ) {
      throw new AppError({
        message: `Cannot issue refund for order in status ${order.status}: The order is currently in transit with the courier. A refund cannot be issued while goods are on the road. The shipment must be cancelled in Shiprocket first, or returned to warehouse.`,
        statusCode: 400,
        code: 'ACTIVE_SHIPMENT_REFUND_BLOCKED',
      });
    }

    // Delivered forward order (merchandise in customer hands, no return received)
    if (order.status === 'DELIVERED') {
      throw new AppError({
        message: 'Cannot issue refund for delivered order: Delivered products require a customer return request and delivery to warehouse (status RETURN_DELIVERED) before a refund can be issued.',
        statusCode: 400,
        code: 'RETURN_NOT_VERIFIED',
      });
    }

    // RTO in transit
    const activeRtoStatuses = [
      'RTO_INITIATED',
      'RTO_IN_TRANSIT',
      'RTO_OUT_FOR_DELIVERY',
    ];
    if (activeRtoStatuses.includes(order.status)) {
      throw new AppError({
        message: `Cannot issue refund for order in status ${order.status}: Return-to-origin shipment is in transit and has not arrived at the warehouse dock (status RTO_DELIVERED).`,
        statusCode: 400,
        code: 'RTO_IN_TRANSIT',
      });
    }

    // Fallback catch-all
    throw new AppError({
      message: `Cannot issue refund for order in status ${order.status}. Orders must be CANCELLED, RETURN_DELIVERED, or RTO_DELIVERED to be eligible for refund.`,
      statusCode: 400,
      code: 'ORDER_NOT_REFUNDABLE',
    });
  }

  async listForOrder(orderId: string) {
    const order = await ordersService.getOrderById(orderId);
    if (!order) throw new AppError({ message: 'Order not found.', statusCode: 404, code: 'ORDER_NOT_FOUND' });

    let rows;
    try {
      ({ rows } = await pool.query(
        'SELECT * FROM public.payment_refunds WHERE order_id = $1 ORDER BY created_at DESC',
        [orderId]
      ));
    } catch (error) {
      logger.error({ error, orderId }, 'Failed to load refund history');
      throw new AppError({ message: 'Refund history is unavailable.', statusCode: 503, code: 'REFUND_HISTORY_UNAVAILABLE' });
    }

    return rows.map((row) => toRefundDto(row as RefundRow));
  }

  /**
   * METHOD C: PREPAID — PhonePe Refund API
   */
  async createForOrder(
    orderId: string,
    adminId: string,
    input: {
      amount: number;
      idempotencyKey?: string;
      reason?: string;
      itemRefundAmount?: number;
      shippingRefundAmount?: number;
    }
  ) {
    const order = await ordersService.getOrderById(orderId);
    if (!order) throw new AppError({ message: 'Order not found.', statusCode: 404, code: 'ORDER_NOT_FOUND' });
    this.assertRefundEligibility(order);
    if (order.paymentMethod !== 'ONLINE' || order.paymentStatus !== 'PAID') {
      throw new AppError({ message: 'Only successfully paid online orders can be refunded via PhonePe.', statusCode: 400, code: 'ORDER_NOT_REFUNDABLE' });
    }
    if (!Number.isFinite(input.amount) || input.amount <= 0 || Math.abs(input.amount * 100 - Math.round(input.amount * 100)) >= 1e-7) {
      throw new AppError({ message: 'Refund amount must be a positive number with at most two decimal places.', statusCode: 400, code: 'INVALID_REFUND_AMOUNT' });
    }

    const amountPaise = Math.round(input.amount * 100);
    if (amountPaise < 100) {
      throw new AppError({ message: 'Refund amount must be at least ₹1.00 (100 paise).', statusCode: 400, code: 'INVALID_REFUND_AMOUNT' });
    }

    const idempotencyKey = normalizeUuid(input.idempotencyKey);
    const shippingRefundAmount = input.shippingRefundAmount !== undefined ? Number(input.shippingRefundAmount) : 0;
    const itemRefundAmount = input.itemRefundAmount !== undefined ? Number(input.itemRefundAmount) : (input.amount - shippingRefundAmount);

    const merchantRefundId = `DCLRF-${randomUUID().substring(0, 18)}`;
    const client = await pool.connect();
    let row: RefundRow | undefined;
    try {
      await client.query('BEGIN');
      const { rows: paidPayments } = await client.query(
        `SELECT p.id as payment_id, p.amount as payment_amount, p.grand_total, o.status as order_status
         FROM public.orders o
         JOIN public.payments p ON p.order_id = o.id
         WHERE o.id = $1 AND p.status = 'PAID'
         ORDER BY p.created_at DESC
         LIMIT 1
         FOR UPDATE OF o`,
        [orderId]
      );
      const paidRecord = paidPayments[0];
      if (!paidRecord) throw new AppError({ message: 'No paid payment record found for this order.', statusCode: 400, code: 'ORDER_NOT_REFUNDABLE' });
      this.assertRefundEligibility({ ...order, status: paidRecord.order_status });

      const { rows: existingRefunds } = await client.query(
        'SELECT * FROM public.payment_refunds WHERE idempotency_key = $1 LIMIT 1',
        [idempotencyKey]
      );
      if (existingRefunds[0]) {
        const existing = existingRefunds[0] as RefundRow;
        if (existing.order_id !== orderId || Number(existing.amount_paise) !== amountPaise) {
          throw new AppError({ message: 'Idempotency key does not match the existing refund', statusCode: 409, code: 'IDEMPOTENCY_MISMATCH' });
        }
        row = existing;
      } else {
        const { rows: totals } = await client.query(
          `SELECT COALESCE(SUM(amount_paise), 0)::bigint AS reserved_amount
           FROM public.payment_refunds WHERE order_id = $1 AND state <> 'FAILED'`,
          [orderId]
        );
        const reservedAmount = Number(totals[0]?.reserved_amount || 0);
        const orderAmount = Math.round(Number(paidRecord.grand_total ?? paidRecord.payment_amount) * 100);

        const { rows: pendingRefunds } = await client.query(
          "SELECT * FROM public.payment_refunds WHERE order_id = $1 AND state = 'PENDING' ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
          [orderId]
        );
        const pendingRefund = pendingRefunds[0] as RefundRow | undefined;
        const reservedPaiseExcludingPending = pendingRefund
          ? Math.max(0, reservedAmount - Number(pendingRefund.amount_paise))
          : reservedAmount;

        if (reservedPaiseExcludingPending + amountPaise > orderAmount) {
          throw new AppError({
            message: `Refund amount of ₹${input.amount} exceeds the remaining refundable amount of ₹${((orderAmount - reservedPaiseExcludingPending) / 100).toFixed(2)}.`,
            statusCode: 409,
            code: 'REFUND_EXCEEDS_BALANCE',
          });
        }

        if (pendingRefund) {
          const { rows: updated } = await client.query(
            `UPDATE public.payment_refunds
             SET payment_id = $1,
                 merchant_refund_id = $2,
                 idempotency_key = $3,
                 amount_paise = $4,
                 amount = $5,
                 item_refund_amount = $6,
                 shipping_refund_amount = $7,
                 refund_type = 'PHONEPE',
                 state = 'PENDING',
                 updated_at = NOW()
             WHERE id = $8
             RETURNING *`,
            [
              paidRecord.payment_id,
              merchantRefundId,
              idempotencyKey,
              amountPaise,
              input.amount,
              itemRefundAmount,
              shippingRefundAmount,
              pendingRefund.id,
            ]
          );
          row = updated[0] as RefundRow;
        } else {
          const { rows: inserted } = await client.query(
            `INSERT INTO public.payment_refunds (
              id, order_id, payment_id, merchant_refund_id, idempotency_key, amount_paise,
              amount, item_refund_amount, shipping_refund_amount,
              refund_type, state, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'PHONEPE', 'PENDING', NOW(), NOW()) RETURNING *`,
            [
              randomUUID(),
              orderId,
              paidRecord.payment_id,
              merchantRefundId,
              idempotencyKey,
              amountPaise,
              input.amount,
              itemRefundAmount,
              shippingRefundAmount,
            ]
          );
          row = inserted[0] as RefundRow;
        }
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (error instanceof AppError) throw error;
      logger.warn({ error, orderId }, 'PhonePe refund reservation was rejected');
      throw new AppError({ message: 'Refund reservation was rejected.', statusCode: 409, code: 'REFUND_RESERVATION_REJECTED' });
    } finally {
      client.release();
    }

    const rowPayout = (row.payout_details && typeof row.payout_details === 'string')
      ? JSON.parse(row.payout_details)
      : (row.payout_details || {});
    if (row.state !== 'PENDING' || (rowPayout.phonepeRefundId || row.phonepe_refund_id)) return toRefundDto(row);

    const phonePeClient = this.getPhonePeClient();
    try {
      const request = RefundRequest.builder()
        .merchantRefundId(row.merchant_refund_id)
        .originalMerchantOrderId(order.orderNumber || order.id)
        .amount(Number(row.amount_paise))
        .build();
      const response = await phonePeClient.refund(request);

      if (response.amount !== Number(row.amount_paise) || !['PENDING', 'COMPLETED', 'FAILED'].includes(response.state)) {
        throw new Error('PhonePe returned a refund response that did not match the reserved amount.');
      }

      return await this.persistRefundState(row, response.state as RefundRow['state'], response.refundId);
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, orderId, merchantRefundId: row.merchant_refund_id }, 'PhonePe refund submission needs reconciliation');
      throw new AppError({
        message: 'The refund submission outcome is uncertain. Refresh this refund status before retrying.',
        statusCode: 503,
        code: 'REFUND_OUTCOME_UNCERTAIN',
      });
    }
  }

  async refreshForOrder(orderId: string, merchantRefundId: string) {
    const { rows } = await pool.query(
      'SELECT * FROM public.payment_refunds WHERE order_id = $1 AND merchant_refund_id = $2 LIMIT 1',
      [orderId, merchantRefundId]
    );
    const row = rows[0] as RefundRow | undefined;
    if (!row) throw new AppError({ message: 'Refund not found.', statusCode: 404, code: 'REFUND_NOT_FOUND' });
    if (row.state !== 'PENDING') return toRefundDto(row);

    try {
      const status = await this.getPhonePeClient().getRefundStatus(row.merchant_refund_id);
      if (
        status.merchantRefundId !== row.merchant_refund_id ||
        status.amount !== Number(row.amount_paise) ||
        status.originalMerchantOrderId !== (await ordersService.getOrderById(orderId))?.orderNumber
      ) {
        throw new AppError({ message: 'PhonePe refund status did not match the stored refund.', statusCode: 502, code: 'REFUND_STATUS_MISMATCH' });
      }
      if (!['PENDING', 'COMPLETED', 'FAILED'].includes(status.state)) {
        throw new AppError({ message: 'PhonePe returned an unknown refund state.', statusCode: 502, code: 'UNKNOWN_REFUND_STATE' });
      }
      const rowPayout = (row.payout_details && typeof row.payout_details === 'string')
        ? JSON.parse(row.payout_details)
        : (row.payout_details || {});
      return await this.persistRefundState(row, status.state as RefundRow['state'], rowPayout.phonepeRefundId || row.phonepe_refund_id || undefined);
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.warn({ err, orderId, merchantRefundId }, 'PhonePe refund status is not available yet');
      throw new AppError({ message: 'Refund status is still being reconciled. Try again shortly.', statusCode: 503, code: 'REFUND_STATUS_UNAVAILABLE' });
    }
  }

  async handleVerifiedWebhook(input: {
    merchantRefundId?: string;
    originalMerchantOrderId?: string;
    amount: number;
    state: string;
  }): Promise<boolean> {
    if (!input.merchantRefundId || !['COMPLETED', 'FAILED'].includes(input.state)) return false;

    const { rows } = await pool.query(
      'SELECT * FROM public.payment_refunds WHERE merchant_refund_id = $1 LIMIT 1',
      [input.merchantRefundId]
    );
    const row = rows[0] as RefundRow | undefined;
    if (!row) return false;
    const order = await ordersService.getOrderById(row.order_id);
    if (
      !order ||
      order.orderNumber !== input.originalMerchantOrderId ||
      Number(row.amount_paise) !== input.amount
    ) {
      logger.error({ merchantRefundId: input.merchantRefundId }, 'Rejected PhonePe refund callback with mismatched order or amount');
      return false;
    }

    await this.persistRefundState(row, input.state as RefundRow['state'], undefined);
    return true;
  }

  private async persistRefundState(row: RefundRow, state: RefundRow['state'], phonePeRefundId?: string) {
    let updated: RefundRow | undefined;
    try {
      const currentPayout = (row.payout_details && typeof row.payout_details === 'string')
        ? JSON.parse(row.payout_details)
        : (row.payout_details || {});
      const updatedPayout = phonePeRefundId
        ? { ...currentPayout, phonepeRefundId: phonePeRefundId }
        : currentPayout;

      const { rows } = await pool.query(
        `UPDATE public.payment_refunds
         SET state = $1, payout_details = $2, updated_at = NOW()
         WHERE id = $3 AND state = 'PENDING'
         RETURNING *`,
        [state, JSON.stringify(updatedPayout), row.id]
      );
      updated = rows[0] as RefundRow | undefined;
    } catch (error) {
      logger.error({ error, refundId: row.merchant_refund_id }, 'Failed to persist PhonePe refund status');
      throw new AppError({ message: 'Refund status could not be saved. Refresh before retrying.', statusCode: 503, code: 'REFUND_STATUS_PERSIST_FAILED' });
    }

    if (!updated) {
      const { rows } = await pool.query('SELECT * FROM public.payment_refunds WHERE id = $1 LIMIT 1', [row.id]);
      updated = rows[0] as RefundRow | undefined;
    }
    if (!updated) throw new AppError({ message: 'Refund status could not be reloaded.', statusCode: 503, code: 'REFUND_STATUS_UNAVAILABLE' });

    if (updated.state === 'COMPLETED') {
      const { rows: completed } = await pool.query(
        "SELECT amount_paise FROM public.payment_refunds WHERE order_id = $1 AND state = 'COMPLETED'",
        [row.order_id]
      );

      const order = await ordersService.getOrderById(row.order_id);
      const refundedAmount = completed.reduce((total, refund) => total + Number(refund.amount_paise), 0);
      const isFullRefund = (order && refundedAmount >= Math.round(order.summary.total * 100)) || (order && (order.status.startsWith('RETURN_') || order.status.startsWith('RTO_')));
      if (order && isFullRefund) {
        try {
          await pool.query(
            "UPDATE public.payments SET status = 'REFUNDED', updated_at = NOW() WHERE order_id = $1 AND status = 'PAID'",
            [row.order_id]
          );

          if (order && order.status !== 'REFUNDED') {
            await pool.query(
              "UPDATE public.orders SET status = 'REFUNDED', updated_at = NOW() WHERE id = $1",
              [row.order_id]
            );
            await pool.query(
              `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
               VALUES ($1, $2, $3, 'REFUNDED', $4, NOW())`,
              [
                randomUUID(),
                row.order_id,
                order.status,
                `Full refund of ₹${(refundedAmount / 100).toFixed(2)} completed to original payment source via PhonePe. Order marked REFUNDED.`,
              ]
            );
          }
        } catch {
          throw new AppError({ message: 'Full refund completed, but the order payment state could not be saved.', statusCode: 503, code: 'ORDER_REFUND_STATUS_PERSIST_FAILED' });
        }
      }
    }

    return toRefundDto(updated as RefundRow);
  }

  /**
   * METHOD A: COD — Refund Through a Coupon (Store Credit)
   */
  async processCodStoreCreditRefund(
    orderId: string,
    adminId: string,
    input: {
      amount: number;
      itemRefundAmount?: number;
      shippingRefundAmount?: number;
      validityDays?: number;
      customCouponCode?: string;
      minOrderValue?: number;
      reason?: string;
      idempotencyKey?: string;
    }
  ) {
    const order = await ordersService.getOrderById(orderId);
    if (!order) throw new AppError({ message: 'Order not found.', statusCode: 404, code: 'ORDER_NOT_FOUND' });
    this.assertRefundEligibility(order);

    if (!Number.isFinite(input.amount) || input.amount <= 0 || Math.abs(input.amount * 100 - Math.round(input.amount * 100)) >= 1e-7) {
      throw new AppError({ message: 'Refund amount must be a positive number with at most two decimal places.', statusCode: 400, code: 'INVALID_REFUND_AMOUNT' });
    }

    const amountPaise = Math.round(input.amount * 100);
    if (amountPaise < 100) {
      throw new AppError({ message: 'Refund amount must be at least ₹1.00 (100 paise).', statusCode: 400, code: 'INVALID_REFUND_AMOUNT' });
    }

    const validityDays = Number(input.validityDays) > 0 ? Number(input.validityDays) : 90;
    const now = new Date();
    const endDate = new Date(now.getTime() + validityDays * 24 * 60 * 60 * 1000).toISOString();
    const startDate = now.toISOString();

    const idempotencyKey = normalizeUuid(input.idempotencyKey);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Lock the order row to serialize concurrent refund requests
      const { rows: lockedOrders } = await client.query(
        'SELECT id, user_id, status FROM public.orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      if (lockedOrders.length === 0) {
        throw new AppError({ message: 'Order not found.', statusCode: 404, code: 'ORDER_NOT_FOUND' });
      }
      this.assertRefundEligibility({ ...order, status: lockedOrders[0].status });

      // 2. Check idempotency
      const { rows: existingRefunds } = await client.query(
        'SELECT * FROM public.payment_refunds WHERE idempotency_key = $1 LIMIT 1',
        [idempotencyKey]
      );
      if (existingRefunds.length > 0) {
        const existing = existingRefunds[0] as RefundRow;
        if (existing.order_id !== orderId || Number(existing.amount_paise) !== amountPaise) {
          throw new AppError({ message: 'Idempotency key does not match the existing refund request.', statusCode: 409, code: 'IDEMPOTENCY_MISMATCH' });
        }
        await client.query('COMMIT');
        const coupon = existing.coupon_id
          ? (await pool.query('SELECT * FROM public.coupons WHERE id = $1', [existing.coupon_id])).rows[0]
          : null;
        return {
          refund: toRefundDto(existing),
          coupon: coupon ? { id: coupon.id, code: coupon.code, value: Number(coupon.value), validUntil: coupon.end_date } : undefined,
        };
      }

      // 3. Find order's payment record
      const { rows: payRows } = await client.query(
        'SELECT id, grand_total, amount, status, payment_method FROM public.payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
        [orderId]
      );
      const payment = payRows[0];
      if (!payment) {
        throw new AppError({ message: 'No payment record found for this order.', statusCode: 400, code: 'PAYMENT_NOT_FOUND' });
      }

      // 4. Calculate total paid amount and remaining refundable balance
      const orderPaidPaise = Math.round(Number(payment.grand_total ?? payment.amount) * 100);
      const { rows: totals } = await client.query(
        `SELECT COALESCE(SUM(amount_paise), 0)::bigint AS reserved_paise
         FROM public.payment_refunds
         WHERE order_id = $1 AND state <> 'FAILED'`,
        [orderId]
      );
      const reservedPaise = Number(totals[0]?.reserved_paise || 0);

      // Check if there is an existing PENDING refund for this order (e.g. from customer return request)
      const { rows: pendingRefunds } = await client.query(
        "SELECT * FROM public.payment_refunds WHERE order_id = $1 AND state = 'PENDING' ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
        [orderId]
      );
      const pendingRefund = pendingRefunds[0] as RefundRow | undefined;
      const reservedPaiseExcludingPending = pendingRefund
        ? Math.max(0, reservedPaise - Number(pendingRefund.amount_paise))
        : reservedPaise;
      const remainingPaise = orderPaidPaise - reservedPaiseExcludingPending;

      if (remainingPaise <= 0) {
        throw new AppError({ message: 'This order has already been fully refunded.', statusCode: 400, code: 'ORDER_ALREADY_REFUNDED' });
      }

      if (amountPaise > remainingPaise) {
        throw new AppError({
          message: `Requested refund of ₹${input.amount} exceeds remaining refundable balance of ₹${(remainingPaise / 100).toFixed(2)}.`,
          statusCode: 400,
          code: 'REFUND_EXCEEDS_BALANCE',
        });
      }

      // 5. Generate unique coupon code
      let code = input.customCouponCode
        ? input.customCouponCode.trim().toUpperCase()
        : `CREDIT-${randomUUID().substring(0, 8).toUpperCase()}`;

      const { rows: existingCode } = await client.query(
        'SELECT id FROM public.coupons WHERE code = $1 LIMIT 1',
        [code]
      );
      if (existingCode.length > 0) {
        if (input.customCouponCode) {
          throw new AppError({ message: `Coupon code "${code}" already exists. Please choose a different code.`, statusCode: 409, code: 'COUPON_CODE_EXISTS' });
        }
        code = `CREDIT-${randomUUID().substring(0, 8).toUpperCase()}`;
      }

      const couponId = randomUUID();
      await client.query(
        `INSERT INTO public.coupons (
          id, code, type, value, min_order_value, max_discount_amount,
          usage_limit, used_count, start_date, end_date, is_active,
          user_id, source_order_id, created_at, updated_at
        ) VALUES (
          $1, $2, 'FIXED_AMOUNT', $3, $4, NULL,
          1, 0, $5, $6, TRUE,
          $7, $8, NOW(), NOW()
        )`,
        [
          couponId,
          code,
          input.amount,
          input.minOrderValue || 0,
          startDate,
          endDate,
          order.userId || null,
          order.id,
        ]
      );

      const shippingRefundAmount = input.shippingRefundAmount !== undefined ? Number(input.shippingRefundAmount) : 0;
      const itemRefundAmount = input.itemRefundAmount !== undefined ? Number(input.itemRefundAmount) : (input.amount - shippingRefundAmount);

      const couponPayoutDetails = {
        couponId,
        couponCode: code,
        validityDays,
        expiresAt: endDate,
      };

      let refundRecord: RefundRow;
      if (pendingRefund) {
        const { rows: updatedRefund } = await client.query(
          `UPDATE public.payment_refunds
           SET refund_type = 'STORE_CREDIT',
               payout_details = $1,
               state = 'COMPLETED',
               amount = $2,
               amount_paise = $3,
               item_refund_amount = $4,
               shipping_refund_amount = $5,
               updated_at = NOW()
           WHERE id = $6
           RETURNING *`,
          [
            JSON.stringify(couponPayoutDetails),
            input.amount,
            amountPaise,
            itemRefundAmount,
            shippingRefundAmount,
            pendingRefund.id,
          ]
        );
        refundRecord = updatedRefund[0] as RefundRow;
      } else {
        const refundId = randomUUID();
        const merchantRefundId = `STR-REF-${randomUUID().substring(0, 18)}`;
        const { rows: insertedRefund } = await client.query(
          `INSERT INTO public.payment_refunds (
            id, order_id, payment_id, merchant_refund_id, idempotency_key, amount_paise,
            amount, item_refund_amount, shipping_refund_amount,
            refund_type, payout_details, state,
            created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9,
            'STORE_CREDIT', $10, 'COMPLETED',
            NOW(), NOW()
          ) RETURNING *`,
          [
            refundId,
            orderId,
            payment.id,
            merchantRefundId,
            idempotencyKey,
            amountPaise,
            input.amount,
            itemRefundAmount,
            shippingRefundAmount,
            JSON.stringify(couponPayoutDetails),
          ]
        );
        refundRecord = insertedRefund[0] as RefundRow;
      }

      const newTotalReserved = reservedPaiseExcludingPending + amountPaise;
      const isFullRefund = newTotalReserved >= orderPaidPaise || order.status.startsWith('RETURN_');

      if (isFullRefund) {
        await client.query(
          "UPDATE public.orders SET status = 'REFUNDED', updated_at = NOW() WHERE id = $1",
          [orderId]
        );
        await client.query(
          "UPDATE public.payments SET status = 'REFUNDED', updated_at = NOW() WHERE order_id = $1",
          [orderId]
        );
      }

      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          randomUUID(),
          orderId,
          order.status,
          isFullRefund ? 'REFUNDED' : order.status,
          `Admin issued Store Credit Coupon (${code}) for ₹${input.amount}. Valid until ${new Date(endDate).toLocaleDateString('en-IN')}.${isFullRefund ? ' Order fully refunded.' : ' Partial refund.'}`,
        ]
      );

      await client.query('COMMIT');
      return {
        refund: toRefundDto(refundRecord),
        coupon: {
          id: couponId,
          code,
          value: input.amount,
          validUntil: endDate,
        },
      };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * METHOD B: COD — Manual Bank or UPI Refund
   */
  async processCodManualRefund(
    orderId: string,
    adminId: string,
    input: {
      amount: number;
      itemRefundAmount?: number;
      shippingRefundAmount?: number;
      refundType: 'UPI_MANUAL' | 'BANK_MANUAL';
      utrNumber?: string;
      upiId?: string;
      bankDetails?: any;
      notes?: string;
      idempotencyKey?: string;
      state?: 'PENDING' | 'COMPLETED';
    }
  ) {
    const order = await ordersService.getOrderById(orderId);
    if (!order) throw new AppError({ message: 'Order not found.', statusCode: 404, code: 'ORDER_NOT_FOUND' });
    this.assertRefundEligibility(order);

    if (!Number.isFinite(input.amount) || input.amount <= 0 || Math.abs(input.amount * 100 - Math.round(input.amount * 100)) >= 1e-7) {
      throw new AppError({ message: 'Refund amount must be a positive number with at most two decimal places.', statusCode: 400, code: 'INVALID_REFUND_AMOUNT' });
    }

    const amountPaise = Math.round(input.amount * 100);
    if (amountPaise < 100) {
      throw new AppError({ message: 'Refund amount must be at least ₹1.00 (100 paise).', statusCode: 400, code: 'INVALID_REFUND_AMOUNT' });
    }

    const utr = (input.utrNumber || '').trim();
    const targetState = input.state || (utr ? 'COMPLETED' : 'PENDING');
    if (targetState === 'COMPLETED' && (!utr || utr.length < 4)) {
      throw new AppError({ message: 'A valid Transaction Reference Number / UTR is required to mark refund completed.', statusCode: 400, code: 'UTR_REQUIRED' });
    }

    let targetUpi: string | null = null;
    let targetBank: any = null;

    const { rows: pendingRefundsForDetails } = await pool.query(
      "SELECT payout_details FROM public.payment_refunds WHERE order_id = $1 AND state = 'PENDING' ORDER BY created_at DESC LIMIT 1",
      [orderId]
    );
    const pendingDetails = (pendingRefundsForDetails[0]?.payout_details && typeof pendingRefundsForDetails[0].payout_details === 'string')
      ? JSON.parse(pendingRefundsForDetails[0].payout_details)
      : (pendingRefundsForDetails[0]?.payout_details || {});

    if (input.refundType === 'UPI_MANUAL') {
      targetUpi = (input.upiId || pendingDetails?.upiId || '').trim().toLowerCase();
      if (!targetUpi || !UPI_REGEX.test(targetUpi)) {
        throw new AppError({ message: 'A valid UPI ID is required (e.g. name@upi).', statusCode: 400, code: 'INVALID_UPI_ID' });
      }
    } else if (input.refundType === 'BANK_MANUAL') {
      const rawBank = input.bankDetails || (pendingDetails?.accountNumber ? pendingDetails : null);
      if (!rawBank || !rawBank.accountNumber || !rawBank.ifscCode || !rawBank.accountHolderName) {
        throw new AppError({ message: 'Account holder name, account number, and IFSC code are required for bank refund.', statusCode: 400, code: 'BANK_DETAILS_REQUIRED' });
      }
      const ifsc = String(rawBank.ifscCode).trim().toUpperCase();
      if (!IFSC_REGEX.test(ifsc)) {
        throw new AppError({ message: 'Invalid IFSC code format (e.g. HDFC0001234).', statusCode: 400, code: 'INVALID_IFSC' });
      }
      targetBank = {
        accountHolderName: String(rawBank.accountHolderName).trim(),
        accountNumber: String(rawBank.accountNumber).trim(),
        ifscCode: ifsc,
        bankName: rawBank.bankName ? String(rawBank.bankName).trim() : null,
      };
    } else {
      throw new AppError({ message: 'Invalid refund type for manual refund.', statusCode: 400, code: 'INVALID_REFUND_TYPE' });
    }

    const idempotencyKey = normalizeUuid(input.idempotencyKey);
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // 1. Lock order row
      const { rows: lockedOrders } = await client.query(
        'SELECT id, user_id, status FROM public.orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      if (lockedOrders.length === 0) {
        throw new AppError({ message: 'Order not found.', statusCode: 404, code: 'ORDER_NOT_FOUND' });
      }
      this.assertRefundEligibility({ ...order, status: lockedOrders[0].status });

      // 2. Check idempotency
      const { rows: existingRefunds } = await client.query(
        'SELECT * FROM public.payment_refunds WHERE idempotency_key = $1 LIMIT 1',
        [idempotencyKey]
      );
      if (existingRefunds.length > 0) {
        const existing = existingRefunds[0] as RefundRow;
        if (existing.order_id !== orderId || Number(existing.amount_paise) !== amountPaise) {
          throw new AppError({ message: 'Idempotency key does not match the existing refund request.', statusCode: 409, code: 'IDEMPOTENCY_MISMATCH' });
        }
        await client.query('COMMIT');
        return { refund: toRefundDto(existing) };
      }

      // 3. Find order's payment record
      const { rows: payRows } = await client.query(
        'SELECT id, grand_total, amount, status, payment_method FROM public.payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
        [orderId]
      );
      const payment = payRows[0];
      if (!payment) {
        throw new AppError({ message: 'No payment record found for this order.', statusCode: 400, code: 'PAYMENT_NOT_FOUND' });
      }

      // 4. Calculate total paid amount and remaining balance
      const orderPaidPaise = Math.round(Number(payment.grand_total ?? payment.amount) * 100);
      const { rows: totals } = await client.query(
        `SELECT COALESCE(SUM(amount_paise), 0)::bigint AS reserved_paise
         FROM public.payment_refunds
         WHERE order_id = $1 AND state <> 'FAILED'`,
        [orderId]
      );
      const reservedPaise = Number(totals[0]?.reserved_paise || 0);

      // Check if there is an existing PENDING refund for this order
      const { rows: pendingRefunds } = await client.query(
        "SELECT * FROM public.payment_refunds WHERE order_id = $1 AND state = 'PENDING' ORDER BY created_at DESC LIMIT 1 FOR UPDATE",
        [orderId]
      );
      const pendingRefund = pendingRefunds[0] as RefundRow | undefined;
      const reservedPaiseExcludingPending = pendingRefund
        ? Math.max(0, reservedPaise - Number(pendingRefund.amount_paise))
        : reservedPaise;
      const remainingPaise = orderPaidPaise - reservedPaiseExcludingPending;

      if (remainingPaise <= 0) {
        throw new AppError({ message: 'This order has already been fully refunded.', statusCode: 400, code: 'ORDER_ALREADY_REFUNDED' });
      }

      if (amountPaise > remainingPaise) {
        throw new AppError({
          message: `Requested refund of ₹${input.amount} exceeds remaining refundable balance of ₹${(remainingPaise / 100).toFixed(2)}.`,
          statusCode: 400,
          code: 'REFUND_EXCEEDS_BALANCE',
        });
      }

      const shippingRefundAmount = input.shippingRefundAmount !== undefined ? Number(input.shippingRefundAmount) : 0;
      const itemRefundAmount = input.itemRefundAmount !== undefined ? Number(input.itemRefundAmount) : (input.amount - shippingRefundAmount);

      const payoutDetails = input.refundType === 'UPI_MANUAL'
        ? { upiId: targetUpi, ...(utr ? { utrNumber: utr } : {}) }
        : { ...targetBank, ...(utr ? { utrNumber: utr } : {}) };

      let insertedRefundRow: RefundRow;
      if (pendingRefund) {
        const { rows: updatedRefund } = await client.query(
          `UPDATE public.payment_refunds
           SET refund_type = $1,
               payout_details = $2,
               state = $3,
               amount = $4,
               amount_paise = $5,
               item_refund_amount = $6,
               shipping_refund_amount = $7,
               updated_at = NOW()
           WHERE id = $8
           RETURNING *`,
          [
            input.refundType,
            JSON.stringify(payoutDetails),
            targetState,
            input.amount,
            amountPaise,
            itemRefundAmount,
            shippingRefundAmount,
            pendingRefund.id,
          ]
        );
        insertedRefundRow = updatedRefund[0] as RefundRow;
      } else {
        const refundId = randomUUID();
        const merchantRefundId = `COD-REF-${randomUUID().substring(0, 18)}`;
        const { rows: insertedRefund } = await client.query(
          `INSERT INTO public.payment_refunds (
            id, order_id, payment_id, merchant_refund_id, idempotency_key, amount_paise,
            amount, item_refund_amount, shipping_refund_amount,
            refund_type, payout_details, state,
            created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, $9,
            $10, $11, $12,
            NOW(), NOW()
          ) RETURNING *`,
          [
            refundId,
            orderId,
            payment.id,
            merchantRefundId,
            idempotencyKey,
            amountPaise,
            input.amount,
            itemRefundAmount,
            shippingRefundAmount,
            input.refundType,
            JSON.stringify(payoutDetails),
            targetState,
          ]
        );
        insertedRefundRow = insertedRefund[0] as RefundRow;
      }

      const newTotalReserved = reservedPaiseExcludingPending + (targetState === 'COMPLETED' ? amountPaise : 0);
      const isFullRefund = newTotalReserved >= orderPaidPaise || order.status.startsWith('RETURN_');

      if (targetState === 'COMPLETED' && isFullRefund) {
        await client.query(
          "UPDATE public.orders SET status = 'REFUNDED', updated_at = NOW() WHERE id = $1",
          [orderId]
        );
        await client.query(
          "UPDATE public.payments SET status = 'REFUNDED', updated_at = NOW() WHERE order_id = $1",
          [orderId]
        );
      }

      const methodLabel = input.refundType === 'UPI_MANUAL' ? `UPI (${targetUpi})` : `Bank Account (${maskAccountNumber(targetBank?.accountNumber)})`;
      const statusLabel = targetState === 'COMPLETED' ? `completed (UTR: ${utr})` : 'initiated (PENDING)';
      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          randomUUID(),
          orderId,
          order.status,
          (isFullRefund && targetState === 'COMPLETED') ? 'REFUNDED' : order.status,
          `Admin ${statusLabel} COD refund of ₹${input.amount} via ${methodLabel}.${isFullRefund && targetState === 'COMPLETED' ? ' Order fully refunded.' : ''}`,
        ]
      );

      await client.query('COMMIT');
      return { refund: toRefundDto(insertedRefundRow) };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Confirm a PENDING manual refund once bank transfer UTR is verified
   */
  async confirmCodManualRefund(
    orderId: string,
    refundId: string,
    adminId: string,
    input: { utrNumber: string; notes?: string }
  ) {
    const order = await ordersService.getOrderById(orderId);
    if (!order) throw new AppError({ message: 'Order not found.', statusCode: 404, code: 'ORDER_NOT_FOUND' });
    this.assertRefundEligibility(order);

    const utr = (input.utrNumber || '').trim();
    if (!utr || utr.length < 4) {
      throw new AppError({ message: 'A valid Transaction Reference Number / UTR is required.', statusCode: 400, code: 'UTR_REQUIRED' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: lockedOrders } = await client.query(
        'SELECT id, status FROM public.orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      if (lockedOrders.length === 0) {
        throw new AppError({ message: 'Order not found.', statusCode: 404, code: 'ORDER_NOT_FOUND' });
      }
      this.assertRefundEligibility({ ...order, status: lockedOrders[0].status });

      const { rows: refundRows } = await client.query(
        'SELECT * FROM public.payment_refunds WHERE id = $1 AND order_id = $2 FOR UPDATE',
        [refundId, orderId]
      );
      const refund = refundRows[0] as RefundRow | undefined;
      if (!refund) {
        throw new AppError({ message: 'Refund record not found.', statusCode: 404, code: 'REFUND_NOT_FOUND' });
      }
      if (refund.state === 'COMPLETED') {
        await client.query('COMMIT');
        return { refund: toRefundDto(refund) };
      }
      if (refund.state !== 'PENDING') {
        throw new AppError({ message: `Cannot confirm refund in ${refund.state} state.`, statusCode: 400, code: 'INVALID_REFUND_STATE' });
      }

      const currentPayout = (refund.payout_details && typeof refund.payout_details === 'string')
        ? JSON.parse(refund.payout_details)
        : (refund.payout_details || {});
      const updatedPayout = {
        ...currentPayout,
        utrNumber: utr,
      };

      const { rows: updatedRows } = await client.query(
        `UPDATE public.payment_refunds
         SET state = 'COMPLETED', payout_details = $1, error_message = NULL, updated_at = NOW()
         WHERE id = $2 AND state = 'PENDING'
         RETURNING *`,
        [JSON.stringify(updatedPayout), refundId]
      );
      const updatedRefund = updatedRows[0] as RefundRow;

      const { rows: payRows } = await client.query(
        'SELECT grand_total, amount FROM public.payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1',
        [orderId]
      );
      const payment = payRows[0];
      const orderPaidPaise = Math.round(Number(payment?.grand_total ?? payment?.amount ?? 0) * 100);

      const { rows: totals } = await client.query(
        "SELECT COALESCE(SUM(amount_paise), 0)::bigint AS completed_paise FROM public.payment_refunds WHERE order_id = $1 AND state = 'COMPLETED'",
        [orderId]
      );
      const completedPaise = Number(totals[0]?.completed_paise || 0);
      const isFullRefund = completedPaise >= orderPaidPaise;

      if (isFullRefund) {
        await client.query(
          "UPDATE public.orders SET status = 'REFUNDED', updated_at = NOW() WHERE id = $1",
          [orderId]
        );
        await client.query(
          "UPDATE public.payments SET status = 'REFUNDED', updated_at = NOW() WHERE order_id = $1",
          [orderId]
        );
      }

      const refreshedOrder = await ordersService.getOrderById(orderId);
      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          randomUUID(),
          orderId,
          refreshedOrder?.status || 'DELIVERED',
          isFullRefund ? 'REFUNDED' : (refreshedOrder?.status || 'DELIVERED'),
          `Admin confirmed manual refund transfer of ₹${updatedRefund.amount} with UTR: ${utr}.${isFullRefund ? ' Order fully refunded.' : ''}`,
        ]
      );

      await client.query('COMMIT');
      return { refund: toRefundDto(updatedRefund) };
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }
}

export const refundsService = new RefundsService();