'use client';

import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { Category } from '@dclub/types';
import { Container } from '@dclub/ui';
import { routes } from '../../routes';
import styles from './HomeOutfitHero.module.css';

const HERO_FABRIC_VIDEO_URL =
  process.env.NEXT_PUBLIC_HERO_FABRIC_VIDEO_URL ||
  'https://media.thedclub.com/media/site-assets/hero/hero-fabric-wave.mp4?v=4';

export interface OutfitOption {
  id: string;
  chipLabel: string;
  categorySlug?: string;
  targetSlugs?: string[];
  fallbackTitle?: string;
  fallbackDescription?: string;
}

const DEFAULT_HERO_HEADLINE = 'Feels like nothing. Supports like everything.';
const DEFAULT_HERO_SUBTITLE =
  'Bras, panties and shapewear for backless dresses, fitted kurtas and pregnancy. Packed in plain boxes and delivered across India.';
const DEFAULT_OUTFIT_TITLE = 'What are you wearing it under?';

const DEFAULT_OUTFIT_OPTIONS: ReadonlyArray<OutfitOption> = [
  {
    id: 'backless',
    chipLabel: 'Backless dress',
    categorySlug: 'sticky-strapless-bra',
    targetSlugs: ['sticky-strapless-bra'],
    fallbackTitle: 'Sticky strapless bras',
    fallbackDescription:
      'Medical-grade silicone that sticks to skin. No straps, no band, no lines.',
  },
  {
    id: 'kurta',
    chipLabel: 'Fitted kurta',
    categorySlug: 'seamless',
    targetSlugs: ['seamless', 'seamless-bra', 'seamless-bras'],
    fallbackTitle: 'Seamless bras',
    fallbackDescription:
      'No raised seams, so nothing shows under tight or thin fabric.',
  },
  {
    id: 'dress',
    chipLabel: 'Dress or skirt',
    categorySlug: 'regular-panties',
    targetSlugs: ['Regular Panties', 'regular-panties', 'panties'],
    fallbackTitle: 'Invisible everyday panties',
    fallbackDescription:
      'Smooth, breathable silhouettes crafted for fitted dresses with zero panty lines.',
  },
  {
    id: 'pregnancy',
    chipLabel: 'Pregnancy',
    categorySlug: 'maternity-bra',
    targetSlugs: ['maternity', 'maternity-bra', 'maternity-panty'],
    fallbackTitle: 'Maternity bras and panties',
    fallbackDescription:
      'Soft, stretchy and made to move with a changing body.',
  },
  {
    id: 'swim-gym',
    chipLabel: 'Swimwear or gym',
    categorySlug: 'women-s-pads-enhancers',
    targetSlugs: ['women-s-pads-enhancers'],
    fallbackTitle: 'Pads and enhancers',
    fallbackDescription:
      'Thin, breathable pads and sports cups that keep you dry.',
  },
  {
    id: 'straps',
    chipLabel: 'Visible straps',
    categorySlug: 'lingerie',
    targetSlugs: ['lingerie'],
    fallbackTitle: 'Straps, clips and extenders',
    fallbackDescription:
      'Replace worn straps, hide racerbacks, add room to the band.',
  },
];

interface HomeOutfitHeroProps {
  categories: Category[];
  heroHeadline?: string;
  heroSubtitle?: string;
  outfitFinderTitle?: string;
  outfitFinderOptions?: OutfitOption[];
}

