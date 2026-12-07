import { z } from 'zod';
import { phoneSchema, sendOtpSchema, verifyOtpSchema, updateProfileSchema } from '@dclub/schema';

export { phoneSchema, sendOtpSchema, verifyOtpSchema, updateProfileSchema };

export const userResponseSchema = z.object({
  id: z.string(),
  phone: z.string().optional(),
  email: z.string().nullable().optional(),
  firstName: z.string().nullable().optional(),
  lastName: z.string().nullable().optional(),
  dob: z
    .union([z.string(), z.date()])
    .transform((val) => (val instanceof Date ? val.toISOString().split('T')[0] : val ? String(val).split('T')[0] : null))
    .nullable()
    .optional(),
  status: z.enum(['ACTIVE', 'BANNED', 'INACTIVE']).optional(),
  role: z.enum(['CUSTOMER', 'ADMIN']).optional(),
  wishlist: z.any().optional(),
  orders: z.any().optional(),
  addresses: z.any().optional(),
  lastLoginAt: z
    .union([z.string(), z.date()])
    .transform((val) => (val instanceof Date ? val.toISOString() : val ? String(val) : null))
    .nullable()
    .optional(),
  createdAt: z
    .union([z.string(), z.date()])
    .transform((val) => (val instanceof Date ? val.toISOString() : String(val))),
  updatedAt: z
    .union([z.string(), z.date()])
    .transform((val) => (val instanceof Date ? val.toISOString() : String(val))),
});

export const sendOtpResponseSchema = z.object({
  data: z.object({
    message: z.string(),
    phone: z.string(),
    devOtp: z.string().optional(),
  }),
});

export const refreshSessionSchema = z
  .object({
    refreshToken: z.string().min(1).optional(),
  })
  .nullish();

export const verifyOtpResponseSchema = z.object({
  data: z.object({
    accessToken: z.string(),
    refreshToken: z.string().optional(),
    expiresIn: z.number().optional(),
    user: userResponseSchema,
  }),
});

export const userProfileResponseSchema = z.object({
  data: userResponseSchema,
});
