import { FastifyInstance } from 'fastify';
import { PagesController } from './pages.controller';
import { verifyAdmin } from '../../middleware/auth';

export async function publicPagesRoutes(fastify: FastifyInstance) {
  fastify.get('/', PagesController.listPages);
  fastify.get('/:slug', PagesController.getPageBySlug);
}

export async function adminPagesRoutes(fastify: FastifyInstance) {
  fastify.put('/:slug', { onRequest: [verifyAdmin] }, PagesController.updatePageBySlug);
}
