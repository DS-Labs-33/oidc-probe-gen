'use client';

import React, { useState, useEffect, useRef, Suspense } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter, useSearchParams } from 'next/navigation';
import { formatCurrency } from '@dclub/utils';
import type { Address } from '@dclub/types';
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Lock,
  CreditCard,
  Banknote,
  AlertCircle,
  ShoppingBag,
  MapPin,
  ChevronRight,
  Home,
  Briefcase,
  Phone,
  Plus,
  Loader2,
  Edit2,
  RefreshCw,
} from 'lucide-react';
import { routes } from '../../routes';
import { useCartStore, useSessionStore } from '../../store';
import { checkoutService } from '../../services';
import { AddressModal } from '../../components/AddressModal';
import styles from './page.module.css';

type CheckoutStep = 'SELECT' | 'REVIEW';

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = useSessionStore();
  const { items, summary, appliedCoupon, clearCart, syncCart, hasUnavailableItems, isLoading: isCartLoading, isHydrated: isCartHydrated } = useCartStore();

  const [step, setStep] = useState<CheckoutStep>('SELECT');
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'ONLINE' | 'COD'>('ONLINE');
  const [customerNotes, setCustomerNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Payment Failure & Verification States
  const [isOrderSuccess, setIsOrderSuccess] = useState(false);
  const [failureDialog, setFailureDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    orderId?: string;
    orderNumber?: string;
    amount?: number;
    isCancelled?: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
  });
  const [isVerifyingPayment, setIsVerifyingPayment] = useState(false);

  // Address Modal State
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);

  // Cart Validation / Discrepancy State
  const [hasCartDiscrepancy, setHasCartDiscrepancy] = useState(false);
  const [discrepancyMessages, setDiscrepancyMessages] = useState<string[]>([]);
  const [isValidatingCart, setIsValidatingCart] = useState(true);

  // Authentication Guard
  useEffect(() => {
    if (!session.isLoading && !session.isAuthenticated) {
      try {
        window.sessionStorage?.setItem('post_auth_redirect', routes.public.checkout);
      } catch {}
      router.replace(`${routes.auth.signIn}?next=${encodeURIComponent(routes.public.checkout)}`);
    }
  }, [session.isLoading, session.isAuthenticated, router]);

  // Preflight cart validation
  const hasValidatedRef = useRef(false);
  useEffect(() => {
    if (hasValidatedRef.current) return;
    hasValidatedRef.current = true;
    let isMounted = true;
    (async () => {
      try {
        setIsValidatingCart(true);
        const res = await syncCart();
        if (isMounted) {
          if (res.hasChanges || res.hasUnavailableItems) {
            setHasCartDiscrepancy(true);
            setDiscrepancyMessages(res.messages || []);
          }
        }
      } catch (err) {
        console.error('Failed to validate cart on checkout:', err);
      } finally {
        if (isMounted) setIsValidatingCart(false);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [syncCart]);

  // Sync step from query param if available
  useEffect(() => {
    const stepParam = searchParams?.get('step');
    if (stepParam === 'review') {
      setStep('REVIEW');
    } else if (stepParam === 'select') {
      setStep('SELECT');
    }
  }, [searchParams]);

  // User Addresses list from session
  const addresses = session.user?.addresses || [];

  // Auto-select default or first address if none selected
  useEffect(() => {
    if (addresses.length > 0) {
      const exists = addresses.some((a) => a.id === selectedAddressId);
      if (!selectedAddressId || !exists) {
        const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0];
        setSelectedAddressId(defaultAddr.id);
      }
    } else {
      setSelectedAddressId(null);
    }
  }, [addresses, selectedAddressId]);

  const selectedAddress = addresses.find((a) => a.id === selectedAddressId) || null;

  const handleOpenAddAddress = () => {
    setEditingAddress(null);
    setIsAddressModalOpen(true);
  };

  const handleOpenEditAddress = (addr: Address, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingAddress(addr);
    setIsAddressModalOpen(true);
  };

  const handleAddressSaved = (savedAddr: Address) => {
    if (savedAddr?.id) {
      setSelectedAddressId(savedAddr.id);
    }
  };

  const handleProceedToReview = () => {
    if (!selectedAddress) {
      setSubmitError('Please select or add a delivery address to continue.');
      return;
    }
    setSubmitError(null);
    setStep('REVIEW');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleBackToSelect = () => {
    setStep('SELECT');
    setSubmitError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Helper to verify online payment with retries
  const verifyOnlinePayment = async (
    orderId: string
  ): Promise<{
    verified: boolean;
    status: 'PAID' | 'FAILED' | 'PENDING';
    message: string;
    realOrderId?: string;
    realOrderNumber?: string;
  }> => {
    let verified = false;
    let status: 'PAID' | 'FAILED' | 'PENDING' = 'PENDING';
    let message = '';
    let realOrderId: string | undefined;
    let realOrderNumber: string | undefined;

    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const res = await checkoutService.verifyPayment({ orderId });
        status = res.status || (res.verified ? 'PAID' : 'PENDING');
        if (res.verified || status === 'PAID') {
          verified = true;
          status = 'PAID';
          realOrderId = res.order?.id;
          realOrderNumber = res.order?.orderNumber;
          break;
        }
        if (status === 'FAILED') {
          verified = false;
          message = res.message || 'Your transaction could not be completed by your banking provider.';
          break;
        }
      } catch (err) {
        console.warn(`Payment verification attempt ${attempt + 1} failed:`, err);
      }
      if (attempt < 4) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }

    return { verified, status, message, realOrderId, realOrderNumber };
  };

  // Handle gateway return (for full page redirects from PhonePe)
  useEffect(() => {
    const gatewayReturn = searchParams?.get('gatewayReturn');
    const retOrderId = searchParams?.get('orderId');
    const retOrderNumber = searchParams?.get('orderNumber');
    const retReceiptToken = searchParams?.get('receiptToken');

    if (gatewayReturn === '1' && retOrderId) {
      if (typeof window !== 'undefined') {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('gatewayReturn');
        window.history.replaceState(null, '', cleanUrl.toString());
      }

      (async () => {
        setIsVerifyingPayment(true);
        const { verified, status, message, realOrderId, realOrderNumber } = await verifyOnlinePayment(retOrderId);
        setIsVerifyingPayment(false);

        if (verified) {
          // Trigger success animation dialog immediately
          setIsOrderSuccess(true);
          router.prefetch(routes.public.checkoutSuccess);
          await clearCart();
          // Allow the animation to play to completion before navigating
          await new Promise((resolve) => setTimeout(resolve, 1500));
          const finalId = realOrderId || retOrderId;
          const finalNumber = realOrderNumber || retOrderNumber || '';
          router.push(
            `${routes.public.checkoutSuccess}?orderId=${finalId}&orderNumber=${finalNumber}&receiptToken=${encodeURIComponent(retReceiptToken || '')}&total=${summary.total}&method=ONLINE&verified=1`
          );
        } else {
          // Never clear cart on payment failure/pending; keep state intact and show failure modal
          setFailureDialog({
            isOpen: true,
            title: status === 'FAILED' ? 'Payment Failed' : 'Payment Confirmation Pending',
            message: message || 'Your payment could not be confirmed. No amount was deducted. Your bag items have been preserved.',
            orderId: retOrderId,
            orderNumber: retOrderNumber || undefined,
            amount: summary.total,
            isCancelled: false,
          });
        }
      })();
    }
  }, [searchParams, clearCart, router, summary.total]);

  // Handle redirected payment failures
  useEffect(() => {
    if (searchParams?.get('paymentFailed') === '1') {
      const orderNum = searchParams.get('orderNumber') || undefined;
      const orderIdParam = searchParams.get('orderId') || undefined;
      if (typeof window !== 'undefined') {
        const cleanUrl = new URL(window.location.href);
        cleanUrl.searchParams.delete('paymentFailed');
        cleanUrl.searchParams.delete('orderNumber');
        cleanUrl.searchParams.delete('orderId');
        window.history.replaceState(null, '', cleanUrl.toString());
      }
      setFailureDialog({
        isOpen: true,
        title: 'Payment Failed',
        message: 'Your payment could not be processed. No amount was deducted from your account, and your items are preserved in your shopping bag.',
        orderId: orderIdParam,
        orderNumber: orderNum,
        amount: summary.total,
        isCancelled: false,
      });
    }
  }, [searchParams, summary.total]);

  const handleRetryPayment = async () => {
    const failedOrderId = failureDialog.orderId;
    setFailureDialog((prev) => ({ ...prev, isOpen: false }));
    setSubmitError(null);
    if (failedOrderId) {
      await checkoutService.cancelSession(failedOrderId).catch(() => undefined);
    }
    void handlePlaceOrder();
  };

  const handleSwitchToCod = async () => {
    const failedOrderId = failureDialog.orderId;
    setFailureDialog((prev) => ({ ...prev, isOpen: false }));
    setSubmitError(null);
    if (failedOrderId) {
      await checkoutService.cancelSession(failedOrderId).catch(() => undefined);
    }
    setPaymentMethod('COD');
  };

  const handleCloseFailureDialog = () => {
    setFailureDialog((prev) => ({ ...prev, isOpen: false }));
  };

  const handlePlaceOrder = async () => {
    if (!session.isAuthenticated) {
      try { window.sessionStorage?.setItem('post_auth_redirect', routes.public.checkout); } catch {}
      router.replace(`${routes.auth.signIn}?next=${encodeURIComponent(routes.public.checkout)}`);
      return;
    }

    if (!selectedAddress) {
      setSubmitError('Please select a valid delivery address before placing order.');
      setStep('SELECT');
      return;
    }

    if (items.length === 0) {
      setSubmitError('Your bag is empty. Please add items before placing an order.');
      return;
    }

    try {
      setIsSubmitting(true);
      setSubmitError(null);

      // Preflight catalog sync & anti-tamper security verification
      const syncResult = await syncCart();
      if (syncResult.hasChanges || syncResult.hasUnavailableItems) {
        setHasCartDiscrepancy(true);
        setDiscrepancyMessages(syncResult.messages || []);
        setSubmitError(
          'Your shopping bag was updated with current prices and stock availability. Please review your cart before proceeding.'
        );
        setIsSubmitting(false);
        return;
      }

      const orderItems = items.map((item) => ({
        productId: item.productId,
        variantId: item.variantId || undefined,
        quantity: item.quantity,
      }));

      // SECURE PAYLOAD: Transmit only the verified addressId and payment parameters
      const payload = {
        items: orderItems,
        addressId: selectedAddress.id,
        paymentMethod,
        couponCode: appliedCoupon?.source === 'CODE' ? appliedCoupon.code : undefined,
        customerNotes: customerNotes.trim() || undefined,
      };

      const sessionResult = await checkoutService.createSession(payload);

      if (paymentMethod === 'COD' || !sessionResult.redirectUrl) {
        setIsOrderSuccess(true);
        router.prefetch(routes.public.checkoutSuccess);
        await clearCart();
        await new Promise((resolve) => setTimeout(resolve, 1500));
        router.push(
          `${routes.public.checkoutSuccess}?orderId=${sessionResult.orderId}&orderNumber=${sessionResult.orderNumber}&receiptToken=${encodeURIComponent(sessionResult.receiptToken)}&total=${summary.total}&method=${sessionResult.paymentMethod || paymentMethod}`
        );
        return;
      }

      if (sessionResult.redirectUrl) {
        if (typeof window !== 'undefined') {
          window.sessionStorage.setItem(`dclub:receipt:${sessionResult.orderId}`, sessionResult.receiptToken);
        }

        await checkoutService.openPhonePeCheckout(sessionResult.redirectUrl, async (response) => {
          if (response === 'USER_CANCEL') {
            setIsSubmitting(false);
            // In background, notify backend to restore inventory
            void checkoutService.cancelSession(sessionResult.orderId).catch(() => undefined);
            setFailureDialog({
              isOpen: true,
              title: 'Payment Cancelled',
              message: 'The payment process was cancelled before completion. No money was deducted from your account. Your items remain saved in your bag.',
              orderNumber: sessionResult.orderNumber,
              amount: summary.total,
              isCancelled: true,
            });
            return;
          }

          // When PhonePe dialog concludes (CONCLUDED)
          setIsVerifyingPayment(true);
          const { verified, status, message, realOrderId, realOrderNumber } = await verifyOnlinePayment(sessionResult.orderId);
          setIsVerifyingPayment(false);
          setIsSubmitting(false);

          if (verified) {
            // Trigger success animation dialog immediately
            setIsOrderSuccess(true);
            router.prefetch(routes.public.checkoutSuccess);
            // Clear cart ONLY AFTER payment and order success are verified
            await clearCart();
            // Allow the animation to play to completion before navigating
            await new Promise((resolve) => setTimeout(resolve, 1500));
            const finalId = realOrderId || sessionResult.orderId;
            const finalNumber = realOrderNumber || sessionResult.orderNumber;
            router.push(
              `${routes.public.checkoutSuccess}?orderId=${finalId}&orderNumber=${finalNumber}&receiptToken=${encodeURIComponent(sessionResult.receiptToken)}&total=${summary.total}&method=ONLINE&verified=1`
            );
          } else if (status === 'FAILED') {
            // NEVER clear cart; show failure dialog with retry button
            setFailureDialog({
              isOpen: true,
              title: 'Payment Failed',
              message: message || 'Your transaction could not be completed by your bank. No funds have been debited from your account.',
              orderNumber: sessionResult.orderNumber,
              amount: summary.total,
              isCancelled: false,
            });
          } else {
            // Payment confirmation pending
            setFailureDialog({
              isOpen: true,
              title: 'Payment Confirmation Pending',
              message: 'We are awaiting final confirmation from your banking institution. If funds were debited, your order will confirm automatically shortly.',
              orderNumber: sessionResult.orderNumber,
              amount: summary.total,
              isCancelled: false,
            });
          }
        });
      } else {
        throw new Error('Unable to initialize payment session. Please try again or choose Cash on Delivery.');
      }
    } catch (err: any) {
      console.error('Error placing order:', err);
      setSubmitError(
        err?.message || 'Failed to initiate order. Please verify your details or try Cash on Delivery.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // When an order is confirmed and cart is cleared, display elegant transition instead of empty bag flash
  if (isOrderSuccess) {
    return (
      <div className={styles.checkoutPage}>
        <div className={styles.verifyingOverlay} role="status">
          <div className={styles.confirmedCard}>
            <div className={styles.confirmedIconCircle}>
              <CheckCircle2 size={36} strokeWidth={2.4} />
            </div>
            <h3 className={styles.confirmedTitle}>Order Confirmed</h3>
            <p className={styles.confirmedMessage}>
              {paymentMethod === 'COD'
                ? 'Your order has been placed. Redirecting to your order receipt...'
                : 'Your payment has been verified. Redirecting to your order receipt...'}
            </p>
            <div className={styles.confirmedProgressBar}>
              <div className={styles.confirmedProgressFill} />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Guard: Never display empty bag screen while cart is rehydrating on page refresh
  if (!isCartHydrated || (isCartLoading && items.length === 0)) {
    return (
      <div className={styles.checkoutPage}>
        <div
          className={styles.checkoutContainer}
          role="status"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '45vh',
            gap: 16,
          }}
        >
          <Loader2 size={32} className="animate-spin" style={{ color: '#000000' }} />
          <p style={{ fontSize: 14, color: '#6b6966', margin: 0 }}>Loading your shopping bag...</p>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className={styles.checkoutPage}>
        <div className={styles.checkoutContainer}>
          <div className={styles.emptyState}>
            <div className={styles.emptyIconCircle}>
              <ShoppingBag size={32} />
            </div>
            <h2 className={styles.emptyTitle}>Your Shopping Bag is Empty</h2>
            <p className={styles.emptyDesc}>
              Discover our signature collections and add pieces to your bag before proceeding to checkout.
            </p>
            <Link href={routes.public.shop} className={styles.ctaButton} style={{ display: 'inline-flex', width: 'auto', padding: '12px 32px' }}>
              Explore Collections
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (session.isLoading || !session.isAuthenticated) {
    return (
      <div className={styles.checkoutPage}>
        <div
          className={styles.checkoutContainer}
          role="status"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '45vh',
            gap: 16,
          }}
        >
          <Loader2 size={32} className="animate-spin" style={{ color: '#0d2624' }} />
          <p style={{ fontSize: 14, color: '#6b6966', margin: 0 }}>Redirecting to sign in...</p>
        </div>
      </div>
    );
  }

  const totalItemsCount = items.reduce((sum, i) => sum + i.quantity, 0);

  return (
    <div className={styles.checkoutPage}>
      <div className={styles.checkoutContainer}>
        {/* Top Bar: Back link and Stepper */}
        <div className={styles.topBar}>
          {step === 'SELECT' ? (
            <Link href={routes.public.cart} className={styles.backLink}>
              <ArrowLeft size={16} /> Back to Bag
            </Link>
          ) : (
            <button type="button" onClick={handleBackToSelect} className={styles.backLink} style={{ background: 'none', border: 'none', cursor: 'pointer' }}>
              <ArrowLeft size={16} /> Back to Delivery & Payment Selection
            </button>
          )}

          {/* Stepper */}
          <div className={styles.stepper}>
            <div className={`${styles.step} ${styles.stepCompleted}`}>
              <span className={styles.stepDot}>
                <Check size={12} strokeWidth={3} />
              </span>
              <span>1. Bag</span>
            </div>
            <div className={styles.stepDivider} />
            <div
              className={`${styles.step} ${step === 'SELECT' ? styles.stepActive : styles.stepCompleted}`}
              style={{ cursor: step === 'REVIEW' ? 'pointer' : 'default' }}
              onClick={() => { if (step === 'REVIEW') handleBackToSelect(); }}
            >
              <span className={styles.stepDot}>
                {step === 'REVIEW' ? <Check size={12} strokeWidth={3} /> : '2'}
              </span>
              <span>2. Delivery & Payment</span>
            </div>
            <div className={styles.stepDivider} />
            <div className={`${styles.step} ${step === 'REVIEW' ? styles.stepActive : ''}`}>
              <span className={styles.stepDot}>3</span>
              <span>3. Review & Pay</span>
            </div>
          </div>
        </div>

        {/* Global Submit Error Banner */}
        {submitError && (
          <div className={styles.errorBanner}>
            <AlertCircle size={18} />
            <span>{submitError}</span>
          </div>
        )}

        {/* Cart Discrepancy / Tamper Detection Banner */}
        {hasCartDiscrepancy && (
          <div className={styles.discrepancyBanner}>
            <div className={styles.discrepancyHeader}>
              <AlertCircle size={20} className={styles.discrepancyIcon} />
              <div>
                <h4 className={styles.discrepancyTitle}>Shopping Bag Updated</h4>
                <p className={styles.discrepancySubtitle}>
                  We detected changes in product pricing or stock availability. Please review your shopping bag before completing checkout.
                </p>
              </div>
            </div>
            {discrepancyMessages.length > 0 && (
              <ul className={styles.discrepancyList}>
                {discrepancyMessages.map((msg, idx) => (
                  <li key={idx}>{msg}</li>
                ))}
              </ul>
            )}
            <div className={styles.discrepancyActions}>
              <Link href={routes.public.cart} className={styles.reviewCartCta}>
                Review Shopping Bag
              </Link>
            </div>
          </div>
        )}

        {step === 'SELECT' ? (
          /* ========================================================================= */
          /* STEP 1: CLEAN FOCUSED SELECTION (NO ORDER SUMMARY, NO DUPLICATE BUTTONS)  */
          /* ========================================================================= */
          <div className={styles.selectionContainer}>
            {/* 1. Delivery Address Selection */}
            <div className={styles.card}>
              <div className={styles.sectionHeader}>
                <div className={styles.sectionTitleGroup}>
                  <span className={styles.sectionBadge}>1</span>
                  <h2 className={styles.sectionTitle}>Delivery Address</h2>
                </div>
              </div>

              {addresses.length === 0 ? (
                <div className={styles.noAddressBox}>
                  <div className={styles.noAddressIcon}>
                    <MapPin size={24} />
                  </div>
                  <h3 className={styles.noAddressTitle}>No delivery address configured yet</h3>
                  <p className={styles.noAddressDesc}>
                    Please add your delivery address to proceed with your order.
                  </p>
                  <button
                    type="button"
                    className={styles.addAddressPrimaryBtn}
                    onClick={handleOpenAddAddress}
                  >
                    <Plus size={16} /> Add Delivery Address
                  </button>
                </div>
              ) : (
                <div className={styles.presetSection} style={{ borderBottom: 'none', paddingBottom: 0, marginBottom: 0 }}>
                  <div className={styles.presetTitle}>
                    <span>Saved Addresses ({addresses.length})</span>
                    <button
                      type="button"
                      className={styles.newAddressToggle}
                      onClick={handleOpenAddAddress}
                    >
                      <Plus size={14} /> Add new address
                    </button>
                  </div>

                  <div className={styles.presetList}>
                    {addresses.map((addr) => {
                      const isSelected = selectedAddressId === addr.id;
                      const recipientName = addr.firstName
                        ? `${addr.firstName} ${addr.lastName || ''}`.trim()
                        : addr.fullName || 'Recipient';

                      return (
                        <div
                          key={addr.id}
                          className={`${styles.presetCard} ${isSelected ? styles.presetCardSelected : ''}`}
                          onClick={() => setSelectedAddressId(addr.id)}
                        >
                          <div className={styles.presetHeader}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span className={styles.presetTag}>
                                {addr.tag === 'HOME' && <Home size={10} style={{ display: 'inline', marginRight: 3 }} />}
                                {addr.tag === 'WORK' && <Briefcase size={10} style={{ display: 'inline', marginRight: 3 }} />}
                                {addr.tag || 'HOME'}
                              </span>
                              {addr.isDefault && (
                                <span className={styles.presetDefaultBadge}>Default</span>
                              )}
                            </div>

                            <button
                              type="button"
                              className={styles.newAddressToggle}
                              style={{ padding: 0, fontSize: 11 }}
                              onClick={(e) => handleOpenEditAddress(addr, e)}
                              title="Edit address"
                            >
                              <Edit2 size={12} /> Edit
                            </button>
                          </div>

                          <div className={styles.presetName}>{recipientName}</div>
                          <div className={styles.presetPhone}>
                            <Phone size={11} style={{ display: 'inline', marginRight: 4, verticalAlign: 'middle' }} />
                            +91 {addr.phone}
                          </div>
                          <div className={styles.presetText}>
                            {addr.addressLine1 || (addr as any).line1}
                            {addr.addressLine2 ? `, ${addr.addressLine2}` : ''}
                            {addr.landmark ? `, Landmark: ${addr.landmark}` : ''}, {addr.city}, {addr.state} - {addr.postalCode}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* 2. Payment Method Selection */}
            <div className={styles.card}>
              <div className={styles.sectionHeader}>
                <div className={styles.sectionTitleGroup}>
                  <span className={styles.sectionBadge}>2</span>
                  <h2 className={styles.sectionTitle}>Payment Method</h2>
                </div>
              </div>

              <div className={styles.paymentGrid}>
                {/* PhonePe Standard Checkout */}
                <div
                  className={`${styles.paymentCard} ${paymentMethod === 'ONLINE' ? styles.paymentCardActive : ''}`}
                  onClick={() => setPaymentMethod('ONLINE')}
                >
                  <div className={styles.customRadio}>
                    <div className={styles.radioDot} />
                  </div>
                  <div className={styles.paymentContent}>
                    <h4 className={styles.paymentTitle}>Prepaid (Cards, UPI & Net Banking)</h4>
                    <p className={styles.paymentDesc}>
                      Instant & secure payment via UPI, Credit / Debit Cards, or NetBanking.
                    </p>
                  </div>
                </div>

                {/* Cash on Delivery (COD) */}
                <div
                  className={`${styles.paymentCard} ${paymentMethod === 'COD' ? styles.paymentCardActive : ''}`}
                  onClick={() => setPaymentMethod('COD')}
                >
                  <div className={styles.customRadio}>
                    <div className={styles.radioDot} />
                  </div>
                  <div className={styles.paymentContent}>
                    <h4 className={styles.paymentTitle}>Cash on Delivery (COD)</h4>
                    <p className={styles.paymentDesc}>
                      Pay at your doorstep with Cash or UPI QR upon delivery.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Single Continue Button */}
            <div>
              <button
                type="button"
                className={styles.continueButton}
                onClick={handleProceedToReview}
                disabled={!selectedAddress}
              >
                Continue to Review & Pay <ChevronRight size={16} />
              </button>
              {!selectedAddress && (
                <p style={{ textAlign: 'center', fontSize: 13, color: '#dc2626', marginTop: 8 }}>
                  Please select or add a delivery address to continue
                </p>
              )}
            </div>
          </div>
        ) : (
          /* ========================================================================= */
          /* STEP 2: ORDER REVIEW WITH CHANGE BUTTONS & ORDER SUMMARY                  */
          /* ========================================================================= */
          <div className={styles.checkoutGrid}>
            <div className={styles.formSection}>
              {/* Review Address Card */}
              <div className={styles.reviewCard}>
                <div className={styles.reviewCardHeader}>
                  <div className={styles.reviewCardTitleGroup}>
                    <MapPin size={16} />
                    <h3 className={styles.reviewCardTitle}>Delivery Address</h3>
                  </div>
                  <button
                    type="button"
                    className={styles.changeBtn}
                    onClick={handleBackToSelect}
                  >
                    <Edit2 size={12} /> Change
                  </button>
                </div>

                {selectedAddress && (
                  <div className={styles.reviewAddressDetails}>
                    <div className={styles.reviewAddressRecipient}>
                      <span>
                        {selectedAddress.firstName
                          ? `${selectedAddress.firstName} ${selectedAddress.lastName || ''}`.trim()
                          : selectedAddress.fullName}
                      </span>
                      <span className={styles.presetTag}>
                        {selectedAddress.tag === 'HOME' && <Home size={10} style={{ display: 'inline', marginRight: 3 }} />}
                        {selectedAddress.tag === 'WORK' && <Briefcase size={10} style={{ display: 'inline', marginRight: 3 }} />}
                        {selectedAddress.tag || 'HOME'}
                      </span>
                    </div>
                    <div className={styles.reviewAddressPhone}>
                      <Phone size={12} /> +91 {selectedAddress.phone}
                    </div>
                    <div>
                      {selectedAddress.addressLine1 || (selectedAddress as any).line1}, {selectedAddress.addressLine2}
                    </div>
                    <div>
                      Landmark: {selectedAddress.landmark}
                    </div>
                    <div>
                      {selectedAddress.city}, {selectedAddress.state} - {selectedAddress.postalCode}, India
                    </div>
                  </div>
                )}
              </div>

              {/* Review Payment Method Card */}
              <div className={styles.reviewCard}>
                <div className={styles.reviewCardHeader}>
                  <div className={styles.reviewCardTitleGroup}>
                    <CreditCard size={16} />
                    <h3 className={styles.reviewCardTitle}>Payment Method</h3>
                  </div>
                  <button
                    type="button"
                    className={styles.changeBtn}
                    onClick={handleBackToSelect}
                  >
                    <Edit2 size={12} /> Change
                  </button>
                </div>

                <div className={styles.reviewPaymentDetails}>
                  <div className={styles.reviewPaymentIcon}>
                    {paymentMethod === 'ONLINE' ? <CreditCard size={22} /> : <Banknote size={22} />}
                  </div>
                  <div className={styles.reviewPaymentInfo}>
                    <h4 className={styles.reviewPaymentName}>
                      {paymentMethod === 'ONLINE' ? 'Prepaid (Cards, UPI & Net Banking)' : 'Cash on Delivery (COD)'}
                    </h4>
                    <p className={styles.reviewPaymentDesc}>
                      {paymentMethod === 'ONLINE'
                        ? 'UPI, Credit/Debit Cards, NetBanking, and Wallets.'
                        : 'Pay at your doorstep via Cash or UPI QR upon delivery.'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Review Order Items Card */}
              <div className={styles.reviewCard}>
                <div className={styles.reviewCardHeader}>
                  <div className={styles.reviewCardTitleGroup}>
                    <ShoppingBag size={16} />
                    <h3 className={styles.reviewCardTitle}>Items in Bag ({totalItemsCount})</h3>
                  </div>
                  <Link href={routes.public.cart} className={styles.changeBtn}>
                    <Edit2 size={12} /> Edit Bag
                  </Link>
                </div>

                <div className={styles.reviewItemsList}>
                  {items.map((item, idx) => {
                    const variant = (item.product as any)?.variants?.find(
                      (v: any) => (item.variantId && v.id === item.variantId) || v.sku === item.variantSku || v.colorValue === item.selectedColor
                    );
                    const imageUrl = variant?.media?.[0]?.url || (item.product as any)?.variants?.[0]?.media?.[0]?.url;
                    const price = item.unitPrice || (item.product as any)?.sellingPrice || 0;

                    return (
                      <div key={`${item.productId}-${idx}`} className={styles.reviewItemRow}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                          <div className={styles.reviewItemThumb}>
                            {imageUrl ? (
                              <Image
                                src={imageUrl}
                                alt={item.product?.name || 'Product'}
                                fill
                                sizes="48px"
                                className={styles.itemThumbImg}
                              />
                            ) : (
                              <div className={styles.itemThumbFallback}>
                                <ShoppingBag size={18} />
                              </div>
                            )}
                          </div>
                          <div className={styles.reviewItemInfo}>
                            <div className={styles.reviewItemTitle}>{item.product?.name}</div>
                            <div className={styles.reviewItemMeta}>
                              Qty: {item.quantity} {item.selectedSize ? `| Size: ${item.selectedSize}` : ''} {item.selectedColor ? `| Color: ${item.selectedColor}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className={styles.reviewItemPrice}>
                          {formatCurrency(price * item.quantity, 'INR')}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Optional Delivery Instructions */}
              <div className={styles.reviewCard}>
                <label className={styles.label} style={{ marginBottom: 8 }}>
                  Delivery Instructions / Notes (Optional)
                </label>
                <textarea
                  className={`${styles.input} ${styles.textarea}`}
                  placeholder="e.g. Leave with security guard, gate code #404"
                  value={customerNotes}
                  onChange={(e) => setCustomerNotes(e.target.value)}
                  maxLength={500}
                />
              </div>
            </div>

            {/* Right Column: Sticky Order Summary */}
            <div className={styles.summarySection}>
              <div className={styles.summarySticky}>
                <div className={styles.summaryCard}>
                  <div className={styles.summaryHeader}>
                    <h3 className={styles.summaryTitle}>Order Summary</h3>
                    <span className={styles.itemCountBadge}>
                      {totalItemsCount} {totalItemsCount === 1 ? 'item' : 'items'}
                    </span>
                  </div>

                  {/* Summary Totals */}
                  <div className={styles.summaryTotals}>
                    <div className={styles.summaryRow}>
                      <span className={styles.summaryLabel}>Bag Subtotal</span>
                      <span className={styles.summaryValue}>{formatCurrency(summary.subtotal, 'INR')}</span>
                    </div>

                    {summary.discount > 0 && (
                      <div className={`${styles.summaryRow} ${styles.discountRow}`}>
                        <span className={styles.summaryLabel}>
                          {appliedCoupon?.source === 'STOREWIDE' ? 'Storewide Offer' : `Promo Discount ${appliedCoupon?.code ? `(${appliedCoupon.code})` : ''}`}
                        </span>
                        <span className={styles.summaryValue}>- {formatCurrency(summary.discount, 'INR')}</span>
                      </div>
                    )}

                    <div className={styles.summaryRow}>
                      <span className={styles.summaryLabel}>Delivery Charges</span>
                      <span className={styles.summaryValue}>
                        {summary.shipping === 0 ? (
                          <span className={styles.freeBadge}>FREE</span>
                        ) : (
                          formatCurrency(summary.shipping, 'INR')
                        )}
                      </span>
                    </div>

                    <div className={styles.summaryRow}>
                      <span className={styles.summaryLabel}>Taxes & GST</span>
                      <span className={styles.taxIncludedText}>Included in total</span>
                    </div>

                    <div className={styles.summaryDivider} />

                    <div className={styles.summaryRowTotal}>
                      <div>
                        <span className={styles.totalLabel}>Total Payable</span>
                        <span className={styles.totalSubtext}>Inclusive of all applicable taxes</span>
                      </div>
                      <span className={styles.totalAmount}>
                        {formatCurrency(summary.total, 'INR')}
                      </span>
                    </div>
                  </div>

                  {/* Final Place Order CTA */}
                  <div style={{ marginTop: 24 }}>
                    <button
                      type="button"
                      className={styles.ctaButton}
                      onClick={handlePlaceOrder}
                      disabled={isSubmitting || !selectedAddress}
                    >
                      {isSubmitting ? (
                        <>
                          <Loader2 size={18} className="animate-spin" /> Placing Order...
                        </>
                      ) : paymentMethod === 'ONLINE' ? (
                        <>
                          <Lock size={16} /> Pay {formatCurrency(summary.total, 'INR')} Securely
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={16} /> Confirm Order (Cash on Delivery)
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Address Add / Edit Modal Dialog */}
      <AddressModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
        onSuccess={handleAddressSaved}
        addressToEdit={editingAddress}
      />

      {/* Payment Failure / Cancellation Dialog */}
      {failureDialog.isOpen && (
        <div className={styles.failureOverlay} role="dialog" aria-modal="true" aria-labelledby="failure-dialog-title">
          <div className={styles.failureCard}>
            <div className={styles.failureIconCircle}>
              <AlertCircle size={36} strokeWidth={2.2} />
            </div>

            <h2 id="failure-dialog-title" className={styles.failureTitle}>
              {failureDialog.title}
            </h2>
            <p className={styles.failureMessage}>
              {failureDialog.message}
            </p>

            {failureDialog.orderNumber && (
              <div className={styles.failureMetaBox}>
                <div className={styles.failureMetaItem}>
                  <span className={styles.failureMetaLabel}>Reference</span>
                  <span className={styles.failureMetaValue}>{failureDialog.orderNumber}</span>
                </div>
                {failureDialog.amount != null && (
                  <div className={styles.failureMetaItem}>
                    <span className={styles.failureMetaLabel}>Amount</span>
                    <span className={styles.failureMetaValue}>{formatCurrency(failureDialog.amount, 'INR')}</span>
                  </div>
                )}
              </div>
            )}

            <div className={styles.failureActions}>
              <button
                type="button"
                onClick={handleRetryPayment}
                disabled={isSubmitting}
                className={styles.retryPrimaryBtn}
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" /> Processing...
                  </>
                ) : (
                  <>
                    <RefreshCw size={16} /> Retry Payment
                  </>
                )}
              </button>

              {paymentMethod !== 'COD' && (
                <button
                  type="button"
                  onClick={handleSwitchToCod}
                  disabled={isSubmitting}
                  className={styles.switchCodBtn}
                >
                  <Banknote size={16} /> Pay via Cash on Delivery
                </button>
              )}

              <button
                type="button"
                onClick={handleCloseFailureDialog}
                disabled={isSubmitting}
                className={styles.dismissBtn}
              >
                Review Bag & Delivery Details
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Order Confirmation Overlay */}
      {isVerifyingPayment && (
        <div className={styles.verifyingOverlay} role="status">
          <div className={styles.verifyingCard}>
            <div className={styles.verifyingIconCircle}>
              <Loader2 size={36} className={`${styles.spinIcon} animate-spin`} style={{ color: '#000000' }} />
            </div>
            <h3 className={styles.verifyingTitle}>Confirming Order</h3>
            <p className={styles.verifyingMessage}>
              Securing transaction and preparing your order details. Please wait a moment.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={null}>
      <CheckoutContent />
    </Suspense>
  );
}
