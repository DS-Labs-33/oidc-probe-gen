import { FastifyRequest, FastifyReply } from 'fastify';
import { ordersService } from './orders.service';
import { AppError } from '../../errors/AppError';

export async function getUserOrders(
  request: FastifyRequest,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    throw new AppError({ message: 'Unauthorized', statusCode: 401, code: 'UNAUTHORIZED' });
  }
  const orders = await ordersService.getUserOrders(userId);
  return reply.send({ data: orders });
}

export async function getOrderById(
  request: FastifyRequest<{ Params: { id: string } }>,
  reply: FastifyReply
) {
  const isAdmin = !!request.adminUser;
  const userId = request.user?.id;
  if (!isAdmin && !userId) {
    throw new AppError({ message: 'Unauthorized', statusCode: 401, code: 'UNAUTHORIZED' });
  }
  const order = await ordersService.getOrderById(request.params.id, isAdmin ? undefined : userId);
  if (!order) {
    throw new AppError({ message: 'Order not found', statusCode: 404, code: 'ORDER_NOT_FOUND' });
  }
  return reply.send({ data: order });
}

export async function listAllOrders(
  request: FastifyRequest<{ Querystring: { status?: string; search?: string } }>,
  reply: FastifyReply
) {
  const orders = await ordersService.listAllOrders(request.query);
  return reply.send({ data: orders });
}

export async function updateOrderStatus(
  request: FastifyRequest<{
    Params: { id: string };
    Body: { status: string; trackingNumber?: string; carrier?: string };
  }>,
  reply: FastifyReply
) {
  const { status, trackingNumber, carrier } = request.body;
  const updated = await ordersService.updateStatus(request.params.id, status, trackingNumber, carrier);
  if (!updated) {
    throw new AppError({ message: 'Order not found', statusCode: 404, code: 'ORDER_NOT_FOUND' });
  }
  return reply.send({ data: updated });
}

export async function requestCustomerReturn(
  request: FastifyRequest<{
    Params: { id: string };
    Body: { reason: string; notes?: string };
  }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    throw new AppError({ message: 'Unauthorized', statusCode: 401, code: 'UNAUTHORIZED' });
  }
  const updated = await ordersService.requestReturn(request.params.id, userId, request.body);
  return reply.send({ data: updated, message: 'Return request submitted successfully.' });
}

export async function updateCustomerOrderAddress(
  request: FastifyRequest<{
    Params: { id: string };
    Body: import('./orders.schema').UpdateOrderAddressInput;
  }>,
  reply: FastifyReply
) {
  const userId = request.user?.id;
  if (!userId) {
    throw new AppError({ message: 'Unauthorized', statusCode: 401, code: 'UNAUTHORIZED' });
  }
  const updated = await ordersService.updateCustomerOrderAddress(request.params.id, userId, request.body);
  return reply.send({ data: updated, message: 'Delivery address updated successfully.' });
}

export async function adminApproveReturn(
  request: FastifyRequest<{
    Params: { id: string };
    Body?: { adminNotes?: string };
  }>,
  reply: FastifyReply
) {
  const adminId = request.adminUser?.id;
  const updated = await ordersService.adminApproveReturn(
    request.params.id,
    adminId,
    request.body?.adminNotes
  );
  return reply.send({ data: updated, message: 'Return approved and reverse pickup scheduled in Shiprocket.' });
}

export async function adminRejectReturn(
  request: FastifyRequest<{
    Params: { id: string };
    Body: { reason: string };
  }>,
  reply: FastifyReply
) {
  const adminId = request.adminUser?.id;
  if (!request.body?.reason?.trim()) {
    throw new AppError({ message: 'Rejection reason is required', statusCode: 400, code: 'REASON_REQUIRED' });
  }
  const updated = await ordersService.adminRejectReturn(
    request.params.id,
    request.body.reason.trim(),
    adminId
  );
  return reply.send({ data: updated, message: 'Return request rejected.' });
}

export async function adminVerifyReturn(
  request: FastifyRequest<{
    Params: { id: string };
    Body: {
      conditionStatus: 'ACCEPTED' | 'REJECTED';
      verificationNotes?: string;
      rejectionReason?: string;
    };
  }>,
  reply: FastifyReply
) {
  const adminId = request.adminUser?.id;
  const updated = await ordersService.adminVerifyReturn(
    request.params.id,
    adminId,
    request.body
  );
  const isAccepted = request.body.conditionStatus !== 'REJECTED';
  return reply.send({
    data: updated,
    message: isAccepted
      ? 'Return verified and accepted. Order is now eligible for refund.'
      : 'Return rejected during warehouse inspection.',
  });
}



