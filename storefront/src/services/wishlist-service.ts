import type { Product, ToggleWishlistResponseDto } from '@dclub/types';
import { apiWishlistRepository, type WishlistRepository } from '../repositories';

export interface WishlistService {
  getWishlist(): Promise<Product[]>;
  toggleWishlist(productId: string): Promise<ToggleWishlistResponseDto>;
  addItem(productId: string): Promise<ToggleWishlistResponseDto>;
  removeItem(productId: string): Promise<ToggleWishlistResponseDto>;
  mergeWishlist(productIds: string[]): Promise<Product[]>;
  getGuestWishlist(productIds: string[]): Promise<Product[]>;
}

export const createWishlistService = (repository: WishlistRepository): WishlistService => ({
  async getWishlist() {
    return repository.getWishlist();
  },

  async toggleWishlist(productId: string) {
    return repository.toggleWishlist(productId);
  },

  async addItem(productId: string) {
    return repository.addItem(productId);
  },

  async removeItem(productId: string) {
    return repository.removeItem(productId);
  },

  async mergeWishlist(productIds: string[]) {
    return repository.mergeWishlist(productIds);
  },

  async getGuestWishlist(productIds: string[]) {
    return repository.getGuestWishlist(productIds);
  },
});

export const wishlistService = createWishlistService(apiWishlistRepository);
