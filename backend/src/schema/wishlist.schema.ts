import { z } from 'zod';

export const toggleWishlistSchema = z.object({
  productId: z.string().uuid('Invalid product ID'),
});

export const mergeWishlistSchema = z.object({
  productIds: z.array(z.string().uuid('Invalid product ID')),
});
