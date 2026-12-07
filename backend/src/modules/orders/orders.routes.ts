import { FastifyInstance } from 'fastify';
import * as ordersController from './orders.controller';
import { orderIdParamSchema, returnOrderSchema, updateOrderAddressSchema } from './orders.schema';
import { verifyUser } from '../../middleware/auth';

export async function ordersRoutes(fastify: FastifyInstance) {
  // 1. List Current User Orders
  fastify.get(
    '/',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'List orders for authenticated customer',
        tags: ['Orders'],
      },
    },
    ordersController.getUserOrders as any
  );

  // 2. Get Order by ID
  fastify.get(
    '/:id',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Get order details by UUID',
        tags: ['Orders'],
        params: orderIdParamSchema,
      },
    },
    ordersController.getOrderById as any
  );

  // 3. Request Order Return (Within 7-day window)
  fastify.post(
    '/:id/return',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Customer initiates return request with reason and optional notes',
        tags: ['Orders'],
        params: orderIdParamSchema,
        body: returnOrderSchema,
      },
    },
    ordersController.requestCustomerReturn as any
  );

  // 4. Update Order Delivery Address (Before AWB is allocated)
  fastify.put(
    '/:id/address',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Customer updates delivery address for an order before AWB allocation',
        tags: ['Orders'],
        params: orderIdParamSchema,
        body: updateOrderAddressSchema,
      },
    },
    ordersController.updateCustomerOrderAddress as any
  );
}
