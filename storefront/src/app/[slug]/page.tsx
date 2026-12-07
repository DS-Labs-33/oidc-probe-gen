import React from 'react';
import { Container, SectionTitle } from '@dclub/ui';
import styles from '../content-page.module.css';
import { notFound } from 'next/navigation';
import { policyPagesFallback } from '../../config/policies';
import { getBaseApiUrl } from '../../api/client';

interface PageSection {
  id: string;
  title: string;
  body: string;
}

interface PageContent {
  title: string;
  intro?: string;
  sections: PageSection[];
}

interface PageData {
  title: string;
  slug: string;
  content: PageContent;
  meta_title?: string;
  meta_description?: string;
  updated_at: string;
}

const CANONICAL_POLICY_SLUGS = ['terms', 'privacy', 'cancellation-and-refund', 'shipping-and-delivery'] as const;

async function getPageData(slug: string): Promise<PageData | null> {
  const normalizedSlug = slug.toLowerCase();
  if (!CANONICAL_POLICY_SLUGS.includes(normalizedSlug as any)) {
    return null;
  }

  try {
    const apiUrl = getBaseApiUrl();
    if (apiUrl) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const res = await fetch(`${apiUrl}/system/pages/${normalizedSlug}`, {
        next: { revalidate: 300 },
        signal: controller.signal,
      }).finally(() => clearTimeout(timeoutId));
      
      if (res.ok) {
        const json = await res.json();
        if (json?.data?.content) {
          return json.data;
        }
      }
    }
  } catch {
    // API unavailable or timed out; proceed to fallback
  }

  // Graceful fallback from bundled policies
  if (normalizedSlug in policyPagesFallback) {
    const fallback = policyPagesFallback[normalizedSlug as keyof typeof policyPagesFallback];
    return {
      title: fallback.title,
      slug: normalizedSlug,
      content: {
        title: fallback.title,
        intro: (fallback as any).intro || '',
        sections: [...fallback.sections],
      },
      meta_title: `${fallback.title} - DClub`,
      meta_description: `Official ${fallback.title} for DClub, operated by Krishiv Enterprise.`,
      updated_at: '2026-09-02T00:00:00Z',
    };
  }

  return null;
}

export async function generateStaticParams() {
  return CANONICAL_POLICY_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: { slug: string } }) {
  const data = await getPageData(params.slug);
  if (!data) return {};

  return {
    title: data.meta_title || data.title || params.slug,
    description: data.meta_description || '',
  };
}

export default async function DynamicPage({ params }: { params: { slug: string } }) {
  const data = await getPageData(params.slug);

  if (!data || !data.content) {
    return notFound();
  }

  const { content, updated_at } = data;
  
  const dateObj = new Date(updated_at);
  const formattedDate = dateObj.toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className={styles.page}>
      <Container className={styles.narrow}>
        <SectionTitle title={content.title || data.title} align="center" />
        <div className={styles.body}>
          <p style={{ color: 'var(--text-muted, #71717a)', fontStyle: 'italic', marginBottom: '2rem' }}>
            Last updated: {formattedDate}
          </p>
          {content.intro && (
            <div style={{ whiteSpace: 'pre-wrap', marginBottom: '2rem', lineHeight: '1.7' }}>
              {content.intro}
            </div>
          )}
          {(content.sections || []).map((section) => (
            <section key={section.id || section.title} style={{ marginBottom: '2.25rem' }}>
              <h3 className={styles.sectionTitle} style={{ fontSize: '1.25rem', fontWeight: 600, marginBottom: '0.75rem' }}>
                {section.title}
              </h3>
              <p style={{ whiteSpace: 'pre-wrap', lineHeight: '1.7', color: 'inherit' }}>
                {section.body}
              </p>
            </section>
          ))}
        </div>
      </Container>
    </div>
  );
}
