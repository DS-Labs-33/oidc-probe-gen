import React from 'react';
import Link from 'next/link';
import { Container, Grid } from '@dclub/ui';
import { appConfig } from '../config';
import { routes } from '../routes';
import { getBaseApiUrl } from '../api/client';

import styles from './Footer.module.css';

interface PageLink {
  slug: string;
  title: string;
}

const CANONICAL_LEGAL_ORDER = ['terms', 'privacy', 'cancellation-and-refund', 'shipping-and-delivery'];

const DEFAULT_LEGAL_PAGES: PageLink[] = [
  { slug: 'terms', title: 'Terms & Conditions' },
  { slug: 'privacy', title: 'Privacy Policy' },
  { slug: 'cancellation-and-refund', title: 'Cancellation & Refund' },
  { slug: 'shipping-and-delivery', title: 'Shipping & Delivery' },
];

async function getLegalPages(): Promise<PageLink[]> {
  try {
    const apiUrl = getBaseApiUrl();
    if (!apiUrl) return DEFAULT_LEGAL_PAGES;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${apiUrl}/system/pages`, { 
      next: { revalidate: 300 },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (!res.ok) return DEFAULT_LEGAL_PAGES;
    const json = await res.json();
    const fetchedPages = json?.data || [];
    
    const pageMap = new Map<string, PageLink>();
    for (const p of DEFAULT_LEGAL_PAGES) {
      pageMap.set(p.slug, p);
    }
    for (const p of fetchedPages) {
      if (CANONICAL_LEGAL_ORDER.includes(p.slug)) {
        pageMap.set(p.slug, { slug: p.slug, title: p.title || pageMap.get(p.slug)?.title || p.slug });
      }
    }
    return CANONICAL_LEGAL_ORDER.map((slug) => pageMap.get(slug)!).filter(Boolean);
  } catch {
    return DEFAULT_LEGAL_PAGES;
  }
}

async function getSiteSettings(): Promise<Record<string, any>> {
  try {
    const apiUrl = getBaseApiUrl();
    if (!apiUrl) return {};
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);

    const res = await fetch(`${apiUrl}/system/settings`, { 
      next: { revalidate: 300 },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));

    if (!res.ok) return {};
    const json = await res.json();
    return json?.data || {};
  } catch {
    return {};
  }
}

function InstagramIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

function TwitterIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function FacebookIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}

export async function Footer() {
  const [legalPages, siteSettings] = await Promise.all([
    getLegalPages(),
    getSiteSettings(),
  ]);

  const instagramUrl = siteSettings.social_instagram || (siteSettings.instagram_handle ? `https://instagram.com/${siteSettings.instagram_handle}` : appConfig.social.instagram);
  const twitterUrl = siteSettings.social_twitter || appConfig.social.twitter;
  const facebookUrl = siteSettings.social_facebook || appConfig.social.facebook;
  const storeName = siteSettings.store_name || appConfig.brand.name;
  const companyName = siteSettings.company_name || appConfig.company.name;

  const footerSections: Array<{ title: string; links: ReadonlyArray<{ label: string; href: string }> }> = [
    ...appConfig.footerLinks,
    {
      title: 'Legal',
      links: legalPages.map((p) => ({
        label: p.title,
        href: `/${p.slug}`,
      })),
    },
  ];

  return (
    <footer className={styles.footer}>
      <Container size="fluid">
        <Grid columns={{ mobile: 1, tablet: 2, desktop: 5 }} gap={32} className={styles.topSection}>
          
          <div className={styles.brandColumn}>
            <Link href={routes.public.home} className={styles.logoLink} aria-label={storeName}>
              <img
                src="/logo-horizontal.png"
                alt={storeName}
                className={styles.logoImage}
              />
            </Link>
            <p className={styles.description}>{appConfig.seo.descriptionDefault}</p>
            
            <div className={styles.socialLinks}>
              {instagramUrl && (
                <a href={instagramUrl} target="_blank" rel="noreferrer" className={styles.socialIcon} aria-label="Instagram">
                  <InstagramIcon size={18} />
                </a>
              )}
              {twitterUrl && (
                <a href={twitterUrl} target="_blank" rel="noreferrer" className={styles.socialIcon} aria-label="Twitter">
                  <TwitterIcon size={18} />
                </a>
              )}
              {facebookUrl && (
                <a href={facebookUrl} target="_blank" rel="noreferrer" className={styles.socialIcon} aria-label="Facebook">
                  <FacebookIcon size={18} />
                </a>
              )}
            </div>
          </div>

          {footerSections.map((section) => (
            <div key={section.title} className={styles.linkColumn}>
              <h4 className={styles.columnTitle}>{section.title}</h4>
              <ul className={styles.linkList}>
                {section.links.map((link) => (
                  <li key={link.label}>
                    <Link href={link.href} className={styles.link}>
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          
        </Grid>

        <div className={styles.bottomSection}>
          <p className={styles.copyright}>
            &copy; 2018 - 2026 {companyName}. All rights reserved.
          </p>
          <div className={styles.bottomLinks}>
            <span className={styles.bottomLink}>{siteSettings.address || appConfig.company.address}</span>
          </div>
        </div>
      </Container>
    </footer>
  );
}
