export type DiscountType = 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING';

export interface CouponPricingRule {
  type: DiscountType;
  value: number;
  maxDiscountAmount?: number | null;
}

export function toPaise(amount: number): number {
  return Math.round(amount * 100);
}

export function fromPaise(amount: number): number {
  return amount / 100;
}

export function calculateDiscountAmount(rule: CouponPricingRule, subtotal: number): number {
  const subtotalPaise = Math.max(0, toPaise(subtotal));
  const value = Number(rule.value);
  if (!Number.isFinite(value) || value <= 0 || subtotalPaise === 0) return 0;

  let discountPaise = 0;
  if (rule.type === 'PERCENTAGE') {
    discountPaise = Math.round(subtotalPaise * value / 100);
    if (rule.maxDiscountAmount != null) {
      discountPaise = Math.min(discountPaise, Math.max(0, toPaise(Number(rule.maxDiscountAmount))));
    }
  } else if (rule.type === 'FIXED_AMOUNT') {
    discountPaise = Math.min(toPaise(value), subtotalPaise);
  }

  return fromPaise(Math.min(discountPaise, subtotalPaise));
}

export function calculateStorewideUnitPrice(unitPrice: number, percentage: number): number {
  const unitPricePaise = Math.max(0, toPaise(unitPrice));
  const discountPercent = Number(percentage);
  if (!Number.isFinite(discountPercent) || discountPercent <= 0 || discountPercent > 100) {
    return fromPaise(unitPricePaise);
  }

  return fromPaise(Math.round(unitPricePaise * (100 - discountPercent) / 100));
}

export function roundMoney(amount: number): number {
  return fromPaise(toPaise(amount));
}
