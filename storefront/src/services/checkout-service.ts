import {
  apiCheckoutRepository,
  type CheckoutRepository,
  type CheckoutSessionPayload,
  type CheckoutSessionResponse,
  type OrderReceipt,
  type VerifyPaymentPayload,
  type VerifyPaymentResponse,
} from '../repositories';
import type { AppliedCoupon } from '@dclub/types';

declare global {
  interface Window {
    PhonePeCheckout?: {
      transact: (options: {
        tokenUrl: string;
        type?: 'IFRAME' | 'REDIRECT';
        callback?: (response: 'USER_CANCEL' | 'CONCLUDED') => void;
      }) => void;
    };
  }
}

export interface CheckoutService {
  createSession(payload: CheckoutSessionPayload): Promise<CheckoutSessionResponse>;
  verifyPayment(payload: VerifyPaymentPayload): Promise<VerifyPaymentResponse>;
  cancelSession(orderId: string): Promise<{ success: boolean }>;
  getOrderReceipt(orderId: string, token: string): Promise<OrderReceipt>;
  getConfig(): Promise<{ gateway: 'PHONEPE'; phonePeEnv: 'SANDBOX' | 'PRODUCTION'; isConfigured: boolean }>;
  validateCoupon(code: string, subtotal: number): Promise<AppliedCoupon>;
  openPhonePeCheckout(redirectUrl: string, callback: (response: 'USER_CANCEL' | 'CONCLUDED') => void): Promise<void>;
}

export const createCheckoutService = (repository: CheckoutRepository): CheckoutService => ({
  async createSession(payload: CheckoutSessionPayload) {
    return repository.createSession(payload);
  },

  async verifyPayment(payload: VerifyPaymentPayload) {
    return repository.verifyPayment(payload);
  },

  async cancelSession(orderId: string) {
    return repository.cancelSession(orderId);
  },

  async getOrderReceipt(orderId: string, token: string) {
    return repository.getOrderReceipt(orderId, token);
  },

  async getConfig() {
    return repository.getConfig();
  },

  async validateCoupon(code: string, subtotal: number) {
    return repository.validateCoupon(code, subtotal);
  },

  async openPhonePeCheckout(redirectUrl: string, callback: (response: 'USER_CANCEL' | 'CONCLUDED') => void) {
    if (typeof window === 'undefined') throw new Error('PhonePe checkout is only available in a browser.');

    if (!window.PhonePeCheckout) {
      await new Promise<void>((resolve, reject) => {
        const existingScript = document.getElementById('phonepe-checkout-script') as HTMLScriptElement | null;
        if (existingScript) {
          existingScript.addEventListener('load', () => resolve(), { once: true });
          existingScript.addEventListener('error', () => reject(new Error('Unable to load PhonePe checkout.')), { once: true });
          return;
        }

        const script = document.createElement('script');
        script.id = 'phonepe-checkout-script';
        script.src = 'https://mercury.phonepe.com/web/bundle/checkout.js';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Unable to load PhonePe checkout.'));
        document.body.appendChild(script);
      });
    }

    if (!window.PhonePeCheckout?.transact) {
      throw new Error('PhonePe checkout did not initialize. Please try again.');
    }

    window.PhonePeCheckout.transact({ tokenUrl: redirectUrl, type: 'IFRAME', callback });
  },
});

export const checkoutService = createCheckoutService(apiCheckoutRepository);
