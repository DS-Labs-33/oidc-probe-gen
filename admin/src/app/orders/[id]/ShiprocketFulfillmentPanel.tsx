'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { apiClient } from '../../../api';
import { useDialog } from '../../../components/ui/DialogContext';
import { Spinner } from '../../../components/ui/Spinner';
import {
  Truck,
  ExternalLink,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  RotateCcw,
  AlertCircle,
  MapPin,
} from 'lucide-react';

interface ShiprocketFulfillmentPanelProps {
  order: any;
  onOrderUpdated: () => Promise<void> | void;
}

export default function ShiprocketFulfillmentPanel({
  order,
  onOrderUpdated,
}: ShiprocketFulfillmentPanelProps) {
  const dialog = useDialog();

  const [syncing, setSyncing] = useState<boolean>(false);
  const [loadingTracking, setLoadingTracking] = useState<boolean>(false);
  const [trackingData, setTrackingData] = useState<any>(null);
  const [copiedAwb, setCopiedAwb] = useState<boolean>(false);

  // Fetch live tracking activities directly from Shiprocket API
  const fetchTracking = useCallback(async (awb: string) => {
    if (!awb) return;
    try {
      setLoadingTracking(true);
      const res = await apiClient.get<{ data: any }>(`/shipping/track/${encodeURIComponent(awb)}`);
      setTrackingData(res?.data || null);
    } catch {
      // Silently keep cached data if tracking endpoint returns 404/not yet in carrier scan
    } finally {
      setLoadingTracking(false);
    }
  }, []);

  useEffect(() => {
    if (order?.awbCode) {
      fetchTracking(order.awbCode);
    }
  }, [order?.awbCode, fetchTracking]);

  // Sync latest details directly from Shiprocket
  const handleSyncStatus = async () => {
    try {
      setSyncing(true);
      await apiClient.post('/shipping/shiprocket/sync-order', { orderId: order.id });
      if (order.awbCode) {
        await fetchTracking(order.awbCode);
      }
      await onOrderUpdated();
      dialog.success({
        title: 'Status Synchronized',
        message: 'Live order details and shipment status refreshed from Shiprocket.',
      });
    } catch (err: any) {
      dialog.error({
        title: 'Sync Failed',
        message: err?.message || 'Could not sync latest status from Shiprocket.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const copyToClipboard = (text: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedAwb(true);
    setTimeout(() => setCopiedAwb(false), 2000);
  };

  const hasAwb = Boolean(order?.awbCode);
  const srOrderId = order?.shiprocketOrderId;
  const shipmentStatus = order?.shipmentStatus || (hasAwb ? 'AWB_ASSIGNED' : 'AWB_PENDING');

  const isPickedUp =
    shipmentStatus === 'PICKED_UP' ||
    shipmentStatus === 'IN_TRANSIT' ||
    shipmentStatus === 'OUT_FOR_DELIVERY' ||
    shipmentStatus === 'DELIVERED';
  const isDelivered = shipmentStatus === 'DELIVERED' || order.status === 'DELIVERED';
  const isNdr = shipmentStatus === 'UNDELIVERED_NDR';
  const isRto = String(shipmentStatus || '').startsWith('RTO_');

  // Quiet status badge styling
  const getStatusBadge = () => {
    if (isDelivered) {
      return {
        label: 'Delivered',
        bg: 'var(--success-bg)',
        color: 'var(--success)',
        border: 'var(--success-border)',
      };
    }
    if (isRto) {
      return {
        label: shipmentStatus.replace(/_/g, ' '),
        bg: 'var(--danger-bg)',
        color: 'var(--danger)',
        border: 'var(--danger-border)',
      };
    }
    if (isNdr) {
      return {
        label: 'Undelivered (NDR)',
        bg: 'var(--warning-bg)',
        color: 'var(--warning)',
        border: 'var(--warning-border)',
      };
    }
    if (shipmentStatus === 'OUT_FOR_DELIVERY') {
      return {
        label: 'Out for Delivery',
        bg: 'var(--info-bg)',
        color: 'var(--info)',
        border: 'var(--info-border)',
      };
    }
    if (isPickedUp) {
      return {
        label: 'In Transit',
        bg: 'var(--info-bg)',
        color: 'var(--info)',
        border: 'var(--info-border)',
      };
    }
    if (hasAwb) {
      return {
        label: 'AWB Assigned',
        bg: 'var(--surface-raised)',
        color: 'var(--text-secondary)',
        border: 'var(--border-strong)',
      };
    }
    return {
      label: 'AWB Pending',
      bg: 'var(--surface-subtle)',
      color: 'var(--text-muted)',
      border: 'var(--border)',
    };
  };

  const badge = getStatusBadge();

  const steps = [
    {
      num: 1,
      title: 'Order Synced',
      meta: srOrderId ? `#${srOrderId}` : 'Pending sync',
      done: Boolean(srOrderId),
      current: Boolean(srOrderId) && !hasAwb,
    },
    {
      num: 2,
      title: 'AWB Assigned',
      meta: hasAwb ? (order.carrier || 'Courier partner') : 'Awaiting courier',
      done: hasAwb,
      current: hasAwb && !isPickedUp,
    },
    {
      num: 3,
      title: 'In Transit',
      meta: isPickedUp ? 'Handed to courier' : 'Pending dispatch',
      done: isPickedUp,
      current: isPickedUp && !isDelivered && !isNdr && !isRto,
    },
    {
      num: 4,
      title: 'Delivered',
      meta: isDelivered ? 'Handover complete' : isRto ? 'RTO returning' : isNdr ? 'NDR flagged' : 'Pending delivery',
      done: isDelivered,
      current: isDelivered,
    },
  ];

  return (
    <div className="card" style={{ padding: '1.25rem', marginBottom: '1.5rem' }}>
      {/* Header bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem',
          paddingBottom: '0.875rem',
          borderBottom: '1px solid var(--border)',
          marginBottom: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <div
            style={{
              width: '28px',
              height: '28px',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--surface-raised)',
              color: 'var(--text-secondary)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Truck size={15} strokeWidth={1.5} />
          </div>
          <div>
            <h2 style={{ fontSize: '0.9375rem', fontWeight: 600, margin: 0, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
              Logistics & Fulfillment
            </h2>
            <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)' }}>
              Carrier dispatch and real-time transit telemetry
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {srOrderId && (
            <a
              href="https://app.shiprocket.in/orders"
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary"
              style={{
                height: '28px',
                fontSize: '0.75rem',
                padding: '0 0.55rem',
                textDecoration: 'none',
                gap: '0.25rem',
              }}
            >
              <span>Shiprocket</span>
              <ExternalLink size={11} strokeWidth={1.5} />
            </a>
          )}

          <button
            type="button"
            onClick={handleSyncStatus}
            disabled={syncing}
            className="btn btn-secondary"
            style={{ height: '28px', fontSize: '0.75rem', padding: '0 0.55rem', gap: '0.25rem' }}
          >
            {syncing ? <Spinner size="xs" /> : <RefreshCw size={11} strokeWidth={1.5} />}
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* 4-Column Key Shipment Metadata */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '0.75rem',
          padding: '0.875rem',
          background: 'var(--surface-subtle)',
          borderRadius: 'var(--radius-md)',
          border: '1px solid var(--border)',
          marginBottom: '1rem',
        }}
      >
        {/* 1. Shiprocket Order ID */}
        <div>
          <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: '0.2rem', fontWeight: 500 }}>
            Shiprocket ID
          </div>
          <div className="tabular-nums" style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-main)' }}>
            {srOrderId ? `#${srOrderId}` : '—'}
          </div>
        </div>

        {/* 2. Courier Partner */}
        <div>
          <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: '0.2rem', fontWeight: 500 }}>
            Courier Partner
          </div>
          <div style={{ fontWeight: 600, fontSize: '0.84rem', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {order.carrier || (hasAwb ? 'Shiprocket Partner' : 'Awaiting assignment')}
          </div>
        </div>

        {/* 3. Air Waybill (AWB) */}
        <div>
          <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: '0.2rem', fontWeight: 500 }}>
            AWB Tracking
          </div>
          {order.awbCode ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <span className="font-mono tabular-nums" style={{ fontWeight: 600, fontSize: '0.8125rem' }}>
                {order.awbCode}
              </span>
              <button
                type="button"
                onClick={() => copyToClipboard(order.awbCode)}
                className="icon-action-btn"
                style={{ width: '20px', height: '20px', borderRadius: 'var(--radius-xs)' }}
                title="Copy AWB number"
              >
                {copiedAwb ? <Check size={10} style={{ color: 'var(--success)' }} /> : <Copy size={10} />}
              </button>
            </div>
          ) : (
            <span style={{ fontSize: '0.8125rem', color: 'var(--text-muted)' }}>—</span>
          )}
        </div>

        {/* 4. Current Logistics Status */}
        <div>
          <div style={{ fontSize: '0.6875rem', color: 'var(--text-muted)', marginBottom: '0.2rem', fontWeight: 500 }}>
            Logistics Status
          </div>
          <span
            style={{
              display: 'inline-block',
              fontSize: '0.6875rem',
              fontWeight: 500,
              padding: '0.15rem 0.45rem',
              borderRadius: 'var(--radius-xs)',
              background: badge.bg,
              color: badge.color,
              border: `1px solid ${badge.border}`,
            }}
          >
            {badge.label}
          </span>
        </div>
      </div>

      {/* Stepper: Minimal & Connected */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '0.5rem',
          marginBottom: '1rem',
        }}
      >
        {steps.map((s, idx) => (
          <div
            key={s.num}
            style={{
              padding: '0.625rem 0.75rem',
              borderRadius: 'var(--radius-sm)',
              background: s.done ? 'var(--surface)' : 'var(--surface-subtle)',
              border: s.done ? '1px solid var(--border-strong)' : '1px solid var(--border)',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.15rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              {s.done ? (
                <CheckCircle2 size={13} style={{ color: 'var(--text-main)', flexShrink: 0 }} />
              ) : (
                <div
                  style={{
                    width: '12px',
                    height: '12px',
                    borderRadius: '50%',
                    border: '1.5px solid var(--border-strong)',
                    flexShrink: 0,
                  }}
                />
              )}
              <span
                style={{
                  fontSize: '0.75rem',
                  fontWeight: s.done ? 600 : 500,
                  color: s.done ? 'var(--text-main)' : 'var(--text-muted)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {s.title}
              </span>
            </div>
            <div
              className="tabular-nums"
              style={{
                fontSize: '0.6875rem',
                color: 'var(--text-muted)',
                paddingLeft: '1.15rem',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {s.meta}
            </div>
          </div>
        ))}
      </div>

      {/* RTO Alert Banner */}
      {isRto && (
        <div
          style={{
            background: 'var(--warning-bg)',
            border: '1px solid var(--warning-border)',
            borderRadius: 'var(--radius-sm)',
            padding: '0.625rem 0.875rem',
            marginBottom: '0.875rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <RotateCcw size={14} style={{ color: 'var(--warning)', flexShrink: 0 }} />
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            <strong>Return to Origin:</strong> Parcel undeliverable, returning to origin warehouse dock.
          </div>
        </div>
      )}

      {/* NDR Exception Banner */}
      {isNdr && (
        <div
          style={{
            background: 'var(--danger-bg)',
            border: '1px solid var(--danger-border)',
            borderRadius: 'var(--radius-sm)',
            padding: '0.625rem 0.875rem',
            marginBottom: '0.875rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <AlertCircle size={14} style={{ color: 'var(--danger)', flexShrink: 0 }} />
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
            <strong>Non-Delivery Report:</strong> Courier reported customer unreachable or delivery reattempt required.
          </div>
        </div>
      )}

      {/* Checkpoints & Tracking History */}
      <div style={{ borderTop: '1px solid var(--border)', paddingTop: '0.75rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '0.5rem',
          }}
        >
          <span style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Transit Activity
          </span>
          {trackingData?.etd && (
            <span className="tabular-nums" style={{ fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
              Est. Delivery: {new Date(trackingData.etd).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
            </span>
          )}
        </div>

        {loadingTracking ? (
          <div style={{ padding: '0.875rem', textAlign: 'center' }}>
            <Spinner size="xs" />
            <div style={{ marginTop: '0.25rem', fontSize: '0.6875rem', color: 'var(--text-muted)' }}>
              Checking carrier scans...
            </div>
          </div>
        ) : trackingData?.activities && trackingData.activities.length > 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingTop: '0.25rem' }}>
            {trackingData.activities.map((act: any, idx: number) => (
              <div key={idx} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.5rem', fontSize: '0.75rem' }}>
                <MapPin size={12} style={{ color: 'var(--text-muted)', flexShrink: 0, marginTop: '2px' }} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 500, color: 'var(--text-main)' }}>{act.activity}</div>
                  <div className="tabular-nums" style={{ color: 'var(--text-muted)', fontSize: '0.6875rem' }}>
                    {act.location ? `${act.location} · ` : ''}{new Date(act.date).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--text-muted)', lineHeight: 1.4 }}>
            {hasAwb
              ? `Registered with ${order.carrier || 'courier partner'} (AWB: ${order.awbCode}). Checkpoints update as scans occur at dispatch hubs.`
              : `Order registered with Shiprocket ${srOrderId ? `(#${srOrderId})` : ''}. Tracking updates will appear once courier is assigned.`}
          </p>
        )}
      </div>
    </div>
  );
}
