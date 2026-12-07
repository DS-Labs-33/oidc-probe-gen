import type { 
  Product, 
  SearchFilters, 
  GetProductsResponseDto, 
  GetProductByIdResponseDto, 
  GetProductFiltersResponseDto, 
  ProductFiltersData 
} from '@dclub/types';
import { apiClient } from '../api';
import { apiEndpoints } from '../api';

export interface ProductRepository {
  list(filters?: SearchFilters): Promise<GetProductsResponseDto>;
  listFeatured(): Promise<Product[]>;
  listNewArrivals(): Promise<Product[]>;
  listBestSellers(): Promise<Product[]>;
  listRelated(product: Product, limit?: number): Promise<Product[]>;
  getById(id: string): Promise<Product | undefined>;
  listByCategorySlug(slug: string): Promise<Product[]>;
  getFilters(categorySlug?: string): Promise<ProductFiltersData>;
}

export const apiProductRepository: ProductRepository = {
  async list(filters = {}) {
    const params: Record<string, string | number | boolean> = {};
    if (filters.query) params.query = filters.query;
    if (filters.minPrice !== undefined) params.minPrice = filters.minPrice;
    if (filters.maxPrice !== undefined) params.maxPrice = filters.maxPrice;
    if (filters.minRating) params.minRating = filters.minRating;
    if (filters.sort) params.sort = filters.sort;
    if (filters.page) params.page = filters.page;
    if (filters.limit) params.limit = filters.limit;
    if (filters.brand) params.brand = filters.brand;
    if (filters.inStock !== undefined) params.inStock = filters.inStock;

    if (filters.sizes && filters.sizes.length > 0) params.size = filters.sizes.join(',');
    if (filters.colors && filters.colors.length > 0) params.color = filters.colors.join(',');

    if (filters.subcategorySlug) params.subcategory = filters.subcategorySlug;
    if (filters.subcategorySlugs && filters.subcategorySlugs.length > 0) params.subcategory = filters.subcategorySlugs.join(',');

    // If single category is provided, use dedicated category endpoint
    const singleCategorySlug = filters.categorySlug || (filters.categorySlugs?.length === 1 ? filters.categorySlugs[0] : undefined);
    if (singleCategorySlug) {
      const response = await apiClient.get<GetProductsResponseDto>(`${apiEndpoints.products}/${encodeURIComponent(singleCategorySlug)}`, { params });
      return response;
    }

    if (filters.categorySlugs && filters.categorySlugs.length > 0) {
      params.category = filters.categorySlugs.join(',');
    }

    const response = await apiClient.get<GetProductsResponseDto>(apiEndpoints.products, { params });
    return response;
  },

  async listFeatured() {
    const response = await apiClient.get<GetProductsResponseDto>(apiEndpoints.products, { params: { isFeatured: true, limit: 4 } });
    return response.data;
  },

  async listNewArrivals() {
    const response = await apiClient.get<GetProductsResponseDto>(apiEndpoints.products, { params: { sort: 'newest', limit: 4 } });
    return response.data;
  },

  async listBestSellers() {
    const response = await apiClient.get<GetProductsResponseDto>(apiEndpoints.products, { params: { sort: 'best-selling', limit: 4 } });
    return response.data;
  },

  async listRelated(product, limit = 4) {
    const catSlug = product.categorySlug || product.category?.slug;
    const endpoint = catSlug ? `${apiEndpoints.products}/${encodeURIComponent(catSlug)}` : apiEndpoints.products;
    const response = await apiClient.get<GetProductsResponseDto>(endpoint, { 
      params: { excludeId: product.id, limit } 
    });
    return response.data;
  },

  async getById(id) {
    const cleanId = id.trim();
    try {
      const response = await apiClient.get<GetProductByIdResponseDto>(`${apiEndpoints.products}/item/${encodeURIComponent(cleanId)}`);
      if (response?.data) return response.data;
    } catch (err: any) {
      console.warn(`[product-repository] Direct fetch failed for "${cleanId}":`, err?.message || err);
    }
    return undefined;
  },

  async listByCategorySlug(slug) {
    const response = await apiClient.get<GetProductsResponseDto>(`${apiEndpoints.products}/${encodeURIComponent(slug)}`);
    return response.data;
  },

  async getFilters(categorySlug?: string) {
    const params: Record<string, string> = {};
    if (categorySlug) params.categorySlug = categorySlug;
    const response = await apiClient.get<GetProductFiltersResponseDto>(`${apiEndpoints.products}/filters`, { params });
    return response.data;
  },
};
