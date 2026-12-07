import type { Product, SearchFilters, PaginatedResponse } from '@dclub/types';
import { productService } from './product-service';

export interface SearchService {
  searchProducts(filters: SearchFilters): Promise<PaginatedResponse<Product>>;
}

export const searchService: SearchService = {
  async searchProducts(filters) {
    return productService.listProducts(filters);
  },
};
