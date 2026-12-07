'use client';

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Container } from '@dclub/ui';
import { CheckCircle2, Package, Sparkles } from 'lucide-react';
import { routes } from '../../../routes';
import { checkoutService } from '../../../services';
import { useCartStore, useSessionStore } from '../../../store';
import styles from './page.module.css';

const LAST_ORDER_KEY = 'dclub:latest_confirmed_order';

function CheckoutSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const session = useSessionStore();
  const { clearCart } = useCartStore();

  const [cachedOrder, setCachedOrder] = useState<{
    orderId?: string;
    orderNumber?: string;
    receiptToken?: string;
    method?: string;
    total?: string | number;
    verified?: boolean;
  } | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [order, setOrder] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const cartCleared = useRef(false);

  // Read stored order info upon client hydration to seamlessly withstand page reloads
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(LAST_ORDER_KEY);
      if (raw) {
        setCachedOrder(JSON.parse(raw));
      }
    } catch {
      // Ignore sessionStorage parsing errors
    }
    setIsHydrated(true);
  }, []);

  const rawOrderId = searchParams?.get('orderId') || searchParams?.get('order_id');
  const isCachedOrderCurrent = !rawOrderId || rawOrderId === cachedOrder?.orderId;
  const orderId = rawOrderId || cachedOrder?.orderId;
  const orderNumberParam =
    searchParams?.get('orderNumber') ||
    (isCachedOrderCurrent ? cachedOrder?.orderNumber : undefined);
  const receiptTokenParam =
    searchParams?.get('receiptToken') ||
    (isCachedOrderCurrent ? cachedOrder?.receiptToken : undefined);
  const methodParam =
    searchParams?.get('method') ||
    (isCachedOrderCurrent ? cachedOrder?.method : undefined);
  const totalParam =
    searchParams?.get('total') ||
    (isCachedOrderCurrent ? cachedOrder?.total : undefined);
  const verifiedParam =
    searchParams?.get('verified') === '1' ||
    Boolean(isCachedOrderCurrent && cachedOrder?.verified);

  const isCod = order
    ? order.paymentMethod === 'COD'
    : methodParam === 'COD';

  // Authentication guard: redirect unauthenticated users to sign in
  useEffect(() => {
    if (!session.isLoading && !session.isAuthenticated) {
      try {
        window.sessionStorage?.setItem('post_auth_redirect', routes.auth.account);
      } catch {}
      router.replace(`${routes.auth.signIn}?next=${encodeURIComponent(routes.auth.account)}`);
    }
  }, [session.isLoading, session.isAuthenticated, router]);

  // Synchronize receipt credentials and sanitize URL parameters to keep address bar clean
  useEffect(() => {
    if (!isHydrated || typeof window === 'undefined') return;

    const currentOrderId =
      searchParams?.get('orderId') ||
      searchParams?.get('order_id') ||
      cachedOrder?.orderId;
    if (!currentOrderId) return;

    const isCurrent = currentOrderId === cachedOrder?.orderId;
    const currentToken =
      searchParams?.get('receiptToken') ||
      (isCurrent ? cachedOrder?.receiptToken : undefined);
    if (currentToken) {
      window.sessionStorage.setItem(`dclub:receipt:${currentOrderId}`, currentToken);
    }

    const currentNumber =
      searchParams?.get('orderNumber') ||
      (isCurrent ? cachedOrder?.orderNumber : undefined);
    const currentMethod =
      searchParams?.get('method') ||
      (isCurrent ? cachedOrder?.method : undefined);
    const currentTotal =
      searchParams?.get('total') ||
      (isCurrent ? cachedOrder?.total : undefined);
    const currentVerified =
      searchParams?.get('verified') === '1' ||
      Boolean(isCurrent && cachedOrder?.verified);

    try {
      window.sessionStorage.setItem(
        LAST_ORDER_KEY,
        JSON.stringify({
          orderId: currentOrderId,
          orderNumber: currentNumber,
          receiptToken: currentToken,
          method: currentMethod,
          total: currentTotal,
          verified: currentVerified,
        })
      );
    } catch {}

    // Clean browser URL query string immediately: keeps /checkout/success
    if (window.location.search.length > 0) {
      window.history.replaceState(window.history.state, '', routes.public.checkoutSuccess);
    }
  }, [isHydrated, searchParams, cachedOrder]);

  // If client is hydrated and there is genuinely no order in state or storage, route to orders history
  useEffect(() => {
    if (isHydrated && !session.isLoading && !orderId && !cachedOrder?.orderId) {
      router.replace(`${routes.auth.account}?tab=orders`);
    }
  }, [isHydrated, session.isLoading, orderId, cachedOrder, router]);

  // Fetch full order receipt details from API
  useEffect(() => {
    async function loadReceipt() {
      if (!orderId) {
        setLoading(false);
        return;
      }

      const activeToken =
        receiptTokenParam ||
        (typeof window !== 'undefined'
          ? window.sessionStorage.getItem(`dclub:receipt:${orderId}`) || ''
          : '');

      try {
        setLoading(true);
        if (activeToken) {
          const fetchedOrder = await checkoutService.getOrderReceipt(orderId, activeToken);
          if (fetchedOrder) {
            // Guard: Failed payment orders belong on checkout retry
            if (fetchedOrder.paymentStatus === 'FAILED') {
              router.replace(
                `${routes.public.checkout}?paymentFailed=1&orderNumber=${encodeURIComponent(
                  fetchedOrder.orderNumber || ''
                )}`
              );
              return;
            }
            setOrder(fetchedOrder);
            if (fetchedOrder.paymentMethod) {
              try {
                const raw = window.sessionStorage.getItem(LAST_ORDER_KEY);
                if (raw) {
                  const parsed = JSON.parse(raw);
                  if (parsed.orderId === fetchedOrder.id) {
                    parsed.method = fetchedOrder.paymentMethod;
                    window.sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify(parsed));
                  }
                }
              } catch {}
            }
            if (fetchedOrder.paymentStatus === 'PAID' && !cartCleared.current) {
              cartCleared.current = true;
              await clearCart();
            }
            return;
          }
        }
      } catch (err) {
        console.warn('Error loading order summary receipt:', err);
      } finally {
        setLoading(false);
      }
    }

    void loadReceipt();
  }, [orderId, receiptTokenParam, router, clearCart]);

  // Background status reconciliation for pending online transactions (subtle and non-intrusive)
  useEffect(() => {
    if (!orderId || isCod || order?.paymentStatus === 'PAID') return;

    const activeToken =
      receiptTokenParam ||
      (typeof window !== 'undefined'
        ? window.sessionStorage.getItem(`dclub:receipt:${orderId}`) || ''
        : '');
    if (!activeToken) return;

    const delays = [1_000, 2_500, 5_000, 10_000];
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;

    const poll = async () => {
      try {
        const latestOrder = await checkoutService.getOrderReceipt(orderId, activeToken);
        if (!active) return;
        if (latestOrder) {
          if (latestOrder.paymentStatus === 'FAILED') {
            router.replace(
              `${routes.public.checkout}?paymentFailed=1&orderNumber=${encodeURIComponent(
                latestOrder.orderNumber || ''
              )}`
            );
            return;
          }
          setOrder(latestOrder);
          if (latestOrder.paymentStatus === 'PAID' && !cartCleared.current) {
            cartCleared.current = true;
            await clearCart();
            return;
          }
        }
      } catch {
        // Silently tolerate background reconciliation retries
      }

      if (!active || attempt >= delays.length) return;
      timer = setTimeout(() => {
        attempt += 1;
        void poll();
      }, delays[attempt]);
    };

    timer = setTimeout(() => {
      attempt += 1;
      void poll();
    }, delays[0]);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [orderId, receiptTokenParam, isCod, order?.paymentStatus, clearCart, router]);

  // In-page quiet luxury skeleton loader while hydrating or loading order data
  if (!isHydrated || (loading && !order && !orderNumberParam)) {
    return (
      <div className={styles.successPage}>
        <Container>
          <div className={styles.successCard}>
            <div className={styles.skeletonIcon} />
            <div className={styles.skeletonTitle} />
            <div className={styles.skeletonSubtitle} />
            <div className={styles.skeletonMeta} />
            <div className={styles.skeletonMeta} />
          </div>
        </Container>
      </div>
    );
  }

  const displayOrderNumber =
    order?.orderNumber ||
    orderNumberParam ||
    (orderId ? `DCL-${orderId.slice(0, 8).toUpperCase()}` : 'DCL-ORDER');
  const orderTotal =
    order?.summary?.total ?? order?.total ?? (totalParam ? Number(totalParam) : null);

  return (
    <div className={styles.successPage}>
      <Container>
        <div className={styles.successCard}>
          <div className={styles.iconCircle}>
            <CheckCircle2 size={40} strokeWidth={2.4} />
          </div>

          <h1 className={styles.title}>Thank You For Your Order</h1>
          <p className={styles.subtitle}>
            Your order has been confirmed and is now being prepared for dispatch by our fulfillment team.
          </p>

          <div className={styles.orderBadge}>
            <span>Order Reference:</span>
            <span className={styles.orderNumber}>{displayOrderNumber}</span>
          </div>

          <div className={styles.metaGrid}>
            <div>
              <div className={styles.metaItemTitle}>Payment Mode</div>
              <p className={styles.metaItemValue}>
                {isCod ? 'Cash on Delivery (COD)' : 'Prepaid (Cards, UPI & Net Banking)'}
              </p>
            </div>
            <div>
              <div className={styles.metaItemTitle}>Payment Status</div>
              <p className={`${styles.metaItemValue} ${styles.statusPaid}`}>
                {isCod ? 'Pay on Delivery' : 'Verified & Paid'}
              </p>
            </div>
            {orderTotal != null && (
              <div>
                <div className={styles.metaItemTitle}>Grand Total</div>
                <p className={styles.metaItemValue}>₹{orderTotal}</p>
              </div>
            )}
            <div>
              <div className={styles.metaItemTitle}>Estimated Delivery</div>
              <p className={styles.metaItemValue}>3 – 5 Business Days</p>
            </div>
          </div>

          {/* UI Invoice & Bill Summary */}
          <div className={styles.invoiceCard}>
            <div className={styles.invoiceHeader}>
              <h3 className={styles.invoiceTitle}>Order Receipt & Bill Summary</h3>
              <span className={styles.invoiceDate}>
                {order?.createdAt
                  ? new Date(order.createdAt).toLocaleDateString('en-IN', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : ''}
              </span>
            </div>

            {/* Purchased Items List */}
            {order?.items && order.items.length > 0 && (
              <div className={styles.invoiceItemsList}>
                {order.items.map((item: any, idx: number) => {
                  const variant = [item.selectedColor, item.selectedSize].filter(Boolean).join(' / ');
                  const lineTotal = item.totalPrice || (item.unitPrice ? item.unitPrice * (item.quantity || 1) : 0);
                  return (
                    <div key={item.id || idx} className={styles.invoiceItemRow}>
                      <div className={styles.invoiceItemLeft}>
                        {item.productImage && (
                          <img src={item.productImage} alt={item.productName} className={styles.invoiceItemThumb} />
                        )}
                        <div>
                          <div className={styles.invoiceItemName}>{item.productName || 'DClub Classic'}</div>
                          <div className={styles.invoiceItemMeta}>
                            {variant && <span>{variant} • </span>}
                            <span>Qty: {item.quantity || 1} × ₹{item.unitPrice}</span>
                          </div>
                        </div>
                      </div>
                      <div className={styles.invoiceItemPrice}>₹{lineTotal}</div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Itemized Price Ledger */}
            <div className={styles.invoiceLedger}>
              <div className={styles.invoiceRow}>
                <span>Item Subtotal</span>
                <span>
                  ₹{order?.summary?.subtotal ?? order?.items?.reduce((acc: number, i: any) => acc + (i.unitPrice * (i.quantity || 1)), 0) ?? orderTotal}
                </span>
              </div>
              {Number(order?.summary?.discount || 0) > 0 && (
                <div className={`${styles.invoiceRow} ${styles.discountRow}`}>
                  <span>Discount</span>
                  <span>-₹{order?.summary?.discount}</span>
                </div>
              )}
              <div className={styles.invoiceRow}>
                <span>Shipping & Delivery Fee</span>
                <span>
                  {order?.summary?.shipping === 0 ? (
                    <span className={styles.freeBadge}>FREE</span>
                  ) : (
                    `₹${order?.summary?.shipping ?? 0}`
                  )}
                </span>
              </div>
              <div className={styles.invoiceRow}>
                <span>Taxes & GST</span>
                <span className={styles.taxIncluded}>Included</span>
              </div>
              <div className={styles.invoiceDivider} />
              <div className={styles.invoiceTotalRow}>
                <span>{isCod ? 'Total Payable on Delivery' : 'Total Paid'}</span>
                <span className={styles.invoiceTotalAmount}>₹{orderTotal}</span>
              </div>
            </div>

            {/* Shipping Destination */}
            {order?.shippingAddress && (
              <div className={styles.invoiceAddressBox}>
                <span className={styles.invoiceAddressLabel}>Delivering To:</span>
                <span>
                  {order.shippingAddress.fullName || order.shippingAddress.firstName} — {order.shippingAddress.addressLine1 || order.shippingAddress.line1}, {order.shippingAddress.city} {order.shippingAddress.postalCode}
                </span>
              </div>
            )}
          </div>

          <div className={styles.infoBox}>
            <p style={{ margin: 0 }}>
              An order confirmation notification has been sent to your registered mobile number and email.
              You will receive SMS tracking updates once your package is dispatched with our courier partner.
            </p>
          </div>

          <div className={styles.actionsGroup}>
            <Link href={routes.public.shop} className={styles.primaryBtn}>
              <Sparkles size={16} />
              <span>Continue Shopping</span>
            </Link>
            <Link href={routes.auth.account} className={styles.secondaryBtn}>
              <Package size={16} />
              <span>View My Orders</span>
            </Link>
          </div>
        </div>
      </Container>
    </div>
  );
}

export default function CheckoutSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className={styles.successPage}>
          <Container>
            <div className={styles.successCard}>
              <div className={styles.skeletonIcon} />
              <div className={styles.skeletonTitle} />
              <div className={styles.skeletonSubtitle} />
              <div className={styles.skeletonMeta} />
            </div>
          </Container>
        </div>
      }
    >
      <CheckoutSuccessContent />
    </Suspense>
  );
}
