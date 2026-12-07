import { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { HomeBannersController } from './home-banners.controller';
import {
  createHomeBannerSchema,
  updateHomeBannerSchema,
  reorderHomeBannersSchema,
} from './home-banners.schema';
import { verifyAdmin } from '../../middleware/auth';

const uuidParamSchema = z.object({ id: z.string().uuid('Invalid home banner ID') });

export async function publicHomeBannersRoutes(fastify: FastifyInstance) {
  fastify.get('/', HomeBannersController.listActive as any);
}

export async function adminHomeBannersRoutes(fastify: FastifyInstance) {
  fastify.get('/', { onRequest: [verifyAdmin] }, HomeBannersController.listAll as any);
  fastify.post(
    '/',
    { onRequest: [verifyAdmin], schema: { body: createHomeBannerSchema } },
    HomeBannersController.create as any
  );
  fastify.put(
    '/reorder',
    { onRequest: [verifyAdmin], schema: { body: reorderHomeBannersSchema } },
    HomeBannersController.reorder as any
  );
  fastify.put(
    '/:id',
    { onRequest: [verifyAdmin], schema: { params: uuidParamSchema, body: updateHomeBannerSchema } },
    HomeBannersController.update as any
  );
  fastify.delete(
    '/:id',
    { onRequest: [verifyAdmin], schema: { params: uuidParamSchema } },
    HomeBannersController.remove as any
  );
}
