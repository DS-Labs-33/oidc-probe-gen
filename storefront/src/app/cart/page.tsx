'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Container, Grid, Button, QuantitySelector, Card, Input, PlaceholderMedia, Skeleton } from '@dclub/ui';
import { formatCurrency } from '@dclub/utils';
import { Trash2, ArrowRight, Tag, X, Heart, ShoppingBag, Sparkles, AlertCircle } from 'lucide-react';
import { InfiniteRecommendations } from '../../components/InfiniteRecommendations';
import { appConfig, contentConfig } from '../../config';
import { routes } from '../../routes';
import { useCartStore, useWishlistStore, useSessionStore } from '../../store';
import styles from './page.module.css';

export default function CartPage() {
  const {
    items,
    summary,
    appliedCoupon,
    isLoading,
    isHydrated,
    isSyncing,
    syncMessages,
    hasUnavailableItems,
    count,
    updateQuantity,
    removeItem,
    removeProduct,
    applyCoupon,
    removeCoupon,
    syncCart,
    dismissSyncMessages,
  } = useCartStore();
  const { toggleWishlist, isInWishlist } = useWishlistStore();
  const session = useSessionStore();

  const syncedRef = useRef(false);
  useEffect(() => {
    if (syncedRef.current) return;
    syncedRef.current = true;
    void syncCart();
  }, [syncCart]);

  const [couponCode, setCouponCode] = useState('');
  const [couponError, setCouponError] = useState<string | null>(null);
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!couponCode.trim()) return;
    try {
      setIsApplyingCoupon(true);
      setCouponError(null);
      await applyCoupon(couponCode.trim());
      setCouponCode('');
    } catch (err: any) {
      setCouponError(err?.message || 'Invalid coupon code');
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = async () => {
    try {
      await removeCoupon();
      setCouponError(null);
    } catch (err) {
      console.error('Error removing coupon:', err);
    }
  };

  const handleMoveToWishlist = (item: any) => {
    if (!item.productId) return;
    toggleWishlist(item.productId, item.product);
    removeProduct(item.productId);
  };

  if (!isHydrated || (isLoading && items.length === 0)) {
    return (
      <div className={styles.cartPage}>
        <Container>
          {/* Header Skeleton */}
          <div className={styles.pageHeader}>
            <div className={styles.titleWrapper}>
              <Skeleton variant="text" width={180} height={28} />
              <Skeleton variant="rectangular" width={75} height={24} style={{ borderRadius: 9999 }} />
            </div>
          </div>

          <Grid columns={{ mobile: 1, desktop: 3 }} gap={24}>
            {/* Cart Items List Skeleton */}
            <div className={styles.itemsSection}>
              <div className={styles.itemsList}>
                {[1, 2].map((i) => (
                  <Skeleton key={i} variant="rectangular" width="100%" height={148} />
                ))}
              </div>
            </div>

            {/* Order Summary Section Skeleton */}
            <div className={styles.summarySection}>
              <Skeleton variant="rectangular" width="100%" height={240} />
            </div>
          </Grid>
        </Container>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className={styles.cartPage}>
        <Container className={styles.emptyContainer}>
          <div className={styles.emptyIconCircle}>
            <ShoppingBag size={32} strokeWidth={1.5} className={styles.emptyBagIcon} />
          </div>
          <h1 className={styles.emptyTitle}>{contentConfig.cart.emptyTitle || 'Your Shopping Bag is Empty'}</h1>
          <p className={styles.emptyDescription}>
            {contentConfig.cart.emptyDescription ||
              "Looks like you haven't added anything to your cart yet. Discover our latest collection."}
          </p>
          <Link href={routes.public.shop}>
            <Button as="span" size="md" variant="primary" leftIcon={<Sparkles size={16} />}>
              {contentConfig.cart.continueShopping || 'Explore Collection'}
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
    <div className={styles.cartPage}>
      <Container>
        {/* Compact Page Header */}
        <div className={styles.pageHeader}>
          <div className={styles.titleWrapper}>
            <h1 className={styles.pageTitle}>{contentConfig.cart.title || 'Shopping Bag'}</h1>
            <span className={styles.itemCountBadge}>
              <ShoppingBag size={13} /> {count} {count === 1 ? 'Item' : 'Items'}
            </span>
          </div>
        </div>

        {/* Live Catalog Sync Alert */}
        {syncMessages.length > 0 && (
          <div className={styles.syncAlertBanner}>
            <div className={styles.syncAlertHeader}>
              <div className={styles.syncAlertTitle}>
                <AlertCircle size={16} className={styles.syncAlertIcon} />
                <span>Shopping bag updated with live pricing & stock availability</span>
              </div>
              <button
                type="button"
                onClick={dismissSyncMessages}
                className={styles.syncAlertDismissBtn}
                title="Dismiss notice"
              >
                <X size={15} />
              </button>
            </div>
            <ul className={styles.syncAlertList}>
              {syncMessages.map((msg, idx) => (
                <li key={idx}>{msg}</li>
              ))}
            </ul>
          </div>
        )}

        <Grid columns={{ mobile: 1, desktop: 3 }} gap={24}>
          {/* Cart Items List */}
          <div className={styles.itemsSection}>
            <div className={styles.itemsList}>
              {items.map((item, index) => {
                const variant = (item.product as any)?.variants?.find(
                  (v: any) =>
                    (item.variantId && v.id === item.variantId) ||
                    (item.variantSku && v.sku === item.variantSku) ||
                    (item.selectedColor && v.colorValue === item.selectedColor)
                );
                const imageUrl =
                  (item.product as any)?.primaryImageUrl ||
                  variant?.media?.[0]?.url ||
                  (item.product as any)?.variants?.[0]?.media?.[0]?.url;
                const unitPrice = item.unitPrice || (item.product as any)?.sellingPrice || 0;
                const mrp = (item.product as any)?.mrp || 0;
                const itemTotal = unitPrice * item.quantity;
                const inWishlist = isInWishlist(item.productId);

                return (
                  <div
                    key={item.id || item.variantId || `${item.productId}-${index}`}
                    className={`${styles.cartCard} ${item.isAvailable === false ? styles.unavailableCard : ''}`}
                  >
                    {/* Portrait 3:4 Thumbnail */}
                    <div className={styles.itemImageWrapper}>
                      {imageUrl ? (
                        <Image
                          src={imageUrl}
                          alt={item.product?.name || 'Product'}
                          fill
                          style={{ objectFit: 'cover' }}
                          priority
                          loading="eager"
                        />
                      ) : (
                        <PlaceholderMedia
                          label={item.product?.name?.substring(0, 2).toUpperCase() || 'NA'}
                          aspect="portrait"
                          tone="light"
                          className={styles.itemImage}
                        />
                      )}
                    </div>

                    {/* Product Details */}
                    <div className={styles.itemContent}>
                      <div className={styles.itemHeader}>
                        <div className={styles.itemTitleGroup}>
                          <Link
                            href={routes.public.product(item.product?.slug || item.product?.name || '')}
                            className={styles.itemName}
                          >
                            {item.product?.name}
                          </Link>
                        </div>
                        <span className={styles.itemLineTotal}>{formatCurrency(itemTotal, 'INR')}</span>
                      </div>

                      {/* Variant Badges & Availability Status */}
                      <div className={styles.variantTags}>
                        {item.selectedColor && (
                          <span className={styles.variantBadge}>
                            <span
                              className={styles.colorDot}
                              style={{ backgroundColor: item.selectedColor.split('|')[1] || item.selectedColor }}
                            />
                            {item.selectedColor.split('|')[0]}
                          </span>
                        )}
                        {item.selectedSize && (
                          <span className={styles.variantBadge}>Size: {item.selectedSize}</span>
                        )}
                        {item.isAvailable === false && (
                          <span className={styles.unavailableBadge}>
                            {item.unavailableReason || 'Out of stock'}
                          </span>
                        )}
                        {item.priceChanged && (
                          <span className={styles.priceChangedBadge}>
                            Price updated
                          </span>
                        )}
                      </div>

                      {/* Pricing Info */}
                      <div className={styles.pricingRow}>
                        <span className={styles.unitPriceText}>
                          {formatCurrency(unitPrice, 'INR')} each
                        </span>
                        {mrp > unitPrice && (
                          <span className={styles.mrpText}>{formatCurrency(mrp, 'INR')}</span>
                        )}
                      </div>

                      {/* Footer Actions: Quantity Selector & Action Buttons */}
                      <div className={styles.itemFooter}>
                        <div className={styles.quantityBox}>
                          <QuantitySelector
                            value={item.quantity}
                            onChange={(qty) =>
                              item.id && (qty <= 0 ? removeItem(item.id) : updateQuantity(item.id, qty))
                            }
                            min={1}
                            max={99}
                            size="sm"
                          />
                        </div>

                        <div className={styles.actionButtonsGroup}>
                          <button
                            type="button"
                            className={styles.secondaryActionBtn}
                            onClick={() => handleMoveToWishlist(item)}
                            title={inWishlist ? 'Saved in Wishlist' : 'Save to Wishlist'}
                          >
                            <Heart size={14} fill={inWishlist ? '#ef4444' : 'none'} color={inWishlist ? '#ef4444' : 'currentColor'} />
                            <span>{inWishlist ? 'In Wishlist' : 'Save for Later'}</span>
                          </button>

                          <button
                            type="button"
                            className={styles.removeActionBtn}
                            onClick={() => (item.id ? removeItem(item.id) : removeProduct(item.productId))}
                            title="Remove item"
                          >
                            <Trash2 size={14} />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Order Summary Column */}
          <div className={styles.summarySection}>
            <Card padding="md" bordered elevation="none" className={styles.summaryCard}>
              <h2 className={styles.summaryTitle}>{contentConfig.cart.summaryTitle || 'Order Summary'}</h2>

              <div className={styles.summaryRow}>
                <span>Bag Subtotal</span>
                <span>{formatCurrency(summary.subtotal, appConfig.commerce.currency)}</span>
              </div>

              {summary.discount > 0 && (
                <div className={`${styles.summaryRow} ${styles.discountRow}`}>
                  <span>{appliedCoupon?.source === 'STOREWIDE' ? 'Storewide Offer' : `Coupon Discount (${appliedCoupon?.code || ''})`}</span>
                  <span>-{formatCurrency(summary.discount, appConfig.commerce.currency)}</span>
                </div>
              )}

              <div className={styles.summaryRow}>
                <span>Estimated Delivery</span>
                <span>
                  {summary.shipping === 0 ? (
                    <span className={styles.freeBadge}>FREE</span>
                  ) : (
                    formatCurrency(summary.shipping, appConfig.commerce.currency)
                  )}
                </span>
              </div>

              <div className={styles.summaryRow}>
                <span>Taxes & GST</span>
                <span className={styles.taxIncludedText}>Included</span>
              </div>

              <div className={styles.divider} />

              <div className={styles.summaryRowTotal}>
                <div>
                  <span className={styles.totalLabel}>Total Amount</span>
                  <span className={styles.totalSubtext}>Inclusive of all taxes</span>
                </div>
                <span className={styles.totalAmount}>{formatCurrency(summary.total, appConfig.commerce.currency)}</span>
              </div>

              {/* Promo Coupon Module */}
              <div className={styles.couponModule}>
                <span className={styles.couponModuleTitle}>
                  <Tag size={13} /> Promo Code / Voucher
                </span>
                {appliedCoupon?.source === 'CODE' ? (
                  <div className={styles.appliedCouponWrapper}>
                    <div className={styles.appliedCouponInfo}>
                      <Tag size={14} />
                      <div>
                        <strong>{appliedCoupon.code}</strong>
                        <span className={styles.appliedDiscountText}>
                          - {formatCurrency(appliedCoupon.discountAmount, 'INR')} applied
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleRemoveCoupon}
                      className={styles.removeCouponBtn}
                      title="Remove coupon"
                    >
                      <X size={15} />
                    </button>
                  </div>
                ) : (
                  <>
                    {appliedCoupon?.source === 'STOREWIDE' && (
                      <div style={{ marginBottom: '0.65rem', color: '#166534', fontSize: '0.82rem', fontWeight: 600 }}>
                        Storewide offer applied: -{formatCurrency(appliedCoupon.discountAmount, 'INR')}. An entered coupon replaces this offer.
                      </div>
                    )}
                  <form onSubmit={handleApplyCoupon}>
                    <div className={styles.couponInputWrapper}>
                      <Input
                        placeholder="Enter coupon (e.g. WELCOME10)"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        disabled={isApplyingCoupon || !couponCode.trim()}
                        className={styles.applyBtn}
                      >
                        {isApplyingCoupon ? '...' : 'Apply'}
                      </Button>
                    </div>
                    {couponError && <p className={styles.couponError}>{couponError}</p>}
                  </form>
                  </>
                )}
              </div>

              {/* Checkout Button */}
              {hasUnavailableItems ? (
                <div className={styles.checkoutBlockedWrapper}>
                  <Button
                    size="md"
                    variant="primary"
                    disabled
                    className={styles.checkoutBtnDisabled}
                    rightIcon={<ArrowRight size={16} />}
                  >
                    Proceed to Checkout
                  </Button>
                  <p className={styles.checkoutBlockedText}>
                    <AlertCircle size={13} /> Please remove out-of-stock items before checkout
                  </p>
                </div>
              ) : (
                <Link
                  href={session.isAuthenticated ? routes.public.checkout : `${routes.auth.signIn}?next=${encodeURIComponent(routes.public.checkout)}`}
                  onClick={() => {
                    if (!session.isAuthenticated) {
                      try { window.sessionStorage?.setItem('post_auth_redirect', routes.public.checkout); } catch {}
                    }
                  }}
                  style={{ width: '100%', textDecoration: 'none' }}
                >
                  <Button as="span" size="md" variant="primary" className={styles.checkoutBtn} rightIcon={<ArrowRight size={16} />}>
                    Proceed to Checkout
                  </Button>
                </Link>
              )}
            </Card>
          </div>
        </Grid>

        {/* Proactive Scroll-to-Load Discovery Feed */}
        <InfiniteRecommendations title="You May Also Like" />
      </Container>
    </div>
  );
}
