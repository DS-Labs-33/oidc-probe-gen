import { categoryService, productService } from '../services';

export function useServices() {
  return {
    categoryService,
    productService,
  };
}
