'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { apiClient } from '../api';
import { Spinner, LoadingBlock } from '../components/ui/Spinner';
import {
  Package,
  ShoppingCart,
  RefreshCw,
  Truck,
  CreditCard,
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  ChevronRight,
  Tag,
  ShieldCheck,
  Plus,
  ArrowUpRight,
} from 'lucide-react';

interface OrderItem {
  id: string;
  orderNumber: string;
  customerName?: string;
  status: string;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  paymentMethod: 'ONLINE' | 'COD';
  summary?: {
    total: number;
    subtotal: number;
    shipping: number;
  };
  total?: number;
  items?: any[];
  createdAt: string;
  shippingAddress?: {
    fullName?: string;
    city?: string;
    phone?: string;
  };
}

export default function AdminDashboardPage() {
  const [orders, setOrders] = useState<OrderItem[]>([]);
  const [productCount, setProductCount] = useState<number>(0);
  const [phonePeStatus, setPhonePeStatus] = useState<boolean | null>(null);
  const [shiprocketStatus, setShiprocketStatus] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchDashboardData = useCallback(async () => {
    try {
      const [ordersRes, productsRes, phonepeRes, shiprocketRes] = await Promise.allSettled([
        apiClient.get<{ data: OrderItem[] }>('/admin/orders'),
        apiClient.get<{ data: any[]; meta?: { total?: number }; total?: number }>('/products?limit=1'),
        apiClient.get<{ data: { configured?: boolean } }>('/checkout/phonepe/status'),
        apiClient.get<{ data: { authenticated?: boolean } }>('/shipping/shiprocket/test-connection'),
      ]);

      if (ordersRes.status === 'fulfilled' && ordersRes.value?.data) {
        setOrders(ordersRes.value.data);
      }
      if (productsRes.status === 'fulfilled' && productsRes.value) {
        const prodData = productsRes.value as any;
        setProductCount(prodData.meta?.total ?? prodData.total ?? prodData.data?.length ?? 0);
      }
      if (phonepeRes.status === 'fulfilled' && phonepeRes.value?.data) {
        setPhonePeStatus(Boolean(phonepeRes.value.data.configured));
      }
      if (shiprocketRes.status === 'fulfilled' && shiprocketRes.value?.data) {
        setShiprocketStatus(Boolean(shiprocketRes.value.data.authenticated));
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  const handleRefresh = () => {
    setRefreshing(true);
    fetchDashboardData();
  };

  // Compute key commerce metrics dynamically from verified live orders
  const paidOrders = orders.filter((o) => o.paymentStatus === 'PAID');
  const totalGmv = paidOrders.reduce((sum, o) => sum + (o.summary?.total || o.total || 0), 0);

  const pendingFulfillmentOrders = orders.filter(
    (o) => o.status === 'CONFIRMED' || o.status === 'PROCESSING' || o.status === 'PICKUP_SCHEDULED'
  );
  const pendingFulfillmentCount = pendingFulfillmentOrders.length;

  // True return requests requiring review (only RETURN_REQUESTED, not historical completed/delivered returns)
  const pendingReturnRequests = orders.filter((o) => o.status === 'RETURN_REQUESTED');
  const returnRequestsCount = pendingReturnRequests.length;

  const recentOrders = orders.slice(0, 8);

  const getStatusBadge = (status: string) => {
    if (status === 'DELIVERED') {
      return { label: 'Delivered', style: 'badge-published' };
    }
    if (status === 'CONFIRMED' || status === 'PROCESSING') {
      return {
        label: 'Awaiting dispatch',
        style: '',
        custom: {
          backgroundColor: 'var(--warning-bg)',
          color: 'var(--warning)',
          border: '1px solid var(--warning-border)',
        },
      };
    }
    if (status === 'RETURN_DELIVERED') {
      return { label: 'Return at Dock', style: 'badge-draft' };
    }
    if (status === 'RETURN_VERIFIED') {
      return { label: 'Return Verified', style: 'badge-published' };
    }
    if (status.startsWith('RETURN_') || status === 'CANCELLED') {
      return { label: status.replace(/_/g, ' '), style: 'badge-archived' };
    }
    return { label: status.replace(/_/g, ' '), style: 'badge-draft' };
  };

  const formatAmount = (num: number) => {
    return `₹${Number(num).toLocaleString('en-IN', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    })}`;
  };

  return (
    <div>
      {/* Clean Contextual Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Executive Dashboard</h1>
          <p className="page-subtitle">
            Real-time store telemetry, dispatch queue, and live payment pipelines.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
          <button
            onClick={handleRefresh}
            type="button"
            className="btn btn-secondary"
            disabled={refreshing}
          >
            <RefreshCw
              size={13}
              className={refreshing ? 'animate-spin' : ''}
              strokeWidth={1.5}
            />
            <span>Refresh</span>
          </button>
          <Link href="/products/new" className="btn btn-primary">
            <Plus size={14} strokeWidth={1.5} />
            <span>Add Product</span>
          </Link>
        </div>
      </div>

      <div className="page-container">
        {/* Executive Metric Cards Grid */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: '1rem',
            marginBottom: '1.75rem',
          }}
        >
          {/* Card 1: Settled Revenue */}
          <div className="card" style={{ padding: '1.25rem', marginBottom: 0 }}>
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>Settled GMV</span>
              <CreditCard size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: '1.75rem',
                fontWeight: 600,
                color: 'var(--text-main)',
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
                minHeight: '31px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {loading ? <Spinner size="sm" color="var(--primary)" /> : `₹${Math.round(totalGmv).toLocaleString('en-IN')}`}
            </div>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                marginTop: '0.5rem',
              }}
            >
              {paidOrders.length} verified paid orders
            </div>
          </div>

          {/* Card 2: Pending Dispatch */}
          <Link
            href="/orders?status=CONFIRMED"
            className="card"
            style={{
              padding: '1.25rem',
              marginBottom: 0,
              textDecoration: 'none',
              display: 'block',
              transition: 'border-color 0.15s ease',
            }}
          >
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>Pending Dispatch</span>
              <Truck size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: '1.75rem',
                fontWeight: 600,
                color: pendingFulfillmentCount > 0 ? 'var(--warning)' : 'var(--text-main)',
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
                minHeight: '31px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {loading ? <Spinner size="sm" color="var(--warning)" /> : pendingFulfillmentCount}
            </div>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                marginTop: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <span>Ready for Shiprocket AWB</span>
              <ArrowUpRight size={12} strokeWidth={1.5} />
            </div>
          </Link>

          {/* Card 3: Active Catalog */}
          <Link
            href="/products"
            className="card"
            style={{
              padding: '1.25rem',
              marginBottom: 0,
              textDecoration: 'none',
              display: 'block',
              transition: 'border-color 0.15s ease',
            }}
          >
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>Active Catalog</span>
              <Package size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: '1.75rem',
                fontWeight: 600,
                color: 'var(--text-main)',
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
                minHeight: '31px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {loading ? <Spinner size="sm" color="var(--primary)" /> : productCount}
            </div>
            <div
              style={{
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                marginTop: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.25rem',
              }}
            >
              <span>Live style models</span>
              <ArrowUpRight size={12} strokeWidth={1.5} />
            </div>
          </Link>

          {/* Card 4: Customer Returns (Accurate dynamic count - no false red alert) */}
          <Link
            href="/orders?status=RETURN_REQUESTED"
            className="card"
            style={{
              padding: '1.25rem',
              marginBottom: 0,
              textDecoration: 'none',
              display: 'block',
              transition: 'border-color 0.15s ease',
            }}
          >
            <div
              style={{
                fontSize: '0.75rem',
                fontWeight: 500,
                color: 'var(--text-secondary)',
                marginBottom: '0.5rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>Customer Returns</span>
              <AlertCircle size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: '1.75rem',
                fontWeight: 600,
                color: returnRequestsCount > 0 ? 'var(--danger)' : 'var(--text-main)',
                letterSpacing: '-0.02em',
                lineHeight: 1.1,
                minHeight: '31px',
                display: 'flex',
                alignItems: 'center',
              }}
            >
              {loading ? <Spinner size="sm" color="var(--text-secondary)" /> : returnRequestsCount}
            </div>
            <div
              style={{
                fontSize: '0.75rem',
                marginTop: '0.5rem',
              }}
            >
              {returnRequestsCount === 0 ? (
                <span
                  style={{
                    color: 'var(--success)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.3rem',
                    fontWeight: 500,
                  }}
                >
                  <CheckCircle2 size={13} strokeWidth={1.5} />
                  All requests reviewed
                </span>
              ) : (
                <span style={{ color: 'var(--danger)', fontWeight: 500 }}>
                  {returnRequestsCount} {returnRequestsCount === 1 ? 'request' : 'requests'} need review
                </span>
              )}
            </div>
          </Link>
        </div>

        {/* 2-Column Operational Grid */}
        <div className="dashboard-grid">
          {/* Left Column: Recent Orders Stream */}
          <div>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '0.75rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <h2
                  style={{
                    fontSize: '0.9375rem',
                    fontWeight: 600,
                    margin: 0,
                    color: 'var(--text-main)',
                  }}
                >
                  Live Order Intake
                </h2>
                <span className="badge badge-draft" style={{ fontSize: '0.6875rem' }}>
                  {orders.length} total
                </span>
              </div>
              <Link
                href="/orders"
                style={{
                  fontSize: '0.8125rem',
                  color: 'var(--text-secondary)',
                  textDecoration: 'none',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.2rem',
                  fontWeight: 500,
                }}
              >
                <span>View all orders</span>
                <ChevronRight size={14} strokeWidth={1.5} />
              </Link>
            </div>

            <div className="table-container">
              {loading ? (
                <LoadingBlock text="Loading live order intake..." size="md" minHeight="240px" />
              ) : recentOrders.length === 0 ? (
                <div style={{ padding: '3.5rem 1rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  <ShoppingCart size={32} strokeWidth={1.5} style={{ margin: '0 auto 0.75rem', opacity: 0.3 }} />
                  <p style={{ margin: 0, fontSize: '0.875rem' }}>No orders placed yet.</p>
                </div>
              ) : (
                <table style={{ minWidth: '500px' }}>
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Customer</th>
                      <th>Payment</th>
                      <th>Fulfillment</th>
                      <th style={{ textAlign: 'right' }}>Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentOrders.map((order) => {
                      const badge = getStatusBadge(order.status);
                      const customer = order.shippingAddress?.fullName || 'Direct Customer';
                      const city = order.shippingAddress?.city;
                      const amount = order.summary?.total || order.total || 0;

                      return (
                        <tr key={order.id}>
                          <td>
                            <Link
                              href={`/orders/${order.id}`}
                              style={{
                                color: 'var(--text-main)',
                                textDecoration: 'none',
                                fontWeight: 600,
                              }}
                            >
                              <span className="font-mono" style={{ fontSize: '0.8125rem' }}>
                                #{order.orderNumber || order.id.slice(0, 8).toUpperCase()}
                              </span>
                            </Link>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                              {new Date(order.createdAt).toLocaleDateString('en-IN', {
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 500 }}>{customer}</div>
                            {city && (
                              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                {city}
                              </div>
                            )}
                          </td>
                          <td>
                            <span
                              className={`badge ${
                                order.paymentStatus === 'PAID'
                                  ? 'badge-published'
                                  : order.paymentStatus === 'FAILED'
                                  ? 'badge-archived'
                                  : 'badge-draft'
                              }`}
                            >
                              {order.paymentStatus}
                            </span>
                            <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                              {order.paymentMethod}
                            </div>
                          </td>
                          <td>
                            <span
                              className={`badge ${badge.style}`}
                              style={badge.custom}
                            >
                              {badge.label}
                            </span>
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <span className="tabular-nums" style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                              {formatAmount(amount)}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Right Column: Integration Health & Operations */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            {/* System Health */}
            <div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '0.75rem',
                }}
              >
                <h2
                  style={{
                    fontSize: '0.9375rem',
                    fontWeight: 600,
                    margin: 0,
                    color: 'var(--text-main)',
                  }}
                >
                  Gateway & Carrier Pipelines
                </h2>
                <Link
                  href="/integrations"
                  style={{
                    fontSize: '0.8125rem',
                    color: 'var(--text-secondary)',
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem',
                    fontWeight: 500,
                  }}
                >
                  <span>Test APIs</span>
                  <ExternalLink size={12} strokeWidth={1.5} />
                </Link>
              </div>

              <div className="card" style={{ padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: 0 }}>
                {/* PhonePe Production */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingBottom: '0.75rem',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <CreditCard size={15} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 500 }}>PhonePe Production PG</span>
                  </div>
                  <span
                    className={`badge ${
                      phonePeStatus ? 'badge-published' : 'badge-draft'
                    }`}
                  >
                    {phonePeStatus === null ? 'Checking...' : phonePeStatus ? 'Operational' : 'Unconfigured'}
                  </span>
                </div>

                {/* Shiprocket */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingBottom: '0.75rem',
                    borderBottom: '1px solid var(--border)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Truck size={15} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 500 }}>Shiprocket Dispatch</span>
                  </div>
                  <span
                    className={`badge ${
                      shiprocketStatus ? 'badge-published' : 'badge-draft'
                    }`}
                  >
                    {shiprocketStatus === null ? 'Checking...' : shiprocketStatus ? 'Connected' : 'Token Expired'}
                  </span>
                </div>

                {/* Fast2SMS OTP */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ShieldCheck size={15} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 500 }}>Fast2SMS OTP Service</span>
                  </div>
                  <span className="badge badge-published">
                    Active
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Operations */}
            <div>
              <h2
                style={{
                  fontSize: '0.9375rem',
                  fontWeight: 600,
                  margin: '0 0 0.75rem 0',
                  color: 'var(--text-main)',
                }}
              >
                Quick Operations
              </h2>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                }}
              >
                <Link
                  href="/orders?status=CONFIRMED"
                  className="card"
                  style={{
                    padding: '0.875rem 1rem',
                    marginBottom: 0,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    transition: 'border-color 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ShoppingCart size={15} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-main)' }}>
                      Triage Unfulfilled Orders
                    </span>
                  </div>
                  <ChevronRight size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                </Link>

                <Link
                  href="/offers"
                  className="card"
                  style={{
                    padding: '0.875rem 1rem',
                    marginBottom: 0,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    transition: 'border-color 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <Tag size={15} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-main)' }}>
                      Manage Storewide Discount Banner
                    </span>
                  </div>
                  <ChevronRight size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                </Link>

                <Link
                  href="/settings"
                  className="card"
                  style={{
                    padding: '0.875rem 1rem',
                    marginBottom: 0,
                    textDecoration: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    transition: 'border-color 0.15s ease',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <ShieldCheck size={15} strokeWidth={1.5} style={{ color: 'var(--text-secondary)' }} />
                    <span style={{ fontSize: '0.8125rem', fontWeight: 500, color: 'var(--text-main)' }}>
                      Store Policies & Shipping Rules
                    </span>
                  </div>
                  <ChevronRight size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
