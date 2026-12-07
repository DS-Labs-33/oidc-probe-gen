'use client';

import React, { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  User,
  Package,
  Heart,
  MapPin,
  LogOut,
  CheckCircle,
  ArrowRight,
  Loader2,
  Plus,
  Edit2,
  Trash2,
  Home,
  Briefcase,
  Phone,
  X,
  Truck,
  Clock,
  RotateCcw,
  AlertCircle,
  Info,
  CreditCard,
  Wallet,
  Building,
} from 'lucide-react';
import { Skeleton } from '@dclub/ui';
import type { Address, Order } from '@dclub/types';
import { lookupPincode } from '@dclub/utils';
import { useSessionStore, useWishlistStore } from '../../store';
import { ProductCard, ProductCardSkeleton } from '../../components/ProductCard';
import { LogoutConfirmModal } from '../../components/LogoutConfirmModal';
import { AddressModal } from '../../components/AddressModal';
import { OrderAddressModal } from '../../components/OrderAddressModal';
import { orderService } from '../../services';
import { apiClient, apiEndpoints } from '../../api';
import { routes } from '../../routes';
import styles from './page.module.css';

type AccountTab = 'profile' | 'orders' | 'addresses' | 'wishlist';

function AccountPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = useSessionStore();
  const wishlistStore = useWishlistStore();
  const [activeTab, setActiveTab] = useState<AccountTab>('profile');

  // Orders State
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [ordersLoaded, setOrdersLoaded] = useState(false);

  // Form fields
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [isWelcome, setIsWelcome] = useState(false);
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Address Preset State
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);

  // Customer Order Address Edit State
  const [addressEditOrder, setAddressEditOrder] = useState<Order | null>(null);

  // Shipment Tracking State
  const [trackingOrder, setTrackingOrder] = useState<Order | null>(null);
  const [trackingData, setTrackingData] = useState<any | null>(null);
  const [loadingTracking, setLoadingTracking] = useState(false);
  const [trackingError, setTrackingError] = useState<string | null>(null);

  const openTrackingModal = async (order: Order) => {
    setTrackingOrder(order);
    setTrackingData(null);
    setTrackingError(null);
    setLoadingTracking(true);
    try {
      const res: any = await apiClient.get(apiEndpoints.shipping.trackOrder(order.id));
      setTrackingData(res?.data || null);
    } catch (err: any) {
      setTrackingError(err?.message || 'Unable to retrieve tracking information at this moment.');
    } finally {
      setLoadingTracking(false);
    }
  };

  // Return Management State
  const [returnModalOrder, setReturnModalOrder] = useState<Order | null>(null);
  const [returnReason, setReturnReason] = useState<string>('SIZE_FIT_ISSUE');
  const [returnNotes, setReturnNotes] = useState<string>('');
  const [refundPreference, setRefundPreference] = useState<'STORE_CREDIT' | 'UPI' | 'BANK_ACCOUNT'>('STORE_CREDIT');
  const [refundUpiId, setRefundUpiId] = useState<string>('');
  const [refundBankHolder, setRefundBankHolder] = useState<string>('');
  const [refundBankAccount, setRefundBankAccount] = useState<string>('');
  const [refundBankIfsc, setRefundBankIfsc] = useState<string>('');
  const [refundBankName, setRefundBankName] = useState<string>('');
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const [returnSuccess, setReturnSuccess] = useState<string | null>(null);

  const openReturnModal = (order: Order) => {
    setReturnModalOrder(order);
    setReturnReason('SIZE_FIT_ISSUE');
    setReturnNotes('');
    setRefundPreference('STORE_CREDIT');
    setRefundUpiId('');
    setRefundBankHolder(session.user ? `${session.user.firstName || ''} ${session.user.lastName || ''}`.trim() : '');
    setRefundBankAccount('');
    setRefundBankIfsc('');
    setRefundBankName('');
    setReturnError(null);
    setReturnSuccess(null);
  };

  const closeReturnModal = () => {
    if (submittingReturn) return;
    setReturnModalOrder(null);
    setReturnError(null);
    setReturnSuccess(null);
  };

  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!returnModalOrder) return;
    if (returnReason === 'OTHER' && returnNotes.trim().length < 5) {
      setReturnError('Please provide a detailed explanation when choosing "Other".');
      return;
    }

    const isCod = returnModalOrder.paymentMethod === 'COD';
    if (isCod) {
      if (refundPreference === 'UPI') {
        if (!refundUpiId.trim() || !refundUpiId.includes('@')) {
          setReturnError('Please enter a valid UPI ID (e.g. username@upi).');
          return;
        }
      } else if (refundPreference === 'BANK_ACCOUNT') {
        if (!refundBankHolder.trim() || !refundBankAccount.trim() || !refundBankIfsc.trim()) {
          setReturnError('Please enter Account Holder Name, Account Number, and IFSC code.');
          return;
        }
      }
    }

    setSubmittingReturn(true);
    setReturnError(null);
    try {
      const payload: any = {
        reason: returnReason,
        notes: returnNotes.trim() || undefined,
      };

      if (isCod) {
        payload.refundPreference = refundPreference;
        if (refundPreference === 'UPI') {
          payload.refundUpiId = refundUpiId.trim().toLowerCase();
        } else if (refundPreference === 'BANK_ACCOUNT') {
          payload.refundBankDetails = {
            accountHolderName: refundBankHolder.trim(),
            accountNumber: refundBankAccount.trim(),
            ifscCode: refundBankIfsc.trim().toUpperCase(),
            bankName: refundBankName.trim() || undefined,
          };
        }
      } else {
        payload.refundPreference = 'ORIGINAL_SOURCE';
      }

      const updated = await orderService.requestReturn(returnModalOrder.id, payload);
      setReturnSuccess('Return request submitted successfully. Our team will review and schedule reverse pickup.');
      setOrders((prev) => prev.map((o) => (o.id === updated.id ? { ...o, ...updated } : o)));
      setTimeout(() => {
        closeReturnModal();
      }, 1800);
    } catch (err: any) {
      setReturnError(err?.message || 'Failed to submit return request. Please try again.');
    } finally {
      setSubmittingReturn(false);
    }
  };

  const fetchOrders = useCallback(async () => {
    if (!session.user) return;
    setLoadingOrders(true);
    try {
      const data = await orderService.getUserOrders();
      setOrders(data || []);
      setOrdersLoaded(true);
    } catch (err) {
      console.error('Failed to fetch user orders:', err);
    } finally {
      setLoadingOrders(false);
    }
  }, [session.user]);

  useEffect(() => {
    if (activeTab === 'orders' && session.user) {
      void fetchOrders();
    }
  }, [activeTab, session.user, fetchOrders]);

  // Instant tab switching helper with zero RSC flicker
  const switchTab = useCallback((tab: AccountTab) => {
    setActiveTab(tab);
    if (typeof window !== 'undefined') {
      const newUrl = tab === 'profile' ? routes.auth.account : `${routes.auth.account}?tab=${tab}`;
      window.history.replaceState(null, '', newUrl);
    }
  }, []);

  useEffect(() => {
    const syncFromUrl = () => {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'orders' || tab === 'addresses' || tab === 'wishlist' || tab === 'profile') {
        setActiveTab(tab);
      }
    };

    const handleSwitchEvent = (e: Event) => {
      const customEvent = e as CustomEvent<AccountTab>;
      if (['profile', 'orders', 'addresses', 'wishlist'].includes(customEvent.detail)) {
        setActiveTab(customEvent.detail);
      }
    };

    syncFromUrl();
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('dclub:switch-account-tab', handleSwitchEvent);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('dclub:switch-account-tab', handleSwitchEvent);
    };
  }, []);

  useEffect(() => {
    if (session.user) {
      setFirstName(session.user.firstName || '');
      setLastName(session.user.lastName || '');
      setEmail(session.user.email || '');
      setDob(session.user.dob || '');
      if (!session.user.firstName) {
        setIsEditingProfile(true);
      }
    }
  }, [session.user]);

  useEffect(() => {
    if (!successMessage) return;
    const timer = window.setTimeout(() => setSuccessMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [successMessage]);


  useEffect(() => {
    const tabParam = searchParams?.get('tab');
    if (tabParam === 'orders' || tabParam === 'addresses' || tabParam === 'wishlist' || tabParam === 'profile') {
      setActiveTab(tabParam);
    }
  }, [searchParams]);

  useEffect(() => {
    if (searchParams?.get('welcome') === '1' && session.isAuthenticated) {
      setIsWelcome(true);
      setIsEditingProfile(true);
      setActiveTab('profile');
      router.replace(routes.auth.account, { scroll: false });
    }
  }, [searchParams, session.isAuthenticated, router]);

  if (session.isLoading) {
    return (
      <div className={styles.container} aria-hidden="true">
        <div className={styles.header}>
          <Skeleton variant="text" width={180} height={32} />
        </div>

        <div className={styles.mobileHeaderBar}>
          <div className={styles.mobileUserInfo}>
            <Skeleton variant="circular" width={40} height={40} />
            <Skeleton variant="text" width={120} height={18} />
          </div>
        </div>

        <div className={styles.mobileTabBar} style={{ gap: 12, paddingBottom: 10 }}>
          <Skeleton variant="rectangular" width={76} height={28} />
          <Skeleton variant="rectangular" width={76} height={28} />
          <Skeleton variant="rectangular" width={88} height={28} />
        </div>

        <div className={styles.grid}>
          <div className={styles.sidebar}>
            <div className={styles.userCard}>
              <Skeleton variant="circular" width={46} height={46} />
              <div style={{ flex: 1 }}>
                <Skeleton variant="text" width="70%" height={16} style={{ marginBottom: 6 }} />
                <Skeleton variant="text" width="50%" height={12} />
              </div>
            </div>
            <Skeleton variant="rectangular" width="100%" height={180} />
          </div>

          <div className={styles.contentCard} style={{ borderLeft: 'none' }}>
            <Skeleton variant="rectangular" width="100%" height={240} />
          </div>
        </div>
      </div>
    );
  }

  if (!session.isAuthenticated) {
    return (
      <div className={styles.container}>
        <div className={styles.unauthContainer}>
          <div className={styles.unauthIcon}>
            <User size={28} strokeWidth={1.5} />
          </div>
          <h1 className={styles.title}>Account Access</h1>
          <p className={styles.subtitle} style={{ marginBottom: '24px' }}>
            Sign in with your mobile number to view your orders, saved addresses, and manage your profile.
          </p>
          <button
            type="button"
            className={styles.saveButton}
            onClick={() => {
              try { window.sessionStorage?.setItem('post_auth_redirect', routes.auth.account); } catch {}
              router.push(routes.auth.signIn);
            }}
            style={{ padding: '12px 24px', fontSize: '0.95rem' }}
          >
            Login / Register <ArrowRight size={16} strokeWidth={1.5} />
          </button>
        </div>
      </div>
    );
  }

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMessage(null);

    try {
      await session.updateProfile({
        firstName: firstName.trim() || undefined,
        lastName: lastName.trim() || undefined,
        email: email.trim() || undefined,
        dob: dob || undefined,
      });
      setSuccessMessage(isWelcome ? `Welcome, ${firstName.trim() || 'Member'}. Your profile is set up.` : 'Profile details updated.');
      setIsEditingProfile(false);
      setIsWelcome(false);
      setTimeout(() => setSuccessMessage(null), 5000);
    } catch {
      // Error handled by interceptor/alert
    } finally {
      setSaving(false);
    }
  };

  const handleProfileCancel = () => {
    setFirstName(session.user?.firstName || '');
    setLastName(session.user?.lastName || '');
    setEmail(session.user?.email || '');
    setDob(session.user?.dob || '');
    setIsEditingProfile(false);
    setIsWelcome(false);
    setSuccessMessage(null);
  };

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const confirmLogout = async () => {
    setShowLogoutConfirm(false);
    await session.logout();
    router.push(routes.public.home);
  };

  const openAddAddressModal = () => {
    setEditingAddress(null);
    setIsAddressModalOpen(true);
  };

  const openEditAddressModal = (addr: Address) => {
    setEditingAddress(addr);
    setIsAddressModalOpen(true);
  };

  const handleDeleteAddress = async (id: string) => {
    if (window.confirm('Are you sure you want to remove this address preset?')) {
      try {
        await session.deleteAddress(id);
        setSuccessMessage('Address preset removed.');
        setTimeout(() => setSuccessMessage(null), 4000);
      } catch (err: any) {
        alert(err?.message || 'Failed to delete address');
      }
    }
  };

  const handleSetDefault = async (id: string) => {
    try {
      await session.setDefaultAddress(id);
      setSuccessMessage('Default delivery address updated.');
      setTimeout(() => setSuccessMessage(null), 4000);
    } catch (err: any) {
      alert(err?.message || 'Failed to set default address');
    }
  };

  const initials = session.user?.firstName
    ? `${session.user.firstName[0]}${session.user.lastName ? session.user.lastName[0] : ''}`.toUpperCase()
    : 'U';

  const fullName = session.user?.firstName
    ? `${session.user.firstName} ${session.user.lastName || ''}`.trim()
    : 'DClub Member';

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>My Account</h1>
      </div>

      {/* Mobile Top User Identity Bar */}
      <div className={styles.mobileHeaderBar}>
        <div className={styles.mobileUserInfo}>
          <div className={styles.mobileAvatar}>{initials}</div>
          <div>
            <div className={styles.mobileUserName}>{fullName}</div>
            <div className={styles.mobileUserPhone}>{session.user?.phone}</div>
          </div>
        </div>
        <button type="button" className={styles.mobileSignOutBtn} onClick={handleLogout}>
          <LogOut size={14} strokeWidth={1.5} /> Sign Out
        </button>
      </div>

      {/* Mobile Horizontal Segmented Tab Bar */}
      <nav className={styles.mobileTabBar} aria-label="Account navigation">
        <button
          type="button"
          className={`${styles.mobileTabItem} ${activeTab === 'profile' ? styles.mobileTabItemActive : ''}`}
          onClick={() => switchTab('profile')}
        >
          <User size={16} strokeWidth={1.5} />
          <span>Profile</span>
        </button>
        <button
          type="button"
          className={`${styles.mobileTabItem} ${activeTab === 'orders' ? styles.mobileTabItemActive : ''}`}
          onClick={() => switchTab('orders')}
        >
          <Package size={16} strokeWidth={1.5} />
          <span>Orders</span>
        </button>
        <button
          type="button"
          className={`${styles.mobileTabItem} ${activeTab === 'addresses' ? styles.mobileTabItemActive : ''}`}
          onClick={() => switchTab('addresses')}
        >
          <MapPin size={16} strokeWidth={1.5} />
          <span>Addresses</span>
        </button>
        <button
          type="button"
          className={`${styles.mobileTabItem} ${activeTab === 'wishlist' ? styles.mobileTabItemActive : ''}`}
          onClick={() => switchTab('wishlist')}
        >
          <Heart size={16} strokeWidth={1.5} />
          <span>Wishlist{wishlistStore.count > 0 ? ` (${wishlistStore.count})` : ''}</span>
        </button>
      </nav>

      <div className={styles.grid}>
        {/* Desktop Sidebar */}
        <div className={styles.sidebar}>
          <div className={styles.userCard}>
            <div className={styles.avatar}>{initials}</div>
            <div className={styles.userDetails}>
              <div className={styles.userName}>{fullName}</div>
              <div className={styles.userPhone}>{session.user?.phone}</div>
            </div>
          </div>

          <button
            type="button"
            className={`${styles.tabButton} ${activeTab === 'profile' ? styles.activeTabButton : ''}`}
            onClick={() => switchTab('profile')}
          >
            <User size={16} strokeWidth={1.5} /> Profile Information
          </button>

          <button
            type="button"
            className={`${styles.tabButton} ${activeTab === 'orders' ? styles.activeTabButton : ''}`}
            onClick={() => switchTab('orders')}
          >
            <Package size={16} strokeWidth={1.5} /> My Orders
          </button>

          <button
            type="button"
            className={`${styles.tabButton} ${activeTab === 'addresses' ? styles.activeTabButton : ''}`}
            onClick={() => switchTab('addresses')}
          >
            <MapPin size={16} strokeWidth={1.5} /> Saved Addresses
          </button>

          <button
            type="button"
            className={`${styles.tabButton} ${activeTab === 'wishlist' ? styles.activeTabButton : ''}`}
            onClick={() => switchTab('wishlist')}
          >
            <Heart size={16} strokeWidth={1.5} /> Wishlist {wishlistStore.count > 0 ? `(${wishlistStore.count})` : ''}
          </button>

          <button
            type="button"
            className={`${styles.tabButton} ${styles.signOutButton}`}
            onClick={handleLogout}
          >
            <LogOut size={16} strokeWidth={1.5} /> Sign Out
          </button>
        </div>

        {/* Content Area */}
        <div className={styles.contentCard}>
          {activeTab === 'profile' && (
            <div className={styles.profileSection}>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>
                  {isWelcome ? 'Complete Your Profile' : 'Personal Information'}
                </h2>
                {!isEditingProfile && (
                  <div className={styles.cardHeaderActions}>
                    <button
                      type="button"
                      className={styles.editButton}
                      onClick={() => setIsEditingProfile(true)}
                    >
                      <Edit2 size={14} strokeWidth={1.5} /> Edit Profile
                    </button>
                  </div>
                )}
              </div>

              {isWelcome && isEditingProfile && (
                <div className={styles.welcomeBanner}>
                  Welcome to DClub. Fill in your personal details below to complete your profile.
                </div>
              )}

              {successMessage && (
                <div className={styles.successMessage}>
                  <CheckCircle size={16} strokeWidth={1.5} />
                  <span>{successMessage}</span>
                </div>
              )}

              {isEditingProfile ? (
                <form onSubmit={handleProfileSave}>
                  <div className={styles.formGrid}>
                    <div className={styles.formGroup}>
                      <label className={styles.label} htmlFor="account-first-name">First Name *</label>
                      <input
                        id="account-first-name"
                        type="text"
                        className={styles.input}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="e.g. Priya"
                        required
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.label} htmlFor="account-last-name">Last Name (optional)</label>
                      <input
                        id="account-last-name"
                        type="text"
                        className={styles.input}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        placeholder="e.g. Sharma"
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.label} htmlFor="account-phone">Phone Number</label>
                      <input
                        id="account-phone"
                        type="tel"
                        className={styles.input}
                        value={session.user?.phone || ''}
                        disabled
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.label} htmlFor="account-email">Email Address (optional)</label>
                      <input
                        id="account-email"
                        type="email"
                        className={styles.input}
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="priya@example.com"
                      />
                    </div>

                    <div className={styles.formGroup}>
                      <label className={styles.label} htmlFor="account-dob">Date of Birth (optional)</label>
                      <input
                        id="account-dob"
                        type="date"
                        className={styles.input}
                        value={dob}
                        onChange={(e) => setDob(e.target.value)}
                        max={new Date().toISOString().split('T')[0]}
                      />
                    </div>
                  </div>

                  <div className={styles.profileActions}>
                    <button type="submit" className={styles.saveButton} disabled={saving}>
                      {saving ? (
                        <>
                          <Loader2 size={16} className="animate-spin" /> Saving Changes...
                        </>
                      ) : (
                        'Save Changes'
                      )}
                    </button>
                    <button type="button" className={styles.cancelBtn} onClick={handleProfileCancel} disabled={saving}>
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <div className={styles.profileSummaryBox}>
                  <div className={styles.profileGrid}>
                    <div className={styles.profileField}>
                      <div className={styles.fieldLabel}>First Name</div>
                      <div className={styles.fieldValue}>{firstName || '—'}</div>
                    </div>
                    <div className={styles.profileField}>
                      <div className={styles.fieldLabel}>Last Name</div>
                      <div className={styles.fieldValue}>{lastName || '—'}</div>
                    </div>
                    <div className={styles.profileField}>
                      <div className={styles.fieldLabel}>Phone Number</div>
                      <div className={styles.fieldValue}>{session.user?.phone || '—'}</div>
                    </div>
                    <div className={styles.profileField}>
                      <div className={styles.fieldLabel}>Email Address</div>
                      <div className={styles.fieldValue}>{email || '—'}</div>
                    </div>
                    <div className={styles.profileField}>
                      <div className={styles.fieldLabel}>Date of Birth</div>
                      <div className={styles.fieldValue}>{dob ? dob.split('-').reverse().join('-') : '—'}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'orders' && (
            <div>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>
                  My Orders {orders.length > 0 && <span style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)', fontWeight: 400 }}>({orders.length})</span>}
                </h2>
                {ordersLoaded && (
                  <button
                    type="button"
                    onClick={() => void fetchOrders()}
                    disabled={loadingOrders}
                    className={styles.actionBtn}
                  >
                    {loadingOrders ? 'Refreshing...' : 'Refresh'}
                  </button>
                )}
              </div>

              {!ordersLoaded || loadingOrders ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px 0' }}>
                  <Skeleton style={{ height: '120px', width: '100%', borderRadius: '8px' }} />
                  <Skeleton style={{ height: '120px', width: '100%', borderRadius: '8px' }} />
                </div>
              ) : orders.length === 0 ? (
                <div className={styles.emptyState}>
                  <Package size={40} strokeWidth={1.5} className={styles.emptyIcon} />
                  <h3 className={styles.emptyHeading}>No orders placed yet</h3>
                  <p className={styles.emptyText}>
                    Your past and active orders will appear here once you place an order.
                  </p>
                  <Link href={routes.public.shop} className={styles.saveButton}>
                    Browse Shop
                  </Link>
                </div>
              ) : (
                <div className={styles.ordersList}>
                  {orders.map((ord) => {
                    const orderDate = ord.createdAt
                      ? new Date(ord.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
                      : '';
                    const isOrderPaid = ord.paymentStatus === 'PAID';
                    const isOrderPending = ord.paymentStatus === 'PENDING';
                    const isOrderFailed = ord.paymentStatus === 'FAILED';
                    const ordTotal = ord.summary?.total ?? (ord as any).total;
                    const items = ord.items || [];
                    const shipping = ord.shippingAddress as any;

                    const isDelivered = ord.status === 'DELIVERED';
                    const deliveredDateStr = ord.deliveredAt || (ord as any).delivered_at;
                    const deliveryTime = deliveredDateStr ? new Date(deliveredDateStr).getTime() : (isDelivered && ord.updatedAt ? new Date(ord.updatedAt).getTime() : 0);
                    const now = Date.now();
                    const returnWindowMs = 7 * 24 * 60 * 60 * 1000;
                    const daysRemaining = isDelivered && deliveryTime ? Math.max(0, Math.ceil((deliveryTime + returnWindowMs - now) / (1000 * 60 * 60 * 24))) : 0;
                    const isReturnWindowValid = isDelivered && deliveryTime > 0 && (now - deliveryTime) <= returnWindowMs;
                    const isReturn = ord.status.startsWith('RETURN_');
                    const isRefunded = ord.status === 'REFUNDED';
                    const activeRefund = (ord.refunds || []).find((r) => r.state === 'COMPLETED') || (ord.refunds || [])[0];
                    const returnShipment = (ord.shipments || []).find((s: any) => s.isReturn);
                    const hasAwb = Boolean(ord.trackingNumber || (ord as any).awbCode);
                    const canEditAddress = !hasAwb && ord.status !== 'CANCELLED' && ord.status !== 'DELIVERED' && !ord.status.startsWith('RTO_') && !ord.status.startsWith('RETURN_');

                    return (
                      <div key={ord.id} className={styles.orderCard}>
                        <div className={styles.orderCardHeader}>
                          <div className={styles.orderMetaGroup}>
                            <span className={styles.orderNumberText}>{ord.orderNumber || ord.id}</span>
                            {orderDate && <span className={styles.orderDateText}>Placed on {orderDate}</span>}
                          </div>

                          <div className={styles.orderBadges}>
                            {/* Payment Status Badge */}
                            {isOrderPaid && (
                              <span className={`${styles.orderBadge} ${styles.orderBadgeSuccess}`}>Paid</span>
                            )}
                            {isOrderPending && (
                              <span className={`${styles.orderBadge} ${styles.orderBadgePending}`}>Payment Pending</span>
                            )}
                            {isOrderFailed && (
                              <span className={`${styles.orderBadge} ${styles.orderBadgeNeutral}`}>Payment Failed</span>
                            )}

                            {/* Unified Order Status Badge */}
                            <span className={`${styles.orderBadge} ${
                              ord.status === 'DELIVERED' || ord.status === 'RETURN_VERIFIED' || ord.status === 'REFUNDED'
                                ? styles.orderBadgeSuccess
                                : ord.status.startsWith('RETURN_')
                                ? styles.orderBadgeReturnApproved
                                : ord.status === 'CANCELLED' || ord.status === 'RETURN_REJECTED'
                                ? styles.orderBadgeReturnRejected
                                : ord.status.startsWith('RTO_')
                                ? styles.orderBadgeNeutral
                                : styles.orderBadgeDark
                            }`}>
                              {ord.status === 'CONFIRMED' && 'Confirmed'}
                              {ord.status === 'PROCESSING' && 'Processing'}
                              {ord.status === 'PICKUP_SCHEDULED' && 'Pickup Scheduled'}
                              {ord.status === 'PICKED_UP' && 'Picked Up'}
                              {ord.status === 'IN_TRANSIT' && 'In Transit'}
                              {ord.status === 'OUT_FOR_DELIVERY' && 'Out for Delivery'}
                              {ord.status === 'DELIVERED' && 'Delivered'}
                              {ord.status === 'UNDELIVERED' && 'Undelivered'}
                              {ord.status === 'DELAYED' && 'Delayed'}
                              {ord.status === 'RTO_INITIATED' && 'RTO Initiated'}
                              {ord.status === 'RTO_IN_TRANSIT' && 'RTO In Transit'}
                              {ord.status === 'RTO_OUT_FOR_DELIVERY' && 'RTO Out for Delivery'}
                              {ord.status === 'RTO_DELIVERED' && 'Returned to Origin'}
                              {ord.status === 'RETURN_REQUESTED' && 'Return Requested'}
                              {ord.status === 'RETURN_APPROVED' && 'Return Approved'}
                              {ord.status === 'RETURN_PICKUP_SCHEDULED' && 'Reverse Pickup Scheduled'}
                              {ord.status === 'RETURN_PICKED_UP' && 'Return Picked Up'}
                              {ord.status === 'RETURN_IN_TRANSIT' && 'Return In Transit'}
                              {ord.status === 'RETURN_OUT_FOR_DELIVERY' && 'Return Out for Delivery'}
                              {ord.status === 'RETURN_DELIVERED' && 'Return at Dock (Inspecting)'}
                              {ord.status === 'RETURN_VERIFIED' && 'Return Verified (Refunding)'}
                              {ord.status === 'RETURN_REJECTED' && 'Return Rejected'}
                              {ord.status === 'REFUNDED' && 'Refunded'}
                              {ord.status === 'CANCELLED' && 'Cancelled'}
                            </span>
                          </div>
                        </div>

                        {/* Live Shipment Tracking Banner */}
                        {(ord.trackingNumber || (ord as any).awbCode) && (
                          <div className={styles.orderTrackingBanner}>
                            <div className={styles.orderTrackingInfo}>
                              <Truck size={18} className={styles.orderTrackingIcon} />
                              <div>
                                <span className={styles.orderTrackingCarrier}>
                                  {ord.carrier || 'Express Courier'}
                                </span>
                                <span className={styles.orderTrackingAwb}>
                                  AWB: {ord.trackingNumber || (ord as any).awbCode}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              className={styles.orderTrackButton}
                              onClick={() => openTrackingModal(ord)}
                            >
                              Track Shipment
                            </button>
                          </div>
                        )}

                        {/* Reverse Pickup / Return Status Banner */}
                        {(isReturn || isRefunded) && (
                          <div className={styles.orderReturnBanner}>
                            <div className={styles.orderReturnInfo}>
                              <RotateCcw size={18} className={styles.orderReturnIcon} />
                              <div>
                                <span className={styles.orderReturnTitle}>
                                  {ord.status === 'RETURN_REQUESTED' && 'Return Request Under Review'}
                                  {ord.status === 'RETURN_APPROVED' && 'Return Approved — Assigning Courier'}
                                  {ord.status === 'RETURN_PICKUP_SCHEDULED' && `Reverse Pickup Scheduled${returnShipment?.carrier ? ` via ${returnShipment.carrier}` : ''}`}
                                  {ord.status === 'RETURN_PICKED_UP' && `Return Picked Up${returnShipment?.carrier ? ` via ${returnShipment.carrier}` : ''}`}
                                  {ord.status === 'RETURN_IN_TRANSIT' && 'Return Package in Transit to Surat Warehouse'}
                                  {ord.status === 'RETURN_OUT_FOR_DELIVERY' && 'Return Package Out for Warehouse Delivery'}
                                  {ord.status === 'RETURN_DELIVERED' && 'Return Delivered to Warehouse — Quality Inspection Underway'}
                                  {ord.status === 'RETURN_VERIFIED' && 'Return Inspection Passed — Processing Refund'}
                                  {ord.status === 'REFUNDED' && 'Return Complete — Amount Refunded'}
                                  {ord.status === 'RETURN_REJECTED' && 'Return Request Not Approved'}
                                </span>
                                <span className={styles.orderReturnSub}>
                                  Reason: {ord.returnReason === 'SIZE_FIT_ISSUE' ? 'Size / Fit issue' :
                                           ord.returnReason === 'DEFECTIVE_DAMAGED' ? 'Damaged / Defective' :
                                           ord.returnReason === 'WRONG_ITEM' ? 'Wrong Item Received' :
                                           ord.returnReason === 'QUALITY_NOT_AS_EXPECTED' ? 'Quality not as expected' :
                                           ord.returnReason === 'DIFFERENT_FROM_PICTURES' ? 'Different from website' :
                                           ord.returnReason || 'Customer return'}
                                  {ord.returnNotes ? ` • "${ord.returnNotes}"` : ''}
                                  {returnShipment?.awbCode ? ` • Return AWB: ${returnShipment.awbCode}` : ''}
                                </span>

                                {isRefunded && activeRefund && (
                                  <div style={{ marginTop: '8px', padding: '8px 12px', background: 'rgba(37, 88, 59, 0.1)', borderRadius: '6px', border: '1px solid rgba(37, 88, 59, 0.28)', fontSize: '0.8rem', color: 'var(--color-success)' }}>
                                    {activeRefund.couponCode ? (
                                      <>
                                        <strong>Store Credit Coupon:</strong> <span style={{ fontFamily: 'monospace', fontWeight: 700, fontSize: '0.85rem' }}>{activeRefund.couponCode}</span> (Copy & apply at checkout on your next order)
                                      </>
                                    ) : activeRefund.upiId ? (
                                      <>
                                        <strong>Refunded to UPI:</strong> {activeRefund.upiId}{activeRefund.utrNumber ? ` (UTR: ${activeRefund.utrNumber})` : ''}
                                      </>
                                    ) : activeRefund.bankDetails ? (
                                      <>
                                        <strong>Refunded to Bank Account:</strong> {activeRefund.bankDetails.accountHolderName ? `${activeRefund.bankDetails.accountHolderName} • ` : ''}••••{activeRefund.bankDetails.accountNumber ? String(activeRefund.bankDetails.accountNumber).slice(-4) : ''}{activeRefund.utrNumber ? ` (UTR: ${activeRefund.utrNumber})` : ''}
                                      </>
                                    ) : (
                                      <>
                                        <strong>Refund Completed:</strong> Returned back to your original payment source.
                                      </>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Customer Return Request Action (Strict 7-Day Window) */}
                        {isDelivered && !isReturn && !isRefunded && (
                          <div className={styles.orderReturnActionGroup} style={{ marginTop: '0.65rem' }}>
                            {isReturnWindowValid ? (
                              <>
                                <button
                                  type="button"
                                  className={styles.orderReturnButton}
                                  onClick={() => openReturnModal(ord)}
                                >
                                  <RotateCcw size={14} strokeWidth={1.5} /> Request Return
                                </button>
                                <span className={styles.returnDaysRemainingText}>
                                  <Clock size={12} strokeWidth={1.5} /> {daysRemaining} {daysRemaining === 1 ? 'day' : 'days'} left to return
                                </span>
                              </>
                            ) : (
                              <span className={styles.returnExpiredText}>
                                <Info size={13} strokeWidth={1.5} /> 7-day return policy expired
                              </span>
                            )}
                          </div>
                        )}

                        {/* Order Items */}
                        <div className={styles.orderItemsList}>
                          {items.map((item: any, idx: number) => {
                            const variantLabel = [item.selectedColor, item.selectedSize].filter(Boolean).join(' / ');
                            const lineTotal = item.totalPrice || (item.unitPrice ? item.unitPrice * (item.quantity || 1) : 0);

                            return (
                              <div key={item.id || idx} className={styles.orderItemRow}>
                                <div className={styles.orderItemLeft}>
                                  {item.productImage ? (
                                    <img
                                      src={item.productImage}
                                      alt={item.productName || 'Product'}
                                      className={styles.orderItemThumb}
                                    />
                                  ) : (
                                    <div className={styles.orderItemThumbPlaceholder}>
                                      <Package size={20} />
                                    </div>
                                  )}
                                  <div className={styles.orderItemInfo}>
                                    <div className={styles.orderItemName}>{item.productName || 'DClub Classic'}</div>
                                    <div className={styles.orderItemVariant}>
                                      {variantLabel && <span>{variantLabel} • </span>}
                                      <span>Qty: {item.quantity || 1}</span>
                                    </div>
                                  </div>
                                </div>
                                <div className={styles.orderItemPrice}>
                                  ₹{lineTotal}
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        {/* Bill Summary (UI Invoice Breakdown) */}
                        <div className={styles.orderBillBreakdown}>
                          <div className={styles.billHeader}>
                            <span>Bill Details & Receipt</span>
                            <span className={styles.billMethodBadge}>
                              {ord.paymentMethod === 'ONLINE' ? 'PhonePe Prepaid' : 'Cash on Delivery (COD)'}
                            </span>
                          </div>
                          <div className={styles.billRow}>
                            <span>Items Subtotal</span>
                            <span>₹{ord.summary?.subtotal || items.reduce((acc: number, i: any) => acc + (i.unitPrice * (i.quantity || 1)), 0) || ordTotal}</span>
                          </div>
                          {Number(ord.summary?.discount || 0) > 0 && (
                            <div className={`${styles.billRow} ${styles.billDiscountRow}`}>
                              <span>Discount</span>
                              <span>-₹{ord.summary?.discount}</span>
                            </div>
                          )}
                          <div className={styles.billRow}>
                            <span>Delivery Charges</span>
                            <span>
                              {ord.summary?.shipping === 0 ? (
                                <span style={{ color: 'var(--color-success)', fontWeight: 600 }}>FREE</span>
                              ) : (
                                `₹${ord.summary?.shipping ?? 0}`
                              )}
                            </span>
                          </div>
                          <div className={styles.billRow}>
                            <span>Taxes & GST</span>
                            <span style={{ color: 'var(--color-success)', fontWeight: 500 }}>Included</span>
                          </div>
                          <div className={styles.billDivider} />
                          <div className={styles.billTotalRow}>
                            <span>{isOrderPaid ? 'Total Paid' : 'Total Payable'}</span>
                            <span className={styles.billTotalAmount}>₹{ordTotal}</span>
                          </div>
                        </div>

                        {/* Order Footer */}
                        <div className={styles.orderCardFooter}>
                          <div className={styles.orderShippingSummary}>
                            <div className={styles.orderShippingHeader}>
                              <div className={styles.orderShippingLabel}>Delivery Destination:</div>
                              {canEditAddress && (
                                <button
                                  type="button"
                                  className={styles.orderEditAddressBtn}
                                  onClick={() => setAddressEditOrder(ord)}
                                  title="Change delivery address for this order"
                                >
                                  <Edit2 size={12} strokeWidth={1.5} />
                                  <span>Change</span>
                                </button>
                              )}
                            </div>
                            <div>
                              {shipping ? (
                                <>
                                  {shipping.fullName || shipping.firstName} — {shipping.addressLine1 || shipping.line1}
                                  {shipping.addressLine2 || shipping.line2 ? `, ${shipping.addressLine2 || shipping.line2}` : ''}
                                  {shipping.city ? `, ${shipping.city}` : ''}
                                  {shipping.postalCode ? ` - ${shipping.postalCode}` : ''}
                                </>
                              ) : (
                                <span style={{ color: 'var(--color-text-muted)' }}>No address specified</span>
                              )}
                            </div>
                          </div>

                          <div className={styles.orderTotalGroup}>
                            <div className={styles.orderTotalLabel}>
                              {ord.paymentStatus === 'PAID' ? 'Amount Settled' : 'Payable on Delivery'}
                            </div>
                            <div className={styles.orderTotalAmount}>₹{ordTotal}</div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'addresses' && (
            <div>
              <div className={styles.addressHeader}>
                <div>
                  <h2 className={styles.cardTitle}>Saved Addresses</h2>
                  <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: '4px' }}>
                    Manage preset delivery locations with tags and default preferences
                  </p>
                </div>
                <button
                  type="button"
                  className={styles.addAddressBtn}
                  onClick={openAddAddressModal}
                >
                  <Plus size={16} strokeWidth={1.5} /> Add New Address
                </button>
              </div>

              {(!session.user?.addresses || session.user.addresses.length === 0) ? (
                <div className={styles.emptyState}>
                  <MapPin size={40} strokeWidth={1.5} className={styles.emptyIcon} />
                  <h3 className={styles.emptyHeading}>
                    No saved addresses yet
                  </h3>
                  <p className={styles.emptyText} style={{ marginBottom: 0 }}>
                    Add delivery presets with landmarks and phone numbers for faster checkout.
                  </p>
                </div>
              ) : (
                <div className={styles.addressGrid}>
                  {session.user.addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className={`${styles.addressCard} ${addr.isDefault ? styles.addressCardDefault : ''}`}
                    >
                      <div>
                        <div className={styles.badgeRow}>
                          <span className={styles.tagPill}>
                            {addr.tag === 'HOME' && <Home size={11} strokeWidth={1.5} style={{ display: 'inline', marginRight: 4 }} />}
                            {addr.tag === 'WORK' && <Briefcase size={11} strokeWidth={1.5} style={{ display: 'inline', marginRight: 4 }} />}
                            {addr.tag || 'HOME'}
                          </span>
                          {addr.isDefault && (
                            <span className={styles.defaultPill}>
                              <CheckCircle size={12} strokeWidth={1.5} /> Default
                            </span>
                          )}
                        </div>

                        <div className={styles.addressName}>
                          {addr.firstName ? `${addr.firstName} ${addr.lastName || ''}`.trim() : addr.fullName}
                        </div>
                        <div className={styles.addressPhone}>
                          <Phone size={12} strokeWidth={1.5} style={{ display: 'inline', marginRight: 6, verticalAlign: 'middle' }} />
                          +91 {addr.phone}
                          {addr.alternativePhone && ` / +91 ${addr.alternativePhone}`}
                        </div>

                        <div className={styles.addressDetail}>
                          <div>{addr.addressLine1 || addr.line1}</div>
                          {(addr.addressLine2 || addr.line2) && <div>{addr.addressLine2 || addr.line2}</div>}
                          {addr.landmark && (
                            <div style={{ color: 'var(--color-text-secondary)', fontStyle: 'italic', marginTop: 2 }}>
                              Landmark: {addr.landmark}
                            </div>
                          )}
                          <div style={{ fontWeight: 600, marginTop: 4, color: 'var(--color-text-primary)' }}>
                            {addr.city}, {addr.state || addr.region} - {addr.postalCode}
                          </div>
                        </div>
                      </div>

                      <div className={styles.addressCardActions}>
                        <button
                          type="button"
                          className={styles.actionBtn}
                          onClick={() => openEditAddressModal(addr)}
                        >
                          <Edit2 size={14} strokeWidth={1.5} /> Edit
                        </button>
                        <button
                          type="button"
                          className={`${styles.actionBtn} ${styles.deleteBtn}`}
                          onClick={() => handleDeleteAddress(addr.id)}
                        >
                          <Trash2 size={14} strokeWidth={1.5} /> Delete
                        </button>
                        {!addr.isDefault && (
                          <button
                            type="button"
                            className={`${styles.actionBtn} ${styles.defaultBtn}`}
                            onClick={() => handleSetDefault(addr.id)}
                          >
                            Set Default
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'wishlist' && (
            <div>
              <div className={styles.cardHeader}>
                <h2 className={styles.cardTitle}>
                  My Wishlist {wishlistStore.isHydrated && wishlistStore.count > 0 ? `(${wishlistStore.count})` : ''}
                </h2>
              </div>

              {!wishlistStore.isHydrated || (wishlistStore.isLoading && wishlistStore.items.length === 0) ? (
                <div className={styles.wishlistGrid}>
                  {[1, 2, 3, 4].map((i) => (
                    <ProductCardSkeleton key={i} />
                  ))}
                </div>
              ) : wishlistStore.items.length === 0 ? (
                <div className={styles.emptyState}>
                  <Heart size={40} strokeWidth={1.5} className={styles.emptyIcon} />
                  <h3 className={styles.emptyHeading}>Your wishlist is empty</h3>
                  <p className={styles.emptyText}>
                    Save items you want to revisit later.
                  </p>
                  <Link href={routes.public.shop} className={styles.saveButton}>
                    Browse Shop
                  </Link>
                </div>
              ) : (
                <div className={styles.wishlistGrid}>
                  {Array.from(new Map(wishlistStore.items.filter((p) => Boolean(p?.id)).map((p) => [p.id, p])).values()).map((product, idx) => (
                    <ProductCard key={`${product.id}-${idx}`} product={product} />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Add / Edit Address Modal */}
      <AddressModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
        addressToEdit={editingAddress}
        onSuccess={() => {
          setSuccessMessage(editingAddress ? 'Address preset updated.' : 'New address added to your presets.');
          setTimeout(() => setSuccessMessage(null), 4000);
        }}
      />

      {/* Customer Specific Order Delivery Address Modal */}
      <OrderAddressModal
        isOpen={Boolean(addressEditOrder)}
        order={addressEditOrder}
        onClose={() => setAddressEditOrder(null)}
        onSuccess={(updatedOrder) => {
          setOrders((prev) =>
            prev.map((o) => (o.id === updatedOrder.id ? { ...o, ...updatedOrder } : o))
          );
          setAddressEditOrder(null);
          setSuccessMessage('Order delivery address updated.');
          setTimeout(() => setSuccessMessage(null), 4000);
        }}
      />

      <LogoutConfirmModal
        isOpen={showLogoutConfirm}
        onClose={() => setShowLogoutConfirm(false)}
        onConfirm={confirmLogout}
      />

      {/* Shipment Live Tracking Modal */}
      {trackingOrder && (
        <div className={styles.modalOverlay} onClick={() => setTrackingOrder(null)}>
          <div className={styles.trackingModalContent} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <div>
                <h3 className={styles.modalTitle}>Track Shipment</h3>
                <p className={styles.trackingOrderSubtitle}>
                  Order #{trackingOrder.orderNumber || trackingOrder.id}
                </p>
              </div>
              <button
                type="button"
                className={styles.closeIconBtn}
                onClick={() => setTrackingOrder(null)}
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            {loadingTracking ? (
              <div className={styles.trackingLoadingState}>
                <Loader2 size={28} className={styles.spinner} />
                <p>Connecting to courier network...</p>
              </div>
            ) : trackingError ? (
              <div className={styles.trackingErrorState}>
                <p>{trackingError}</p>
                <button
                  type="button"
                  className={styles.retryBtn}
                  onClick={() => openTrackingModal(trackingOrder)}
                >
                  Retry
                </button>
              </div>
            ) : (
              <div className={styles.trackingBody}>
                <div className={styles.trackingOverviewCard}>
                  <div className={styles.trackingStatusRow}>
                    <span className={styles.trackingStatusLabel}>Current Status</span>
                    <span className={styles.trackingStatusBadge}>
                      {trackingData?.currentStatus || trackingOrder.status}
                    </span>
                  </div>
                  <div className={styles.trackingDetailsGrid}>
                    <div>
                      <span className={styles.trackingMetaLabel}>Carrier:</span>
                      <span className={styles.trackingMetaVal}>
                        {trackingData?.carrierName || trackingOrder.carrier || 'Shiprocket Partner'}
                      </span>
                    </div>
                    <div>
                      <span className={styles.trackingMetaLabel}>AWB:</span>
                      <span className={styles.trackingMetaVal}>
                        {trackingData?.awbCode || trackingOrder.trackingNumber || (trackingOrder as any).awbCode}
                      </span>
                    </div>
                    {trackingData?.estimatedDelivery && (
                      <div>
                        <span className={styles.trackingMetaLabel}>Expected Delivery:</span>
                        <span className={styles.trackingMetaVal}>
                          {new Date(trackingData.estimatedDelivery).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <div className={styles.timelineSection}>
                  <h4 className={styles.timelineHeading}>Journey Milestones</h4>
                  {trackingData?.activities && trackingData.activities.length > 0 ? (
                    <div className={styles.timelineList}>
                      {trackingData.activities.map((act: any, idx: number) => (
                        <div key={idx} className={styles.timelineItem}>
                          <div className={styles.timelineDot} />
                          {idx < trackingData.activities.length - 1 && <div className={styles.timelineLine} />}
                          <div className={styles.timelineContent}>
                            <div className={styles.timelineActivity}>{act.activity || act.status}</div>
                            <div className={styles.timelineSub}>
                              {act.location && <span>{act.location} • </span>}
                              <span>{act.date}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className={styles.timelineEmpty}>
                      <Clock size={20} className={styles.timelineEmptyIcon} />
                      <p>
                        {trackingData?.currentStatus === 'DELIVERED' || trackingOrder.status === 'DELIVERED'
                          ? 'Shipment delivered to customer.'
                          : 'Shipment manifest generated. Package is awaiting courier pickup and first transit hub scan.'}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Return Request Modal */}
      {returnModalOrder && (
        <div className={styles.returnModalOverlay} onClick={closeReturnModal}>
          <div className={styles.returnModalDialog} onClick={(e) => e.stopPropagation()}>
            <div className={styles.returnModalHeader}>
              <h3 className={styles.returnModalTitle}>
                Request Return • {returnModalOrder.orderNumber || returnModalOrder.id}
              </h3>
              <button
                type="button"
                className={styles.returnModalCloseBtn}
                onClick={closeReturnModal}
                disabled={submittingReturn}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleReturnSubmit}>
              <div className={styles.returnModalBody}>
                {returnSuccess && (
                  <div className={styles.returnSuccessAlert}>
                    <CheckCircle size={18} />
                    <span>{returnSuccess}</span>
                  </div>
                )}

                {returnError && (
                  <div className={styles.returnErrorAlert}>
                    <AlertCircle size={18} />
                    <span>{returnError}</span>
                  </div>
                )}

                <div className={styles.returnFormGroup}>
                  <label className={styles.returnFormLabel} htmlFor="return-reason-select">
                    Reason for Return *
                  </label>
                  <select
                    id="return-reason-select"
                    className={styles.returnSelect}
                    value={returnReason}
                    onChange={(e) => setReturnReason(e.target.value)}
                    disabled={submittingReturn}
                    required
                  >
                    <option value="SIZE_FIT_ISSUE">Size / Fit issue (Too small or too large)</option>
                    <option value="DEFECTIVE_DAMAGED">Product is damaged or defective</option>
                    <option value="WRONG_ITEM">Received incorrect product, color or size</option>
                    <option value="QUALITY_NOT_AS_EXPECTED">Fabric or quality not as expected</option>
                    <option value="DIFFERENT_FROM_PICTURES">Product looks different from website</option>
                    <option value="OTHER">Other / Custom reason</option>
                  </select>
                </div>

                <div className={styles.returnFormGroup}>
                  <label className={styles.returnFormLabel} htmlFor="return-notes-input">
                    {returnReason === 'OTHER' ? 'Please explain the reason in detail *' : 'Additional comments or feedback (optional)'}
                  </label>
                  <textarea
                    id="return-notes-input"
                    className={styles.returnTextarea}
                    placeholder={returnReason === 'OTHER' ? 'Please describe why you would like to return this item...' : 'Tell us more about the fit, quality, or issue...'}
                    value={returnNotes}
                    onChange={(e) => setReturnNotes(e.target.value)}
                    disabled={submittingReturn}
                    required={returnReason === 'OTHER'}
                  />
                </div>

                {/* Refund Preference Section */}
                <div className={styles.returnFormGroup}>
                  <label className={styles.returnFormLabel}>
                    Refund Payout Method *
                  </label>

                  {returnModalOrder.paymentMethod === 'COD' ? (
                    <div>
                      {(() => {
                        const itemRefundable = Math.max(
                          0,
                          Number(returnModalOrder.summary?.subtotal || 0) - Number(returnModalOrder.summary?.discount || 0)
                        ) || Number(returnModalOrder.summary?.total || 0);
                        return (
                          <>
                            <p style={{ margin: '0 0 0.65rem', fontSize: '0.78rem', color: '#4b5563' }}>
                              This order was paid with <strong>Cash on Delivery</strong>. Please select how you want to receive your refund of <strong>₹{itemRefundable}</strong> once your return is inspected at our warehouse:
                            </p>

                            {/* Option 1: Store Credit Coupon */}
                            <div
                              className={`${styles.prefOptionCard} ${refundPreference === 'STORE_CREDIT' ? styles.prefOptionCardSelected : ''}`}
                              onClick={() => setRefundPreference('STORE_CREDIT')}
                            >
                              <div className={styles.prefOptionHeader}>
                                <input
                                  type="radio"
                                  name="refundPreference"
                                  checked={refundPreference === 'STORE_CREDIT'}
                                  onChange={() => setRefundPreference('STORE_CREDIT')}
                                />
                                <div className={styles.prefOptionTitle}>
                                  <Wallet size={15} /> Store Credit Coupon
                                  <span className={styles.prefBadge}>Recommended • Instant</span>
                                </div>
                              </div>
                              <p className={styles.prefOptionDesc}>
                                Receive an instant store coupon code for ₹{itemRefundable}. Use it on any future purchase with zero bank delay.
                              </p>
                            </div>
                          </>
                        );
                      })()}

                      {/* Option 2: UPI */}
                      <div
                        className={`${styles.prefOptionCard} ${refundPreference === 'UPI' ? styles.prefOptionCardSelected : ''}`}
                        onClick={() => setRefundPreference('UPI')}
                      >
                        <div className={styles.prefOptionHeader}>
                          <input
                            type="radio"
                            name="refundPreference"
                            checked={refundPreference === 'UPI'}
                            onChange={() => setRefundPreference('UPI')}
                          />
                          <div className={styles.prefOptionTitle}>
                            <CreditCard size={15} /> Direct UPI Transfer
                          </div>
                        </div>
                        <p className={styles.prefOptionDesc}>
                          Direct bank transfer to your Google Pay, PhonePe, Paytm, or BHIM UPI ID.
                        </p>

                        {refundPreference === 'UPI' && (
                          <div className={styles.refundInputDetails} onClick={(e) => e.stopPropagation()}>
                            <div>
                              <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--color-text-secondary)', display: 'block', marginBottom: '4px' }}>
                                Enter UPI ID *
                              </label>
                              <input
                                type="text"
                                className={styles.input}
                                placeholder="e.g. mobile@upi or username@okaxis"
                                value={refundUpiId}
                                onChange={(e) => setRefundUpiId(e.target.value)}
                                style={{ height: '38px', fontSize: '0.82rem' }}
                              />
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Option 3: Bank Account */}
                      <div
                        className={`${styles.prefOptionCard} ${refundPreference === 'BANK_ACCOUNT' ? styles.prefOptionCardSelected : ''}`}
                        onClick={() => setRefundPreference('BANK_ACCOUNT')}
                      >
                        <div className={styles.prefOptionHeader}>
                          <input
                            type="radio"
                            name="refundPreference"
                            checked={refundPreference === 'BANK_ACCOUNT'}
                            onChange={() => setRefundPreference('BANK_ACCOUNT')}
                          />
                          <div className={styles.prefOptionTitle}>
                            <Building size={16} strokeWidth={1.5} /> Direct Bank Transfer (NEFT/IMPS)
                          </div>
                        </div>
                        <p className={styles.prefOptionDesc}>
                          Refund will be transferred directly to your bank savings or current account.
                        </p>

                        {refundPreference === 'BANK_ACCOUNT' && (
                          <div className={styles.refundInputDetails} onClick={(e) => e.stopPropagation()}>
                            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                              <div style={{ gridColumn: 'span 2' }}>
                                <label style={{ fontSize: '0.78rem', fontWeight: 500, color: 'var(--color-text-secondary)', display: 'block', marginBottom: '4px' }}>
                                  Account Holder Name *
                                </label>
                                <input
                                  type="text"
                                  className={styles.input}
                                  placeholder="Name as printed on bank passbook"
                                  value={refundBankHolder}
                                  onChange={(e) => setRefundBankHolder(e.target.value)}
                                  style={{ height: '38px', fontSize: '0.82rem' }}
                                />
                              </div>
                              <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '0.25rem' }}>
                                  Account Number *
                                </label>
                                <input
                                  type="text"
                                  className={styles.input}
                                  placeholder="Bank account number"
                                  value={refundBankAccount}
                                  onChange={(e) => setRefundBankAccount(e.target.value)}
                                  style={{ height: '38px', fontSize: '0.82rem' }}
                                />
                              </div>
                              <div>
                                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '0.25rem' }}>
                                  IFSC Code *
                                </label>
                                <input
                                  type="text"
                                  className={styles.input}
                                  placeholder="e.g. HDFC0001234"
                                  value={refundBankIfsc}
                                  onChange={(e) => setRefundBankIfsc(e.target.value.toUpperCase())}
                                  style={{ height: '38px', fontSize: '0.82rem' }}
                                />
                              </div>
                              <div style={{ gridColumn: 'span 2' }}>
                                <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#374151', display: 'block', marginBottom: '0.25rem' }}>
                                  Bank Name (Optional)
                                </label>
                                <input
                                  type="text"
                                  className={styles.input}
                                  placeholder="e.g. HDFC Bank, SBI, ICICI"
                                  value={refundBankName}
                                  onChange={(e) => setRefundBankName(e.target.value)}
                                  style={{ height: '38px', fontSize: '0.82rem' }}
                                />
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div style={{ background: 'rgba(37, 88, 59, 0.1)', border: '1px solid rgba(37, 88, 59, 0.28)', borderRadius: '8px', padding: '14px 16px', fontSize: '0.82rem', color: 'var(--color-success)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 600, marginBottom: '4px' }}>
                        <CheckCircle size={16} strokeWidth={1.5} /> Refund to Original Payment Source
                      </div>
                      <p style={{ margin: 0, color: 'var(--color-success)' }}>
                        Since this order was paid online, your refund of ₹{Math.max(0, Number(returnModalOrder.summary?.subtotal || 0) - Number(returnModalOrder.summary?.discount || 0)) || Number(returnModalOrder.summary?.total || 0)} will be automatically sent back to your original payment account (PhonePe / UPI / Card / Netbanking) once inspected.
                      </p>
                    </div>
                  )}
                </div>

                <div className={styles.returnPolicyNote}>
                  <strong>7-Day Return Policy:</strong> Items must be in original condition with tags and packaging intact. Once approved by our team, a courier reverse pickup will be scheduled at your delivery address.
                </div>
              </div>

              <div className={styles.returnModalFooter}>
                <button
                  type="button"
                  className={styles.returnCancelButton}
                  onClick={closeReturnModal}
                  disabled={submittingReturn}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={styles.returnSubmitButton}
                  disabled={submittingReturn || Boolean(returnSuccess)}
                >
                  {submittingReturn ? (
                    <>
                      <Loader2 size={15} className={styles.spinner} /> Submitting...
                    </>
                  ) : (
                    'Submit Return Request'
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AccountPage() {
  return (
    <Suspense>
      <AccountPageContent />
    </Suspense>
  );
}
