import { z } from 'zod';

export const toggleWishlistSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

export const mergeWishlistSchema = z.object({
  productIds: z.array(z.string().uuid('Invalid product ID')),
});

export const wishlistProductParamSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

export const guestWishlistSchema = z.object({
  productIds: z.array(z.string().uuid('Invalid product ID')),
});

export type GuestWishlistInput = z.infer<typeof guestWishlistSchema>;

