import { FastifyInstance } from 'fastify';
import { ProductsController } from './products.controller';
import { createProductSchema, updateProductSchema, productStatusSchema, z } from '@dclub/schema';
import { verifyAdmin, tryVerifyAdmin } from '../../middleware/auth';

const idParamSchema = z.object({ id: z.string() });
const categoryParamSchema = z.object({ categorySlug: z.string() });
const categoryAndIdParamSchema = z.object({ categorySlug: z.string(), id: z.string() });

const getCategoryProductsQuerySchema = z.object({
  subcategory: z.union([z.string(), z.array(z.string())]).optional(),
  subcategorySlug: z.string().optional(),
  query: z.string().optional(),
  size: z.union([z.string(), z.array(z.string())]).optional(),
  sizes: z.union([z.string(), z.array(z.string())]).optional(),
  color: z.union([z.string(), z.array(z.string())]).optional(),
  colors: z.union([z.string(), z.array(z.string())]).optional(),
  inStock: z.union([z.string(), z.boolean()]).optional(),
  brand: z.string().optional(),
  page: z.coerce.number().min(1).optional(),
  limit: z.coerce.number().min(1).max(100).optional(),
  status: productStatusSchema.optional(),
  tags: z.union([z.string(), z.array(z.string())]).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.string().optional(),
  slug: z.string().optional(),
  excludeId: z.string().optional(),
});

const getProductsQuerySchema = z.object({
  query: z.string().optional(),
  category: z.union([z.string(), z.array(z.string())]).optional(),
  categorySlug: z.string().optional(),
  subcategory: z.union([z.string(), z.array(z.string())]).optional(),
  subcategorySlug: z.string().optional(),
  size: z.union([z.string(), z.array(z.string())]).optional(),
  sizes: z.union([z.string(), z.array(z.string())]).optional(),
  color: z.union([z.string(), z.array(z.string())]).optional(),
  colors: z.union([z.string(), z.array(z.string())]).optional(),
  inStock: z.union([z.string(), z.boolean()]).optional(),
  brand: z.string().optional(),
  page: z.coerce.number().min(1).optional(),
  limit: z.coerce.number().min(1).max(100).optional(),
  status: productStatusSchema.optional(),
  tags: z.union([z.string(), z.array(z.string())]).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z.string().optional(),
  slug: z.string().optional(),
  excludeId: z.string().optional(),
});

const bulkStatusSchema = z.object({
  productIds: z.array(z.string()).min(1),
  status: productStatusSchema,
});

const bulkDeleteSchema = z.object({
  productIds: z.array(z.string()).min(1),
});

const uploadImageQuerySchema = z.object({
  type: z.enum(['variant', 'banner_desktop', 'banner_mobile']).optional(),
  colorName: z.string().optional(),
});

export async function productRoutes(fastify: FastifyInstance) {
  // Static sub-paths first
  fastify.get('/brands', ProductsController.getBrands as any);
  fastify.get('/filters', ProductsController.getFilters as any);

  // Bulk actions
  fastify.post('/bulk/status', { onRequest: [verifyAdmin], schema: { body: bulkStatusSchema } }, ProductsController.bulkUpdateStatus as any);
  fastify.post('/bulk/delete', { onRequest: [verifyAdmin], schema: { body: bulkDeleteSchema } }, ProductsController.bulkDelete as any);

  // Direct item access by ID or slug
  fastify.get('/item/:id', { onRequest: [tryVerifyAdmin], schema: { params: idParamSchema } }, ProductsController.getProductById as any);
  fastify.put('/item/:id', { onRequest: [verifyAdmin], schema: { params: idParamSchema, body: updateProductSchema } }, ProductsController.updateProduct as any);
  fastify.delete('/item/:id', { onRequest: [verifyAdmin], schema: { params: idParamSchema } }, ProductsController.deleteProduct as any);

  // Direct root item shortcuts (PUT/DELETE /:id)
  fastify.put('/:id', { onRequest: [verifyAdmin], schema: { params: idParamSchema, body: updateProductSchema } }, ProductsController.updateProduct as any);
  fastify.delete('/:id', { onRequest: [verifyAdmin], schema: { params: idParamSchema } }, ProductsController.deleteProduct as any);

  // Media upload
  fastify.post('/:id/media', { onRequest: [verifyAdmin], schema: { params: idParamSchema, querystring: uploadImageQuerySchema } }, ProductsController.uploadImage as any);

  // Root products endpoint (global collection / recommendations / search / filtering)
  fastify.get('/', { onRequest: [tryVerifyAdmin], schema: { querystring: getProductsQuerySchema } }, ProductsController.getProducts as any);
  fastify.post('/', { onRequest: [verifyAdmin], schema: { body: createProductSchema } }, ProductsController.createProduct as any);

  // Dedicated Category-Specific Product Endpoints (Requirement 10)
  // GET /api/v1/products/:categorySlug?subcategory=seamless-bras&size=34B&color=black
  fastify.get('/:categorySlug', { onRequest: [tryVerifyAdmin], schema: { params: categoryParamSchema, querystring: getCategoryProductsQuerySchema } }, ProductsController.getCategoryProducts as any);
  fastify.post('/:categorySlug', { onRequest: [verifyAdmin], schema: { params: categoryParamSchema, body: createProductSchema } }, ProductsController.createProduct as any);
  fastify.get('/:categorySlug/:id', { onRequest: [tryVerifyAdmin], schema: { params: categoryAndIdParamSchema } }, ProductsController.getProductById as any);
  fastify.put('/:categorySlug/:id', { onRequest: [verifyAdmin], schema: { params: categoryAndIdParamSchema, body: updateProductSchema } }, ProductsController.updateProduct as any);
  fastify.delete('/:categorySlug/:id', { onRequest: [verifyAdmin], schema: { params: categoryAndIdParamSchema } }, ProductsController.deleteProduct as any);
}
