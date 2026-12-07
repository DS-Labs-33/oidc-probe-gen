import { FastifyInstance } from 'fastify';
import { SettingsController } from './settings.controller';
import { verifyAdmin } from '../../middleware/auth';

export async function publicSettingsRoutes(fastify: FastifyInstance) {
  fastify.get('/offer-bar', SettingsController.getPublicOfferBar);
  fastify.get('/', SettingsController.getPublicSettings);
}

export async function adminSettingsRoutes(fastify: FastifyInstance) {
  fastify.get('/', { onRequest: [verifyAdmin] }, SettingsController.getAdminSettings);
  fastify.put('/', { onRequest: [verifyAdmin] }, SettingsController.updateSettings);
}
