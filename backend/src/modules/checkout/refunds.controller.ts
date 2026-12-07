import { FastifyReply, FastifyRequest } from 'fastify';
import { refundsService } from './refunds.service';

export async function listRefunds(
  request: FastifyRequest<{ Params: { orderId: string } }>,
  reply: FastifyReply
) {
  const refunds = await refundsService.listForOrder(request.params.orderId);
  return reply.send({ data: refunds });
}

export async function createRefund(
  request: FastifyRequest<{
    Params: { orderId: string };
    Body: {
      amount: number;
      idempotencyKey: string;
      reason?: string;
      itemRefundAmount?: number;
      shippingRefundAmount?: number;
    };
  }>,
  reply: FastifyReply
) {
  const refund = await refundsService.createForOrder(
    request.params.orderId,
    request.adminUser!.id,
    request.body
  );
  return reply.status(202).send({ data: refund });
}

export async function refreshRefund(
  request: FastifyRequest<{ Params: { orderId: string; merchantRefundId: string } }>,
  reply: FastifyReply
) {
  const refund = await refundsService.refreshForOrder(request.params.orderId, request.params.merchantRefundId);
  return reply.send({ data: refund });
}

export async function createStoreCreditRefund(
  request: FastifyRequest<{
    Params: { orderId: string };
    Body: {
      amount: number;
      itemRefundAmount?: number;
      shippingRefundAmount?: number;
      validityDays?: number;
      customCouponCode?: string;
      minOrderValue?: number;
      reason?: string;
    };
  }>,
  reply: FastifyReply
) {
  const result = await refundsService.processCodStoreCreditRefund(
    request.params.orderId,
    request.adminUser!.id,
    request.body
  );
  return reply.status(201).send({ data: result });
}

export async function createCodManualRefund(
  request: FastifyRequest<{
    Params: { orderId: string };
    Body: {
      amount: number;
      itemRefundAmount?: number;
      shippingRefundAmount?: number;
      refundType: 'UPI_MANUAL' | 'BANK_MANUAL';
      utrNumber: string;
      upiId?: string;
      bankDetails?: any;
      notes?: string;
    };
  }>,
  reply: FastifyReply
) {
  const result = await refundsService.processCodManualRefund(
    request.params.orderId,
    request.adminUser!.id,
    request.body
  );
  return reply.status(201).send({ data: result });
}

export async function confirmCodManualRefund(
  request: FastifyRequest<{
    Params: { orderId: string; refundId: string };
    Body: {
      utrNumber: string;
      notes?: string;
    };
  }>,
  reply: FastifyReply
) {
  const result = await refundsService.confirmCodManualRefund(
    request.params.orderId,
    request.params.refundId,
    request.adminUser!.id,
    request.body
  );
  return reply.send({ data: result });
}