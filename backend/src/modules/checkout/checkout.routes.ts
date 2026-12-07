import { FastifyInstance } from 'fastify';
import * as checkoutController from './checkout.controller';
import {
  createCheckoutSessionSchema,
  createRefundSchema,
  orderReceiptParamsSchema,
  refundOrderParamsSchema,
  refundStatusParamsSchema,
  createStoreCreditRefundSchema,
  createCodManualRefundSchema,
  confirmCodManualRefundParamsSchema,
  confirmCodManualRefundSchema,
  verifyPaymentSchema,
  validateCouponSchema,
} from './checkout.schema';
import { tryVerifyUser, verifyAdmin, verifyUser } from '../../middleware/auth';
import * as refundsController from './refunds.controller';

export async function checkoutRoutes(fastify: FastifyInstance) {
  fastify.post(
    '/coupons/validate',
    {
      onRequest: [tryVerifyUser],
      schema: { description: 'Validate a coupon for cart display; checkout recalculates the final discount', tags: ['Checkout'], body: validateCouponSchema },
    },
    checkoutController.validateCoupon
  );

  fastify.get('/refunds/:orderId', { onRequest: [verifyAdmin], schema: { params: refundOrderParamsSchema } }, refundsController.listRefunds as any);
  fastify.post('/refunds/:orderId', { onRequest: [verifyAdmin], schema: { params: refundOrderParamsSchema, body: createRefundSchema } }, refundsController.createRefund as any);
  fastify.post('/refunds/:orderId/:merchantRefundId/refresh', { onRequest: [verifyAdmin], schema: { params: refundStatusParamsSchema } }, refundsController.refreshRefund as any);
  fastify.post('/refunds/:orderId/store-credit', { onRequest: [verifyAdmin], schema: { params: refundOrderParamsSchema, body: createStoreCreditRefundSchema } }, refundsController.createStoreCreditRefund as any);
  fastify.post('/refunds/:orderId/cod-manual', { onRequest: [verifyAdmin], schema: { params: refundOrderParamsSchema, body: createCodManualRefundSchema } }, refundsController.createCodManualRefund as any);
  fastify.post('/refunds/:orderId/:refundId/confirm-manual', { onRequest: [verifyAdmin], schema: { params: confirmCodManualRefundParamsSchema, body: confirmCodManualRefundSchema } }, refundsController.confirmCodManualRefund as any);

  // 1. Create PhonePe Checkout Session (or a COD order)
  fastify.post(
    '/create-session',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Create order and initiate PhonePe Standard Checkout',
        tags: ['Checkout'],
        body: createCheckoutSessionSchema,
      },
    },
    checkoutController.createCheckoutSession as any
  );

  // 2. Verify Payment
  fastify.post(
    '/verify-payment',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Verify PhonePe order status from the server',
        tags: ['Checkout'],
        body: verifyPaymentSchema,
      },
    },
    checkoutController.verifyPayment as any
  );

  // 2b. Cancel Payment Session
  fastify.post(
    '/cancel-session',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Cancel uncompleted PhonePe checkout session and release reserved inventory',
        tags: ['Checkout'],
        body: verifyPaymentSchema,
      },
    },
    checkoutController.cancelPayment as any
  );

  fastify.get(
    '/orders/:orderId/receipt',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Read a limited order receipt using its signed checkout token',
        tags: ['Checkout'],
        params: orderReceiptParamsSchema,
      },
    },
    checkoutController.getOrderReceipt as any
  );

  // 3. Public Checkout Config
  fastify.get(
    '/config',
    {
      schema: {
        description: 'Get public payment configuration (environment and public app ID)',
        tags: ['Checkout'],
      },
    },
    checkoutController.getCheckoutConfig as any
  );

  // 4. Report PhonePe configuration without initiating a transaction
  fastify.get(
    '/phonepe/status',
    {
      onRequest: [verifyAdmin],
      schema: {
        description: 'Report PhonePe payment and webhook configuration status',
        tags: ['Checkout'],
      },
    },
    checkoutController.testCredentials as any
  );

  // 5. PhonePe callback
  fastify.post(
    '/webhook',
    {
      schema: {
        description: 'PhonePe asynchronous payment callback',
        tags: ['Checkout'],
      },
    },
    checkoutController.handleWebhook as any
  );
}
