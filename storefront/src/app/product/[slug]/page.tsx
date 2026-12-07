'use client';

import React, { useState, useEffect } from 'react';
import { notFound, useRouter } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import clsx from 'clsx';
import { Container, Grid, Badge, Button, IconButton, QuantitySelector, Divider, Tabs, ImageGallery } from '@dclub/ui';
import ProductLoading from './loading';
import { formatCurrency } from '@dclub/utils';
import { Heart, CheckCircle, RotateCcw, Truck, Banknote, Award, Lock } from 'lucide-react';
import { ProductCard } from '../../../components/ProductCard';
import { AddToCartButton } from '../../../components/AddToCartButton';
import { contentConfig } from '../../../config';
import { routes } from '../../../routes';
import { useProduct, useProducts } from '../../../hooks/data/useProducts';
import { useCartStore, useWishlistStore } from '../../../store';
import styles from './page.module.css';
import { ProductVariant } from '@dclub/types';
import { InfiniteRecommendations } from '../../../components/InfiniteRecommendations';
import { useStoreOffer } from '../../../providers/StoreOfferProvider';

const PERMANENT_TRUST_PILLARS = [
  {
    id: 'returns',
    icon: <RotateCcw size={22} strokeWidth={1.8} className={styles.pillarIconReturn} />,
    title: '7 Days Replacement',
    subtitle: 'Free & Easy Returns',
  },
  {
    id: 'delivery',
    icon: <Truck size={22} strokeWidth={1.8} className={styles.pillarIconDelivery} />,
    title: 'Free Delivery',
    subtitle: 'On Orders Above ₹499',
  },
  {
    id: 'cod',
    icon: <Banknote size={22} strokeWidth={1.8} className={styles.pillarIconCod} />,
    title: 'Pay on Delivery',
    subtitle: 'Cash & UPI Available',
  },
  {
    id: 'authentic',
    icon: <Award size={22} strokeWidth={1.8} className={styles.pillarIconAuth} />,
    title: '100% Authentic',
    subtitle: 'Direct from Brand',
  },
  {
    id: 'secure',
    icon: <Lock size={22} strokeWidth={1.8} className={styles.pillarIconSecure} />,
    title: 'Secure Transaction',
    subtitle: '256-bit SSL Encrypted',
  },
];

function safeDecode(slug: string): string {
  try {
    return decodeURIComponent(slug);
  } catch {
    return slug;
  }
}

function renderParamContent(text?: string | null) {
  if (!text) return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  const isHtml = /<[a-z][\s\S]*>/i.test(trimmed);
  if (isHtml) {
    return (
      <div
        className={styles.tabDescriptionHtml}
        dangerouslySetInnerHTML={{ __html: trimmed }}
      />
    );
  }

  const paragraphs = trimmed
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split(/\n\s*\n/)
    .map(p => p.trim())
    .filter(Boolean);

  if (paragraphs.length <= 1) {
    return <p className={styles.descParamText}>{trimmed}</p>;
  }

  return (
    <div className={styles.descParamParagraphs}>
      {paragraphs.map((p, idx) => (
        <p key={idx} className={styles.descParamText}>
          {p}
        </p>
      ))}
    </div>
  );
}

