'use client';

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { HomeBanner } from '@dclub/types';
import { routes } from '../../routes';
import styles from './CategoryHeroCarousel.module.css';

interface CategoryHeroCarouselProps {
  banners: HomeBanner[];
  intervalMs?: number;
}

function getSafeHref(url?: string | null): string {
  if (!url) return routes.public.shop;
  const trimmed = url.trim();
  if (trimmed.startsWith('/') || /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return routes.public.shop;
}

export function CategoryHeroCarousel({
  banners,
  intervalMs = 5500,
}: CategoryHeroCarouselProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const touchEndX = useRef<number | null>(null);

  const slides = useMemo(() => (banners.length > 0 ? banners : []), [banners]);

  const nextSlide = useCallback(() => {
    if (slides.length <= 1) return;
    setActiveIndex((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    if (slides.length <= 1) return;
    setActiveIndex((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  const goToSlide = useCallback((index: number) => {
    setActiveIndex(index);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || slides.length <= 1) return;
    const nextIdx = (activeIndex + 1) % slides.length;
    const nextSlideData = slides[nextIdx];
    if (!nextSlideData) return;

    const preload = () => {
      const isMobile = window.innerWidth <= 768;
      const targetUrl = isMobile
        ? (nextSlideData.mobile_image_url || nextSlideData.desktop_image_url)
        : (nextSlideData.desktop_image_url || nextSlideData.mobile_image_url);
      if (targetUrl) {
        const img = new window.Image();
        img.src = targetUrl;
      }
    };

    if ('requestIdleCallback' in window) {
      const handle = (window as any).requestIdleCallback(preload, { timeout: 3000 });
      return () => (window as any).cancelIdleCallback(handle);
    } else {
      const timer = setTimeout(preload, 1000);
      return () => clearTimeout(timer);
    }
  }, [activeIndex, slides]);

  useEffect(() => {
    if (slides.length <= 1 || isPaused) return;

    const timer = setInterval(() => {
      nextSlide();
    }, intervalMs);

    return () => clearInterval(timer);
  }, [slides.length, isPaused, intervalMs, nextSlide]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchEndX.current = null;
    setIsPaused(true);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    touchEndX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = () => {
    if (touchStartX.current !== null && touchEndX.current !== null) {
      const deltaX = touchStartX.current - touchEndX.current;
      if (deltaX > 45) {
        nextSlide();
      } else if (deltaX < -45) {
        prevSlide();
      }
    }
    touchStartX.current = null;
    touchEndX.current = null;
    setIsPaused(false);
  };

  if (slides.length === 0) return null;

  return (
    <section
      className={styles.carousel}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      aria-roledescription="carousel"
      aria-label="Category Hero Showcase"
    >
      <div className={styles.slidesContainer}>
        {slides.map((banner, idx) => {
          const isActive = idx === activeIndex;
          const hasBanner = Boolean(banner.desktop_image_url || banner.mobile_image_url);
          const targetHref = getSafeHref(banner.link_url);
          const label = banner.alt_text || 'Explore collection';

          return (
            <div
              key={banner.id || idx}
              className={`${styles.slide} ${isActive ? styles.slideActive : ''}`}
              aria-hidden={!isActive}
            >
              <Link href={targetHref} className={styles.slideLink} aria-label={label}>
                {hasBanner ? (
                  <div className={styles.bannerContainer}>
                    {banner.desktop_image_url && (
                      <Image
                        src={banner.desktop_image_url}
                        alt={label}
                        fill
                        priority={idx === 0}
                        quality={85}
                        sizes="(max-width: 768px) 100vw, 1920px"
                        className={`${styles.bannerImage} ${banner.mobile_image_url ? styles.bannerDesktop : ''}`}
                      />
                    )}
                    {banner.mobile_image_url && (
                      <Image
                        src={banner.mobile_image_url}
                        alt={label}
                        fill
                        priority={idx === 0}
                        quality={85}
                        sizes="100vw"
                        className={`${styles.bannerImage} ${banner.desktop_image_url ? styles.bannerMobile : ''}`}
                      />
                    )}
                  </div>
                ) : (
                  <div className={styles.fallbackBackdrop}>
                    <span className={styles.fallbackEmblem}>D</span>
                  </div>
                )}

                <div className={styles.overlay} />
              </Link>
            </div>
          );
        })}
      </div>

      {slides.length > 1 && (
        <>
          <div className={styles.navControls}>
            <button
              type="button"
              className={`${styles.navButton} ${styles.navButtonPrev}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                prevSlide();
              }}
              aria-label="Previous slide"
            >
              <ChevronLeft size={44} strokeWidth={1.25} />
            </button>
            <button
              type="button"
              className={`${styles.navButton} ${styles.navButtonNext}`}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                nextSlide();
              }}
              aria-label="Next slide"
            >
              <ChevronRight size={44} strokeWidth={1.25} />
            </button>
          </div>

          <div className={styles.paginationWrapper}>
            {slides.map((banner, idx) => (
              <button
                key={`dot-${banner.id || idx}`}
                type="button"
                className={`${styles.dot} ${idx === activeIndex ? styles.dotActive : ''}`}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  goToSlide(idx);
                }}
                aria-label={`Go to slide ${idx + 1}${banner.alt_text ? `: ${banner.alt_text}` : ''}`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
