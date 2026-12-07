'use client';

import React, { useState, useEffect, useRef, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Container, Drawer, Skeleton } from '@dclub/ui';
import { SlidersHorizontal, X } from 'lucide-react';
import { ProductCard, ProductCardSkeleton } from '../../components/ProductCard';
import { ShopFilters } from './ShopFilters';
import ShopLoading from './loading';
import { useInfiniteProducts, useProductFilters } from '../../hooks/data/useProducts';
import { useCategories } from '../../hooks/data/useCategories';
import { contentConfig } from '../../config';
import type { Product } from '@dclub/types';
import styles from './page.module.css';

interface FilterState {
  query?: string;
  categories: string[];
  subcategories: string[];
  sizes: string[];
  colors: string[];
  inStock: boolean;
  minPrice?: number;
  maxPrice?: number;
  sort?: string;
}

function parseFilters(searchParams: URLSearchParams | null): FilterState {
  if (!searchParams) {
    return {
      query: undefined,
      categories: [],
      subcategories: [],
      sizes: [],
      colors: [],
      inStock: false,
    };
  }
  const query = searchParams.get('query')?.trim() || undefined;
  const cats = searchParams.get('category');
  const subs = searchParams.get('subcategory');
  const sizes = searchParams.get('size');
  const colors = searchParams.get('color');
  const inStock = searchParams.get('inStock') === 'true';
  const minPrice = searchParams.get('minPrice') ? Number(searchParams.get('minPrice')) : undefined;
  const maxPrice = searchParams.get('maxPrice') ? Number(searchParams.get('maxPrice')) : undefined;
  const sort = searchParams.get('sort') || undefined;

  return {
    query,
    categories: cats ? cats.split(',').map(s => s.trim()).filter(Boolean) : [],
    subcategories: subs ? subs.split(',').map(s => s.trim()).filter(Boolean) : [],
    sizes: sizes ? sizes.split(',').map(s => s.trim()).filter(Boolean) : [],
    colors: colors ? colors.split(',').map(s => s.trim()).filter(Boolean) : [],
    inStock,
    minPrice: Number.isFinite(minPrice) ? minPrice : undefined,
    maxPrice: Number.isFinite(maxPrice) ? maxPrice : undefined,
    sort,
  };
}

