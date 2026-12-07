"use client";

import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api';
import { useDialog } from '../../components/ui/DialogContext';
import { LoadingBlock } from '../../components/ui/Spinner';
import {
  Tag,
  Plus,
  Search,
  Calendar,
  Percent,
  IndianRupee,
  Truck,
  CheckCircle2,
  XCircle,
  Trash2,
  Edit2,
  Users,
  AlertCircle,
  X
} from 'lucide-react';

interface CouponItem {
  id: string;
  code: string;
  type: 'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING';
  value: number;
  min_order_value: number;
  max_discount_amount: number | null;
  usage_limit: number | null;
  used_count: number;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  is_storewide_auto_apply: boolean;
  user_id?: string | null;
  target_customer_email?: string | null;
  target_customer_phone?: string | null;
  created_at: string;
}

export default function CouponsManagementPage() {
  const dialog = useDialog();
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponItem | null>(null);
  const [saving, setSaving] = useState(false);

  // Form State
  const [formCode, setFormCode] = useState('');
  const [formType, setFormType] = useState<'PERCENTAGE' | 'FIXED_AMOUNT' | 'FREE_SHIPPING'>('PERCENTAGE');
  const [formValue, setFormValue] = useState<number | ''>(10);
  const [formMinOrder, setFormMinOrder] = useState<number | ''>(499);
  const [formMaxDiscount, setFormMaxDiscount] = useState<number | ''>('');
  const [formUsageLimit, setFormUsageLimit] = useState<number | ''>('');
  const [formStartDate, setFormStartDate] = useState('');
  const [formEndDate, setFormEndDate] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [formCustomerIdentifier, setFormCustomerIdentifier] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const fetchCoupons = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<{ data: CouponItem[] }>('/admin/coupons');
      if (res?.data) {
        setCoupons(res.data);
      }
    } catch (err) {
      console.error('Failed to load coupons', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCoupons();
  }, []);

  const openCreateModal = () => {
    setEditingCoupon(null);
    setFormCode('');
    setFormType('PERCENTAGE');
    setFormValue(10);
    setFormMinOrder(499);
    setFormMaxDiscount('');
    setFormUsageLimit('');
    setFormStartDate('');
    setFormEndDate('');
    setFormIsActive(true);
    setFormCustomerIdentifier('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (coupon: CouponItem) => {
    setEditingCoupon(coupon);
    setFormCode(coupon.code);
    setFormType(coupon.type);
    setFormValue(Number(coupon.value));
    setFormMinOrder(coupon.min_order_value != null ? Number(coupon.min_order_value) : '');
    setFormMaxDiscount(coupon.max_discount_amount != null ? Number(coupon.max_discount_amount) : '');
    setFormUsageLimit(coupon.usage_limit != null ? Number(coupon.usage_limit) : '');
    setFormStartDate(coupon.start_date ? coupon.start_date.slice(0, 10) : '');
    setFormEndDate(coupon.end_date ? coupon.end_date.slice(0, 10) : '');
    setFormIsActive(Boolean(coupon.is_active));
    setFormCustomerIdentifier(coupon.target_customer_email || coupon.target_customer_phone || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingCoupon(null);
    setFormError(null);
  };

  const handleSaveCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const cleanCode = formCode.trim().toUpperCase();
    if (!cleanCode) {
      setFormError('Coupon code is required.');
      return;
    }

    const finalValue = formType === 'FREE_SHIPPING' ? (Number(formValue) || 99) : Number(formValue);
    if (!Number.isFinite(finalValue) || finalValue <= 0) {
      setFormError('Please enter a valid positive discount value.');
      return;
    }

    if (formType === 'PERCENTAGE' && finalValue > 100) {
      setFormError('Percentage discount cannot exceed 100%.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        code: cleanCode,
        type: formType,
        value: finalValue,
        min_order_value: formMinOrder === '' ? 0 : Number(formMinOrder),
        max_discount_amount: formMaxDiscount === '' ? null : Number(formMaxDiscount),
        usage_limit: formUsageLimit === '' ? null : Number(formUsageLimit),
        start_date: formStartDate ? new Date(`${formStartDate}T00:00:00Z`).toISOString() : null,
        end_date: formEndDate ? new Date(`${formEndDate}T23:59:59Z`).toISOString() : null,
        is_active: formIsActive,
        customer_identifier: formCustomerIdentifier.trim() || undefined,
      };

      if (editingCoupon) {
        await apiClient.put(`/admin/coupons/${editingCoupon.id}`, payload);
        dialog.success({
          title: 'Coupon Updated',
          message: `Coupon "${cleanCode}" has been updated successfully.`,
        });
      } else {
        await apiClient.post('/admin/coupons', payload);
        dialog.success({
          title: 'Coupon Created',
          message: `Coupon "${cleanCode}" has been created and is now active.`,
        });
      }

      closeModal();
      await fetchCoupons();
    } catch (err: any) {
      setFormError(err.message || 'Failed to save coupon.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (coupon: CouponItem) => {
    try {
      const nextStatus = !coupon.is_active;
      await apiClient.put(`/admin/coupons/${coupon.id}`, { is_active: nextStatus });
      setCoupons((prev) =>
        prev.map((c) => (c.id === coupon.id ? { ...c, is_active: nextStatus } : c))
      );
    } catch (err: any) {
      dialog.error({
        title: 'Error',
        message: err.message || 'Failed to update coupon status.',
      });
    }
  };

  const handleDelete = (coupon: CouponItem) => {
    dialog.confirm({
      title: 'Delete Coupon',
      message: `Are you sure you want to delete coupon "${coupon.code}"? This action cannot be undone.`,
      confirmText: 'Delete',
      cancelText: 'Cancel',
      onConfirm: async () => {
        try {
          await apiClient.delete(`/admin/coupons/${coupon.id}`);
          setCoupons((prev) => prev.filter((c) => c.id !== coupon.id));
          dialog.success({
            title: 'Coupon Deleted',
            message: `Coupon "${coupon.code}" has been removed.`,
          });
        } catch (err: any) {
          dialog.error({
            title: 'Error',
            message: err.message || 'Failed to delete coupon.',
          });
        }
      },
    });
  };

  const customerCoupons = coupons.filter((coupon) => !coupon.is_storewide_auto_apply);
  const filteredCoupons = customerCoupons.filter((c) =>
    c.code.toLowerCase().includes(search.toLowerCase().trim())
  );

  const totalCoupons = customerCoupons.length;
  const activeCoupons = customerCoupons.filter((c) => c.is_active).length;
  const totalRedemptions = customerCoupons.reduce((acc, c) => acc + (Number(c.used_count) || 0), 0);

  return (
    <div>
      {/* Top Header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">Coupons & Promo Codes</h1>
          <p className="page-subtitle">
            Configure checkout discount codes, minimum basket thresholds, and redemption limits.
          </p>
        </div>
        <button
          onClick={openCreateModal}
          className="btn btn-primary"
        >
          <Plus size={14} strokeWidth={1.5} />
          <span>Create Coupon</span>
        </button>
      </div>

      <div className="page-container">
        {/* KPI Cards */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
          <div className="card" style={{ padding: '1.25rem', marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)', fontSize: '0.75rem', fontWeight: 500 }}>
              <span>Total Coupons</span>
              <Tag size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.5rem', fontWeight: 600, marginTop: '0.35rem', color: 'var(--text-main)' }}>
              {totalCoupons}
            </div>
          </div>

          <div className="card" style={{ padding: '1.25rem', marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)', fontSize: '0.75rem', fontWeight: 500 }}>
              <span>Active Coupons</span>
              <CheckCircle2 size={14} strokeWidth={1.5} style={{ color: 'var(--success)' }} />
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.5rem', fontWeight: 600, marginTop: '0.35rem', color: 'var(--success)' }}>
              {activeCoupons}
            </div>
          </div>

          <div className="card" style={{ padding: '1.25rem', marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'var(--text-secondary)', fontSize: '0.75rem', fontWeight: 500 }}>
              <span>Total Redemptions</span>
              <Users size={14} strokeWidth={1.5} style={{ color: 'var(--text-muted)' }} />
            </div>
            <div className="tabular-nums" style={{ fontSize: '1.5rem', fontWeight: 600, marginTop: '0.35rem', color: 'var(--text-main)' }}>
              {totalRedemptions}
            </div>
          </div>
        </div>

        {/* Search Bar & Table */}
        <div className="table-container">
          <div style={{ padding: '0.75rem 1.25rem', borderBottom: '1px solid var(--border)', display: 'flex', gap: '1rem', alignItems: 'center' }}>
            <div style={{ position: 'relative', flex: 1, maxWidth: '360px' }}>
              <Search size={14} strokeWidth={1.5} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder="Search coupon code..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="form-input"
                style={{ paddingLeft: '2rem', height: '32px', fontSize: '0.8125rem' }}
              />
            </div>
          </div>

        {/* Coupons Table */}
        {loading ? (
          <LoadingBlock text="Loading promotional coupons..." size="lg" minHeight="280px" />
        ) : filteredCoupons.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            <Tag size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
            <p style={{ margin: 0, fontWeight: 500 }}>No coupons found.</p>
            <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>Click &quot;Create New Coupon&quot; to launch a new promotional code.</p>
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.875rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)', background: 'rgba(0,0,0,0.02)', color: 'var(--text-muted)' }}>
                  <th style={{ padding: '0.85rem 1.25rem', fontWeight: 600 }}>Code</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: 600 }}>Discount</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: 600 }}>Eligibility Criteria</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: 600 }}>Usage</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: 600 }}>Validity Window</th>
                  <th style={{ padding: '0.85rem 1rem', fontWeight: 600 }}>Status</th>
                  <th style={{ padding: '0.85rem 1.25rem', fontWeight: 600, textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCoupons.map((coupon) => {
                  const now = new Date();
                  const isExpired = coupon.end_date && new Date(coupon.end_date) < now;
                  const isFuture = coupon.start_date && new Date(coupon.start_date) > now;

                  return (
                    <tr key={coupon.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '1rem 1.25rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                          <span style={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            fontSize: '0.95rem',
                            letterSpacing: '0.05em',
                            background: 'rgba(0,0,0,0.06)',
                            padding: '4px 8px',
                            borderRadius: '4px',
                            color: 'var(--foreground)',
                          }}>
                            {coupon.code}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '1rem 1rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontWeight: 600, color: 'var(--foreground)' }}>
                          {coupon.type === 'PERCENTAGE' && <Percent size={14} style={{ color: '#0284c7' }} />}
                          {coupon.type === 'FIXED_AMOUNT' && <IndianRupee size={14} style={{ color: '#16a34a' }} />}
                          {coupon.type === 'FREE_SHIPPING' && <Truck size={14} style={{ color: '#9333ea' }} />}
                          <span>
                            {coupon.type === 'PERCENTAGE' && `${coupon.value}% OFF`}
                            {coupon.type === 'FIXED_AMOUNT' && `₹${coupon.value} OFF`}
                            {coupon.type === 'FREE_SHIPPING' && `Free Shipping`}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '1rem 1rem' }}>
                        <div style={{ fontSize: '0.825rem', color: 'var(--foreground)' }}>
                          <div>Min Order: <strong>{Number(coupon.min_order_value) > 0 ? `₹${coupon.min_order_value}` : 'No Minimum'}</strong></div>
                          {coupon.max_discount_amount && (
                            <div style={{ color: 'var(--text-muted)' }}>Cap: Max ₹{coupon.max_discount_amount}</div>
                          )}
                          {coupon.target_customer_email || coupon.target_customer_phone ? (
                            <div style={{ color: '#0284c7', fontWeight: 600, marginTop: '3px', fontSize: '0.78rem' }}>
                              👤 VIP: {coupon.target_customer_email || coupon.target_customer_phone}
                            </div>
                          ) : (
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '2px' }}>Audience: Public</div>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '1rem 1rem' }}>
                        <div style={{ fontSize: '0.825rem' }}>
                          <span style={{ fontWeight: 600 }}>{coupon.used_count}</span>
                          <span style={{ color: 'var(--text-muted)' }}>
                            {coupon.usage_limit ? ` / ${coupon.usage_limit} limit` : ' (Unlimited)'}
                          </span>
                        </div>
                      </td>

                      <td style={{ padding: '1rem 1rem' }}>
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          {isExpired ? (
                            <span style={{ color: '#dc2626', fontWeight: 600 }}>Expired</span>
                          ) : isFuture ? (
                            <span style={{ color: '#d97706', fontWeight: 600 }}>Starts {new Date(coupon.start_date!).toLocaleDateString('en-IN')}</span>
                          ) : coupon.end_date ? (
                            <span>Until {new Date(coupon.end_date).toLocaleDateString('en-IN')}</span>
                          ) : (
                            <span>Always Active</span>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '1rem 1rem' }}>
                        <button
                          type="button"
                          onClick={() => handleToggleActive(coupon)}
                          style={{
                            background: coupon.is_active ? '#dcfce7' : '#f3f4f6',
                            color: coupon.is_active ? '#15803d' : '#6b7280',
                            border: 'none',
                            borderRadius: '20px',
                            padding: '4px 10px',
                            fontSize: '0.75rem',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          {coupon.is_active ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          {coupon.is_active ? 'Active' : 'Disabled'}
                        </button>
                      </td>

                      <td style={{ padding: '1rem 1.25rem', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.5rem' }}>
                          <button
                            type="button"
                            onClick={() => openEditModal(coupon)}
                            title="Edit Coupon"
                            style={{
                              background: 'none',
                              border: '1px solid var(--border)',
                              borderRadius: '6px',
                              padding: '6px',
                              cursor: 'pointer',
                              color: 'var(--foreground)',
                            }}
                          >
                            <Edit2 size={14} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(coupon)}
                            title="Delete Coupon"
                            style={{
                              background: 'none',
                              border: '1px solid #fee2e2',
                              borderRadius: '6px',
                              padding: '6px',
                              cursor: 'pointer',
                              color: '#dc2626',
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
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

      {/* Create / Edit Modal */}
      {isModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(0,0,0,0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
          padding: '1rem',
        }}>
          <div style={{
            background: 'var(--surface)',
            borderRadius: '12px',
            width: '100%',
            maxWidth: '560px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            overflow: 'hidden',
          }}>
            <div style={{
              padding: '1.25rem 1.5rem',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--foreground)' }}>
                {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : 'Create New Promotional Coupon'}
              </h2>
              <button
                type="button"
                onClick={closeModal}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveCoupon} style={{ padding: '1.5rem' }}>
              {formError && (
                <div style={{
                  padding: '0.75rem',
                  borderRadius: '6px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '0.85rem',
                  marginBottom: '1rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                }}>
                  <AlertCircle size={16} />
                  <span>{formError}</span>
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Coupon Code *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. WELCOME10, DIWALI20"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                    disabled={Boolean(editingCoupon)}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      fontFamily: 'monospace',
                      fontWeight: 700,
                      background: editingCoupon ? 'rgba(0,0,0,0.04)' : 'var(--background)',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Discount Type *
                  </label>
                  <select
                    value={formType}
                    onChange={(e) => setFormType(e.target.value as any)}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      background: 'var(--background)',
                    }}
                  >
                    <option value="PERCENTAGE">Percentage (%) Discount</option>
                    <option value="FIXED_AMOUNT">Fixed Amount (₹) Off</option>
                    <option value="FREE_SHIPPING">Free Shipping (₹99 Off)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    {formType === 'PERCENTAGE'
                      ? 'Discount Percentage (%) *'
                      : formType === 'FIXED_AMOUNT'
                      ? 'Discount Amount (₹) *'
                      : 'Delivery Fee Discount (₹) *'}
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    max={formType === 'PERCENTAGE' ? 100 : undefined}
                    placeholder={formType === 'FREE_SHIPPING' ? '99' : 'e.g. 10 or 100'}
                    value={formType === 'FREE_SHIPPING' ? 99 : formValue}
                    disabled={formType === 'FREE_SHIPPING'}
                    onChange={(e) => setFormValue(e.target.value ? Number(e.target.value) : '')}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      background: formType === 'FREE_SHIPPING' ? 'rgba(0,0,0,0.04)' : 'var(--background)',
                    }}
                  />
                  {formType === 'FREE_SHIPPING' && (
                    <span style={{ fontSize: '0.75rem', color: '#16a34a', display: 'block', marginTop: '0.25rem' }}>
                      Standard shipping charge (₹99) is fully waived.
                    </span>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Minimum Order Value (₹)
                  </label>
                  <input
                    type="number"
                    min={0}
                    placeholder="e.g. 499 (0 for no min)"
                    value={formMinOrder}
                    onChange={(e) => setFormMinOrder(e.target.value ? Number(e.target.value) : '')}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      background: 'var(--background)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Max Discount Cap (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="e.g. 250 (Optional cap)"
                    value={formMaxDiscount}
                    onChange={(e) => setFormMaxDiscount(e.target.value ? Number(e.target.value) : '')}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      background: 'var(--background)',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Usage Limit (Redemptions)
                  </label>
                  <input
                    type="number"
                    min={1}
                    placeholder="e.g. 1000 (Empty = Unlimited)"
                    value={formUsageLimit}
                    onChange={(e) => setFormUsageLimit(e.target.value ? Number(e.target.value) : '')}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      background: 'var(--background)',
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.25rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    Start Date (Festival launch)
                  </label>
                  <input
                    type="date"
                    value={formStartDate}
                    onChange={(e) => setFormStartDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      background: 'var(--background)',
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                    End Date (Campaign expiry)
                  </label>
                  <input
                    type="date"
                    value={formEndDate}
                    onChange={(e) => setFormEndDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '0.5rem 0.75rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border)',
                      background: 'var(--background)',
                    }}
                  />
                </div>
              </div>

              <div style={{ marginBottom: '1.25rem' }}>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 600, marginBottom: '0.35rem' }}>
                  Target Customer (Optional - Email or Phone)
                </label>
                <input
                  type="text"
                  placeholder="Leave empty for public coupon (all users), or enter customer email/phone"
                  value={formCustomerIdentifier}
                  onChange={(e) => setFormCustomerIdentifier(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '0.5rem 0.75rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    background: 'var(--background)',
                    fontSize: '0.85rem',
                  }}
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.25rem' }}>
                  Restricts this promo code exclusively to a single customer account (e.g. VIP rewards or compensatory credit).
                </span>
              </div>

              <div style={{ marginBottom: '1.5rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="checkbox"
                  id="formIsActive"
                  checked={formIsActive}
                  onChange={(e) => setFormIsActive(e.target.checked)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                />
                <label htmlFor="formIsActive" style={{ fontSize: '0.875rem', fontWeight: 500, cursor: 'pointer' }}>
                  Enable this coupon immediately (Active)
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', borderTop: '1px solid var(--border)', paddingTop: '1.25rem' }}>
                <button
                  type="button"
                  onClick={closeModal}
                  style={{
                    padding: '0.6rem 1.25rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border)',
                    background: 'transparent',
                    color: 'var(--foreground)',
                    cursor: 'pointer',
                    fontSize: '0.875rem',
                    fontWeight: 500,
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  style={{
                    padding: '0.6rem 1.5rem',
                    borderRadius: '6px',
                    border: 'none',
                    background: 'var(--primary)',
                    color: '#fff',
                    cursor: 'pointer',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                  }}
                >
                  {saving ? 'Saving...' : editingCoupon ? 'Update Coupon' : 'Create Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
