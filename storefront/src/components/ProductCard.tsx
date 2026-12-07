'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import clsx from 'clsx';
import { Badge, PlaceholderMedia, Skeleton } from '@dclub/ui';
import { formatCurrency } from '@dclub/utils';
import { Heart } from 'lucide-react';
import { routes } from '../routes';
import { useWishlistStore } from '../store';
import { useStoreOffer } from '../providers/StoreOfferProvider';
import styles from './ProductCard.module.css';

export function ProductCard({ product, priority = false }: { product: any; priority?: boolean }) {
  const { isInWishlist, toggleWishlist } = useWishlistStore();
  const storeOffer = useStoreOffer();

  const isFavorited = isInWishlist(product.id);

  const [cardColor, setCardColor] = React.useState<string | null>(null);

  const activeColorVariant = cardColor
    ? product.variants?.find((v: any) => v.colorValue === cardColor && v.media && v.media.length > 0)
    : null;

  const firstVariant = product.variants?.[0];
  const firstVariantMedia = product.variants?.find((v: any) => v.media && v.media.length > 0)?.media?.[0];
  const imageUrl = activeColorVariant?.media?.[0]?.url || firstVariantMedia?.url;

  const colors = Array.from(new Set(product.variants?.map((v: any) => v.colorValue).filter(Boolean)));
  const sizes = Array.from(new Set(product.variants?.map((v: any) => v.sizeValue).filter(Boolean)));

  const maxDisplayColors = 4;
  const displayedColors = colors.slice(0, maxDisplayColors);
  const remainingColors = colors.length - maxDisplayColors;

  const maxDisplaySizes = 3;
  const displayedSizes = sizes.slice(0, maxDisplaySizes);
  const remainingSizes = sizes.length - maxDisplaySizes;

  const rating = product.rating || 0;
  const reviewCount = product.reviewCount || 0;

  const storeOfferPercentage = storeOffer.active ? Number(storeOffer.discountPercentage) || 0 : 0;
  const currentPricePaise = Math.round((Number(product.sellingPrice) || 0) * 100);
  const displayPrice = storeOfferPercentage > 0
    ? Math.round(currentPricePaise * (100 - storeOfferPercentage) / 100) / 100
    : Number(product.sellingPrice) || 0;
  const discountPercent =
    product.mrp && product.mrp > displayPrice
      ? Math.round(((product.mrp - displayPrice) / product.mrp) * 100)
      : null;

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product.id, product);
  };

  const productHref = routes.public.product(product.slug || product.name);

  return (
    <div className={styles.productCard}>
      <div className={styles.productImageWrapper}>
        {(product as any).badge && (
          <Badge variant={(product as any).badge === 'Sale' ? 'danger' : 'primary'} className={styles.productBadge}>
            {(product as any).badge}
          </Badge>
        )}

        <button
          type="button"
          aria-label={isFavorited ? 'Remove from wishlist' : 'Add to wishlist'}
          className={clsx(styles.wishlistBtn, isFavorited && styles.wishlistBtnActive)}
          onClick={handleWishlistClick}
        >
          <Heart size={15} fill={isFavorited ? '#ef4444' : 'none'} color={isFavorited ? '#ef4444' : 'currentColor'} />
        </button>

        <Link href={productHref} className={styles.imageLink} aria-label={product.name}>
          {imageUrl ? (
            <Image
              src={imageUrl}
              alt={product.name}
              fill
              className={styles.productImage}
              sizes="(max-width: 768px) 50vw, (max-width: 1200px) 33vw, 25vw"
              priority={priority}
              loading={priority ? 'eager' : 'lazy'}
            />
          ) : (
            <PlaceholderMedia
              label={product.name?.substring(0, 2).toUpperCase() || 'NA'}
              aspect="portrait"
              tone="light"
              className={styles.productImage}
            />
          )}
        </Link>
      </div>

      <div className={styles.productInfo}>
        <Link href={productHref} className={styles.titleLink}>
          <h3 className={styles.productName} title={product.name}>
            {product.name}
          </h3>
        </Link>

        <div className={styles.variantsRow}>
          {displayedColors.length > 0 && (
            <div className={styles.colorPillsGroup}>
              {displayedColors.map((color: any, idx: number) => {
                const [name, hex] = color.includes('|') ? color.split('|') : [color, color];
                const isActive = cardColor === color;
                return (
                  <button
                    key={`color-${product.id}-${idx}`}
                    type="button"
                    className={clsx(styles.colorPill, isActive && styles.colorPillActive)}
                    title={name}
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setCardColor(prev => prev === color ? null : color);
                    }}
                    onPointerEnter={(e) => {
                      if (e.pointerType !== 'touch') {
                        setCardColor(color);
                      }
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType !== 'touch') {
                        setCardColor(null);
                      }
                    }}
                  >
                    <span className={styles.colorSwatch} style={{ backgroundColor: hex }} />
                  </button>
                );
              })}
              {remainingColors > 0 && (
                <span className={styles.moreVariantsPill}>+{remainingColors}</span>
              )}
            </div>
          )}

          {displayedSizes.length > 0 && (
            <div className={styles.sizePillsGroup}>
              {displayedSizes.map((size: any, idx: number) => (
                <span key={`size-${product.id}-${idx}`} className={styles.sizePill}>
                  {size}
                </span>
              ))}
              {remainingSizes > 0 && (
                <span className={styles.moreVariantsPill}>+{remainingSizes}</span>
              )}
            </div>
          )}
        </div>

        {/* Price Row: Fixed Height */}
        <div className={styles.productPrice}>
          <span className={styles.currentPrice}>
            {formatCurrency(displayPrice, product.currency || 'INR')}
          </span>
          {product.mrp && product.mrp > displayPrice && (
            <span className={styles.originalPrice}>
              {formatCurrency(product.mrp, product.currency || 'INR')}
            </span>
          )}
          {discountPercent && discountPercent > 0 && (
            <span className={styles.discountBadge}>{discountPercent}% OFF</span>
          )}
          {storeOfferPercentage > 0 && (
            <span className={clsx(styles.discountBadge, styles.storeOfferBadge)} title="Store offer is applied to the current selling price">
              +{storeOfferPercentage}% STORE OFFER
            </span>
          )}
        </div>

        {/* Reviews Row */}
        <div className={styles.reviews}>
          {reviewCount > 0 ? (
            <>
              <span className={styles.stars}>{'★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating))}</span>
              <span className={styles.reviewCount}>({reviewCount})</span>
            </>
          ) : (
            <span className={styles.inStockStatus}>In Stock</span>
          )}
        </div>

      </div>
    </div>
  );
}

export function ProductCardSkeleton() {
  return (
    <div className={styles.productCard} aria-hidden="true">
      <div
        className={styles.productImageWrapper}
        style={{ backgroundColor: 'transparent', borderColor: 'transparent' }}
      >
        <Skeleton variant="rectangular" width="100%" height="100%" />
      </div>
      <div className={styles.productInfo}>
        <Skeleton variant="text" width="85%" height={16} />
        <Skeleton variant="text" width="42%" height={18} style={{ marginTop: 4 }} />
      </div>
    </div>
  );
}

