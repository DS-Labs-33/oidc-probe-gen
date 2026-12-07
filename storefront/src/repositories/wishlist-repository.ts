import type { Product, ToggleWishlistResponseDto } from '@dclub/types';
import { apiClient, apiEndpoints } from '../api';

export interface WishlistRepository {
  getWishlist(): Promise<Product[]>;
  toggleWishlist(productId: string): Promise<ToggleWishlistResponseDto>;
  addItem(productId: string): Promise<ToggleWishlistResponseDto>;
  removeItem(productId: string): Promise<ToggleWishlistResponseDto>;
  mergeWishlist(productIds: string[]): Promise<Product[]>;
  getGuestWishlist(productIds: string[]): Promise<Product[]>;
}

export const apiWishlistRepository: WishlistRepository = {
  async getWishlist() {
    const response = await apiClient.get<{ data: Product[] }>(apiEndpoints.wishlist.get);
    return response.data;
  },

  async toggleWishlist(productId: string) {
    const response = await apiClient.post<{ data: ToggleWishlistResponseDto }>(apiEndpoints.wishlist.toggle, { productId });
    return response.data;
  },

  async addItem(productId: string) {
    const response = await apiClient.post<{ data: ToggleWishlistResponseDto }>(apiEndpoints.wishlist.items, { productId });
    return response.data;
  },

  async removeItem(productId: string) {
    const response = await apiClient.delete<{ data: ToggleWishlistResponseDto }>(apiEndpoints.wishlist.item(productId));
    return response.data;
  },

  async mergeWishlist(productIds: string[]) {
    const response = await apiClient.post<{ data: Product[] }>(apiEndpoints.wishlist.merge, { productIds });
    return response.data;
  },

  async getGuestWishlist(productIds: string[]) {
    const response = await apiClient.post<{ data: Product[] }>(apiEndpoints.wishlist.guest, { productIds });
    return response.data;
  },
};

