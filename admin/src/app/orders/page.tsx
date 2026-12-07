'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { apiClient } from '../../api';
import { useDialog } from '../../components/ui/DialogContext';
import { formatCurrency } from '@dclub/utils';
import { LoadingBlock } from '../../components/ui/Spinner';
import {
  ShoppingCart,
  Search,
  Package,
  Eye,
  RefreshCw,
  Truck,
  Wallet,
  Copy,
  Check,
  Clock,
  AlertTriangle,
} from 'lucide-react';

interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  productSku?: string;
  variantSku?: string;
  selectedColor?: string;
  selectedSize?: string;
  unitPrice: number;
  quantity: number;
  totalPrice: number;
  productImage?: string;
}

interface Order {
  id: string;
  orderNumber: string;
  userId?: string;
  status: string;
  shipmentStatus?: string;
  paymentStatus: 'PENDING' | 'PAID' | 'FAILED' | 'REFUNDED';
  paymentMethod: 'ONLINE' | 'COD';
  paymentGateway?: string;
  paymentOrderId?: string;
  trackingNumber?: string;
  carrier?: string;
  shiprocketOrderId?: string;
  shiprocketShipmentId?: string;
  awbCode?: string;
  shippingAddress: {
    fullName: string;
    phone: string;
    email?: string;
    addressLine1: string;
    addressLine2?: string;
    city: string;
    state: string;
    postalCode: string;
  };
  summary: {
    subtotal: number;
    discount: number;
    shipping: number;
    total: number;
  };
  items: OrderItem[];
  returnReason?: string;
  returnNotes?: string;
  returnRequestedAt?: string;
  createdAt: string;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [copiedAwb, setCopiedAwb] = useState<string | null>(null);
  const dialog = useDialog();

