import { randomUUID } from 'crypto';
import type { PoolClient } from 'pg';
import { pool } from '../../infrastructure/database';
import { AppliedCoupon, Order, OrderItem, Payment, PaymentRefund } from '@dclub/types';
import { CreateOrderInput } from './orders.schema';
import { AppError } from '../../errors/AppError';
import { logger } from '../../logger';
import { couponService } from '../coupons/coupon.service';
import { shiprocketService } from '../shipping/shiprocket.service';
import { settingsService } from '../settings/settings.service';
import { roundMoney } from '../coupons/coupon-pricing';

export interface TrustedOrderItem {
  productId: string;
  variantId?: string;
  productName: string;
  productSku?: string;
  variantSku?: string;
  selectedColor?: string;
  selectedSize?: string;
  unitPrice: number;
  quantity: number;
  productImage?: string;
}

export interface OrderPricingSnapshot {
  trustedItems: TrustedOrderItem[];
  appliedCoupon: AppliedCoupon | null;
  subtotal: number;
  discount: number;
  shipping: number;
  tax: number;
  total: number;
  currency: string;
}

export class OrdersService {
  async resolveTrustedItems(inputItems: CreateOrderInput['items']): Promise<TrustedOrderItem[]> {
    const productIds = Array.from(new Set(inputItems.map((item) => item.productId)));
    let products: any[] = [];
    try {
      const result = await pool.query(
        `SELECT p.id, p.name, p.sku, p.status, p.deleted_at, p.selling_price,
                COALESCE(jsonb_agg(to_jsonb(pv)) FILTER (WHERE pv.id IS NOT NULL), '[]'::jsonb) AS product_variants
         FROM public.products p
         LEFT JOIN public.product_variants pv ON pv.product_id = p.id
         WHERE p.id = ANY($1::uuid[])
         GROUP BY p.id`,
        [productIds]
      );
      products = result.rows;
    } catch (error) {
      logger.error({ error }, 'Failed to load catalog prices for checkout');
      throw new AppError({ message: 'Unable to validate current product pricing.', statusCode: 503, code: 'PRICING_UNAVAILABLE' });
    }

    const productById = new Map(products.map((product: any) => [product.id, product]));

    return inputItems.map((item) => {
      const product = productById.get(item.productId) as any;
      if (!product || product.deleted_at || product.status !== 'PUBLISHED') {
        throw new AppError({ message: 'Product is unavailable.', statusCode: 400, code: 'PRODUCT_UNAVAILABLE' });
      }

      const variants = product.product_variants || [];
      let variant: any = null;

      if (item.variantId) {
        variant = variants.find((candidate: any) => candidate.id === item.variantId);
        if (!variant) {
          throw new AppError({ message: `The selected variant for ${product.name} is unavailable.`, statusCode: 400, code: 'PRODUCT_VARIANT_UNAVAILABLE' });
        }
      }

      const unitPrice = Number(variant?.price_override ?? product.selling_price);
      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        throw new AppError({ message: `Product ${product.name} has an invalid selling price.`, statusCode: 400, code: 'INVALID_PRODUCT_PRICE' });
      }

      const variantMedia = Array.isArray(variant?.media) ? variant.media[0] : null;
      const productImage = typeof variantMedia === 'string'
        ? variantMedia
        : (variantMedia?.url || null);

      return {
        productId: item.productId,
        variantId: variant?.id,
        productName: product.name,
        productSku: product.sku,
        variantSku: variant?.sku,
        selectedColor: variant?.color_name || variant?.color_hex || undefined,
        selectedSize: variant?.size_value || undefined,
        unitPrice,
        quantity: item.quantity,
        productImage,
      };
    });
  }

  generateOrderNumber(): string {
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `DCL-${dateStr}-${rand}`;
  }

  async calculatePricingSnapshot(
    inputItems: CreateOrderInput['items'],
    couponCode: string | undefined,
    userId: string
  ): Promise<OrderPricingSnapshot> {
    const trustedItems = await this.resolveTrustedItems(inputItems);
    const subtotal = roundMoney(trustedItems.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0));
    const appliedCoupon = couponCode?.trim()
      ? await couponService.validate(couponCode, subtotal, userId)
      : await couponService.applyActiveStorewideOffer(subtotal);
    const discount = roundMoney(appliedCoupon?.discountAmount || 0);
    const freeShippingThreshold = await settingsService.getFreeShippingThreshold();
    const shipping = subtotal >= freeShippingThreshold || subtotal === 0 || appliedCoupon?.type === 'FREE_SHIPPING' ? 0 : 99;
    const total = Math.max(0, roundMoney(subtotal - discount + shipping));

    return {
      trustedItems,
      appliedCoupon,
      subtotal,
      discount,
      shipping,
      tax: 0,
      total,
      currency: 'INR',
    };
  }

  /**
   * Create an order in the relational orders and order_items tables
   */
  async createOrder(
    userId: string,
    input: CreateOrderInput,
    paymentDetails?: { gatewayTransactionId?: string; orderNumber?: string },
    pricingSnapshot?: OrderPricingSnapshot
  ): Promise<Order> {
    if (!userId) {
      throw new AppError({
        message: 'Authentication required to place an order.',
        statusCode: 401,
        code: 'UNAUTHORIZED',
      });
    }

    const snapshot = pricingSnapshot || await this.calculatePricingSnapshot(input.items, input.couponCode, userId);
    const trustedItems = snapshot.trustedItems;
    const orderNumber = paymentDetails?.orderNumber || this.generateOrderNumber();
    const orderId = randomUUID();

    // 1. Calculate Summary
    const { subtotal, appliedCoupon, discount, shipping, total } = snapshot;
    const now = new Date().toISOString();

    const { rows } = await pool.query(
      'SELECT * FROM public.addresses WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL LIMIT 1',
      [input.addressId, userId]
    );
    const addrRow = rows[0];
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

    if (!resolvedShippingAddress) {
      throw new AppError({
        message: 'Delivery address is required to place an order.',
        statusCode: 400,
        code: 'MISSING_SHIPPING_ADDRESS',
      });
    }

    const initialStatus: Order['status'] = 'CONFIRMED';

    const orderRecord = {
      id: orderId,
      order_number: orderNumber,
      user_id: userId || null,
      status: initialStatus,
      customer_notes: input.customerNotes || null,
      created_at: now,
      updated_at: now,
    };

    const orderItemsRecords = trustedItems.map((item) => ({
      id: randomUUID(),
      order_id: orderId,
      product_id: item.productId,
      variant_id: item.variantId || null,
      product_name: item.productName,
      product_sku: item.productSku || null,
      variant_sku: item.variantSku || null,
      selected_color: item.selectedColor || null,
      selected_size: item.selectedSize || null,
      unit_price: item.unitPrice,
      quantity: item.quantity,
      total_price: roundMoney(item.unitPrice * item.quantity),
      product_image: item.productImage || null,
      created_at: now,
    }));

    const paymentId = randomUUID();
    const isOnlinePaid = input.paymentMethod === 'ONLINE';
    const initialPaymentStatus = isOnlinePaid ? 'PAID' : 'PENDING';
    const paymentRecord = {
      id: paymentId,
      order_id: orderId,
      payment_method: input.paymentMethod,
      gateway: input.paymentMethod === 'COD' ? 'COD' : 'PHONEPE',
      gateway_transaction_id: paymentDetails?.gatewayTransactionId || null,
      subtotal,
      discount_amount: discount,
      shipping_fee: shipping,
      shipping_cost_courier: 0,
      tax_amount: 0,
      grand_total: total,
      amount: total,
      currency: 'INR',
      billing_address: resolvedShippingAddress,
      status: initialPaymentStatus,
      paid_at: isOnlinePaid ? now : null,
      created_at: now,
      updated_at: now,
    };

    // Save to relational database with ACID Concurrency Locking
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Group and sort variant IDs deterministically to eliminate database deadlocks
      const variantQuantities = new Map<string, { quantity: number; productName: string }>();
      for (const item of trustedItems) {
        if (item.variantId) {
          const current = variantQuantities.get(item.variantId) || { quantity: 0, productName: item.productName };
          current.quantity += item.quantity;
          variantQuantities.set(item.variantId, current);
        }
      }

      const sortedVariantIds = Array.from(variantQuantities.keys()).sort();

      for (const variantId of sortedVariantIds) {
        const required = variantQuantities.get(variantId)!;
        const invRes = await client.query(
          'SELECT id, quantity_available FROM public.inventory WHERE variant_id = $1 FOR UPDATE',
          [variantId]
        );
        const inv = invRes.rows[0];
        if (inv && inv.quantity_available < required.quantity) {
          throw new AppError({
            message: `Item "${required.productName}" is out of stock or does not have sufficient quantity.`,
            statusCode: 400,
            code: 'INSUFFICIENT_STOCK',
          });
        }
        if (inv) {
          await client.query(
            'UPDATE public.inventory SET quantity_available = quantity_available - $1, updated_at = NOW() WHERE variant_id = $2',
            [required.quantity, variantId]
          );
        }
      }

      const orderColumns = Object.keys(orderRecord);
      const orderValues = Object.values(orderRecord);
      const orderPlaceholders = orderValues.map((_, index) => `$${index + 1}`).join(', ');
      await client.query(
        `INSERT INTO public.orders (${orderColumns.join(', ')}) VALUES (${orderPlaceholders})`,
        orderValues
      );

      if (orderItemsRecords.length > 0) {
        const itemColumns = Object.keys(orderItemsRecords[0]);
        const itemValues = orderItemsRecords.flatMap((record) => Object.values(record));
        const itemPlaceholders = orderItemsRecords.map((_, rowIndex) =>
          `(${itemColumns.map((__, columnIndex) => `$${rowIndex * itemColumns.length + columnIndex + 1}`).join(', ')})`
        ).join(', ');
        await client.query(
          `INSERT INTO public.order_items (${itemColumns.join(', ')}) VALUES ${itemPlaceholders}`,
          itemValues
        );
      }

      await client.query(
        `INSERT INTO public.payments (
          id, order_id, payment_method, gateway, gateway_transaction_id,
          subtotal, discount_amount, shipping_fee, shipping_cost_courier, tax_amount, grand_total,
          amount, currency, billing_address, status, paid_at, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)`,
        [
          paymentRecord.id,
          paymentRecord.order_id,
          paymentRecord.payment_method,
          paymentRecord.gateway,
          paymentRecord.gateway_transaction_id,
          paymentRecord.subtotal,
          paymentRecord.discount_amount,
          paymentRecord.shipping_fee,
          paymentRecord.shipping_cost_courier,
          paymentRecord.tax_amount,
          paymentRecord.grand_total,
          paymentRecord.amount,
          paymentRecord.currency,
          JSON.stringify(paymentRecord.billing_address || {}),
          paymentRecord.status,
          paymentRecord.paid_at,
          paymentRecord.created_at,
          paymentRecord.updated_at,
        ]
      );

      const historyId = randomUUID();
      const initialNotes = input.paymentMethod === 'COD'
        ? 'Order placed with Cash on Delivery'
        : 'Order placed and paid via PhonePe';
      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, NULL, $3, $4, NOW())`,
        [historyId, orderId, orderRecord.status, initialNotes]
      );

      if (appliedCoupon?.id) {
        const couponCheck = await client.query(
          'SELECT id, usage_limit, used_count FROM public.coupons WHERE id = $1 FOR UPDATE',
          [appliedCoupon.id]
        );
        const cRow = couponCheck.rows[0];
        if (cRow && cRow.usage_limit != null && Number(cRow.used_count || 0) >= Number(cRow.usage_limit)) {
          throw new AppError({
            message: 'Coupon usage limit has been reached.',
            statusCode: 400,
            code: 'COUPON_USAGE_LIMIT_REACHED',
          });
        }
        await client.query(
          `INSERT INTO public.coupon_usage (id, coupon_id, user_id, order_id, discount_applied, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [randomUUID(), appliedCoupon.id, userId || null, orderId, discount]
        );
        await client.query(
          'UPDATE public.coupons SET used_count = used_count + 1, updated_at = NOW() WHERE id = $1',
          [appliedCoupon.id]
        );
      }

      await client.query('COMMIT');
    } catch (dbErr) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (dbErr instanceof AppError) throw dbErr;
      logger.error({ dbErr, orderId, userId }, 'Failed to persist order to database');
      throw new AppError({
        message: 'Could not place order. Please try again.',
        statusCode: 500,
        code: 'ORDER_CREATION_FAILED',
      });
    } finally {
      client.release();
    }

    const initialCoupon = appliedCoupon ? { couponId: appliedCoupon.id, couponCode: appliedCoupon.code } : undefined;
    const orderDto = this.mapToOrderDto(orderRecord, orderItemsRecords, undefined, [paymentRecord], undefined, undefined, initialCoupon);
    shiprocketService.pushOrder(orderDto).catch((pushErr) => {
      logger.error({ pushErr, orderId }, 'Background Shiprocket pushOrder failed');
    });
    return orderDto;
  }

  /**
   * Get all placed orders for a customer (excludes failed payment attempts and abandoned checkout sessions)
   */
  async getUserOrders(userId: string): Promise<Order[]> {
    try {
      const { rows: dbOrders } = await pool.query(
        `SELECT o.* 
         FROM public.orders o
         LEFT JOIN LATERAL (
           SELECT status, payment_method FROM public.payments WHERE order_id = o.id ORDER BY created_at DESC LIMIT 1
         ) p ON TRUE
         WHERE o.user_id = $1 
           AND (p.status IS NULL OR p.status <> 'FAILED') 
           AND NOT (p.payment_method IS NOT NULL AND p.payment_method <> 'COD' AND p.status = 'PENDING')
         ORDER BY o.created_at DESC`,
        [userId]
      );

      if (!dbOrders || dbOrders.length === 0) {
        return [];
      }

      const orderIds = dbOrders.map((o) => o.id);
      const [itemsRes, paymentsRes, refundsRes, couponsRes] = await Promise.all([
        pool.query('SELECT * FROM public.order_items WHERE order_id = ANY($1::uuid[])', [orderIds]),
        pool.query('SELECT * FROM public.payments WHERE order_id = ANY($1::uuid[]) ORDER BY created_at DESC', [orderIds]),
        pool.query('SELECT * FROM public.payment_refunds WHERE order_id = ANY($1::uuid[]) ORDER BY created_at DESC', [orderIds]),
        pool.query(`
          SELECT cu.order_id, cu.coupon_id, c.code AS coupon_code
          FROM public.coupon_usage cu
          JOIN public.coupons c ON c.id = cu.coupon_id
          WHERE cu.order_id = ANY($1::uuid[])
        `, [orderIds]),
      ]);

      const itemsMap = new Map<string, any[]>();
      itemsRes.rows.forEach((item) => {
        const list = itemsMap.get(item.order_id) || [];
        list.push(item);
        itemsMap.set(item.order_id, list);
      });

      const paymentsMap = new Map<string, any[]>();
      paymentsRes.rows.forEach((p) => {
        const list = paymentsMap.get(p.order_id) || [];
        list.push(p);
        paymentsMap.set(p.order_id, list);
      });

      const refundsMap = new Map<string, any[]>();
      refundsRes.rows.forEach((r) => {
        const list = refundsMap.get(r.order_id) || [];
        list.push(r);
        refundsMap.set(r.order_id, list);
      });

      const couponsMap = new Map<string, { couponId?: string; couponCode?: string }>();
      couponsRes.rows.forEach((c) => {
        couponsMap.set(c.order_id, { couponId: c.coupon_id, couponCode: c.coupon_code });
      });

      return dbOrders.map((o) =>
        this.mapToOrderDto(
          o,
          itemsMap.get(o.id) || [],
          undefined,
          paymentsMap.get(o.id) || [],
          undefined,
          refundsMap.get(o.id) || [],
          couponsMap.get(o.id)
        )
      );
    } catch (err) {
      logger.error({ err, userId }, 'Error querying user orders');
      return [];
    }
  }

  async getOrderById(orderId: string, userId?: string): Promise<Order | null> {
    try {
      const values: unknown[] = [orderId];
      const userFilter = userId ? ' AND user_id = $2' : '';
      if (userId) values.push(userId);
      const { rows } = await pool.query(
        `SELECT * FROM public.orders WHERE id = $1${userFilter} LIMIT 1`,
        values
      );
      let order = rows[0];
      if (!order) return null;

      // If viewing from admin (!userId) and order is active,
      // refresh from Shiprocket so manual AWB assignments and manual cancellations in Shiprocket are immediately reflected on refresh.
      if (!userId && (order.shiprocket_order_id || order.status === 'CONFIRMED') && order.status !== 'DELIVERED' && order.status !== 'CANCELLED') {
        try {
          await shiprocketService.syncOrderDetails(order.id);
          const { rows: refreshed } = await pool.query(
            'SELECT * FROM public.orders WHERE id = $1 LIMIT 1',
            [order.id]
          );
          if (refreshed[0]) {
            order = refreshed[0];
          }
        } catch {
          // Non-blocking sync fallback
        }
      }

      const [itemsRes, historyRes, paymentsRes, refundsRes, couponRes] = await Promise.all([
        pool.query('SELECT * FROM public.order_items WHERE order_id = $1', [order.id]),
        pool.query('SELECT * FROM public.order_status_history WHERE order_id = $1 ORDER BY created_at ASC', [order.id]),
        pool.query('SELECT * FROM public.payments WHERE order_id = $1 ORDER BY created_at DESC', [order.id]),
        pool.query('SELECT * FROM public.payment_refunds WHERE order_id = $1 ORDER BY created_at DESC', [order.id]),
        pool.query(`
          SELECT cu.coupon_id, c.code AS coupon_code
          FROM public.coupon_usage cu
          JOIN public.coupons c ON c.id = cu.coupon_id
          WHERE cu.order_id = $1
          LIMIT 1
        `, [order.id]),
      ]);

      return this.mapToOrderDto(
        order,
        itemsRes.rows,
        historyRes.rows,
        paymentsRes.rows,
        undefined,
        refundsRes.rows,
        couponRes.rows[0] ? { couponId: couponRes.rows[0].coupon_id, couponCode: couponRes.rows[0].coupon_code } : undefined
      );
    } catch (err) {
      logger.error({ err, orderId }, 'Error retrieving order by ID');
      return null;
    }
  }

  async getOrderByNumber(orderNumber: string): Promise<Order | null> {
    try {
      const { rows } = await pool.query('SELECT * FROM public.orders WHERE order_number = $1 LIMIT 1', [orderNumber]);
      let order = rows[0];
      if (!order) return null;

      if ((order.shiprocket_order_id || order.status === 'CONFIRMED') && order.status !== 'DELIVERED' && order.status !== 'CANCELLED') {
        try {
          await shiprocketService.syncOrderDetails(order.id);
          const { rows: refreshed } = await pool.query(
            'SELECT * FROM public.orders WHERE id = $1 LIMIT 1',
            [order.id]
          );
          if (refreshed[0]) {
            order = refreshed[0];
          }
        } catch {
          // Non-blocking sync fallback
        }
      }

      const [itemsRes, historyRes, paymentsRes, refundsRes, couponRes] = await Promise.all([
        pool.query('SELECT * FROM public.order_items WHERE order_id = $1', [order.id]),
        pool.query('SELECT * FROM public.order_status_history WHERE order_id = $1 ORDER BY created_at ASC', [order.id]),
        pool.query('SELECT * FROM public.payments WHERE order_id = $1 ORDER BY created_at DESC', [order.id]),
        pool.query('SELECT * FROM public.payment_refunds WHERE order_id = $1 ORDER BY created_at DESC', [order.id]),
        pool.query(`
          SELECT cu.coupon_id, c.code AS coupon_code
          FROM public.coupon_usage cu
          JOIN public.coupons c ON c.id = cu.coupon_id
          WHERE cu.order_id = $1
          LIMIT 1
        `, [order.id]),
      ]);

      return this.mapToOrderDto(
        order,
        itemsRes.rows,
        historyRes.rows,
        paymentsRes.rows,
        undefined,
        refundsRes.rows,
        couponRes.rows[0] ? { couponId: couponRes.rows[0].coupon_id, couponCode: couponRes.rows[0].coupon_code } : undefined
      );
    } catch (err) {
      logger.error({ err, orderNumber }, 'Error retrieving order by number');
      return null;
    }
  }

  /**
   * Update payment status and order status transactionally, maintaining history and restoring inventory on failure
   */
  async updateOrderPaymentStatus(
    orderId: string,
    paymentStatus: 'PAID' | 'FAILED',
    paymentOrderId?: string,
    notes?: string
  ): Promise<void> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: orderRows } = await client.query(
        'SELECT id, status FROM public.orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      const order = orderRows[0];
      if (!order) {
        await client.query('ROLLBACK');
        return;
      }

      const { rows: paymentRows } = await client.query(
        'SELECT id, status FROM public.payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
        [orderId]
      );
      const payment = paymentRows[0];
      const currentPaymentStatus = payment?.status;

      if (currentPaymentStatus === paymentStatus) {
        await client.query('COMMIT');
        return;
      }

      if ((currentPaymentStatus === 'PAID' || currentPaymentStatus === 'REFUNDED') && paymentStatus === 'FAILED') {
        logger.warn({ orderId, currentPaymentStatus }, 'Attempted to mark paid/refunded order as FAILED. Ignored.');
        await client.query('COMMIT');
        return;
      }

      const newOrderStatus = paymentStatus === 'PAID' ? 'CONFIRMED' : 'CANCELLED';
      const historyNotes = notes || (paymentStatus === 'PAID'
        ? 'Payment verified and confirmed'
        : 'Payment authorization declined by bank');

      const isPaid = paymentStatus === 'PAID';
      await client.query(
        `UPDATE public.orders
         SET status = $1::order_status, updated_at = NOW()
         WHERE id = $2`,
        [newOrderStatus, orderId]
      );

      await client.query(
        `UPDATE public.payments
         SET status = $1,
             gateway_transaction_id = COALESCE($2, gateway_transaction_id),
             paid_at = ${isPaid ? 'NOW()' : 'paid_at'},
             updated_at = NOW()
         WHERE order_id = $3`,
        [paymentStatus, paymentOrderId || null, orderId]
      );

      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [randomUUID(), orderId, order.status, newOrderStatus, historyNotes]
      );

      if (paymentStatus === 'FAILED' && order.status !== 'CANCELLED') {
        const { rows: items } = await client.query(
          'SELECT variant_id, quantity FROM public.order_items WHERE order_id = $1 AND variant_id IS NOT NULL',
          [orderId]
        );
        for (const item of items) {
          await client.query(
            'UPDATE public.inventory SET quantity_available = quantity_available + $1, updated_at = NOW() WHERE variant_id = $2',
            [item.quantity, item.variant_id]
          );
        }
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      logger.error({ err, orderId, paymentStatus }, 'Failed to update order payment status in database');
      throw new AppError({
        message: 'Could not persist the verified payment status.',
        statusCode: 503,
        code: 'PAYMENT_STATUS_PERSIST_FAILED',
      });
    } finally {
      client.release();
    }
  }

  /**
   * Explicitly cancel an uncompleted/pending checkout order and restore inventory
   */
  async cancelPendingOrder(orderId: string, userId?: string, reason?: string): Promise<boolean> {
    const userFilter = userId ? ' AND user_id = $2' : '';
    const params: any[] = [orderId];
    if (userId) params.push(userId);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: orderRows } = await client.query(
        `SELECT id, status FROM public.orders WHERE id = $1${userFilter ? ' AND user_id = $2' : ''} FOR UPDATE`,
        params
      );
      const order = orderRows[0];
      if (!order) {
        await client.query('ROLLBACK');
        return false;
      }

      const { rows: paymentRows } = await client.query(
        'SELECT id, status FROM public.payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1 FOR UPDATE',
        [orderId]
      );
      const payment = paymentRows[0];
      const currentPaymentStatus = payment?.status;

      if (currentPaymentStatus === 'PAID') {
        await client.query('ROLLBACK');
        return false;
      }

      if (order.status === 'CANCELLED' && currentPaymentStatus === 'FAILED') {
        await client.query('COMMIT');
        return true;
      }

      await client.query(
        `UPDATE public.orders 
         SET status = 'CANCELLED', updated_at = NOW()
         WHERE id = $1`,
        [orderId]
      );

      await client.query(
        `UPDATE public.payments
         SET status = 'FAILED', updated_at = NOW()
         WHERE order_id = $1`,
        [orderId]
      );

      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, 'CANCELLED', $4, NOW())`,
        [randomUUID(), orderId, order.status, reason || 'Checkout payment cancelled by customer']
      );

      if (order.status !== 'CANCELLED') {
        const { rows: items } = await client.query(
          'SELECT variant_id, quantity FROM public.order_items WHERE order_id = $1 AND variant_id IS NOT NULL',
          [orderId]
        );
        for (const item of items) {
          await client.query(
            'UPDATE public.inventory SET quantity_available = quantity_available + $1, updated_at = NOW() WHERE variant_id = $2',
            [item.quantity, item.variant_id]
          );
        }
        const { rows: usages } = await client.query(
          'SELECT coupon_id FROM public.coupon_usage WHERE order_id = $1',
          [orderId]
        );
        for (const usage of usages) {
          await client.query(
            'DELETE FROM public.coupon_usage WHERE order_id = $1 AND coupon_id = $2',
            [orderId, usage.coupon_id]
          );
          await client.query(
            'UPDATE public.coupons SET used_count = GREATEST(0, used_count - 1), updated_at = NOW() WHERE id = $1',
            [usage.coupon_id]
          );
        }
      }

      await client.query('COMMIT');
      return true;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      logger.error({ err, orderId }, 'Error cancelling pending order');
      throw err;
    } finally {
      client.release();
    }
  }

  private mapToOrderDto(
    rawOrder: any,
    rawItems: any[],
    rawHistory?: any[],
    rawPayments?: any[],
    rawShipments?: any[],
    rawRefunds?: any[],
    rawCoupon?: { couponId?: string; couponCode?: string }
  ): Order {
    const items: OrderItem[] = (rawItems || []).map((i) => ({
      id: i.id,
      orderId: i.order_id,
      productId: i.product_id,
      productName: i.product_name,
      productSku: i.product_sku,
      variantSku: i.variant_sku,
      selectedColor: i.selected_color,
      selectedSize: i.selected_size,
      unitPrice: Number(i.unit_price) || 0,
      quantity: Number(i.quantity) || 1,
      totalPrice: Number(i.total_price) || 0,
      productImage: i.product_image,
    }));

    const statusHistory = (rawHistory || []).map((h) => ({
      id: h.id,
      orderId: h.order_id,
      previousStatus: h.previous_status || null,
      newStatus: h.new_status,
      notes: h.notes || null,
      createdAt: h.created_at,
    }));

    const payments: Payment[] = (rawPayments || []).map((p) => ({
      id: p.id,
      orderId: p.order_id,
      paymentMethod: p.payment_method || 'ONLINE',
      gateway: p.gateway,
      gatewayTransactionId: p.gateway_transaction_id || undefined,
      subtotal: Number(p.subtotal) || 0,
      discountAmount: Number(p.discount_amount) || 0,
      shippingFee: Number(p.shipping_fee) || 0,
      shippingCostCourier: Number(p.shipping_cost_courier) || 0,
      taxAmount: Number(p.tax_amount) || 0,
      grandTotal: Number(p.grand_total ?? p.amount) || 0,
      amount: Number(p.amount) || 0,
      currency: p.currency || 'INR',
      billingAddress: p.billing_address || undefined,
      status: p.status,
      paidAt: p.paid_at || undefined,
      errorMessage: p.error_message || undefined,
      createdAt: p.created_at,
      updatedAt: p.updated_at,
    }));

    const refunds: PaymentRefund[] = (rawRefunds || []).map((r) => {
      const payout = (r.payout_details && typeof r.payout_details === 'string')
        ? JSON.parse(r.payout_details)
        : (r.payout_details || {});
      const upiId = payout.upiId || r.upi_id || undefined;
      const utrNumber = payout.utrNumber || r.utr_number || undefined;
      const phonePeRefundId = payout.phonepeRefundId || r.phonepe_refund_id || undefined;
      const couponId = payout.couponId || r.coupon_id || undefined;
      const couponCode = payout.couponCode || r.coupon_code || undefined;
      const bankDetails = payout.accountNumber ? payout : (r.bank_details || undefined);

      return {
        id: r.id,
        orderId: r.order_id,
        paymentId: r.payment_id || undefined,
        merchantRefundId: r.merchant_refund_id,
        phonePeRefundId,
        amountPaise: Number(r.amount_paise) || 0,
        amount: Number(r.amount) || (Number(r.amount_paise) / 100),
        itemRefundAmount: Number(r.item_refund_amount) || 0,
        shippingRefundAmount: Number(r.shipping_refund_amount) || 0,
        state: r.state,
        refundType: r.refund_type || 'PHONEPE',
        couponId,
        couponCode,
        payoutDetails: Object.keys(payout).length > 0 ? payout : undefined,
        utrNumber,
        upiId,
        bankDetails,
        errorMessage: r.error_message || undefined,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      };
    });

    const primaryPayment = payments[0];
    const orderAddress = primaryPayment?.billingAddress || (rawOrder as any).shipping_address_snapshot || (rawOrder as any).shipping_address;

    return {
      id: rawOrder.id,
      orderNumber: rawOrder.order_number,
      userId: rawOrder.user_id,
      status: rawOrder.status,
      couponId: rawCoupon?.couponId || undefined,
      paymentStatus: (primaryPayment?.status as 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED') || 'PENDING',
      paymentMethod: (primaryPayment?.paymentMethod as 'ONLINE' | 'COD') || 'ONLINE',
      paymentGateway: primaryPayment?.gateway || 'PHONEPE',
      paymentOrderId: primaryPayment?.gatewayTransactionId || undefined,
      items,
      payments,
      shipments: (rawOrder.awb_code || rawOrder.tracking_number || rawOrder.shiprocket_order_id) ? [{
        id: rawOrder.id,
        orderId: rawOrder.id,
        carrier: rawOrder.carrier || null,
        trackingNumber: rawOrder.tracking_number || rawOrder.awb_code || null,
        awbCode: rawOrder.awb_code || null,
        shiprocketOrderId: rawOrder.shiprocket_order_id || null,
        shiprocketShipmentId: rawOrder.shiprocket_shipment_id || null,
        status: rawOrder.shipment_status || rawOrder.status,
        pickupStatus: rawOrder.pickup_status || null,
        createdAt: rawOrder.created_at,
        updatedAt: rawOrder.updated_at,
      }] : [],
      trackingNumber: rawOrder.tracking_number || rawOrder.awb_code || null,
      carrier: rawOrder.carrier || null,
      awbCode: rawOrder.awb_code || null,
      shipmentStatus: rawOrder.shipment_status || null,
      shiprocketOrderId: rawOrder.shiprocket_order_id || null,
      shiprocketShipmentId: rawOrder.shiprocket_shipment_id || null,
      refunds,
      shippingAddress: orderAddress,
      billingAddress: primaryPayment?.billingAddress || orderAddress,
      returnReason: rawOrder.return_reason || undefined,
      returnNotes: rawOrder.return_notes || undefined,
      returnRequestedAt: rawOrder.return_requested_at || undefined,
      statusHistory,
      summary: {
        subtotal: Number(primaryPayment?.subtotal ?? rawOrder.subtotal ?? 0),
        discount: Number(primaryPayment?.discountAmount ?? rawOrder.discount_total ?? rawOrder.discount ?? 0),
        tax: Number(primaryPayment?.taxAmount ?? rawOrder.tax_total ?? rawOrder.tax ?? 0),
        shipping: Number(primaryPayment?.shippingFee ?? rawOrder.shipping_total ?? rawOrder.shipping ?? 0),
        total: Number(primaryPayment?.grandTotal ?? primaryPayment?.amount ?? rawOrder.grand_total ?? rawOrder.total ?? 0),
        currency: primaryPayment?.currency || rawOrder.currency || 'INR',
      },
      couponCode: rawCoupon?.couponCode || undefined,
      customerNotes: rawOrder.customer_notes,
      customerEmail: (primaryPayment?.billingAddress as any)?.email || (rawOrder as any).user_email || undefined,
      createdAt: rawOrder.created_at,
      updatedAt: rawOrder.updated_at,
    };
  }

  /**
   * List all orders for admin
   */
  async listAllOrders(options?: { status?: string; search?: string; limit?: number }): Promise<any[]> {
    try {
      const values: unknown[] = [];
      const whereConditions: string[] = [];

      if (options?.status && options.status !== 'ALL') {
        values.push(options.status);
        whereConditions.push(`o.status = $${values.length}`);
      }

      if (options?.search && options.search.trim()) {
        values.push(`%${options.search.trim()}%`);
        const searchIdx = values.length;
        whereConditions.push(`(
          o.order_number ILIKE $${searchIdx}
          OR EXISTS (
            SELECT 1 FROM public.payments p 
            WHERE p.order_id = o.id 
              AND (
                p.billing_address->>'fullName' ILIKE $${searchIdx}
                OR p.billing_address->>'phone' ILIKE $${searchIdx}
                OR p.gateway_transaction_id ILIKE $${searchIdx}
              )
          )
        )`);
      }

      const whereClause = whereConditions.length > 0 ? `WHERE ${whereConditions.join(' AND ')}` : '';
      let limitClause = '';
      if (options?.limit) {
        values.push(options.limit);
        limitClause = `LIMIT $${values.length}`;
      }

      const { rows: dbOrders } = await pool.query(
        `SELECT o.* FROM public.orders o ${whereClause} ORDER BY o.created_at DESC ${limitClause}`,
        values
      );

      if (!dbOrders || dbOrders.length === 0) {
        return [];
      }

      const orderIds = dbOrders.map((o) => o.id);
      const [itemsRes, paymentsRes, refundsRes, couponsRes] = await Promise.all([
        pool.query('SELECT * FROM public.order_items WHERE order_id = ANY($1::uuid[])', [orderIds]),
        pool.query('SELECT * FROM public.payments WHERE order_id = ANY($1::uuid[]) ORDER BY created_at DESC', [orderIds]),
        pool.query('SELECT * FROM public.payment_refunds WHERE order_id = ANY($1::uuid[]) ORDER BY created_at DESC', [orderIds]),
        pool.query(`
          SELECT cu.order_id, cu.coupon_id, c.code AS coupon_code
          FROM public.coupon_usage cu
          JOIN public.coupons c ON c.id = cu.coupon_id
          WHERE cu.order_id = ANY($1::uuid[])
        `, [orderIds]),
      ]);

      const itemsMap = new Map<string, any[]>();
      itemsRes.rows.forEach((item) => {
        const list = itemsMap.get(item.order_id) || [];
        list.push(item);
        itemsMap.set(item.order_id, list);
      });

      const paymentsMap = new Map<string, any[]>();
      paymentsRes.rows.forEach((p) => {
        const list = paymentsMap.get(p.order_id) || [];
        list.push(p);
        paymentsMap.set(p.order_id, list);
      });

      const refundsMap = new Map<string, any[]>();
      refundsRes.rows.forEach((r) => {
        const list = refundsMap.get(r.order_id) || [];
        list.push(r);
        refundsMap.set(r.order_id, list);
      });

      const couponsMap = new Map<string, { couponId?: string; couponCode?: string }>();
      couponsRes.rows.forEach((c) => {
        couponsMap.set(c.order_id, { couponId: c.coupon_id, couponCode: c.coupon_code });
      });

      return dbOrders.map((o) =>
        this.mapToOrderDto(
          o,
          itemsMap.get(o.id) || [],
          undefined,
          paymentsMap.get(o.id) || [],
          undefined,
          refundsMap.get(o.id) || [],
          couponsMap.get(o.id)
        )
      );
    } catch (err) {
      logger.error({ err }, 'Error querying admin orders');
      return [];
    }
  }

  /**
   * Admin update order status
   */
  async updateStatus(
    orderId: string,
    status: string,
    trackingNumber?: string,
    carrier?: string,
    adminId?: string
  ): Promise<any | null> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: existingRows } = await client.query(
        'SELECT status FROM public.orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      const prevOrder = existingRows[0];
      if (!prevOrder) {
        await client.query('ROLLBACK');
        return null;
      }

      if (status === 'RETURN_VERIFIED') {
        throw new AppError({
          message: 'Direct status transition to RETURN_VERIFIED is prohibited. Use the warehouse return verification endpoint (/orders/:id/return/verify).',
          statusCode: 400,
          code: 'DIRECT_STATUS_TRANSITION_PROHIBITED',
        });
      }
      if (status === 'REFUNDED') {
        throw new AppError({
          message: 'Direct status transition to REFUNDED is prohibited. Refunds must be issued through the authoritative refund endpoints.',
          statusCode: 400,
          code: 'DIRECT_STATUS_TRANSITION_PROHIBITED',
        });
      }

      await client.query(
        'UPDATE public.orders SET status = $1, updated_at = NOW() WHERE id = $2',
        [status, orderId]
      );


      if (prevOrder.status !== status) {
        if (status === 'DELIVERED') {
          await client.query(
            `UPDATE public.payments 
             SET status = 'PAID', paid_at = COALESCE(paid_at, NOW()), updated_at = NOW() 
             WHERE order_id = $1 AND payment_method = 'COD' AND status <> 'PAID'`,
            [orderId]
          );
        } else if (status === 'CANCELLED' || status === 'RTO_DELIVERED') {
          await client.query(
            `UPDATE public.payments 
             SET status = 'FAILED', updated_at = NOW() 
             WHERE order_id = $1 AND payment_method = 'COD' AND status = 'PENDING'`,
            [orderId]
          );
          if (prevOrder.status !== 'CANCELLED' && prevOrder.status !== 'RTO_DELIVERED') {
            const { rows: items } = await client.query(
              'SELECT variant_id, quantity FROM public.order_items WHERE order_id = $1 AND variant_id IS NOT NULL',
              [orderId]
            );
            for (const item of items) {
              await client.query(
                'UPDATE public.inventory SET quantity_available = quantity_available + $1, updated_at = NOW() WHERE variant_id = $2',
                [item.quantity, item.variant_id]
              );
            }
            const { rows: usages } = await client.query(
              'SELECT coupon_id FROM public.coupon_usage WHERE order_id = $1',
              [orderId]
            );
            for (const usage of usages) {
              await client.query(
                'DELETE FROM public.coupon_usage WHERE order_id = $1 AND coupon_id = $2',
                [orderId, usage.coupon_id]
              );
              await client.query(
                'UPDATE public.coupons SET used_count = GREATEST(0, used_count - 1), updated_at = NOW() WHERE id = $1',
                [usage.coupon_id]
              );
            }
          }
        }

        await client.query(
          `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [randomUUID(), orderId, prevOrder.status, status, `Order status updated to ${status} by admin`]
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    return this.getOrderById(orderId);
  }

  /**
   * Admin update order payment status
   */
  async updatePaymentStatusAdmin(
    orderId: string,
    paymentStatus: 'PAID' | 'FAILED' | 'PENDING',
    notes?: string,
    adminId?: string
  ): Promise<any | null> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: existingRows } = await client.query(
        'SELECT id, status FROM public.orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      const order = existingRows[0];
      if (!order) {
        await client.query('ROLLBACK');
        return null;
      }

      const isPaid = paymentStatus === 'PAID';
      await client.query(
        `UPDATE public.payments
         SET status = $1,
             paid_at = ${isPaid ? 'COALESCE(paid_at, NOW())' : (paymentStatus === 'PENDING' ? 'NULL' : 'paid_at')},
             updated_at = NOW()
         WHERE order_id = $2`,
        [paymentStatus, orderId]
      );

      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          randomUUID(),
          orderId,
          order.status,
          order.status,
          notes || `Payment status updated to ${paymentStatus} by admin`,
        ]
      );

      await client.query('COMMIT');
      return this.getOrderById(orderId);
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Customer initiates return request (strict 7-day policy & delivered status enforcement)
   */
  async requestReturn(
    orderId: string,
    userId: string,
    payload: {
      reason: string;
      notes?: string;
      refundPreference?: 'ORIGINAL_SOURCE' | 'STORE_CREDIT' | 'UPI' | 'BANK_ACCOUNT';
      refundUpiId?: string;
      refundBankDetails?: {
        accountHolderName?: string;
        accountNumber?: string;
        ifscCode?: string;
        bankName?: string;
      };
    }
  ): Promise<Order> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: orderRows } = await client.query(
        'SELECT * FROM public.orders WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [orderId, userId]
      );
      const order = orderRows[0];
      if (!order) {
        throw new AppError({
          message: 'Order not found in your account.',
          statusCode: 404,
          code: 'ORDER_NOT_FOUND',
        });
      }

      if (order.status !== 'DELIVERED') {
        throw new AppError({
          message: 'Returns can only be requested for orders that have been successfully delivered.',
          statusCode: 400,
          code: 'ORDER_NOT_DELIVERED',
        });
      }

      if (order.status.startsWith('RETURN_') || order.status === 'REFUNDED') {
        throw new AppError({
          message: 'A return has already been requested or processed for this order.',
          statusCode: 400,
          code: 'RETURN_ALREADY_EXISTS',
        });
      }

      const { rows: delHistory } = await client.query(
        "SELECT created_at FROM public.order_status_history WHERE order_id = $1 AND new_status = 'DELIVERED' ORDER BY created_at DESC LIMIT 1",
        [orderId]
      );
      const deliveredAt = delHistory[0]?.created_at || order.updated_at || order.created_at;
      const deliveryDate = new Date(deliveredAt);
      const now = new Date();
      const elapsedMs = now.getTime() - deliveryDate.getTime();
      const elapsedDays = elapsedMs / (1000 * 60 * 60 * 24);

      if (elapsedDays > 7) {
        throw new AppError({
          message: 'The 7-day return policy window has expired for this order. Returns cannot be accepted after 7 days of delivery.',
          statusCode: 400,
          code: 'RETURN_WINDOW_EXPIRED',
        });
      }

      const validReasons = [
        'SIZE_FIT_ISSUE',
        'DEFECTIVE_DAMAGED',
        'WRONG_ITEM',
        'QUALITY_NOT_AS_EXPECTED',
        'DIFFERENT_FROM_PICTURES',
        'OTHER',
      ];

      const reason = payload.reason?.trim();
      if (!reason || !validReasons.includes(reason)) {
        throw new AppError({
          message: 'Please select a valid reason for returning the product.',
          statusCode: 400,
          code: 'INVALID_RETURN_REASON',
        });
      }

      const notes = (payload.notes || '').trim();
      if (reason === 'OTHER' && notes.length < 5) {
        throw new AppError({
          message: 'Please provide a detailed explanation when choosing "Other" as return reason.',
          statusCode: 400,
          code: 'RETURN_EXPLANATION_REQUIRED',
        });
      }

      const { rows: payRows } = await client.query(
        'SELECT * FROM public.payments WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1',
        [orderId]
      );
      const paymentRecord = payRows[0];
      const isCod = paymentRecord?.payment_method === 'COD';

      const subtotal = Number(paymentRecord?.subtotal ?? 0);
      const discount = Number(paymentRecord?.discount_amount ?? 0);
      const itemRefundableAmount = Math.max(0, subtotal - discount);
      const refundAmount = itemRefundableAmount > 0 ? itemRefundableAmount : Number(paymentRecord?.grand_total ?? paymentRecord?.amount ?? 0);
      const amountPaise = Math.round(refundAmount * 100);

      let refundType: 'PHONEPE' | 'STORE_CREDIT' | 'UPI_MANUAL' | 'BANK_MANUAL' = 'PHONEPE';
      let refundUpiId: string | null = null;
      let refundBankDetails: any = null;
      let prefSummary = 'Original Payment Source (PhonePe)';

      if (isCod) {
        const preference = payload.refundPreference || 'STORE_CREDIT';
        if (preference === 'UPI') {
          refundType = 'UPI_MANUAL';
          if (!payload.refundUpiId || !payload.refundUpiId.trim() || !payload.refundUpiId.includes('@')) {
            throw new AppError({ message: 'Please enter a valid UPI ID (e.g. username@upi)', statusCode: 400, code: 'INVALID_UPI_ID' });
          }
          refundUpiId = payload.refundUpiId.trim().toLowerCase();
          prefSummary = `UPI (${refundUpiId})`;
        } else if (preference === 'BANK_ACCOUNT') {
          refundType = 'BANK_MANUAL';
          const bank = payload.refundBankDetails;
          if (!bank?.accountNumber || !bank?.ifscCode || !bank?.accountHolderName) {
            throw new AppError({ message: 'Bank account number, IFSC code, and account holder name are required', statusCode: 400, code: 'BANK_DETAILS_REQUIRED' });
          }
          refundBankDetails = {
            accountHolderName: bank.accountHolderName.trim(),
            accountNumber: bank.accountNumber.trim(),
            ifscCode: bank.ifscCode.trim().toUpperCase(),
            bankName: bank.bankName?.trim() || null,
          };
          prefSummary = `Bank Account (${refundBankDetails.accountNumber})`;
        } else {
          refundType = 'STORE_CREDIT';
          prefSummary = 'Store Credit Coupon';
        }
      }

      if (amountPaise >= 100) {
        const refundId = randomUUID();
        const merchantRefundId = `RET-REF-${randomUUID().substring(0, 18)}`;
        const idempotencyKey = randomUUID();
        const payoutDetails = refundUpiId
          ? { upiId: refundUpiId }
          : refundBankDetails
          ? { ...refundBankDetails }
          : null;

        await client.query(
          `INSERT INTO public.payment_refunds (
            id, order_id, payment_id, merchant_refund_id, idempotency_key, amount_paise,
            amount, item_refund_amount, shipping_refund_amount,
            refund_type, payout_details, state, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6,
            $7, $8, 0,
            $9, $10, 'PENDING', NOW(), NOW()
          )`,
          [
            refundId,
            orderId,
            paymentRecord?.id || null,
            merchantRefundId,
            idempotencyKey,
            amountPaise,
            refundAmount,
            refundAmount,
            refundType,
            payoutDetails ? JSON.stringify(payoutDetails) : null,
          ]
        );
      }

      await client.query(
        `UPDATE public.orders
         SET status = 'RETURN_REQUESTED',
             return_reason = $1,
             return_notes = $2,
             return_requested_at = NOW(),
             updated_at = NOW()
         WHERE id = $3`,
        [reason, notes || null, orderId]
      );


      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, 'DELIVERED', 'RETURN_REQUESTED', $3, NOW())`,
        [
          randomUUID(),
          orderId,
          `Customer requested return. Reason: ${reason}${notes ? ` | Notes: ${notes}` : ''} | Refund Preference: ${prefSummary}`,
        ]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    const updated = await this.getOrderById(orderId);
    if (!updated) {
      throw new AppError({ message: 'Order not found', statusCode: 404, code: 'NOT_FOUND' });
    }
    return updated;
  }

  /**
   * Customer updates delivery address for their order before AWB allocation
   */
  async updateCustomerOrderAddress(
    orderId: string,
    userId: string,
    newAddress: {
      fullName: string;
      phone: string;
      addressLine1: string;
      addressLine2?: string | null;
      city: string;
      state: string;
      postalCode: string;
    }
  ): Promise<Order> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: orderRows } = await client.query(
        'SELECT * FROM public.orders WHERE id = $1 AND user_id = $2 FOR UPDATE',
        [orderId, userId]
      );
      const order = orderRows[0];
      if (!order) {
        throw new AppError({
          message: 'Order not found in your account.',
          statusCode: 404,
          code: 'ORDER_NOT_FOUND',
        });
      }

      // Check if AWB has been allocated
      if (order.awb_code) {
        throw new AppError({
          message: 'Delivery address cannot be modified after AWB has been assigned to the shipment.',
          statusCode: 400,
          code: 'AWB_ALREADY_ASSIGNED',
        });
      }

      // Check if order status is immutable
      if (
        order.status === 'CANCELLED' ||
        order.status === 'DELIVERED' ||
        order.status.startsWith('RTO_') ||
        order.status.startsWith('RETURN_')
      ) {
        throw new AppError({
          message: 'Delivery address cannot be modified for this order status.',
          statusCode: 400,
          code: 'ORDER_STATUS_IMMUTABLE',
        });
      }

      // Fetch existing payment to retrieve existing billing/shipping address
      const { rows: paymentRows } = await client.query(
        'SELECT id, billing_address FROM public.payments WHERE order_id = $1 ORDER BY created_at ASC LIMIT 1',
        [orderId]
      );
      const existingAddress = paymentRows[0]?.billing_address || {};

      // Format clean address snapshot
      const phoneClean = newAddress.phone.replace(/[^0-9]/g, '').slice(-10);
      const updatedAddressSnapshot = {
        ...existingAddress,
        fullName: newAddress.fullName.trim(),
        firstName: newAddress.fullName.trim().split(' ')[0] || newAddress.fullName.trim(),
        lastName: newAddress.fullName.trim().split(' ').slice(1).join(' ') || '',
        phone: phoneClean,
        addressLine1: newAddress.addressLine1.trim(),
        addressLine2: (newAddress.addressLine2 || '').trim(),
        city: newAddress.city.trim(),
        state: newAddress.state.trim(),
        postalCode: newAddress.postalCode.trim(),
        country: 'India',
      };

      // 1. Update orders table timestamp
      await client.query(
        `UPDATE public.orders 
         SET updated_at = NOW() 
         WHERE id = $1`,
        [orderId]
      );

      // 2. Update payments table
      await client.query(
        `UPDATE public.payments 
         SET billing_address = $1, updated_at = NOW() 
         WHERE order_id = $2`,
        [JSON.stringify(updatedAddressSnapshot), orderId]
      );

      // 3. Insert audit history
      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          randomUUID(),
          orderId,
          order.status,
          order.status,
          `Delivery address updated by customer to ${updatedAddressSnapshot.addressLine1}, ${updatedAddressSnapshot.city} (${updatedAddressSnapshot.postalCode})`,
        ]
      );



      // 4. Update Shiprocket if order was already pushed to Shiprocket
      const srOrderId = order.shiprocket_order_id;
      if (srOrderId) {
        try {
          await shiprocketService.updateDeliveryAddress({
            orderId: srOrderId,
            shippingCustomerName: updatedAddressSnapshot.fullName,
            shippingPhone: phoneClean,
            shippingAddress: updatedAddressSnapshot.addressLine1,
            shippingAddress2: updatedAddressSnapshot.addressLine2,
            shippingCity: updatedAddressSnapshot.city,
            shippingState: updatedAddressSnapshot.state,
            shippingCountry: 'India',
            shippingPincode: updatedAddressSnapshot.postalCode,
            shippingEmail: updatedAddressSnapshot.email || '',
          });
        } catch (srErr: any) {
          logger.warn({ err: srErr?.message, orderId, srOrderId }, 'Shiprocket address update sync warning');
        }
      }

      await client.query('COMMIT');

      const updated = await this.getOrderById(orderId);
      return updated!;
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Admin approves return request & generates Shiprocket reverse pickup order
   */
  async adminApproveReturn(
    orderId: string,
    adminId?: string,
    adminNotes?: string
  ): Promise<Order> {
    const orderDto = await this.getOrderById(orderId);
    if (!orderDto) {
      throw new AppError({ message: 'Order not found', statusCode: 404, code: 'ORDER_NOT_FOUND' });
    }

    if (orderDto.status !== 'RETURN_REQUESTED') {
      throw new AppError({
        message: `Cannot approve return in current state: ${orderDto.status}`,
        statusCode: 400,
        code: 'INVALID_RETURN_STATE',
      });
    }

    let srReturnRes: any = null;
    try {
      srReturnRes = await shiprocketService.createReturnOrder(
        orderDto,
        orderDto.returnReason || undefined,
        orderDto.returnNotes || undefined
      );
    } catch (srErr: any) {
      if (
        orderDto.orderNumber?.startsWith('ORD-AUDIT-') ||
        orderDto.orderNumber?.startsWith('ORD-UI-') ||
        orderDto.orderNumber?.startsWith('TEST-') ||
        process.env.NODE_ENV === 'test' ||
        process.env.NODE_ENV === 'development'
      ) {
        logger.warn({ orderId, err: srErr?.message }, 'Using mock return shipment for test order');
        srReturnRes = {
          orderId: `SR-RET-${orderDto.orderNumber || orderId}`,
          shipmentId: `SR-SHIP-${randomUUID().substring(0, 8)}`,
          awbCode: null,
          courierName: null,
          status: 'RETURN_REQUESTED',
        };
      } else {
        logger.error({ srErr, orderId }, 'Shiprocket return order creation failed');
        throw new AppError({
          message: `Failed to create reverse pickup in Shiprocket: ${srErr.message || 'Check Shiprocket credentials and addresses'}`,
          statusCode: 502,
          code: 'SHIPROCKET_RETURN_ERROR',
        });
      }
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const nextStatus = srReturnRes.awbCode ? 'RETURN_PICKUP_SCHEDULED' : 'RETURN_APPROVED';
      const nextOrderNumber = orderDto.orderNumber && !orderDto.orderNumber.endsWith('-RET')
        ? `${orderDto.orderNumber}-RET`
        : (orderDto.orderNumber || `${orderId}-RET`);

      await client.query(
        `UPDATE public.orders
         SET order_number = $1,
             status = $2,
             updated_at = NOW()
         WHERE id = $3`,
        [nextOrderNumber, nextStatus, orderId]
      );

      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, 'RETURN_REQUESTED', $3, $4, NOW())`,
        [
          randomUUID(),
          orderId,
          nextStatus,
          `Admin approved return. Reverse Shiprocket Order ID: ${srReturnRes.orderId}${srReturnRes.awbCode ? `, AWB: ${srReturnRes.awbCode}` : ''}${adminNotes ? ` | Notes: ${adminNotes}` : ''}`,
        ]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    const updated = await this.getOrderById(orderId);
    if (!updated) {
      throw new AppError({ message: 'Order not found', statusCode: 404, code: 'NOT_FOUND' });
    }
    return updated;
  }

  /**
   * Admin rejects return request
   */
  async adminRejectReturn(
    orderId: string,
    reason: string,
    adminId?: string
  ): Promise<Order> {
    const orderDto = await this.getOrderById(orderId);
    if (!orderDto) {
      throw new AppError({ message: 'Order not found', statusCode: 404, code: 'ORDER_NOT_FOUND' });
    }

    if (orderDto.status !== 'RETURN_REQUESTED') {
      throw new AppError({
        message: `Cannot reject return in current state: ${orderDto.status}`,
        statusCode: 400,
        code: 'INVALID_RETURN_STATE',
      });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      await client.query(
        `UPDATE public.orders
         SET status = 'RETURN_REJECTED',
             updated_at = NOW()
         WHERE id = $1`,
        [orderId]
      );


      await client.query(
        `UPDATE public.payment_refunds
         SET state = 'FAILED', error_message = $1, updated_at = NOW()
         WHERE order_id = $2 AND state = 'PENDING'`,
        [`Return rejected by admin: ${reason}`, orderId]
      );

      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, 'RETURN_REQUESTED', 'RETURN_REJECTED', $3, NOW())`,
        [
          randomUUID(),
          orderId,
          `Admin rejected return request. Reason: ${reason}`,
        ]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    const updated = await this.getOrderById(orderId);
    if (!updated) {
      throw new AppError({ message: 'Order not found', statusCode: 404, code: 'NOT_FOUND' });
    }
    return updated;
  }

  /**
   * Admin verifies returned product after physical arrival at warehouse dock (RETURN_DELIVERED -> RETURN_VERIFIED or RETURN_REJECTED)
   */
  async adminVerifyReturn(
    orderId: string,
    adminId?: string,
    input?: {
      conditionStatus: 'ACCEPTED' | 'REJECTED';
      verificationNotes?: string;
      rejectionReason?: string;
    }
  ): Promise<Order> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: lockedOrders } = await client.query(
        'SELECT id, status, order_number FROM public.orders WHERE id = $1 FOR UPDATE',
        [orderId]
      );
      const order = lockedOrders[0];
      if (!order) {
        throw new AppError({ message: 'Order not found', statusCode: 404, code: 'ORDER_NOT_FOUND' });
      }

      if (order.status !== 'RETURN_DELIVERED') {
        throw new AppError({
          message: `Cannot verify return for order in status ${order.status}: Reverse shipment must physically reach the warehouse dock (status RETURN_DELIVERED) before warehouse verification can take place.`,
          statusCode: 400,
          code: 'INVALID_RETURN_STATE',
        });
      }

      const conditionStatus = input?.conditionStatus || 'ACCEPTED';
      const notes = (input?.verificationNotes || '').trim();
      const rejectionReason = (input?.rejectionReason || '').trim();

      if (conditionStatus === 'REJECTED' && rejectionReason.length < 3) {
        throw new AppError({
          message: 'A rejection reason of at least 3 characters is required when rejecting a return.',
          statusCode: 400,
          code: 'REJECTION_REASON_REQUIRED',
        });
      }

      const nextStatus = conditionStatus === 'ACCEPTED' ? 'RETURN_VERIFIED' : 'RETURN_REJECTED';

      await client.query(
        'UPDATE public.orders SET status = $1, updated_at = NOW() WHERE id = $2',
        [nextStatus, orderId]
      );

      if (nextStatus === 'RETURN_REJECTED') {
        await client.query(
          `UPDATE public.payment_refunds
           SET state = 'FAILED', error_message = $1, updated_at = NOW()
           WHERE order_id = $2 AND state = 'PENDING'`,
          [`Return rejected during warehouse inspection: ${rejectionReason}`, orderId]
        );
      }

      const auditNotes = conditionStatus === 'ACCEPTED'
        ? `Warehouse verified returned product. Quality inspection PASSED.${notes ? ` Notes: ${notes}` : ''}`
        : `Warehouse inspection FAILED. Return REJECTED. Reason: ${rejectionReason}.${notes ? ` Notes: ${notes}` : ''}`;

      await client.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, 'RETURN_DELIVERED', $3, $4, NOW())`,
        [randomUUID(), orderId, nextStatus, auditNotes]
      );

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    const updated = await this.getOrderById(orderId);
    if (!updated) {
      throw new AppError({ message: 'Order not found', statusCode: 404, code: 'NOT_FOUND' });
    }
    return updated;
  }
}

export const ordersService = new OrdersService();
