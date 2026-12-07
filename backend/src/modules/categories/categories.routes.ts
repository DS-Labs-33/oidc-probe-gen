import { FastifyInstance } from 'fastify';
import { CategoriesController } from './categories.controller';
import { ProductsController } from '../products/products.controller';
import { createCategorySchema, updateCategorySchema, createSubcategorySchema, updateSubcategorySchema, z } from '@dclub/schema';
import { verifyAdmin, tryVerifyAdmin } from '../../middleware/auth';

const idParamSchema = z.object({ id: z.string() });
const uuidParamSchema = z.object({ id: z.string().uuid('Invalid category or subcategory ID') });
const deleteCategoryQuerySchema = z.object({
  force: z.enum(['true', 'false']).optional(),
});
const subcategoryQuerySchema = z.object({ categoryId: z.string().optional() });
const reorderSchema = z.object({
  updates: z.array(z.object({ id: z.string().uuid('Invalid ID in reorder list'), sort_order: z.number() })),
});

export async function categoryRoutes(fastify: FastifyInstance) {
  // Navigation (cached upfront for top navigation bar & mega-menu)
  fastify.get('/navigation', CategoriesController.getNavigation as any);

  // Subcategories
  fastify.get('/subcategories', { schema: { querystring: subcategoryQuerySchema } }, CategoriesController.listSubcategories as any);
  fastify.get('/subcategories/:id', { schema: { params: idParamSchema } }, CategoriesController.getSubcategoryByIdOrSlug as any);
  fastify.get('/subcategories/:subcategorySlug/products', { onRequest: [tryVerifyAdmin] }, ProductsController.getCategoryProducts as any);
  fastify.post('/subcategories', { onRequest: [verifyAdmin], schema: { body: createSubcategorySchema } }, CategoriesController.createSubcategory as any);
  fastify.put('/subcategories/reorder', { onRequest: [verifyAdmin], schema: { body: reorderSchema } }, CategoriesController.reorderSubcategories as any);
  fastify.put('/subcategories/:id', { onRequest: [verifyAdmin], schema: { params: uuidParamSchema, body: updateSubcategorySchema } }, CategoriesController.updateSubcategory as any);
  fastify.delete('/subcategories/:id', { onRequest: [verifyAdmin], schema: { params: uuidParamSchema } }, CategoriesController.deleteSubcategory as any);

  // Categories
  fastify.get('/', CategoriesController.listCategories as any);
  fastify.get('/:id', { schema: { params: idParamSchema } }, CategoriesController.getCategoryByIdOrSlug as any);
  fastify.get('/:id/subcategories', { schema: { params: idParamSchema } }, CategoriesController.getSubcategoriesByCategory as any);
  fastify.get('/:categorySlug/products', { onRequest: [tryVerifyAdmin] }, ProductsController.getCategoryProducts as any);
  fastify.post('/', { onRequest: [verifyAdmin], schema: { body: createCategorySchema } }, CategoriesController.createCategory as any);
  fastify.put('/reorder', { onRequest: [verifyAdmin], schema: { body: reorderSchema } }, CategoriesController.reorderCategories as any);
  fastify.put('/:id', { onRequest: [verifyAdmin], schema: { params: uuidParamSchema, body: updateCategorySchema } }, CategoriesController.updateCategory as any);
  fastify.delete('/:id', { onRequest: [verifyAdmin], schema: { params: uuidParamSchema, querystring: deleteCategoryQuerySchema } }, CategoriesController.deleteCategory as any);
}
