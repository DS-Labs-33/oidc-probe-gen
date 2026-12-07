import { FastifyRequest, FastifyReply } from 'fastify';
import { checkoutService } from './checkout.service';
import { CreateCheckoutSessionInput, validateCouponSchema, VerifyPaymentInput } from './checkout.schema';
import { AppError } from '../../errors/AppError';

export async function createCheckoutSession(
  request: FastifyRequest<{ Body: CreateCheckoutSessionInput }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    throw new AppError({
      message: 'Authentication required to checkout.',
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }
  const result = await checkoutService.createCheckoutSession(userId, request.body);
  return reply.status(201).send({ data: result });
}

export async function verifyPayment(
  request: FastifyRequest<{ Body: VerifyPaymentInput }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    throw new AppError({
      message: 'Authentication required to verify payment.',
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }
  const result = await checkoutService.verifyPayment(request.body, userId);
  return reply.send({ data: result });
}

export async function cancelPayment(
  request: FastifyRequest<{ Body: { orderId: string } }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    throw new AppError({
      message: 'Authentication required to cancel payment.',
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }
  const result = await checkoutService.cancelPayment(request.body.orderId, userId);
  return reply.send({ data: result });
}

export async function validateCoupon(request: FastifyRequest, reply: FastifyReply) {
  const input = validateCouponSchema.parse(request.body);
  const result = await checkoutService.validateCoupon(input, request.user?.id);
  return reply.send({ data: result });
}

export async function getOrderReceipt(
  request: FastifyRequest<{ Params: { orderId: string } }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    throw new AppError({
      message: 'Authentication required to access order receipt.',
      statusCode: 401,
      code: 'UNAUTHORIZED',
    });
  }
  const tokenHeader = request.headers['x-order-receipt-token'];
  const query = (request.query || {}) as { token?: string; receiptToken?: string };
  const token =
    (Array.isArray(tokenHeader) ? tokenHeader[0] : tokenHeader) ||
    query.token ||
    query.receiptToken;
  const result = await checkoutService.getOrderReceipt(request.params.orderId, token || '', userId);
  reply.header('Cache-Control', 'no-store');
  return reply.send({ data: result });
}

export async function getCheckoutConfig(
  _request: FastifyRequest,
  reply: FastifyReply
) {
  const config = checkoutService.getPublicConfig();
  return reply.send({ data: config });
}

export async function testCredentials(
  _request: FastifyRequest,
  reply: FastifyReply
) {
  const result = await checkoutService.testCredentials();
  return reply.send({ data: result });
}

export async function handleWebhook(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const result = await checkoutService.handleWebhook(
    request.body,
    request.headers,
    request.rawBody
  );
  return reply.send(result);
}

