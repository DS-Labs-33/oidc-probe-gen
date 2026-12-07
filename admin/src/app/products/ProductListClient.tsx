'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Spinner, LoadingBlock } from '../../components/ui/Spinner';
import { useServices } from '../../hooks/use-services';
import {
  Edit3,
  Package,
  LayoutList,
  LayoutGrid,
  ExternalLink,
  Layers,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react';

export default function ProductListClient({ categoryMapData }: { categoryMapData: [string, string][] }) {
  const searchParams = useSearchParams();
  const { productService } = useServices();
  const categoryMap = new Map(categoryMapData);

  const [products, setProducts] = useState<any[]>([]);
  const [totalCount, setTotalCount] = useState<number | null>(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(true);
  const [viewMode, setViewMode] = useState<'table' | 'gallery'>('table');
  const loaderRef = useRef<HTMLDivElement>(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const requestIdRef = useRef(0);
  const pendingRequestsRef = useRef(new Set<string>());

  const category = searchParams.get('category');
  const status = searchParams.get('status');
  const query = searchParams.get('query');

  const fetchProducts = useCallback(async (pageNum: number, isReset: boolean, requestId: number) => {
    const requestKey = `${requestId}:${pageNum}`;
    if (pendingRequestsRef.current.has(requestKey)) return;
    pendingRequestsRef.current.add(requestKey);

    try {
      if (isReset) {
        setInitialLoading(true);
      } else {
        setLoading(true);
      }

      const filters: any = { page: pageNum, limit: 20 };

      if (category) filters.categorySlug = category;
      if (status) filters.status = status;
      if (query) filters.query = query;

      const data = await productService.listProducts(filters);

      if (requestId !== requestIdRef.current) return;
      setLoadError(false);
      if (data.meta?.total !== undefined) {
        setTotalCount(data.meta.total);
      }
      setProducts((prev) => {
        if (requestId !== requestIdRef.current) return prev;
        return isReset
          ? data.data
          : [...prev, ...data.data.filter((product: any) => !prev.some((existing) => existing.id === product.id))];
      });
      setHasMore(data.data.length === 20);
    } catch (err) {
      console.error(err);
      if (requestId === requestIdRef.current) {
        setLoadError(true);
        setHasMore(false);
      }
    } finally {
      pendingRequestsRef.current.delete(requestKey);
      if (requestId === requestIdRef.current) {
        setLoading(false);
        setInitialLoading(false);
      }
    }
  }, [category, status, query, productService]);

  // Reset when filters change
  useEffect(() => {
    const requestId = ++requestIdRef.current;
    setProducts([]);
    setPage(1);
    setHasMore(true);
    setLoadError(false);
    fetchProducts(1, true, requestId);
  }, [category, status, query, fetchProducts]);

  // Infinite scroll observer
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loading && !initialLoading) {
          const nextPage = page + 1;
          setPage(nextPage);
          fetchProducts(nextPage, false, requestIdRef.current);
        }
      },
      { threshold: 1.0 }
    );

    if (loaderRef.current) {
      observer.observe(loaderRef.current);
    }

    return () => observer.disconnect();
  }, [hasMore, loading, initialLoading, page, fetchProducts]);

  const getFirstMediaUrl = (product: any): string | null => {
    const variantWithMedia = product.variants?.find((v: any) => v.media && v.media.length > 0);
    return variantWithMedia?.media?.[0]?.url || null;
  };

  const getStockInfo = (product: any) => {
    const total = product.variants?.reduce(
      (sum: number, v: { inventory?: { quantityAvailable: number } }) => sum + (v.inventory?.quantityAvailable || 0),
      0
    ) || 0;

    if (total === 0) {
      return {
        label: 'Out of stock',
        count: 0,
        badgeClass: 'badge-archived',
        icon: XCircle,
      };
    }
    if (total <= 10) {
      return {
        label: `${total} left`,
        count: total,
        badgeClass: 'badge-warning',
        icon: AlertTriangle,
      };
    }
    return {
      label: `${total} in stock`,
      count: total,
      badgeClass: 'badge-published',
      icon: CheckCircle2,
    };
  };

  return (
    <>
      {/* View Switcher & Catalog Summary Subbar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '0.625rem 1.25rem',
          backgroundColor: 'var(--surface-subtle)',
          borderBottom: '1px solid var(--border)',
          fontSize: '0.75rem',
          color: 'var(--text-secondary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <span>Showing</span>
          <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-main)' }}>
            {products.length}
          </span>
          {totalCount !== null && (
            <>
              <span>of</span>
              <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                {totalCount}
              </span>
            </>
          )}
          <span>active catalog items</span>
        </div>

        {/* View Mode Toggle */}
        <div
          style={{
            display: 'inline-flex',
            backgroundColor: '#ffffff',
            padding: '2px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)',
          }}
        >
          <button
            type="button"
            onClick={() => setViewMode('table')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.25rem 0.6rem',
              borderRadius: '4px',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.71875rem',
              fontWeight: 500,
              backgroundColor: viewMode === 'table' ? 'var(--primary)' : 'transparent',
              color: viewMode === 'table' ? '#ffffff' : 'var(--text-secondary)',
              transition: 'all 0.12s ease',
            }}
          >
            <LayoutList size={13} strokeWidth={1.5} />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('gallery')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.25rem 0.6rem',
              borderRadius: '4px',
              border: 'none',
              cursor: 'pointer',
              fontSize: '0.71875rem',
              fontWeight: 500,
              backgroundColor: viewMode === 'gallery' ? 'var(--primary)' : 'transparent',
              color: viewMode === 'gallery' ? '#ffffff' : 'var(--text-secondary)',
              transition: 'all 0.12s ease',
            }}
          >
            <LayoutGrid size={13} strokeWidth={1.5} />
            <span>Gallery</span>
          </button>
        </div>
      </div>

      {/* Main Product Listing Container */}
      {initialLoading ? (
        <LoadingBlock text="Loading products catalog..." size="lg" minHeight="360px" />
      ) : loadError && products.length === 0 ? (
        <div role="alert" style={{ textAlign: 'center', padding: '4rem 1rem', color: 'var(--text-muted)' }}>
          Products could not be loaded. Please refresh and try again.
        </div>
      ) : products.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '4rem 1rem', color: 'var(--text-muted)' }}>
          <Package size={36} strokeWidth={1.5} style={{ margin: '0 auto 0.75rem', opacity: 0.3 }} />
          <p style={{ margin: 0, fontSize: '0.875rem', color: 'var(--text-main)', fontWeight: 500 }}>
            No products match your filters
          </p>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.78125rem' }}>
            Try searching with a different term or resetting category filters.
          </p>
        </div>
      ) : viewMode === 'table' ? (
        /* TABLE VIEW (Shopify / Medusa Style High-Density Table) */
        <div style={{ overflowX: 'auto', width: '100%' }}>
          <table style={{ minWidth: '820px' }}>
            <thead>
              <tr>
                <th style={{ width: '48px', paddingLeft: '1.25rem' }}></th>
                <th>Product</th>
                <th>Category</th>
                <th>Pricing</th>
                <th>Inventory</th>
                <th>Variants</th>
                <th>Status</th>
                <th style={{ textAlign: 'right', paddingRight: '1.25rem' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {products.map((product: any) => {
                const imageUrl = getFirstMediaUrl(product);
                const stock = getStockInfo(product);
                const categoryName = product.categories?.length
                  ? product.categories.map((c: any) => c.name).join(', ')
                  : categoryMap.get(product.categoryId) || 'Apparel';
                const discount =
                  product.mrp && product.mrp > product.sellingPrice
                    ? Math.round(((product.mrp - product.sellingPrice) / product.mrp) * 100)
                    : null;
                const variantsCount = product.variants?.length || 0;

                return (
                  <tr key={product.id}>
                    {/* Thumbnail */}
                    <td style={{ paddingLeft: '1.25rem', width: '56px' }}>
                      <Link href={`/products/${product.id}/edit`}>
                        <div
                          style={{
                            width: '42px',
                            height: '42px',
                            borderRadius: 'var(--radius-sm)',
                            overflow: 'hidden',
                            backgroundColor: 'var(--surface-raised)',
                            border: '1px solid var(--border)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt={product.name}
                              style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                            />
                          ) : (
                            <Package size={16} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                          )}
                        </div>
                      </Link>
                    </td>

                    {/* Product Name & SKU */}
                    <td>
                      <Link
                        href={`/products/${product.id}/edit`}
                        style={{
                          textDecoration: 'none',
                          color: 'var(--text-main)',
                          fontWeight: 600,
                          fontSize: '0.84rem',
                          display: 'block',
                          maxWidth: '320px',
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={product.name}
                      >
                        {product.name}
                      </Link>
                      <div style={{ fontSize: '0.71875rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                        <span className="font-mono">#{product.sku || 'NO-SKU'}</span>
                      </div>
                    </td>

                    {/* Category */}
                    <td>
                      <span
                        style={{
                          fontSize: '0.75rem',
                          color: 'var(--text-secondary)',
                          backgroundColor: 'var(--surface-raised)',
                          padding: '0.15rem 0.45rem',
                          borderRadius: '4px',
                          border: '1px solid var(--border)',
                        }}
                      >
                        {categoryName}
                      </span>
                    </td>

                    {/* Pricing */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
                        <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                          ₹{Number(product.sellingPrice || 0).toLocaleString('en-IN')}
                        </span>
                        {product.mrp && product.mrp > product.sellingPrice && (
                          <span
                            className="tabular-nums"
                            style={{
                              fontSize: '0.71875rem',
                              color: 'var(--text-muted)',
                              textDecoration: 'line-through',
                            }}
                          >
                            ₹{Number(product.mrp).toLocaleString('en-IN')}
                          </span>
                        )}
                        {discount && (
                          <span
                            style={{
                              fontSize: '0.6875rem',
                              color: 'var(--success)',
                              fontWeight: 500,
                            }}
                          >
                            -{discount}%
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Stock Status */}
                    <td>
                      <span className={`badge ${stock.badgeClass}`}>
                        {stock.label}
                      </span>
                    </td>

                    {/* Variants */}
                    <td>
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.25rem',
                          fontSize: '0.75rem',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <Layers size={12} strokeWidth={1.5} style={{ opacity: 0.6 }} />
                        <span>{variantsCount}</span>
                      </span>
                    </td>

                    {/* Status */}
                    <td>
                      <span className={`badge badge-${product.status.toLowerCase()}`}>
                        {product.status}
                      </span>
                    </td>

                    {/* Actions */}
                    <td style={{ textAlign: 'right', paddingRight: '1.25rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.4rem' }}>
                        <Link
                          href={`/products/${product.id}/edit`}
                          className="btn btn-secondary"
                          style={{
                            height: '28px',
                            padding: '0 0.6rem',
                            fontSize: '0.75rem',
                            borderRadius: 'var(--radius-sm)',
                          }}
                        >
                          <Edit3 size={12} strokeWidth={1.5} />
                          <span>Edit</span>
                        </Link>
                        <a
                          href={`https://thedclub.com/product/${product.slug || product.name}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn btn-outline"
                          style={{
                            height: '28px',
                            padding: '0 0.5rem',
                            fontSize: '0.75rem',
                            borderRadius: 'var(--radius-sm)',
                            color: 'var(--text-muted)',
                          }}
                          title="View on live storefront"
                        >
                          <ExternalLink size={12} strokeWidth={1.5} />
                        </a>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        /* GALLERY VIEW (Clean Visual Cards) */
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '1.25rem', padding: '1.25rem' }}>
          {products.map((product: any) => {
            const imageUrl = getFirstMediaUrl(product);
            const stock = getStockInfo(product);
            const categoryName = product.categories?.length
              ? product.categories.map((c: any) => c.name).join(', ')
              : categoryMap.get(product.categoryId) || 'Apparel';
            const variantsCount = product.variants?.length || 0;

            return (
              <div
                key={product.id}
                style={{
                  border: '1px solid var(--border)',
                  borderRadius: 'var(--radius-lg)',
                  overflow: 'hidden',
                  backgroundColor: '#ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  position: 'relative',
                  boxShadow: 'var(--shadow-sm)',
                }}
              >
                <Link
                  href={`/products/${product.id}/edit`}
                  style={{ display: 'block', textDecoration: 'none', color: 'inherit' }}
                >
                  <div style={{ position: 'relative', width: '100%', aspectRatio: '4/5', backgroundColor: 'var(--surface-raised)' }}>
                    {imageUrl ? (
                      <img
                        src={imageUrl}
                        alt={product.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    ) : (
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '0.25rem',
                          color: 'var(--text-muted)',
                          fontSize: '0.75rem',
                        }}
                      >
                        <Package size={22} strokeWidth={1.5} />
                        <span>No image</span>
                      </div>
                    )}
                    <div style={{ position: 'absolute', top: '0.625rem', right: '0.625rem' }}>
                      <span className={`badge badge-${product.status.toLowerCase()}`}>
                        {product.status}
                      </span>
                    </div>
                  </div>
                </Link>

                <div style={{ padding: '1rem', flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div
                    style={{
                      fontSize: '0.6875rem',
                      fontWeight: 500,
                      color: 'var(--text-secondary)',
                      marginBottom: '0.25rem',
                    }}
                  >
                    {categoryName}
                  </div>
                  <div
                    style={{
                      fontWeight: 600,
                      color: 'var(--text-main)',
                      fontSize: '0.875rem',
                      marginBottom: '0.2rem',
                      lineHeight: 1.3,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                    title={product.name}
                  >
                    {product.name}
                  </div>

                  <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem', marginTop: '0.35rem' }}>
                    <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                      ₹{product.sellingPrice?.toLocaleString('en-IN') || '0'}
                    </span>
                    {product.mrp && product.mrp > product.sellingPrice && (
                      <span
                        className="tabular-nums"
                        style={{
                          fontSize: '0.71875rem',
                          color: 'var(--text-muted)',
                          textDecoration: 'line-through',
                        }}
                      >
                        ₹{Number(product.mrp).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>

                  <div
                    style={{
                      marginTop: 'auto',
                      paddingTop: '0.875rem',
                      borderTop: '1px solid var(--border)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column' }}>
                      <span className="tabular-nums" style={{ fontWeight: 500, color: stock.count <= 10 ? 'var(--warning)' : 'var(--text-secondary)' }}>
                        {stock.label}
                      </span>
                      <span style={{ fontSize: '0.6875rem' }}>{variantsCount} variants</span>
                    </div>
                    <div style={{ display: 'flex', gap: '0.35rem' }}>
                      <Link
                        href={`/products/${product.id}/edit`}
                        className="btn btn-secondary"
                        style={{
                          padding: '0 0.65rem',
                          height: '28px',
                          fontSize: '0.75rem',
                          borderRadius: 'var(--radius-sm)',
                        }}
                      >
                        <Edit3 size={12} strokeWidth={1.5} />
                        <span>Edit</span>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {loading && !initialLoading && hasMore && (
        <div style={{ padding: '1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', color: 'var(--text-secondary)', fontSize: '0.75rem' }}>
          <Spinner size="sm" color="var(--primary)" />
          <span>Loading more products...</span>
        </div>
      )}

      {/* Sentinel for infinite scrolling */}
      {hasMore && !initialLoading && (
        <div ref={loaderRef} style={{ width: '100%', height: '20px' }} aria-hidden="true" />
      )}
    </>
  );
}
