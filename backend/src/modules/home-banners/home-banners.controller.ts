import { FastifyRequest, FastifyReply } from 'fastify';
import { HomeBannersRepository } from './home-banners.repository';

const repository = new HomeBannersRepository();

export class HomeBannersController {
  static async listActive(_request: FastifyRequest, reply: FastifyReply) {
    const banners = await repository.listActive();
    reply.header('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    return reply.send({ data: banners });
  }

  static async listAll(_request: FastifyRequest, reply: FastifyReply) {
    const banners = await repository.listAll();
    reply.header('Cache-Control', 'no-store');
    return reply.send({ data: banners });
  }

  static async create(request: FastifyRequest, reply: FastifyReply) {
    const banner = await repository.create(request.body as any);
    return reply.status(201).send({ data: banner });
  }

  static async update(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const banner = await repository.update(request.params.id, request.body as any);
    return reply.send({ data: banner });
  }

  static async remove(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    await repository.remove(request.params.id);
    return reply.status(204).send();
  }

  static async reorder(
    request: FastifyRequest<{ Body: { updates: Array<{ id: string; sort_order: number }> } }>,
    reply: FastifyReply
  ) {
    await repository.reorder(request.body.updates);
    return reply.status(204).send();
  }
}
