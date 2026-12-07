import { CallbackType, Env, StandardCheckoutClient, StandardCheckoutPayRequest } from '@phonepe-pg/pg-sdk-node';
import { createHmac, randomUUID, timingSafeEqual } from 'crypto';
import { config } from '../../config/env';
import { couponService } from '../coupons/coupon.service';
import { ordersService } from '../orders/orders.service';
import { CreateCheckoutSessionInput, ValidateCouponInput, VerifyPaymentInput } from './checkout.schema';
import { AppError } from '../../errors/AppError';
import { logger } from '../../logger';
import { pool } from '../../infrastructure/database';
import { refundsService } from './refunds.service';
import type { OrderPricingSnapshot } from '../orders/orders.service';
import type { AppliedCoupon } from '@dclub/types';
import { roundMoney } from '../coupons/coupon-pricing';

export interface CheckoutSessionResult {
  orderId: string;
  orderNumber: string;
  receiptToken: string;
  paymentMethod: 'ONLINE' | 'COD';
  redirectUrl: string | null;
  phonePeEnv: 'SANDBOX' | 'PRODUCTION';
}

interface PendingCheckoutSession {
  sessionId: string;
  merchantOrderId: string;
  userId: string;
  input: CreateCheckoutSessionInput;
  amount: number;
  expiresAt: number;
  createdAt: string;
  status: 'PENDING' | 'COMPLETED' | 'FAILED';
  orderId?: string;
  summary: {
    total: number;
    subtotal: number;
    shipping: number;
    discount: number;
    tax: number;
    currency: string;
  };
  shippingAddress: any;
  billingAddress: any;
  items: any[];
  pricingSnapshot?: OrderPricingSnapshot;
}

export class CheckoutService {
  private activeSessions = new Map<string, PendingCheckoutSession>();
  private reconciliationTimers = new Map<string, NodeJS.Timeout>();
  private readonly receiptTokenLifetimeMs = 7 * 24 * 60 * 60 * 1000;

  private async findSession(key: string): Promise<PendingCheckoutSession | undefined> {
    const direct = this.activeSessions.get(key);
    if (direct) return direct;
    for (const session of this.activeSessions.values()) {
      if (session.merchantOrderId === key || session.orderId === key) {
        return session;
      }
    }

    try {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key);
      const query = isUuid
        ? 'SELECT session_id, merchant_order_id, user_id, amount, status, session_data, order_id, expires_at FROM public.checkout_sessions WHERE session_id = $1 OR order_id = $1 OR merchant_order_id = $1 LIMIT 1'
        : 'SELECT session_id, merchant_order_id, user_id, amount, status, session_data, order_id, expires_at FROM public.checkout_sessions WHERE merchant_order_id = $1 LIMIT 1';
      const { rows } = await pool.query(query, [key]);
      if (rows[0]) {
        const row = rows[0];
        const data = row.session_data || {};
        const session: PendingCheckoutSession = {
          sessionId: row.session_id,
          merchantOrderId: row.merchant_order_id,
          userId: row.user_id,
          input: data.input,
          amount: Number(row.amount),
          expiresAt: new Date(row.expires_at).getTime(),
          createdAt: data.createdAt || new Date().toISOString(),
          status: row.status,
          orderId: row.order_id || undefined,
          summary: data.summary,
          shippingAddress: data.shippingAddress,
          billingAddress: data.billingAddress,
          items: data.items || [],
          pricingSnapshot: data.pricingSnapshot,
        };
        this.activeSessions.set(session.sessionId, session);
        return session;
      }
    } catch {
      // Graceful fallback if table is not yet migrated
    }

