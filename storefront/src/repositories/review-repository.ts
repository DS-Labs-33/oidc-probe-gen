import type { Review, GetReviewsResponseDto } from '@dclub/types';
import { apiClient, apiEndpoints } from '../api';

export interface ReviewRepository {
  listByProductId(productId: string): Promise<Review[]>;
}

export const apiReviewRepository: ReviewRepository = {
  async listByProductId(productId) {
    const response = await apiClient.get<GetReviewsResponseDto>(apiEndpoints.reviews, {
      params: { productId }
    });
    return response.data;
  },
};
