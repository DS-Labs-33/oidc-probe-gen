import {
  categoryService,
  configurationService,
  orderService,
  productService,
  reviewService,
  searchService,
  userService,
  wishlistService,
} from '../services';

export function useServices() {
  return {
    categoryService,
    configurationService,
    orderService,
    productService,
    reviewService,
    searchService,
    userService,
    wishlistService,
  };
}
