'use client';

import React, { useState, useRef } from 'react';
import clsx from 'clsx';
import { createPortal } from 'react-dom';
import { TransformWrapper, TransformComponent, ReactZoomPanPinchContentRef } from 'react-zoom-pan-pinch';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import Image from 'next/image';
import styles from './ImageGallery.module.css';
import { IconButton } from '../IconButton';
import { Skeleton } from '../Skeleton';

interface ZoomableSlideProps {
  image: string;
  alt: string;
  isActive: boolean;
  onZoomChange?: (isZoomed: boolean) => void;
}

const ZoomableSlide: React.FC<ZoomableSlideProps> = ({
  image,
  alt,
  isActive,
  onZoomChange,
}) => {
  const [scale, setScale] = useState(1);
  const transformRef = useRef<ReactZoomPanPinchContentRef>(null);

  // When slide becomes inactive, reset zoom to 1
  React.useEffect(() => {
    if (!isActive && transformRef.current) {
      transformRef.current.resetTransform(200);
      setScale(1);
      onZoomChange?.(false);
    }
  }, [isActive, onZoomChange]);

  const isZoomed = scale > 1.05;

  return (
    <div className={styles.fullScreenSlide}>
      <div className={styles.fullScreenSlideImageWrapper}>
        <TransformWrapper
          ref={transformRef}
          initialScale={1}
          minScale={1}
          maxScale={4}
          centerOnInit={true}
          wheel={{ step: 0.1 }}
          pinch={{ disabled: false, step: 5 }}
          doubleClick={{ disabled: false, mode: 'toggle', step: 2 }}
          panning={{ disabled: !isZoomed, velocityDisabled: true }}
          onTransform={(_ref, state) => {
            setScale(state.scale);
            const zoomed = state.scale > 1.05;
            onZoomChange?.(zoomed);
          }}
        >
          <TransformComponent
            wrapperStyle={{ width: '100%', height: '100%' }}
            contentStyle={{
              width: '100%',
              height: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <div style={{ position: 'relative', width: '100%', height: '100%' }}>
              <Image
                src={image}
                alt={alt}
                fill
                style={{ objectFit: 'contain' }}
                sizes="100vw"
                priority={isActive}
              />
            </div>
          </TransformComponent>
        </TransformWrapper>
      </div>
    </div>
  );
};

export interface ImageGalleryProps extends React.HTMLAttributes<HTMLDivElement> {
  images: string[];
  altPrefix?: string;
}

export const ImageGallery = React.forwardRef<HTMLDivElement, ImageGalleryProps>(
  ({ className, images, altPrefix = 'Product image', ...props }, ref) => {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [prevImages, setPrevImages] = useState(images);
    if (images !== prevImages) {
      setPrevImages(images);
      setCurrentIndex((prev) => Math.min(prev, Math.max(0, images.length - 1)));
    }
    const [zoomPosition, setZoomPosition] = useState<{ x: number; y: number } | null>(null);
    const [isFullScreen, setIsFullScreen] = useState(false);
    const [isMounted, setIsMounted] = useState(false);
    const imageContainerRef = useRef<HTMLDivElement>(null);
    const activeThumbnailRef = useRef<HTMLButtonElement>(null);
    const fullScreenSliderRef = useRef<HTMLDivElement>(null);
    const isSwipingRef = useRef(false);
    const [isSlideZoomed, setIsSlideZoomed] = useState(false);

    React.useEffect(() => {
      setIsSlideZoomed(false);
    }, [currentIndex, isFullScreen]);

    React.useEffect(() => {
      if (isFullScreen && activeThumbnailRef.current) {
        activeThumbnailRef.current.scrollIntoView({
          behavior: 'smooth',
          block: 'nearest',
          inline: 'center'
        });
      }
    }, [currentIndex, isFullScreen]);

    // Synchronize fullscreen slider position on open
    React.useEffect(() => {
      if (isFullScreen && fullScreenSliderRef.current) {
        const el = fullScreenSliderRef.current;
        requestAnimationFrame(() => {
          if (el) {
            el.scrollLeft = currentIndex * el.clientWidth;
          }
        });
      }
    }, [isFullScreen]);

    const handleFullScreenThumbnailClick = (index: number) => {
      setCurrentIndex(index);
      if (fullScreenSliderRef.current) {
        fullScreenSliderRef.current.scrollTo({
          left: index * fullScreenSliderRef.current.clientWidth,
          behavior: 'smooth'
        });
      }
    };

    const handleFullScreenScroll = (e: React.UIEvent<HTMLDivElement>) => {
      const el = e.currentTarget;
      const width = el.clientWidth;
      if (!width) return;
      const newIndex = Math.round(el.scrollLeft / width);
      if (newIndex >= 0 && newIndex < images.length && newIndex !== currentIndex) {
        setCurrentIndex(newIndex);
      }
    };

    React.useEffect(() => {
      setIsMounted(true);
      
      const handleKeyDown = (e: KeyboardEvent) => {
        if (!isFullScreen) return;
        if (e.key === 'Escape') {
          setIsFullScreen(false);
        } else if (e.key === 'ArrowRight') {
          const nextIdx = (currentIndex + 1) % images.length;
          handleFullScreenThumbnailClick(nextIdx);
        } else if (e.key === 'ArrowLeft') {
          const prevIdx = (currentIndex - 1 + images.length) % images.length;
          handleFullScreenThumbnailClick(prevIdx);
        }
      };
      
      if (isFullScreen) {
        document.body.style.overflow = 'hidden';
        document.body.style.touchAction = 'none'; // Disable background scrolling
        window.addEventListener('keydown', handleKeyDown);
      } else {
        document.body.style.overflow = '';
        document.body.style.touchAction = '';
      }
      
      return () => {
        document.body.style.overflow = '';
        document.body.style.touchAction = '';
        window.removeEventListener('keydown', handleKeyDown);
      };
    }, [isFullScreen, currentIndex, images.length]);

    const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
      if (!imageContainerRef.current) return;
      const { left, top, width, height } = imageContainerRef.current.getBoundingClientRect();
      const x = ((e.clientX - left) / width) * 100;
      const y = ((e.clientY - top) / height) * 100;
      setZoomPosition({ x, y });
    };

    const handleMouseLeave = () => {
      setZoomPosition(null);
    };

    const [touchStartX, setTouchStartX] = useState<number | null>(null);
    const [touchEndX, setTouchEndX] = useState<number | null>(null);
    const minSwipeDistance = 50;

    const handleTouchStart = (e: React.TouchEvent) => {
      setTouchEndX(null);
      setTouchStartX(e.targetTouches[0].clientX);
      isSwipingRef.current = false;
    };

    const handleTouchMove = (e: React.TouchEvent) => {
      setTouchEndX(e.targetTouches[0].clientX);
      if (touchStartX !== null && Math.abs(e.targetTouches[0].clientX - touchStartX) > 12) {
        isSwipingRef.current = true;
      }
    };

    const handleTouchEnd = () => {
      if (touchStartX === null || touchEndX === null) return;
      const distance = touchStartX - touchEndX;
      const isLeftSwipe = distance > minSwipeDistance;
      const isRightSwipe = distance < -minSwipeDistance;

      if (isLeftSwipe) {
        handleNext();
      } else if (isRightSwipe) {
        handlePrevious();
      }
      setTimeout(() => {
        isSwipingRef.current = false;
      }, 100);
    };

    const handlePrevious = () => {
      setCurrentIndex((prev) => (prev > 0 ? prev - 1 : images.length - 1));
    };

    const handleNext = () => {
      setCurrentIndex((prev) => (prev < images.length - 1 ? prev + 1 : 0));
    };

    React.useEffect(() => {
      if (images.length <= 1 || isFullScreen) return;
      
      const intervalId = setInterval(() => {
        setCurrentIndex((prev) => (prev < images.length - 1 ? prev + 1 : 0));
      }, 10000);

      return () => clearInterval(intervalId);
    }, [images.length, isFullScreen, currentIndex]);

    React.useEffect(() => {
      if (typeof window === 'undefined' || !images) return;
      images.forEach((img) => {
        const imageObj = new window.Image();
        imageObj.src = img;
      });
    }, [images]);

    if (!images || images.length === 0) {
      return null;
    }

    return (
      <div ref={ref} className={clsx(styles.gallery, className)} {...props} style={{ position: 'relative' }}>
        {images.length > 1 && (
          <div className={styles.thumbnailsContainer}>
            {images.map((image, index) => (
              <button
                key={`${image}-${index}`}
                type="button"
                className={clsx(styles.thumbnailButton, currentIndex === index && styles.activeThumbnail)}
                onClick={() => setCurrentIndex(index)}
                onPointerEnter={(e) => {
                  if (e.pointerType !== 'touch') {
                    setCurrentIndex(index);
                  }
                }}
                aria-label={`View image ${index + 1}`}
                aria-current={currentIndex === index}
                style={{ position: 'relative' }}
              >
                <Image
                  src={image}
                  alt={`${altPrefix} thumbnail ${index + 1}`}
                  fill
                  className={styles.thumbnailImage}
                  style={{ objectFit: 'contain' }}
                  sizes="100px"
                  priority
                  loading="eager"
                />
              </button>
            ))}
          </div>
        )}

        <div 
          ref={imageContainerRef}
          className={styles.mainImageContainer} 
          style={{ position: 'relative', cursor: 'zoom-in' }}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          onTouchStart={(e) => {
            if (e.touches.length === 2) {
              setIsFullScreen(true);
              return;
            }
            handleTouchStart(e);
          }}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onClick={() => {
            if (!isSwipingRef.current) {
              setIsFullScreen(true);
            }
          }}
        >
          {images.map((image, index) => (
            <React.Fragment key={`${image}-${index}`}>
              <Image
                src={image}
                alt={`${altPrefix} ${index + 1}`}
                fill
                className={styles.mainImage}
                style={{ 
                  objectFit: 'contain',
                  opacity: currentIndex === index ? 1 : 0,
                  transition: 'opacity 0.2s ease-in-out',
                  zIndex: currentIndex === index ? 2 : 0,
                  pointerEvents: currentIndex === index ? 'auto' : 'none'
                }}
                sizes="(max-width: 768px) 100vw, 50vw"
                priority
                loading="eager"
              />
            </React.Fragment>
          ))}
          {images.length > 1 && (
            <>
              <div className={clsx(styles.navButtonWrapper, styles.left)}>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={(e) => { e.stopPropagation(); handlePrevious(); }}
                  className={styles.navButton}
                >
                  <ChevronLeft size={32} />
                </button>
              </div>
              <div className={clsx(styles.navButtonWrapper, styles.right)}>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={(e) => { e.stopPropagation(); handleNext(); }}
                  className={styles.navButton}
                >
                  <ChevronRight size={32} />
                </button>
              </div>
              <div className={styles.paginationDots}>
                {images.map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    className={clsx(styles.dot, currentIndex === index && styles.activeDot)}
                    onClick={(e) => { e.stopPropagation(); setCurrentIndex(index); }}
                    aria-label={`Go to image ${index + 1}`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
        {zoomPosition && !isFullScreen && (
          <div className={styles.zoomPanel}>
            <Image
              src={images[currentIndex]}
              alt="Zoomed"
              fill
              className={styles.zoomedImage}
              style={{
                objectFit: 'contain',
                transformOrigin: `${zoomPosition.x}% ${zoomPosition.y}%`,
                transform: 'scale(2.5)'
              }}
              priority
            />
          </div>
        )}


        {isMounted && isFullScreen && createPortal(
          <div className={styles.fullScreenOverlay} onClick={() => setIsFullScreen(false)}>
            <div className={styles.fullScreenContent} onClick={(e) => e.stopPropagation()}>
              <button 
                className={styles.fullScreenCloseButton}
                onClick={() => setIsFullScreen(false)}
                aria-label="Close full screen"
              >
                <X size={24} />
              </button>

              {/* Fullscreen Slider Counter */}
              <div className={styles.fullScreenCounter}>
                {currentIndex + 1} / {images.length}
              </div>

              {/* Fullscreen Native Touch Swipe Slider Track */}
              <div 
                ref={fullScreenSliderRef}
                className={clsx(
                  styles.fullScreenSliderTrack,
                  isSlideZoomed && styles.fullScreenSliderTrackZoomed
                )}
                onScroll={handleFullScreenScroll}
              >
                {images.map((image, idx) => (
                  <ZoomableSlide
                    key={`${image}-${idx}`}
                    image={image}
                    alt={`${altPrefix} full size ${idx + 1}`}
                    isActive={idx === currentIndex}
                    onZoomChange={(zoomed) => {
                      if (idx === currentIndex) {
                        setIsSlideZoomed(zoomed);
                      }
                    }}
                  />
                ))}
              </div>

              {images.length > 1 && (
                <div className={styles.fullScreenThumbnailsContainer}>
                  <div className={styles.fullScreenThumbnailsScroll}>
                    {images.map((image, index) => (
                      <button
                        key={index}
                        ref={currentIndex === index ? activeThumbnailRef : null}
                        type="button"
                        className={clsx(styles.fullScreenThumbnail, currentIndex === index && styles.fullScreenThumbnailActive)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleFullScreenThumbnailClick(index);
                        }}
                        aria-label={`Slide to image ${index + 1}`}
                      >
                        <Image
                          src={image}
                          alt={`${altPrefix} thumbnail ${index + 1}`}
                          fill
                          style={{ objectFit: 'cover' }}
                          sizes="80px"
                        />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
      </div>
    );
  }
);

ImageGallery.displayName = 'ImageGallery';
