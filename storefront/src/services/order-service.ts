import type { Order } from '@dclub/types';
import { apiOrderRepository, type OrderRepository, type RequestReturnPayload, type UpdateOrderAddressPayload } from '../repositories';

export interface OrderService {
  listOrders(): Promise<Order[]>;
  getUserOrders(): Promise<Order[]>;
  getOrderById(id: string): Promise<Order>;
  requestReturn(id: string, payload: RequestReturnPayload): Promise<Order>;
  updateOrderAddress(id: string, payload: UpdateOrderAddressPayload): Promise<Order>;
}

export const createOrderService = (repository: OrderRepository): OrderService => ({
  async listOrders() {
    return repository.getUserOrders();
  },

  async getUserOrders() {
    return repository.getUserOrders();
  },

  async getOrderById(id: string) {
    return repository.getOrderById(id);
  },

  async requestReturn(id: string, payload: RequestReturnPayload) {
    return repository.requestReturn(id, payload);
  },

  async updateOrderAddress(id: string, payload: UpdateOrderAddressPayload) {
    return repository.updateOrderAddress(id, payload);
  },
});

export const orderService = createOrderService(apiOrderRepository);
