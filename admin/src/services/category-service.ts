import { adminCategoryRepository, type CategoryRepository } from '../repositories';
import type { Category, Subcategory } from '@dclub/types';

export interface CategoryService {
  listCategories(): Promise<Category[]>;
  getCategoryById(id: string): Promise<Category>;
  createCategory(payload: any): Promise<Category>;
  updateCategory(id: string, payload: any): Promise<Category>;
  deleteCategory(id: string, options?: { force?: boolean }): Promise<void>;
  reorderCategories(updates: { id: string; sort_order: number }[]): Promise<void>;
  uploadCategoryImage(file: File, type?: string, categoryId?: string): Promise<string[]>;

  // Subcategories
  listSubcategories(categoryId?: string): Promise<Subcategory[]>;
  createSubcategory(payload: any): Promise<Subcategory>;
  updateSubcategory(id: string, payload: any): Promise<Subcategory>;
  deleteSubcategory(id: string): Promise<void>;
  reorderSubcategories(updates: { id: string; sort_order: number }[]): Promise<void>;
}

export const createCategoryService = (repository: CategoryRepository): CategoryService => ({
  listCategories() {
    return repository.list();
  },

  getCategoryById(id) {
    return repository.getById(id);
  },

  createCategory(payload) {
    return repository.create(payload);
  },

  updateCategory(id, payload) {
    return repository.update(id, payload);
  },

  deleteCategory(id, options) {
    return repository.delete(id, options);
  },

  reorderCategories(updates) {
    return repository.reorder(updates);
  },

  uploadCategoryImage(file, type, categoryId) {
    return repository.uploadImage(file, type, categoryId);
  },

  listSubcategories(categoryId) {
    return repository.listSubcategories(categoryId);
  },

  createSubcategory(payload) {
    return repository.createSubcategory(payload);
  },

  updateSubcategory(id, payload) {
    return repository.updateSubcategory(id, payload);
  },

  deleteSubcategory(id) {
    return repository.deleteSubcategory(id);
  },

  reorderSubcategories(updates) {
    return repository.reorderSubcategories(updates);
  },
});

export const categoryService = createCategoryService(adminCategoryRepository);
