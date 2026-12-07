'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../api';
import { useDialog } from '../../components/ui/DialogContext';
import { CreditCard, ExternalLink, RefreshCw, Search, Truck } from 'lucide-react';

interface PhonePeStatus {
  configured: boolean;
  environment: 'SANDBOX' | 'PRODUCTION';
  webhookConfigured: boolean;
  message: string;
}

interface ShiprocketStatus {
  configured: boolean;
  authenticated: boolean;
  email: string | null;
  message: string;
  tokenExpiry?: string;
}

type IntegrationTab = 'phonepe' | 'shiprocket';

export default function IntegrationsTestingPage() {
  const dialog = useDialog();
  const [activeTab, setActiveTab] = useState<IntegrationTab>('phonepe');
  const [phonePeStatus, setPhonePeStatus] = useState<PhonePeStatus | null>(null);
  const [shiprocketStatus, setShiprocketStatus] = useState<ShiprocketStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [checkPincode, setCheckPincode] = useState('395007');
  const [checkingServiceability, setCheckingServiceability] = useState(false);
  const [serviceabilityResult, setServiceabilityResult] = useState<any>(null);
  const [trackingIdentifier, setTrackingIdentifier] = useState('');
  const [fetchingTracking, setFetchingTracking] = useState(false);
  const [trackingResult, setTrackingResult] = useState<any>(null);

  const fetchIntegrationsState = useCallback(async () => {
    const [phonePeResponse, shiprocketResponse] = await Promise.allSettled([
      apiClient.get<{ data: PhonePeStatus }>('/checkout/phonepe/status'),
      apiClient.get<{ data: ShiprocketStatus }>('/shipping/shiprocket/test-connection'),
    ]);

    if (phonePeResponse.status === 'fulfilled' && phonePeResponse.value?.data) {
      setPhonePeStatus(phonePeResponse.value.data);
    }
    if (shiprocketResponse.status === 'fulfilled' && shiprocketResponse.value?.data) {
      setShiprocketStatus(shiprocketResponse.value.data);
    }
  }, []);

  useEffect(() => {
    void fetchIntegrationsState().finally(() => setLoadingStatus(false));
  }, [fetchIntegrationsState]);

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      await fetchIntegrationsState();
      dialog.showDialog({
        type: 'info',
        title: 'Configuration refreshed',
        message: 'This check does not create a payment or shipment.',
      });
    } catch (err: any) {
      dialog.error({ title: 'Refresh failed', message: err?.message || 'Could not refresh integration status.' });
    } finally {
      setRefreshing(false);
    }
  };

  const handleCheckServiceability = async () => {
    try {
      setCheckingServiceability(true);
      setServiceabilityResult(null);
      const response = await apiClient.post<{ data: any }>('/shipping/serviceability', {
        deliveryPincode: checkPincode.trim(),
      });
      setServiceabilityResult(response?.data || response);
    } catch (err: any) {
      setServiceabilityResult({ error: err?.message || 'Serviceability request failed.' });
    } finally {
      setCheckingServiceability(false);
    }
  };

  const handleFetchTracking = async () => {
    if (!trackingIdentifier.trim()) return;
    try {
      setFetchingTracking(true);
      setTrackingResult(null);
      const response = await apiClient.get<{ data: any }>(`/shipping/track/${encodeURIComponent(trackingIdentifier.trim())}`);
      setTrackingResult(response?.data || response);
    } catch (err: any) {
      setTrackingResult({ error: err?.message || 'Tracking request failed.' });
    } finally {
      setFetchingTracking(false);
    }
  };

  const panelStyle: React.CSSProperties = {
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: '0.625rem',
    padding: '1.5rem',
  };

  const statusDot = (active: boolean) => ({
    display: 'inline-block',
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    background: active ? '#10b981' : '#f59e0b',
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Integrations & Carrier Diagnostics</h1>
          <p className="page-subtitle">
            Payment gateway configuration and Shiprocket shipping lookups. No test orders are created here.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.25rem', background: 'var(--surface-raised)', padding: '0.2rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }}>
          {([
            ['phonepe', 'PhonePe PG', CreditCard],
            ['shiprocket', 'Shiprocket Carrier', Truck],
          ] as const).map(([tab, label, Icon]) => (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              style={{
                padding: '0.35rem 0.75rem',
                fontSize: '0.75rem',
                fontWeight: 500,
                borderRadius: 'var(--radius-xs)',
                border: 'none',
                cursor: 'pointer',
                background: activeTab === tab ? '#ffffff' : 'transparent',
                color: activeTab === tab ? 'var(--text-main)' : 'var(--text-muted)',
                boxShadow: activeTab === tab ? 'var(--shadow-sm)' : 'none',
                display: 'flex',
                alignItems: 'center',
                gap: '0.35rem',
              }}
            >
              <Icon size={13} strokeWidth={1.5} /> {label}
            </button>
          ))}
        </div>
      </div>

      <div className="page-container" style={{ maxWidth: '1200px' }}>

      {activeTab === 'phonepe' && (
        <section style={{ ...panelStyle, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={statusDot(Boolean(phonePeStatus?.configured))} />
                <h2 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0 }}>PhonePe Standard Checkout</h2>
              </div>
              <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', margin: '0.35rem 0 0' }}>
                {loadingStatus ? 'Checking configuration...' : phonePeStatus?.message || 'PhonePe configuration is unavailable.'}
              </p>
            </div>
            <button type="button" onClick={handleRefresh} disabled={refreshing} className="btn btn-outline" style={{ height: '36px', gap: '0.4rem' }}>
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh status
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Environment</div>
              <div style={{ fontWeight: 600, marginTop: '0.25rem' }}>{phonePeStatus?.environment || 'Unknown'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Server credentials</div>
              <div style={{ fontWeight: 600, marginTop: '0.25rem' }}>{phonePeStatus?.configured ? 'Present' : 'Missing'}</div>
            </div>
            <div>
              <div style={{ fontSize: '0.725rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>SHA callback credentials</div>
              <div style={{ fontWeight: 600, marginTop: '0.25rem' }}>{phonePeStatus?.webhookConfigured ? 'Present' : 'Missing'}</div>
            </div>
          </div>

          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.825rem' }}>
            Configuration presence is not a live credential test. Use the PhonePe merchant UAT setup to verify success, failure, pending, callback, and reconciliation scenarios.
          </p>
          <a
            href="https://developer.phonepe.com/payment-gateway/uat-testing-go-live/uat-sandbox"
            target="_blank"
            rel="noreferrer"
            className="btn btn-secondary"
            style={{ alignSelf: 'flex-start', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
          >
            PhonePe UAT guide <ExternalLink size={14} />
          </a>
        </section>
      )}

      {activeTab === 'shiprocket' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          <section style={{ ...panelStyle, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '1rem' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <span style={statusDot(Boolean(shiprocketStatus?.authenticated))} />
                <h2 style={{ fontSize: '1.05rem', fontWeight: 600, margin: 0 }}>Shiprocket connectivity</h2>
              </div>
              <p style={{ fontSize: '0.825rem', color: 'var(--text-muted)', margin: '0.35rem 0 0' }}>
                {shiprocketStatus?.message || 'Checking configuration...'}
              </p>
            </div>
            <button type="button" onClick={handleRefresh} disabled={refreshing} className="btn btn-outline" style={{ height: '36px', gap: '0.4rem' }}>
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh status
            </button>
          </section>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.5rem' }}>
            <section style={panelStyle}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 600, margin: '0 0 0.25rem' }}>PIN-code serviceability</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 1.25rem' }}>Check courier availability for the configured pickup location.</p>
              <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <input type="text" className="form-input" value={checkPincode} onChange={(event) => setCheckPincode(event.target.value)} placeholder="6-digit delivery PIN" />
                <button type="button" onClick={handleCheckServiceability} disabled={checkingServiceability || checkPincode.length !== 6} className="btn btn-primary" style={{ minWidth: '110px', gap: '0.35rem' }}>
                  <Search size={14} /> Check
                </button>
              </div>
              {serviceabilityResult && <pre style={{ background: '#18181b', color: '#e4e4e7', padding: '0.85rem', borderRadius: '0.375rem', fontSize: '0.75rem', overflowX: 'auto', maxHeight: '240px' }}>{JSON.stringify(serviceabilityResult, null, 2)}</pre>}
            </section>

            <section style={panelStyle}>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 600, margin: '0 0 0.25rem' }}>Shipment tracking</h2>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '0 0 1.25rem' }}>Look up an AWB or supported shipment reference.</p>
              <div style={{ display: 'flex', gap: '0.75rem', marginBottom: '1.25rem' }}>
                <input type="text" className="form-input" value={trackingIdentifier} onChange={(event) => setTrackingIdentifier(event.target.value)} placeholder="AWB or shipment reference" />
                <button type="button" onClick={handleFetchTracking} disabled={fetchingTracking || !trackingIdentifier.trim()} className="btn btn-primary" style={{ minWidth: '110px', gap: '0.35rem' }}>
                  <Truck size={14} /> Track
                </button>
              </div>
              {trackingResult && <pre style={{ background: '#18181b', color: '#e4e4e7', padding: '0.85rem', borderRadius: '0.375rem', fontSize: '0.75rem', overflowX: 'auto', maxHeight: '240px' }}>{JSON.stringify(trackingResult, null, 2)}</pre>}
            </section>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}