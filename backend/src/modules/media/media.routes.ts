import { FastifyInstance } from 'fastify';
import { MediaController } from './media.controller';
import { verifyAdmin } from '../../middleware/auth';

export async function mediaRoutes(fastify: FastifyInstance) {
  fastify.post('/upload', { onRequest: [verifyAdmin] }, MediaController.upload as any);
  fastify.post('/upload-video', { onRequest: [verifyAdmin] }, MediaController.uploadVideo as any);
}
