'use client';

import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiClient } from '../../api';
import { useDialog } from '../../components/ui/DialogContext';
import { AlertCircle, CheckCircle2, Clock, Megaphone, Percent, Save } from 'lucide-react';
import { LoadingBlock } from '../../components/ui/Spinner';

interface StorewideOffer {
  id: string;
  code: string;
  type: 'PERCENTAGE';
  value: number;
  min_order_value: number;
  max_discount_amount: number | null;
  usage_limit: number | null;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  is_storewide_auto_apply: boolean;
  user_id?: string | null;
}

interface SiteSettings {
  offer_bar_enabled?: boolean;
  offer_bar_text?: string;
}

const cardStyle: React.CSSProperties = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-lg)',
  padding: '1.5rem',
  boxShadow: 'var(--shadow-sm)',
};

const fieldStyle: React.CSSProperties = {
  width: '100%',
  height: '36px',
  padding: '0 0.75rem',
  border: '1px solid var(--border-strong)',
  borderRadius: 'var(--radius-sm)',
  background: 'var(--surface)',
  color: 'var(--text-main)',
  font: 'inherit',
  fontSize: '0.84rem',
  boxSizing: 'border-box',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  marginBottom: '0.35rem',
  color: 'var(--text-main)',
  fontSize: '0.8125rem',
  fontWeight: 500,
};

function toDateInputValue(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toISOString().slice(0, 10);
}

function getOfferStatus(offer: StorewideOffer | null): { label: string; color: string; background: string; border: string } {
  if (!offer || !offer.is_active) {
    return { label: 'Paused', color: 'var(--text-secondary)', background: 'var(--surface-raised)', border: '1px solid var(--border)' };
  }

  const now = Date.now();
  if (offer.start_date && new Date(offer.start_date).getTime() > now) {
    return { label: 'Scheduled', color: 'var(--warning)', background: 'var(--warning-bg)', border: '1px solid var(--warning-border)' };
  }
  if (offer.end_date && new Date(offer.end_date).getTime() < now) {
    return { label: 'Ended', color: 'var(--danger)', background: 'var(--danger-bg)', border: '1px solid var(--danger-border)' };
  }
  return { label: 'Active', color: 'var(--success)', background: 'var(--success-bg)', border: '1px solid var(--success-border)' };
}

