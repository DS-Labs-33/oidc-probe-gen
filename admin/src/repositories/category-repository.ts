import { apiClient, apiEndpoints } from '../api';
import type { Category, Subcategory } from '@dclub/types';

export interface CategoryRepository {
  list(): Promise<Category[]>;
  getById(id: string): Promise<Category>;
  create(payload: any): Promise<Category>;
  update(id: string, payload: any): Promise<Category>;
  delete(id: string, options?: { force?: boolean }): Promise<void>;
  reorder(updates: { id: string; sort_order: number }[]): Promise<void>;
  uploadImage(file: File, type?: string, categoryId?: string): Promise<string[]>;

  // Subcategories
  listSubcategories(categoryId?: string): Promise<Subcategory[]>;
  createSubcategory(payload: any): Promise<Subcategory>;
  updateSubcategory(id: string, payload: any): Promise<Subcategory>;
  deleteSubcategory(id: string): Promise<void>;
  reorderSubcategories(updates: { id: string; sort_order: number }[]): Promise<void>;
}

export const adminCategoryRepository: CategoryRepository = {
  async list() {
    const response = await apiClient.get<{ data: Category[] }>(apiEndpoints.categories);
    return response.data;
  },

  async getById(id: string) {
    const response = await apiClient.get<{ data: Category }>(`${apiEndpoints.categories}/${id}`);
    return response.data;
  },

  async create(payload) {
    const response = await apiClient.post<{ data: Category }>(apiEndpoints.categories, payload);
    return response.data;
  },

  async update(id, payload) {
    const response = await apiClient.put<{ data: Category }>(`${apiEndpoints.categories}/${id}`, payload);
    return response.data;
  },

  async delete(id, options) {
    await apiClient.delete(`${apiEndpoints.categories}/${id}`, {
      params: options?.force ? { force: true } : undefined,
    });
  },

  async reorder(updates) {
    await apiClient.put(`${apiEndpoints.categories}/reorder`, { updates });
  },

  async listSubcategories(categoryId) {
    const params = categoryId ? { categoryId } : undefined;
    const response = await apiClient.get<{ data: Subcategory[] }>(apiEndpoints.subcategories, { params });
    return response.data;
  },

  async createSubcategory(payload) {
    const response = await apiClient.post<{ data: Subcategory }>(apiEndpoints.subcategories, payload);
    return response.data;
  },

  async updateSubcategory(id, payload) {
    const response = await apiClient.put<{ data: Subcategory }>(`${apiEndpoints.subcategories}/${id}`, payload);
    return response.data;
  },

  async deleteSubcategory(id) {
    await apiClient.delete(`${apiEndpoints.subcategories}/${id}`);
  },

  async reorderSubcategories(updates) {
    await apiClient.put(`${apiEndpoints.subcategories}/reorder`, { updates });
  },

  async uploadImage(file, type, categoryId) {
    const formData = new FormData();
    formData.append('file', file);

    const params: Record<string, string> = {
      folder: 'categories',
    };
    if (type) params.type = type;
    if (categoryId) params.entityId = categoryId;

    const response = await apiClient.post<{ data: { url?: string; urls?: string[] } }>(
      `${apiEndpoints.media}/upload`,
      formData,
      {
        params,
        timeout: 30000,
      }
    );

    return response.data.urls || (response.data.url ? [response.data.url] : []);
  }
};
