import React, { Suspense } from 'react';
import Link from 'next/link';
import ProductFilters from './ProductFilters';
import ProductListClient from './ProductListClient';
import { getBaseApiUrl } from '@/api/client';
import { Plus } from 'lucide-react';

export const dynamic = 'force-dynamic';

async function getCategories() {
  try {
    const apiUrl = getBaseApiUrl();
    if (!apiUrl) throw new Error('API_URL is not configured');
    const res = await fetch(`${apiUrl}/categories`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to fetch categories');
    return res.json();
  } catch (error) {
    console.error(error);
    return { data: [] };
  }
}

export default async function ProductsPage() {
  const { data: categories } = await getCategories();
  const categoryMapData = (categories || []).map((c: any) => [c.id, c.name]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Products & Catalog</h1>
          <p className="page-subtitle">
            Manage women&apos;s apparel styles, size variants, media assets, and live inventory.
          </p>
        </div>
        <div>
          <Link href="/products/new" className="btn btn-primary">
            <Plus size={14} strokeWidth={1.5} />
            <span>Add Product</span>
          </Link>
        </div>
      </div>

      <div className="page-container">
        <div className="card" style={{ padding: '0', overflow: 'hidden' }}>
          <Suspense fallback={<div style={{ padding: '1rem', color: 'var(--text-muted)' }}>Loading filters...</div>}>
            <ProductFilters categories={categories || []} />
          </Suspense>
          <ProductListClient categoryMapData={categoryMapData} />
        </div>
      </div>
    </div>
  );
}
