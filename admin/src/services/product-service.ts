import type { Product, SearchFilters, GetProductsResponseDto, GetProductByIdResponseDto } from '@dclub/types';
import { adminProductRepository, type ProductRepository } from '../repositories';

export interface ProductService {
  listProducts(filters?: SearchFilters): Promise<GetProductsResponseDto>;
  getProductById(id: string): Promise<Product | undefined>;
  createProduct(payload: Partial<Product>): Promise<Product>;
  updateProduct(id: string, payload: Partial<Product>): Promise<Product>;
  deleteProduct(id: string): Promise<void>;
  bulkUpdateStatus(productIds: string[], status: string): Promise<void>;
  bulkDeleteProducts(productIds: string[]): Promise<void>;
  uploadProductImage(id: string, file: File, type?: string, colorName?: string): Promise<string[]>;
}

export const createProductService = (repository: ProductRepository): ProductService => ({
  listProducts(filters) {
    return repository.list(filters);
  },
  
  getProductById(id) {
    return repository.getById(id);
  },
  
  createProduct(payload) {
    return repository.create(payload);
  },
  
  updateProduct(id, payload) {
    return repository.update(id, payload);
  },
  
  deleteProduct(id) {
    return repository.delete(id);
  },
  
  bulkUpdateStatus(productIds, status) {
    return repository.bulkUpdateStatus(productIds, status);
  },
  
  bulkDeleteProducts(productIds) {
    return repository.bulkDelete(productIds);
  },
  
  uploadProductImage(id, file, type, colorName) {
    return repository.uploadImage(id, file, type, colorName);
  }
});

export const productService = createProductService(adminProductRepository);
