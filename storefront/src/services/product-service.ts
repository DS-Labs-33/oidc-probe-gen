import type { Product, SearchFilters, PaginatedResponse, ProductFiltersData } from '@dclub/types';
import { apiProductRepository, type ProductRepository } from '../repositories';

export interface ProductService {
  listProducts(filters?: SearchFilters): Promise<PaginatedResponse<Product>>;
  listFeaturedProducts(): Promise<Product[]>;
  listNewArrivals(): Promise<Product[]>;
  listBestSellers(): Promise<Product[]>;
  listRelatedProducts(product: Product, limit?: number): Promise<Product[]>;
  getProductById(id: string): Promise<Product | undefined>;
  getProductFilters(categorySlug?: string): Promise<ProductFiltersData>;
}

export const createProductService = (repository: ProductRepository): ProductService => ({
  async listProducts(filters) {
    return repository.list(filters);
  },

  async listFeaturedProducts() {
    return repository.listFeatured();
  },

  async listNewArrivals() {
    return repository.listNewArrivals();
  },

  async listBestSellers() {
    return repository.listBestSellers();
  },

  async listRelatedProducts(product, limit) {
    return repository.listRelated(product, limit);
  },

  async getProductById(id) {
    return repository.getById(id);
  },

  async getProductFilters(categorySlug) {
    return repository.getFilters(categorySlug);
  },
});

export const productService = createProductService(apiProductRepository);
