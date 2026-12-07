import { FastifyInstance } from 'fastify';
import { AdminController } from './admin.controller';
import { verifyAdmin } from '../../middleware/auth';
import * as ordersController from '../orders/orders.controller';
import {
  orderIdParamSchema,
  updateOrderStatusSchema,
  adminApproveReturnSchema,
  adminRejectReturnSchema,
  verifyReturnSchema,
} from '../orders/orders.schema';

export async function adminRoutes(fastify: FastifyInstance) {
  // Admin login uses the configured PostgreSQL database.
  fastify.post('/login', AdminController.login as any);

  // Use onRequest to ensure it runs before any potential validation
  fastify.get('/me', { onRequest: [verifyAdmin] }, AdminController.getMe);

  // Admin orders management
  fastify.get('/orders', { onRequest: [verifyAdmin] }, ordersController.listAllOrders as any);
  fastify.get('/orders/:id', { onRequest: [verifyAdmin], schema: { params: orderIdParamSchema } }, ordersController.getOrderById as any);
  fastify.put('/orders/:id/status', { onRequest: [verifyAdmin], schema: { params: orderIdParamSchema, body: updateOrderStatusSchema } }, ordersController.updateOrderStatus as any);
  fastify.post('/orders/:id/return/approve', { onRequest: [verifyAdmin], schema: { params: orderIdParamSchema, body: adminApproveReturnSchema } }, ordersController.adminApproveReturn as any);
  fastify.post('/orders/:id/return/reject', { onRequest: [verifyAdmin], schema: { params: orderIdParamSchema, body: adminRejectReturnSchema } }, ordersController.adminRejectReturn as any);
  fastify.post('/orders/:id/return/verify', { onRequest: [verifyAdmin], schema: { params: orderIdParamSchema, body: verifyReturnSchema } }, ordersController.adminVerifyReturn as any);
}
