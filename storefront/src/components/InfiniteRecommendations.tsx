'use client';

import React, { useEffect, useRef } from 'react';
import { Grid } from '@dclub/ui';
import { ProductCard, ProductCardSkeleton } from './ProductCard';
import { useInfiniteProducts } from '../hooks/data/useProducts';

interface InfiniteRecommendationsProps {
  currentProductId?: string;
  title?: string;
  limit?: number;
}

export function InfiniteRecommendations({
  currentProductId,
  title = 'You May Also Like',
}: InfiniteRecommendationsProps) {
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    status,
  } = useInfiniteProducts();

  const observerTarget = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) {
          fetchNextPage();
        }
      },
      { threshold: 0, rootMargin: '400px' }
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

  if (status === 'pending') {
    return (
      <div style={{ marginTop: '3.5rem', marginBottom: '2rem' }}>
        <h2 style={{ fontSize: '1.35rem', fontWeight: 600, marginBottom: '1.25rem', color: 'var(--color-text-primary, #111827)' }}>
          {title}
        </h2>
        <Grid columns={{ mobile: 2, tablet: 3, desktop: 5 }} gap={16}>
          {Array.from({ length: 5 }).map((_, i) => (
            <ProductCardSkeleton key={`recom-loading-${i}`} />
          ))}
        </Grid>
      </div>
    );
  }

  if (status === 'error') return null;

  // Flatten pages, filter current product, and strictly deduplicate by id
  const rawProducts = data?.pages
    ? data.pages
        .flatMap((page) => page?.data || [])
        .filter((p) => Boolean(p?.id) && (!currentProductId || p.id !== currentProductId))
    : [];

  const seenIds = new Set<string>();
  const products = rawProducts.filter((p) => {
    if (seenIds.has(p.id)) return false;
    seenIds.add(p.id);
    return true;
  });

  if (products.length === 0) return null;

  return (
    <div style={{ marginTop: '3.5rem', paddingBottom: '3rem' }}>
      <h2 style={{ fontSize: '1.35rem', fontWeight: 600, marginBottom: '1.25rem', color: 'var(--color-text-primary, #111827)' }}>
        {title}
      </h2>
      <Grid columns={{ mobile: 2, tablet: 3, desktop: 5 }} gap={16}>
        {products.map((p, idx) => (
          <ProductCard key={`${p.id}-${idx}`} product={p} />
        ))}
      </Grid>

      <div ref={observerTarget} style={{ minHeight: '30px', width: '100%', marginTop: '1.5rem' }}>
        {isFetchingNextPage && (
          <Grid columns={{ mobile: 2, tablet: 3, desktop: 5 }} gap={16}>
            {Array.from({ length: 4 }).map((_, i) => (
              <ProductCardSkeleton key={`recom-next-${i}`} />
            ))}
          </Grid>
        )}
      </div>
    </div>
  );
}
