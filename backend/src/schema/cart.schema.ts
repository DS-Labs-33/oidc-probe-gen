import { z } from 'zod';


export const syncCartItemSchema = z.object({
  id: z.string().optional(),
  productId: z.string().uuid('Invalid product ID').optional().nullable(),
  variantId: z.string().uuid('Invalid variant ID').optional().nullable(),
  variantSku: z.string().optional().nullable(),
  selectedColor: z.string().optional().nullable(),
  selectedSize: z.string().optional().nullable(),
  quantity: z.number().int().min(1).default(1),
  unitPrice: z.number().optional().nullable(),
});

export const syncCartSchema = z.object({
  items: z.array(syncCartItemSchema),
  couponCode: z.string().optional().nullable(),
});

export type SyncCartInput = z.infer<typeof syncCartSchema>;
export type SyncCartItemInput = z.infer<typeof syncCartItemSchema>;
