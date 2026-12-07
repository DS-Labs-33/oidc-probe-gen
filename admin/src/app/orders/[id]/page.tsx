'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { apiClient } from '../../../api';
import { useDialog } from '../../../components/ui/DialogContext';
import { formatCurrency } from '@dclub/utils';
import { LoadingBlock } from '../../../components/ui/Spinner';
import ShiprocketFulfillmentPanel from './ShiprocketFulfillmentPanel';
import {
  ArrowLeft,
  CheckCircle2,
  RotateCcw,
  ShieldCheck,
  Ticket,
  Copy,
  Check,
  Banknote,
  Clock,
  XCircle,
  ExternalLink,
} from 'lucide-react';

export default function OrderDetailsPage() {
  const params = useParams();
  const orderId = params.id as string;
  const dialog = useDialog();

  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [refunds, setRefunds] = useState<import('../../../types').PaymentRefund[]>([]);
  const [refundAmount, setRefundAmount] = useState('');
  const [refundRequestId, setRefundRequestId] = useState('');
  const [refundBusy, setRefundBusy] = useState(false);
  const [refundNotice, setRefundNotice] = useState('');

  const [showCouponModal, setShowCouponModal] = useState(false);
  const [couponAmount, setCouponAmount] = useState('');
  const [includeShippingCoupon, setIncludeShippingCoupon] = useState(false);
  const [couponValidityDays, setCouponValidityDays] = useState(90);
  const [customCouponCode, setCustomCouponCode] = useState('');
  const [couponMinOrder, setCouponMinOrder] = useState('0');
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  const [showManualRefundModal, setShowManualRefundModal] = useState(false);
  const [manualRefundAmount, setManualRefundAmount] = useState('');
  const [includeShippingManual, setIncludeShippingManual] = useState(false);
  const [includeShippingPhonePe, setIncludeShippingPhonePe] = useState(false);
  const [manualRefundType, setManualRefundType] = useState<'UPI_MANUAL' | 'BANK_MANUAL'>('UPI_MANUAL');
  const [manualUtr, setManualUtr] = useState('');
  const [manualNotes, setManualNotes] = useState('');
  const [recordingManualRefund, setRecordingManualRefund] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [processingReturn, setProcessingReturn] = useState(false);
  const [rejectReasonInput, setRejectReasonInput] = useState('');
  const [showRejectForm, setShowRejectForm] = useState(false);

  const [verifyingReturn, setVerifyingReturn] = useState(false);
  const [verifyNotes, setVerifyNotes] = useState('');
  const [showWarehouseRejectModal, setShowWarehouseRejectModal] = useState(false);
  const [warehouseRejectReason, setWarehouseRejectReason] = useState('');

  const dialogRef = useRef(dialog);
  dialogRef.current = dialog;

  const fetchOrder = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<{ data: any }>(`/admin/orders/${orderId}`);
      if (res?.data) {
        setOrder(res.data);
        try {
          const refundResponse = await apiClient.get<{ data: typeof refunds }>(`/checkout/refunds/${orderId}`);
          setRefunds(refundResponse.data || []);
        } catch (refundError) {
          console.warn('Failed to load refund history:', refundError);
          setRefunds([]);
        }
      }
    } catch (err: any) {
      if (err?.message?.includes('401') || err?.status === 401 || err?.statusCode === 401) {
        return;
      }
      console.error('Failed to load order:', err);
      const is404 = err?.status === 404 || err?.statusCode === 404 || err?.message?.includes('404');
      dialogRef.current.error({
        title: is404 ? 'Order Not Found' : 'Error Loading Order',
        message: err?.message || 'Could not fetch order details.',
      });
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    fetchOrder();
  }, [fetchOrder]);

  const handleUpdateStatus = async (newStatus: string) => {
    try {
      setUpdating(true);
      await apiClient.put(`/admin/orders/${orderId}/status`, {
        status: newStatus,
      });
      dialog.success({
        title: 'Status Updated',
        message: `Order status changed to ${newStatus}.`,
      });
      await fetchOrder();
    } catch (err: any) {
      dialog.error({
        title: 'Update Failed',
        message: err?.message || 'Failed to update order status.',
      });
    } finally {
      setUpdating(false);
    }
  };

  const handleApproveReturn = async () => {
    dialog.confirm({
      title: 'Approve Return & Create Reverse Pickup',
      message: 'This will create a reverse pickup order in Shiprocket and assign a courier to collect the package from the customer. Proceed?',
      confirmText: 'Yes, Approve & Book Pickup',
      onConfirm: async () => {
        try {
          setProcessingReturn(true);
          await apiClient.post(`/admin/orders/${orderId}/return/approve`);
          dialog.success({
            title: 'Return Approved',
            message: 'Reverse pickup order successfully created in Shiprocket.',
          });
          await fetchOrder();
        } catch (err: any) {
          dialog.error({
            title: 'Approval Failed',
            message: err?.message || 'Could not create reverse pickup in Shiprocket.',
          });
        } finally {
          setProcessingReturn(false);
        }
      },
    });
  };

  const handleRejectReturn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReasonInput.trim()) {
      dialog.error({
        title: 'Rejection Reason Required',
        message: 'Please enter a reason for rejecting the return request.',
      });
      return;
    }
    try {
      setProcessingReturn(true);
      await apiClient.post(`/admin/orders/${orderId}/return/reject`, {
        reason: rejectReasonInput.trim(),
      });
      dialog.success({
        title: 'Return Rejected',
        message: 'The return request has been rejected.',
      });
      setShowRejectForm(false);
      setRejectReasonInput('');
      await fetchOrder();
    } catch (err: any) {
      dialog.error({
        title: 'Rejection Failed',
        message: err?.message || 'Could not reject return request.',
      });
    } finally {
      setProcessingReturn(false);
    }
  };

  const handleVerifyReturn = async (conditionStatus: 'ACCEPTED' | 'REJECTED') => {
    if (conditionStatus === 'REJECTED' && !warehouseRejectReason.trim()) {
      dialog.error({
        title: 'Rejection Reason Required',
        message: 'Please provide a reason for rejecting the return inspection.',
      });
      return;
    }

    try {
      setVerifyingReturn(true);
      await apiClient.post(`/admin/orders/${orderId}/return/verify`, {
        conditionStatus,
        verificationNotes: verifyNotes.trim() || undefined,
        rejectionReason: warehouseRejectReason.trim() || undefined,
      });

      dialog.success({
        title: conditionStatus === 'ACCEPTED' ? 'Return Verified & Accepted' : 'Return Rejected',
        message: conditionStatus === 'ACCEPTED'
          ? 'Physical inspection passed. Order is now verified and eligible for refund.'
          : 'Return was rejected. Pending refunds have been cancelled.',
      });
      setShowWarehouseRejectModal(false);
      setVerifyNotes('');
      setWarehouseRejectReason('');
      await fetchOrder();
    } catch (err: any) {
      dialog.error({
        title: 'Verification Failed',
        message: err?.message || 'Failed to update return verification state.',
      });
    } finally {
      setVerifyingReturn(false);
    }
  };

  const handleRefreshRefund = async (merchantRefundId: string) => {
    try {
      const response = await apiClient.post<{ data: typeof refunds[number] }>(
        `/checkout/refunds/${orderId}/${encodeURIComponent(merchantRefundId)}/refresh`,
        {}
      );
      setRefunds((current) => current.map((refund) => refund.merchantRefundId === merchantRefundId ? response.data : refund));
      setRefundNotice(`Refund status: ${response.data.state}.`);
      await fetchOrder();
    } catch (err: any) {
      setRefundNotice(err?.message || 'Could not refresh this refund status.');
    }
  };

  const handleRequestRefund = (explicitShipping?: number, explicitItem?: number, explicitAmount?: number) => {
    const amount = explicitAmount !== undefined ? explicitAmount : Number(refundAmount);
    const amountPaise = Math.round(amount * 100);
    if (!Number.isFinite(amount) || amount <= 0 || Math.abs(amount * 100 - amountPaise) >= 1e-7 || amountPaise > remainingRefundablePaise) {
      dialog.error({
        title: 'Invalid Refund Amount',
        message: `Please enter a valid amount up to the refundable balance of ${formatCurrency(remainingRefundablePaise / 100, 'INR')}.`,
      });
      setRefundNotice('Enter an amount up to the remaining refundable balance, with at most two decimals.');
      return;
    }
    const shippingFee = Number(order?.summary?.shipping || 0);
    const itemRefundable = Math.max(0, Number(order?.summary?.subtotal || 0) - Number(order?.summary?.discount || 0));
    const shippingRefundAmount = explicitShipping !== undefined ? explicitShipping : (includeShippingPhonePe ? Math.min(shippingFee, Math.max(0, amount - itemRefundable) > 0 ? (amount - itemRefundable) : shippingFee) : 0);
    const itemRefundAmount = explicitItem !== undefined ? explicitItem : Math.max(0, amount - shippingRefundAmount);

    dialog.confirm({
      title: 'Confirm PhonePe Refund',
      message: `Issue a ${formatCurrency(amount, 'INR')} refund to the customer’s original payment method? This action sends a real refund request to PhonePe.`,
      confirmText: 'Issue refund',
      onConfirm: async () => {
        const idempotencyKey = refundRequestId || crypto.randomUUID();
        setRefundRequestId(idempotencyKey);
        setRefundBusy(true);
        setRefundNotice('');
        try {
          const response = await apiClient.post<{ data: typeof refunds[number] }>(`/checkout/refunds/${orderId}`, {
            amount,
            itemRefundAmount,
            shippingRefundAmount,
            idempotencyKey,
          });
          setRefunds((current) => [response.data, ...current.filter((refund) => refund.id !== response.data.id)]);
          setRefundRequestId('');
          setRefundAmount('');
          setRefundNotice(`Refund ${response.data.state.toLowerCase()}. Refresh its status if it remains pending.`);
          dialog.success({
            title: 'PhonePe Refund Submitted',
            message: `Refund of ${formatCurrency(amount, 'INR')} is ${response.data.state.toLowerCase()}.`,
          });
          await fetchOrder();
        } catch (err: any) {
          dialog.error({
            title: 'Refund Request Failed',
            message: err?.message || 'Refund submission failed or outcome is uncertain.',
          });
          setRefundNotice(err?.message || 'Refund outcome is uncertain. Refresh the refund before retrying.');
          await fetchOrder();
        } finally {
          setRefundBusy(false);
        }
      },
    });
  };

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleIssueStoreCredit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(couponAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      dialog.error({ title: 'Invalid Amount', message: 'Please enter a valid refund amount.' });
      return;
    }
    const shippingFee = Number(order?.summary?.shipping || 0);
    const itemRefundable = Math.max(0, Number(order?.summary?.subtotal || 0) - Number(order?.summary?.discount || 0));
    const shippingRefundAmount = includeShippingCoupon ? Math.min(shippingFee, Math.max(0, amount - itemRefundable) > 0 ? (amount - itemRefundable) : shippingFee) : 0;
    const itemRefundAmount = Math.max(0, amount - shippingRefundAmount);

    try {
      setCreatingCoupon(true);
      const res = await apiClient.post<{ data: { refund: any; coupon: any } }>(
        `/checkout/refunds/${orderId}/store-credit`,
        {
          amount,
          itemRefundAmount,
          shippingRefundAmount,
          validityDays: couponValidityDays,
          customCouponCode: customCouponCode.trim() || undefined,
          minOrderValue: Number(couponMinOrder) || 0,
        }
      );
      dialog.success({
        title: 'Store Credit Coupon Issued',
        message: `Successfully created coupon ${res.data?.coupon?.code} for ₹${amount}. Return marked REFUNDED.`,
      });
      setShowCouponModal(false);
      await fetchOrder();
    } catch (err: any) {
      dialog.error({
        title: 'Coupon Generation Failed',
        message: err?.message || 'Could not issue store credit coupon.',
      });
    } finally {
      setCreatingCoupon(false);
    }
  };

  const handleRecordManualRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(manualRefundAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      dialog.error({ title: 'Invalid Amount', message: 'Please enter a valid refund amount.' });
      return;
    }
    if (!manualUtr.trim()) {
      dialog.error({ title: 'UTR Required', message: 'Please enter the transaction reference / UTR number.' });
      return;
    }
    const shippingFee = Number(order?.summary?.shipping || 0);
    const itemRefundable = Math.max(0, Number(order?.summary?.subtotal || 0) - Number(order?.summary?.discount || 0));
    const shippingRefundAmount = includeShippingManual ? Math.min(shippingFee, Math.max(0, amount - itemRefundable) > 0 ? (amount - itemRefundable) : shippingFee) : 0;
    const itemRefundAmount = Math.max(0, amount - shippingRefundAmount);

    try {
      setRecordingManualRefund(true);
      await apiClient.post(`/checkout/refunds/${orderId}/cod-manual`, {
        amount,
        itemRefundAmount,
        shippingRefundAmount,
        refundType: manualRefundType,
        utrNumber: manualUtr.trim(),
        notes: manualNotes.trim() || undefined,
      });
      dialog.success({
        title: 'Payout Recorded',
        message: `Direct payout of ₹${amount} recorded (UTR: ${manualUtr.trim()}). Return marked REFUNDED.`,
      });
      setShowManualRefundModal(false);
      await fetchOrder();
    } catch (err: any) {
      dialog.error({
        title: 'Recording Failed',
        message: err?.message || 'Could not record manual refund.',
      });
    } finally {
      setRecordingManualRefund(false);
    }
  };

  if (loading) {
    return (
      <LoadingBlock text="Loading order details..." size="xl" minHeight="50vh" />
    );
  }

  if (!order) {
    return (
      <div style={{ padding: '3rem', textAlign: 'center' }}>
        <h2>Order Not Found</h2>
        <Link href="/orders" className="btn btn-secondary" style={{ marginTop: '1rem', display: 'inline-block' }}>
          Back to Orders
        </Link>
      </div>
    );
  }

  const isPaid = order.paymentStatus === 'PAID';
  const isCod = order.paymentMethod === 'COD';
  const isRefunded = order.paymentStatus === 'REFUNDED';
  const pendingRefund = refunds.find((r) => r.state === 'PENDING');
  const reservedPaise = refunds
    .filter((refund) => refund.state !== 'FAILED')
    .reduce((total, refund) => total + refund.amountPaise, 0);
  const remainingRefundablePaise = Math.max(
    0,
    Math.round(Number(order.summary?.total || 0) * 100) - (
      pendingRefund ? Math.max(0, reservedPaise - pendingRefund.amountPaise) : reservedPaise
    )
  );

  // Status badge styling helper
  const getStatusBadge = (status: string) => {
    if (status === 'DELIVERED' || status === 'RETURN_VERIFIED' || status === 'REFUNDED') {
      return {
        label: status === 'RETURN_VERIFIED' ? 'Return Verified' : status.replace(/_/g, ' '),
        bg: 'var(--success-bg)',
        color: 'var(--success)',
        border: 'var(--success-border)',
      };
    }
    if (status === 'RETURN_DELIVERED') {
      return {
        label: 'Return Delivered (Inspection Pending)',
        bg: 'var(--warning-bg)',
        color: 'var(--warning)',
        border: 'var(--warning-border)',
      };
    }
    if (status.startsWith('RETURN_') || status.startsWith('RTO_') || status === 'UNDELIVERED') {
      return {
        label: status.replace(/_/g, ' '),
        bg: 'var(--warning-bg)',
        color: 'var(--warning)',
        border: 'var(--warning-border)',
      };
    }
    if (status === 'CANCELLED' || status === 'RETURN_REJECTED') {
      return {
        label: status.replace(/_/g, ' '),
        bg: 'var(--danger-bg)',
        color: 'var(--danger)',
        border: 'var(--danger-border)',
      };
    }
    if (status === 'SHIPPED' || status === 'IN_TRANSIT' || status === 'OUT_FOR_DELIVERY') {
      return {
        label: status.replace(/_/g, ' '),
        bg: 'var(--info-bg)',
        color: 'var(--info)',
        border: 'var(--info-border)',
      };
    }
    return {
      label: status.replace(/_/g, ' '),
      bg: 'var(--surface-raised)',
      color: 'var(--text-secondary)',
      border: 'var(--border-strong)',
    };
  };

  const statusBadge = getStatusBadge(order.status);

  return (
    <div style={{ maxWidth: '1440px', margin: '0 auto', paddingBottom: '3rem' }}>
      {/* Header bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          padding: '1.25rem 0',
          borderBottom: '1px solid var(--border)',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <Link
            href="/orders"
            className="icon-action-btn"
            title="Back to orders list"
          >
            <ArrowLeft size={16} />
          </Link>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
              <h1 style={{ fontSize: '1.25rem', fontWeight: 600, margin: 0, letterSpacing: '-0.02em', color: 'var(--text-main)' }}>
                {order.orderNumber || `Order #${order.id.slice(0, 8)}`}
              </h1>
              <span
                style={{
                  display: 'inline-block',
                  fontSize: '0.6875rem',
                  fontWeight: 600,
                  padding: '0.15rem 0.5rem',
                  borderRadius: 'var(--radius-xs)',
                  background: statusBadge.bg,
                  color: statusBadge.color,
                  border: `1px solid ${statusBadge.border}`,
                  letterSpacing: '0.02em',
                }}
              >
                {statusBadge.label}
              </span>
              {order.awbCode && (
                <span
                  style={{
                    fontSize: '0.6875rem',
                    color: 'var(--text-muted)',
                    backgroundColor: 'var(--surface-raised)',
                    padding: '0.15rem 0.45rem',
                    borderRadius: 'var(--radius-xs)',
                    border: '1px solid var(--border)',
                  }}
                >
                  Carrier Dispatched
                </span>
              )}
            </div>
            <p className="tabular-nums" style={{ margin: '0.2rem 0 0 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Placed on {new Date(order.createdAt).toLocaleDateString('en-IN', {
                month: 'short',
                day: 'numeric',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })}
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          {order.status === 'PENDING' && (
            <button
              type="button"
              className="btn btn-primary"
              disabled={updating}
              onClick={() => handleUpdateStatus('CONFIRMED')}
            >
              {updating ? 'Updating...' : 'Confirm Order'}
            </button>
          )}

          {(order.status === 'PENDING' || order.status === 'CONFIRMED') && !order.awbCode && (
            <button
              type="button"
              className="btn btn-secondary"
              style={{ color: 'var(--danger)' }}
              disabled={updating}
              onClick={() => {
                dialog.confirm({
                  title: 'Cancel Order',
                  message: 'Are you sure you want to cancel this order? This action cannot be undone.',
                  confirmText: 'Yes, Cancel Order',
                  onConfirm: () => handleUpdateStatus('CANCELLED'),
                });
              }}
            >
              Cancel Order
            </button>
          )}
        </div>
      </div>

      {/* Main Grid: 2-column Atelier Layout */}
      <div className="dashboard-grid">
        {/* Left Column: Items, Receipt & Logistics Tracking */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Order Items & Receipt Card */}
          <div className="card" style={{ padding: '1.25rem', marginBottom: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, margin: 0, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
                Items Ordered ({order.items?.length || 0})
              </h2>
              <span className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Currency: {order.summary?.currency || 'INR'}
              </span>
            </div>

            {/* Product items list */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.875rem' }}>
              {order.items?.map((item: any) => (
                <div
                  key={item.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    paddingBottom: '0.875rem',
                    borderBottom: '1px solid var(--border)',
                    gap: '1rem',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.875rem', minWidth: 0 }}>
                    <div
                      style={{
                        width: '52px',
                        height: '52px',
                        borderRadius: 'var(--radius-sm)',
                        overflow: 'hidden',
                        background: 'var(--surface-raised)',
                        border: '1px solid var(--border)',
                        flexShrink: 0,
                      }}
                    >
                      {item.productImage ? (
                        <img
                          src={item.productImage}
                          alt={item.productName}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div
                          style={{
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.6875rem',
                            color: 'var(--text-muted)',
                          }}
                        >
                          Item
                        </div>
                      )}
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 500,
                          fontSize: '0.875rem',
                          color: 'var(--text-main)',
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {item.productName}
                      </div>
                      <div className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                        {item.selectedSize && `Size: ${item.selectedSize}`}
                        {item.selectedColor && ` · Color: ${item.selectedColor}`}
                        {item.productSku && ` · SKU: ${item.productSku}`}
                      </div>
                      <div className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                        {formatCurrency(item.unitPrice, 'INR')} × {item.quantity}
                      </div>
                    </div>
                  </div>

                  <div className="tabular-nums font-mono" style={{ fontWeight: 600, fontSize: '0.9375rem', color: 'var(--text-main)', flexShrink: 0 }}>
                    {formatCurrency(item.totalPrice || item.unitPrice * item.quantity, 'INR')}
                  </div>
                </div>
              ))}
            </div>

            {/* Financial Summary */}
            <div style={{ marginTop: '1rem', paddingTop: '0.875rem', borderTop: '1px solid var(--border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.45rem', fontSize: '0.8125rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Bag Subtotal</span>
                <span className="tabular-nums">{formatCurrency(order.summary?.subtotal || 0, 'INR')}</span>
              </div>
              {order.summary?.discount > 0 && (
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    marginBottom: '0.45rem',
                    color: 'var(--success)',
                    fontSize: '0.8125rem',
                  }}
                >
                  <span>Discount</span>
                  <span className="tabular-nums">-{formatCurrency(order.summary.discount, 'INR')}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.45rem', fontSize: '0.8125rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Customer Delivery Fee</span>
                <span className="tabular-nums">
                  {order.summary?.shipping === 0
                    ? 'Free'
                    : formatCurrency(order.summary?.shipping || 0, 'INR')}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.45rem', fontSize: '0.8125rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Taxes & GST</span>
                <span style={{ color: 'var(--text-muted)' }}>Included</span>
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  paddingTop: '0.625rem',
                  borderTop: '1px solid var(--border)',
                  fontWeight: 600,
                  fontSize: '1rem',
                  color: 'var(--text-main)',
                }}
              >
                <span>Grand Total Paid</span>
                <span className="tabular-nums font-mono">{formatCurrency(order.summary?.total || 0, 'INR')}</span>
              </div>

              {/* Merchant Margin & Logistics Settlement */}
              <div
                style={{
                  marginTop: '0.875rem',
                  padding: '0.75rem 0.875rem',
                  background: 'var(--surface-subtle)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                  <span>Shiprocket logistics cost</span>
                  <span className="tabular-nums">
                    {Number(order.payments?.[0]?.shippingCostCourier || 0) > 0
                      ? `-${formatCurrency(Number(order.payments?.[0]?.shippingCostCourier), 'INR')}`
                      : order.awbCode
                        ? 'Account billed'
                        : 'Awaiting dispatch'}
                  </span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem', fontWeight: 600, color: 'var(--text-main)', paddingTop: '0.35rem', borderTop: '1px solid var(--border)' }}>
                  <span>Net store revenue</span>
                  <span className="tabular-nums font-mono">
                    {formatCurrency(
                      Math.max(0, (order.summary?.total || 0) - Number(order.payments?.[0]?.shippingCostCourier || 0)),
                      'INR'
                    )}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Shiprocket Logistics & Fulfillment Hub */}
          <ShiprocketFulfillmentPanel order={order} onOrderUpdated={fetchOrder} />

          {/* Return to Origin (RTO) Card */}
          {(() => {
            const isRto = order.status.startsWith('RTO_');
            if (!isRto) return null;

            const isRtoDelivered = order.status === 'RTO_DELIVERED';
            const isPhonePePaid = order.paymentGateway === 'PHONEPE' && isPaid && remainingRefundablePaise > 0;
            const itemRefundable = Math.max(0, Number(order?.summary?.subtotal || 0) - Number(order?.summary?.discount || 0));
            const shippingFee = Number(order?.summary?.shipping || 0);

            return (
              <div className="card" style={{ padding: '1.25rem', marginBottom: 0, borderLeft: '3px solid var(--warning)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <RotateCcw size={16} style={{ color: 'var(--warning)' }} />
                    <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                      Return to Origin (RTO)
                    </h2>
                  </div>
                  <span
                    style={{
                      padding: '0.2rem 0.5rem',
                      borderRadius: 'var(--radius-xs)',
                      fontSize: '0.6875rem',
                      fontWeight: 600,
                      backgroundColor: 'var(--warning-bg)',
                      color: 'var(--warning)',
                      border: '1px solid var(--warning-border)',
                    }}
                  >
                    {order.status.replace(/_/g, ' ')}
                  </span>
                </div>

                <p style={{ fontSize: '0.8125rem', color: 'var(--text-secondary)', margin: '0 0 0.875rem', lineHeight: 1.45 }}>
                  {isRtoDelivered ? (
                    <>
                      <strong>Package Returned to Warehouse:</strong> The delivery courier could not reach the customer and the parcel has been returned to your origin dock. Items were restocked into inventory.
                    </>
                  ) : (
                    <>
                      <strong>Return Journey in Progress:</strong> Delivery attempts failed or were rejected by the recipient. The package is currently in transit back to your origin warehouse.
                    </>
                  )}
                </p>

                {isRtoDelivered && (
                  <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '0.875rem', marginTop: '0.5rem' }}>
                    {isPhonePePaid ? (
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.8125rem', marginBottom: '0.25rem' }}>
                          <ShieldCheck size={16} style={{ color: 'var(--info)' }} /> Customer Paid Online — Refund Required
                        </div>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 0.75rem' }}>
                          Prepaid online via PhonePe. Since the order returned, issue the refund directly back to their source bank or UPI account.
                        </p>

                        {shippingFee > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--surface)', padding: '0.45rem 0.65rem', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)', marginBottom: '0.75rem' }}>
                            <input
                              type="checkbox"
                              id="include-shipping-rto"
                              checked={includeShippingPhonePe}
                              onChange={(e) => setIncludeShippingPhonePe(e.target.checked)}
                              style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                            />
                            <label htmlFor="include-shipping-rto" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', cursor: 'pointer', margin: 0 }}>
                              Also refund shipping charge (+{formatCurrency(shippingFee, 'INR')})
                            </label>
                          </div>
                        )}

                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ fontSize: '0.78125rem' }}
                          onClick={() => {
                            const totalRefund = includeShippingPhonePe ? (itemRefundable + shippingFee) : itemRefundable;
                            setRefundAmount(String(totalRefund || order.summary?.total || ''));
                            handleRequestRefund(includeShippingPhonePe ? shippingFee : 0, itemRefundable, totalRefund);
                          }}
                          disabled={refundBusy}
                        >
                          <ShieldCheck size={14} />
                          {refundBusy ? 'Processing...' : `Issue PhonePe Refund (${formatCurrency(includeShippingPhonePe ? (itemRefundable + shippingFee) : itemRefundable, 'INR')})`}
                        </button>
                      </div>
                    ) : order.paymentMethod === 'COD' ? (
                      <div style={{ fontSize: '0.78125rem', color: 'var(--text-secondary)' }}>
                        <strong>Cash on Delivery (COD):</strong> No customer refund necessary because payment was not collected. Payment marked as <strong>FAILED</strong> and inventory restocked.
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.78125rem', color: 'var(--success)' }}>
                        <strong>Refund Settled:</strong> Customer refund has already been completed for this returned order.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Customer Return & Reverse Logistics Card */}
          {(() => {
            const isReturnLifecycle =
              order.status.startsWith('RETURN_') ||
              (order.status === 'REFUNDED' && Boolean(order.returnRequestedAt || (order.refunds && order.refunds.length > 0)));
            if (!isReturnLifecycle) return null;

            const pendingOrLatestRefund =
              (order.refunds || refunds || []).find((r: any) => r.state === 'PENDING') ||
              (order.refunds || refunds || []).find((r: any) => r.state === 'COMPLETED') ||
              (order.refunds || refunds || [])[0];

            const refundUpi = pendingOrLatestRefund?.upiId;
            let refundBank = pendingOrLatestRefund?.bankDetails;
            if (typeof refundBank === 'string') {
              try {
                refundBank = JSON.parse(refundBank);
              } catch (_) {}
            }

            const rejectHistory = (order.statusHistory || [])
              .slice()
              .reverse()
              .find((h: any) => h.newStatus === 'RETURN_REJECTED');
            const returnAdminNotes = rejectHistory?.notes;

            const isRequested = order.status === 'RETURN_REQUESTED';
            const isReturnDeliveredAtDock = order.status === 'RETURN_DELIVERED';
            const isReturnVerified = order.status === 'RETURN_VERIFIED';
            const isReturnInTransit = [
              'RETURN_APPROVED',
              'RETURN_PICKUP_SCHEDULED',
              'RETURN_PICKED_UP',
              'RETURN_IN_TRANSIT',
              'RETURN_OUT_FOR_DELIVERY',
            ].includes(order.status);
            const isCompletedRefund = order.status === 'REFUNDED';

            const returnStatusBadge = getStatusBadge(order.status);

            return (
              <div className="card" style={{ padding: '1.25rem', marginBottom: 0, border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.875rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <RotateCcw size={16} style={{ color: 'var(--warning)' }} />
                    <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, margin: 0, color: 'var(--text-main)' }}>
                      Customer Return Request
                    </h2>
                  </div>
                  <span
                    style={{
                      fontSize: '0.6875rem',
                      fontWeight: 600,
                      padding: '0.15rem 0.5rem',
                      borderRadius: 'var(--radius-xs)',
                      backgroundColor: returnStatusBadge.bg,
                      color: returnStatusBadge.color,
                      border: `1px solid ${returnStatusBadge.border}`,
                    }}
                  >
                    {returnStatusBadge.label}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem', marginBottom: '1rem', fontSize: '0.8125rem' }}>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.6875rem', marginBottom: '0.15rem' }}>Return Reason</span>
                    <strong style={{ color: 'var(--text-main)', fontWeight: 500 }}>
                      {order.returnReason === 'SIZE_FIT_ISSUE' ? 'Size / Fit issue' :
                       order.returnReason === 'DEFECTIVE_DAMAGED' ? 'Damaged / Defective' :
                       order.returnReason === 'WRONG_ITEM' ? 'Wrong Item Received' :
                       order.returnReason === 'QUALITY_NOT_AS_EXPECTED' ? 'Quality not as expected' :
                       order.returnReason === 'DIFFERENT_FROM_PICTURES' ? 'Different from website' :
                       order.returnReason || 'Not specified'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.6875rem', marginBottom: '0.15rem' }}>Requested Date</span>
                    <strong className="tabular-nums" style={{ color: 'var(--text-main)', fontWeight: 500 }}>
                      {order.returnRequestedAt ? new Date(order.returnRequestedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—'}
                    </strong>
                  </div>
                  <div>
                    <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.6875rem', marginBottom: '0.15rem' }}>Payout Preference</span>
                    <strong style={{ color: 'var(--text-main)', fontWeight: 500 }}>
                      {pendingOrLatestRefund?.refundType === 'STORE_CREDIT' ? 'Store Credit Coupon' :
                       pendingOrLatestRefund?.refundType === 'UPI_MANUAL' ? 'Direct UPI Transfer' :
                       pendingOrLatestRefund?.refundType === 'BANK_MANUAL' ? 'Direct Bank Transfer' :
                       pendingOrLatestRefund?.refundType === 'PHONEPE' ? 'Original Source (PhonePe)' :
                       (refundUpi ? 'Direct UPI Transfer' : refundBank ? 'Direct Bank Transfer' : 'Original Source')}
                    </strong>
                  </div>
                  {refundUpi && (
                    <div>
                      <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.6875rem', marginBottom: '0.15rem' }}>Customer UPI ID</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        <strong className="font-mono" style={{ color: 'var(--text-main)', fontSize: '0.8125rem' }}>{refundUpi}</strong>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(refundUpi, 'upi')}
                          className="icon-action-btn"
                          style={{ width: '20px', height: '20px', borderRadius: 'var(--radius-xs)' }}
                          title="Copy UPI ID"
                        >
                          {copiedField === 'upi' ? <Check size={11} style={{ color: 'var(--success)' }} /> : <Copy size={11} />}
                        </button>
                      </div>
                    </div>
                  )}
                  {refundBank && (
                    <div style={{ gridColumn: 'span 2' }}>
                      <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.6875rem', marginBottom: '0.15rem' }}>Customer Bank Details</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', background: 'var(--surface-subtle)', padding: '0.4rem 0.6rem', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)', fontSize: '0.75rem' }}>
                        <span>Holder: <strong>{refundBank.accountHolderName}</strong></span>
                        <span>A/C: <strong className="font-mono">{refundBank.accountNumber}</strong></span>
                        <span>IFSC: <strong className="font-mono">{refundBank.ifscCode}</strong></span>
                        {refundBank.bankName && <span>Bank: {refundBank.bankName}</span>}
                        <button
                          type="button"
                          onClick={() => copyToClipboard(`${refundBank.accountNumber} ${refundBank.ifscCode}`, 'bank')}
                          className="btn btn-secondary"
                          style={{ height: '22px', fontSize: '0.6875rem', padding: '0 0.4rem', gap: '0.2rem' }}
                          title="Copy Account & IFSC"
                        >
                          {copiedField === 'bank' ? <Check size={11} style={{ color: 'var(--success)' }} /> : <Copy size={11} />}
                          <span>{copiedField === 'bank' ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {order.returnNotes && (
                  <div style={{ background: 'var(--surface-subtle)', padding: '0.625rem 0.75rem', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)', marginBottom: '0.875rem' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.15rem' }}>
                      Customer Notes
                    </span>
                    <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--text-main)' }}>
                      &ldquo;{order.returnNotes}&rdquo;
                    </p>
                  </div>
                )}

                {returnAdminNotes && (
                  <div style={{ background: 'var(--danger-bg)', padding: '0.625rem 0.75rem', borderRadius: 'var(--radius-xs)', border: '1px solid var(--danger-border)', marginBottom: '0.875rem' }}>
                    <span style={{ fontSize: '0.6875rem', fontWeight: 600, color: 'var(--danger)', display: 'block', marginBottom: '0.15rem' }}>
                      Admin Notes
                    </span>
                    <p style={{ margin: 0, fontSize: '0.8125rem', color: 'var(--danger)' }}>
                      {returnAdminNotes}
                    </p>
                  </div>
                )}

                {/* Reverse Shipment Info */}
                {(() => {
                  const returnShipment = (order.shipments || []).find((s: any) => s.isReturn);
                  if (!returnShipment) return null;
                  return (
                    <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.625rem 0.75rem', marginBottom: '0.875rem' }}>
                      <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '0.25rem' }}>
                        Reverse Pickup Telemetry
                      </span>
                      <div className="tabular-nums" style={{ display: 'flex', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                        <div>Courier: <strong>{returnShipment.carrier || 'Pending Assignment'}</strong></div>
                        <div>AWB: <strong className="font-mono">{returnShipment.awbCode || 'Pending'}</strong></div>
                        <div>Status: {returnShipment.status}</div>
                      </div>
                    </div>
                  );
                })()}

                {/* Actions for Pending Return Request */}
                {isRequested && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.875rem' }}>
                    {!showRejectForm ? (
                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ fontSize: '0.78125rem' }}
                          onClick={handleApproveReturn}
                          disabled={processingReturn}
                        >
                          <ShieldCheck size={14} />
                          {processingReturn ? 'Booking Pickup...' : 'Approve & Book Reverse Pickup'}
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          style={{ color: 'var(--danger)', fontSize: '0.78125rem' }}
                          onClick={() => setShowRejectForm(true)}
                          disabled={processingReturn}
                        >
                          <XCircle size={14} />
                          Reject Return
                        </button>
                      </div>
                    ) : (
                      <form onSubmit={handleRejectReturn} style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                        <label className="form-label" style={{ color: 'var(--danger)' }}>
                          Reason for rejection:
                          <textarea
                            required
                            className="form-input"
                            style={{ minHeight: '60px', marginTop: '0.25rem', height: 'auto', padding: '0.5rem' }}
                            placeholder="e.g. Return window expired, item tags removed..."
                            value={rejectReasonInput}
                            onChange={(e) => setRejectReasonInput(e.target.value)}
                          />
                        </label>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            type="submit"
                            className="btn btn-primary"
                            style={{ background: 'var(--danger)', borderColor: 'var(--danger)', fontSize: '0.75rem' }}
                            disabled={processingReturn}
                          >
                            {processingReturn ? 'Rejecting...' : 'Confirm Rejection'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: '0.75rem' }}
                            onClick={() => { setShowRejectForm(false); setRejectReasonInput(''); }}
                            disabled={processingReturn}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* Status notice when reverse shipment is actively traveling */}
                {isReturnInTransit && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.875rem', marginTop: '0.5rem' }}>
                    <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '0.75rem 0.875rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.8125rem', marginBottom: '0.15rem' }}>
                        <RotateCcw size={15} style={{ color: 'var(--warning)' }} />
                        Reverse Shipment In Transit with Courier
                      </div>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Reverse pickup is in progress. Warehouse physical inspection and refunds remain locked until the courier delivers the package to the warehouse dock.
                      </p>
                    </div>
                  </div>
                )}

                {/* Actions for Items Received at Warehouse Dock -> Requires Physical Quality Inspection */}
                {isReturnDeliveredAtDock && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.875rem', marginTop: '0.5rem' }}>
                    <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--warning-border)', borderRadius: 'var(--radius-sm)', padding: '0.75rem 0.875rem', marginBottom: '0.875rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.8125rem', marginBottom: '0.15rem' }}>
                        <Clock size={15} style={{ color: 'var(--warning)' }} />
                        Delivered to Warehouse Dock — Physical Inspection Required
                      </div>
                      <p style={{ margin: '0 0 0.4rem 0', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Courier delivered the reverse parcel to the warehouse dock. Warehouse staff must inspect contents (verify SKU, check for use/damage, ensure tags are intact) before authorizing any refund.
                      </p>
                      <div style={{ fontSize: '0.72rem', color: 'var(--warning)', fontWeight: 600 }}>
                        ⚠️ Refunds cannot be issued until physical inspection is verified.
                      </div>
                    </div>

                    {!showWarehouseRejectModal ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                        <label className="form-label" style={{ fontSize: '0.72rem', margin: 0 }}>
                          Inspection Notes (Optional)
                          <input
                            type="text"
                            className="form-input"
                            style={{ height: '32px', marginTop: '0.2rem' }}
                            placeholder="e.g. Unworn, brand tags intact, correct SKU"
                            value={verifyNotes}
                            onChange={(e) => setVerifyNotes(e.target.value)}
                          />
                        </label>
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ fontSize: '0.78125rem' }}
                            onClick={() => handleVerifyReturn('ACCEPTED')}
                            disabled={verifyingReturn}
                          >
                            <ShieldCheck size={14} />
                            {verifyingReturn ? 'Verifying...' : 'Pass Inspection & Verify Return'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ color: 'var(--danger)', fontSize: '0.78125rem' }}
                            onClick={() => setShowWarehouseRejectModal(true)}
                            disabled={verifyingReturn}
                          >
                            <XCircle size={14} />
                            Fail Inspection / Reject Return
                          </button>
                        </div>
                      </div>
                    ) : (
                      <form onSubmit={(e) => { e.preventDefault(); handleVerifyReturn('REJECTED'); }} style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                        <label className="form-label" style={{ color: 'var(--danger)', fontSize: '0.75rem' }}>
                          Reason for inspection failure:
                          <textarea
                            required
                            className="form-input"
                            style={{ minHeight: '60px', marginTop: '0.25rem', height: 'auto', padding: '0.5rem' }}
                            placeholder="e.g. Damaged goods, tags removed, wrong item returned..."
                            value={warehouseRejectReason}
                            onChange={(e) => setWarehouseRejectReason(e.target.value)}
                          />
                        </label>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                          <button
                            type="submit"
                            className="btn btn-primary"
                            style={{ background: 'var(--danger)', borderColor: 'var(--danger)', fontSize: '0.75rem' }}
                            disabled={verifyingReturn}
                          >
                            {verifyingReturn ? 'Rejecting...' : 'Confirm Return Rejection'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ fontSize: '0.75rem' }}
                            onClick={() => { setShowWarehouseRejectModal(false); setWarehouseRejectReason(''); }}
                            disabled={verifyingReturn}
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {/* Actions for Items Verified by Warehouse -> Eligible for Refund */}
                {isReturnVerified && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.875rem', marginTop: '0.5rem' }}>
                    <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--success-border)', borderRadius: 'var(--radius-sm)', padding: '0.75rem 0.875rem', marginBottom: '0.875rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.8125rem', marginBottom: '0.15rem' }}>
                        <CheckCircle2 size={15} style={{ color: 'var(--success)' }} />
                        Warehouse Physical Verification Completed — Eligible for Refund
                      </div>
                      <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Returned goods were inspected and verified. Issue the refund to conclude this return.
                      </p>
                    </div>

                    {isCod ? (
                      <div>
                        <div style={{ marginBottom: '0.75rem' }}>
                          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.35rem' }}>
                            Process COD Payout (Requested: {pendingOrLatestRefund?.refundType === 'STORE_CREDIT' ? 'Store Credit' : pendingOrLatestRefund?.refundType === 'UPI_MANUAL' ? 'UPI Transfer' : pendingOrLatestRefund?.refundType === 'BANK_MANUAL' ? 'Bank Transfer' : 'Direct'})
                          </span>
                          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ fontSize: '0.78125rem' }}
                              onClick={() => {
                                const itemRefundable = Math.max(0, Number(order.summary?.subtotal || 0) - Number(order.summary?.discount || 0));
                                const defaultAmount = pendingOrLatestRefund?.amount ? String(pendingOrLatestRefund.amount) : String(itemRefundable || order.summary?.total || '');
                                setCouponAmount(defaultAmount);
                                setCouponValidityDays(90);
                                setCustomCouponCode('');
                                setCouponMinOrder('0');
                                setShowCouponModal(true);
                                setShowManualRefundModal(false);
                              }}
                            >
                              <Ticket size={14} /> Issue Store Credit Coupon
                            </button>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ fontSize: '0.78125rem' }}
                              onClick={() => {
                                const itemRefundable = Math.max(0, Number(order.summary?.subtotal || 0) - Number(order.summary?.discount || 0));
                                const defaultAmount = pendingOrLatestRefund?.amount ? String(pendingOrLatestRefund.amount) : String(itemRefundable || order.summary?.total || '');
                                setManualRefundAmount(defaultAmount);
                                setManualRefundType(pendingOrLatestRefund?.refundType === 'BANK_MANUAL' ? 'BANK_MANUAL' : 'UPI_MANUAL');
                                setManualUtr('');
                                setManualNotes('');
                                setShowManualRefundModal(true);
                                setShowCouponModal(false);
                              }}
                            >
                              <Banknote size={14} /> Record Direct Transfer
                            </button>
                          </div>
                        </div>

                        {/* Store Credit Form */}
                        {showCouponModal && (
                          <form onSubmit={handleIssueStoreCredit} style={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-sm)', padding: '0.875rem', marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <strong style={{ fontSize: '0.8125rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <Ticket size={14} /> Create Store Credit Coupon
                              </strong>
                              <button
                                type="button"
                                onClick={() => setShowCouponModal(false)}
                                className="icon-action-btn"
                                style={{ width: '20px', height: '20px' }}
                              >
                                <XCircle size={13} />
                              </button>
                            </div>
                            {Number(order.summary?.shipping || 0) > 0 && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--surface-subtle)', padding: '0.4rem 0.6rem', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)' }}>
                                <input
                                  type="checkbox"
                                  id="include-shipping-coupon"
                                  checked={includeShippingCoupon}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setIncludeShippingCoupon(checked);
                                    const itemRefundable = Math.max(0, Number(order.summary?.subtotal || 0) - Number(order.summary?.discount || 0));
                                    const shippingFee = Number(order.summary?.shipping || 0);
                                    setCouponAmount(String(checked ? itemRefundable + shippingFee : itemRefundable));
                                  }}
                                  style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                                />
                                <label htmlFor="include-shipping-coupon" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', cursor: 'pointer', margin: 0 }}>
                                  Include shipping fee (+{formatCurrency(Number(order.summary?.shipping || 0), 'INR')})
                                </label>
                              </div>
                            )}
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.625rem' }}>
                              <label className="form-label" style={{ fontSize: '0.72rem' }}>
                                Coupon Amount (INR) *
                                <input
                                  type="number"
                                  step="1"
                                  min="1"
                                  required
                                  className="form-input"
                                  style={{ height: '32px' }}
                                  value={couponAmount}
                                  onChange={(e) => setCouponAmount(e.target.value)}
                                />
                              </label>
                              <label className="form-label" style={{ fontSize: '0.72rem' }}>
                                Validity (Days) *
                                <input
                                  type="number"
                                  min="1"
                                  max="365"
                                  required
                                  className="form-input"
                                  style={{ height: '32px' }}
                                  value={couponValidityDays}
                                  onChange={(e) => setCouponValidityDays(Number(e.target.value) || 90)}
                                />
                              </label>
                              <label className="form-label" style={{ fontSize: '0.72rem' }}>
                                Custom Code (Optional)
                                <input
                                  type="text"
                                  className="form-input"
                                  style={{ height: '32px' }}
                                  placeholder="e.g. CREDIT-XYZ"
                                  value={customCouponCode}
                                  onChange={(e) => setCustomCouponCode(e.target.value.toUpperCase())}
                                />
                              </label>
                              <label className="form-label" style={{ fontSize: '0.72rem' }}>
                                Min Order Value (INR)
                                <input
                                  type="number"
                                  min="0"
                                  className="form-input"
                                  style={{ height: '32px' }}
                                  value={couponMinOrder}
                                  onChange={(e) => setCouponMinOrder(e.target.value)}
                                />
                              </label>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
                              <button
                                type="submit"
                                className="btn btn-primary"
                                style={{ fontSize: '0.75rem', height: '30px' }}
                                disabled={creatingCoupon}
                              >
                                {creatingCoupon ? 'Generating...' : 'Issue Coupon'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ fontSize: '0.75rem', height: '30px' }}
                                onClick={() => setShowCouponModal(false)}
                                disabled={creatingCoupon}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        )}

                        {/* Manual Payout Form */}
                        {showManualRefundModal && (
                          <form onSubmit={handleRecordManualRefund} style={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 'var(--radius-sm)', padding: '0.875rem', marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <strong style={{ fontSize: '0.8125rem', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <Banknote size={14} /> Record Direct Transfer / Payout
                              </strong>
                              <button
                                type="button"
                                onClick={() => setShowManualRefundModal(false)}
                                className="icon-action-btn"
                                style={{ width: '20px', height: '20px' }}
                              >
                                <XCircle size={13} />
                              </button>
                            </div>

                            <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.5rem 0.65rem', fontSize: '0.75rem' }}>
                              <span style={{ color: 'var(--text-muted)' }}>Customer Destination:</span>{' '}
                              {refundUpi ? (
                                <strong className="font-mono">{refundUpi}</strong>
                              ) : refundBank ? (
                                <span>A/C: <strong className="font-mono">{refundBank.accountNumber}</strong> ({refundBank.ifscCode})</span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>Not provided online</span>
                              )}
                            </div>

                            {Number(order.summary?.shipping || 0) > 0 && (
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--surface-subtle)', padding: '0.4rem 0.6rem', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)' }}>
                                <input
                                  type="checkbox"
                                  id="include-shipping-manual"
                                  checked={includeShippingManual}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setIncludeShippingManual(checked);
                                    const itemRefundable = Math.max(0, Number(order.summary?.subtotal || 0) - Number(order.summary?.discount || 0));
                                    const shippingFee = Number(order.summary?.shipping || 0);
                                    setManualRefundAmount(String(checked ? itemRefundable + shippingFee : itemRefundable));
                                  }}
                                  style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                                />
                                <label htmlFor="include-shipping-manual" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', cursor: 'pointer', margin: 0 }}>
                                  Include shipping fee (+{formatCurrency(Number(order.summary?.shipping || 0), 'INR')})
                                </label>
                              </div>
                            )}

                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.625rem' }}>
                              <label className="form-label" style={{ fontSize: '0.72rem' }}>
                                Method *
                                <select
                                  className="form-input"
                                  style={{ height: '32px' }}
                                  value={manualRefundType}
                                  onChange={(e) => setManualRefundType(e.target.value as any)}
                                >
                                  <option value="UPI_MANUAL">UPI Transfer</option>
                                  <option value="BANK_MANUAL">Bank Transfer (NEFT/IMPS)</option>
                                </select>
                              </label>
                              <label className="form-label" style={{ fontSize: '0.72rem' }}>
                                Amount Paid (INR) *
                                <input
                                  type="number"
                                  step="1"
                                  min="1"
                                  required
                                  className="form-input"
                                  style={{ height: '32px' }}
                                  value={manualRefundAmount}
                                  onChange={(e) => setManualRefundAmount(e.target.value)}
                                />
                              </label>
                              <label className="form-label" style={{ fontSize: '0.72rem' }}>
                                UTR / Ref Number *
                                <input
                                  type="text"
                                  required
                                  placeholder="e.g. 428910284729"
                                  className="form-input"
                                  style={{ height: '32px' }}
                                  value={manualUtr}
                                  onChange={(e) => setManualUtr(e.target.value)}
                                />
                              </label>
                              <label className="form-label" style={{ fontSize: '0.72rem' }}>
                                Notes (Optional)
                                <input
                                  type="text"
                                  placeholder="Optional note"
                                  className="form-input"
                                  style={{ height: '32px' }}
                                  value={manualNotes}
                                  onChange={(e) => setManualNotes(e.target.value)}
                                />
                              </label>
                            </div>
                            <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.25rem' }}>
                              <button
                                type="submit"
                                className="btn btn-primary"
                                style={{ fontSize: '0.75rem', height: '30px' }}
                                disabled={recordingManualRefund}
                              >
                                {recordingManualRefund ? 'Recording...' : 'Record Payout'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-secondary"
                                style={{ fontSize: '0.75rem', height: '30px' }}
                                onClick={() => setShowManualRefundModal(false)}
                                disabled={recordingManualRefund}
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        )}
                      </div>
                    ) : (
                      <div>
                        <span style={{ fontSize: '0.78125rem', fontWeight: 600, color: 'var(--text-main)', display: 'block', marginBottom: '0.25rem' }}>
                          Online Order (PhonePe Gateway)
                        </span>
                        <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', margin: '0 0 0.625rem' }}>
                          Refund will be credited directly back to the customer&apos;s source account.
                        </p>
                        {Number(order.summary?.shipping || 0) > 0 && (
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', background: 'var(--surface-subtle)', padding: '0.4rem 0.6rem', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)', marginBottom: '0.625rem' }}>
                            <input
                              type="checkbox"
                              id="include-shipping-phonepe"
                              checked={includeShippingPhonePe}
                              onChange={(e) => setIncludeShippingPhonePe(e.target.checked)}
                              style={{ width: '15px', height: '15px', cursor: 'pointer' }}
                            />
                            <label htmlFor="include-shipping-phonepe" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', cursor: 'pointer', margin: 0 }}>
                              Include shipping fee (+{formatCurrency(Number(order.summary?.shipping || 0), 'INR')})
                            </label>
                          </div>
                        )}
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ fontSize: '0.78125rem' }}
                          onClick={() => {
                            const itemRefundable = Math.max(0, Number(order.summary?.subtotal || 0) - Number(order.summary?.discount || 0));
                            const shippingFee = Number(order.summary?.shipping || 0);
                            const totalRefund = includeShippingPhonePe ? (itemRefundable + shippingFee) : itemRefundable;
                            setRefundAmount(String(totalRefund || order.summary?.total || ''));
                            handleRequestRefund(includeShippingPhonePe ? shippingFee : 0, itemRefundable, totalRefund);
                          }}
                          disabled={refundBusy}
                        >
                          <ShieldCheck size={14} />
                          {refundBusy ? 'Processing...' : `Issue PhonePe Refund (${formatCurrency(includeShippingPhonePe ? (Math.max(0, Number(order.summary?.subtotal || 0) - Number(order.summary?.discount || 0)) + Number(order.summary?.shipping || 0)) : (Math.max(0, Number(order.summary?.subtotal || 0) - Number(order.summary?.discount || 0))), 'INR')})`}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {/* Banner for Completed Return / Refund */}
                {isCompletedRefund && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.875rem', marginTop: '0.5rem' }}>
                    <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '0.75rem 0.875rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-main)', fontWeight: 600, fontSize: '0.8125rem', marginBottom: '0.2rem' }}>
                        <CheckCircle2 size={15} style={{ color: 'var(--success)' }} /> Return Completed — Customer Refunded
                      </div>
                      {(() => {
                        const activeRefund = (order.refunds || refunds || []).find((r: any) => r.state === 'COMPLETED') || (order.refunds || refunds || [])[0];
                        const couponRefund = (order.refunds || refunds || []).find((r: any) => r.couponCode);
                        const issuedCoupon = couponRefund?.couponCode || order.couponCode;
                        const manualRefund = (order.refunds || refunds || []).find((r: any) => r.utrNumber);

                        return (
                          <div style={{ marginTop: '0.35rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                            {issuedCoupon ? (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                <span>Store credit coupon: <strong className="font-mono">{issuedCoupon}</strong></span>
                                <button
                                  type="button"
                                  onClick={() => copyToClipboard(issuedCoupon, 'completed-coupon')}
                                  className="icon-action-btn"
                                  style={{ width: '20px', height: '20px', borderRadius: 'var(--radius-xs)' }}
                                  title="Copy coupon code"
                                >
                                  {copiedField === 'completed-coupon' ? <Check size={11} style={{ color: 'var(--success)' }} /> : <Copy size={11} />}
                                </button>
                              </div>
                            ) : manualRefund?.utrNumber ? (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                Direct payout recorded · UTR: <strong className="font-mono">{manualRefund.utrNumber}</strong>
                              </div>
                            ) : (
                              <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                                Refund processed to customer&apos;s original payment method via PhonePe.
                              </div>
                            )}

                            {activeRefund && (
                              <div className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', gap: '0.875rem', flexWrap: 'wrap', paddingTop: '0.25rem' }}>
                                <span>Total: <strong>{formatCurrency(activeRefund.amount || (activeRefund.amountPaise / 100), 'INR')}</strong></span>
                                <span>Items: {formatCurrency(activeRefund.itemRefundAmount ?? activeRefund.amount, 'INR')}</span>
                                <span>Shipping: {formatCurrency(activeRefund.shippingRefundAmount ?? 0, 'INR')}</span>
                              </div>
                            )}
                          </div>
                        );
                      })()}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* Right Column: Customer Destination, Payment, Refunds, Audit */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Shipping Destination Card */}
          <div className="card" style={{ padding: '1.25rem', marginBottom: 0 }}>
            <div style={{ marginBottom: '0.75rem', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
              <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, margin: 0, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
                Shipping Destination
              </h2>
            </div>

            <div>
              <div style={{ fontWeight: 600, fontSize: '0.875rem', color: 'var(--text-main)', marginBottom: '0.2rem' }}>
                {order.shippingAddress?.fullName}
              </div>
              <div className="tabular-nums" style={{ color: 'var(--text-secondary)', fontSize: '0.8125rem', marginBottom: '0.625rem' }}>
                <div>{order.shippingAddress?.phone}</div>
                {order.shippingAddress?.email && <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem' }}>{order.shippingAddress.email}</div>}
              </div>

              <div
                style={{
                  fontSize: '0.8125rem',
                  lineHeight: '1.45',
                  color: 'var(--text-secondary)',
                  paddingTop: '0.5rem',
                  borderTop: '1px solid var(--border)',
                }}
              >
                <div>{order.shippingAddress?.addressLine1}</div>
                {order.shippingAddress?.addressLine2 && <div>{order.shippingAddress.addressLine2}</div>}
                <div className="tabular-nums">
                  {order.shippingAddress?.city}, {order.shippingAddress?.state} {order.shippingAddress?.postalCode}
                </div>
                <div style={{ color: 'var(--text-muted)', fontSize: '0.75rem', marginTop: '0.15rem' }}>India</div>
              </div>
            </div>
          </div>

          {/* Payment Status Card */}
          <div className="card" style={{ padding: '1.25rem', marginBottom: 0 }}>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, margin: '0 0 0.875rem 0', color: 'var(--text-main)', letterSpacing: '-0.01em', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
              Payment Settlement
            </h2>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Amount Settled</span>
                <span className="tabular-nums font-mono" style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                  {formatCurrency(order.summary?.total || 0, 'INR')}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Method</span>
                <span style={{ fontWeight: 500, color: 'var(--text-main)' }}>
                  {isCod ? 'Cash on Delivery' : 'PhonePe Online'}
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                <span style={{ color: 'var(--text-muted)' }}>Status</span>
                <span
                  style={{
                    fontSize: '0.6875rem',
                    fontWeight: 500,
                    padding: '0.15rem 0.45rem',
                    borderRadius: 'var(--radius-xs)',
                    background: isPaid || isRefunded ? 'var(--success-bg)' : isCod ? 'var(--warning-bg)' : 'var(--danger-bg)',
                    color: isPaid || isRefunded ? 'var(--success)' : isCod ? 'var(--warning)' : 'var(--danger)',
                    border: `1px solid ${isPaid || isRefunded ? 'var(--success-border)' : isCod ? 'var(--warning-border)' : 'var(--danger-border)'}`,
                  }}
                >
                  {isRefunded ? 'Refunded' : isPaid ? 'Paid' : isCod ? 'Pending on Delivery' : 'Failed'}
                </span>
              </div>

              {order.payments?.[0]?.paidAt && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Settled At</span>
                  <span className="tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                    {new Date(order.payments[0].paidAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              )}

              {order.paymentOrderId && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                  <span style={{ color: 'var(--text-muted)' }}>Gateway Ref</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span className="font-mono tabular-nums" style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                      {order.paymentOrderId.length > 18 ? `${order.paymentOrderId.slice(0, 18)}...` : order.paymentOrderId}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(order.paymentOrderId, 'gateway-ref')}
                      className="icon-action-btn"
                      style={{ width: '18px', height: '18px', borderRadius: 'var(--radius-xs)' }}
                      title="Copy Gateway Reference"
                    >
                      {copiedField === 'gateway-ref' ? <Check size={10} style={{ color: 'var(--success)' }} /> : <Copy size={10} />}
                    </button>
                  </div>
                </div>
              )}



              {/* Refunds Sub-section */}
              {(order.paymentGateway === 'PHONEPE' || refunds.length > 0) && (
                <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem', marginTop: '0.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                    <span style={{ fontSize: '0.78125rem', fontWeight: 600, color: 'var(--text-main)' }}>Refunds</span>
                    {order.paymentGateway === 'PHONEPE' && remainingRefundablePaise > 0 && (
                      <span className="tabular-nums" style={{ color: 'var(--text-muted)', fontSize: '0.6875rem' }}>
                        Balance: {formatCurrency(remainingRefundablePaise / 100, 'INR')}
                      </span>
                    )}
                  </div>

                  {refunds.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', marginBottom: '0.625rem' }}>
                      {refunds.map((refund) => (
                        <div key={refund.id} style={{ padding: '0.45rem 0.6rem', background: 'var(--surface-subtle)', borderRadius: 'var(--radius-xs)', border: '1px solid var(--border)', fontSize: '0.75rem' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <span className="tabular-nums font-mono" style={{ fontWeight: 600 }}>
                              {formatCurrency(refund.amount || (refund.amountPaise / 100), 'INR')}
                            </span>
                            <span style={{
                              fontSize: '0.6875rem',
                              padding: '0.1rem 0.35rem',
                              borderRadius: 'var(--radius-xs)',
                              fontWeight: 500,
                              background: refund.state === 'COMPLETED' ? 'var(--success-bg)' : refund.state === 'PENDING' ? 'var(--warning-bg)' : 'var(--danger-bg)',
                              color: refund.state === 'COMPLETED' ? 'var(--success)' : refund.state === 'PENDING' ? 'var(--warning)' : 'var(--danger)',
                            }}>
                              {refund.state}
                            </span>
                          </div>
                          {refund.couponCode && (
                            <div style={{ fontSize: '0.6875rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                              Coupon: <strong className="font-mono">{refund.couponCode}</strong>
                            </div>
                          )}
                          {refund.utrNumber && (
                            <div style={{ fontSize: '0.6875rem', color: 'var(--text-secondary)', marginTop: '0.15rem' }}>
                              UTR: <strong className="font-mono">{refund.utrNumber}</strong>
                            </div>
                          )}
                          {refund.state === 'PENDING' && refund.refundType === 'PHONEPE' && (
                            <button
                              type="button"
                              className="btn btn-secondary"
                              style={{ marginTop: '0.25rem', height: '22px', fontSize: '0.6875rem', padding: '0 0.4rem' }}
                              onClick={() => handleRefreshRefund(refund.merchantRefundId)}
                            >
                              Refresh status
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: '0 0 0.625rem' }}>No refund records found.</p>
                  )}

                  {order.paymentGateway === 'PHONEPE' && isPaid && remainingRefundablePaise > 0 && (
                    <div>
                      {order.status === 'CANCELLED' ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.5rem 0.625rem', fontSize: '0.75rem', marginBottom: '0.2rem' }}>
                            <span style={{ fontWeight: 600, color: 'var(--success)', display: 'block' }}>
                              Order Cancelled — Ready for Refund
                            </span>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.71875rem' }}>
                              Order was cancelled before fulfillment. Issue refund to the customer via PhonePe.
                            </span>
                          </div>
                          <label className="form-label" style={{ fontSize: '0.72rem', margin: 0 }}>
                            Refund Amount (INR)
                            <input
                              type="number"
                              min="1"
                              step="0.01"
                              max={remainingRefundablePaise / 100}
                              className="form-input"
                              style={{ height: '30px', marginTop: '0.2rem' }}
                              value={refundAmount}
                              onChange={(e) => setRefundAmount(e.target.value)}
                            />
                          </label>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ height: '30px', fontSize: '0.75rem' }}
                            onClick={() => handleRequestRefund()}
                            disabled={refundBusy}
                          >
                            {refundBusy ? 'Submitting...' : 'Issue Partial or Full Refund'}
                          </button>
                        </div>
                      ) : (order.status === 'RETURN_DELIVERED' || order.status === 'RETURN_VERIFIED' || order.status === 'RTO_DELIVERED') ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                          <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.5rem 0.625rem', fontSize: '0.75rem', marginBottom: '0.2rem' }}>
                            <span style={{ fontWeight: 600, color: 'var(--success)', display: 'block' }}>
                              {order.status === 'RTO_DELIVERED' ? 'RTO Received at Warehouse' : 'Return Received at Warehouse'}
                            </span>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.71875rem' }}>
                              Package is at the warehouse dock. Ready to process refund.
                            </span>
                          </div>
                          <label className="form-label" style={{ fontSize: '0.72rem', margin: 0 }}>
                            Refund Amount (INR)
                            <input
                              type="number"
                              min="1"
                              step="0.01"
                              max={remainingRefundablePaise / 100}
                              className="form-input"
                              style={{ height: '30px', marginTop: '0.2rem' }}
                              value={refundAmount}
                              onChange={(e) => setRefundAmount(e.target.value)}
                            />
                          </label>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            style={{ height: '30px', fontSize: '0.75rem' }}
                            onClick={() => handleRequestRefund()}
                            disabled={refundBusy}
                          >
                            {refundBusy ? 'Submitting...' : 'Issue Partial or Full Refund'}
                          </button>
                        </div>
                      ) : (order.status === 'CONFIRMED' || order.status === 'PROCESSING') ? (
                        <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.625rem 0.75rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          <span style={{ fontWeight: 600, color: 'var(--warning)', display: 'block', marginBottom: '0.2rem' }}>
                            Refund Locked: Order Active (Awaiting Dispatch)
                          </span>
                          This order has not been dispatched. To refund a prepaid order prior to shipping, the order must first be cancelled using the &quot;Cancel Order&quot; button.
                        </div>
                      ) : ['AWB_ASSIGNED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY'].includes(order.status) || order.awbCode ? (
                        <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.625rem 0.75rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          <span style={{ fontWeight: 600, color: 'var(--warning)', display: 'block', marginBottom: '0.2rem' }}>
                            Refund Locked: Shipment In Transit
                          </span>
                          Order is in transit with the courier. Goods must either be cancelled in Shiprocket before courier handover, returned via RTO, or returned after delivery.
                        </div>
                      ) : order.status.startsWith('RETURN_') ? (
                        <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.625rem 0.75rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          <span style={{ fontWeight: 600, color: 'var(--warning)', display: 'block', marginBottom: '0.2rem' }}>
                            Refund Locked: Return In Transit
                          </span>
                          Customer return is currently with the courier. Refund will unlock once the package physically reaches the warehouse dock (status: RETURN_DELIVERED).
                        </div>
                      ) : order.status === 'DELIVERED' ? (
                        <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.625rem 0.75rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-secondary)', display: 'block', marginBottom: '0.2rem' }}>
                            Delivered Order
                          </span>
                          Delivered merchandise requires a customer return and warehouse receipt before a refund can be issued.
                        </div>
                      ) : (
                        <div style={{ background: 'var(--surface-subtle)', border: '1px solid var(--border)', borderRadius: 'var(--radius-xs)', padding: '0.625rem 0.75rem', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-muted)', display: 'block', marginBottom: '0.2rem' }}>
                            Refund Not Eligible ({order.status})
                          </span>
                          Orders must be Cancelled, Return Received, or RTO Received to issue a refund.
                        </div>
                      )}
                    </div>
                  )}
                  {refundNotice && <p role="status" style={{ fontSize: '0.72rem', margin: '0.4rem 0 0', color: 'var(--text-muted)' }}>{refundNotice}</p>}
                </div>
              )}
            </div>
          </div>

          {/* Status History & Audit Trail Card */}
          <div className="card" style={{ padding: '1.25rem', marginBottom: 0 }}>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, margin: '0 0 0.875rem 0', color: 'var(--text-main)', letterSpacing: '-0.01em', paddingBottom: '0.5rem', borderBottom: '1px solid var(--border)' }}>
              Status History & Audit
            </h2>

            {order.statusHistory && order.statusHistory.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.625rem' }}>
                {order.statusHistory.map((item: any, idx: number) => {
                  const scanMatch = item.notes?.match(/^Shiprocket scan:\s*([^at\n]+?)(?:\s+at\s+|$)/i);
                  const scanStatus = scanMatch ? scanMatch[1].trim() : null;
                  const effectiveLabel = scanStatus || item.newStatus;
                  const isLatest = idx === order.statusHistory.length - 1;

                  return (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        gap: '0.625rem',
                        fontSize: '0.78125rem',
                        paddingBottom: '0.625rem',
                        borderBottom: idx < order.statusHistory.length - 1 ? '1px solid var(--border)' : 'none',
                      }}
                    >
                      <div
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          backgroundColor: isLatest ? 'var(--primary)' : 'var(--border-strong)',
                          marginTop: '5px',
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.15rem' }}>
                          <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                            {effectiveLabel}
                          </span>
                          <span className="tabular-nums" style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
                            {new Date(item.createdAt).toLocaleString('en-IN', {
                              month: 'short',
                              day: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                        </div>
                        {item.notes && (
                          <div style={{ color: 'var(--text-secondary)', fontSize: '0.75rem', lineHeight: '1.4' }}>
                            {item.notes}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="tabular-nums" style={{ color: 'var(--text-muted)', fontSize: '0.75rem', margin: 0 }}>
                No prior state transitions recorded. Created on {new Date(order.createdAt).toLocaleDateString('en-IN')}.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
