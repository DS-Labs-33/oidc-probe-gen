import { FastifyInstance } from 'fastify';
import { AdminCouponsController } from './admin-coupons.controller';
import { verifyAdmin } from '../../middleware/auth';

export async function adminCouponsRoutes(fastify: FastifyInstance) {
  fastify.get('/', { onRequest: [verifyAdmin] }, AdminCouponsController.listCoupons);
  fastify.post('/', { onRequest: [verifyAdmin] }, AdminCouponsController.createCoupon);
  fastify.put('/:id', { onRequest: [verifyAdmin] }, AdminCouponsController.updateCoupon);
  fastify.delete('/:id', { onRequest: [verifyAdmin] }, AdminCouponsController.deleteCoupon);
}
