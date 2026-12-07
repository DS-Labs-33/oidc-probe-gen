import { FastifyReply, FastifyRequest } from 'fastify';
import { wishlistService } from './wishlist.service';
import { ToggleWishlistDto, MergeWishlistDto } from '@dclub/types';

export async function getWishlist(request: FastifyRequest, reply: FastifyReply) {
  const userId = request.user?.id;
  if (!userId) {
    return reply.status(401).send({ error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } });
  }
  try {
    const items = await wishlistService.getWishlist(userId);
    return reply.send({ data: items });
  } catch (err: any) {
    request.log.error(err, 'getWishlist failed');
    return reply.status(err.statusCode || 500).send({
      error: { message: err.message || 'Internal server error', code: err.code || 'INTERNAL_ERROR' },
    });
  }
}

export async function toggleWishlist(
  request: FastifyRequest<{ Body: ToggleWishlistDto }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    return reply.status(401).send({ error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } });
  }
  try {
    const result = await wishlistService.toggleWishlist(userId, request.body.productId);
    return reply.send({ data: result });
  } catch (err: any) {
    request.log.error(err, 'toggleWishlist failed');
    return reply.status(err.statusCode || 500).send({
      error: { message: err.message || 'Internal server error', code: err.code || 'INTERNAL_ERROR' },
    });
  }
}

export async function addItem(
  request: FastifyRequest<{ Body: ToggleWishlistDto }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    return reply.status(401).send({ error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } });
  }
  try {
    const result = await wishlistService.addItem(userId, request.body.productId);
    return reply.send({ data: result });
  } catch (err: any) {
    request.log.error(err, 'addItem (wishlist) failed');
    return reply.status(err.statusCode || 500).send({
      error: { message: err.message || 'Internal server error', code: err.code || 'INTERNAL_ERROR' },
    });
  }
}

export async function removeItem(
  request: FastifyRequest<{ Params: { productId: string } }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    return reply.status(401).send({ error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } });
  }
  try {
    const result = await wishlistService.removeItem(userId, request.params.productId);
    return reply.send({ data: result });
  } catch (err: any) {
    request.log.error(err, 'removeItem (wishlist) failed');
    return reply.status(err.statusCode || 500).send({
      error: { message: err.message || 'Internal server error', code: err.code || 'INTERNAL_ERROR' },
    });
  }
}

export async function mergeWishlist(
  request: FastifyRequest<{ Body: MergeWishlistDto }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    return reply.status(401).send({ error: { message: 'Unauthorized', code: 'UNAUTHORIZED' } });
  }
  try {
    const items = await wishlistService.mergeWishlist(userId, request.body.productIds);
    return reply.send({ data: items });
  } catch (err: any) {
    request.log.error(err, 'mergeWishlist failed');
    return reply.status(err.statusCode || 500).send({
      error: { message: err.message || 'Internal server error', code: err.code || 'INTERNAL_ERROR' },
    });
  }
}

export async function getGuestWishlist(
  request: FastifyRequest<{ Body: { productIds: string[] } }>,
  reply: FastifyReply
) {
  try {
    const productIds = request.body?.productIds || [];
    const items = await wishlistService.populateProducts(productIds);
    return reply.send({ data: items });
  } catch (err: any) {
    request.log.error(err, 'getGuestWishlist failed');
    return reply.status(err.statusCode || 500).send({
      error: { message: err.message || 'Internal server error', code: err.code || 'INTERNAL_ERROR' },
    });
  }
}

