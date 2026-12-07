import React from 'react';
import Link from 'next/link';
import { Container } from '@dclub/ui';
import { ArrowRight, Sparkles, FolderTree } from 'lucide-react';
import styles from './categories.module.css';

import { categoryService } from '../../services';
import type { Category } from '@dclub/types';

export const revalidate = 60;

export const metadata = {
  title: 'Curated Categories | DClub Couture',
  description: 'Explore our luxury collections of intimates, loungewear, and bespoke everyday essentials.',
};

export default async function CategoriesPage() {
  const categories = await categoryService.listCategories().catch(() => []);

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <Container>
          <span className={styles.eyebrow}>CURATED EDITIONS</span>
          <h1 className={styles.title}>Explore Categories</h1>
          <p className={styles.subtitle}>
            Explore our thoughtfully designed silken essentials, delicate lace couture, and everyday luxury loungewear.
          </p>
        </Container>
      </div>

      <Container>
        {categories.length === 0 ? (
          <div className={styles.empty}>
            <p>No categories found.</p>
            <Link href="/shop" className={styles.btnShop}>
              Browse All Products
            </Link>
          </div>
        ) : (
          <div className={styles.grid}>
            {categories.map((cat, idx) => (
              <Link
                key={cat.id || idx}
                href={`/shop?category=${encodeURIComponent(cat.slug)}`}
                className={styles.card}
              >
                <div className={styles.cardContent}>
                  <span className={styles.collectionNum}>COLLECTION 0{idx + 1}</span>
                  <h2 className={styles.catName}>{cat.name}</h2>
                  {cat.description && <p className={styles.catDesc}>{cat.description}</p>}
                  <span className={styles.viewLink}>
                    View Collection <ArrowRight size={14} />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </Container>
    </div>
  );
}
