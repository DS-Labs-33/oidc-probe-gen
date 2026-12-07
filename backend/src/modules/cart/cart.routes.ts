import { FastifyInstance } from 'fastify';
import * as cartController from './cart.controller';
import { syncCartSchema } from '../../schema/cart.schema';
import { tryVerifyUser } from '../../middleware/auth';

export async function cartRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/sync',
    {
      onRequest: [tryVerifyUser],
      schema: {
        description: 'Sync client shopping bag items against current live product pricing and stock availability',
        tags: ['Cart'],
        body: syncCartSchema,
      },
    },
    cartController.syncCart as any
  );
}
