import { FastifyRequest, FastifyReply } from 'fastify';
import { addressesService } from './addresses.service';
import type { CreateAddressInput, UpdateAddressInput, AddressIdParam } from './addresses.schema';

export const listAddresses = async (request: FastifyRequest, reply: FastifyReply) => {
  if (!request.user) {
    return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  }

  const addresses = await addressesService.listAddresses(request.user.id);
  return reply.status(200).send({ data: addresses });
};

export const createAddress = async (
  request: FastifyRequest<{ Body: CreateAddressInput }>,
  reply: FastifyReply
) => {
  if (!request.user) {
    return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  }

  const address = await addressesService.createAddress(request.user.id, request.body);
  return reply.status(201).send({ data: address });
};

export const updateAddress = async (
  request: FastifyRequest<{ Params: AddressIdParam; Body: UpdateAddressInput }>,
  reply: FastifyReply
) => {
  if (!request.user) {
    return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  }

  const address = await addressesService.updateAddress(request.user.id, request.params.id, request.body);
  return reply.status(200).send({ data: address });
};

export const deleteAddress = async (
  request: FastifyRequest<{ Params: AddressIdParam }>,
  reply: FastifyReply
) => {
  if (!request.user) {
    return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  }

  const result = await addressesService.deleteAddress(request.user.id, request.params.id);
  return reply.status(200).send({ data: result });
};

export const setDefaultAddress = async (
  request: FastifyRequest<{ Params: AddressIdParam }>,
  reply: FastifyReply
) => {
  if (!request.user) {
    return reply.status(401).send({ error: { code: 'UNAUTHORIZED', message: 'Not authenticated' } });
  }

  const address = await addressesService.setDefault(request.user.id, request.params.id);
  return reply.status(200).send({ data: address });
};
