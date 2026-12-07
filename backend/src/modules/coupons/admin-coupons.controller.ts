import { FastifyRequest, FastifyReply } from 'fastify';
import { randomUUID } from 'crypto';
import { pool } from '../../infrastructure/database';
import { AppError } from '../../errors/AppError';
import { couponService } from './coupon.service';

export class AdminCouponsController {
  static async listCoupons(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { rows } = await pool.query(`
        SELECT c.*,
               u.email AS target_customer_email,
               u.phone AS target_customer_phone,
               COUNT(cu.id)::int AS recorded_usages
        FROM public.coupons c
        LEFT JOIN public.users u ON u.id = c.user_id
        LEFT JOIN public.coupon_usage cu ON cu.coupon_id = c.id
        GROUP BY c.id, u.email, u.phone
        ORDER BY c.created_at DESC
      `);

      return reply.send({ data: rows });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: err?.message || 'Failed to list coupons' } });
    }
  }

  static async createCoupon(req: FastifyRequest, reply: FastifyReply) {
    try {
      const body = req.body as any;
      if (!body || typeof body !== 'object') {
        throw new AppError({ message: 'Invalid payload', statusCode: 400, code: 'INVALID_PAYLOAD' });
      }

      const code = String(body.code || '').trim().toUpperCase();
      if (!code || code.length < 2) {
        throw new AppError({ message: 'Coupon code must be at least 2 characters long.', statusCode: 400, code: 'INVALID_CODE' });
      }

      const type = String(body.type || 'PERCENTAGE').toUpperCase();
      if (!['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_SHIPPING'].includes(type)) {
        throw new AppError({ message: 'Invalid coupon type. Must be PERCENTAGE, FIXED_AMOUNT, or FREE_SHIPPING.', statusCode: 400, code: 'INVALID_TYPE' });
      }

      let value = Number(body.value);
      if (type === 'FREE_SHIPPING' && (!Number.isFinite(value) || value <= 0)) {
        value = 99;
      }
      if (!Number.isFinite(value) || value <= 0) {
        throw new AppError({ message: 'Coupon value must be a positive number.', statusCode: 400, code: 'INVALID_VALUE' });
      }
      if (type === 'PERCENTAGE' && value > 100) {
        throw new AppError({ message: 'Percentage discount cannot exceed 100%.', statusCode: 400, code: 'INVALID_VALUE' });
      }

      const minOrderValue = body.min_order_value != null && body.min_order_value !== '' ? Math.max(0, Number(body.min_order_value)) : 0;
      const maxDiscountAmount = body.max_discount_amount != null && body.max_discount_amount !== '' && Number(body.max_discount_amount) > 0
        ? Number(body.max_discount_amount)
        : null;
      const usageLimit = body.usage_limit != null && body.usage_limit !== '' && Number(body.usage_limit) > 0
        ? Math.floor(Number(body.usage_limit))
        : null;
      const startDate = body.start_date ? new Date(body.start_date).toISOString() : null;
      const endDate = body.end_date ? new Date(body.end_date).toISOString() : null;
      const isActive = body.is_active !== false;
      const isStorewideAutoApply = body.is_storewide_auto_apply === true;

      let targetUserId: string | null = null;
      if (body.user_id) {
        targetUserId = body.user_id;
      } else if (body.customer_identifier && String(body.customer_identifier).trim()) {
        const cleanIdent = String(body.customer_identifier).trim();
        const { rows: uRows } = await pool.query(
          'SELECT id FROM public.users WHERE LOWER(email) = LOWER($1) OR phone = $1 OR id::text = $1 LIMIT 1',
          [cleanIdent]
        );
        if (uRows[0]) {
          targetUserId = uRows[0].id;
        } else {
          throw new AppError({
            message: `Customer with email or phone "${cleanIdent}" was not found.`,
            statusCode: 404,
            code: 'CUSTOMER_NOT_FOUND',
          });
        }
      }

      if (isStorewideAutoApply && (
        type !== 'PERCENTAGE' ||
        minOrderValue !== 0 ||
        maxDiscountAmount != null ||
        usageLimit != null ||
        targetUserId != null
      )) {
        throw new AppError({
          message: 'A storewide offer must be a public percentage discount with no minimum, cap, or redemption limit.',
          statusCode: 400,
          code: 'INVALID_STOREWIDE_OFFER',
        });
      }

      const { rows: existing } = await pool.query('SELECT id FROM public.coupons WHERE code = $1 LIMIT 1', [code]);
      if (existing.length > 0) {
        throw new AppError({ message: `Coupon with code "${code}" already exists.`, statusCode: 409, code: 'COUPON_ALREADY_EXISTS' });
      }

      const id = randomUUID();
      const client = await pool.connect();
      let rows;
      try {
        await client.query('BEGIN');
        if (isStorewideAutoApply) {
          await client.query(
            'UPDATE public.coupons SET is_storewide_auto_apply = FALSE, updated_at = NOW() WHERE is_storewide_auto_apply IS TRUE'
          );
        }
        const inserted = await client.query(
          `INSERT INTO public.coupons (
            id, code, type, value, min_order_value, max_discount_amount, usage_limit, used_count, start_date, end_date, is_active, user_id, is_storewide_auto_apply, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, 0, $8, $9, $10, $11, $12, NOW(), NOW()
          ) RETURNING *`,
          [id, code, type, value, minOrderValue, maxDiscountAmount, usageLimit, startDate, endDate, isActive, targetUserId, isStorewideAutoApply]
        );
        rows = inserted.rows;
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }

      couponService.invalidateStorewideOfferCache();
      return reply.status(201).send({ data: rows[0] });
    } catch (err: any) {
      if (err instanceof AppError) {
        return reply.status(err.statusCode).send({ error: { code: err.code, message: err.message } });
      }
      if (err?.code === '23505' && err?.constraint === 'uq_coupons_single_storewide_auto_apply') {
        return reply.status(409).send({ error: { code: 'STOREWIDE_OFFER_ALREADY_SELECTED', message: 'Another storewide offer was selected at the same time. Refresh and try again.' } });
      }
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: err?.message || 'Failed to create coupon' } });
    }
  }

  static async updateCoupon(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = req.params as { id: string };
      const body = req.body as any;

      const { rows: existing } = await pool.query('SELECT * FROM public.coupons WHERE id = $1 LIMIT 1', [id]);
      if (existing.length === 0) {
        throw new AppError({ message: 'Coupon not found.', statusCode: 404, code: 'NOT_FOUND' });
      }
      const prev = existing[0];

      const type = body.type ? String(body.type).toUpperCase() : prev.type;
      const value = body.value != null ? Number(body.value) : Number(prev.value);
      if (!['PERCENTAGE', 'FIXED_AMOUNT', 'FREE_SHIPPING'].includes(type)) {
        throw new AppError({ message: 'Invalid coupon type.', statusCode: 400, code: 'INVALID_TYPE' });
      }
      if (!Number.isFinite(value) || value <= 0 || (type === 'PERCENTAGE' && value > 100)) {
        throw new AppError({ message: 'Coupon value must be positive and percentage discounts cannot exceed 100%.', statusCode: 400, code: 'INVALID_VALUE' });
      }
      const minOrderValue = body.min_order_value != null && body.min_order_value !== '' ? Number(body.min_order_value) : Number(prev.min_order_value || 0);
      const maxDiscountAmount = body.max_discount_amount != null && body.max_discount_amount !== '' ? Number(body.max_discount_amount) : (body.max_discount_amount === '' ? null : prev.max_discount_amount);
      const usageLimit = body.usage_limit != null && body.usage_limit !== '' ? Number(body.usage_limit) : (body.usage_limit === '' ? null : prev.usage_limit);
      const startDate = body.start_date !== undefined ? (body.start_date ? new Date(body.start_date).toISOString() : null) : prev.start_date;
      const endDate = body.end_date !== undefined ? (body.end_date ? new Date(body.end_date).toISOString() : null) : prev.end_date;
      const isActive = body.is_active !== undefined ? Boolean(body.is_active) : prev.is_active;
      const isStorewideAutoApply = body.is_storewide_auto_apply !== undefined
        ? body.is_storewide_auto_apply === true
        : Boolean(prev.is_storewide_auto_apply);

      let targetUserId: string | null = prev.user_id;
      if (body.user_id !== undefined) {
        targetUserId = body.user_id || null;
      } else if (body.customer_identifier !== undefined) {
        const cleanIdent = String(body.customer_identifier || '').trim();
        if (!cleanIdent) {
          targetUserId = null;
        } else {
          const { rows: uRows } = await pool.query(
            'SELECT id FROM public.users WHERE LOWER(email) = LOWER($1) OR phone = $1 OR id::text = $1 LIMIT 1',
            [cleanIdent]
          );
          if (uRows[0]) {
            targetUserId = uRows[0].id;
          } else {
            throw new AppError({
              message: `Customer with email or phone "${cleanIdent}" was not found.`,
              statusCode: 404,
              code: 'CUSTOMER_NOT_FOUND',
            });
          }
        }
      }

      const maxDiscountValue = maxDiscountAmount == null ? null : Number(maxDiscountAmount);
      const usageLimitValue = usageLimit == null ? null : Number(usageLimit);
      if (isStorewideAutoApply && (
        type !== 'PERCENTAGE' ||
        value > 100 ||
        minOrderValue !== 0 ||
        maxDiscountValue != null ||
        usageLimitValue != null ||
        targetUserId != null
      )) {
        throw new AppError({
          message: 'A storewide offer must be a public percentage discount with no minimum, cap, or redemption limit.',
          statusCode: 400,
          code: 'INVALID_STOREWIDE_OFFER',
        });
      }

      const client = await pool.connect();
      let rows;
      try {
        await client.query('BEGIN');
        if (isStorewideAutoApply) {
          await client.query(
            'UPDATE public.coupons SET is_storewide_auto_apply = FALSE, updated_at = NOW() WHERE is_storewide_auto_apply IS TRUE AND id <> $1',
            [id]
          );
        }
        const updated = await client.query(
          `UPDATE public.coupons SET
            type = $1,
            value = $2,
            min_order_value = $3,
            max_discount_amount = $4,
            usage_limit = $5,
            start_date = $6,
            end_date = $7,
            is_active = $8,
            user_id = $9,
            is_storewide_auto_apply = $10,
            updated_at = NOW()
          WHERE id = $11
          RETURNING *`,
          [type, value, minOrderValue, maxDiscountValue, usageLimitValue, startDate, endDate, isActive, targetUserId, isStorewideAutoApply, id]
        );
        rows = updated.rows;
        await client.query('COMMIT');
      } catch (error) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }

      couponService.invalidateStorewideOfferCache();
      return reply.send({ data: rows[0] });
    } catch (err: any) {
      if (err instanceof AppError) {
        return reply.status(err.statusCode).send({ error: { code: err.code, message: err.message } });
      }
      if (err?.code === '23505' && err?.constraint === 'uq_coupons_single_storewide_auto_apply') {
        return reply.status(409).send({ error: { code: 'STOREWIDE_OFFER_ALREADY_SELECTED', message: 'Another storewide offer was selected at the same time. Refresh and try again.' } });
      }
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: err?.message || 'Failed to update coupon' } });
    }
  }

  static async deleteCoupon(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { id } = req.params as { id: string };
      const pendingCheckout = await pool.query(
        `SELECT 1
         FROM public.checkout_sessions
         WHERE status = 'PENDING'
           AND expires_at > NOW()
           AND session_data->'appliedCoupon'->>'id' = $1
         LIMIT 1`,
        [id]
      );
      if (pendingCheckout.rows.length > 0) {
        throw new AppError({
          message: 'This coupon is attached to a pending checkout and cannot be deleted until that checkout expires.',
          statusCode: 409,
          code: 'COUPON_CHECKOUT_PENDING',
        });
      }
      const { rows } = await pool.query('DELETE FROM public.coupons WHERE id = $1 RETURNING id', [id]);
      if (rows.length === 0) {
        throw new AppError({ message: 'Coupon not found.', statusCode: 404, code: 'NOT_FOUND' });
      }
      couponService.invalidateStorewideOfferCache();
      return reply.send({ success: true, message: 'Coupon deleted successfully.' });
    } catch (err: any) {
      if (err instanceof AppError) {
        return reply.status(err.statusCode).send({ error: { code: err.code, message: err.message } });
      }
      if (err?.code === '23503') {
        return reply.status(409).send({ error: { code: 'COUPON_HAS_REDEMPTIONS', message: 'A coupon with order history cannot be deleted.' } });
      }
      req.log.error(err);
      return reply.status(500).send({ error: { code: 'INTERNAL_ERROR', message: err?.message || 'Failed to delete coupon' } });
    }
  }
}
