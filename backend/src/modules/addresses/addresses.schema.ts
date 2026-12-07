import { z } from 'zod';

export const createAddressSchema = z.object({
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

export const updateAddressSchema = createAddressSchema.partial();

export const addressIdParamSchema = z.object({
  id: z.string().uuid('Invalid address ID format'),
});

export type CreateAddressInput = z.infer<typeof createAddressSchema>;
export type UpdateAddressInput = z.infer<typeof updateAddressSchema>;
export type AddressIdParam = z.infer<typeof addressIdParamSchema>;
