import { z } from 'zod';

export const phoneSchema = z
  .string()
  .min(10, 'Enter a valid 10-digit Indian mobile number')
  .max(16, 'Phone number is too long')
  .refine(
    (val) => {
      const digits = val.replace(/\D/g, '');
      const mobile = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
      return /^[6-9]\d{9}$/.test(mobile);
    },
    { message: 'Enter a valid 10-digit Indian mobile number' }
  );

export const sendOtpSchema = z.object({
  phone: phoneSchema,
});

export const verifyOtpSchema = z.object({
  phone: phoneSchema,
  token: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

export const addressPresetSchema = z.object({
  id: z.string().optional(),
  tag: z.enum(['HOME', 'WORK', 'OTHER']).default('HOME'),
  isDefault: z.boolean().optional().default(false),
  firstName: z.string().trim().min(1, 'First name is required'),
  lastName: z.string().trim().min(1, 'Last name is required'),
  phone: z.string().trim().min(10, 'Valid 10-digit mobile number required'),
  alternativePhone: z.string().optional().or(z.literal('')),
  addressLine1: z.string().trim().min(3, 'House/Flat/Building is required'),
  addressLine2: z.string().trim().min(2, 'Area / Colony is required'),
  landmark: z.string().trim().min(2, 'Landmark is required'),
  city: z.string().trim().min(2, 'City is required'),
  state: z.string().trim().min(2, 'State is required'),
  postalCode: z.string().trim().min(6, '6-digit PIN code is required'),
  country: z.string().optional().default('India'),
});

export const updateProfileSchema = z.object({
  firstName: z
    .string()
    .trim()
    .min(1, 'First name cannot be empty')
    .max(100, 'First name is too long')
    .optional(),
  lastName: z
    .string()
    .trim()
    .max(100, 'Last name is too long')
    .optional()
    .nullable()
    .or(z.literal('')),
  email: z
    .string()
    .trim()
    .email('Please enter a valid email address')
    .max(255, 'Email address is too long')
    .optional()
    .nullable()
    .or(z.literal('')),
  dob: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date of birth must be in YYYY-MM-DD format')
    .refine(
      (val) => {
        if (!val) return true;
        const d = new Date(val);
        return !isNaN(d.getTime()) && d <= new Date();
      },
      { message: 'Date of birth cannot be in the future' }
    )
    .optional()
    .nullable()
    .or(z.literal('')),
  addresses: z.array(addressPresetSchema).optional(),
});

export type SendOtpInput = z.infer<typeof sendOtpSchema>;
export type VerifyOtpInput = z.infer<typeof verifyOtpSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type AddressPresetInput = z.infer<typeof addressPresetSchema>;
