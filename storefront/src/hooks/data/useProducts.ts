import { useQuery, useInfiniteQuery, keepPreviousData, useQueryClient } from '@tanstack/react-query';
import { productService } from '../../services';
import type { SearchFilters, Product } from '@dclub/types';

export function useProducts(filters?: SearchFilters) {
  return useQuery({
    queryKey: ['products', filters],
    queryFn: () => productService.listProducts(filters),
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 5, // 5 minutes cache
    refetchOnWindowFocus: false,
  });
}

export function useProduct(id: string | undefined) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey: ['product', id],
    queryFn: async () => {
      if (!id) return null;
      const res = await productService.getProductById(id);
      return res ?? null;
    },
    initialData: () => {
      if (!id) return undefined;
      // Search in infinite_products cache first
      const infiniteQueries = queryClient.getQueriesData<{ pages: Array<{ data?: Product[] }> }>({ queryKey: ['infinite_products'] });
      for (const [, queryData] of infiniteQueries) {
        if (queryData?.pages) {
          for (const page of queryData.pages) {
            const match = page?.data?.find((p: Product) => p.id === id || p.slug === id);
            if (match) return match;
          }
        }
      }
      // Search in products queries cache
      const productQueries = queryClient.getQueriesData<{ data?: Product[] }>({ queryKey: ['products'] });
      for (const [, queryData] of productQueries) {
        const match = queryData?.data?.find((p: Product) => p.id === id || p.slug === id);
        if (match) return match;
      }
      return undefined;
    },
    initialDataUpdatedAt: () => queryClient.getQueryState(['product', id])?.dataUpdatedAt,
    staleTime: 1000 * 60 * 5,
    enabled: !!id, // Only run if ID exists
  });
}

export function useProductFilters(categorySlug?: string) {
  return useQuery({
    queryKey: ['product_filters', categorySlug || 'all'],
    queryFn: () => productService.getProductFilters(categorySlug),
    staleTime: 1000 * 60 * 10, // 10 minutes cache
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  });
}

export function useInfiniteProducts(filters?: SearchFilters) {
  return useInfiniteQuery({
    queryKey: ['infinite_products', filters],
    queryFn: ({ pageParam = 1 }) => productService.listProducts({ ...filters, page: pageParam, limit: 12 }),
    getNextPageParam: (lastPage, allPages) => {
      if (!lastPage?.meta) return undefined;
      const loadedItems = allPages.reduce((total, page) => total + (page?.data?.length || 0), 0);
      return loadedItems < (lastPage.meta.total || 0) ? allPages.length + 1 : undefined;
    },
    initialPageParam: 1,
    placeholderData: keepPreviousData,
    staleTime: 1000 * 60 * 5, // 5 minutes cache
    refetchOnWindowFocus: false,
  });
}