export default function ProductPage({ params }: { params: { slug: string } }) {
  const router = useRouter();
  const { addItem } = useCartStore();
  const { isInWishlist, toggleWishlist } = useWishlistStore();

  const { data: product, isLoading, isError } = useProduct(safeDecode(params.slug));
  const storeOffer = useStoreOffer();
  const { data: relatedProductsData } = useProducts(
    (product?.category?.slug || product?.categorySlug || (product as any)?.categories?.[0]?.slug) ? { categorySlug: (product?.category?.slug || product?.categorySlug || (product as any)?.categories?.[0]?.slug) } : undefined
  );
  
  const [quantity, setQuantity] = useState(1);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [previewColor, setPreviewColor] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [isMounted, setIsMounted] = useState(false);
  const [isBuying, setIsBuying] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  const isFavorited = product ? isInWishlist(product.id) : false;

  useEffect(() => {
    if (product && product.variants && product.variants.length > 0) {
      const firstAvailable = product.variants.find(v => (v.inventory?.quantityAvailable || 0) > 0) || product.variants[0];
      setSelectedVariant(firstAvailable);
      setSelectedColor(firstAvailable.colorValue || null);
      setSelectedSize(firstAvailable.sizeValue || null);
    }
  }, [product]);

  const handleBuyNow = async () => {
    if (!product || isBuying) return;
    try {
      setIsBuying(true);
      await addItem({
        productId: product.id,
        variantId: selectedVariant?.id,
        variantSku: selectedVariant?.sku,
        selectedColor: selectedColor || undefined,
        selectedSize: selectedSize || undefined,
        quantity: 1,
      });
      router.push(routes.public.cart);
    } catch (err) {
      console.error('Error during Buy Now:', err);
      setIsBuying(false);
    }
  };

  const handleWishlistToggle = () => {
    if (!product) return;
    toggleWishlist(product.id, product);
  };

  const handleColorChange = (color: string) => {
    setPreviewColor(null);
    setSelectedColor(color);
    const variantsWithColor = product?.variants?.filter(v => v.colorValue === color) || [];
    const sizeAvailable = variantsWithColor.some(v => v.sizeValue === selectedSize && (v.inventory?.quantityAvailable || 0) > 0);
    
    let newSize = selectedSize;
    if (!sizeAvailable) {
      const firstAvailable = variantsWithColor.find(v => (v.inventory?.quantityAvailable || 0) > 0);
      newSize = firstAvailable ? firstAvailable.sizeValue || null : (variantsWithColor[0]?.sizeValue || null);
      setSelectedSize(newSize);
    }
    
    const newVariant = variantsWithColor.find(v => v.sizeValue === newSize) || variantsWithColor[0];
    if (newVariant) setSelectedVariant(newVariant);
  };

  const handleSizeChange = (size: string) => {
    setSelectedSize(size);
    const newVariant = product?.variants?.find(v => v.colorValue === selectedColor && v.sizeValue === size);
    if (newVariant) setSelectedVariant(newVariant);
  };

  const uniqueColors = Array.from(new Set(product?.variants?.map(v => v.colorValue).filter(Boolean) || [])) as string[];
  const uniqueSizes = Array.from(new Set(product?.variants?.map(v => v.sizeValue).filter(Boolean) || [])) as string[];

  if (!isMounted || isLoading) {
    return <ProductLoading />;
  }

  if (isError || !product) {
    notFound();
  }

  const relatedProducts = (relatedProductsData?.data || []).filter(p => p.id !== product.id).slice(0, 4);

  const activeColor = previewColor || selectedColor;
  const activeVariantForImages = (activeColor
    ? product.variants?.find((v: ProductVariant) => v.colorValue === activeColor && v.media && v.media.length > 0)
    : null) || (selectedVariant?.media && selectedVariant.media.length > 0 ? selectedVariant : product.variants?.find((v: ProductVariant) => v.media && v.media.length > 0));

  let galleryImages = ['/placeholder-product.png'];
  if (activeVariantForImages?.media && activeVariantForImages.media.length > 0) {
    galleryImages = activeVariantForImages.media.map((m: any) => m.url);
  }

  const price = selectedVariant?.priceOverride || product.sellingPrice || 0;
  const storeOfferPercentage = storeOffer.active ? Number(storeOffer.discountPercentage) || 0 : 0;
  const pricePaise = Math.round(Number(price) * 100);
  const displayPrice = storeOfferPercentage > 0
    ? Math.round(pricePaise * (100 - storeOfferPercentage) / 100) / 100
    : Number(price);
  const originalPrice = product.mrp;
  const stock = selectedVariant?.inventory?.quantityAvailable || 0;
  const stockStatus = selectedVariant?.inventory?.stockStatus || 'IN_STOCK';

  const specs: Record<string, string> = {};
  if (product.specifications && typeof product.specifications === 'object') {
    Object.entries(product.specifications).forEach(([key, value]) => {
      if (value) specs[key] = String(value);
    });
  }
  if (Array.isArray(product.attributes)) {
    product.attributes.forEach((attr: any) => {
      const name = attr.attributeName || attr.attributeCode || attr.name;
      if (name && attr.value) {
        specs[name] = String(attr.value);
      }
    });
  }

  return (
    <div className={styles.productPage}>
      <Container size="xl">
        <div className={styles.mainGrid}>
          <div className={styles.mobileHeader}>
            <h1 className={styles.title}>{product.name}</h1>
          </div>

          <div className={styles.gallerySection}>
            <ImageGallery images={galleryImages} altPrefix={product.name} />
          </div>

          <div className={styles.infoSection}>
            <div className={styles.desktopHeader}>
              <h1 className={styles.title}>{product.name}</h1>
            </div>

            <div className={styles.priceContainer}>
              <div className={styles.priceRow}>
                <span className={styles.price}>{formatCurrency(displayPrice, (product as any).currency || 'INR')}</span>
                {originalPrice && originalPrice > displayPrice && (
                  <span className={styles.originalPrice}>{formatCurrency(originalPrice, (product as any).currency || 'INR')}</span>
                )}
                {originalPrice && originalPrice > displayPrice ? (
                  <Badge variant="primary">{Math.round(((originalPrice - displayPrice) / originalPrice) * 100)}% OFF</Badge>
                ) : null}
              </div>
              {storeOfferPercentage > 0 && (
                <span style={{ display: 'inline-block', marginTop: '0.35rem', color: '#15803d', fontSize: '0.82rem', fontWeight: 600 }}>
                  Extra {storeOfferPercentage}% store offer applied to the sale price
                </span>
              )}
              <span className={styles.taxInclusive}>Inclusive of all taxes</span>
            </div>

            <Divider className={styles.desktopDivider} />

            <div className={styles.selectors}>
              {uniqueColors.length > 0 && (
                <div className={styles.selectorGroup}>
                  <label className={styles.selectorLabel}>Color</label>
                  <div className={styles.variantOptions}>
                    {uniqueColors.map(colorStr => {
                      const [colorName, colorHex] = colorStr.includes('|') ? colorStr.split('|') : [colorStr, colorStr];
                      const isSelected = selectedColor === colorStr;
                      const isPreview = previewColor === colorStr;
                      const variantForColor = product.variants.find((v: ProductVariant) => v.colorValue === colorStr);
                      const imageUrl = variantForColor?.media?.[0]?.url;

                      return (
                        <button
                          key={colorStr}
                          type="button"
                          onClick={() => {
                            setPreviewColor(null);
                            handleColorChange(colorStr);
                          }}
                          onPointerEnter={(e) => {
                            if (e.pointerType !== 'touch') {
                              setPreviewColor(colorStr);
                            }
                          }}
                          onPointerLeave={(e) => {
                            if (e.pointerType !== 'touch') {
                              setPreviewColor(null);
                            }
                          }}
                          className={clsx(
                            styles.colorVariantBtn,
                            imageUrl ? styles.colorVariantBtnImage : styles.colorVariantBtnText
                          )}
                          style={{
                            borderColor: (isSelected || isPreview) ? '#000' : '#dee2e6',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            fontWeight: 500,
                            boxShadow: (isSelected || isPreview) ? '0 0 0 1px #000' : 'none'
                          }}
                          title={colorName}
                        >
                          {imageUrl ? (
                            <>
                              <div style={{ width: '100%', height: '36px', position: 'relative' }}>
                                <Image src={imageUrl} alt={colorName} fill style={{ objectFit: 'contain', borderRadius: '4px' }} sizes="48px" priority loading="eager" />
                              </div>
                              <span style={{ fontSize: '0.7rem', marginTop: '0.25rem', lineHeight: 1 }}>{colorName}</span>
                            </>
                          ) : (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                              <span style={{ width: '16px', height: '16px', borderRadius: '50%', backgroundColor: colorHex, border: '1px solid #dee2e6' }} />
                              <span>{colorName}</span>
                            </div>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {uniqueSizes.length > 0 && (
                <div className={styles.selectorGroup}>
                  <label className={styles.selectorLabel}>Size</label>
                  <div className={styles.variantOptions}>
                    {uniqueSizes.map(size => {
                      const isSelected = selectedSize === size;
                      const variant = product.variants.find((v: ProductVariant) => v.colorValue === selectedColor && v.sizeValue === size);
                      const isAvailable = variant && (variant.inventory?.quantityAvailable || 0) > 0;
                      const exists = !!variant;
                      
                      return (
                        <button
                          key={size}
                          onClick={() => exists && handleSizeChange(size)}
                          disabled={!exists}
                          className={styles.sizeVariantBtn}
                          style={{
                            borderColor: isSelected ? '#000' : '#ccc',
                            borderWidth: '1px',
                            borderStyle: 'solid',
                            cursor: exists ? 'pointer' : 'not-allowed',
                            background: isSelected ? '#000' : (exists ? 'transparent' : '#f0f0f0'),
                            color: isSelected ? '#fff' : (isAvailable ? '#000' : '#aaa'),
                            textDecoration: (!isAvailable && exists) ? 'line-through' : 'none',
                            fontWeight: 500,
                            boxShadow: isSelected ? '0 0 0 1px #000, 0 2px 4px rgba(0,0,0,0.2)' : 'none'
                          }}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            </div>

            <p className={stock > 0 && stock < 10 ? styles.stockInfoLow : styles.stockInfo}>
              {stock >= 10 ? contentConfig.product.inStock : stock > 0 ? `Only left ${stock} in stock` : 'Out of Stock'}
            </p>

            {/* Sticky Actions Container for Mobile / Normal on Desktop */}
            <div className={styles.stickyFooterContainer}>
              {/* Mobile Only: Sticky Price Tag Line placed ABOVE the buttons */}
              <div className={styles.mobileStickyPriceRow}>
                <div className={styles.mobileStickyPriceValues}>
                  <span className={styles.mobileStickyPrice}>
                    {formatCurrency(price, (product as any).currency || 'INR')}
                  </span>
                  {originalPrice && originalPrice > price && (
                    <span className={styles.mobileStickyOriginalPrice}>
                      {formatCurrency(originalPrice, (product as any).currency || 'INR')}
                    </span>
                  )}
                  {product.discountPercentage && product.discountPercentage > 0 && (
                    <Badge variant="primary" className={styles.mobileStickyBadge}>
                      {product.discountPercentage}% OFF
                    </Badge>
                  )}
                </div>
                <span className={styles.mobileStickyTaxLabel}>Inclusive of all taxes</span>
              </div>

              {/* Action Buttons Row */}
              <div className={styles.actionsRow}>
                <div className={styles.addToCartWrapper}>
                  <AddToCartButton
                    productId={product.id}
                    variantId={selectedVariant?.id}
                    variantSku={selectedVariant?.sku}
                    selectedColor={selectedColor || undefined}
                    selectedSize={selectedSize || undefined}
                    stock={stock}
                    stockStatus={stockStatus}
                    size="lg"
                  />
                </div>
                <Button
                  size="lg"
                  variant="primary"
                  className={styles.buyNowBtn}
                  disabled={isBuying || stock <= 0 || stockStatus !== 'IN_STOCK'}
                  onClick={handleBuyNow}
                >
                  {isBuying ? 'Proceeding...' : 'Buy Now'}
                </Button>
                <IconButton
                  icon={<Heart size={22} fill={isFavorited ? '#ef4444' : 'none'} color={isFavorited ? '#ef4444' : 'currentColor'} />}
                  size="lg"
                  variant="outline"
                  className={styles.wishlistBtn}
                  aria-label={contentConfig.product.addToWishlist}
                  onClick={handleWishlistToggle}
                />
              </div>
            </div>

            {/* Permanent Amazon-Style Trust Feature Strip */}
            <div className={styles.amazonTrustStrip}>
              {PERMANENT_TRUST_PILLARS.map((pillar) => (
                <div key={pillar.id} className={styles.trustPillarCard} title={`${pillar.title}: ${pillar.subtitle}`}>
                  <div className={styles.trustPillarIconCircle}>
                    {pillar.icon}
                  </div>
                  <div className={styles.trustPillarContent}>
                    <span className={styles.trustPillarTitle}>{pillar.title}</span>
                    <span className={styles.trustPillarSubtitle}>{pillar.subtitle}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Details Tabs */}
        <div className={styles.tabsSection} style={{ marginTop: '4rem' }}>
          <Tabs
            defaultTabId="description"
            tabs={[
              {
                id: 'description',
                label: 'Description',
                content: (
                  <div className={styles.tabContent}>
                    {(() => {
                      const short = (product.shortDescription || '').trim();
                      const full = (product.fullDescription || '').trim();
                      const story = (product.productStory || '').trim();

                      if (!short && !full && !story) {
                        return <p>No description available.</p>;
                      }

                      const showFull = Boolean(full);
                      const showShort = Boolean(short && short !== full);
                      const showStory = Boolean(story && story !== full && story !== short);
                      const mainDesc = showFull ? full : short;

                      return (
                        <div className={styles.descriptionParamsContainer}>
                          {showShort && showFull && (
                            <div className={styles.descParamSection}>
                              <div className={styles.descParamBody}>
                                {renderParamContent(short)}
                              </div>
                            </div>
                          )}

                          {mainDesc && (
                            <div className={styles.descParamSection}>
                              <div className={styles.descParamBody}>
                                {renderParamContent(mainDesc)}
                              </div>
                            </div>
                          )}

                          {showStory && (
                            <div className={styles.descParamSection}>
                              <h3 className={styles.descParamTitle}>The Story</h3>
                              <div className={styles.descParamBody}>
                                {renderParamContent(story)}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                )
              },
              {
                id: 'features',
                label: 'Key Features',
                content: (
                  <div className={styles.tabContent}>
                    {product.features && product.features.length > 0 ? (
                      <ul style={{ listStyle: 'none', padding: 0 }}>
                        {product.features.map((f: any, idx: number) => (
                          <li key={f.id || f.featureText || idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', marginBottom: '0.25rem' }}>
                            <CheckCircle size={16} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: '2px' }} />
                            <span>{f.featureText}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>No features listed.</p>
                    )}
                  </div>
                )
              },
              {
                id: 'specifications',
                label: contentConfig.product.specificationsTab,
                content: (
                  <div className={styles.tabContent}>
                    {Object.keys(specs).length > 0 ? (
                      <table className={styles.specTable} style={{ width: '100%', maxWidth: '600px', borderCollapse: 'collapse' }}>
                        <tbody>
                          {Object.entries(specs).map(([key, value]) => (
                            <tr key={key} style={{ borderBottom: '1px solid var(--border)' }}>
                              <td className={styles.specKey} style={{ padding: '1rem 0', fontWeight: 600, width: '40%' }}>{key}</td>
                              <td className={styles.specValue} style={{ padding: '1rem 0' }}>{value}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <p>No specifications available.</p>
                    )}
                  </div>
                )
              },
              {
                id: 'care',
                label: 'Care Instructions',
                content: (
                  <div className={styles.tabContent}>
                    {product.careInstructions && product.careInstructions.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                        {product.careInstructions.map((c: any, idx: number) => (
                          <div key={c.id || c.description || idx} style={{ padding: '0.5rem', border: '1px solid var(--border)', borderRadius: '0.5rem' }}>
                            <h4 style={{ margin: '0 0 0.25rem 0', fontSize: '0.9rem' }}>{c.instructionType || 'Care'}</h4>
                            <p style={{ margin: 0, color: 'var(--text-muted)' }}>{c.description}</p>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p>No special care instructions.</p>
                    )}
                  </div>
                )
              },
              {
                id: 'reviews',
                label: contentConfig.product.reviewsTab((product as any).reviewsCount || 0),
                content: (
                  <div className={styles.tabContent}>
                    <p>{contentConfig.product.reviewsPlaceholder}</p>
                  </div>
                )
              }
            ].filter(Boolean)}
          />
        </div>

        {/* Promotional Banners - Seamless Continuous Edge-to-Edge */}
        {product.promotionalBanners && product.promotionalBanners.length > 0 && (
          <div
            className={styles.promotionalBanners}
            style={{
              marginTop: '4rem',
              display: 'flex',
              flexDirection: 'column',
              gap: 0,
              borderRadius: 'var(--radius-component, 10px)',
              overflow: 'hidden',
              boxShadow: '0 4px 16px rgba(56, 26, 40, 0.05)',
              border: '1px solid var(--color-border, #EBD8DF)',
            }}
          >
            {product.promotionalBanners.map((banner: any, idx: number) => {
              const content = (
                <picture style={{ display: 'block', width: '100%', margin: 0, padding: 0, lineHeight: 0, fontSize: 0 }}>
                  <source media="(max-width: 767px)" srcSet={banner.mobileUrl} />
                  <source media="(min-width: 768px)" srcSet={banner.desktopUrl} />
                  <img
                    src={banner.desktopUrl}
                    alt={product.name}
                    style={{
                      width: '100%',
                      height: 'auto',
                      display: 'block',
                      margin: 0,
                      padding: 0,
                      border: 'none',
                      borderRadius: 0,
                      verticalAlign: 'bottom',
                    }}
                    loading="eager"
                    decoding="async"
                  />
                </picture>
              );
              return (
                <div
                  key={banner.id || banner.desktopUrl || idx}
                  className={styles.bannerWrapper}
                  style={{
                    width: '100%',
                    margin: 0,
                    padding: 0,
                    lineHeight: 0,
                    fontSize: 0,
                    border: 'none',
                    borderRadius: 0,
                  }}
                >
                  {content}
                </div>
              );
            })}
          </div>
        )}

        {/* Infinite Recommendations */}
        <InfiniteRecommendations currentProductId={product.id} />
      </Container>
    </div>
  );
}
