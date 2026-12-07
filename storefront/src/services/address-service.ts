import type { Address, ApiResponse } from '@dclub/types';
import { apiClient, apiEndpoints } from '../api';

export const addressService = {
  async list(): Promise<Address[]> {
    const res = await apiClient.get<ApiResponse<Address[]>>(apiEndpoints.addresses.list);
    return res.data;
  },

  async create(address: Omit<Address, 'id'>): Promise<Address> {
    const res = await apiClient.post<ApiResponse<Address>>(apiEndpoints.addresses.create, address);
    return res.data;
  },

  async update(id: string, address: Partial<Address>): Promise<Address> {
    const res = await apiClient.put<ApiResponse<Address>>(apiEndpoints.addresses.update(id), address);
    return res.data;
  },

  async delete(id: string): Promise<{ success: boolean }> {
    const res = await apiClient.delete<ApiResponse<{ success: boolean }>>(apiEndpoints.addresses.delete(id));
    return res.data;
  },

  async setDefault(id: string): Promise<Address> {
    const res = await apiClient.patch<ApiResponse<Address>>(apiEndpoints.addresses.setDefault(id));
    return res.data;
  },
};
