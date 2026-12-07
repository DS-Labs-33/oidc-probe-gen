import type { Product, SearchFilters, GetProductsResponseDto, GetProductByIdResponseDto } from '@dclub/types';
import { apiClient, apiEndpoints } from '../api';

export interface ProductRepository {
  list(filters?: SearchFilters): Promise<GetProductsResponseDto>;
  getById(id: string): Promise<Product | undefined>;
  create(payload: Partial<Product>): Promise<Product>;
  update(id: string, payload: Partial<Product>): Promise<Product>;
  delete(id: string): Promise<void>;
  bulkUpdateStatus(productIds: string[], status: string): Promise<void>;
  bulkDelete(productIds: string[]): Promise<void>;
  uploadImage(id: string, file: File, type?: string, colorName?: string): Promise<string[]>;
}

export const adminProductRepository: ProductRepository = {
  async list(filters = {}) {
    const params: Record<string, string | number> = {};
    if (filters.categorySlug) params.category = filters.categorySlug;
    if (filters.categorySlugs && filters.categorySlugs.length > 0) params.category = filters.categorySlugs.join(',');
    if (filters.subcategorySlug) params.subcategory = filters.subcategorySlug;
    if (filters.subcategorySlugs && filters.subcategorySlugs.length > 0) params.subcategory = filters.subcategorySlugs.join(',');
    if (filters.query) params.query = filters.query;
    if (filters.minPrice) params.minPrice = filters.minPrice;
    if (filters.maxPrice) params.maxPrice = filters.maxPrice;
    if (filters.minRating) params.minRating = filters.minRating;
    if (filters.sort) params.sort = filters.sort;
    if (filters.page) params.page = filters.page;
    if (filters.limit) params.limit = filters.limit;
    if (filters.status) params.status = filters.status;
    
    if (filters.tags && filters.tags.length > 0) params.tags = filters.tags.join(',');

    const response = await apiClient.get<GetProductsResponseDto>(apiEndpoints.products, { params });
    return response;
  },

  async getById(id) {
    const response = await apiClient.get<GetProductByIdResponseDto>(`${apiEndpoints.products}/item/${encodeURIComponent(id)}`);
    return response.data;
  },

  async create(payload) {
    const response = await apiClient.post<{ data: Product }>(apiEndpoints.products, payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await apiClient.put<{ data: Product }>(`${apiEndpoints.products}/item/${encodeURIComponent(id)}`, payload);
    return response.data;
  },

  async delete(id) {
    await apiClient.delete(`${apiEndpoints.products}/item/${encodeURIComponent(id)}`);
  },

  async bulkUpdateStatus(productIds, status) {
    await apiClient.put(`${apiEndpoints.products}/bulk/status`, { productIds, status });
  },

  async bulkDelete(productIds) {
    await apiClient.post(`${apiEndpoints.products}/bulk/delete`, { productIds });
  },

  async uploadImage(id, file, type, colorName) {
    const formData = new FormData();
    formData.append('file', file);
    
    const params: Record<string, string> = {};
    if (type) params.type = type;
    if (colorName) params.colorName = colorName;

    const response = await apiClient.post<{ data: { urls: string[] } }>(
      `${apiEndpoints.products}/${encodeURIComponent(id)}/media`,
      formData,
      { 
        params,
        timeout: 30000,
      }
    );
    
    return response.data.urls;
  }
};
