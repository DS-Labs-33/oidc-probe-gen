'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Loader2, CheckCircle, AlertCircle } from 'lucide-react';
import { useSessionStore } from '../../../store';
import { routes } from '../../../routes';
import styles from './page.module.css';

export default function SignInPage() {
  const router = useRouter();
  const session = useSessionStore();
  const otpInputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const firstNameInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<'PHONE' | 'OTP' | 'PROFILE'>('PHONE');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [resendCountdown, setResendCountdown] = useState(0);

  const showError = useCallback((msg: string | null) => {
    setInfoMessage(null);
    setErrorMessage(msg);
  }, []);

  const showInfo = useCallback((msg: string | null) => {
    setErrorMessage(null);
    setInfoMessage(msg);
  }, []);

  useEffect(() => {
    if (!errorMessage) return;
    const timer = window.setTimeout(() => setErrorMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [errorMessage]);

  useEffect(() => {
    if (!infoMessage) return;
    const timer = window.setTimeout(() => setInfoMessage(null), 4000);
    return () => window.clearTimeout(timer);
  }, [infoMessage]);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = window.setTimeout(() => setResendCountdown((current) => current - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendCountdown]);

  useEffect(() => {
    if (step === 'OTP') {
      const timer = window.setTimeout(() => otpInputsRef.current[0]?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
    if (step === 'PROFILE') {
      const timer = window.setTimeout(() => firstNameInputRef.current?.focus(), 80);
      return () => window.clearTimeout(timer);
    }
  }, [step]);

  const getPostSignInPath = () => {
    if (typeof window === 'undefined') return routes.public.home;
    const searchParams = new URLSearchParams(window.location.search);
    const requestedParam = searchParams.get('next') || searchParams.get('redirect');
    const sessionNext = window.sessionStorage?.getItem('post_auth_redirect');
    const targetPath = requestedParam || sessionNext;

    if (sessionNext) {
      try {
        window.sessionStorage.removeItem('post_auth_redirect');
      } catch {}
    }

    if (
      targetPath &&
      targetPath.startsWith('/') &&
      !targetPath.startsWith('//') &&
      !targetPath.includes('\\') &&
      targetPath !== routes.auth.signIn &&
      !targetPath.startsWith(`${routes.auth.signIn}?`) &&
      !targetPath.startsWith(`${routes.auth.signIn}/`)
    ) {
      return targetPath;
    }

    return routes.public.home;
  };

  useEffect(() => {
    if (session.isAuthenticated) {
      if (session.user?.firstName) {
        router.replace(getPostSignInPath());
      } else {
        setStep('PROFILE');
      }
    }
  }, [session.isAuthenticated, session.user?.firstName, router]);

  const handlePhoneSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const cleaned = phoneNumber.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      showError('Please enter a valid 10-digit mobile number');
      return;
    }

    const formattedPhone = `+91${cleaned}`;

    try {
      setLoading(true);
      const res = await session.sendOtp(formattedPhone);
      setOtpDigits(res.devOtp ? res.devOtp.split('') : ['', '', '', '', '', '']);
      showInfo(res.devOtp ? `Development test code: ${res.devOtp}` : res.message);
      setResendCountdown(60);
      setStep('OTP');
    } catch (err: any) {
      showError(err?.message || 'Failed to send verification code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const otp = otpDigits.join('');
    if (otp.length < 6) {
      showError('Please enter all 6 digits of the OTP');
      return;
    }

    const cleaned = phoneNumber.replace(/\D/g, '');
    const formattedPhone = `+91${cleaned}`;

    try {
      setLoading(true);
      const user = await session.verifyOtp(formattedPhone, otp);
      if (!user.firstName) {
        setStep('PROFILE');
        showInfo('Mobile verified. Enter your details below.');
      } else {
        router.replace(getPostSignInPath());
      }
    } catch (err: any) {
      showError(err?.message || 'Invalid or expired OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!firstName.trim()) {
      showError('Please enter your first name');
      return;
    }

    try {
      setLoading(true);
      await session.updateProfile({
        firstName: firstName.trim(),
        lastName: lastName.trim() || undefined,
        email: email.trim() || undefined,
        dob: dob || undefined,
      });
      router.replace(getPostSignInPath());
    } catch (err: any) {
      showError(err?.message || 'Could not save profile details. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipProfile = () => {
    router.replace(getPostSignInPath());
  };

  const handleResendOtp = async () => {
    if (resendCountdown > 0 || loading) return;

    try {
      setLoading(true);
      const cleaned = phoneNumber.replace(/\D/g, '');
      const formattedPhone = `+91${cleaned}`;
      const result = await session.resendOtp(formattedPhone);
      setOtpDigits(result.devOtp ? result.devOtp.split('') : ['', '', '', '', '', '']);
      showInfo(result.devOtp ? `Development test code: ${result.devOtp}` : result.message);
      setResendCountdown(60);
      otpInputsRef.current[0]?.focus();
    } catch (err: any) {
      showError(err?.message || 'Could not resend the code. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const updateOtpDigit = (index: number, value: string) => {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...otpDigits];
    next[index] = digit;
    setOtpDigits(next);

    if (digit && index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const getStepIntro = () => {
    switch (step) {
      case 'PHONE':
        return {
          eyebrow: 'DClub · Account',
          title: 'Login / Register',
          description: 'Use your mobile number to log in or create your account.',
        };
      case 'OTP':
        return {
          eyebrow: 'DClub · Verification',
          title: 'Check your phone',
          description: `Enter the six-digit code sent to +91 ${phoneNumber || session.user?.phone?.replace('+91', '') || ''}.`,
        };
      case 'PROFILE':
        return {
          eyebrow: 'DClub · Profile',
          title: 'Complete your profile',
          description: 'Tell us your name so we can personalize your experience and order delivery.',
        };
    }
  };

  const intro = getStepIntro();

  return (
    <main className={styles.signInPage}>
      <div className={styles.layout}>
        <section className={styles.intro}>
          <p className={styles.eyebrow}>{intro.eyebrow}</p>
          <h1 className={styles.title}>{intro.title}</h1>
          <p className={styles.description}>{intro.description}</p>
        </section>

        <section className={styles.formSection} aria-label="Login or register">
          <div className={styles.formContainer}>
            <p className={styles.formHeading}>
              {step === 'PHONE' && 'Continue with mobile'}
              {step === 'OTP' && 'Verification code'}
              {step === 'PROFILE' && 'Personal details'}
            </p>

          {errorMessage && (
            <div className={`${styles.notice} ${styles.error}`} role="alert">
              <AlertCircle size={16} strokeWidth={1.5} className={styles.noticeIcon} />
              <span>{errorMessage}</span>
            </div>
          )}

          {infoMessage && (
            <div className={`${styles.notice} ${styles.info}`} role="status">
              <CheckCircle size={16} strokeWidth={1.5} className={styles.noticeIcon} />
              <span>{infoMessage}</span>
            </div>
          )}

          {step === 'PHONE' && (
            <form onSubmit={handlePhoneSubmit} className={styles.form}>
              <label className={styles.field}>
                <span className={styles.label}>Mobile number</span>
                <div className={styles.phoneInputGroup}>
                  <span className={styles.countryCode} aria-hidden="true">+91</span>
                  <input
                    className={styles.phoneInput}
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    pattern="[6-9][0-9]{9}"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, '').slice(0, 10))}
                    placeholder="10-digit mobile number"
                    aria-label="10-digit Indian mobile number"
                    required
                  />
                </div>
              </label>

              <button
                type="submit"
                disabled={loading}
                className={styles.submitButton}
              >
                {loading ? <Loader2 className={styles.spinner} size={16} strokeWidth={1.5} /> : <ArrowRight size={16} strokeWidth={1.5} />}
                {loading ? 'Sending OTP...' : 'Continue'}
              </button>
            </form>
          )}

          {step === 'OTP' && (
            <form onSubmit={handleOtpSubmit} className={styles.form}>
              <div className={styles.field}>
                <span className={styles.label}>6-digit code</span>
                <div className={styles.otpGroup}>
                  {otpDigits.map((digit, index) => (
                    <input
                      key={index}
                      className={styles.otpInput}
                      ref={(el) => {
                        otpInputsRef.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      autoComplete="one-time-code"
                      value={digit}
                      onChange={(e) => updateOtpDigit(index, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Backspace' && !digit && index > 0) {
                          otpInputsRef.current[index - 1]?.focus();
                        }
                      }}
                      aria-label={`OTP digit ${index + 1}`}
                    />
                  ))}
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className={styles.submitButton}
              >
                {loading ? <Loader2 className={styles.spinner} size={16} strokeWidth={1.5} /> : <ArrowRight size={16} strokeWidth={1.5} />}
                {loading ? 'Verifying...' : 'Verify & Continue'}
              </button>

              <button
                type="button"
                onClick={handleResendOtp}
                disabled={loading || resendCountdown > 0}
                className={styles.resendButton}
              >
                {resendCountdown > 0
                  ? `Resend code in 00:${String(resendCountdown).padStart(2, '0')}`
                  : 'Resend code'}
              </button>

              <button
                type="button"
                onClick={() => setStep('PHONE')}
                className={styles.changeNumberButton}
              >
                Change mobile number
              </button>
            </form>
          )}

          {step === 'PROFILE' && (
            <form onSubmit={handleProfileSubmit} className={styles.form}>
              <div className={styles.formRow}>
                <label className={styles.field}>
                  <span className={styles.label}>First name *</span>
                  <input
                    ref={firstNameInputRef}
                    className={styles.textInput}
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    placeholder="e.g. Priya"
                    autoComplete="given-name"
                    required
                  />
                </label>
                <label className={styles.field}>
                  <span className={styles.label}>Last name (optional)</span>
                  <input
                    className={styles.textInput}
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    placeholder="e.g. Sharma"
                    autoComplete="family-name"
                  />
                </label>
              </div>

              <label className={styles.field}>
                <span className={styles.label}>Email address (optional)</span>
                <input
                  className={styles.textInput}
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="e.g. priya@example.com"
                  autoComplete="email"
                />
              </label>

              <label className={styles.field}>
                <span className={styles.label}>Date of birth (optional)</span>
                <input
                  className={styles.textInput}
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  max={new Date().toISOString().split('T')[0]}
                />
              </label>

              <button
                type="submit"
                disabled={loading}
                className={styles.submitButton}
              >
                {loading ? <Loader2 className={styles.spinner} size={16} strokeWidth={1.5} /> : <ArrowRight size={16} strokeWidth={1.5} />}
                {loading ? 'Saving Profile...' : 'Complete Profile & Continue'}
              </button>

              <button
                type="button"
                onClick={handleSkipProfile}
                className={styles.skipButton}
              >
                Skip for now
              </button>
            </form>
          )}
          </div>
        </section>
      </div>
    </main>
  );
}
