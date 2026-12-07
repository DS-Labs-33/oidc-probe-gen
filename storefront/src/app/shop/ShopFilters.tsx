'use client';

import React, { useState, useEffect } from 'react';
import { Checkbox, Skeleton } from '@dclub/ui';
import type { Category, FilterFacetOption, ColorFacetOption } from '@dclub/types';
import styles from './page.module.css';

export interface ShopFiltersProps {
  categories: Category[];
  availableSizes?: FilterFacetOption[];
  availableColors?: ColorFacetOption[];
  priceRange?: { min: number; max: number };
  isLoadingCategories?: boolean;
  isLoadingFacets?: boolean;
  currentCategorySlugs: string[];
  currentSubcategorySlugs: string[];
  currentSizes: string[];
  currentColors: string[];
  currentInStock?: boolean;
  currentMinPrice?: number;
  currentMaxPrice?: number;
  currentSort?: string;
  updateFilter: (
    type: 'query' | 'category' | 'subcategory' | 'size' | 'color' | 'inStock' | 'price' | 'sort' | 'clearAll' | 'toggleCategory',
    value?: any
  ) => void;
}

const PRICE_RANGES = [
  { label: 'Any Price', min: undefined, max: undefined },
  { label: 'Under ₹500', min: undefined, max: 500 },
  { label: '₹500 - ₹1,000', min: 500, max: 1000 },
  { label: '₹1,000 - ₹2,000', min: 1000, max: 2000 },
  { label: 'Over ₹2,000', min: 2000, max: undefined },
];

const SORT_OPTIONS = [
  { label: 'Newest', value: 'newest' },
  { label: 'Price: Low to High', value: 'price_asc' },
  { label: 'Price: High to Low', value: 'price_desc' },
  { label: 'Best Selling', value: 'best-selling' },
];

