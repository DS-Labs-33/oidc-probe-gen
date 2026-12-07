'use client';

import { useRouter, useSearchParams, usePathname } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Select } from '@dclub/ui';
import { Search } from 'lucide-react';

interface Category {
  id: string;
  name: string;
  slug: string;
}

export default function ProductFilters({ categories }: { categories: Category[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [searchValue, setSearchValue] = useState(searchParams.get('query') || '');

  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) {
        params.set(name, value);
      } else {
        params.delete(name);
      }
      return params.toString();
    },
    [searchParams]
  );

  return (
    <div
      style={{
        padding: '0.875rem 1.25rem',
        borderBottom: '1px solid var(--border)',
        display: 'flex',
        gap: '1rem',
        backgroundColor: '#ffffff',
        alignItems: 'center',
        flexWrap: 'wrap',
      }}
    >
      <div style={{ flex: 1, minWidth: '240px', maxWidth: '420px', position: 'relative' }}>
        <input
          type="text"
          placeholder="Search by title, SKU, or tag..."
          className="form-input"
          style={{
            width: '100%',
            height: '36px',
            paddingLeft: '2.25rem',
            paddingRight: '0.75rem',
            borderRadius: 'var(--radius-sm)',
            fontSize: '0.8125rem',
          }}
          value={searchValue}
          onChange={(e) => setSearchValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              router.push(pathname + '?' + createQueryString('query', searchValue));
            }
          }}
        />
        <Search
          size={14}
          strokeWidth={1.5}
          style={{
            position: 'absolute',
            left: '0.75rem',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-muted)',
            pointerEvents: 'none',
          }}
        />
      </div>

      <div style={{ display: 'flex', gap: '0.625rem', marginLeft: 'auto', alignItems: 'center' }}>
        <Select
          options={[
            { label: 'All Categories', value: '' },
            ...categories.map((c) => ({ label: c.name, value: c.slug })),
          ]}
          value={searchParams.get('category') || ''}
          onChange={(val) => router.push(pathname + '?' + createQueryString('category', val))}
          placeholder="All Categories"
        />
        <Select
          options={[
            { label: 'All Statuses', value: '' },
            { label: 'Published', value: 'PUBLISHED' },
            { label: 'Draft', value: 'DRAFT' },
            { label: 'Archived', value: 'ARCHIVED' },
          ]}
          value={searchParams.get('status') || ''}
          onChange={(val) => router.push(pathname + '?' + createQueryString('status', val))}
          placeholder="All Statuses"
        />
      </div>
    </div>
  );
}
