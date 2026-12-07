import { FastifyRequest, FastifyReply } from 'fastify';
import { cartService } from './cart.service';
import { SyncCartInput } from '../../schema/cart.schema';

export async function syncCart(
  request: FastifyRequest<{ Body: SyncCartInput }>,
  reply: FastifyReply
) {
  const result = await cartService.syncCart(request.body, request.user?.id);
  return reply.send({ data: result });
}
