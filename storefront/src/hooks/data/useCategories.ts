import { useQuery } from '@tanstack/react-query';
import { categoryService } from '../../services';

export function useCategories() {
  return useQuery({
    queryKey: ['categories-navigation'],
    queryFn: () => categoryService.getNavigation(),
    staleTime: 1000 * 60 * 60, // 1 hour cache
  });
}

export function useCategoryList() {
  return useQuery({
    queryKey: ['categories-all'],
    queryFn: () => categoryService.listCategories(),
    staleTime: 1000 * 60 * 60,
  });
}
