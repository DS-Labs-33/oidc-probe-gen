import { FastifyRequest, FastifyReply } from 'fastify';
import { CategoryRepository } from './categories.repository';
import { AppError } from '../../errors/AppError';

const repository = new CategoryRepository();

export class CategoriesController {
  static async listCategories(request: FastifyRequest, reply: FastifyReply) {
    const categories = await repository.listCategories();
    reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    return reply.send({ data: categories });
  }

  static async getNavigation(request: FastifyRequest, reply: FastifyReply) {
    const navigation = await repository.getNavigation();
    reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    return reply.send({ data: navigation });
  }

  static async getCategoryByIdOrSlug(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const { id } = request.params;
    const category = await repository.getCategoryByIdOrSlug(id);
    if (!category) {
      throw new AppError({ message: 'Category not found', statusCode: 404, code: 'NOT_FOUND' });
    }
    return reply.send({ data: category });
  }

  static async getSubcategoriesByCategory(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const { id } = request.params;
    const subcategories = await repository.getSubcategoriesByCategory(id);
    return reply.send({ data: subcategories });
  }

  static async createCategory(request: FastifyRequest<{ Body: any }>, reply: FastifyReply) {
    const payload = request.body;
    const category = await repository.createCategory(payload);
    repository.invalidateCache();
    return reply.status(201).send({ data: category });
  }

  static async updateCategory(request: FastifyRequest<{ Params: { id: string }; Body: any }>, reply: FastifyReply) {
    const { id } = request.params;
    const payload = request.body;
    const category = await repository.updateCategory(id, payload);
    repository.invalidateCache();
    return reply.send({ data: category });
  }

  static async deleteCategory(
    request: FastifyRequest<{ Params: { id: string }; Querystring: { force?: 'true' | 'false' } }>,
    reply: FastifyReply
  ) {
    const { id } = request.params;
    const force = request.query?.force === 'true';
    await repository.deleteCategory(id, { force });
    repository.invalidateCache();
    return reply.status(204).send();
  }

  static async reorderCategories(request: FastifyRequest<{ Body: { updates: { id: string; sort_order: number }[] } }>, reply: FastifyReply) {
    const { updates } = request.body;
    await repository.reorderCategories(updates);
    repository.invalidateCache();
    return reply.status(204).send();
  }

  // Subcategories
  static async listSubcategories(request: FastifyRequest<{ Querystring: { categoryId?: string } }>, reply: FastifyReply) {
    const { categoryId } = request.query;
    const subcategories = await repository.listSubcategories(categoryId);
    return reply.send({ data: subcategories });
  }

  static async getSubcategoryByIdOrSlug(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const { id } = request.params;
    const subcategory = await repository.getSubcategoryByIdOrSlug(id);
    if (!subcategory) {
      throw new AppError({ message: 'Subcategory not found', statusCode: 404, code: 'NOT_FOUND' });
    }
    return reply.send({ data: subcategory });
  }

  static async createSubcategory(request: FastifyRequest<{ Body: any }>, reply: FastifyReply) {
    const payload = request.body;
    const subcategory = await repository.createSubcategory(payload);
    return reply.status(201).send({ data: subcategory });
  }

  static async updateSubcategory(request: FastifyRequest<{ Params: { id: string }; Body: any }>, reply: FastifyReply) {
    const { id } = request.params;
    const payload = request.body;
    const subcategory = await repository.updateSubcategory(id, payload);
    return reply.send({ data: subcategory });
  }

  static async deleteSubcategory(request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) {
    const { id } = request.params;
    await repository.deleteSubcategory(id);
    return reply.status(204).send();
  }

  static async reorderSubcategories(request: FastifyRequest<{ Body: { updates: { id: string; sort_order: number }[] } }>, reply: FastifyReply) {
    const { updates } = request.body;
    await repository.reorderSubcategories(updates);
    return reply.status(204).send();
  }
}
