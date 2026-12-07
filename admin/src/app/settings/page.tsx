"use client";

import React, { useState, useEffect } from 'react';
import { apiClient } from '../../api';
import { useDialog } from '../../components/ui/DialogContext';
import { useFormSafety } from '../../components/ui/FormSafetyContext';
import { LoadingBlock } from '../../components/ui/Spinner';
import {
  Store,
  Mail,
  Phone,
  Globe,
  Share2,
  Save,
  RotateCcw,
  CheckCircle2,
  Building,
  MapPin,
  Truck,
  ShieldAlert
} from 'lucide-react';

interface StoreSettings {
  store_name: string;
  store_domain: string;
  company_name: string;
  address: string;
  contact_email: string;
  contact_phone: string;
  phone_display: string;
  instagram_handle: string;
  social_instagram: string;
  social_facebook: string;
  social_twitter: string;
  social_whatsapp: string;
  free_shipping_threshold: number;
  currency: string;
  maintenance_mode: boolean;
}

const defaultSettings: StoreSettings = {
  store_name: 'DClub',
  store_domain: 'thedclub.com',
  company_name: 'Krishiv Enterprise',
  address: 'Krishiv Enterprise, Surat, Gujarat, India',
  contact_email: 'support.dclub@gmail.com',
  contact_phone: '9913322088',
  phone_display: '+91 99133 22088',
  instagram_handle: 'dclub_brand',
  social_instagram: 'https://instagram.com/dclub_brand',
  social_facebook: 'https://facebook.com/dclub_brand',
  social_twitter: 'https://twitter.com/dclub_brand',
  social_whatsapp: 'https://wa.me/919913322088',
  free_shipping_threshold: 499,
  currency: 'INR',
  maintenance_mode: false,
};