export const ShopFilters: React.FC<ShopFiltersProps> = ({
  categories,
  availableSizes,
  availableColors,
  priceRange,
  isLoadingCategories = false,
  isLoadingFacets = false,
  currentCategorySlugs,
  currentSubcategorySlugs,
  currentSizes,
  currentColors,
  currentInStock,
  currentMinPrice,
  currentMaxPrice,
  currentSort,
  updateFilter,
}) => {
  const sizesToDisplay = availableSizes ?? [];
  const colorsToDisplay = availableColors ?? [];

  const [customMin, setCustomMin] = useState<string>(currentMinPrice !== undefined ? String(currentMinPrice) : '');
  const [customMax, setCustomMax] = useState<string>(currentMaxPrice !== undefined ? String(currentMaxPrice) : '');

  useEffect(() => {
    setCustomMin(currentMinPrice !== undefined ? String(currentMinPrice) : '');
    setCustomMax(currentMaxPrice !== undefined ? String(currentMaxPrice) : '');
  }, [currentMinPrice, currentMaxPrice]);

  const handleApplyCustomPrice = (e?: React.FormEvent) => {
    e?.preventDefault();
    const parsedMin = customMin.trim() !== '' ? Math.max(0, Number(customMin)) : undefined;
    const parsedMax = customMax.trim() !== '' ? Math.max(0, Number(customMax)) : undefined;
    const validMin = parsedMin !== undefined && Number.isFinite(parsedMin) ? parsedMin : undefined;
    const validMax = parsedMax !== undefined && Number.isFinite(parsedMax) ? parsedMax : undefined;

    if (validMin !== undefined && validMax !== undefined && validMin > validMax) {
      updateFilter('price', { min: validMax, max: validMin });
    } else {
      updateFilter('price', { min: validMin, max: validMax });
    }
  };

  const hasAnyFilter = 
    currentCategorySlugs.length > 0 ||
    currentSubcategorySlugs.length > 0 ||
    currentSizes.length > 0 ||
    currentColors.length > 0 ||
    currentInStock ||
    currentMinPrice !== undefined ||
    currentMaxPrice !== undefined ||
    currentSort !== undefined;

  return (
    <div className={styles.filtersWrapper}>
      {/* Top Header with Reset All */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '2px solid var(--color-text-primary, #111827)' }}>
        <span style={{ fontSize: '1.05rem', fontWeight: 700, letterSpacing: '-0.02em', color: 'var(--color-text-primary, #111827)' }}>
          FILTERS
        </span>
        {hasAnyFilter && (
          <button
            type="button"
            className={styles.clearAllBtn}
            onClick={() => updateFilter('clearAll')}
          >
            Clear All
          </button>
        )}
      </div>

      {/* IN STOCK FILTER */}
      <div className={styles.filterSection}>
        <label className={styles.inStockRow} style={{ cursor: 'pointer' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--color-text-primary, #111827)' }}>
            In Stock Only
          </span>
          <input
            type="checkbox"
            checked={!!currentInStock}
            onChange={(e) => updateFilter('inStock', e.target.checked)}
            style={{ width: '18px', height: '18px', cursor: 'pointer', accentColor: 'var(--color-text-primary, #111827)' }}
          />
        </label>
      </div>

      {/* CATEGORIES & SUBCATEGORIES */}
      <div className={styles.filterSection}>
        <div className={styles.filterHeaderRow}>
          <h3 className={styles.filterTitle}>Categories</h3>
          {currentCategorySlugs.length > 0 && (
            <button
              type="button"
              className={styles.clearFiltersLink}
              onClick={() => updateFilter('category', [])}
            >
              Reset
            </button>
          )}
        </div>
        {isLoadingCategories ? (
          <Skeleton variant="rectangular" width="100%" height={140} />
        ) : (
        <ul className={styles.categoryList}>
          {categories.map((cat) => {
            const isSelected = currentCategorySlugs.includes(cat.slug);
            const subcategories = cat.subcategories || [];

            return (
              <li key={cat.id} style={{ marginBottom: '0.25rem' }}>
                <Checkbox
                  label={cat.name}
                  checked={isSelected}
                  onChange={() => {
                    updateFilter('toggleCategory', { slug: cat.slug, subcategories });
                  }}
                />

                {/* Subcategories indented under selected category */}
                {isSelected && subcategories.length > 0 && (
                  <ul
                    style={{
                      listStyle: 'none',
                      paddingLeft: '1.5rem',
                      marginTop: '0.4rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.35rem',
                    }}
                  >
                    {subcategories.map((sub: any) => {
                      const isSubSelected = currentSubcategorySlugs.includes(sub.slug);
                      return (
                        <li key={sub.id}>
                          <Checkbox
                            label={sub.name}
                            checked={isSubSelected}
                            onChange={() => {
                              const newSubs = isSubSelected
                                ? currentSubcategorySlugs.filter((s) => s !== sub.slug)
                                : [...currentSubcategorySlugs, sub.slug];
                              updateFilter('subcategory', newSubs);
                            }}
                          />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
        )}
      </div>

      {/* SIZES */}
      {(isLoadingFacets || sizesToDisplay.length > 0) && (
      <div className={styles.filterSection}>
        <div className={styles.filterHeaderRow}>
          <h3 className={styles.filterTitle}>Size</h3>
          {currentSizes.length > 0 && (
            <button
              type="button"
              className={styles.clearFiltersLink}
              onClick={() => updateFilter('size', [])}
            >
              Reset
            </button>
          )}
        </div>
        {isLoadingFacets ? (
          <Skeleton variant="rectangular" width="100%" height={76} />
        ) : (
        <div className={styles.pillGrid}>
          {sizesToDisplay.map((s) => {
            const normVal = s.value.replace(/\s+/g, '').toUpperCase();
            const isSelected = currentSizes.some(
              (val) => val.replace(/\s+/g, '').toUpperCase() === normVal
            );
            return (
              <button
                key={s.value}
                type="button"
                className={`${styles.filterPill} ${isSelected ? styles.filterPillActive : ''}`}
                onClick={() => {
                  const newSizes = isSelected
                    ? currentSizes.filter((val) => val.replace(/\s+/g, '').toUpperCase() !== normVal)
                    : [...currentSizes, s.value];
                  updateFilter('size', newSizes);
                }}
              >
                {s.label}
              </button>
            );
          })}
        </div>
        )}
      </div>
      )}

      {/* COLORS */}
      {(isLoadingFacets || colorsToDisplay.length > 0) && (
      <div className={styles.filterSection}>
        <div className={styles.filterHeaderRow}>
          <h3 className={styles.filterTitle}>Color</h3>
          {currentColors.length > 0 && (
            <button
              type="button"
              className={styles.clearFiltersLink}
              onClick={() => updateFilter('color', [])}
            >
              Reset
            </button>
          )}
        </div>
        {isLoadingFacets ? (
          <Skeleton variant="rectangular" width="100%" height={76} />
        ) : (
        <div className={styles.colorGrid}>
          {colorsToDisplay.map((c) => {
            const isSelected = currentColors.includes(c.name);
            return (
              <button
                key={c.name}
                type="button"
                className={`${styles.colorSwatchBtn} ${isSelected ? styles.colorSwatchActive : ''}`}
                onClick={() => {
                  const newColors = isSelected
                    ? currentColors.filter((val) => val !== c.name)
                    : [...currentColors, c.name];
                  updateFilter('color', newColors);
                }}
              >
                <span
                  className={styles.colorDot}
                  style={{ backgroundColor: c.hex || '#ccc' }}
                />
                <span>{c.name}</span>
                {c.count !== undefined && c.count > 0 && (
                  <span style={{ opacity: 0.6, fontSize: '0.7rem' }}>({c.count})</span>
                )}
              </button>
            );
          })}
        </div>
        )}
      </div>
      )}

      {/* PRICE */}
      <div className={styles.filterSection}>
        <div className={styles.filterHeaderRow}>
          <h3 className={styles.filterTitle}>Price</h3>
          {(currentMinPrice !== undefined || currentMaxPrice !== undefined) && (
            <button
              type="button"
              className={styles.clearFiltersLink}
              onClick={() => updateFilter('price', { min: undefined, max: undefined })}
            >
              Reset
            </button>
          )}
        </div>
        <ul className={styles.categoryList}>
          {PRICE_RANGES.map((range, idx) => {
            const isSelected = currentMinPrice === range.min && currentMaxPrice === range.max;
            return (
              <li key={idx}>
                <Checkbox
                  label={range.label}
                  checked={isSelected}
                  onChange={() => {
                    if (isSelected) {
                      updateFilter('price', { min: undefined, max: undefined });
                    } else {
                      updateFilter('price', { min: range.min, max: range.max });
                    }
                  }}
                />
              </li>
            );
          })}
        </ul>

        <form onSubmit={handleApplyCustomPrice} className={styles.customPriceForm}>
          <div className={styles.customPriceInputs}>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              aria-label="Minimum price"
              placeholder={priceRange ? `Min ₹${priceRange.min}` : 'Min ₹'}
              value={customMin}
              onChange={(e) => setCustomMin(e.target.value)}
              className={styles.customPriceInput}
            />
            <span className={styles.customPriceSeparator}>–</span>
            <input
              type="number"
              min={0}
              inputMode="numeric"
              aria-label="Maximum price"
              placeholder={priceRange ? `Max ₹${priceRange.max}` : 'Max ₹'}
              value={customMax}
              onChange={(e) => setCustomMax(e.target.value)}
              className={styles.customPriceInput}
            />
          </div>
          <button type="submit" className={styles.customPriceApplyBtn}>
            Apply
          </button>
        </form>
      </div>

      {/* SORT BY */}
      <div className={styles.filterSection}>
        <div className={styles.filterHeaderRow}>
          <h3 className={styles.filterTitle}>Sort By</h3>
          {currentSort && (
            <button
              type="button"
              className={styles.clearFiltersLink}
              onClick={() => updateFilter('sort', undefined)}
            >
              Reset
            </button>
          )}
        </div>
        <ul className={styles.categoryList}>
          {SORT_OPTIONS.map((opt) => {
            const isSelected = currentSort === opt.value;
            return (
              <li key={opt.value}>
                <Checkbox
                  label={opt.label}
                  checked={isSelected}
                  onChange={() => updateFilter('sort', isSelected ? undefined : opt.value)}
                />
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
