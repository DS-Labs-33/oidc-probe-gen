import { FastifyInstance } from 'fastify';
import * as wishlistController from './wishlist.controller';
import {
  toggleWishlistSchema,
  mergeWishlistSchema,
  wishlistProductParamSchema,
} from './wishlist.schema';
import { verifyUser } from '../../middleware/auth';

export async function wishlistRoutes(fastify: FastifyInstance) {
  // 1. Get Wishlist (Authenticated)
  fastify.get(
    '/',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Get all wishlisted products for authenticated customer',
        tags: ['Wishlist'],
      },
    },
    wishlistController.getWishlist as any
  );

  // 2. Toggle Wishlist
  fastify.post(
    '/toggle',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Toggle product in/out of customer wishlist',
        tags: ['Wishlist'],
        body: toggleWishlistSchema,
      },
    },
    wishlistController.toggleWishlist as any
  );

  // 3. Add to Wishlist
  fastify.post(
    '/items',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Add a product to customer wishlist',
        tags: ['Wishlist'],
        body: toggleWishlistSchema,
      },
    },
    wishlistController.addItem as any
  );

  // 4. Remove from Wishlist
  fastify.delete(
    '/items/:productId',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Remove a product from customer wishlist',
        tags: ['Wishlist'],
        params: wishlistProductParamSchema,
      },
    },
    wishlistController.removeItem as any
  );

  // 5. Merge Guest Wishlist
  fastify.post(
    '/merge',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Merge guest wishlist product IDs into customer wishlist',
        tags: ['Wishlist'],
        body: mergeWishlistSchema,
      },
    },
    wishlistController.mergeWishlist as any
  );

  // 6. Guest Wishlist Products (Unauthenticated)
  fastify.post(
    '/guest',
    {
      schema: {
        description: 'Fetch populated products for guest wishlist IDs',
        tags: ['Wishlist'],
      },
    },
    wishlistController.getGuestWishlist as any
  );
}

