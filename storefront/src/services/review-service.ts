import type { Review } from '@dclub/types';
import { apiReviewRepository, type ReviewRepository } from '../repositories';

export interface ReviewService {
  listProductReviews(productId: string): Promise<Review[]>;
}

export const createReviewService = (repository: ReviewRepository): ReviewService => ({
  async listProductReviews(productId) {
    return repository.listByProductId(productId);
  },
});

export const reviewService = createReviewService(apiReviewRepository);
