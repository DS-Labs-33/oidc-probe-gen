'use client';

import React from 'react';
import Link from 'next/link';
import { Container, Grid, Button, Skeleton } from '@dclub/ui';
import { Heart, Sparkles, ShoppingBag } from 'lucide-react';
import { ProductCard, ProductCardSkeleton } from '../../components/ProductCard';
import { InfiniteRecommendations } from '../../components/InfiniteRecommendations';
import { contentConfig } from '../../config';
import { routes } from '../../routes';
import { useWishlistStore } from '../../store';
import styles from './page.module.css';

export default function WishlistPage() {
  const { items: wishlistItems, count, isLoading, isHydrated, refreshWishlist } = useWishlistStore();

  React.useEffect(() => {
    refreshWishlist();
  }, [refreshWishlist]);

  if (!isHydrated || (isLoading && wishlistItems.length === 0)) {
    return (
      <div className={styles.wishlistPage}>
        <Container>
          <div className={styles.pageHeader}>
            <div className={styles.titleWrapper}>
              <Skeleton variant="text" width={180} height={28} />
              <Skeleton variant="rectangular" width={70} height={22} style={{ borderRadius: 12 }} />
            </div>
          </div>
          <Grid columns={{ mobile: 2, tablet: 3, desktop: 5 }} gap={16} className={styles.grid}>
            {Array.from({ length: 5 }).map((_, i) => (
              <ProductCardSkeleton key={`wishlist-skeleton-${i}`} />
            ))}
          </Grid>
        </Container>
      </div>
    );
  }

  if (wishlistItems.length === 0) {
    return (
      <div className={styles.wishlistPage}>
        <Container className={styles.emptyContainer}>
          <div className={styles.emptyIconCircle}>
            <Heart size={32} strokeWidth={1.5} className={styles.emptyHeartIcon} />
          </div>
          <h1 className={styles.emptyTitle}>{contentConfig.wishlist.emptyTitle || 'Your Wishlist is Empty'}</h1>
          <p className={styles.emptyDescription}>
            {contentConfig.wishlist.emptyDescription ||
              'Save your favorite lingerie, sleepwear, and everyday essentials in one place.'}
          </p>
          <Link href={routes.public.shop}>
            <Button as="span" size="md" variant="primary" leftIcon={<Sparkles size={16} />}>
              {contentConfig.wishlist.exploreProducts || 'Discover Collection'}
            </Button>
          </Link>
        </Container>
        <Container>
          <InfiniteRecommendations title="Trending Recommendations" />
        </Container>
      </div>
    );
  }

  return (
    <div className={styles.wishlistPage}>
      <Container>
        <div className={styles.pageHeader}>
          <div className={styles.titleWrapper}>
            <h1 className={styles.pageTitle}>{contentConfig.wishlist.title || 'My Wishlist'}</h1>
            <span className={styles.itemCountBadge}>
              <ShoppingBag size={13} /> {count} {count === 1 ? 'Item' : 'Items'}
            </span>
          </div>
        </div>

        <Grid columns={{ mobile: 2, tablet: 3, desktop: 5 }} gap={16} className={styles.grid}>
          {Array.from(new Map(wishlistItems.filter(p => Boolean(p?.id)).map(p => [p.id, p])).values()).map((product, idx) => (
            <ProductCard key={`${product.id}-${idx}`} product={product} priority />
          ))}
        </Grid>

        {/* Proactive Scroll-to-Load Discovery Feed */}
        <InfiniteRecommendations title="More Recommended For You" />
      </Container>
    </div>
  );
}
