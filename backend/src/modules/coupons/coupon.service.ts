import type { AppliedCoupon } from '@dclub/types';
import { AppError } from '../../errors/AppError';
import { pool } from '../../infrastructure/database';
import { calculateDiscountAmount } from './coupon-pricing';

export interface ActiveStorewideOffer {
  id: string;
  code: string;
  type: 'PERCENTAGE';
  value: number;
  startDate: string | null;
  endDate: string | null;
}

export class CouponService {
  private storewideOfferCache: { data: ActiveStorewideOffer | null; expiresAt: number } | null = null;
  private readonly STOREWIDE_TTL_MS = 15 * 1000;

  invalidateStorewideOfferCache(): void {
    this.storewideOfferCache = null;
  }

  async validate(code: string, subtotal: number, userId?: string): Promise<AppliedCoupon> {
    const { rows } = await pool.query(
      'SELECT * FROM public.coupons WHERE code = $1 AND is_active = true LIMIT 1',
      [code.trim().toUpperCase()]
    );
    const coupon = rows[0];

    if (!coupon) {
      throw new AppError({ message: 'Invalid or inactive coupon code', statusCode: 400, code: 'INVALID_COUPON' });
    }

    if (coupon.user_id) {
      if (!userId) {
        throw new AppError({
          message: 'Please sign in to your account to redeem this store credit coupon.',
          statusCode: 401,
          code: 'COUPON_AUTH_REQUIRED',
        });
      }

      if (coupon.user_id !== userId) {
        let isAuthorized = false;

        const { rows: targetUserRows } = await pool.query(
          'SELECT email, phone FROM public.users WHERE id = $1 UNION ALL SELECT email, phone FROM public.admins WHERE id = $1 LIMIT 1',
          [coupon.user_id]
        );
        const targetUser = targetUserRows[0];

        const { rows: currentUserRows } = await pool.query(
          'SELECT email, phone FROM public.users WHERE id = $1 UNION ALL SELECT email, phone FROM public.admins WHERE id = $1 LIMIT 1',
          [userId]
        );
        const currentUser = currentUserRows[0];

        if (targetUser && currentUser) {
          const normPhone = (p?: string | null) => (p ? p.replace(/\D/g, '').slice(-10) : '');
          const normEmail = (e?: string | null) => (e ? e.trim().toLowerCase() : '');

          const phoneMatch = Boolean(normPhone(targetUser.phone)) && normPhone(targetUser.phone) === normPhone(currentUser.phone);
          const emailMatch = Boolean(normEmail(targetUser.email)) && normEmail(targetUser.email) === normEmail(currentUser.email);

          if (phoneMatch || emailMatch) {
            isAuthorized = true;
          }
        }

        if (!isAuthorized && coupon.source_order_id) {
          const { rows: orderRows } = await pool.query(
            'SELECT user_id FROM public.orders WHERE id = $1 LIMIT 1',
            [coupon.source_order_id]
          );
          if (orderRows[0]?.user_id === userId) {
            isAuthorized = true;
          }
        }

        if (!isAuthorized) {
          throw new AppError({
            message: 'This coupon is assigned to a specific account and cannot be redeemed here.',
            statusCode: 403,
            code: 'COUPON_USER_MISMATCH',
          });
        }
      }
    }

    const now = new Date();
    if (coupon.start_date && new Date(coupon.start_date).getTime() > now.getTime() + 60 * 1000) {
      throw new AppError({ message: 'Coupon is not active yet', statusCode: 400, code: 'COUPON_NOT_STARTED' });
    }
    if (coupon.end_date && new Date(coupon.end_date) < now) {
      throw new AppError({ message: 'Coupon has expired', statusCode: 400, code: 'COUPON_EXPIRED' });
    }
    if (coupon.min_order_value && subtotal < Number(coupon.min_order_value)) {
      throw new AppError({
        message: `Coupon requires a minimum order value of INR ${coupon.min_order_value}`,
        statusCode: 400,
        code: 'COUPON_MIN_ORDER_NOT_MET',
      });
    }

    if (coupon.usage_limit != null && Number(coupon.used_count || 0) >= Number(coupon.usage_limit)) {
      throw new AppError({ message: 'Coupon usage limit has been reached', statusCode: 400, code: 'COUPON_USAGE_LIMIT_REACHED' });
    }

    return {
      id: coupon.id,
      code: coupon.code,
      type: coupon.type,
      value: Number(coupon.value),
      discountAmount: calculateDiscountAmount({
        type: coupon.type,
        value: Number(coupon.value),
        maxDiscountAmount: coupon.max_discount_amount == null ? null : Number(coupon.max_discount_amount),
      }, subtotal),
      source: 'CODE',
    };
  }

  async getActiveStorewideOffer(): Promise<ActiveStorewideOffer | null> {
    const nowMs = Date.now();
    if (
      process.env.NODE_ENV !== 'test' &&
      this.storewideOfferCache &&
      this.storewideOfferCache.expiresAt > nowMs
    ) {
      const cached = this.storewideOfferCache.data;
      if (!cached || !cached.endDate || new Date(cached.endDate).getTime() >= nowMs) {
        return cached;
      }
    }

    const { rows } = await pool.query(
      `SELECT id, code, type, value, start_date, end_date
       FROM public.coupons
       WHERE is_storewide_auto_apply = TRUE
         AND is_active = TRUE
         AND user_id IS NULL
         AND type = 'PERCENTAGE'
         AND value > 0
         AND value <= 100
         AND COALESCE(min_order_value, 0) = 0
         AND max_discount_amount IS NULL
         AND usage_limit IS NULL
         AND (start_date IS NULL OR start_date <= NOW())
         AND (end_date IS NULL OR end_date >= NOW())
       LIMIT 1`
    );

    const coupon = rows[0];
    const result: ActiveStorewideOffer | null = coupon
      ? {
          id: coupon.id,
          code: coupon.code,
          type: 'PERCENTAGE',
          value: Number(coupon.value),
          startDate: coupon.start_date ? new Date(coupon.start_date).toISOString() : null,
          endDate: coupon.end_date ? new Date(coupon.end_date).toISOString() : null,
        }
      : null;

    if (process.env.NODE_ENV !== 'test') {
      this.storewideOfferCache = { data: result, expiresAt: nowMs + this.STOREWIDE_TTL_MS };
    }
    return result;
  }

  async applyActiveStorewideOffer(subtotal: number): Promise<AppliedCoupon | null> {
    const offer = await this.getActiveStorewideOffer();
    if (!offer || subtotal <= 0) return null;

    return {
      id: offer.id,
      code: offer.code,
      type: offer.type,
      value: offer.value,
      discountAmount: calculateDiscountAmount({ type: offer.type, value: offer.value }, subtotal),
      source: 'STOREWIDE',
    };
  }
}

export const couponService = new CouponService();