  // Fetch orders from API
  const fetchOrders = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<{ data: Order[] }>('/admin/orders');
      const data = res?.data || [];
      setOrders(data);
    } catch (err: any) {
      if (err?.message?.includes('401') || err?.status === 401 || err?.statusCode === 401) {
        return;
      }
      console.error('Failed to fetch orders:', err);
      dialog.error({
        title: 'Error Loading Orders',
        message: err?.message || 'Could not fetch orders. Make sure API server is running.',
      });
    } finally {
      setLoading(false);
    }
  }, [dialog]);

  // Fetch Shiprocket wallet balance
  const fetchWallet = useCallback(async () => {
    try {
      const res = await apiClient.get<{ data: { balance: number } }>('/shipping/shiprocket/wallet');
      if (res?.data?.balance !== undefined) {
        setWalletBalance(res.data.balance);
      }
    } catch {
      // Non-blocking
    }
  }, []);

  useEffect(() => {
    fetchOrders();
    fetchWallet();
  }, [fetchOrders, fetchWallet]);

  // Copy AWB code helper
  const copyAwb = (awb: string) => {
    navigator.clipboard.writeText(awb);
    setCopiedAwb(awb);
    setTimeout(() => setCopiedAwb(null), 2000);
  };

  // Tab counts
  const tabCounts = useMemo(() => {
    return {
      ALL: orders.length,
      TO_DISPATCH: orders.filter((o) => !o.awbCode && o.status !== 'CANCELLED').length,
      READY_FOR_PICKUP: orders.filter(
        (o) =>
          Boolean(o.awbCode) &&
          (o.shipmentStatus === 'AWB_ASSIGNED' || o.shipmentStatus === 'PICKUP_SCHEDULED') &&
          !String(o.shipmentStatus || '').startsWith('RTO_')
      ).length,
      IN_TRANSIT: orders.filter(
        (o) =>
          o.shipmentStatus === 'IN_TRANSIT' ||
          o.shipmentStatus === 'OUT_FOR_DELIVERY' ||
          o.status === 'SHIPPED'
      ).length,
      NDR: orders.filter(
        (o) => o.shipmentStatus === 'UNDELIVERED_NDR' || o.status === 'UNDELIVERED'
      ).length,
      DELIVERED: orders.filter(
        (o) => o.shipmentStatus === 'DELIVERED' || o.status === 'DELIVERED'
      ).length,
      RETURNS: orders.filter(
        (o) =>
          o.status?.startsWith('RETURN_') ||
          o.status?.startsWith('RTO_') ||
          String(o.shipmentStatus || '').startsWith('RTO_') ||
          o.status === 'REFUNDED'
      ).length,
      CANCELLED: orders.filter((o) => o.status === 'CANCELLED').length,
    };
  }, [orders]);

  // Filtered orders list
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // Search filter
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const matchesRef = (order.orderNumber || '').toLowerCase().includes(q);
        const matchesName = (order.shippingAddress?.fullName || '').toLowerCase().includes(q);
        const matchesPhone = (order.shippingAddress?.phone || '').toLowerCase().includes(q);
        const matchesAwb = (order.awbCode || order.trackingNumber || '').toLowerCase().includes(q);
        const matchesCarrier = (order.carrier || '').toLowerCase().includes(q);
        if (!matchesRef && !matchesName && !matchesPhone && !matchesAwb && !matchesCarrier) {
          return false;
        }
      }

      // Tab filter
      switch (activeTab) {
        case 'TO_DISPATCH':
          return !order.awbCode && order.status !== 'CANCELLED';
        case 'READY_FOR_PICKUP':
          return (
            Boolean(order.awbCode) &&
            (order.shipmentStatus === 'AWB_ASSIGNED' || order.shipmentStatus === 'PICKUP_SCHEDULED') &&
            !String(order.shipmentStatus || '').startsWith('RTO_')
          );
        case 'IN_TRANSIT':
          return (
            order.shipmentStatus === 'IN_TRANSIT' ||
            order.shipmentStatus === 'OUT_FOR_DELIVERY' ||
            order.status === 'SHIPPED'
          );
        case 'NDR':
          return order.shipmentStatus === 'UNDELIVERED_NDR' || order.status === 'UNDELIVERED';
        case 'DELIVERED':
          return order.shipmentStatus === 'DELIVERED' || order.status === 'DELIVERED';
        case 'RETURNS':
          return (
            order.status?.startsWith('RETURN_') ||
            order.status?.startsWith('RTO_') ||
            String(order.shipmentStatus || '').startsWith('RTO_') ||
            order.status === 'REFUNDED'
          );
        case 'CANCELLED':
          return order.status === 'CANCELLED';
        default:
          return true;
      }
    });
  }, [orders, activeTab, searchQuery]);

  // Commercial status badge helper
  const getCommercialBadge = (status: string) => {
    if (status.startsWith('RETURN_') || status === 'REFUNDED') {
      if (status === 'RETURN_REQUESTED')
        return { label: 'Return Req.', bg: 'var(--warning-bg)', color: 'var(--warning)', border: '1px solid var(--warning-border)' };
      if (status === 'RETURN_APPROVED' || status === 'RETURN_PICKUP_SCHEDULED')
        return { label: 'Return Appr.', bg: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' };
      if (status === 'RETURN_DELIVERED')
        return { label: 'Return at Dock', bg: 'var(--warning-bg)', color: 'var(--warning)', border: '1px solid var(--warning-border)' };
      if (status === 'RETURN_VERIFIED')
        return { label: 'Return Verified', bg: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' };
      if (status === 'REFUNDED')
        return { label: 'Refunded', bg: 'var(--success-bg)', color: 'var(--success)', border: '1px solid var(--success-border)' };
      if (status === 'RETURN_REJECTED')
        return { label: 'Rejected', bg: 'var(--danger-bg)', color: 'var(--danger)', border: '1px solid var(--danger-border)' };
      return { label: status.replace(/_/g, ' '), bg: 'var(--surface-raised)', color: 'var(--text-secondary)', border: '1px solid var(--border)' };
    }
    if (status.startsWith('RTO_'))
      return { label: 'RTO Initiated', bg: 'var(--danger-bg)', color: 'var(--danger)', border: '1px solid var(--danger-border)' };
    if (status === 'DELIVERED')
      return { label: 'Completed', bg: 'var(--success-bg)', color: 'var(--success)', border: '1px solid var(--success-border)' };
    if (status === 'CANCELLED')
      return { label: 'Cancelled', bg: 'var(--danger-bg)', color: 'var(--danger)', border: '1px solid var(--danger-border)' };
    return { label: 'Confirmed', bg: 'var(--success-bg)', color: 'var(--success)', border: '1px solid var(--success-border)' };
  };

  // Logistics status badge helper
  const getLogisticsBadge = (order: Order) => {
    if (order.status === 'CANCELLED') {
      return { label: 'Voided', bg: 'var(--surface-raised)', color: 'var(--text-muted)', border: '1px solid var(--border)' };
    }
    const status = order.shipmentStatus || (order.awbCode ? 'AWB_ASSIGNED' : 'AWB_PENDING');

    if (status.startsWith('RTO_')) {
      return { label: status.replace(/_/g, ' '), bg: 'var(--danger-bg)', color: 'var(--danger)', border: '1px solid var(--danger-border)' };
    }
    if (status === 'UNDELIVERED_NDR' || order.status === 'UNDELIVERED') {
      return { label: 'NDR Action Req.', bg: 'var(--danger-bg)', color: 'var(--danger)', border: '1px solid var(--danger-border)' };
    }
    if (status === 'DELIVERED' || order.status === 'DELIVERED') {
      return { label: 'Delivered', bg: 'var(--success-bg)', color: 'var(--success)', border: '1px solid var(--success-border)' };
    }
    if (status === 'OUT_FOR_DELIVERY') {
      return { label: 'Out for Delivery', bg: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' };
    }
    if (status === 'IN_TRANSIT' || order.status === 'SHIPPED') {
      return { label: 'In Transit', bg: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' };
    }
    if (status === 'PICKUP_SCHEDULED') {
      return { label: 'Pickup Sched.', bg: 'var(--info-bg)', color: 'var(--info)', border: '1px solid var(--info-border)' };
    }
    if (status === 'AWB_ASSIGNED' || order.awbCode) {
      return { label: 'AWB Assigned', bg: 'var(--warning-bg)', color: 'var(--warning)', border: '1px solid var(--warning-border)' };
    }
    return { label: 'Pending AWB', bg: 'var(--warning-bg)', color: 'var(--warning)', border: '1px solid var(--warning-border)' };
  };

  return (
    <div>
      {/* Page Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Orders & Fulfillment</h1>
          <p className="page-subtitle">
            Direct warehouse carrier dispatch, live rate comparison, pickups, and Shiprocket tracking.
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {walletBalance !== null && (
            <div
              style={{
                fontSize: '0.75rem',
                padding: '0.35rem 0.75rem',
                borderRadius: 'var(--radius-sm)',
                background: walletBalance > 500 ? 'var(--success-bg)' : 'var(--warning-bg)',
                color: walletBalance > 500 ? 'var(--success)' : 'var(--warning)',
                border: `1px solid ${walletBalance > 500 ? 'var(--success-border)' : 'var(--warning-border)'}`,
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
                fontWeight: 600,
              }}
              title="Shiprocket Prepaid Shipping Balance"
            >
              <Wallet size={12} strokeWidth={2} />
              <span>Wallet: {formatCurrency(walletBalance, 'INR')}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              fetchOrders();
              fetchWallet();
            }}
            className="btn btn-secondary"
          >
            <RefreshCw size={13} strokeWidth={1.5} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <div className="page-container">
        {/* Filter and Search Bar */}
        <div
          className="card"
          style={{
            padding: '0.875rem 1.25rem',
            marginBottom: '1.25rem',
            display: 'flex',
            gap: '1rem',
            alignItems: 'center',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
          }}
        >
          {/* Status Tabs */}
          <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
            {[
              { id: 'ALL', label: 'All Orders', count: tabCounts.ALL },
              { id: 'TO_DISPATCH', label: 'To Dispatch', count: tabCounts.TO_DISPATCH, highlight: tabCounts.TO_DISPATCH > 0 },
              { id: 'READY_FOR_PICKUP', label: 'Ready for Pickup', count: tabCounts.READY_FOR_PICKUP },
              { id: 'IN_TRANSIT', label: 'In Transit', count: tabCounts.IN_TRANSIT },
              { id: 'NDR', label: 'NDR Alert', count: tabCounts.NDR, alert: tabCounts.NDR > 0 },
              { id: 'DELIVERED', label: 'Delivered', count: tabCounts.DELIVERED },
              { id: 'RETURNS', label: 'Returns & RTO', count: tabCounts.RETURNS },
              { id: 'CANCELLED', label: 'Cancelled', count: tabCounts.CANCELLED },
            ].map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setActiveTab(st.id)}
                className={`btn ${activeTab === st.id ? 'btn-primary' : 'btn-secondary'}`}
                style={{
                  height: '30px',
                  padding: '0 0.65rem',
                  fontSize: '0.72rem',
                  borderRadius: 'var(--radius-sm)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.35rem',
                  position: 'relative',
                }}
              >
                <span>{st.label}</span>
                <span
                  style={{
                    fontSize: '0.65rem',
                    padding: '0.05rem 0.35rem',
                    borderRadius: '9999px',
                    background:
                      activeTab === st.id
                        ? 'rgba(255, 255, 255, 0.2)'
                        : st.alert
                          ? 'var(--danger-bg)'
                          : 'var(--surface-raised)',
                    color:
                      activeTab === st.id
                        ? '#fff'
                        : st.alert
                          ? 'var(--danger)'
                          : 'var(--text-muted)',
                    fontWeight: 700,
                  }}
                >
                  {st.count}
                </span>
              </button>
            ))}
          </div>

          {/* Search Input */}
          <div style={{ position: 'relative', width: '280px' }}>
            <Search
              size={14}
              strokeWidth={1.5}
              style={{
                position: 'absolute',
                left: '0.75rem',
                top: '50%',
                transform: 'translateY(-50%)',
                color: 'var(--text-muted)',
              }}
            />
            <input
              type="text"
              className="form-input"
              placeholder="Search order #, customer, AWB..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{ paddingLeft: '2.25rem', height: '32px', fontSize: '0.8125rem' }}
            />
          </div>
        </div>

        {/* Orders Table */}
        <div className="table-container">
          {loading ? (
            <LoadingBlock text="Loading orders..." size="lg" minHeight="280px" />
          ) : filteredOrders.length === 0 ? (
            <div style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              <ShoppingCart size={36} strokeWidth={1.5} style={{ margin: '0 auto 0.75rem', opacity: 0.3 }} />
              <h3 style={{ margin: 0, fontWeight: 500, fontSize: '0.9375rem', color: 'var(--text-main)' }}>
                No orders match this filter
              </h3>
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem' }}>
                Try selecting a different status tab or clearing your search.
              </p>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Order reference</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Payment</th>
                    <th>Order Status</th>
                    <th>Logistics Status</th>
                    <th>Carrier / AWB</th>
                    <th>Total</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map((order) => {
                    const comBadge = getCommercialBadge(order.status);
                    const logBadge = getLogisticsBadge(order);
                    const isPaid = order.paymentStatus === 'PAID';
                    const isCod = order.paymentMethod === 'COD';

                    return (
                      <tr key={order.id}>
                        {/* Reference */}
                        <td style={{ fontWeight: 500 }}>
                          <Link
                            href={`/orders/${order.id}`}
                            style={{ color: 'var(--text-main)', textDecoration: 'none' }}
                          >
                            <span className="font-mono" style={{ fontSize: '0.8125rem', fontWeight: 600 }}>
                              #{order.orderNumber || order.id.slice(0, 8).toUpperCase()}
                            </span>
                          </Link>
                          <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
                            {order.items?.reduce((acc, i) => acc + i.quantity, 0) || order.items?.length || 1} items
                          </div>
                        </td>

                        {/* Date */}
                        <td className="tabular-nums" style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap', fontSize: '0.75rem' }}>
                          {new Date(order.createdAt).toLocaleDateString('en-IN', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>

                        {/* Customer */}
                        <td>
                          <div style={{ fontWeight: 500, fontSize: '0.8125rem' }}>
                            {order.shippingAddress?.fullName || 'Customer'}
                          </div>
                          <div className="tabular-nums" style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {order.shippingAddress?.city}, {order.shippingAddress?.postalCode}
                          </div>
                        </td>

                        {/* Payment */}
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                            <span
                              className={`badge ${
                                isPaid ? 'badge-published' : isCod ? 'badge-draft' : 'badge-archived'
                              }`}
                            >
                              {isPaid ? 'PAID' : isCod ? 'COD' : 'UNPAID'}
                            </span>
                            <span style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
                              {isCod ? 'Cash on Delivery' : 'PhonePe PG'}
                            </span>
                          </div>
                        </td>

                        {/* Commercial Status */}
                        <td>
                          <span
                            className="badge"
                            style={{
                              backgroundColor: comBadge.bg,
                              color: comBadge.color,
                              border: comBadge.border,
                            }}
                          >
                            {comBadge.label}
                          </span>
                        </td>

                        {/* Logistics Lifecycle Status */}
                        <td>
                          <span
                            className="badge"
                            style={{
                              backgroundColor: logBadge.bg,
                              color: logBadge.color,
                              border: logBadge.border,
                            }}
                          >
                            {logBadge.label}
                          </span>
                        </td>

                        {/* Carrier & AWB */}
                        <td>
                          {order.awbCode || order.trackingNumber ? (
                            <div>
                              <div style={{ fontWeight: 500, fontSize: '0.75rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                                <Truck size={12} style={{ color: 'var(--primary)' }} />
                                <span>{order.carrier || 'Courier Partner'}</span>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.1rem' }}>
                                <span
                                  className="font-mono tabular-nums"
                                  style={{
                                    fontSize: '0.7rem',
                                    color: 'var(--text-muted)',
                                  }}
                                >
                                  {order.awbCode || order.trackingNumber}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => copyAwb(order.awbCode || order.trackingNumber || '')}
                                  style={{
                                    background: 'transparent',
                                    border: 'none',
                                    cursor: 'pointer',
                                    padding: '0 2px',
                                    color: 'var(--text-muted)',
                                    display: 'inline-flex',
                                  }}
                                  title="Copy AWB Number"
                                >
                                  {copiedAwb === (order.awbCode || order.trackingNumber) ? (
                                    <Check size={10} style={{ color: 'var(--success)' }} />
                                  ) : (
                                    <Copy size={10} />
                                  )}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                              Pending Dispatch
                            </span>
                          )}
                        </td>

                        {/* Total */}
                        <td className="tabular-nums" style={{ fontWeight: 600, fontSize: '0.8125rem' }}>
                          {formatCurrency(order.summary?.total || 0, 'INR')}
                        </td>

                        {/* Actions */}
                        <td style={{ textAlign: 'right' }}>
                          <div style={{ display: 'flex', gap: '0.375rem', justifyContent: 'flex-end' }}>
                            {!order.awbCode && order.status !== 'CANCELLED' ? (
                              <Link
                                href={`/orders/${order.id}`}
                                className="btn btn-primary"
                                style={{
                                  fontSize: '0.72rem',
                                  height: '26px',
                                  padding: '0 0.55rem',
                                  borderRadius: 'var(--radius-sm)',
                                }}
                              >
                                <Package size={11} strokeWidth={1.5} />
                                <span>Ship / Fulfill</span>
                              </Link>
                            ) : (
                              <Link
                                href={`/orders/${order.id}`}
                                className="btn btn-secondary"
                                style={{
                                  fontSize: '0.72rem',
                                  height: '26px',
                                  padding: '0 0.55rem',
                                  borderRadius: 'var(--radius-sm)',
                                }}
                              >
                                <Eye size={11} strokeWidth={1.5} />
                                <span>Manage</span>
                              </Link>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
