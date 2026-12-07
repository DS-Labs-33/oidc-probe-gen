'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminLogin } from '../../api/auth';
import { useDialog } from '../../components/ui/DialogContext';
import { ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const { error: showError } = useDialog();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawInput = phone.trim();
    if (!rawInput || !password) return showError({ title: 'Credentials Required', message: 'Enter your administrator phone number or email and password.' });

    setLoading(true);

    try {
      await adminLogin(rawInput, password);
      router.push('/');
    } catch (err: any) {
      showError({ title: 'Authentication Failed', message: err.message || 'Invalid credentials' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ height: '100vh', width: '100vw', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-color)', padding: '1.5rem' }}>
      <div
        className="card"
        style={{
          maxWidth: '380px',
          width: '100%',
          padding: '2rem',
          backgroundColor: '#ffffff',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--shadow-md)',
          border: '1px solid var(--border)',
          marginBottom: 0,
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
          <img
            src="/logo-horizontal.png"
            alt="DClub"
            style={{ height: '28px', width: 'auto', margin: '0 auto 0.75rem auto', display: 'block' }}
          />
          <h1 style={{ fontSize: '1.05rem', fontWeight: 600, color: 'var(--text-main)', margin: '0 0 0.25rem 0' }}>
            Merchant Control Center
          </h1>
          <p style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', margin: 0 }}>
            Sign in to manage DClub store operations
          </p>
        </div>
        
        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label className="form-label">Phone Number or Email</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210 or email"
              className="form-input"
              autoFocus
            />
          </div>
          
          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label className="form-label">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="form-input"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn btn-primary"
            style={{ width: '100%', height: '38px', fontSize: '0.84rem' }}
          >
            {loading ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>

        <div style={{ marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.4rem', color: 'var(--text-muted)', fontSize: '0.72rem' }}>
          <ShieldCheck size={13} strokeWidth={1.5} />
          <span>Encrypted PostgreSQL Admin Session</span>
        </div>
      </div>
    </div>
  );
}
