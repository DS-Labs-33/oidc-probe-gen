'use client';

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Container, IconButton, Drawer, Badge } from '@dclub/ui';
import { Menu, Search, ShoppingBag, Heart, User as UserIcon, LogOut, Package, UserCheck, X, ChevronDown, MapPin } from 'lucide-react';
import type { Subcategory } from '@dclub/types';
import { appConfig } from '../config';
import { routes } from '../routes';
import { useCartStore, useWishlistStore, useSessionStore } from '../store';
import { useCategories } from '../hooks/data/useCategories';
import { LogoutConfirmModal } from './LogoutConfirmModal';
import { useStoreOffer } from '../providers/StoreOfferProvider';
import styles from './Header.module.css';

export function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mounted, setMounted] = useState(false);
  const [expandedMobileCategories, setExpandedMobileCategories] = useState<Record<string, boolean>>({});
  const [isCategoryBarHidden, setIsCategoryBarHidden] = useState(false);
  const [categoryBarHeight, setCategoryBarHeight] = useState<number>(45);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const categoryBarRef = useRef<HTMLDivElement>(null);
  const lastScrollYRef = useRef(0);
  const isCategoryHiddenRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    let rafId = 0;

    const updateOnScroll = () => {
      rafId = 0;
      const currentY = window.scrollY;
      const lastY = lastScrollYRef.current;
      let nextHidden = isCategoryHiddenRef.current;

      if (currentY <= 40) {
        nextHidden = false;
      } else if (currentY - lastY > 6 && currentY > 80) {
        nextHidden = true;
      } else if (lastY - currentY > 4) {
        nextHidden = false;
      }

      lastScrollYRef.current = currentY;
      if (nextHidden !== isCategoryHiddenRef.current) {
        isCategoryHiddenRef.current = nextHidden;
        setIsCategoryBarHidden(nextHidden);
      }
    };

    const handleScroll = () => {
      if (!rafId) {
        rafId = window.requestAnimationFrame(updateOnScroll);
      }
    };

    lastScrollYRef.current = window.scrollY;
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  useEffect(() => {
    const el = categoryBarRef.current;
    if (!el) return;

    const updateHeight = () => {
      const nextHeight = el.offsetHeight;
      if (nextHeight > 0) {
        setCategoryBarHeight(nextHeight);
      }
    };

    updateHeight();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(updateHeight);
      observer.observe(el);
      return () => observer.disconnect();
    }
  }, [mounted]);

  useEffect(() => {
    if (isSearchOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isSearchOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      router.push(`/shop?query=${encodeURIComponent(searchQuery.trim())}`);
      setIsSearchOpen(false);
    }
  };

  const { count: cartItemCount } = useCartStore();
  const { count: wishlistItemCount } = useWishlistStore();
  const session = useSessionStore();
  const storeOffer = useStoreOffer();
  const showOfferBar = storeOffer.active && storeOffer.barEnabled && Boolean(storeOffer.barText.trim());

  // Close user dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setIsUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const isCurrentUrl = (targetHref: string): boolean => {
    if (!targetHref) return false;
    if (typeof window === 'undefined') {
      return pathname === targetHref;
    }
    try {
      const targetUrl = new URL(targetHref, window.location.origin);
      const currentPath = window.location.pathname;

      if (currentPath !== targetUrl.pathname) {
        return false;
      }

      if (!targetUrl.search) {
        return !window.location.search;
      }

      const targetParams = new URLSearchParams(targetUrl.search);
      const currentParams = new URLSearchParams(window.location.search);
      targetParams.sort();
      currentParams.sort();
      return targetParams.toString() === currentParams.toString();
    } catch {
      return pathname === targetHref;
    }
  };

  const handleSignInClick = () => {
    if (pathname === routes.auth.signIn || pathname?.startsWith(routes.auth.signIn)) {
      return;
    }
    router.push(routes.auth.signIn);
  };

  const handleAccountClick = () => {
    if (session.isAuthenticated) {
      setIsUserMenuOpen((prev) => !prev);
      return;
    }
    if (pathname === routes.auth.account) {
      return;
    }
    router.push(routes.auth.account);
  };

  const handleAccountNav = (e: React.MouseEvent, tab: string) => {
    setIsUserMenuOpen(false);
    setIsMobileMenuOpen(false);
    if (pathname === routes.auth.account || pathname?.startsWith(routes.auth.account)) {
      e.preventDefault();
      const newUrl = tab === 'profile' ? routes.auth.account : `${routes.auth.account}?tab=${tab}`;
      window.history.replaceState(null, '', newUrl);
      window.dispatchEvent(new CustomEvent('dclub:switch-account-tab', { detail: tab }));
    }
  };

  const wishlistTargetHref = session.isAuthenticated ? `${routes.auth.account}?tab=wishlist` : routes.public.wishlist;

  const { data: categoriesData = [], isLoading: isCategoriesLoading } = useCategories();
  const showCategoryLoading = !mounted || isCategoriesLoading;
  const [activeCategorySlug, setActiveCategorySlug] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      setActiveCategorySlug(pathname === routes.public.shop ? params.get('category') : null);
    }
  }, [pathname]);

  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      setActiveCategorySlug(window.location.pathname === routes.public.shop ? params.get('category') : null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

interface NavItem {
  readonly label: string;
  readonly href: string;
  readonly slug?: string;
  readonly subcategories?: readonly Subcategory[];
}

  const pageNavItems = React.useMemo<readonly NavItem[]>(
    () => [
      { label: 'Home', href: routes.public.home },
      { label: 'Shop All', href: routes.public.shop },
      { label: 'About', href: routes.public.about },
      { label: 'Contact', href: routes.public.contact },
    ],
    []
  );

  const categoryNavItems = React.useMemo<readonly NavItem[]>(() => {
    const sortedCategories = Array.isArray(categoriesData)
      ? [...categoriesData].sort((a: any, b: any) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
      : [];

    if (sortedCategories.length > 0) {
      return sortedCategories.map((c: any) => ({
        label: c.name,
        href: routes.public.category(c.slug),
        slug: c.slug,
        subcategories: c.subcategories || [],
      }));
    }

    return (appConfig.navigation as readonly NavItem[]).filter((item) => Boolean(item.slug));
  }, [categoriesData]);

  const isItemActive = (item: NavItem) => {
    if (item.slug) {
      return pathname === routes.public.shop && activeCategorySlug === item.slug;
    }
    if (item.href === routes.public.home) {
      return pathname === routes.public.home;
    }
    if (item.href === routes.public.shop) {
      return pathname === routes.public.shop && !activeCategorySlug;
    }
    return pathname === item.href || (item.href !== '/' && pathname?.startsWith(item.href));
  };

  const handleLogout = () => {
    setIsUserMenuOpen(false);
    setIsMobileMenuOpen(false);
    setShowLogoutConfirm(true);
  };

  const handleConfirmLogout = async () => {
    try {
      setIsLoggingOut(true);
      await session.logout();
      setShowLogoutConfirm(false);
      router.push(routes.public.home);
    } finally {
      setIsLoggingOut(false);
    }
  };

  const displayName = session.user?.firstName
    ? `${session.user.firstName} ${session.user.lastName || ''}`.trim()
    : session.user?.phone || 'Customer';

  return (
    <>
      <div className={styles.headerWrapper}>
        {showOfferBar && (
          <div className={styles.offerBar} role="status" aria-live="polite">
            {storeOffer.barText}
          </div>
        )}
        <header className={styles.header}>
          {/* Row 1: Brand Logo, Core Page Routes & Utility Actions */}
          <div className={styles.mainNav}>
            <Container size="fluid" className={styles.navContainer}>
              {/* Mobile Menu Toggle */}
              <div className={styles.mobileMenuToggle}>
                <IconButton
                  icon={<Menu size={24} />}
                  aria-label="Open menu"
                  onClick={() => setIsMobileMenuOpen(true)}
                  variant="ghost"
                />
              </div>

              {/* Logo */}
              <div className={styles.logoContainer}>
                <Link
                  href={routes.public.home}
                  className={styles.logoLink}
                  aria-label={appConfig.brand.name}
                  onClick={(e) => {
                    if (isCurrentUrl(routes.public.home)) {
                      e.preventDefault();
                    }
                  }}
                >
                  <img
                    src="/logo-assemble.gif?v=5"
                    alt={appConfig.brand.name}
                    className={styles.logoImage}
                  />
                </Link>
              </div>

              {/* Desktop Row 1: Page Routes Only */}
              <nav className={styles.desktopNav} aria-label="Primary navigation">
                {pageNavItems.map((item) => {
                  const isActive = isItemActive(item);
                  return (
                    <Link
                      key={item.label}
                      href={item.href}
                      className={`${styles.navLink} ${isActive ? styles.activeNavLink : ''}`}
                      onClick={(e) => {
                        if (isCurrentUrl(item.href)) {
                          e.preventDefault();
                          return;
                        }
                        setActiveCategorySlug(null);
                      }}
                    >
                      {item.label}
                    </Link>
                  );
                })}
              </nav>

          {/* Actions */}
          <div className={styles.actions}>
            <IconButton
              icon={isSearchOpen ? <X size={20} /> : <Search size={20} />}
              aria-label={isSearchOpen ? 'Close search' : 'Search'}
              variant="ghost"
              onClick={() => setIsSearchOpen((prev) => !prev)}
            />
            
            <Link
              href={wishlistTargetHref}
              className={`${styles.actionLink} ${styles.wishlistAction}`}
              onClick={(e) => {
                if (session.isAuthenticated && (pathname === routes.auth.account || pathname?.startsWith(routes.auth.account))) {
                  handleAccountNav(e, 'wishlist');
                } else if (isCurrentUrl(wishlistTargetHref)) {
                  e.preventDefault();
                }
              }}
            >
              <IconButton as="span" icon={<Heart size={20} />} aria-label="Wishlist" variant="ghost" />
              {mounted && wishlistItemCount > 0 && (
                <span className={styles.badgeWrapper}>
                  <Badge size="sm" round variant="danger">{wishlistItemCount}</Badge>
                </span>
              )}
            </Link>

            <Link
              href={routes.public.cart}
              className={styles.actionLink}
              onClick={(e) => {
                if (isCurrentUrl(routes.public.cart)) {
                  e.preventDefault();
                }
              }}
            >
              <IconButton as="span" icon={<ShoppingBag size={20} />} aria-label="Cart" variant="ghost" />
              {mounted && cartItemCount > 0 && (
                <span className={styles.badgeWrapper}>
                  <Badge size="sm" round variant="primary">{cartItemCount}</Badge>
                </span>
              )}
            </Link>
            
            {/* User Account Action */}
            <div
              className={styles.accountWrapper}
              ref={userMenuRef}
            >
              <IconButton
                icon={<UserIcon size={20} />}
                aria-label={session.isAuthenticated ? 'Account menu' : 'My Account'}
                variant="ghost"
                onClick={handleAccountClick}
                className={isUserMenuOpen ? styles.accountButtonActive : ''}
              />

              {session.isAuthenticated && isUserMenuOpen && (
                <div className={styles.userMenuDropdown}>
                  <div className={styles.userMenuHeader}>
                    <div className={styles.userMenuName}>{displayName}</div>
                    {session.user?.phone && <div className={styles.userMenuPhone}>{session.user.phone}</div>}
                    {session.user?.email && <div className={styles.userMenuEmail}>{session.user.email}</div>}
                  </div>

                  <Link
                    href={`${routes.auth.account}?tab=profile`}
                    className={styles.userMenuItem}
                    onClick={(e) => handleAccountNav(e, 'profile')}
                  >
                    <UserIcon size={15} /> My Profile
                  </Link>

                  <Link
                    href={`${routes.auth.account}?tab=orders`}
                    className={styles.userMenuItem}
                    onClick={(e) => handleAccountNav(e, 'orders')}
                  >
                    <Package size={15} /> My Orders
                  </Link>

                  <Link
                    href={`${routes.auth.account}?tab=addresses`}
                    className={styles.userMenuItem}
                    onClick={(e) => handleAccountNav(e, 'addresses')}
                  >
                    <MapPin size={15} /> Saved Addresses
                  </Link>

                  <Link
                    href={`${routes.auth.account}?tab=wishlist`}
                    className={styles.userMenuItem}
                    onClick={(e) => handleAccountNav(e, 'wishlist')}
                  >
                    <Heart size={15} /> Wishlist
                  </Link>

                  <div className={styles.userMenuDivider} />

                  <button
                    type="button"
                    className={`${styles.userMenuItem} ${styles.userMenuItemDanger}`}
                    onClick={() => {
                      setIsUserMenuOpen(false);
                      handleLogout();
                    }}
                  >
                    <LogOut size={15} /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </Container>
        </div>

          {/* Row 2: Dynamic Wrapping Categories Bar (Desktop) */}
          {(showCategoryLoading || categoryNavItems.length > 0) && (
            <div
              ref={categoryBarRef}
              className={`${styles.categoryBar} ${isCategoryBarHidden || isSearchOpen ? styles.categoryBarHidden : ''}`}
            >
              <Container size="fluid">
                {showCategoryLoading ? (
                  <div className={styles.categoryBarNav} aria-label="Loading categories" aria-busy="true">
                    {[120, 66, 108, 152, 104, 140].map((width, idx) => (
                      <span
                        key={idx}
                        className={styles.categorySkeletonPill}
                        style={{ width: `${width}px` }}
                      />
                    ))}
                  </div>
                ) : (
                <nav className={styles.categoryBarNav} aria-label="Product categories">
                  {categoryNavItems.map((item) => {
                    const isActive = isItemActive(item);
                    const hasSubcategories = !!(item.subcategories && item.subcategories.length > 0);

                    if (hasSubcategories && item.slug) {
                      return (
                        <div key={item.label} className={styles.navItemWrapper}>
                          <span
                            className={`${styles.categoryLink} ${styles.navLinkWithDropdown} ${isActive ? styles.activeCategoryLink : ''}`}
                            tabIndex={0}
                            role="button"
                            aria-haspopup="true"
                            onMouseDown={(e) => {
                              // Prevent mouse click from capturing persistent focus so menu never sticks
                              e.preventDefault();
                            }}
                            onClick={(e) => {
                              e.preventDefault();
                              (e.currentTarget as HTMLElement).blur();
                            }}
                          >
                            <span>{item.label}</span>
                            <ChevronDown size={13} className={styles.dropdownChevron} />
                          </span>

                          <div className={styles.megaMenu} role="menu" aria-label={`${item.label} collections`}>
                            {item.subcategories!.map((sub) => {
                              const subHref = routes.public.subcategory(item.slug!, sub.slug);
                              return (
                                <Link
                                  key={sub.id}
                                  href={subHref}
                                  className={styles.megaMenuItem}
                                  onClick={(e) => {
                                    if (isCurrentUrl(subHref)) {
                                      e.preventDefault();
                                      return;
                                    }
                                    setActiveCategorySlug(item.slug!);
                                  }}
                                >
                                  <span>{sub.name}</span>
                                </Link>
                              );
                            })}
                            <div className={styles.megaMenuItemDivider} />
                            {(() => {
                              const allHref = routes.public.category(item.slug!);
                              return (
                                <Link
                                  href={allHref}
                                  className={styles.megaMenuViewAll}
                                  onClick={(e) => {
                                    if (isCurrentUrl(allHref)) {
                                      e.preventDefault();
                                      return;
                                    }
                                    setActiveCategorySlug(item.slug!);
                                  }}
                                >
                                  <span>View All {item.label}</span>
                                </Link>
                              );
                            })()}
                          </div>
                        </div>
                      );
                    }

                    return (
                      <Link
                        key={item.label}
                        href={item.href}
                        className={`${styles.categoryLink} ${isActive ? styles.activeCategoryLink : ''}`}
                        onClick={(e) => {
                          if (isCurrentUrl(item.href)) {
                            e.preventDefault();
                            return;
                          }
                          if (item.slug) setActiveCategorySlug(item.slug);
                          else setActiveCategorySlug(null);
                        }}
                      >
                        {item.label}
                      </Link>
                    );
                  })}
                </nav>
                )}
              </Container>
            </div>
          )}

        {isSearchOpen && (
          <div className={styles.searchOverlay}>
            <form onSubmit={handleSearchSubmit} className={styles.searchForm}>
              <Search size={18} color="var(--text-muted, #6b7280)" />
              <input
                ref={searchInputRef}
                type="text"
                className={styles.searchInput}
                placeholder="Search lingerie, loungewear, bras, sets..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <IconButton
                icon={<X size={16} />}
                aria-label="Clear search"
                variant="ghost"
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchOpen(false);
                }}
              />
            </form>
          </div>
        )}
      </header>
    </div>

      {(showCategoryLoading || categoryNavItems.length > 0) && (
        <div
          className={styles.categoryBarSpacer}
          style={{ height: `${categoryBarHeight}px` }}
          aria-hidden="true"
        />
      )}

      {/* Mobile Menu Drawer */}
      <Drawer
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        position="left"
        size="sm"
        title={appConfig.labels.menu}
      >
        <div className={styles.mobileDrawerBrand}>
          <Link
            href={routes.public.home}
            onClick={(e) => {
              setIsMobileMenuOpen(false);
              if (isCurrentUrl(routes.public.home)) {
                e.preventDefault();
              }
            }}
          >
            <img src="/logo-horizontal.png" alt={appConfig.brand.name} className={styles.mobileDrawerLogo} />
          </Link>
        </div>
        <nav className={styles.mobileNavLinks}>
          {pageNavItems.map((item) => {
            const isActive = isItemActive(item);
            return (
              <Link
                key={item.label}
                href={item.href}
                className={`${styles.mobileNavLink} ${isActive ? styles.activeMobileNavLink : ''}`}
                onClick={(e) => {
                  setIsMobileMenuOpen(false);
                  if (isCurrentUrl(item.href)) {
                    e.preventDefault();
                    return;
                  }
                  setActiveCategorySlug(null);
                }}
              >
                {item.label}
              </Link>
            );
          })}

          {(showCategoryLoading || categoryNavItems.length > 0) && (
            <div className={styles.mobileSectionLabel}>Categories</div>
          )}

          {showCategoryLoading ? (
            <div className={styles.mobileCategorySkeletonList} aria-busy="true" aria-label="Loading categories">
              {[130, 96, 145, 112].map((width, idx) => (
                <span
                  key={idx}
                  className={styles.mobileCategorySkeletonItem}
                  style={{ width: `${width}px` }}
                />
              ))}
            </div>
          ) : (
          categoryNavItems.map((item) => {
            const isActive = isItemActive(item);
            const hasSubcategories = !!(item.subcategories && item.subcategories.length > 0);
            const isAccordionOpen = !!expandedMobileCategories[item.label];

            if (hasSubcategories && item.slug) {
              return (
                <div key={item.label} style={{ display: 'flex', flexDirection: 'column' }}>
                  <div
                    className={styles.mobileCategoryRow}
                    onClick={() =>
                      setExpandedMobileCategories((prev) => ({
                        ...prev,
                        [item.label]: !prev[item.label],
                      }))
                    }
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setExpandedMobileCategories((prev) => ({
                          ...prev,
                          [item.label]: !prev[item.label],
                        }));
                      }
                    }}
                  >
                    <span
                      className={`${styles.mobileNavLink} ${isActive ? styles.activeMobileNavLink : ''}`}
                      style={{ flex: 1, cursor: 'pointer' }}
                    >
                      {item.label}
                    </span>
                    <button
                      type="button"
                      className={styles.mobileAccordionToggle}
                      aria-label={`Toggle ${item.label} subcategories`}
                      tabIndex={-1}
                    >
                      <ChevronDown
                        size={18}
                        style={{
                          transform: isAccordionOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s ease',
                        }}
                      />
                    </button>
                  </div>

                  {isAccordionOpen && (
                    <div className={styles.mobileSubcategoryList}>
                      {item.subcategories!.map((sub) => {
                        const subHref = routes.public.subcategory(item.slug!, sub.slug);
                        return (
                          <Link
                            key={sub.id}
                            href={subHref}
                            className={styles.mobileSubcategoryLink}
                            onClick={(e) => {
                              setIsMobileMenuOpen(false);
                              if (isCurrentUrl(subHref)) {
                                e.preventDefault();
                                return;
                              }
                              setActiveCategorySlug(item.slug!);
                            }}
                          >
                            <span style={{ opacity: 0.5 }}>↳</span> {sub.name}
                          </Link>
                        );
                      })}
                      {(() => {
                        const allHref = routes.public.category(item.slug!);
                        return (
                          <Link
                            href={allHref}
                            className={styles.mobileSubcategoryLink}
                            style={{ fontWeight: 600, fontSize: '0.82rem' }}
                            onClick={(e) => {
                              setIsMobileMenuOpen(false);
                              if (isCurrentUrl(allHref)) {
                                e.preventDefault();
                                return;
                              }
                              setActiveCategorySlug(item.slug!);
                            }}
                          >
                            All {item.label} →
                          </Link>
                        );
                      })()}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <Link
                key={item.label}
                href={item.href}
                className={`${styles.mobileNavLink} ${isActive ? styles.activeMobileNavLink : ''}`}
                onClick={(e) => {
                  setIsMobileMenuOpen(false);
                  if (isCurrentUrl(item.href)) {
                    e.preventDefault();
                    return;
                  }
                  if (item.slug) setActiveCategorySlug(item.slug);
                  else setActiveCategorySlug(null);
                }}
              >
                {item.label}
              </Link>
            );
          })
          )}
          <Link
            href={routes.public.wishlist}
            className={styles.mobileNavLink}
            onClick={(e) => {
              setIsMobileMenuOpen(false);
              if (isCurrentUrl(routes.public.wishlist)) {
                e.preventDefault();
              }
            }}
          >
            Wishlist {mounted && wishlistItemCount > 0 ? `(${wishlistItemCount})` : ''}
          </Link>
        </nav>
        
        <div className={styles.mobileMenuFooter}>
          {session.isAuthenticated ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-text-primary)' }}>
                Hi, {session.user?.firstName || 'Customer'}
              </div>
              <Link
                href={`${routes.auth.account}?tab=profile`}
                className={styles.mobileNavLink}
                onClick={(e) => handleAccountNav(e, 'profile')}
              >
                <UserIcon size={16} /> My Profile
              </Link>
              <Link
                href={`${routes.auth.account}?tab=orders`}
                className={styles.mobileNavLink}
                onClick={(e) => handleAccountNav(e, 'orders')}
              >
                <Package size={16} /> My Orders
              </Link>
              <Link
                href={`${routes.auth.account}?tab=addresses`}
                className={styles.mobileNavLink}
                onClick={(e) => handleAccountNav(e, 'addresses')}
              >
                <MapPin size={16} /> Saved Addresses
              </Link>
              <Link
                href={`${routes.auth.account}?tab=wishlist`}
                className={styles.mobileNavLink}
                onClick={(e) => handleAccountNav(e, 'wishlist')}
              >
                <Heart size={16} /> Wishlist
              </Link>
              <button
                type="button"
                className={styles.mobileNavLink}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left', color: '#a34a4a' }}
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleLogout();
                }}
              >
                <LogOut size={16} /> Sign Out
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={styles.mobileNavLink}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, textAlign: 'left', width: '100%' }}
              onClick={() => {
                setIsMobileMenuOpen(false);
                handleSignInClick();
              }}
            >
              <UserIcon size={16} /> Login / Register
            </button>
          )}
        </div>
      </Drawer>
      <LogoutConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => !isLoggingOut && setShowLogoutConfirm(false)}
        onConfirm={handleConfirmLogout}
        loading={isLoggingOut}
      />
    </>
  );
}

