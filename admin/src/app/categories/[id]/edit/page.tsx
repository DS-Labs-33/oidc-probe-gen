import React from 'react';
import Link from 'next/link';
import { ArrowLeft, FolderTree } from 'lucide-react';
import { CategoryForm } from '../../_components/CategoryForm';
import { getBaseApiUrl } from '@/api/client';
import styles from '../../_components/categories.module.css';

export const dynamic = 'force-dynamic';

async function getCategory(id: string) {
  try {
    const apiUrl = getBaseApiUrl();
    if (!apiUrl) throw new Error('API_URL is not configured');
    const res = await fetch(`${apiUrl}/categories/${id}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('Failed to fetch category');
    const json = await res.json();
    return json.data;
  } catch (error) {
    console.error(error);
    return null;
  }
}

export default async function EditCategoryPage({ params }: { params: { id: string } }) {
  const category = await getCategory(params.id);

  if (!category) {
    return (
      <div>
        <div className="page-header">
          <div className={styles.headerLeft}>
            <Link href="/categories" className={styles.backBtn} title="Back to Categories" aria-label="Back to Categories">
              <ArrowLeft size={16} strokeWidth={1.5} />
            </Link>
            <div>
              <h1 className="page-title">Category not found</h1>
              <p className="page-subtitle">This category may have been deleted or moved</p>
            </div>
          </div>
        </div>

        <div className="page-container">
          <div className={styles.tableCard}>
            <div className={styles.emptyState}>
              <div className={styles.emptyStateIcon}>
                <FolderTree size={18} strokeWidth={1.5} />
              </div>
              <h2 className={styles.emptyStateTitle}>No category matches this ID</h2>
              <p className={styles.emptyStateText}>
                Return to the category list to select an existing category or create a new one
              </p>
              <Link href="/categories" className="btn btn-outline">
                <ArrowLeft size={14} strokeWidth={1.5} />
                <span>Back to categories</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return <CategoryForm initialData={category} />;
}
