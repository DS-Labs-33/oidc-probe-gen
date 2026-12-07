'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ProductForm } from '../../_components/ProductWizard';
import { useServices } from '../../../../hooks/use-services';
import { LoadingBlock } from '../../../../components/ui/Spinner';

interface EditProductClientProps {
  productId: string;
  initialProduct?: any;
}

export default function EditProductClient({ productId, initialProduct }: EditProductClientProps) {
  const { productService } = useServices();
  const [product, setProduct] = useState<any>(initialProduct && initialProduct.id ? initialProduct : null);
  const [loading, setLoading] = useState(!initialProduct || !initialProduct.id);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialProduct && initialProduct.id) {
      setProduct(initialProduct);
      setLoading(false);
      return;
    }

    let isMounted = true;
    setLoading(true);
    setError(null);

    productService.getProductById(productId)
      .then((data) => {
        if (!isMounted) return;
        if (data && data.id) {
          setProduct(data);
        } else {
          setError('Product not found');
        }
      })
      .catch((err) => {
        if (!isMounted) return;
        console.error('Failed to fetch product on client:', err);
        setError(err?.message || 'Failed to load product details');
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [productId, initialProduct, productService]);

  if (loading) {
    return (
      <LoadingBlock text="Loading product details & variants..." size="xl" minHeight="60vh" />
    );
  }

  if (error || !product || !product.id) {
    return (
      <div style={{ padding: '4rem 2rem', textAlign: 'center' }}>
        <div className="page-header" style={{ justifyContent: 'center' }}>
          <h1 className="page-title">Product Not Found</h1>
        </div>
        <p style={{ color: 'var(--text-muted)', maxWidth: '400px', margin: '0.75rem auto 1.5rem' }}>
          {error || `Product with ID "${productId}" could not be found or loaded.`}
        </p>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'center' }}>
          <Link href="/products" className="btn btn-outline">
            &larr; Back to Products
          </Link>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setLoading(true);
              setError(null);
              productService.getProductById(productId)
                .then((d) => {
                  if (d && d.id) {
                    setProduct(d);
                  } else {
                    setError('Product not found');
                  }
                })
                .catch((e) => setError(e?.message || 'Failed to load product'))
                .finally(() => setLoading(false));
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return <ProductForm initialData={product} />;
}
