import React from 'react';
import Link from 'next/link';
import { Plus } from 'lucide-react';
import { CategoryList } from './_components/CategoryList';
import { getBaseApiUrl } from '@/api/client';

export const dynamic = 'force-dynamic';

async function getCategories() {
  try {
    const apiUrl = getBaseApiUrl();
    if (!apiUrl) throw new Error('API_URL is not configured');
    const res = await fetch(`${apiUrl}/categories`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to fetch categories');
    const json = await res.json();
    return json.data || [];
  } catch (error) {
    console.error(error);
    return [];
  }
}

export default async function CategoriesPage() {
  const categories = await getCategories();

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Categories</h1>
          <p className="page-subtitle">
            Organize store taxonomy, subcategories, and storefront navigation order
          </p>
        </div>
        <div>
          <Link href="/categories/new" className="btn btn-primary">
            <Plus size={14} strokeWidth={1.5} />
            <span>Add category</span>
          </Link>
        </div>
      </div>

      <div className="page-container">
        <CategoryList initialCategories={categories} />
      </div>
    </div>
  );
}
