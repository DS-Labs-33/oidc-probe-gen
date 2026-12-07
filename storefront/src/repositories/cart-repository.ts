import type { SyncCartPayload, SyncCartResult } from '@dclub/types';
import { apiClient, apiEndpoints } from '../api';

export interface CartRepository {
  syncCart(payload: SyncCartPayload): Promise<SyncCartResult>;
}

export const apiCartRepository: CartRepository = {
  async syncCart(payload: SyncCartPayload): Promise<SyncCartResult> {
    const response = await apiClient.post<{ data: SyncCartResult }>(
      apiEndpoints.cart.sync,
      payload
    );
    return response.data;
  },
};
