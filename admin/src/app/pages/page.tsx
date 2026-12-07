'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient } from '../../api';
import { FileText, Edit3, Clock, CheckCircle } from 'lucide-react';
import { LoadingBlock } from '../../components/ui/Spinner';

interface ContentPageItem {
  id?: string;
  slug: string;
  title: string;
  updated_at?: string;
}

const PAGE_METADATA_MAP: Record<string, { label: string; description: string; type: string; href: string }> = {
  about: {
    label: 'About Us',
    description: 'Brand storytelling, company mission, values, and milestone timeline.',
    type: 'Brand & Story',
    href: '/pages/about',
  },
  privacy: {
    label: 'Privacy Policy',
    description: 'Data protection practices, cookies usage, and user rights.',
    type: 'Legal & Compliance',
    href: '/pages/privacy',
  },
  terms: {
    label: 'Terms & Conditions',
    description: 'Store usage terms, intellectual property, user responsibilities, and liabilities.',
    type: 'Legal & Compliance',
    href: '/pages/terms',
  },
  'cancellation-and-refund': {
    label: 'Cancellation & Refund Policy',
    description: 'Return windows, cancellation eligibility, and PhonePe refund timelines.',
    type: 'Store Policy',
    href: '/pages/cancellation-and-refund',
  },
  'shipping-and-delivery': {
    label: 'Shipping & Delivery Policy',
    description: 'Shiprocket courier partners, dispatch timelines, and delivery coverage.',
    type: 'Store Policy',
    href: '/pages/shipping-and-delivery',
  },
};

export default function PagesManagementPage() {
  const [pages, setPages] = useState<ContentPageItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get<{ data: ContentPageItem[] }>('/system/pages')
      .then((res) => {
        const fetched = (res?.data || []).filter((p) => p.slug !== 'home');
        setPages(fetched);
      })
      .catch((err) => {
        console.error('Failed to load content pages:', err);
      })
      .finally(() => setLoading(false));
  }, []);

  const displayPages = Object.keys(PAGE_METADATA_MAP).map((slug) => {
    const fromApi = pages.find((p) => p.slug === slug);
    const meta = PAGE_METADATA_MAP[slug];
    return {
      slug,
      title: meta.label,
      description: meta.description,
      type: meta.type,
      href: meta.href,
      updatedAt: fromApi?.updated_at || null,
    };
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Content Pages & Legal Disclosures</h1>
          <p className="page-subtitle">
            Manage customer-facing policy documents, brand story, and regulatory disclosures.
          </p>
        </div>
      </div>

      <div className="page-container">
        <div className="table-container">
          {loading ? (
            <LoadingBlock text="Loading content pages..." size="lg" minHeight="260px" />
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Page Title</th>
                  <th>Category</th>
                  <th>Storefront Path</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {displayPages.map((page) => (
                  <tr key={page.slug}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <div style={{ width: '32px', height: '32px', borderRadius: 'var(--radius-sm)', backgroundColor: 'var(--surface-raised)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-secondary)' }}>
                        <FileText size={16} strokeWidth={1.5} />
                      </div>
                      <div>
                        <div style={{ fontWeight: 500, color: 'var(--text-main)', fontSize: '0.84rem' }}>{page.title}</div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', maxWidth: '420px' }}>{page.description}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className="badge badge-draft">
                      {page.type}
                    </span>
                  </td>
                  <td>
                    <span className="font-mono tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      /{page.slug}
                    </span>
                  </td>
                  <td>
                    <span className="badge badge-published">
                      Published
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <Link
                      href={page.href}
                      className="btn btn-secondary"
                      style={{ fontSize: '0.75rem', height: '28px', padding: '0 0.65rem' }}
                    >
                      <Edit3 size={12} strokeWidth={1.5} />
                      <span>Edit</span>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          )}
        </div>
      </div>
    </div>
  );
}
