import type { Order } from '@dclub/types';
import { apiClient, apiEndpoints } from '../api';

export interface RequestReturnPayload {
  reason: string;
  notes?: string;
  refundPreference?: 'ORIGINAL_SOURCE' | 'STORE_CREDIT' | 'UPI' | 'BANK_ACCOUNT';
  refundPaymentMethodId?: string;
  refundUpiId?: string;
  refundBankDetails?: {
    accountHolderName?: string;
    accountNumber?: string;
    ifscCode?: string;
    bankName?: string;
  };
  savePaymentMethod?: boolean;
}

export interface UpdateOrderAddressPayload {
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  postalCode: string;
}

export interface OrderRepository {
  getUserOrders(): Promise<Order[]>;
  getOrderById(id: string): Promise<Order>;
  requestReturn(id: string, payload: RequestReturnPayload): Promise<Order>;
  updateOrderAddress(id: string, payload: UpdateOrderAddressPayload): Promise<Order>;
}

export const apiOrderRepository: OrderRepository = {
  async getUserOrders() {
    const response = await apiClient.get<{ data: Order[] }>(apiEndpoints.orders.list);
    return response.data;
  },

  async getOrderById(id: string) {
    const response = await apiClient.get<{ data: Order }>(apiEndpoints.orders.get(id));
    return response.data;
  },

  async requestReturn(id: string, payload: RequestReturnPayload) {
    const response = await apiClient.post<{ data: Order }>(apiEndpoints.orders.requestReturn(id), payload);
    return response.data;
  },

  async updateOrderAddress(id: string, payload: UpdateOrderAddressPayload) {
    const response = await apiClient.put<{ data: Order }>(apiEndpoints.orders.updateAddress(id), payload);
    return response.data;
  },
};
