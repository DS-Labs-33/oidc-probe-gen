import type { SyncCartPayload, SyncCartResult } from '@dclub/types';
import { apiCartRepository, type CartRepository } from '../repositories';

export interface CartService {
  syncCart(payload: SyncCartPayload): Promise<SyncCartResult>;
}

export const createCartService = (repository: CartRepository): CartService => ({
  async syncCart(payload: SyncCartPayload) {
    return repository.syncCart(payload);
  },
});

export const cartService = createCartService(apiCartRepository);
