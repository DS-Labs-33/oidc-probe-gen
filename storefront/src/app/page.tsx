import React, { Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowRight } from 'lucide-react';
import { Container, Skeleton } from '@dclub/ui';
import { HomeOutfitHero } from '../components/HomeOutfitHero';
import heroStyles from '../components/HomeOutfitHero/HomeOutfitHero.module.css';
import { CategoryHeroCarousel } from '../components/CategoryHeroCarousel';
import { CommunityReels } from '../components/CommunityReels';
import { getBaseApiUrl } from '../api/client';
import { brand } from '../config/brand';
import { routes } from '../routes';
import { categoryService } from '../services';
import type { Category, HomeBanner } from '@dclub/types';
import styles from './page.module.css';

export const revalidate = 60;

async function getHomeBanners(): Promise<HomeBanner[]> {
  try {
    const apiUrl = getBaseApiUrl();
    if (!apiUrl) return [];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${apiUrl}/home-banners`, {
      next: { revalidate: 60 },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));
    if (!res.ok) return [];
    const json = await res.json();
    return Array.isArray(json?.data) ? json.data : [];
  } catch {
    return [];
  }
}

async function getHomepageSettings(): Promise<Record<string, any>> {
  try {
    const apiUrl = getBaseApiUrl();
    if (!apiUrl) return {};
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000);
    const res = await fetch(`${apiUrl}/system/settings`, {
      next: { revalidate: 60 },
      signal: controller.signal,
    }).finally(() => clearTimeout(timeoutId));
    if (!res.ok) return {};
    const json = await res.json();
    return json?.data || {};
  } catch {
    return {};
  }
}

function HomeSkeleton() {
  return (
    <div className={styles.home} aria-hidden="true">
      <section className={heroStyles.heroBand}>
        <Container>
          <div className={heroStyles.heroGrid}>
            <div className={heroStyles.heroLead} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <Skeleton variant="text" width="85%" height={42} />
              <Skeleton variant="text" width="60%" height={42} />
              <Skeleton variant="text" width="75%" height={18} style={{ marginTop: 8 }} />
              <Skeleton variant="rectangular" width={160} height={44} style={{ borderRadius: 999, marginTop: 8 }} />
            </div>
            <Skeleton variant="rectangular" width="100%" height={260} style={{ borderRadius: 12 }} />
          </div>
        </Container>
      </section>

      <section className={styles.section}>
        <Container>
          <div className={styles.sectionHeader}>
            <Skeleton variant="text" width={180} height={28} />
          </div>
          <div className={styles.lookbookGrid}>
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className={styles.lookbookCard}
                style={{ border: 'none', backgroundColor: 'transparent' }}
              >
                <Skeleton variant="rectangular" width="100%" height="100%" />
              </div>
            ))}
          </div>
        </Container>
      </section>
    </div>
  );
}

async function HomeContent() {
  let categories: Category[] = [];
  let homeBanners: HomeBanner[] = [];
  let siteSettings: Record<string, any> = {};

  try {
    const [cats, bannersRes, settingsRes] = await Promise.allSettled([
      categoryService.listCategories(),
      getHomeBanners(),
      getHomepageSettings(),
    ]);

    if (cats.status === 'fulfilled') {
      categories = (cats.value || [])
        .slice()
        .sort((a: Category, b: Category) => ((a as any).sort_order ?? 0) - ((b as any).sort_order ?? 0));
    }
    if (bannersRes.status === 'fulfilled') {
      homeBanners = bannersRes.value || [];
    }
    if (settingsRes.status === 'fulfilled') {
      siteSettings = settingsRes.value || {};
    }
  } catch {
  }

  const influencerReels: string[] = Array.isArray(siteSettings.influencer_reels)
    ? siteSettings.influencer_reels.filter((u: unknown): u is string => typeof u === 'string' && u.length > 0)
    : [];
  const outfitFinderTitle =
    typeof siteSettings.outfit_finder_title === 'string' && siteSettings.outfit_finder_title.trim()
      ? siteSettings.outfit_finder_title.trim()
      : undefined;
  const outfitFinderOptions = Array.isArray(siteSettings.outfit_finder_options)
    ? siteSettings.outfit_finder_options
    : undefined;
  const heroHeadline =
    typeof siteSettings.hero_headline === 'string' && siteSettings.hero_headline.trim()
      ? siteSettings.hero_headline.trim()
      : undefined;
  const heroSubtitle =
    typeof siteSettings.hero_subtitle === 'string' && siteSettings.hero_subtitle.trim()
      ? siteSettings.hero_subtitle.trim()
      : undefined;
  const instagramHandle =
    typeof siteSettings.instagram_handle === 'string' && siteSettings.instagram_handle.trim()
      ? siteSettings.instagram_handle.trim()
      : 'dclub_brand';
  const instagramUrl =
    typeof siteSettings.social_instagram === 'string' && siteSettings.social_instagram.trim()
      ? siteSettings.social_instagram.trim()
      : brand.social.instagram;
  const phoneDisplay =
    typeof siteSettings.phone_display === 'string' && siteSettings.phone_display.trim()
      ? siteSettings.phone_display.trim()
      : brand.phone;

  const visualCategories = categories.filter((cat) => Boolean(cat.image_url));
  const directoryCategories = categories;

  return (
    <div className={styles.home}>
      {/* Main editorial landing hero + outfit finder */}
      <HomeOutfitHero
        categories={categories}
        heroHeadline={heroHeadline}
        heroSubtitle={heroSubtitle}
        outfitFinderTitle={outfitFinderTitle}
        outfitFinderOptions={outfitFinderOptions}
      />

      {/* Independent homepage banners carousel */}
      {homeBanners.length > 0 && (
        <div className={styles.bannerShowcase}>
          <CategoryHeroCarousel banners={homeBanners} />
        </div>
      )}

      {/* Existing Shop by Collection lookbook + hairline index rows */}
      {categories.length > 0 && (
        <section className={styles.section} aria-labelledby="collections-heading">
          <Container>
            <div className={styles.sectionHeader}>
              <h2 id="collections-heading" className={styles.sectionTitle}>
                Shop by collection
              </h2>
              <Link href={routes.public.shop} className={styles.sectionActionLink}>
                Browse all products
              </Link>
            </div>

            {visualCategories.length > 0 && (
              <div
                className={`${styles.lookbookGrid} ${
                  visualCategories.length === 3 ? styles.lookbookGridThree : ''
                }`}
              >
                {visualCategories.map((cat, idx) => {
                  const mediaUrl = cat.image_url;
                  return (
                    <Link
                      key={cat.id || cat.slug || idx}
                      href={routes.public.category(cat.slug)}
                      className={styles.lookbookCard}
                    >
                      {mediaUrl && (
                        <Image
                          src={mediaUrl}
                          alt={cat.name}
                          fill
                          sizes="(max-width: 1023px) 50vw, 25vw"
                          className={styles.lookbookImage}
                        />
                      )}
                      <div className={styles.lookbookScrim} aria-hidden="true" />
                      <div className={styles.lookbookCaption}>
                        <h3 className={styles.lookbookName}>{cat.name}</h3>
                        <span className={styles.lookbookAction}>
                          Explore <ArrowRight size={14} strokeWidth={1.5} />
                        </span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}

            {directoryCategories.length > 0 && (
              <div
                className={`${styles.directoryRows} ${
                  visualCategories.length === 0 ? styles.directoryRowsStandalone : ''
                }`}
              >
                {directoryCategories.map((cat, idx) => (
                  <Link
                    key={cat.id || cat.slug || idx}
                    href={routes.public.category(cat.slug)}
                    className={styles.editorialRow}
                  >
                    <span className={styles.editorialRowName}>{cat.name}</span>
                    <span className={styles.editorialRowDesc}>
                      {cat.description || 'Explore this collection'}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </Container>
        </section>
      )}

      {/* Before you order FAQ section */}
      <section className={styles.sectionCompactTop} aria-labelledby="before-order-heading">
        <Container>
          <div className={styles.splitGrid}>
            <div>
              <h2 id="before-order-heading" className={styles.sectionTitle}>
                Before you order
              </h2>
              <p className={styles.splitLead}>
                Straight answers on privacy, delivery, sizing and damage.
              </p>
            </div>
            <div>
              <div className={styles.qaItem}>
                <h3 className={styles.qaQuestion}>Will anyone know what’s inside?</h3>
                <p className={styles.qaAnswer}>
                  No. Every order ships in plain, unmarked packaging.
                </p>
              </div>
              <div className={styles.qaItem}>
                <h3 className={styles.qaQuestion}>How long will it take?</h3>
                <p className={styles.qaAnswer}>
                  We dispatch in 1 to 2 business days. Delivery takes another 3 to 7. Cash on
                  delivery is available when your PIN code allows it.
                </p>
              </div>
              <div className={styles.qaItem}>
                <h3 className={styles.qaQuestion}>What if the size is wrong?</h3>
                <p className={styles.qaAnswer}>
                  Check the size chart on the product page before you order. Panties, adhesive bras
                  and silicone products can’t be returned once opened, for hygiene reasons. Call{' '}
                  {phoneDisplay} if you want help choosing.
                </p>
              </div>
              <div className={styles.qaItem}>
                <h3 className={styles.qaQuestion}>What if it arrives damaged?</h3>
                <p className={styles.qaAnswer}>
                  Send us photos and your order number. Damaged, defective or wrong items are fixed
                  with a replacement, exchange or refund.
                </p>
              </div>
              <div className={styles.hairlineEnd} />
            </div>
          </div>
        </Container>
      </section>

      {/* Community Reels on Terracotta Sand Band */}
      <CommunityReels
        reels={influencerReels}
        instagramHandle={instagramHandle}
        instagramUrl={instagramUrl}
        sectionClassName={styles.reelsBand}
        title="Real try-ons"
        subtitle="Videos from women wearing DClub. Tap one to hear it."
      />
    </div>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeSkeleton />}>
      <HomeContent />
    </Suspense>
  );
}
