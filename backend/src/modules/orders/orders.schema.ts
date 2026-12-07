import { z } from 'zod';

export const addressSchema = z.object({
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  phone: z.string().trim().min(10, 'Phone must be at least 10 digits'),
  email: z.string().email().optional(),
  addressLine1: z.string().trim().min(3, 'Address line 1 is required'),
  addressLine2: z.string().trim().min(2, 'Area / Colony is required'),
  landmark: z.string().trim().min(2, 'Landmark is required'),
  city: z.string().trim().min(2, 'City is required'),
  state: z.string().trim().min(2, 'State is required'),
  postalCode: z.string().trim().min(5, 'Postal / PIN code is required'),
  country: z.string().default('India'),
}).transform((data) => ({
  ...data,
  fullName: `${data.firstName} ${data.lastName}`.trim(),
}));

export const orderItemInputSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
  variantId: z.string().uuid('Invalid variant ID').optional(),
  quantity: z.number().int().positive('Quantity must be at least 1'),
});

export const createOrderSchema = z.object({
  items: z.array(orderItemInputSchema).min(1, 'Order must contain at least one item'),
  addressId: z.string().uuid('Valid saved address ID is required'),
  paymentMethod: z.enum(['ONLINE', 'COD']).default('ONLINE'),
  couponCode: z.string().optional(),
  customerNotes: z.string().optional(),
});

export const orderIdParamSchema = z.object({
  id: z.string().uuid(),
});

export const orderNumberParamSchema = z.object({
  orderNumber: z.string(),
});

export const returnOrderSchema = z.object({
  reason: z.enum([
    'SIZE_FIT_ISSUE',
    'DEFECTIVE_DAMAGED',
    'WRONG_ITEM',
    'QUALITY_NOT_AS_EXPECTED',
    'DIFFERENT_FROM_PICTURES',
    'OTHER',
  ]),
  notes: z.string().trim().optional(),
  refundPreference: z.enum(['ORIGINAL_SOURCE', 'STORE_CREDIT', 'UPI', 'BANK_ACCOUNT']).optional(),
  refundUpiId: z.string().trim().max(100).optional(),
  refundBankDetails: z.object({
    accountHolderName: z.string().trim().max(150),
    accountNumber: z.string().trim().max(50),
    ifscCode: z.string().trim().max(20),
    bankName: z.string().trim().max(100).optional(),
  }).optional(),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type AddressInput = z.infer<typeof addressSchema>;
export type OrderItemInput = z.infer<typeof orderItemInputSchema>;
export type ReturnOrderInput = z.infer<typeof returnOrderSchema>;

export const updateOrderAddressSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(100),
  phone: z.string().trim().regex(/^[0-9]{10}$/, 'Phone number must be exactly 10 digits'),
  addressLine1: z.string().trim().min(3, 'Address line 1 is required').max(200),
  addressLine2: z.string().trim().max(200).optional().nullable(),
  city: z.string().trim().min(2, 'City is required').max(100),
  state: z.string().trim().min(2, 'State is required').max(100),
  postalCode: z.string().trim().regex(/^[0-9]{6}$/, 'Postal pincode must be exactly 6 digits'),
});

export type UpdateOrderAddressInput = z.infer<typeof updateOrderAddressSchema>;

export const verifyReturnSchema = z.object({
  conditionStatus: z.enum(['ACCEPTED', 'REJECTED']),
  verificationNotes: z.string().trim().max(1000).optional(),
  rejectionReason: z.string().trim().max(500).optional(),
}).refine(
  (data) => data.conditionStatus !== 'REJECTED' || (data.rejectionReason && data.rejectionReason.length >= 3),
  { message: 'A rejection reason of at least 3 characters is required when rejecting a return.', path: ['rejectionReason'] }
);

export type VerifyReturnInput = z.infer<typeof verifyReturnSchema>;

export const adminApproveReturnSchema = z.object({
  adminNotes: z.string().trim().max(1000).optional(),
});

export const adminRejectReturnSchema = z.object({
  reason: z.string().trim().min(3, 'Rejection reason must be at least 3 characters').max(500),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum([
    'CONFIRMED',
    'PROCESSING',
    'PICKUP_SCHEDULED',
    'PICKED_UP',
    'IN_TRANSIT',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'UNDELIVERED',
    'DELAYED',
    'RTO_INITIATED',
    'RTO_IN_TRANSIT',
    'RTO_OUT_FOR_DELIVERY',
    'RTO_DELIVERED',
    'RETURN_REQUESTED',
    'RETURN_APPROVED',
    'RETURN_PICKUP_SCHEDULED',
    'RETURN_PICKED_UP',
    'RETURN_IN_TRANSIT',
    'RETURN_OUT_FOR_DELIVERY',
    'RETURN_DELIVERED',
    'RETURN_VERIFIED',
    'RETURN_REJECTED',
    'REFUNDED',
    'CANCELLED',
  ]),
  trackingNumber: z.string().trim().optional(),
  carrier: z.string().trim().optional(),
});