export default function OffersManagementPage() {
  const dialog = useDialog();
  const [offer, setOffer] = useState<StorewideOffer | null>(null);
  const [discountPercent, setDiscountPercent] = useState('10');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [offerEnabled, setOfferEnabled] = useState(false);
  const [barEnabled, setBarEnabled] = useState(false);
  const [barText, setBarText] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [offerSaving, setOfferSaving] = useState(false);
  const [barSaving, setBarSaving] = useState(false);
  const [offerError, setOfferError] = useState<string | null>(null);
  const [barError, setBarError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [couponResponse, settingsResponse] = await Promise.all([
        apiClient.get<{ data: StorewideOffer[] }>('/admin/coupons'),
        apiClient.get<{ data: SiteSettings }>('/admin/settings'),
      ]);

      const currentOffer = couponResponse.data.find((coupon) => coupon.is_storewide_auto_apply) ?? null;
      const settings = settingsResponse.data ?? {};
      setOffer(currentOffer);
      setDiscountPercent(currentOffer ? String(Number(currentOffer.value)) : '10');
      setStartsOn(toDateInputValue(currentOffer?.start_date));
      setEndsOn(toDateInputValue(currentOffer?.end_date));
      setOfferEnabled(Boolean(currentOffer?.is_active));
      setBarEnabled(Boolean(settings.offer_bar_enabled));
      setBarText(typeof settings.offer_bar_text === 'string' ? settings.offer_bar_text : '');
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load offer settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const saveOffer = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setOfferError(null);

    const value = Number(discountPercent);
    if (!Number.isFinite(value) || value <= 0 || value > 100) {
      setOfferError('Enter a discount from 0.01% to 100%.');
      return;
    }
    if (startsOn && endsOn && endsOn < startsOn) {
      setOfferError('The end date must be the same as or after the start date.');
      return;
    }

    const payload = {
      type: 'PERCENTAGE',
      value,
      min_order_value: 0,
      max_discount_amount: '',
      usage_limit: '',
      start_date: startsOn ? new Date(`${startsOn}T00:00:00.000Z`).toISOString() : null,
      end_date: endsOn ? new Date(`${endsOn}T23:59:59.999Z`).toISOString() : null,
      is_active: offerEnabled,
    };

    try {
      setOfferSaving(true);
      if (offer?.id) {
        await apiClient.put(`/admin/coupons/${offer.id}`, payload);
      } else {
        await apiClient.post('/admin/coupons', {
          ...payload,
          code: 'STOREWIDE',
          is_storewide_auto_apply: true,
        });
      }
      await loadData();
      dialog.success({
        title: 'Discount Updated',
        message: offerEnabled ? 'Storewide discount is now live.' : 'Storewide discount is currently paused.',
      });
    } catch (error) {
      setOfferError(error instanceof Error ? error.message : 'Could not save storewide discount.');
    } finally {
      setOfferSaving(false);
    }
  };

  const saveOfferBar = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setBarError(null);

    if (barEnabled && !barText.trim()) {
      setBarError('Enter text to show in the announcement bar.');
      return;
    }

    try {
      setBarSaving(true);
      await apiClient.put('/admin/settings', {
        offer_bar_enabled: barEnabled,
        offer_bar_text: barText.trim(),
      });
      dialog.success({
        title: 'Offer Bar Saved',
        message: barEnabled ? 'Announcement bar will display on the storefront.' : 'Announcement bar is disabled.',
      });
    } catch (error) {
      setBarError(error instanceof Error ? error.message : 'Could not save the offer bar.');
    } finally {
      setBarSaving(false);
    }
  };

  const status = getOfferStatus(offer);

  if (loading) {
    return <LoadingBlock text="Loading storewide offers..." size="lg" minHeight="400px" />;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Storewide Offers & Announcement Bar</h1>
          <p className="page-subtitle">
            Set universal promotional discounts applied automatically at cart and storefront top bar text.
          </p>
        </div>
      </div>

      <div className="page-container" style={{ maxWidth: '1000px' }}>
        {loadError && (
          <div role="alert" style={{ ...cardStyle, display: 'flex', gap: '0.75rem', alignItems: 'center', color: 'var(--danger)', marginBottom: '1.5rem' }}>
            <AlertCircle size={18} strokeWidth={1.5} />
            <span style={{ flex: 1, fontSize: '0.84rem' }}>{loadError}</span>
            <button type="button" onClick={() => void loadData()} className="btn btn-secondary">
              Try again
            </button>
          </div>
        )}

        <div style={{ display: 'grid', gap: '1.5rem' }}>
          {/* Section 1: Storewide Discount */}
          <section style={cardStyle} aria-labelledby="storewide-offer-heading">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '1rem', marginBottom: '1.25rem' }}>
              <div>
                <h2 id="storewide-offer-heading" style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  Automatic Storewide Discount
                </h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                  Applies the percentage discount to every product’s active selling price across the catalog.
                </p>
              </div>
              <span
                className="badge"
                style={{
                  background: status.background,
                  color: status.color,
                  border: status.border,
                }}
              >
                {status.label}
              </span>
            </div>

            <form onSubmit={saveOffer}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                <div>
                  <label htmlFor="offer-discount" style={labelStyle}>Discount percentage</label>
                  <div style={{ position: 'relative' }}>
                    <input
                      id="offer-discount"
                      type="number"
                      min="0.01"
                      max="100"
                      step="0.01"
                      required
                      value={discountPercent}
                      onChange={(event) => setDiscountPercent(event.target.value)}
                      style={{ ...fieldStyle, paddingRight: '2rem' }}
                    />
                    <Percent size={14} strokeWidth={1.5} style={{ position: 'absolute', right: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                  </div>
                </div>
                <div>
                  <label htmlFor="offer-start" style={labelStyle}>Starts on <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                  <input id="offer-start" type="date" value={startsOn} onChange={(event) => setStartsOn(event.target.value)} style={fieldStyle} />
                </div>
                <div>
                  <label htmlFor="offer-end" style={labelStyle}>Ends on <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>(optional)</span></label>
                  <input id="offer-end" type="date" value={endsOn} onChange={(event) => setEndsOn(event.target.value)} style={fieldStyle} />
                </div>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '1.25rem', color: 'var(--text-main)', fontSize: '0.84rem', fontWeight: 500, cursor: 'pointer' }}>
                <input type="checkbox" checked={offerEnabled} onChange={(event) => setOfferEnabled(event.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)' }} />
                Enable storewide discount
              </label>
              <p style={{ margin: '0.25rem 0 0 1.5rem', color: 'var(--text-muted)', fontSize: '0.75rem' }}>
                Scheduled dates are honored automatically. Customer-entered coupon codes replace this offer at checkout.
              </p>

              {offerError && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.8125rem', marginTop: '0.75rem' }}>{offerError}</p>}
              
              <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border)', marginTop: '1.25rem', paddingTop: '1rem' }}>
                <button type="submit" disabled={offerSaving} className="btn btn-primary">
                  <Save size={13} strokeWidth={1.5} />
                  <span>{offerSaving ? 'Saving...' : 'Save Discount'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Section 2: Announcement Bar */}
          <section style={cardStyle} aria-labelledby="offer-bar-heading">
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem', marginBottom: '1rem' }}>
              <div style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, borderRadius: 'var(--radius-sm)', background: 'var(--surface-raised)', color: 'var(--text-secondary)', flexShrink: 0 }}>
                <Megaphone size={16} strokeWidth={1.5} />
              </div>
              <div>
                <h2 id="offer-bar-heading" style={{ margin: 0, fontSize: '0.9375rem', fontWeight: 600, color: 'var(--text-main)' }}>
                  Storefront Announcement Banner
                </h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.8125rem', color: 'var(--text-secondary)' }}>
                  Show a prominent notice across the very top of the customer storefront.
                </p>
              </div>
            </div>

            <form onSubmit={saveOfferBar}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-main)', fontSize: '0.84rem', fontWeight: 500, cursor: 'pointer' }}>
                <input type="checkbox" checked={barEnabled} onChange={(event) => setBarEnabled(event.target.checked)} style={{ width: 16, height: 16, accentColor: 'var(--primary)' }} />
                Show announcement banner during this offer
              </label>

              <div style={{ marginTop: '1rem' }}>
                <label htmlFor="offer-bar-text" style={labelStyle}>Banner message</label>
                <input
                  id="offer-bar-text"
                  type="text"
                  maxLength={180}
                  value={barText}
                  onChange={(event) => setBarText(event.target.value)}
                  placeholder="e.g. Festival Season: Extra 10% off all intimates and couture"
                  style={fieldStyle}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.35rem', color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                  <span>Banner stays hidden when the offer is paused or outside its dates.</span>
                  <span className="tabular-nums">{barText.length}/180</span>
                </div>
              </div>

              {barEnabled && barText.trim() && (
                <div
                  style={{
                    marginTop: '1rem',
                    padding: '0.625rem 1rem',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--primary)',
                    color: '#ffffff',
                    textAlign: 'center',
                    fontSize: '0.8125rem',
                    fontWeight: 500,
                  }}
                  aria-label="Offer bar preview"
                >
                  {barText.trim()}
                </div>
              )}

              {barError && <p role="alert" style={{ color: 'var(--danger)', fontSize: '0.8125rem', marginTop: '0.75rem' }}>{barError}</p>}
              
              <div style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border)', marginTop: '1.25rem', paddingTop: '1rem' }}>
                <button type="submit" disabled={barSaving} className="btn btn-primary">
                  <Save size={13} strokeWidth={1.5} />
                  <span>{barSaving ? 'Saving...' : 'Save Announcement'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Context Notes */}
          {offer?.is_active && (
            <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', padding: '0.75rem 1rem', borderRadius: 'var(--radius-sm)', background: 'var(--success-bg)', color: 'var(--success)', border: '1px solid var(--success-border)', fontSize: '0.8125rem' }}>
              <CheckCircle2 size={16} strokeWidth={1.5} style={{ marginTop: 2, flexShrink: 0 }} />
              <span>The discount uses the authoritative server pricing pipeline. Customer coupons replace automatic offers cleanly.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