export default function StoreSettingsPage() {
  const dialog = useDialog();
  const { setIsDirty } = useFormSafety();
  const [settings, setSettings] = useState<StoreSettings>(defaultSettings);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const initialSettingsRef = React.useRef<StoreSettings>(defaultSettings);

  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await apiClient.get<{ data: Record<string, any> }>('/admin/settings');
      if (res?.data) {
        const mapped: StoreSettings = {
          store_name: res.data.store_name ?? defaultSettings.store_name,
          store_domain: res.data.store_domain ?? defaultSettings.store_domain,
          company_name: res.data.company_name ?? defaultSettings.company_name,
          address: res.data.address ?? defaultSettings.address,
          contact_email: res.data.contact_email ?? defaultSettings.contact_email,
          contact_phone: res.data.contact_phone ?? defaultSettings.contact_phone,
          phone_display: res.data.phone_display ?? defaultSettings.phone_display,
          instagram_handle: res.data.instagram_handle ?? defaultSettings.instagram_handle,
          social_instagram: res.data.social_instagram ?? defaultSettings.social_instagram,
          social_facebook: res.data.social_facebook ?? defaultSettings.social_facebook,
          social_twitter: res.data.social_twitter ?? defaultSettings.social_twitter,
          social_whatsapp: res.data.social_whatsapp ?? defaultSettings.social_whatsapp,
          free_shipping_threshold: Number(res.data.free_shipping_threshold ?? defaultSettings.free_shipping_threshold),
          currency: res.data.currency ?? defaultSettings.currency,
          maintenance_mode: Boolean(res.data.maintenance_mode ?? defaultSettings.maintenance_mode),
        };
        setSettings(mapped);
        initialSettingsRef.current = mapped;
      }
    } catch (err) {
      console.error('Failed to load settings', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleChange = (field: keyof StoreSettings, value: any) => {
    setSettings((prev) => {
      const next = { ...prev, [field]: value };
      if (field === 'instagram_handle' && value) {
        next.social_instagram = `https://instagram.com/${value.replace(/^@/, '')}`;
      }
      if (field === 'contact_phone' && value && !prev.social_whatsapp) {
        const clean = value.replace(/\D/g, '');
        next.social_whatsapp = `https://wa.me/${clean.length === 10 ? '91' + clean : clean}`;
      }
      setIsDirty(true);
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiClient.put('/admin/settings', settings);
      initialSettingsRef.current = settings;
      setIsDirty(false);
      dialog.success({
        title: 'Settings Saved',
        message: 'Store settings have been updated and are active live across the website.',
      });
    } catch (err: any) {
      console.error('Failed to save settings', err);
      dialog.error({
        title: 'Error Saving Settings',
        message: err.message || 'An error occurred while saving store settings.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setSettings(initialSettingsRef.current);
    setIsDirty(false);
  };

  if (loading) {
    return <LoadingBlock text="Loading store settings..." size="lg" minHeight="400px" />;
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Store Settings & Legal Entity</h1>
          <p className="page-subtitle">
            Manage contact channels, business identity, and social links across the storefront.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.625rem' }}>
          <button
            type="button"
            onClick={handleReset}
            disabled={saving}
            className="btn btn-secondary"
          >
            <RotateCcw size={13} strokeWidth={1.5} />
            <span>Reset</span>
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn btn-primary"
          >
            <Save size={13} strokeWidth={1.5} />
            <span>{saving ? 'Saving...' : 'Save Settings'}</span>
          </button>
        </div>
      </div>

      <div className="page-container" style={{ maxWidth: '1000px' }}>

      <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: '2rem' }}>
        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '1.5rem', boxShadow: '0 1px 3px rgba(0, 0, 0, 0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid #f3f4f6' }}>
            <Store size={20} color="#111827" />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#111827', margin: 0 }}>Store Identity & Domain</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Store Name</label>
              <input
                type="text"
                value={settings.store_name}
                onChange={(e) => handleChange('store_name', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="DClub"
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Website Domain</label>
              <input
                type="text"
                value={settings.store_domain}
                onChange={(e) => handleChange('store_domain', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="thedclub.com"
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Company / Entity Name</label>
              <input
                type="text"
                value={settings.company_name}
                onChange={(e) => handleChange('company_name', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="Krishiv Enterprise"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Physical Operating Address</label>
              <input
                type="text"
                value={settings.address}
                onChange={(e) => handleChange('address', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="Krishiv Enterprise, Surat, Gujarat, India"
              />
            </div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid #f3f4f6' }}>
            <Mail size={20} color="#111827" />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#111827', margin: 0 }}>Customer Support & Contact Info</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Support Email</label>
              <input
                type="email"
                value={settings.contact_email}
                onChange={(e) => handleChange('contact_email', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="support.dclub@gmail.com"
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Contact Phone Number (10 Digits)</label>
              <input
                type="tel"
                value={settings.contact_phone}
                onChange={(e) => handleChange('contact_phone', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="9913322088"
                required
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Formatted Phone (Display)</label>
              <input
                type="text"
                value={settings.phone_display}
                onChange={(e) => handleChange('phone_display', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="+91 99133 22088"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>WhatsApp Direct Link</label>
              <input
                type="text"
                value={settings.social_whatsapp}
                onChange={(e) => handleChange('social_whatsapp', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="https://wa.me/919913322088"
              />
            </div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid #f3f4f6' }}>
            <Share2 size={20} color="#111827" />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#111827', margin: 0 }}>Social Media Links & Handles</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Instagram Handle</label>
              <input
                type="text"
                value={settings.instagram_handle}
                onChange={(e) => handleChange('instagram_handle', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="dclub_brand"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Instagram Full URL</label>
              <input
                type="url"
                value={settings.social_instagram}
                onChange={(e) => handleChange('social_instagram', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="https://instagram.com/dclub_brand"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Facebook Page URL</label>
              <input
                type="url"
                value={settings.social_facebook}
                onChange={(e) => handleChange('social_facebook', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="https://facebook.com/dclub_brand"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Twitter / X URL</label>
              <input
                type="url"
                value={settings.social_twitter}
                onChange={(e) => handleChange('social_twitter', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="https://twitter.com/dclub_brand"
              />
            </div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid #f3f4f6' }}>
            <Truck size={20} color="#111827" />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#111827', margin: 0 }}>Commerce Settings</h2>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Free Shipping Threshold (₹)</label>
              <input
                type="number"
                value={settings.free_shipping_threshold}
                onChange={(e) => handleChange('free_shipping_threshold', Number(e.target.value))}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="499"
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.875rem', fontWeight: 500, color: '#374151', marginBottom: '0.375rem' }}>Default Currency</label>
              <input
                type="text"
                value={settings.currency}
                onChange={(e) => handleChange('currency', e.target.value)}
                style={{ width: '100%', padding: '0.625rem 0.875rem', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '0.95rem' }}
                placeholder="INR"
                disabled
              />
            </div>
          </div>
        </div>

        <div style={{ backgroundColor: '#ffffff', border: '1px solid #e5e7eb', borderRadius: '12px', padding: '1.5rem', boxShadow: '0 1px 3px rgba(0,0,0,0.02)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1.25rem', paddingBottom: '0.75rem', borderBottom: '1px solid #f3f4f6' }}>
            <ShieldAlert size={20} color={settings.maintenance_mode ? '#ef4444' : '#111827'} />
            <h2 style={{ fontSize: '1.15rem', fontWeight: 600, color: '#111827', margin: 0 }}>System Maintenance</h2>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '1rem', backgroundColor: settings.maintenance_mode ? '#fef2f2' : '#f9fafb', borderRadius: '8px', border: `1px solid ${settings.maintenance_mode ? '#fecaca' : '#e5e7eb'}` }}>
            <div>
              <div style={{ fontWeight: 600, color: settings.maintenance_mode ? '#991b1b' : '#111827', fontSize: '0.95rem' }}>
                Maintenance Mode
              </div>
              <div style={{ fontSize: '0.85rem', color: settings.maintenance_mode ? '#b91c1c' : '#6b7280', marginTop: '0.25rem' }}>
                {settings.maintenance_mode
                  ? 'Active: Public store requests are blocked with HTTP 503 while the admin panel remains accessible.'
                  : 'Disabled: Storefront and public API are operational.'}
              </div>
            </div>
            <label style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', position: 'relative' }}>
              <input
                type="checkbox"
                checked={settings.maintenance_mode}
                onChange={(e) => handleChange('maintenance_mode', e.target.checked)}
                style={{ width: '20px', height: '20px', cursor: 'pointer', accentColor: '#111827' }}
              />
            </label>
          </div>
        </div>
      </form>
      </div>
    </div>
  );
}
