import type { Category } from '@dclub/types';
import { apiCategoryRepository, type CategoryRepository } from '../repositories';

export interface CategoryService {
  listCategories(): Promise<Category[]>;
  getNavigation(): Promise<Category[]>;
  getCategoryBySlug(slug: string): Promise<Category | undefined>;
}

export const createCategoryService = (repository: CategoryRepository): CategoryService => ({
  async listCategories() {
    return repository.list();
  },

  async getNavigation() {
    return repository.getNavigation();
  },

  async getCategoryBySlug(slug) {
    return repository.getBySlug(slug);
  },
});

export const categoryService = createCategoryService(apiCategoryRepository);
