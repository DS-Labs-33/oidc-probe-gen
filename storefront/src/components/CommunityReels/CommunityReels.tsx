'use client';

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2, VolumeX } from 'lucide-react';
import { Container, SectionTitle } from '@dclub/ui';
import styles from './CommunityReels.module.css';

interface CommunityReelsProps {
  reels: string[];
  instagramHandle: string;
  instagramUrl: string;
  sectionClassName?: string;
  title?: string;
  subtitle?: string;
}

interface TrackItem {
  url: string;
  originalIndex: number;
  logicalIndex: number;
  slotIndex: number;
  isClone: boolean;
}

function getResponsiveVisibleCount(): number {
  if (typeof window === 'undefined') return 4;
  if (window.innerWidth >= 1024) return 4;
  if (window.innerWidth >= 768) return 3;
  return 1;
}

function InstagramIcon({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

export function CommunityReels({
  reels,
  instagramHandle,
  instagramUrl,
  sectionClassName,
  title = 'Real try-ons',
  subtitle = 'Videos from women wearing DClub. Tap one to hear it.',
}: CommunityReelsProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<Array<HTMLDivElement | null>>([]);
  const videoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const scrollAnimRef = useRef<number | null>(null);
  const isAnimatingRef = useRef<boolean>(false);
  const targetSlotRef = useRef<number>(0);
  const activeLogicalRef = useRef<number>(0);

  const [visibleCount, setVisibleCount] = useState<number>(4);
  const [failedIndices, setFailedIndices] = useState<Record<number, boolean>>({});
  const [isSectionInView, setIsSectionInView] = useState<boolean>(true);
  const [activeUnmutedLogical, setActiveUnmutedLogical] = useState<number | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState<boolean>(false);

  const visibleReels = useMemo(
    () =>
      reels
        .map((url, originalIndex) => ({ url, originalIndex }))
        .filter((item) => !failedIndices[item.originalIndex]),
    [reels, failedIndices]
  );

  const totalCount = visibleReels.length;
  const hasOverflow = totalCount > visibleCount;
  const buffer = hasOverflow ? visibleCount + 1 : 0;

  const [activeSlot, setActiveSlot] = useState<number>(() =>
    reels.length > 4 ? 5 : 0
  );

  const trackItems: TrackItem[] = useMemo(() => {
    if (totalCount === 0) return [];
    if (!hasOverflow) {
      return visibleReels.map((item, idx) => ({
        url: item.url,
        originalIndex: item.originalIndex,
        logicalIndex: idx,
        slotIndex: idx,
        isClone: false,
      }));
    }

    const items: TrackItem[] = [];
    for (let i = 0; i < buffer; i++) {
      const logicalIndex = ((totalCount - buffer + i) % totalCount + totalCount) % totalCount;
      const item = visibleReels[logicalIndex];
      items.push({
        url: item.url,
        originalIndex: item.originalIndex,
        logicalIndex,
        slotIndex: items.length,
        isClone: true,
      });
    }

    for (let i = 0; i < totalCount; i++) {
      const item = visibleReels[i];
      items.push({
        url: item.url,
        originalIndex: item.originalIndex,
        logicalIndex: i,
        slotIndex: items.length,
        isClone: false,
      });
    }

    for (let i = 0; i < buffer; i++) {
      const logicalIndex = i % totalCount;
      const item = visibleReels[logicalIndex];
      items.push({
        url: item.url,
        originalIndex: item.originalIndex,
        logicalIndex,
        slotIndex: items.length,
        isClone: true,
      });
    }

    return items;
  }, [visibleReels, totalCount, hasOverflow, buffer]);

  const getStepPixels = useCallback((): number => {
    const first = cardRefs.current[0];
    const second = cardRefs.current[1];
    if (first && second) {
      const diff = second.offsetLeft - first.offsetLeft;
      if (diff > 0) return diff;
    }
    if (first) {
      const fallbackGap = visibleCount >= 3 ? 16 : 12;
      return first.offsetWidth + fallbackGap;
    }
    return 0;
  }, [visibleCount]);

  useEffect(() => {
    const updateMediaState = () => {
      setPrefersReducedMotion(
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      );
      setVisibleCount(getResponsiveVisibleCount());
    };

    updateMediaState();
    window.addEventListener('resize', updateMediaState);
    return () => window.removeEventListener('resize', updateMediaState);
  }, []);

  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!track || totalCount === 0) return;

    if (!hasOverflow) {
      activeLogicalRef.current = 0;
      targetSlotRef.current = 0;
      setActiveSlot(0);
      track.scrollLeft = 0;
      return;
    }

    const boundedLogical = ((activeLogicalRef.current % totalCount) + totalCount) % totalCount;
    const canonicalSlot = buffer + boundedLogical;
    const step = getStepPixels();

    targetSlotRef.current = canonicalSlot;
    setActiveSlot(canonicalSlot);
    if (step > 0) {
      track.style.scrollSnapType = 'none';
      track.scrollLeft = canonicalSlot * step;
      window.requestAnimationFrame(() => {
        if (trackRef.current) {
          trackRef.current.style.scrollSnapType = '';
        }
      });
    }
  }, [visibleCount, totalCount, hasOverflow, buffer, getStepPixels]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setIsSectionInView(entry.isIntersecting);
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(viewport);
    return () => observer.disconnect();
  }, [totalCount]);

  const toCanonicalSlot = useCallback(
    (slot: number): number => {
      if (!hasOverflow || totalCount === 0) return slot;
      if (slot < buffer) return slot + totalCount;
      if (slot >= buffer + totalCount) return slot - totalCount;
      return slot;
    },
    [hasOverflow, totalCount, buffer]
  );

  const recenterIfClone = useCallback(
    (slotToInspect?: number) => {
      const track = trackRef.current;
      if (!track || !hasOverflow) return;

      const step = getStepPixels();
      if (step <= 0) return;

      const currentSlot =
        typeof slotToInspect === 'number'
          ? slotToInspect
          : Math.round(track.scrollLeft / step);

      const canonicalSlot = toCanonicalSlot(currentSlot);

      if (canonicalSlot === currentSlot) {
        activeLogicalRef.current =
          ((currentSlot - buffer) % totalCount + totalCount) % totalCount;
        targetSlotRef.current = currentSlot;
        return;
      }

      for (let offset = 0; offset < visibleCount; offset++) {
        const srcVideo = videoRefs.current[currentSlot + offset];
        const dstVideo = videoRefs.current[canonicalSlot + offset];
        if (srcVideo && dstVideo && !Number.isNaN(srcVideo.currentTime)) {
          try {
            dstVideo.currentTime = srcVideo.currentTime;
          } catch {
            // Ignore when metadata is not loaded
          }
        }
      }

      track.style.scrollSnapType = 'none';
      track.scrollLeft = canonicalSlot * step;
      targetSlotRef.current = canonicalSlot;
      activeLogicalRef.current =
        ((canonicalSlot - buffer) % totalCount + totalCount) % totalCount;
      setActiveSlot(canonicalSlot);

      window.requestAnimationFrame(() => {
        if (trackRef.current && !isAnimatingRef.current) {
          trackRef.current.style.scrollSnapType = '';
        }
      });
    },
    [hasOverflow, getStepPixels, toCanonicalSlot, buffer, totalCount, visibleCount]
  );

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;

    let rafId: number | null = null;
    let settleTimer: number | null = null;

    const handleSettled = () => {
      if (isAnimatingRef.current) return;
      recenterIfClone();
    };

    const onScroll = () => {
      // Ignore synthetic scroll events during desktop arrow animation so activeSlot never fights targetSlot
      if (isAnimatingRef.current) return;

      if (settleTimer !== null) {
        window.clearTimeout(settleTimer);
      }
      settleTimer = window.setTimeout(handleSettled, 140);

      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        if (!hasOverflow || isAnimatingRef.current) return;
        const step = getStepPixels();
        if (step <= 0) return;

        const maxValidSlot = trackItems.length - visibleCount;
        const nextSlot = Math.max(0, Math.min(maxValidSlot, Math.round(track.scrollLeft / step)));
        targetSlotRef.current = nextSlot;
        setActiveSlot(nextSlot);
        activeLogicalRef.current =
          ((nextSlot - buffer) % totalCount + totalCount) % totalCount;
      });
    };

    track.addEventListener('scroll', onScroll, { passive: true });
    track.addEventListener('scrollend', handleSettled, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      if (settleTimer !== null) window.clearTimeout(settleTimer);
      track.removeEventListener('scroll', onScroll);
      track.removeEventListener('scrollend', handleSettled);
    };
  }, [hasOverflow, getStepPixels, trackItems.length, visibleCount, buffer, totalCount, recenterIfClone]);

  useEffect(() => {
    if (activeUnmutedLogical === null) return;
    const isUnmutedInActiveWindow = trackItems.some(
      (item, slotIdx) =>
        slotIdx >= activeSlot &&
        slotIdx < activeSlot + visibleCount &&
        item.logicalIndex === activeUnmutedLogical
    );
    if (!isUnmutedInActiveWindow || !isSectionInView) {
      setActiveUnmutedLogical(null);
    }
  }, [activeUnmutedLogical, activeSlot, visibleCount, isSectionInView, trackItems]);

  useEffect(() => {
    videoRefs.current.forEach((video, slotIdx) => {
      if (!video) return;
      const item = trackItems[slotIdx];
      if (!item) return;

      const inActiveWindow = slotIdx >= activeSlot && slotIdx < activeSlot + visibleCount;
      video.muted = !inActiveWindow || activeUnmutedLogical !== item.logicalIndex;

      if (inActiveWindow && isSectionInView && !prefersReducedMotion) {
        video.play().catch(() => undefined);
      } else {
        video.pause();
      }
    });
  }, [
    activeSlot,
    visibleCount,
    isSectionInView,
    prefersReducedMotion,
    activeUnmutedLogical,
    trackItems,
  ]);

  const handleToggleSound = (slotIdx: number, logicalIndex: number) => {
    const inActiveWindow = slotIdx >= activeSlot && slotIdx < activeSlot + visibleCount;
    if (!inActiveWindow) return;

    const video = videoRefs.current[slotIdx];
    setActiveUnmutedLogical((prev) => {
      const next = prev === logicalIndex ? null : logicalIndex;
      if (video && next === logicalIndex) {
        video.muted = false;
        video.play().catch(() => undefined);
      }
      return next;
    });
  };

  const stepCarousel = (direction: -1 | 1) => {
    const track = trackRef.current;
    if (!track || !hasOverflow) return;

    const step = getStepPixels();
    if (step <= 0) return;

    const maxValidSlot = trackItems.length - visibleCount;

    if (scrollAnimRef.current !== null) {
      window.cancelAnimationFrame(scrollAnimRef.current);
      scrollAnimRef.current = null;
    }

    let currentBaseSlot = isAnimatingRef.current
      ? targetSlotRef.current
      : Math.round(track.scrollLeft / step);

    // If rapid clicks approach the end of the clone buffer, silently shift back to the canonical copy first
    let startLeft = track.scrollLeft;
    if (
      (direction === -1 && currentBaseSlot <= 0) ||
      (direction === 1 && currentBaseSlot >= maxValidSlot)
    ) {
      const canonical = toCanonicalSlot(currentBaseSlot);
      if (canonical !== currentBaseSlot) {
        const diffPixels = (canonical - currentBaseSlot) * step;
        track.style.scrollSnapType = 'none';
        startLeft += diffPixels;
        track.scrollLeft = startLeft;
        currentBaseSlot = canonical;
      }
    }

    const nextSlot = Math.max(0, Math.min(maxValidSlot, currentBaseSlot + direction));
    targetSlotRef.current = nextSlot;
    setActiveSlot(nextSlot);
    activeLogicalRef.current =
      ((nextSlot - buffer) % totalCount + totalCount) % totalCount;

    const destinationLeft = nextSlot * step;

    if (prefersReducedMotion || Math.abs(destinationLeft - startLeft) < 1) {
      isAnimatingRef.current = false;
      track.scrollLeft = destinationLeft;
      track.style.scrollSnapType = '';
      recenterIfClone(nextSlot);
      return;
    }

    isAnimatingRef.current = true;
    track.style.scrollSnapType = 'none';

    const duration = 220;
    const startTime = performance.now();
    const delta = destinationLeft - startLeft;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      track.scrollLeft = startLeft + delta * eased;

      if (progress < 1) {
        scrollAnimRef.current = window.requestAnimationFrame(tick);
      } else {
        scrollAnimRef.current = null;
        isAnimatingRef.current = false;
        track.style.scrollSnapType = '';
        recenterIfClone(nextSlot);
      }
    };

    scrollAnimRef.current = window.requestAnimationFrame(tick);
  };

  useEffect(() => {
    return () => {
      if (scrollAnimRef.current !== null) {
        window.cancelAnimationFrame(scrollAnimRef.current);
      }
    };
  }, []);

  if (totalCount === 0) return null;

  const cleanHandle = instagramHandle.replace(/^@/, '');

  return (
    <section className={sectionClassName}>
      <Container>
        <SectionTitle
          title={title}
          subtitle={subtitle}
        />

        <div
          ref={viewportRef}
          className={`${styles.carouselViewport} ${!hasOverflow ? styles.carouselViewportCompact : ''}`}
          data-visible-count={visibleCount}
        >
          <div
            ref={trackRef}
            className={`${styles.track} ${!hasOverflow ? styles.trackNoOverflow : ''}`}
            role="region"
            aria-label="Community reels"
          >
            {trackItems.map((item) => {
              const isActive =
                item.slotIndex >= activeSlot && item.slotIndex < activeSlot + visibleCount;
              const isUnmuted = isActive && activeUnmutedLogical === item.logicalIndex;

              const isNearActive =
                item.slotIndex >= activeSlot - 1 && item.slotIndex <= activeSlot + visibleCount;

              return (
                <div
                  key={`${item.url}-${item.slotIndex}`}
                  ref={(el) => {
                    cardRefs.current[item.slotIndex] = el;
                  }}
                  className={`${styles.card} ${!isActive ? styles.cardInactive : ''}`}
                  data-active={isActive ? 'true' : 'false'}
                  data-logical-index={item.logicalIndex}
                  onClick={() => {
                    if (isActive) handleToggleSound(item.slotIndex, item.logicalIndex);
                  }}
                  tabIndex={isActive ? 0 : -1}
                  aria-hidden={!isActive}
                  aria-label={
                    isActive
                      ? isUnmuted
                        ? `Mute community reel ${item.logicalIndex + 1}`
                        : `Unmute community reel ${item.logicalIndex + 1}`
                      : undefined
                  }
                  onKeyDown={(e) => {
                    if (!isActive) return;
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleToggleSound(item.slotIndex, item.logicalIndex);
                    }
                  }}
                >
                  <video
                    ref={(el) => {
                      videoRefs.current[item.slotIndex] = el;
                    }}
                    src={item.url}
                    muted={!isUnmuted}
                    playsInline
                    loop
                    preload={isActive ? 'auto' : isNearActive ? 'metadata' : 'none'}
                    className={styles.video}
                    onError={() => {
                      if (!item.isClone) {
                        setFailedIndices((prev) => ({ ...prev, [item.originalIndex]: true }));
                      }
                    }}
                  />
                  <div className={styles.scrim} />
                  <img
                    src="/logo-mark-white.png"
                    alt=""
                    aria-hidden="true"
                    className={styles.brandMark}
                  />
                  {isActive && (
                    <button
                      type="button"
                      className={styles.soundToggle}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleSound(item.slotIndex, item.logicalIndex);
                      }}
                      aria-label={isUnmuted ? 'Mute video' : 'Unmute video'}
                    >
                      {isUnmuted ? (
                        <Volume2 size={15} strokeWidth={1.5} />
                      ) : (
                        <VolumeX size={15} strokeWidth={1.5} />
                      )}
                    </button>
                  )}
                </div>
              );
            })}
            {hasOverflow && <div className={styles.trackEndSpacer} aria-hidden="true" />}
          </div>

          {hasOverflow && (
            <>
              <div className={`${styles.fadeZone} ${styles.fadeZoneLeft}`} aria-hidden="true" />
              <div className={`${styles.fadeZone} ${styles.fadeZoneRight}`} aria-hidden="true" />

              <div className={`${styles.arrowSlot} ${styles.arrowSlotLeft}`}>
                <button
                  type="button"
                  className={styles.sideArrow}
                  onClick={() => stepCarousel(-1)}
                  aria-label="Previous reel"
                >
                  <ChevronLeft size={28} strokeWidth={1.5} />
                </button>
              </div>
              <div className={`${styles.arrowSlot} ${styles.arrowSlotRight}`}>
                <button
                  type="button"
                  className={styles.sideArrow}
                  onClick={() => stepCarousel(1)}
                  aria-label="Next reel"
                >
                  <ChevronRight size={28} strokeWidth={1.5} />
                </button>
              </div>
            </>
          )}
        </div>

        {instagramUrl && (
          <div className={styles.footerRow}>
            <a
              href={instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.followLink}
            >
              <InstagramIcon size={16} />
              <span>Follow us on Instagram</span>
            </a>
          </div>
        )}
      </Container>
    </section>
  );
}
