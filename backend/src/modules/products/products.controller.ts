import { FastifyRequest, FastifyReply } from 'fastify';
import { ProductRepository } from './products.repository';
import { AppError, ValidationError } from '../../errors/AppError';
import { Product } from '@dclub/types';
import { couponService } from '../coupons/coupon.service';

const repository = new ProductRepository();

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_FILES_PER_UPLOAD = 10;

export class ProductsController {
  private static async getStoreOfferPercentage(isAdmin: boolean): Promise<number | undefined> {
    if (isAdmin) return undefined;
    const offer = await couponService.getActiveStorewideOffer();
    return offer?.value;
  }

  private static normalizeArray(val: string | string[] | undefined): string[] | undefined {
    if (!val) return undefined;
    if (Array.isArray(val)) return val;
    return String(val).split(',').map((s) => s.trim()).filter(Boolean);
  }

  // GET /api/v1/products/filters
  static async getFilters(request: FastifyRequest<any>, reply: FastifyReply) {
    const query = request.query as any;
    const categorySlug = query.categorySlug || query.category;
    const offerPercentage = await ProductsController.getStoreOfferPercentage(false);
    const priceMultiplier = offerPercentage == null ? 1 : 1 - offerPercentage / 100;
    const filtersData = await repository.getFilters(categorySlug, priceMultiplier);
    reply.header('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
    return reply.send({ data: filtersData });
  }

  // GET /api/v1/products/:categorySlug
  static async getCategoryProducts(request: FastifyRequest<any>, reply: FastifyReply) {
    const { categorySlug } = request.params as any;

    // Defensive routing: if categorySlug is a UUID, delegate to getProductById
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(categorySlug)) {
      (request.params as any).id = categorySlug;
      return ProductsController.getProductById(request, reply);
    }

    const isAdmin = !!request.adminUser;
    const query = request.query as any;

    const subcategorySlugs = ProductsController.normalizeArray(query.subcategory || query.subcategorySlug);
    const sizes = ProductsController.normalizeArray(query.size || query.sizes);
    const colors = ProductsController.normalizeArray(query.color || query.colors);
    const inStock = query.inStock === 'true' || query.inStock === true;
    const offerPercentage = await ProductsController.getStoreOfferPercentage(isAdmin);
    const priceMultiplier = offerPercentage == null ? 1 : 1 - offerPercentage / 100;

    const filters = {
      ...query,
      categorySlug,
      subcategorySlugs,
      sizes,
      colors,
      inStock: query.inStock !== undefined ? inStock : undefined,
      isAdmin,
      priceMultiplier,
    };

    const result = await repository.getProducts(filters);
    if (!isAdmin) {
      reply.header('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    }

    return reply.send({
      data: result.data,
      meta: {
        total: result.total,
        page: filters.page || 1,
        limit: filters.limit || 20,
      },
    });
  }

  // GET /api/v1/products
  static async getProducts(request: FastifyRequest<any>, reply: FastifyReply) {
    const isAdmin = !!request.adminUser;
    const query = request.query as any;

    const categorySlugs = ProductsController.normalizeArray(query.category || query.categorySlug || query.categorySlugs);
    const subcategorySlugs = ProductsController.normalizeArray(query.subcategory || query.subcategorySlug || query.subcategorySlugs);
    const sizes = ProductsController.normalizeArray(query.size || query.sizes);
    const colors = ProductsController.normalizeArray(query.color || query.colors);
    const inStock = query.inStock === 'true' || query.inStock === true;
    const offerPercentage = await ProductsController.getStoreOfferPercentage(isAdmin);
    const priceMultiplier = offerPercentage == null ? 1 : 1 - offerPercentage / 100;

    const filters = {
      ...query,
      categorySlugs,
      subcategorySlugs,
      sizes,
      colors,
      inStock: query.inStock !== undefined ? inStock : undefined,
      isAdmin,
      priceMultiplier,
    };

    const result = await repository.getProducts(filters);
    if (!isAdmin) {
      reply.header('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
    }

    return reply.send({
      data: result.data,
      meta: {
        total: result.total,
        page: filters.page || 1,
        limit: filters.limit || 20,
      },
    });
  }

  static async getBrands(request: FastifyRequest, reply: FastifyReply) {
    const data = await repository.getBrands();
    return reply.send({ data });
  }

  static async getProductById(request: FastifyRequest<any>, reply: FastifyReply) {
    const { id } = request.params as any;
    const isAdmin = !!request.adminUser;
    const product = await repository.getProductById(id, isAdmin);

    if (!product) {
      throw new AppError({ message: 'Product not found', statusCode: 404, code: 'NOT_FOUND' });
    }

    return reply.send({ data: product });
  }

  static async createProduct(request: FastifyRequest<any>, reply: FastifyReply) {
    const payload = request.body as Partial<Product>;
    const product = await repository.createProduct(payload);
    repository.invalidateFiltersCache();
    return reply.status(201).send({ data: product });
  }

  static async updateProduct(request: FastifyRequest<any>, reply: FastifyReply) {
    const { id } = request.params as any;
    const payload = request.body as Partial<Product>;

    const isAdmin = !!request.adminUser;
    const existing = await repository.getProductById(id, isAdmin);
    if (!existing) {
      throw new AppError({ message: 'Product not found', statusCode: 404, code: 'NOT_FOUND' });
    }

    const product = await repository.updateProduct(id, payload);
    repository.invalidateFiltersCache();
    return reply.send({ data: product });
  }

  static async deleteProduct(request: FastifyRequest<any>, reply: FastifyReply) {
    const { id } = request.params as any;

    const isAdmin = !!request.adminUser;
    const existing = await repository.getProductById(id, isAdmin);
    if (!existing) {
      throw new AppError({ message: 'Product not found', statusCode: 404, code: 'NOT_FOUND' });
    }

    await repository.archiveProduct(id);
    repository.invalidateFiltersCache();
    return reply.status(204).send();
  }

  static async bulkUpdateStatus(request: FastifyRequest<any>, reply: FastifyReply) {
    const { productIds, status } = request.body as any;
    await repository.bulkUpdateStatus(productIds, status);
    repository.invalidateFiltersCache();
    return reply.status(204).send();
  }

  static async bulkDelete(request: FastifyRequest<any>, reply: FastifyReply) {
    const { productIds } = request.body as any;
    await repository.bulkDelete(productIds);
    repository.invalidateFiltersCache();
    return reply.status(204).send();
  }

  static async uploadImage(request: FastifyRequest<any>, reply: FastifyReply) {
    const { id } = request.params as any;
    const { type, colorName } = request.query as any;

    const isAdmin = !!request.adminUser;
    const existing = await repository.getProductById(id, isAdmin);
    if (!existing) {
      throw new AppError({ message: 'Product not found', statusCode: 404, code: 'NOT_FOUND' });
    }

    const validTypes = ['variant', 'banner_desktop', 'banner_mobile'];
    if (type && !validTypes.includes(type)) {
      throw new ValidationError(`Invalid upload type "${type}". Must be one of: ${validTypes.join(', ')}`);
    }
    if (type === 'variant' && !colorName) {
      throw new ValidationError('colorName query parameter is required for variant image uploads');
    }

    let parts: ReturnType<typeof request.parts>;
    try {
      parts = request.parts();
    } catch (err: any) {
      throw new ValidationError('Request must be multipart/form-data with file attachments');
    }

    const urls: string[] = [];
    const errors: string[] = [];
    let fileCount = 0;

    for await (const part of parts) {
      if (part.type === 'file') {
        fileCount++;

        if (fileCount > MAX_FILES_PER_UPLOAD) {
          errors.push(`Exceeded maximum of ${MAX_FILES_PER_UPLOAD} files per upload`);
          await part.toBuffer();
          continue;
        }

        if (!ALLOWED_IMAGE_TYPES.includes(part.mimetype)) {
          errors.push(`File "${part.filename}" has unsupported type "${part.mimetype}". Allowed: ${ALLOWED_IMAGE_TYPES.join(', ')}`);
          await part.toBuffer();
          continue;
        }

        const buffer = await part.toBuffer();

        if (buffer.length > MAX_FILE_SIZE) {
          errors.push(`File "${part.filename}" exceeds maximum size of ${MAX_FILE_SIZE / 1024 / 1024}MB`);
          continue;
        }

        if (buffer.length === 0) {
          errors.push(`File "${part.filename}" is empty`);
          continue;
        }

        try {
          const url = await repository.uploadImage(id, buffer, part.filename, part.mimetype, type, colorName);
          urls.push(url);
        } catch (err: any) {
          errors.push(`Failed to upload "${part.filename}": ${err.message}`);
        }
      }
    }

    if (fileCount === 0) {
      throw new ValidationError('No files were included in the upload. Attach at least one image file.');
    }

    if (urls.length === 0 && errors.length > 0) {
      throw new AppError({
        message: 'All file uploads failed',
        statusCode: 422,
        code: 'UPLOAD_FAILED',
        details: errors,
      });
    }

    return reply.status(201).send({
      data: { urls },
      ...(errors.length > 0 ? { warnings: errors } : {}),
    });
  }
}
