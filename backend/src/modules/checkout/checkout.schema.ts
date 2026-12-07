import { z } from 'zod';
import { addressSchema, orderItemInputSchema } from '../orders/orders.schema';

export const createCheckoutSessionSchema = z.object({
  items: z.array(orderItemInputSchema).min(1, 'At least one item is required'),
  addressId: z.string().uuid('Valid saved address ID is required'),
  paymentMethod: z.enum(['ONLINE', 'COD']).default('ONLINE'),
  couponCode: z.string().optional(),
  customerNotes: z.string().optional(),
});

export const verifyPaymentSchema = z.object({
  orderId: z.string(),
});

export const validateCouponSchema = z.object({
  code: z.string().trim().min(1),
  subtotal: z.number().nonnegative(),
});

export const orderReceiptParamsSchema = z.object({
  orderId: z.string().uuid(),
});

export const refundOrderParamsSchema = z.object({
  orderId: z.string().uuid(),
});

export const createRefundSchema = z.object({
  amount: z.number().positive().refine((amount) => Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-7, 'Use no more than two decimal places.'),
  idempotencyKey: z.string().uuid(),
  itemRefundAmount: z.number().optional(),
  shippingRefundAmount: z.number().optional(),
});

export const refundStatusParamsSchema = z.object({
  orderId: z.string().uuid(),
  merchantRefundId: z.string().min(1).max(63),
});

export const createStoreCreditRefundSchema = z.object({
  amount: z.number().positive().refine((amount) => Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-7, 'Use no more than two decimal places.'),
  itemRefundAmount: z.number().optional(),
  shippingRefundAmount: z.number().optional(),
  validityDays: z.number().int().min(1).max(365).optional(),
  customCouponCode: z.string().trim().max(50).optional(),
  minOrderValue: z.number().min(0).optional(),
  reason: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().uuid().optional(),
});

export const createCodManualRefundSchema = z.object({
  amount: z.number().positive().refine((amount) => Math.abs(amount * 100 - Math.round(amount * 100)) < 1e-7, 'Use no more than two decimal places.'),
  itemRefundAmount: z.number().optional(),
  shippingRefundAmount: z.number().optional(),
  refundType: z.enum(['UPI_MANUAL', 'BANK_MANUAL']),
  utrNumber: z.string().trim().min(4, 'UTR / Reference Number must be at least 4 characters'),
  upiId: z.string().trim().max(100).optional(),
  bankDetails: z.object({
    accountHolderName: z.string().trim().max(150),
    accountNumber: z.string().trim().max(50),
    ifscCode: z.string().trim().max(20),
    bankName: z.string().trim().max(100).optional(),
  }).optional(),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().uuid().optional(),
  state: z.enum(['PENDING', 'COMPLETED']).optional(),
});

export const confirmCodManualRefundParamsSchema = z.object({
  orderId: z.string().uuid(),
  refundId: z.string().uuid(),
});

export const confirmCodManualRefundSchema = z.object({
  utrNumber: z.string().trim().min(4, 'UTR / Reference Number must be at least 4 characters'),
  notes: z.string().trim().max(500).optional(),
});

export type CreateCheckoutSessionInput = z.infer<typeof createCheckoutSessionSchema>;
export type VerifyPaymentInput = z.infer<typeof verifyPaymentSchema>;
export type ValidateCouponInput = z.infer<typeof validateCouponSchema>;
export type CreateStoreCreditRefundInput = z.infer<typeof createStoreCreditRefundSchema>;
export type CreateCodManualRefundInput = z.infer<typeof createCodManualRefundSchema>;
export type ConfirmCodManualRefundInput = z.infer<typeof confirmCodManualRefundSchema>;
