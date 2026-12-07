import type { Category, GetCategoriesResponseDto, GetCategoryBySlugResponseDto, GetCategoryNavigationResponseDto } from '@dclub/types';
import { apiClient, apiEndpoints } from '../api';

export interface CategoryRepository {
  list(): Promise<Category[]>;
  getNavigation(): Promise<Category[]>;
  getBySlug(slug: string): Promise<Category | undefined>;
}

export const apiCategoryRepository: CategoryRepository = {
  async list() {
    const response = await apiClient.get<GetCategoriesResponseDto>(apiEndpoints.categories);
    return response.data;
  },

  async getNavigation() {
    const response = await apiClient.get<GetCategoryNavigationResponseDto>(apiEndpoints.categoryNavigation);
    return response.data;
  },

  async getBySlug(slug) {
    const response = await apiClient.get<GetCategoryBySlugResponseDto>(`${apiEndpoints.categories}/${slug}`);
    return response.data;
  },
};