    return undefined;
  }

  private pruneExpiredSessions(): void {
    const cutoff = Date.now() - 3600_000;
    for (const [key, session] of this.activeSessions.entries()) {
      if (session.expiresAt < cutoff) {
        this.activeSessions.delete(key);
      }
    }
  }

  private createReceiptToken(orderId: string): string {
    const payload = Buffer.from(JSON.stringify({
      orderId,
      expiresAt: Date.now() + this.receiptTokenLifetimeMs,
    })).toString('base64url');
    const signature = createHmac('sha256', `${config.JWT_SECRET}:dclub-order-receipt:v1`)
      .update(payload)
      .digest('base64url');
    return `${payload}.${signature}`;
  }

  private isReceiptTokenValid(targetId: string, token: string, allowedAltId?: string): boolean {
    const [payload, suppliedSignature, extra] = token.split('.');
    if (!payload || !suppliedSignature || extra) return false;

    const expectedSignature = createHmac('sha256', `${config.JWT_SECRET}:dclub-order-receipt:v1`)
      .update(payload)
      .digest();
    const actualSignature = Buffer.from(suppliedSignature, 'base64url');
    if (actualSignature.length !== expectedSignature.length || !timingSafeEqual(actualSignature, expectedSignature)) {
      return false;
    }

    try {
      const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { orderId?: string; expiresAt?: number };
      if (!claims.orderId || typeof claims.expiresAt !== 'number' || claims.expiresAt <= Date.now()) {
        return false;
      }
      return claims.orderId === targetId || (Boolean(allowedAltId) && claims.orderId === allowedAltId);
    } catch {
      return false;
    }
  }

  private toSessionSummary(session: PendingCheckoutSession) {
    return {
      id: session.orderId || session.sessionId,
      sessionId: session.sessionId,
      orderNumber: session.merchantOrderId,
      status: session.status === 'COMPLETED' ? 'CONFIRMED' : 'CANCELLED',
      paymentMethod: 'ONLINE',
      paymentStatus: session.status === 'COMPLETED' ? 'PAID' : (session.status === 'PENDING' ? 'PENDING' : 'FAILED'),
      paymentOrderId: null,
      summary: session.summary,
      shippingAddress: session.shippingAddress,
      billingAddress: session.billingAddress,
      items: session.items,
      createdAt: session.createdAt,
    };
  }

  failSession(sessionId: string, _reason?: string): void {
    const session = this.activeSessions.get(sessionId);
    pool.query("UPDATE public.checkout_sessions SET status = 'FAILED', updated_at = NOW() WHERE session_id = $1 OR merchant_order_id = $1", [sessionId]).catch(() => undefined);
    if (session && session.status === 'PENDING') {
      session.status = 'FAILED';
    }
  }

  private getPhonePeClient(): StandardCheckoutClient {
    const { PHONEPE_CLIENT_ID, PHONEPE_CLIENT_SECRET, PHONEPE_CLIENT_VERSION } = config;
    if (!PHONEPE_CLIENT_ID || !PHONEPE_CLIENT_SECRET || !PHONEPE_CLIENT_VERSION) {
      throw new AppError({
        message: 'PhonePe Standard Checkout credentials are not configured.',
        statusCode: 503,
        code: 'PAYMENT_GATEWAY_NOT_CONFIGURED',
      });
    }

    const environment = config.PHONEPE_ENV === 'PRODUCTION' ? Env.PRODUCTION : Env.SANDBOX;
    return StandardCheckoutClient.getInstance(
      PHONEPE_CLIENT_ID,
      PHONEPE_CLIENT_SECRET,
      PHONEPE_CLIENT_VERSION,
      environment
    );
  }

  isConfigured(): boolean {
    return Boolean(
      config.PHONEPE_CLIENT_ID &&
      config.PHONEPE_CLIENT_SECRET &&
      config.PHONEPE_CLIENT_VERSION
    );
  }

  async validateCoupon(input: ValidateCouponInput, userId?: string) {
    return couponService.validate(input.code, input.subtotal, userId);
  }

  private async createOrderFromSession(
    session: PendingCheckoutSession,
    paymentDetails: { gatewayTransactionId?: string; orderNumber?: string }
  ) {
    const existingOrder = await ordersService.getOrderByNumber(session.merchantOrderId);
    if (existingOrder) return existingOrder;

    let pricingSnapshot = session.pricingSnapshot;
    if (!pricingSnapshot) {
      pricingSnapshot = await this.rebuildLegacyPricingSnapshot(session);
      const persisted = await pool.query(
        `UPDATE public.checkout_sessions
         SET session_data = session_data || $1::jsonb, updated_at = NOW()
         WHERE session_id = $2 AND status = 'PENDING'`,
        [JSON.stringify({ pricingSnapshot, appliedCoupon: pricingSnapshot.appliedCoupon }), session.sessionId]
      );
      if (persisted.rowCount !== 1) {
        throw new AppError({
          message: 'The pending checkout could not be safely reconciled. Please contact support with your order reference.',
          statusCode: 409,
          code: 'CHECKOUT_SESSION_RECONCILIATION_CONFLICT',
        });
      }
      session.pricingSnapshot = pricingSnapshot;
    }
    try {
      return await ordersService.createOrder(session.userId, session.input, paymentDetails, pricingSnapshot);
    } catch (error) {
      // The merchant order number is unique; a concurrent verified callback may have committed first.
      const committedOrder = await ordersService.getOrderByNumber(session.merchantOrderId).catch(() => null);
      if (committedOrder) return committedOrder;
      throw error;
    }
  }

  private isSessionPaymentMatched(
    session: PendingCheckoutSession,
    payment: { amount: number; merchantOrderId?: string | null }
  ): boolean {
    return payment.amount === Math.round(Number(session.amount) * 100) &&
      (!payment.merchantOrderId || payment.merchantOrderId === session.merchantOrderId);
  }

  private async rebuildLegacyPricingSnapshot(session: PendingCheckoutSession): Promise<OrderPricingSnapshot> {
    const savedItems = Array.isArray(session.items) ? session.items : [];
    const inputItems = session.input?.items || [];
    if (savedItems.length === 0 || savedItems.length !== inputItems.length || !session.summary) {
      throw new AppError({
        message: 'The saved checkout price details are incomplete and need payment reconciliation.',
        statusCode: 409,
        code: 'CHECKOUT_PRICING_SNAPSHOT_MISSING',
      });
    }

    const currentTrustedItems = await ordersService.resolveTrustedItems(inputItems);
    const trustedItems = currentTrustedItems.map((item, index) => {
      const saved = savedItems[index];
      const unitPrice = Number(saved.unitPrice);
      const quantity = Number(saved.quantity);
      if (
        !saved ||
        saved.productId !== item.productId ||
        !Number.isFinite(unitPrice) || unitPrice <= 0 ||
        !Number.isInteger(quantity) || quantity <= 0
      ) {
        throw new AppError({
          message: 'The saved checkout price details are invalid and need payment reconciliation.',
          statusCode: 409,
          code: 'CHECKOUT_PRICING_SNAPSHOT_INVALID',
        });
      }
      return { ...item, unitPrice, quantity };
    });

    const subtotal = roundMoney(Number(session.summary.subtotal));
    const discount = roundMoney(Number(session.summary.discount));
    const shipping = roundMoney(Number(session.summary.shipping));
    const tax = roundMoney(Number(session.summary.tax));
    const total = roundMoney(Number(session.amount));
    const itemSubtotal = roundMoney(trustedItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0));
    if (
      ![subtotal, discount, shipping, tax, total].every(Number.isFinite) ||
      Math.abs(itemSubtotal - subtotal) > 0.01 ||
      roundMoney(subtotal - discount + shipping + tax) !== total
    ) {
      throw new AppError({
        message: 'The saved checkout totals do not match the amount paid and need payment reconciliation.',
        statusCode: 409,
        code: 'CHECKOUT_PRICING_TOTAL_MISMATCH',
      });
    }

    let appliedCoupon: AppliedCoupon | null = null;
    const couponCode = String(session.input.couponCode || '').trim().toUpperCase();
    if (couponCode) {
      const { rows } = await pool.query(
        'SELECT id, code, type, value FROM public.coupons WHERE code = $1 LIMIT 1',
        [couponCode]
      );
      if (rows[0]) {
        appliedCoupon = {
          id: rows[0].id,
          code: rows[0].code,
          type: rows[0].type,
          value: Number(rows[0].value),
          discountAmount: discount,
          source: 'CODE',
        };
      }
    }

    return {
      trustedItems,
      appliedCoupon,
      subtotal,
      discount,
      shipping,
      tax,
      total,
      currency: session.summary.currency || 'INR',
    };
  }

  async createCheckoutSession(
    userId: string,
    input: CreateCheckoutSessionInput
  ): Promise<CheckoutSessionResult> {
    if (!userId) {
      throw new AppError({
        message: 'Authentication required to checkout.',
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }

    if (input.paymentMethod === 'ONLINE' && !this.isConfigured()) {
      throw new AppError({
        message: 'PhonePe Standard Checkout credentials are not configured.',
        statusCode: 503,
        code: 'PAYMENT_GATEWAY_NOT_CONFIGURED',
      });
    }

    if (input.paymentMethod === 'COD') {
      const order = await ordersService.createOrder(userId, input);
      return {
        orderId: order.id,
        orderNumber: order.orderNumber || order.id,
        receiptToken: this.createReceiptToken(order.id),
        paymentMethod: 'COD',
        redirectUrl: null,
        phonePeEnv: config.PHONEPE_ENV,
      };
    }

    const pricingSnapshot = await ordersService.calculatePricingSnapshot(input.items, input.couponCode, userId);
    const trustedItems = pricingSnapshot.trustedItems;

    const { rows: addrRows } = await pool.query(
      'SELECT * FROM public.addresses WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1',
      [input.addressId, userId]
    );
    const addrRow = addrRows[0];
    if (!addrRow) {
      throw new AppError({
        message: 'Selected delivery address not found in your account.',
        statusCode: 404,
        code: 'ADDRESS_NOT_FOUND',
      });
    }

    const { rows: userRows } = await pool.query(
      'SELECT email, phone, first_name, last_name FROM public.users WHERE id = $1 LIMIT 1',
      [userId]
    );
    const userRow = userRows[0];

    const resolvedShippingAddress = {
      firstName: addrRow.first_name || userRow?.first_name || '',
      lastName: addrRow.last_name || userRow?.last_name || '',
      fullName: `${addrRow.first_name || userRow?.first_name || ''} ${addrRow.last_name || userRow?.last_name || ''}`.trim() || 'Customer',
      email: userRow?.email || '',
      phone: addrRow.phone || userRow?.phone || '',
      addressLine1: addrRow.address_line1 || '',
      addressLine2: addrRow.address_line2 || '',
      landmark: addrRow.landmark || '',
      city: addrRow.city || '',
      state: addrRow.state || '',
      postalCode: addrRow.postal_code || '',
      country: addrRow.country || 'India',
    };

    const { subtotal, appliedCoupon, discount, shipping, total } = pricingSnapshot;
    if (total === 0) {
      const order = await ordersService.createOrder(userId, {
        ...input,
        paymentMethod: 'ONLINE',
      }, {
        gatewayTransactionId: `STORE_CREDIT_${randomUUID().slice(0, 8).toUpperCase()}`,
      }, pricingSnapshot);
      return {
        orderId: order.id,
        orderNumber: order.orderNumber || order.id,
        receiptToken: this.createReceiptToken(order.id),
        paymentMethod: 'ONLINE',
        redirectUrl: null,
        phonePeEnv: config.PHONEPE_ENV,
      };
    }

    const amountInPaise = Math.round(total * 100);

    if (amountInPaise < 100) {
      throw new AppError({
        message: 'The order total must be at least INR 1 for PhonePe checkout.',
        statusCode: 400,
        code: 'INVALID_PAYMENT_AMOUNT',
      });
    }

    const sessionId = (await import('crypto')).randomUUID();
    const merchantOrderId = ordersService.generateOrderNumber();

    const summary = {
      total,
      subtotal,
      shipping,
      discount,
      tax: 0,
      currency: 'INR',
    };

    const session: PendingCheckoutSession = {
      sessionId,
      merchantOrderId,
      userId,
      input,
      amount: total,
      expiresAt: Date.now() + 30 * 60 * 1000,
      createdAt: new Date().toISOString(),
      status: 'PENDING',
      summary,
      shippingAddress: resolvedShippingAddress,
      billingAddress: resolvedShippingAddress,
      items: trustedItems.map((item) => ({
        id: item.productId,
        productId: item.productId,
        productName: item.productName,
        productImage: item.productImage,
        selectedColor: item.selectedColor,
        selectedSize: item.selectedSize,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: roundMoney(item.unitPrice * item.quantity),
      })),
      pricingSnapshot,
    };

    try {
      await pool.query(
        `INSERT INTO public.checkout_sessions (
        session_id, merchant_order_id, user_id, amount, status, session_data, expires_at, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW())
      ON CONFLICT (session_id) DO UPDATE SET
        status = EXCLUDED.status,
        session_data = EXCLUDED.session_data,
        order_id = EXCLUDED.order_id,
        updated_at = NOW()`,
      [
        session.sessionId,
        session.merchantOrderId,
        session.userId,
        session.amount,
        session.status,
        JSON.stringify({
          input: session.input,
          summary: session.summary,
          shippingAddress: session.shippingAddress,
          billingAddress: session.billingAddress,
          items: session.items,
          appliedCoupon: session.pricingSnapshot?.appliedCoupon || null,
          pricingSnapshot: session.pricingSnapshot,
          createdAt: session.createdAt,
        }),
        new Date(session.expiresAt),
      ]
      );
    } catch (err) {
      logger.error({ err, sessionId }, 'Unable to persist checkout price snapshot before payment initialization');
      throw new AppError({
        message: 'Unable to safely save the checkout. Please try again.',
        statusCode: 503,
        code: 'CHECKOUT_SESSION_PERSISTENCE_FAILED',
      });
    }
    this.activeSessions.set(sessionId, session);

    try {
      const redirectUrl = new URL('/checkout', config.FRONTEND_URL || 'http://localhost:3000');
      redirectUrl.searchParams.set('orderId', sessionId);
      redirectUrl.searchParams.set('orderNumber', merchantOrderId);
      const receiptToken = this.createReceiptToken(sessionId);
      redirectUrl.searchParams.set('receiptToken', receiptToken);
      redirectUrl.searchParams.set('gatewayReturn', '1');

      const request = StandardCheckoutPayRequest.builder()
        .merchantOrderId(merchantOrderId)
        .amount(amountInPaise)
        .redirectUrl(redirectUrl.toString())
        .expireAfter(1800)
        .prefillUserLoginDetails(
          (await import('@phonepe-pg/pg-sdk-node')).PrefillUserLoginDetails.builder()
            .phoneNumber((resolvedShippingAddress.phone || '').replace(/[^0-9+]/g, ''))
            .build()
        )
        .build();

      const response = await this.getPhonePeClient().pay(request);
      if (!response.redirectUrl) {
        throw new AppError({
          message: 'PhonePe did not return a checkout URL.',
          statusCode: 502,
          code: 'PAYMENT_GATEWAY_ERROR',
        });
      }
      this.schedulePaymentReconciliation(sessionId, merchantOrderId, response.expireAt);

      return {
        orderId: sessionId,
        orderNumber: merchantOrderId,
        receiptToken,
        paymentMethod: 'ONLINE',
        redirectUrl: response.redirectUrl,
        phonePeEnv: config.PHONEPE_ENV,
      };
    } catch (err: any) {
      this.failSession(sessionId, 'Gateway initialization failed');
      if (err instanceof AppError) throw err;
      logger.error({ err }, 'Unexpected error connecting to PhonePe');
      throw new AppError({
        message: 'Unable to connect to payment gateway. Please try again or choose Cash on Delivery.',
        statusCode: 503,
        code: 'PAYMENT_GATEWAY_UNAVAILABLE',
      });
    }
  }

  async verifyPayment(input: VerifyPaymentInput, userId?: string): Promise<{
    verified: boolean;
    status: 'PAID' | 'FAILED' | 'PENDING';
    message?: string;
    order: any;
  }> {
    const session = await this.findSession(input.orderId);

    if (session) {
      if (session.status === 'COMPLETED' && session.orderId) {
        const order = await ordersService.getOrderById(session.orderId, userId);
        return { verified: true, status: 'PAID', order: this.toReceiptSummary(order) };
      }

      if (session.status === 'FAILED') {
        return {
          verified: false,
          status: 'FAILED',
          message: 'Payment has failed or was cancelled.',
          order: this.toSessionSummary(session),
        };
      }

      try {
        const phonePeOrder = await this.getPhonePeClient().getOrderStatus(session.merchantOrderId);
        if (!this.isSessionPaymentMatched(session, phonePeOrder)) {
          this.failSession(session.sessionId, 'Amount mismatch');
          return {
            verified: false,
            status: 'FAILED',
            message: 'Order amount or identifier mismatch with payment gateway.',
            order: this.toSessionSummary(session),
          };
        }

        if (phonePeOrder.state === 'COMPLETED') {
          this.clearPaymentReconciliation(session.sessionId);
          if (session.status !== 'COMPLETED') {
            const transactionId = phonePeOrder.paymentDetails?.find((p) => p.state === 'COMPLETED')?.transactionId;
            try {
              const order = await this.createOrderFromSession(session, {
                gatewayTransactionId: transactionId || phonePeOrder.orderId,
                orderNumber: session.merchantOrderId,
              });
              session.status = 'COMPLETED';
              session.orderId = order.id;
              pool.query("UPDATE public.checkout_sessions SET status = 'COMPLETED', order_id = $1, updated_at = NOW() WHERE session_id = $2", [order.id, session.sessionId]).catch(() => undefined);
              return { verified: true, status: 'PAID', order: this.toReceiptSummary(order) };
            } catch (createErr: any) {
              if (createErr?.code === 'INSUFFICIENT_STOCK') {
                logger.fatal({ err: createErr, session }, 'CRITICAL: Customer paid on PhonePe but item became OUT OF STOCK before order creation');
                session.status = 'FAILED';
                pool.query("UPDATE public.checkout_sessions SET status = 'OUT_OF_STOCK_REFUND_PENDING', updated_at = NOW() WHERE session_id = $1", [session.sessionId]).catch(() => undefined);
                return {
                  verified: false,
                  status: 'FAILED',
                  message: 'This item went out of stock while completing payment. A full refund is being processed to your original payment method.',
                  order: this.toSessionSummary(session),
                };
              }
              throw createErr;
            }
          } else if (session.orderId) {
            const order = await ordersService.getOrderById(session.orderId, userId);
            return { verified: true, status: 'PAID', order: this.toReceiptSummary(order) };
          }
        }

        if (phonePeOrder.state === 'FAILED') {
          this.clearPaymentReconciliation(session.sessionId);
          this.failSession(session.sessionId, 'Payment declined by gateway');
          return {
            verified: false,
            status: 'FAILED',
            message: 'Payment was declined by your bank or payment provider.',
            order: this.toSessionSummary(session),
          };
        }

        return {
          verified: false,
          status: 'PENDING',
          message: 'Payment is awaiting confirmation from your banking institution.',
          order: this.toSessionSummary(session),
        };
      } catch (err) {
        logger.error({ err, sessionId: session.sessionId }, 'Error verifying payment with PhonePe');
        return {
          verified: false,
          status: 'PENDING',
          message: 'Unable to communicate with payment gateway.',
          order: this.toSessionSummary(session),
        };
      }
    }

    const order = await ordersService.getOrderById(input.orderId, userId) || await ordersService.getOrderByNumber(input.orderId);
    if (!order) {
      throw new AppError({ message: 'Order not found', statusCode: 404, code: 'ORDER_NOT_FOUND' });
    }

    if (order.paymentStatus === 'PAID' || order.paymentStatus === 'REFUNDED') {
      return { verified: true, status: 'PAID', order: this.toReceiptSummary(order) };
    }

    if (order.paymentStatus === 'FAILED') {
      return {
        verified: false,
        status: 'FAILED',
        message: 'Payment has failed or was cancelled.',
        order: this.toReceiptSummary(order),
      };
    }

    if (order.paymentMethod === 'COD') {
      return { verified: true, status: 'PAID', order: this.toReceiptSummary(order) };
    }

    try {
      const phonePeOrder = await this.getPhonePeClient().getOrderStatus(order.orderNumber || order.id);
      if (
        (phonePeOrder.merchantOrderId && phonePeOrder.merchantOrderId !== order.orderNumber) ||
        phonePeOrder.amount !== Math.round(order.summary.total * 100)
      ) {
        logger.error({ orderId: order.id }, 'PhonePe status did not match the expected merchant order and amount');
        return {
          verified: false,
          status: 'FAILED',
          message: 'Order amount or identifier mismatch with payment gateway.',
          order: this.toReceiptSummary(order),
        };
      }

      if (phonePeOrder.state === 'COMPLETED') {
        this.clearPaymentReconciliation(order.id);
        const transactionId = phonePeOrder.paymentDetails?.find((payment) => payment.state === 'COMPLETED')?.transactionId;
        await ordersService.updateOrderPaymentStatus(order.id, 'PAID', transactionId || phonePeOrder.orderId);
        order.paymentStatus = 'PAID';
        order.status = 'CONFIRMED';
        return { verified: true, status: 'PAID', order: this.toReceiptSummary(order) };
      }

      if (phonePeOrder.state === 'FAILED') {
        this.clearPaymentReconciliation(order.id);
        await ordersService.updateOrderPaymentStatus(order.id, 'FAILED', phonePeOrder.orderId);
        order.paymentStatus = 'FAILED';
        order.status = 'CANCELLED';
        return {
          verified: false,
          status: 'FAILED',
          message: 'Payment was declined by your bank or payment provider.',
          order: this.toReceiptSummary(order),
        };
      }

      return {
        verified: false,
        status: 'PENDING',
        message: 'Payment is awaiting confirmation from your banking institution.',
        order: this.toReceiptSummary(order),
      };
    } catch (err) {
      logger.error({ err }, 'Error verifying payment with PhonePe');
      return {
        verified: false,
        status: order.paymentStatus === 'FAILED' ? 'FAILED' : 'PENDING',
        message: 'Unable to communicate with payment gateway.',
        order: this.toReceiptSummary(order),
      };
    }
  }

  async cancelPayment(orderId: string, userId: string): Promise<{ success: boolean }> {
    const session = await this.findSession(orderId);
    if (session) {
      this.clearPaymentReconciliation(session.sessionId);
      if (session.userId === userId) {
        session.status = 'FAILED';
      }
      return { success: true };
    }
    this.clearPaymentReconciliation(orderId);
    const success = await ordersService.cancelPendingOrder(orderId, userId, 'Customer cancelled payment during checkout');
    return { success };
  }

  async getOrderReceipt(orderId: string, receiptToken: string, userId: string) {
    const session = await this.findSession(orderId);
    if (session) {
      if (
        !this.isReceiptTokenValid(session.sessionId, receiptToken, session.merchantOrderId) &&
        !this.isReceiptTokenValid(orderId, receiptToken)
      ) {
        throw new AppError({ message: 'Order receipt access is invalid or expired.', statusCode: 403, code: 'INVALID_RECEIPT_TOKEN' });
      }
      if (session.orderId) {
        const order = await ordersService.getOrderById(session.orderId, userId);
        if (order) return this.toReceiptSummary(order);
      }
      if (session.status === 'PENDING') {
        const result = await this.verifyPayment({ orderId: session.sessionId }, userId);
        if (result.verified && result.order) return this.toReceiptSummary(result.order);
      }
      return this.toSessionSummary(session);
    }

    if (!this.isReceiptTokenValid(orderId, receiptToken)) {
      throw new AppError({ message: 'Order receipt access is invalid or expired.', statusCode: 403, code: 'INVALID_RECEIPT_TOKEN' });
    }

    const order = await ordersService.getOrderById(orderId, userId) || await ordersService.getOrderByNumber(orderId);
    if (!order) {
      throw new AppError({ message: 'Order not found', statusCode: 404, code: 'ORDER_NOT_FOUND' });
    }

    if (order.paymentMethod === 'ONLINE' && order.paymentStatus === 'PENDING') {
      const result = await this.verifyPayment({ orderId }, userId);
      return this.toReceiptSummary(result.order);
    }

    return this.toReceiptSummary(order);
  }

  private toReceiptSummary(order: any) {
    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      paymentOrderId: order.paymentOrderId,
      summary: order.summary || {
        total: Number(order.total) || 0,
        subtotal: Number(order.subtotal) || 0,
        shipping: Number(order.shipping) || 0,
        discount: Number(order.discount) || 0,
        tax: Number(order.tax) || 0,
        currency: order.currency || 'INR',
      },
      shippingAddress: order.shippingAddress,
      billingAddress: order.billingAddress,
      items: order.items || [],
      createdAt: order.createdAt,
    };
  }

  private schedulePaymentReconciliation(orderId: string, merchantOrderId: string, expireAt: number): void {
    this.clearPaymentReconciliation(orderId);

    const delays = [
      22_000,
      ...Array(10).fill(3_000),
      ...Array(10).fill(6_000),
      ...Array(6).fill(10_000),
      ...Array(2).fill(30_000),
    ];
    let attempt = 0;

    const scheduleNext = () => {
      const remainingMs = expireAt - Date.now();
      if (remainingMs <= 0) {
        this.reconciliationTimers.delete(orderId);
        return;
      }

      const delay = delays[attempt] ?? 60_000;
      attempt += 1;
      const timer = setTimeout(async () => {
        try {
          const status = await this.getPhonePeClient().getOrderStatus(merchantOrderId);
          if (status.state === 'COMPLETED' || status.state === 'FAILED') {
            const session = await this.findSession(orderId);
            if (session && session.status === 'PENDING') {
              if (!this.isSessionPaymentMatched(session, status)) {
                logger.fatal({ sessionId: session.sessionId }, 'PhonePe reconciliation returned an unexpected merchant order or amount');
                this.reconciliationTimers.delete(orderId);
                return;
              }
              if (status.state === 'COMPLETED') {
                const transactionId = status.paymentDetails?.find((p) => p.state === 'COMPLETED')?.transactionId;
                const order = await this.createOrderFromSession(session, {
                  gatewayTransactionId: transactionId || status.orderId,
                  orderNumber: session.merchantOrderId,
                });
                session.status = 'COMPLETED';
                session.orderId = order.id;
              } else {
                session.status = 'FAILED';
              }
            } else if (!session) {
              const paymentStatus = status.state === 'COMPLETED' ? 'PAID' : 'FAILED';
              const transactionId = status.paymentDetails?.find((payment) => payment.state === 'COMPLETED')?.transactionId;
              await ordersService.updateOrderPaymentStatus(orderId, paymentStatus, transactionId || status.orderId);
            }
            this.reconciliationTimers.delete(orderId);
            return;
          }
        } catch (err) {
          logger.warn({ err, orderId }, 'PhonePe pending-order reconciliation check failed');
        }

        if (!this.reconciliationTimers.has(orderId)) return;
        scheduleNext();
      }, Math.min(delay, remainingMs));

      timer.unref?.();
      this.reconciliationTimers.set(orderId, timer);
    };

    scheduleNext();
  }

  private clearPaymentReconciliation(orderId: string): void {
    const timer = this.reconciliationTimers.get(orderId);
    if (timer) clearTimeout(timer);
    this.reconciliationTimers.delete(orderId);
  }

  async reconcileStalePendingOrders(): Promise<number> {
    if (!this.isConfigured()) return 0;

    let reconciledCount = 0;
    const now = Date.now();
    for (const [sessionId, session] of this.activeSessions.entries()) {
      if (session.status !== 'PENDING') continue;
      if (now - new Date(session.createdAt).getTime() > 20 * 60 * 1000) {
        try {
          const status = await this.getPhonePeClient().getOrderStatus(session.merchantOrderId);
          if (status.state === 'COMPLETED' || status.state === 'FAILED' || status.state === 'EXPIRED') {
            if (!this.isSessionPaymentMatched(session, status)) {
              logger.fatal({ sessionId }, 'Stale PhonePe reconciliation returned an unexpected merchant order or amount');
              continue;
            }
          }
          if (status.state === 'COMPLETED') {
            const transactionId = status.paymentDetails?.find((p) => p.state === 'COMPLETED')?.transactionId;
            const order = await this.createOrderFromSession(session, {
              gatewayTransactionId: transactionId || status.orderId,
              orderNumber: session.merchantOrderId,
            });
            session.status = 'COMPLETED';
            session.orderId = order.id;
            reconciledCount++;
          } else if (status.state === 'FAILED' || status.state === 'EXPIRED') {
            session.status = 'FAILED';
            reconciledCount++;
          }
        } catch (err) {
          logger.warn({ err, sessionId }, 'Pending checkout session reconciliation skipped');
        }
      }
    }
    this.pruneExpiredSessions();
    return reconciledCount;
  }

  async testCredentials(): Promise<{
    configured: boolean;
    environment: string;
    webhookConfigured: boolean;
    message: string;
  }> {
    if (!this.isConfigured()) {
      return {
        configured: false,
        environment: config.PHONEPE_ENV,
        webhookConfigured: Boolean(config.PHONEPE_WEBHOOK_USERNAME && config.PHONEPE_WEBHOOK_PASSWORD),
        message: 'PhonePe client ID, secret, and version are not fully configured in the API environment.',
      };
    }

    return {
      configured: true,
      environment: config.PHONEPE_ENV,
      webhookConfigured: Boolean(config.PHONEPE_WEBHOOK_USERNAME && config.PHONEPE_WEBHOOK_PASSWORD),
      message: `PhonePe credentials are present for ${config.PHONEPE_ENV}. This diagnostic does not make a payment request.`,
    };
  }

  async handleWebhook(
    _payload: unknown,
    headers?: Record<string, string | string[] | undefined>,
    rawBody?: string
  ): Promise<{ received: boolean; verified: boolean }> {
    try {
      const username = config.PHONEPE_WEBHOOK_USERNAME;
      const password = config.PHONEPE_WEBHOOK_PASSWORD;
      const authorizationHeader = headers?.authorization;
      const authorization = Array.isArray(authorizationHeader)
        ? authorizationHeader[0]
        : authorizationHeader;

      if (!username || !password || !authorization || !rawBody) {
        throw new AppError({
          message: 'PhonePe webhook authentication is not configured or the callback is incomplete.',
          statusCode: 401,
          code: 'INVALID_PAYMENT_WEBHOOK',
        });
      }

      const callback = this.getPhonePeClient().validateCallback(username, password, authorization, rawBody);
      const callbackEvent = (JSON.parse(rawBody) as { event?: string }).event;
      const isRefundEvent = callbackEvent?.startsWith('pg.refund.') || (
        !callbackEvent && [CallbackType.PG_REFUND_COMPLETED, CallbackType.PG_REFUND_FAILED, CallbackType.PG_REFUND_ACCEPTED].includes(callback.type)
      );

      if (isRefundEvent) {
        await refundsService.handleVerifiedWebhook({
          merchantRefundId: callback.payload.merchantRefundId,
          originalMerchantOrderId: callback.payload.originalMerchantOrderId,
          amount: callback.payload.amount,
          state: callback.payload.state,
        });
        logger.info({ callbackEvent, callbackType: callback.type }, 'Processed verified PhonePe refund callback');
        return { received: true, verified: true };
      }

      if (callbackEvent && !['checkout.order.completed', 'checkout.order.failed'].includes(callbackEvent)) {
        return { received: true, verified: true };
      }

      const merchantOrderId = callback.payload.merchantOrderId;
      if (merchantOrderId) {
        const session = await this.findSession(merchantOrderId);
        if (session) {
          if (
            merchantOrderId !== session.merchantOrderId ||
            callback.payload.amount !== Math.round(Number(session.amount) * 100)
          ) {
            logger.error({ sessionId: session.sessionId }, 'Rejected PhonePe session callback with an unexpected merchant order or amount');
            throw new AppError({ message: 'PhonePe callback does not match the checkout session.', statusCode: 400, code: 'PAYMENT_CALLBACK_MISMATCH' });
          }
          if (callback.payload.state === 'COMPLETED' && (!callbackEvent || callbackEvent === 'checkout.order.completed')) {
            this.clearPaymentReconciliation(session.sessionId);
            if (session.status !== 'COMPLETED') {
              const transactionId = callback.payload.paymentDetails?.find((p) => p.state === 'COMPLETED')?.transactionId;
              try {
                const order = await this.createOrderFromSession(session, {
                  gatewayTransactionId: transactionId || callback.payload.orderId,
                  orderNumber: session.merchantOrderId,
                });
                session.status = 'COMPLETED';
                session.orderId = order.id;
                pool.query("UPDATE public.checkout_sessions SET status = 'COMPLETED', order_id = $1, updated_at = NOW() WHERE session_id = $2", [order.id, session.sessionId]).catch(() => undefined);
              } catch (createErr: any) {
                if (createErr?.code === 'INSUFFICIENT_STOCK') {
                  logger.fatal({ err: createErr, session }, 'CRITICAL: PhonePe webhook received payment but item became OUT OF STOCK');
                  session.status = 'FAILED';
                  pool.query("UPDATE public.checkout_sessions SET status = 'OUT_OF_STOCK_REFUND_PENDING', updated_at = NOW() WHERE session_id = $1", [session.sessionId]).catch(() => undefined);
                } else {
                  throw createErr;
                }
              }
            }
          } else if (callback.payload.state === 'FAILED' && (!callbackEvent || callbackEvent === 'checkout.order.failed')) {
            this.clearPaymentReconciliation(session.sessionId);
            session.status = 'FAILED';
          }
          logger.info({ sessionId: session.sessionId, callbackType: callback.type, state: callback.payload.state }, 'Processed verified PhonePe session callback');
          return { received: true, verified: true };
        }
      }

      const order = merchantOrderId ? await ordersService.getOrderByNumber(merchantOrderId) : null;

      if (!order) {
        logger.warn({ merchantOrderId }, 'PhonePe callback referenced an unknown merchant order');
        return { received: true, verified: true };
      }

      if (
        order.paymentMethod !== 'ONLINE' ||
        merchantOrderId !== order.orderNumber ||
        callback.payload.amount !== Math.round(order.summary.total * 100)
      ) {
        logger.error({ orderId: order.id }, 'Rejected PhonePe callback with an unexpected order or amount');
        throw new AppError({ message: 'PhonePe callback does not match the order.', statusCode: 400, code: 'PAYMENT_CALLBACK_MISMATCH' });
      }

      if (callback.payload.state === 'COMPLETED' && (!callbackEvent || callbackEvent === 'checkout.order.completed')) {
        this.clearPaymentReconciliation(order.id);
        const transactionId = callback.payload.paymentDetails?.find((payment) => payment.state === 'COMPLETED')?.transactionId;
        await ordersService.updateOrderPaymentStatus(order.id, 'PAID', transactionId || callback.payload.orderId);
      } else if (callback.payload.state === 'FAILED' && (!callbackEvent || callbackEvent === 'checkout.order.failed')) {
        this.clearPaymentReconciliation(order.id);
        await ordersService.updateOrderPaymentStatus(order.id, 'FAILED', callback.payload.orderId);
      }

      logger.info({ orderId: order.id, callbackType: callback.type, state: callback.payload.state }, 'Processed verified PhonePe callback');
      return { received: true, verified: true };
    } catch (err) {
      logger.warn({ err }, 'Rejected PhonePe callback');
      throw err;
    }
  }

  getPublicConfig() {
    return {
      gateway: 'PHONEPE',
      phonePeEnv: config.PHONEPE_ENV,
      isConfigured: this.isConfigured(),
    };
  }
}

export const checkoutService = new CheckoutService();
