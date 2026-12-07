import { apiClient, apiEndpoints } from '../api';
import type { AppliedCoupon } from '@dclub/types';

export interface CheckoutSessionPayload {
  items: Array<{
    productId: string;
    variantId?: string;
    quantity: number;
  }>;
  addressId: string;
  paymentMethod: 'ONLINE' | 'COD';
  couponCode?: string;
  customerNotes?: string;
}

export interface CheckoutSessionResponse {
  orderId: string;
  orderNumber: string;
  receiptToken: string;
  paymentMethod: 'ONLINE' | 'COD';
  redirectUrl: string | null;
  phonePeEnv: 'SANDBOX' | 'PRODUCTION';
}

export interface VerifyPaymentPayload {
  orderId: string;
}

export interface OrderReceipt {
  id: string;
  orderNumber: string;
  status?: string;
  paymentMethod: 'ONLINE' | 'COD';
  paymentStatus: string;
  paymentOrderId?: string;
  summary?: {
    subtotal: number;
    discount: number;
    tax: number;
    shipping: number;
    total: number;
    currency: string;
  };
  shippingAddress?: any;
  billingAddress?: any;
  items?: any[];
  createdAt?: string;
}

export interface VerifyPaymentResponse {
  verified: boolean;
  status?: 'PAID' | 'FAILED' | 'PENDING';
  message?: string;
  order: any;
}

export interface CheckoutRepository {
  createSession(payload: CheckoutSessionPayload): Promise<CheckoutSessionResponse>;
  verifyPayment(payload: VerifyPaymentPayload): Promise<VerifyPaymentResponse>;
  cancelSession(orderId: string): Promise<{ success: boolean }>;
  getOrderReceipt(orderId: string, token: string): Promise<OrderReceipt>;
  getConfig(): Promise<{ gateway: 'PHONEPE'; phonePeEnv: 'SANDBOX' | 'PRODUCTION'; isConfigured: boolean }>;
  validateCoupon(code: string, subtotal: number): Promise<AppliedCoupon>;
}

export const apiCheckoutRepository: CheckoutRepository = {
  async createSession(payload: CheckoutSessionPayload) {
    const response = await apiClient.post<{ data: CheckoutSessionResponse }>(
      apiEndpoints.checkout.createSession,
      payload
    );
    return response.data;
  },

  async verifyPayment(payload: VerifyPaymentPayload) {
    const response = await apiClient.post<{ data: VerifyPaymentResponse }>(
      apiEndpoints.checkout.verifyPayment,
      payload
    );
    return response.data;
  },

  async cancelSession(orderId: string) {
    const response = await apiClient.post<{ data: { success: boolean } }>(
      apiEndpoints.checkout.cancelSession,
      { orderId }
    );
    return response.data;
  },

  async getOrderReceipt(orderId: string, token: string) {
    const response = await apiClient.get<{ data: OrderReceipt }>(apiEndpoints.checkout.receipt(orderId), {
      headers: { 'X-Order-Receipt-Token': token },
    });
    return response.data;
  },

  async getConfig() {
    const response = await apiClient.get<{ data: { gateway: 'PHONEPE'; phonePeEnv: 'SANDBOX' | 'PRODUCTION'; isConfigured: boolean } }>(apiEndpoints.checkout.config);
    return response.data;
  },

  async validateCoupon(code: string, subtotal: number) {
    const response = await apiClient.post<{ data: AppliedCoupon }>(apiEndpoints.checkout.validateCoupon, { code, subtotal });
    return response.data;
  },
};
