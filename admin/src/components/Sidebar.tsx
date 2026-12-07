'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { SafeLink } from './ui/SafeLink';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  ShoppingCart,
  LogOut,
  FileText,
  Activity,
  Settings,
  Tag,
  Megaphone,
  Clapperboard,
  PanelTop,
  SlidersHorizontal,
  LucideIcon,
} from 'lucide-react';
import { apiClient } from '../api';
import { adminLogout, getAdminUser, AdminUser } from '../api/auth';

interface NavSection {
  title?: string;
  items: {
    href: string;
    label: string;
    icon: LucideIcon;
  }[];
}

const navSections: NavSection[] = [
  {
    title: 'Commerce',
    items: [
      { href: '/', label: 'Overview', icon: LayoutDashboard },
      { href: '/orders', label: 'Orders & Shipments', icon: ShoppingCart },
      { href: '/products', label: 'Products & Variants', icon: Package },
      { href: '/categories', label: 'Categories', icon: FolderTree },
    ],
  },
  {
    title: 'Marketing',
    items: [
      { href: '/coupons', label: 'Coupons', icon: Tag },
      { href: '/offers', label: 'Storewide Offers', icon: Megaphone },
    ],
  },
  {
    title: 'Store & Systems',
    items: [
      { href: '/home-banners', label: 'Home Banners', icon: PanelTop },
      { href: '/outfit-finder', label: 'Hero & Outfit Finder', icon: SlidersHorizontal },
      { href: '/reels', label: 'Reels', icon: Clapperboard },
      { href: '/pages', label: 'Pages & Content', icon: FileText },
      { href: '/integrations', label: 'Carrier & Payment APIS', icon: Activity },
      { href: '/settings', label: 'Store Settings', icon: Settings },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [profile, setProfile] = useState<AdminUser | null>(null);

  useEffect(() => {
    if (pathname === '/login') return;

    const cached = getAdminUser();
    if (cached) {
      setProfile(cached);
    }

    const fetchProfile = async () => {
      try {
        const response = await apiClient.get<{ data: AdminUser }>('/admin/me');
        if (response && response.data) {
          setProfile(response.data);
        }
      } catch (err) {
        console.error('Failed to fetch admin profile', err);
      }
    };

    fetchProfile();
  }, [pathname]);

  if (pathname === '/login') {
    return null;
  }

  const handleLogout = async () => {
    await adminLogout();
    router.push('/login');
  };

  return (
    <aside className="sidebar">
      {/* Brand Header */}
      <div style={{ padding: '0.25rem 0.5rem 1.25rem 0.5rem', display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
        <img
          src="/logo-mark.png"
          alt="DClub"
          style={{ height: '24px', width: 'auto', display: 'block' }}
        />
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.4rem' }}>
          <span style={{ fontWeight: 600, fontSize: '0.95rem', letterSpacing: '-0.01em', color: 'var(--text-main)' }}>
            DClub
          </span>
          <span
            style={{
              fontSize: '0.68rem',
              fontWeight: 500,
              padding: '1px 5px',
              backgroundColor: 'var(--surface-raised)',
              border: '1px solid var(--border)',
              borderRadius: '4px',
              color: 'var(--text-secondary)',
            }}
          >
            Ops
          </span>
        </div>
      </div>

      {/* Navigation Sections */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '1.25rem', overflowY: 'auto' }}>
        {navSections.map((section, idx) => (
          <div key={section.title || idx} style={{ display: 'flex', flexDirection: 'column', gap: '0.125rem' }}>
            {section.title && (
              <div
                style={{
                  fontSize: '0.6875rem',
                  fontWeight: 500,
                  color: 'var(--text-muted)',
                  padding: '0 0.75rem 0.35rem 0.75rem',
                  letterSpacing: '0.02em',
                }}
              >
                {section.title}
              </div>
            )}
            <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.125rem' }}>
              {section.items.map((item) => {
                const isActive =
                  pathname === item.href ||
                  (item.href !== '/' && pathname.startsWith(item.href));
                const Icon = item.icon;

                return (
                  <SafeLink
                    key={item.href}
                    href={item.href}
                    className={`nav-item ${isActive ? 'active' : ''}`}
                  >
                    <Icon size={16} strokeWidth={1.5} />
                    <span>{item.label}</span>
                  </SafeLink>
                );
              })}
            </nav>
          </div>
        ))}
      </div>

      {/* User Footer */}
      <div
        style={{
          marginTop: 'auto',
          borderTop: '1px solid var(--border)',
          paddingTop: '0.875rem',
          paddingLeft: '0.25rem',
          paddingRight: '0.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '0.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem', minWidth: 0, flex: 1 }}>
          <div
            style={{
              width: '30px',
              height: '30px',
              borderRadius: '6px',
              backgroundColor: 'var(--primary)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontWeight: 600,
              fontSize: '0.75rem',
              flexShrink: 0,
            }}
          >
            {profile ? `${profile.firstName?.[0] || 'A'}${profile.lastName?.[0] || 'D'}` : 'AD'}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
            <span
              suppressHydrationWarning
              style={{
                fontWeight: 500,
                fontSize: '0.8125rem',
                color: 'var(--text-main)',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
                overflow: 'hidden',
              }}
            >
              {profile ? `${profile.firstName} ${profile.lastName}` : 'Administrator'}
            </span>
            <span
              suppressHydrationWarning
              style={{
                fontSize: '0.6875rem',
                color: 'var(--text-muted)',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
                overflow: 'hidden',
              }}
            >
              {profile ? (profile.email || 'Administrator') : 'Super Admin'}
            </span>
          </div>
        </div>

        <button
          onClick={handleLogout}
          type="button"
          className="btn btn-outline"
          style={{
            padding: '0',
            width: '30px',
            height: '30px',
            borderRadius: '6px',
            flexShrink: 0,
          }}
          title="Log out"
          aria-label="Log out"
        >
          <LogOut size={14} strokeWidth={1.5} />
        </button>
      </div>
    </aside>
  );
}
