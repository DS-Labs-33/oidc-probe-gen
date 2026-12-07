'use client';

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  ExternalLink,
  RefreshCw,
  Search,
  ChevronRight,
  Shield,
  Store,
  Sparkles,
} from 'lucide-react';
import { getAdminUser, AdminUser } from '../api/auth';
import { apiClient } from '../api';

const routeTitleMap: Record<string, { title: string; section: string }> = {
  '/': { title: 'Overview', section: 'Commerce' },
  '/orders': { title: 'Orders & Shipments', section: 'Commerce' },
  '/products': { title: 'Products & Variants', section: 'Commerce' },
  '/products/new': { title: 'New Product', section: 'Commerce' },
  '/categories': { title: 'Categories', section: 'Commerce' },
  '/coupons': { title: 'Coupons', section: 'Marketing' },
  '/offers': { title: 'Storewide Offers', section: 'Marketing' },
  '/home-banners': { title: 'Home Banners', section: 'Store & Systems' },
  '/reels': { title: 'Community Reels', section: 'Store & Systems' },
  '/pages': { title: 'Pages & Content', section: 'Store & Systems' },
  '/integrations': { title: 'Carrier & Payment APIs', section: 'Store & Systems' },
  '/settings': { title: 'Store Settings', section: 'Store & Systems' },
};

export function TopHeader() {
  const pathname = usePathname();
  const [profile, setProfile] = useState<AdminUser | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    if (pathname === '/login') return;

    const cached = getAdminUser();
    if (cached) {
      setProfile(cached);
    }

    const fetchMe = async () => {
      try {
        const res = await apiClient.get<{ data: AdminUser }>('/admin/me');
        if (res?.data) {
          setProfile(res.data);
        }
      } catch {
        // Fallback to cached profile
      }
    };
    fetchMe();
  }, [pathname]);

  if (pathname === '/login') {
    return null;
  }

  // Determine current route breadcrumbs
  let currentInfo = routeTitleMap[pathname];
  if (!currentInfo) {
    if (pathname.startsWith('/products/')) {
      currentInfo = { title: 'Edit Product', section: 'Commerce' };
    } else if (pathname === '/categories/new') {
      currentInfo = { title: 'New Category', section: 'Commerce' };
    } else if (pathname.startsWith('/categories/')) {
      currentInfo = { title: 'Edit Category', section: 'Commerce' };
    } else if (pathname.startsWith('/orders/')) {
      currentInfo = { title: 'Order Details', section: 'Commerce' };
    } else {
      currentInfo = { title: 'Admin', section: 'Control Center' };
    }
  }

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    window.location.reload();
  };

  return (
    <header className="top-header">
      {/* Left: Breadcrumbs & Status */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8125rem' }}>
          <span style={{ color: 'var(--text-muted)', fontWeight: 500 }}>DClub</span>
          <ChevronRight size={13} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
          <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{currentInfo.section}</span>
          <ChevronRight size={13} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
          <span style={{ color: 'var(--text-main)', fontWeight: 600 }}>{currentInfo.title}</span>
        </div>

        <div className="store-status-pill">
          <span className="live-pulse-dot" />
          <span>Live Store Active</span>
        </div>
      </div>

      {/* Right: Quick Store Link, Refresh, Profile */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <a
          href="https://thedclub.com"
          target="_blank"
          rel="noopener noreferrer"
          className="store-preview-btn"
          title="Open live customer storefront in a new tab"
        >
          <Store size={13} strokeWidth={1.5} />
          <span>View Storefront</span>
          <ExternalLink size={11} strokeWidth={1.5} style={{ opacity: 0.6 }} />
        </a>

        <button
          onClick={handleManualRefresh}
          type="button"
          className="icon-action-btn"
          title="Refresh current data"
        >
          <RefreshCw size={13} strokeWidth={1.5} className={isRefreshing ? 'animate-spin' : ''} />
        </button>

        {/* User Pill */}
        <div className="user-profile-pill">
          <div className="user-avatar-initials" suppressHydrationWarning>
            {profile ? `${profile.firstName?.[0] || 'A'}${profile.lastName?.[0] || 'D'}` : 'AD'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.15 }}>
            <span style={{ fontSize: '0.78125rem', fontWeight: 600, color: 'var(--text-main)' }} suppressHydrationWarning>
              {profile ? `${profile.firstName} ${profile.lastName}` : 'Administrator'}
            </span>
            <span style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }} suppressHydrationWarning>
              {profile?.email || 'Operations'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