export function HomeOutfitHero({
  categories,
  heroHeadline,
  heroSubtitle,
  outfitFinderTitle,
  outfitFinderOptions,
}: HomeOutfitHeroProps) {
  const options = useMemo(() => {
    if (!Array.isArray(outfitFinderOptions) || outfitFinderOptions.length === 0) {
      return DEFAULT_OUTFIT_OPTIONS;
    }
    const valid = outfitFinderOptions.filter(
      (opt): opt is OutfitOption =>
        Boolean(opt) &&
        typeof opt.id === 'string' &&
        typeof opt.chipLabel === 'string' &&
        opt.chipLabel.trim().length > 0 &&
        (typeof opt.categorySlug === 'string' || Array.isArray(opt.targetSlugs))
    );
    return valid.length > 0 ? valid : DEFAULT_OUTFIT_OPTIONS;
  }, [outfitFinderOptions]);

  const cardTitle =
    typeof outfitFinderTitle === 'string' && outfitFinderTitle.trim()
      ? outfitFinderTitle.trim()
      : DEFAULT_OUTFIT_TITLE;

  const headlineText =
    typeof heroHeadline === 'string' && heroHeadline.trim()
      ? heroHeadline.trim()
      : DEFAULT_HERO_HEADLINE;
  const subtitleText =
    typeof heroSubtitle === 'string' && heroSubtitle.trim()
      ? heroSubtitle.trim()
      : DEFAULT_HERO_SUBTITLE;

  const [selectedId, setSelectedId] = useState<string>(options[0].id);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isDescriptionOverflowing, setIsDescriptionOverflowing] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const descriptionRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.readyState >= 3) {
      setVideoReady(true);
    }

    let isInView = true;

    const syncPlayback = () => {
      if (!el) return;
      if (isInView && !document.hidden) {
        el.play().catch(() => {});
      } else {
        el.pause();
      }
    };

    document.addEventListener('visibilitychange', syncPlayback);

    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => {
          isInView = entry.isIntersecting;
          syncPlayback();
        },
        { threshold: 0.05 }
      );
      observer.observe(el);
    }

    return () => {
      document.removeEventListener('visibilitychange', syncPlayback);
      observer?.disconnect();
    };
  }, []);

  const categoryBySlug = useMemo(() => {
    const map = new Map<string, Category>();
    for (const cat of categories) {
      map.set(cat.slug, cat);
      map.set(cat.slug.toLowerCase(), cat);
    }
    return map;
  }, [categories]);

  const findCategoryForOption = (option: OutfitOption): Category | undefined => {
    if (option.categorySlug) {
      const exact =
        categoryBySlug.get(option.categorySlug) ||
        categoryBySlug.get(option.categorySlug.toLowerCase());
      if (exact) return exact;
    }
    if (Array.isArray(option.targetSlugs)) {
      for (const candidate of option.targetSlugs) {
        const match =
          categoryBySlug.get(candidate) || categoryBySlug.get(candidate.toLowerCase());
        if (match) return match;
      }
    }
    return undefined;
  };

  const activeOption = options.find((opt) => opt.id === selectedId) || options[0];
  const activeCategory = findCategoryForOption(activeOption);

  const recommendationTitle =
    activeCategory?.name || activeOption.fallbackTitle || 'Recommended collection';
  const recommendationBody =
    activeCategory?.description?.trim() ||
    activeOption.fallbackDescription ||
    (activeCategory
      ? `Explore our ${activeCategory.name.toLowerCase()} essentials.`
      : 'Browse curated essentials designed for comfort.');
  const ctaLabel = activeCategory
    ? `Shop ${activeCategory.name.toLowerCase()}`
    : `Shop ${(activeOption.fallbackTitle || 'collection').toLowerCase()}`;
  const ctaHref = activeCategory
    ? routes.public.category(activeCategory.slug)
    : activeOption.categorySlug
    ? routes.public.category(activeOption.categorySlug)
    : routes.public.shop;

  useLayoutEffect(() => {
    const el = descriptionRef.current;
    if (!el) return;
    const checkOverflow = () => {
      setIsDescriptionOverflowing(el.scrollHeight > el.clientHeight + 2);
    };
    checkOverflow();
    window.addEventListener('resize', checkOverflow);
    return () => window.removeEventListener('resize', checkOverflow);
  }, [recommendationBody]);

  return (
    <section className={styles.heroBand} aria-label="Introduction and outfit guide">
      {!videoFailed && (
        <video
          ref={videoRef}
          className={`${styles.fabricVideo} ${videoReady ? styles.fabricVideoReady : ''}`}
          src={HERO_FABRIC_VIDEO_URL}
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disablePictureInPicture
          aria-hidden="true"
          onCanPlay={() => setVideoReady(true)}
          onError={() => setVideoFailed(true)}
        />
      )}
      <div className={styles.heroContent}>
      <Container>
        <div className={styles.heroGrid}>
          <div className={styles.heroLead}>
            <h1 className={styles.headline}>
              {headlineText}
            </h1>
            <p className={styles.leadCopy}>
              {subtitleText}
            </p>
            <div className={styles.ctaRow}>
              <Link href={routes.public.shop} className={styles.primaryCta}>
                Shop all products
              </Link>
              <Link href={routes.public.about} className={styles.storyLink}>
                Read our story
              </Link>
            </div>
          </div>

          <div className={styles.pickerCard} role="region" aria-label="Outfit finder">
            <span className={styles.pickerEyebrow}>Fit guide</span>
            <h2 className={styles.pickerTitle}>{cardTitle}</h2>

            <div className={styles.chipGroup} role="group" aria-label="Outfit type">
              {options.map((option) => {
                const isSelected = option.id === activeOption.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    className={`${styles.chip} ${isSelected ? styles.chipActive : ''}`}
                    aria-pressed={isSelected}
                    onClick={() => setSelectedId(option.id)}
                  >
                    {option.chipLabel}
                  </button>
                );
              })}
            </div>

            <div className={styles.answerBox} aria-live="polite">
              <h3 className={styles.answerTitle}>{recommendationTitle}</h3>
              <p
                ref={descriptionRef}
                className={`${styles.answerBody} ${isDescriptionOverflowing ? styles.answerBodyFaded : ''}`}
              >
                {recommendationBody}
              </p>
              <Link href={ctaHref} className={styles.answerCta}>
                <span>{ctaLabel}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </Container>
      </div>
    </section>
  );
}