function ShopContent() {
  const searchParams = useSearchParams();
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  // Initialize filter state from initial URL search params
  const [localFilters, setLocalFilters] = useState<FilterState>(() => parseFilters(searchParams));

  const isMounted = useRef(false);

  const searchParamsKey = searchParams?.toString() || '';
  const skipNextHistorySync = useRef(false);

  // Sync localFilters whenever Next.js searchParams change (e.g., clicking links in Header bar)
  useEffect(() => {
    skipNextHistorySync.current = true;
    setLocalFilters(parseFilters(searchParams));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParamsKey]);

  // Synchronize browser history when localFilters change without triggering Next.js router navigations
  useEffect(() => {
    if (!isMounted.current) {
      isMounted.current = true;
      return;
    }

    if (skipNextHistorySync.current) {
      skipNextHistorySync.current = false;
      return;
    }

    if (typeof window === 'undefined') return;

    const params = new URLSearchParams();
    if (localFilters.query) {
      params.set('query', localFilters.query);
    }
    if (localFilters.categories.length > 0) {
      params.set('category', localFilters.categories.join(','));
    }
    if (localFilters.subcategories.length > 0) {
      params.set('subcategory', localFilters.subcategories.join(','));
    }
    if (localFilters.sizes.length > 0) {
      params.set('size', localFilters.sizes.join(','));
    }
    if (localFilters.colors.length > 0) {
      params.set('color', localFilters.colors.join(','));
    }
    if (localFilters.inStock) {
      params.set('inStock', 'true');
    }
    if (localFilters.minPrice !== undefined) {
      params.set('minPrice', localFilters.minPrice.toString());
    }
    if (localFilters.maxPrice !== undefined) {
      params.set('maxPrice', localFilters.maxPrice.toString());
    }
    if (localFilters.sort) {
      params.set('sort', localFilters.sort);
    }

    const query = params.toString();
    const newUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
    
    // Silently update address bar so back button works and URL is shareable without flickering
    window.history.replaceState(null, '', newUrl);
  }, [localFilters]);

  // Support browser Back/Forward buttons
  useEffect(() => {
    const handlePopState = () => {
      const currentParams = new URLSearchParams(window.location.search);
      setLocalFilters(parseFilters(currentParams));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const { data: categoriesData = [], isLoading: isLoadingCategories } = useCategories();
  
  // Faceted filter values (sizes, colors, price range)
  const { data: facetData, isLoading: isLoadingFilters } = useProductFilters();

  const { 
    data: productsData, 
    isLoading: isLoadingProducts,
    isPlaceholderData,
    isError: isProductsError,
    refetch: refetchProducts,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage
  } = useInfiniteProducts({ 
    query: localFilters.query,
    categorySlugs: localFilters.categories.length > 0 ? localFilters.categories : undefined,
    subcategorySlugs: localFilters.subcategories.length > 0 ? localFilters.subcategories : undefined,
    sizes: localFilters.sizes.length > 0 ? localFilters.sizes : undefined,
    colors: localFilters.colors.length > 0 ? localFilters.colors : undefined,
    inStock: localFilters.inStock ? true : undefined,
    minPrice: localFilters.minPrice,
    maxPrice: localFilters.maxPrice,
    sort: localFilters.sort as any
  });
  
  const rawProducts = (productsData?.pages?.flatMap((page: any) => page?.data || []) || []) as Product[];
  const seenProductIds = new Set<string>();
  const filteredProducts = rawProducts.filter((product: Product) => {
    if (!product?.id || seenProductIds.has(product.id)) return false;
    seenProductIds.add(product.id);
    return true;
  });

  const isInitialLoading = isPlaceholderData || (isLoadingProducts && !productsData);
  const observerTarget = useRef<HTMLDivElement>(null);

  // Infinite scroll observer
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { threshold: 0, rootMargin: '1200px' }
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    const currentTarget = observerTarget.current;
    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  // Update filters in local state atomically
  const updateFilter = useCallback((
    type: 'query' | 'category' | 'subcategory' | 'size' | 'color' | 'inStock' | 'price' | 'sort' | 'clearAll' | 'toggleCategory',
    value?: any
  ) => {
    setLocalFilters(prev => {
      if (type === 'clearAll') {
        return {
          query: undefined,
          categories: [],
          subcategories: [],
          sizes: [],
          colors: [],
          inStock: false,
          minPrice: undefined,
          maxPrice: undefined,
          sort: undefined,
        };
      }

      if (type === 'toggleCategory') {
        const { slug, subcategories = [] } = value;
        const isSelected = prev.categories.includes(slug);
        const newCats = isSelected
          ? prev.categories.filter((c) => c !== slug)
          : [...prev.categories, slug];

        const subSlugsToRemove = new Set(subcategories.map((s: any) => s.slug));
        const newSubs = isSelected
          ? prev.subcategories.filter((s) => !subSlugsToRemove.has(s))
          : prev.subcategories;

        return {
          ...prev,
          categories: newCats,
          subcategories: newSubs,
        };
      }

      const next = { ...prev };
      if (type === 'query') {
        next.query = typeof value === 'string' && value.trim() ? value.trim() : undefined;
      } else if (type === 'category') {
        next.categories = Array.isArray(value) ? value : [];
        if (next.categories.length === 0) {
          next.subcategories = [];
        }
      } else if (type === 'subcategory') {
        next.subcategories = Array.isArray(value) ? value : [];
      } else if (type === 'size') {
        next.sizes = Array.isArray(value) ? value : [];
      } else if (type === 'color') {
        next.colors = Array.isArray(value) ? value : [];
      } else if (type === 'inStock') {
        next.inStock = Boolean(value);
      } else if (type === 'price') {
        next.minPrice = value?.min;
        next.maxPrice = value?.max;
      } else if (type === 'sort') {
        next.sort = value;
      }
      return next;
    });
  }, []);

  const effectiveCategories = (categoriesData.length > 0 ? categoriesData : facetData?.categories) || [];

  // Determine active category for subcategory chips bar
  const activeCategoryWithSubs = localFilters.categories.length === 1
    ? effectiveCategories.find((c: any) => c.slug === localFilters.categories[0])
    : null;

  const sharedFilters = (
    <ShopFilters 
      categories={effectiveCategories}
      availableSizes={facetData?.sizes}
      availableColors={facetData?.colors}
      priceRange={facetData?.priceRange}
      isLoadingCategories={isLoadingCategories && effectiveCategories.length === 0}
      isLoadingFacets={isLoadingFilters && !facetData}
      currentCategorySlugs={localFilters.categories}
      currentSubcategorySlugs={localFilters.subcategories}
      currentSizes={localFilters.sizes}
      currentColors={localFilters.colors}
      currentInStock={localFilters.inStock}
      currentMinPrice={localFilters.minPrice}
      currentMaxPrice={localFilters.maxPrice}
      currentSort={localFilters.sort}
      updateFilter={updateFilter}
    />
  );

  // Active filter items for chips
  const activeFilterList: Array<{ label: string; onRemove: () => void }> = [];

  if (localFilters.query) {
    activeFilterList.push({
      label: `Search: "${localFilters.query}"`,
      onRemove: () => updateFilter('query', undefined),
    });
  }
  
  localFilters.categories.forEach(slug => {
    const cat = effectiveCategories.find(c => c.slug === slug);
    activeFilterList.push({
      label: `Category: ${cat?.name || slug}`,
      onRemove: () => updateFilter('category', localFilters.categories.filter(s => s !== slug)),
    });
  });

  localFilters.subcategories.forEach(slug => {
    let subName = slug;
    for (const c of effectiveCategories) {
      const match = c.subcategories?.find((s: any) => s.slug === slug);
      if (match) {
        subName = match.name;
        break;
      }
    }
    activeFilterList.push({
      label: `Subcategory: ${subName}`,
      onRemove: () => updateFilter('subcategory', localFilters.subcategories.filter(s => s !== slug)),
    });
  });

  localFilters.sizes.forEach(sz => {
    const matchedSize = facetData?.sizes?.find(
      (s) => s.value.toUpperCase() === sz.toUpperCase() || s.label.toUpperCase() === sz.toUpperCase()
    );
    activeFilterList.push({
      label: `Size: ${matchedSize?.label || sz}`,
      onRemove: () => updateFilter('size', localFilters.sizes.filter(s => s !== sz)),
    });
  });

  localFilters.colors.forEach(cl => {
    activeFilterList.push({
      label: `Color: ${cl}`,
      onRemove: () => updateFilter('color', localFilters.colors.filter(c => c !== cl)),
    });
  });

  if (localFilters.inStock) {
    activeFilterList.push({
      label: 'In Stock Only',
      onRemove: () => updateFilter('inStock', false),
    });
  }

  if (localFilters.minPrice !== undefined || localFilters.maxPrice !== undefined) {
    let priceLabel = 'Price: ';
    if (localFilters.minPrice !== undefined && localFilters.maxPrice !== undefined) {
      priceLabel += `₹${localFilters.minPrice} - ₹${localFilters.maxPrice}`;
    } else if (localFilters.minPrice !== undefined) {
      priceLabel += `Over ₹${localFilters.minPrice}`;
    } else if (localFilters.maxPrice !== undefined) {
      priceLabel += `Under ₹${localFilters.maxPrice}`;
    }
    activeFilterList.push({
      label: priceLabel,
      onRemove: () => updateFilter('price', { min: undefined, max: undefined }),
    });
  }

  return (
    <Container size="fluid" className={styles.shopContainer}>
      <div className={styles.layout}>
        {/* Sidebar for Desktop */}
        <aside className={styles.sidebar}>
          {sharedFilters}
        </aside>

        {/* Main Content */}
        <main className={styles.main}>
          <div className={styles.toolbar}>
            <span className={styles.resultCount}>
              {isInitialLoading ? (
                <Skeleton variant="text" width={72} height={18} />
              ) : (
                `${productsData?.pages[0]?.meta?.total ?? filteredProducts.length} ${contentConfig.shop.resultsLabel}`
              )}
            </span>
            
            {/* Mobile Filter Button */}
            <div className={styles.mobileSelectWrapper}>
              <button 
                className={styles.mobileFilterBtn}
                onClick={() => setIsMobileFilterOpen(true)}
              >
                <SlidersHorizontal size={18} /> Filters
              </button>
            </div>
          </div>

          {/* Active Filter Chips */}
          {activeFilterList.length > 0 && (
            <div className={styles.activeFiltersBar}>
              {activeFilterList.map((item, idx) => (
                <span key={idx} className={styles.activeFilterChip}>
                  {item.label}
                  <button
                    type="button"
                    className={styles.removeChipBtn}
                    onClick={item.onRemove}
                    aria-label={`Remove ${item.label}`}
                  >
                    <X size={13} />
                  </button>
                </span>
              ))}
              <button
                type="button"
                className={styles.clearAllBtn}
                onClick={() => updateFilter('clearAll')}
              >
                Clear all
              </button>
            </div>
          )}

          {/* Subcategory Pills / Chips Bar */}
          {activeCategoryWithSubs && activeCategoryWithSubs.subcategories && activeCategoryWithSubs.subcategories.length > 0 && (
            <div className={styles.subcategoryChipsBar}>
              <button
                type="button"
                className={`${styles.subcategoryChip} ${localFilters.subcategories.length === 0 ? styles.activeSubcategoryChip : ''}`}
                onClick={() => updateFilter('subcategory', [])}
              >
                All {activeCategoryWithSubs.name}
              </button>
              {activeCategoryWithSubs.subcategories.map((sub: any) => {
                const isSelected = localFilters.subcategories.includes(sub.slug);
                return (
                  <button
                    key={sub.id}
                    type="button"
                    className={`${styles.subcategoryChip} ${isSelected ? styles.activeSubcategoryChip : ''}`}
                    onClick={() => {
                      updateFilter('subcategory', isSelected ? [] : [sub.slug]);
                    }}
                  >
                    {sub.name}
                  </button>
                );
              })}
            </div>
          )}

          <div className={styles.grid}>
            {isInitialLoading ? (
              Array.from({ length: 8 }).map((_, i) => (
                <div key={`skeleton-${i}`}>
                  <ProductCardSkeleton />
                </div>
              ))
            ) : isProductsError && filteredProducts.length === 0 ? (
              <div className={styles.errorContainer}>
                <h3 className={styles.errorTitle}>Unable to load products</h3>
                <p className={styles.errorMessage}>
                  Something went wrong while retrieving the catalog. Please check your connection and try again.
                </p>
                <button
                  type="button"
                  className={styles.retryBtn}
                  onClick={() => refetchProducts()}
                >
                  Retry
                </button>
              </div>
            ) : filteredProducts.length > 0 ? (
              filteredProducts.map((product: Product, idx: number) => (
                <ProductCard key={`${product.id}-${idx}`} product={product} priority={idx < 4} />
              ))
            ) : (
              <div className={styles.emptyContainer}>
                <p className={styles.emptyMessage}>No products found matching your filters.</p>
                <button
                  type="button"
                  className={styles.clearFiltersBtn}
                  onClick={() => updateFilter('clearAll')}
                >
                  Clear all filters
                </button>
              </div>
            )}
            
            {isFetchingNextPage && (
              [...Array(4)].map((_, i) => (
                <ProductCardSkeleton key={`skeleton-next-${i}`} />
              ))
            )}
          </div>

          <div ref={observerTarget} style={{ height: '20px', width: '100%' }} aria-hidden="true" />
        </main>
      </div>

      {/* Mobile Filters Drawer */}
      <Drawer
        isOpen={isMobileFilterOpen}
        onClose={() => setIsMobileFilterOpen(false)}
        position="right"
        size="lg"
        title="Filters"
      >
        <div style={{ padding: 'var(--space-16)', paddingBottom: 'var(--space-64)' }}>
          {sharedFilters}
        </div>
      </Drawer>
    </Container>
  );
}

export default function ShopPage() {
  return (
    <Suspense fallback={<ShopLoading />}>
      <ShopContent />
    </Suspense>
  );
}
