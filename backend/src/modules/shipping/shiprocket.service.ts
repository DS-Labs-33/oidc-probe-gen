import { randomUUID } from 'crypto';
import { config } from '../../config/env';
import { logger } from '../../logger';
import { AppError } from '../../errors/AppError';
import { pool } from '../../infrastructure/database';
import { Order } from '../../types';
import { allocateShiprocketLineDiscounts, calculateShiprocketNetSubtotal } from './shiprocket-pricing';

export interface ShiprocketOrderPayload {
  orderId: string;
  orderNumber: string;
  orderDate: string;
  paymentMethod: 'COD' | 'ONLINE';
  totalAmount: number;
  subtotal?: number;
  discountAmount?: number;
  shippingCharges?: number;
  weightKg: number;
  lengthCm: number;
  breadthCm: number;
  heightCm: number;
  courierId?: number;
  customer: {
    name: string;
    email: string;
    phone: string;
    address: string;
    address2?: string;
    landmark?: string;
    city: string;
    state: string;
    pincode: string;
  };
  pickupLocation?: string;
  items: Array<{
    name: string;
    sku: string;
    units: number;
    sellingPrice: number;
  }>;
}

export interface ShiprocketOrderResult {
  orderId: string;
  shipmentId: string;
  awbCode: string | null;
  courierName: string | null;
  status: string;
}

export interface ShiprocketCourierOption {
  courierId: number;
  name: string;
  rate: number;
  etd: string | null;
  estimatedDeliveryDays: number | null;
  codAvailable: boolean;
}

export interface ShiprocketServiceabilityRequest {
  deliveryPincode: string;
  pickupPincode?: string;
  weightKg: number;
  lengthCm?: number;
  breadthCm?: number;
  heightCm?: number;
  declaredValue?: number;
  cod: boolean;
}

export interface TrackingActivity {
  date: string;
  status: string;
  activity: string;
  location: string;
}

export interface TrackingResult {
  orderId: string;
  awbCode: string;
  currentStatus: string;
  carrierName: string;
  estimatedDelivery?: string;
  activities: TrackingActivity[];
}

export class ShiprocketService {
  private token: string | null = null;
  private tokenExpiry: number = 0;

  get baseUrl(): string {
    return 'https://apiv2.shiprocket.in/v1/external';
  }

  private getHeaders(token?: string | null, extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...extra,
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return headers;
  }

  /**
   * Helper: Authenticate with Shiprocket API
   */
  private async getAuthToken(): Promise<string | null> {
    const email = config.SHIPROCKET_EMAIL;
    const password = config.SHIPROCKET_PASSWORD;

    if (!email || !password) {
      return null;
    }

    // Reuse existing valid token (tokens usually valid for 10 days)
    if (this.token && Date.now() < this.tokenExpiry) {
      return this.token;
    }

    try {
      const res = await fetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: this.getHeaders(null, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json()) as any;
      if (res.ok && data.token) {
        this.token = data.token;
        // Expire in 9 days
        this.tokenExpiry = Date.now() + 9 * 24 * 60 * 60 * 1000;
        return this.token;
      }

      logger.warn({ data }, 'Failed to authenticate with Shiprocket');
      return null;
    } catch (err) {
      logger.error({ err }, 'Error connecting to Shiprocket auth');
      return null;
    }
  }

  /**
   * Check if live Shiprocket credentials are provided
   */
  isConfigured(): boolean {
    return Boolean(config.SHIPROCKET_EMAIL && config.SHIPROCKET_PASSWORD);
  }

  /**
   * Test Shiprocket credentials & connection
   */
  async testConnection(): Promise<{
    configured: boolean;
    authenticated: boolean;
    email: string | null;
    message: string;
    tokenExpiry?: string;
  }> {
    const email = config.SHIPROCKET_EMAIL;
    const password = config.SHIPROCKET_PASSWORD;

    if (!email || !password) {
      return {
        configured: false,
        authenticated: false,
        email: null,
        message: 'Shiprocket API-user credentials are not configured. Shipping operations are disabled.',
      };
    }

    try {
      const res = await fetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: this.getHeaders(null, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ email, password }),
      });

      const data = (await res.json()) as any;

      if (res.ok && data.token) {
        this.token = data.token;
        this.tokenExpiry = Date.now() + 9 * 24 * 60 * 60 * 1000;
        return {
          configured: true,
          authenticated: true,
          email,
          message: 'Shiprocket authentication successful. Connected to live API.',
          tokenExpiry: new Date(this.tokenExpiry).toISOString(),
        };
      }

      return {
        configured: true,
        authenticated: false,
        email,
        message: data.message || 'Shiprocket authentication failed. Please verify your email and password.',
      };
    } catch (err: any) {
      return {
        configured: true,
        authenticated: false,
        email,
        message: `Network error connecting to Shiprocket: ${err.message || 'Check network connection'}`,
      };
    }
  }

  /**
   * Create an order in Shiprocket
   */
  async createOrder(payload: ShiprocketOrderPayload): Promise<ShiprocketOrderResult> {
    const token = await this.getAuthToken();

    if (!token) {
      throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });
    }

    try {
      const lineDiscounts = allocateShiprocketLineDiscounts(
        payload.items.map((item) => ({ sellingPrice: item.sellingPrice, units: item.units })),
        Number(payload.discountAmount || 0)
      );
      const phoneClean = payload.customer.phone.replace(/[^0-9]/g, '').slice(-10) || '9999999999';

      const nameParts = (payload.customer.name || 'Customer').trim().split(/\s+/);
      const firstName = nameParts[0] || 'Customer';
      const lastName = nameParts.slice(1).join(' ') || '';

      const addressLine1 = payload.customer.address?.trim() || '';
      const secondaryAddress = (payload.customer.landmark || payload.customer.address2 || '').trim();
      const rawEmail = (payload.customer.email || '').trim();
      const customerEmail = rawEmail && rawEmail.includes('@') && !rawEmail.endsWith('@thedclub.com') && !rawEmail.endsWith('@dclub.in')
        ? rawEmail
        : undefined;

      const srPayload: any = {
        order_id: payload.orderNumber || payload.orderId,
        order_date: payload.orderDate
          ? new Date(payload.orderDate).toISOString().slice(0, 19).replace('T', ' ')
          : new Date().toISOString().slice(0, 19).replace('T', ' '),
        pickup_location: payload.pickupLocation || config.SHIPROCKET_PICKUP_LOCATION,
        channel_id: '',
        comment: 'DClub Order Dispatch',
        billing_customer_name: firstName,
        billing_last_name: lastName,
        billing_address: addressLine1,
        billing_address_2: secondaryAddress,
        billing_city: payload.customer.city,
        billing_pincode: payload.customer.pincode,
        billing_state: payload.customer.state,
        billing_country: 'India',
        ...(customerEmail ? { billing_email: customerEmail } : {}),
        billing_phone: phoneClean,
        shipping_is_billing: true,
        shipping_customer_name: firstName,
        shipping_last_name: lastName,
        shipping_address: addressLine1,
        shipping_address_2: secondaryAddress,
        shipping_city: payload.customer.city,
        shipping_pincode: payload.customer.pincode,
        shipping_country: 'India',
        shipping_state: payload.customer.state,
        ...(customerEmail ? { shipping_email: customerEmail } : {}),
        shipping_phone: phoneClean,
        order_items: payload.items.map((item, index) => ({
          name: item.name,
          sku: item.sku || 'SKU-ITEM',
          units: item.units,
          selling_price: item.sellingPrice,
          discount: lineDiscounts[index],
        })),
        payment_method: payload.paymentMethod === 'COD' ? 'COD' : 'Prepaid',
        sub_total: calculateShiprocketNetSubtotal(
          payload.subtotal != null
            ? payload.subtotal
            : Number(payload.totalAmount) - Number(payload.shippingCharges || 0) + Number(payload.discountAmount || 0),
          Number(payload.discountAmount || 0)
        ),
        total_discount: Math.round((payload.discountAmount || 0) * 100) / 100,
        shipping_charges: Math.round((payload.shippingCharges || 0) * 100) / 100,
        total: Math.max(0, Math.round(Number(payload.totalAmount) * 100) / 100),
        cod_amount: payload.paymentMethod === 'COD' ? Math.max(0, Math.round(Number(payload.totalAmount) * 100) / 100) : 0,
        length: payload.lengthCm,
        breadth: payload.breadthCm,
        height: payload.heightCm,
        weight: payload.weightKg,
      };

      const res = await fetch(`${this.baseUrl}/orders/create/adhoc`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(srPayload),
      });

      const data = (await res.json()) as any;

      if (!res.ok || !data.order_id) {
        logger.error({ data }, 'Shiprocket order creation error');
        let errorMsg = data.message;
        if (data.errors && typeof data.errors === 'object') {
          const details = Object.entries(data.errors)
            .map(([field, errs]) => `${field}: ${Array.isArray(errs) ? errs.join(', ') : errs}`)
            .join(' | ');
          errorMsg = errorMsg ? `${errorMsg} (${details})` : details;
        }
        throw new AppError({
          message: errorMsg || 'Failed to create shipment in Shiprocket',
          statusCode: 502,
          code: 'SHIPROCKET_ERROR',
        });
      }

      const shipmentId = String(data.shipment_id || data.order_id);
      let awbCode: string | null = data.awb_code || null;
      let courierName: string | null = data.courier_name || null;

      if (!awbCode && payload.courierId) {
        const awbResult = await this.generateAwb(shipmentId, payload.courierId);
        awbCode = awbResult.awbCode;
        courierName = awbResult.courierName;
      }

      return {
        orderId: String(data.order_id),
        shipmentId,
        awbCode,
        courierName,
        status: data.status || 'NEW',
      };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err }, 'Error connecting to Shiprocket');
      throw new AppError({
        message: 'Could not connect to shipping provider. Please check credentials.',
        statusCode: 503,
        code: 'SHIPROCKET_UNAVAILABLE',
      });
    }
  }

  async pushOrder(order: any): Promise<{ success: boolean; shiprocketOrderId?: string; shiprocketShipmentId?: string; message?: string }> {
    try {
      if (!this.isConfigured() || !order?.shippingAddress) {
        return { success: false, message: 'Not configured or missing shipping address' };
      }
      if (order.awbCode || order.shiprocketOrderId) {
        return { success: true, shiprocketOrderId: order.shiprocketOrderId };
      }

      const addr = order.shippingAddress;

      let customerEmail = (order.customerEmail || order.userEmail || addr.email || '').trim();
      if (!customerEmail && order.userId) {
        const { rows: uRows } = await pool.query('SELECT email FROM public.users WHERE id = $1 LIMIT 1', [order.userId]);
        if (uRows[0]?.email) {
          customerEmail = uRows[0].email.trim();
        }
      }

      const realEmail = customerEmail && customerEmail.includes('@') && !customerEmail.endsWith('@thedclub.com') && !customerEmail.endsWith('@dclub.in')
        ? customerEmail
        : undefined;

      const phoneClean = (addr.phone || '9999999999').replace(/[^0-9]/g, '').slice(-10) || '9999999999';

      const addrLine1 = (addr.addressLine1 || '').trim();
      const addrLine2 = (addr.addressLine2 || '').trim();
      const landmark = (addr.landmark || '').trim();

      let completeAddress = addrLine1;
      if (addrLine2 && !completeAddress.includes(addrLine2)) {
        completeAddress = completeAddress ? `${completeAddress}, ${addrLine2}` : addrLine2;
      }
      if (completeAddress.length < 10 && landmark) {
        completeAddress = `${completeAddress}, ${landmark}`;
      }

      const secondaryAddress = landmark || addrLine2 || '';

      const items = await Promise.all((order.items || []).map(async (i: any) => {
        let itemSku = (i.variantSku || i.variant_sku || '').trim();
        if (!itemSku && (i.variantId || i.variant_id)) {
          const { rows: vRows } = await pool.query(
            'SELECT sku FROM public.product_variants WHERE id = $1 LIMIT 1',
            [i.variantId || i.variant_id]
          );
          if (vRows[0]?.sku) itemSku = vRows[0].sku.trim();
        }
        if (!itemSku) {
          itemSku = (i.productSku || i.product_sku || 'SKU').trim();
        }

        const details = [i.selectedColor || i.selected_color, i.selectedSize || i.selected_size].filter(Boolean).join(' / ');
        const itemName = details ? `${i.productName || i.product_name || 'Item'} (${details})` : (i.productName || i.product_name || 'Item');

        return {
          name: itemName,
          sku: itemSku,
          units: i.quantity || 1,
          sellingPrice: i.unitPrice || i.unit_price || 0,
        };
      }));

      const destCity = (addr.city || '').trim();
      const destState = (addr.state || '').trim();
      const destPincode = String(addr.postalCode || addr.pincode || '').trim();
      if (!destCity || !destState || !destPincode) {
        return { success: false, message: 'Incomplete delivery city, state, or pincode.' };
      }

      const res = await this.createOrder({
        orderId: order.id,
        orderNumber: order.orderNumber || order.id,
        orderDate: order.createdAt,
        paymentMethod: order.paymentMethod === 'COD' ? 'COD' : 'ONLINE',
        totalAmount: order.summary?.total || order.total || 0,
        subtotal: order.summary?.subtotal || order.subtotal || order.summary?.total || order.total || 0,
        discountAmount: order.summary?.discount || order.discount || 0,
        shippingCharges: order.summary?.shipping || order.shipping || 0,
        weightKg: 0.5,
        lengthCm: 10,
        breadthCm: 10,
        heightCm: 10,
        pickupLocation: config.SHIPROCKET_PICKUP_LOCATION,
        customer: {
          name: addr.fullName || 'Customer',
          email: realEmail,
          phone: phoneClean,
          address: completeAddress || 'Address',
          address2: addrLine2 || undefined,
          landmark: secondaryAddress || undefined,
          city: destCity,
          state: destState,
          pincode: destPincode,
        },
        items,
      });

      if (res.orderId && order?.id) {
        await pool.query(
          `UPDATE public.orders 
           SET shiprocket_order_id = $1,
               shiprocket_shipment_id = COALESCE($2, shiprocket_shipment_id),
               awb_code = COALESCE($3, awb_code),
               carrier = COALESCE($4, carrier),
               shipment_status = COALESCE($5, shipment_status, 'AWB_PENDING'),
               updated_at = NOW() 
           WHERE id = $6`,
          [
            String(res.orderId),
            res.shipmentId ? String(res.shipmentId) : null,
            res.awbCode || null,
            res.courierName || null,
            res.awbCode ? 'AWB_ASSIGNED' : 'AWB_PENDING',
            order.id,
          ]
        ).catch((err) => {
          logger.error({ err, orderId: order.id }, 'Failed to persist Shiprocket IDs to orders table');
        });
      }
      return { success: true, shiprocketOrderId: res.orderId, shiprocketShipmentId: res.shipmentId };
    } catch (err: any) {
      logger.error({ err, orderId: order?.id }, 'Shiprocket order push failed');
      return { success: false, message: err?.message };
    }
  }

  /**
   * Fetch Shiprocket order details by numeric Shiprocket Order ID or channel order number
   * and resolve its true shipment_id, status, and tracking information.
   */
  async getOrderDetails(srOrderIdOrChannelNumber: string | number): Promise<{
    orderId: string;
    shipmentId: string | null;
    status: string;
    awbCode: string | null;
    courierName: string | null;
  } | null> {
    const token = await this.getAuthToken();
    if (!token) return null;

    try {
      let srId: string | number = srOrderIdOrChannelNumber;
      const isNumeric = /^\d+$/.test(String(srOrderIdOrChannelNumber).trim());
      if (!isNumeric) {
        const searchRes = await fetch(
          `${this.baseUrl}/orders?filter_by=channel_order_id&filter_val=${encodeURIComponent(String(srOrderIdOrChannelNumber))}`,
          { headers: this.getHeaders(token) }
        );
        if (searchRes.ok) {
          const searchData = (await searchRes.json()) as any;
          if (Array.isArray(searchData?.data) && searchData.data.length > 0) {
            srId = searchData.data[0].id;
          } else {
            return null;
          }
        } else {
          return null;
        }
      }

      const res = await fetch(`${this.baseUrl}/orders/show/${srId}`, {
        headers: this.getHeaders(token),
      });

      if (!res.ok) return null;

      const body = (await res.json()) as any;
      const srOrder = body?.data || body;
      if (!srOrder || !srOrder.id) return null;

      const rawShipments = srOrder.shipments;
      const srShipment = Array.isArray(rawShipments) ? (rawShipments[0] || {}) : (rawShipments || {});
      const awbData = srOrder.awb_data || {};

      const shipmentId = (srShipment.id || srShipment.shipment_id) ? String(srShipment.id || srShipment.shipment_id) : null;
      const awbCode = (srShipment.awb || awbData.awb || '').trim() || null;
      const courierName = (srShipment.courier || srShipment.courier_name || awbData.courier_name || '').trim() || null;
      const status = String(srShipment.status || srOrder.status || '').trim();

      return {
        orderId: String(srOrder.id),
        shipmentId,
        status,
        awbCode,
        courierName,
      };
    } catch (err) {
      logger.error({ err, srOrderIdOrChannelNumber }, 'Failed to fetch Shiprocket order details');
      return null;
    }
  }

  async syncOrderDetails(orderId: string): Promise<{ success: boolean; data?: any; message?: string }> {
    const token = await this.getAuthToken();
    if (!token) {
      return { success: false, message: 'Shiprocket API credentials not configured' };
    }

    try {
      const { rows: orders } = await pool.query(
        'SELECT id, order_number, status, shipment_status, shiprocket_order_id, awb_code, carrier FROM public.orders WHERE id = $1 LIMIT 1',
        [orderId]
      );
      const order = orders[0];
      if (!order) {
        return { success: false, message: 'Order not found' };
      }

      let srOrderId = order.shiprocket_order_id;
      if (!srOrderId) {
        // Resolve channel order ID via Shiprocket orders query
        const searchRes = await fetch(
          `${this.baseUrl}/orders?filter_by=channel_order_id&filter_val=${encodeURIComponent(order.order_number)}`,
          { headers: this.getHeaders(token) }
        );
        if (searchRes.ok) {
          const searchData = (await searchRes.json()) as any;
          if (Array.isArray(searchData?.data) && searchData.data.length > 0) {
            srOrderId = String(searchData.data[0].id);
            await pool.query(
              'UPDATE public.orders SET shiprocket_order_id = $1, updated_at = NOW() WHERE id = $2',
              [srOrderId, orderId]
            );
          }
        }
      }

      if (!srOrderId) {
        return { success: false, message: 'Order has not yet been registered or found in Shiprocket' };
      }

      const res = await fetch(`${this.baseUrl}/orders/show/${srOrderId}`, {
        headers: this.getHeaders(token),
      });

      if (!res.ok) {
        return { success: false, message: `Shiprocket API error: ${res.status}` };
      }

      const body = (await res.json()) as any;
      const srOrder = body?.data || body;
      const rawShipments = srOrder?.shipments;
      const srShipment = Array.isArray(rawShipments) ? (rawShipments[0] || {}) : (rawShipments || {});
      const awbData = srOrder?.awb_data || {};

      const courierName = (srShipment.courier || srShipment.courier_name || awbData.courier_name || '').trim() || null;
      const courierId = srShipment.courier_id || srShipment.courier_company_id ? Number(srShipment.courier_id || srShipment.courier_company_id) : null;
      const awb = (srShipment.awb || awbData.awb || '').trim() || null;

      // Authoritative courier freight charges deducted by Shiprocket (Passbook / Wallet deduction)
      const rawCourierFreight =
        awbData?.charges?.freight_charges ||
        awbData?.charges?.applied_weight_amount ||
        awbData?.charges?.charged_weight_amount ||
        srShipment?.freight_charges ||
        srShipment?.courier_charges ||
        srShipment?.rate;

      const courierCost = (awb && rawCourierFreight) ? (parseFloat(rawCourierFreight) || 0) : 0;
      const shipmentId = (srShipment.id || srShipment.shipment_id) ? String(srShipment.id || srShipment.shipment_id) : null;

      const srRawStatus = String(srShipment.status || srOrder.status || '').toUpperCase().trim();
      const srOrderStatus = String(srOrder.status || '').toUpperCase().trim();
      const srOrderStatusCode = Number(srOrder.status_code || 0);

      // Distinguish between full Order cancellation in Shiprocket vs single Shipment/AWB cancellation
      const isOrderCancelledInSr =
        srOrderStatus === 'CANCELED' ||
        srOrderStatus === 'CANCELLED' ||
        srOrderStatusCode === 5;

      const isShipmentCancelledInSr =
        srRawStatus.includes('CANCEL') ||
        (!awb && (srRawStatus === 'NEW' || srRawStatus === 'PENDING' || srOrderStatus === 'NEW'));

      // Logistics Status Mapping:
      let nextShipmentStatus = 'AWB_PENDING';

      if (isOrderCancelledInSr) {
        nextShipmentStatus = 'CANCELLED';
      } else if (isShipmentCancelledInSr || !awb) {
        nextShipmentStatus = 'AWB_PENDING';
      } else if (srRawStatus.includes('DELIVERED') && !srRawStatus.includes('RTO') && !srRawStatus.includes('UNDELIVERED')) {
        nextShipmentStatus = 'DELIVERED';
      } else if (srRawStatus.includes('OUT FOR DELIVERY') || srRawStatus.includes('SELF ATTEMPT')) {
        nextShipmentStatus = 'OUT_FOR_DELIVERY';
      } else if (srRawStatus.includes('IN TRANSIT') || srRawStatus.includes('REACHED') || srRawStatus.includes('SHIPPED')) {
        nextShipmentStatus = 'IN_TRANSIT';
      } else if (srRawStatus.includes('PICKED UP')) {
        nextShipmentStatus = 'PICKED_UP';
      } else if (srRawStatus.includes('PICKUP SCHEDULED') || srRawStatus.includes('PICKUP QUEUED')) {
        nextShipmentStatus = 'PICKUP_SCHEDULED';
      } else if (srRawStatus.includes('AWB ASSIGNED') || srRawStatus.includes('LABEL GENERATED') || srRawStatus === 'READY TO SHIP' || awb) {
        nextShipmentStatus = 'AWB_ASSIGNED';
      } else if (srRawStatus.includes('RTO DELIVERED')) {
        nextShipmentStatus = 'RTO_DELIVERED';
      } else if (srRawStatus.includes('RTO')) {
        nextShipmentStatus = 'RTO_INITIATED';
      } else if (srRawStatus.includes('UNDELIVERED')) {
        nextShipmentStatus = 'UNDELIVERED_NDR';
      }

      // Resolved active tracking values: if cancelled/pending, awb and carrier are cleared
      const activeAwb = (nextShipmentStatus === 'AWB_PENDING' || nextShipmentStatus === 'CANCELLED') ? null : awb;
      const activeCourier = (nextShipmentStatus === 'AWB_PENDING' || nextShipmentStatus === 'CANCELLED') ? null : courierName;

      // Commercial Status Mapping:
      const isReturn = (order.order_number && order.order_number.endsWith('-RET')) || String(order.status).startsWith('RETURN_');
      let nextCommercialStatus = order.status;

      if (isReturn) {
        const REVERSE_RANK: Record<string, number> = {
          'RETURN_REQUESTED': 1,
          'RETURN_APPROVED': 2,
          'RETURN_PICKUP_SCHEDULED': 3,
          'RETURN_PICKED_UP': 4,
          'RETURN_IN_TRANSIT': 5,
          'RETURN_OUT_FOR_DELIVERY': 6,
          'RETURN_DELIVERED': 7,
          'RETURN_VERIFIED': 8,
          'RETURN_REJECTED': 99,
          'REFUNDED': 100,
        };

        let detectedReturnStatus: string | null = null;
        if (srRawStatus.includes('DELIVERED') && !srRawStatus.includes('UNDELIVERED')) {
          detectedReturnStatus = 'RETURN_DELIVERED';
        } else if (srRawStatus.includes('OUT FOR DELIVERY')) {
          detectedReturnStatus = 'RETURN_OUT_FOR_DELIVERY';
        } else if (srRawStatus.includes('IN TRANSIT') || srRawStatus.includes('SHIPPED') || srRawStatus.includes('REACHED')) {
          detectedReturnStatus = 'RETURN_IN_TRANSIT';
        } else if (srRawStatus.includes('PICKED UP')) {
          detectedReturnStatus = 'RETURN_PICKED_UP';
        } else if (
          srRawStatus.includes('PICKUP SCHEDULED') ||
          srRawStatus.includes('PICKUP QUEUED') ||
          srRawStatus.includes('AWB ASSIGNED') ||
          activeAwb
        ) {
          detectedReturnStatus = 'RETURN_PICKUP_SCHEDULED';
        }

        if (detectedReturnStatus && order.status !== 'REFUNDED' && order.status !== 'RETURN_REJECTED') {
          const currentRank = REVERSE_RANK[order.status] ?? 0;
          const newRank = REVERSE_RANK[detectedReturnStatus] ?? 0;
          if (newRank > currentRank) {
            nextCommercialStatus = detectedReturnStatus;
          }
        }
        nextShipmentStatus = detectedReturnStatus || nextShipmentStatus;
      } else {
        if (isOrderCancelledInSr) {
          // Authoritative order cancellation from Shiprocket dashboard
          nextCommercialStatus = 'CANCELLED';
        } else if (nextShipmentStatus === 'DELIVERED') {
          nextCommercialStatus = 'DELIVERED';
        } else if (order.status !== 'CANCELLED') {
          nextCommercialStatus = 'CONFIRMED';
        }
      }

      // If commercial order transitioned to CANCELLED from Shiprocket sync, release inventory and coupons
      if (nextCommercialStatus === 'CANCELLED' && order.status !== 'CANCELLED' && order.status !== 'RTO_DELIVERED') {
        const { rows: items } = await pool.query(
          'SELECT variant_id, quantity FROM public.order_items WHERE order_id = $1 AND variant_id IS NOT NULL',
          [orderId]
        );
        for (const item of items) {
          await pool.query(
            'UPDATE public.inventory SET quantity_available = quantity_available + $1, updated_at = NOW() WHERE variant_id = $2',
            [item.quantity, item.variant_id]
          );
        }
        const { rows: usages } = await pool.query(
          'SELECT coupon_id FROM public.coupon_usage WHERE order_id = $1',
          [orderId]
        );
        for (const usage of usages) {
          await pool.query(
            'DELETE FROM public.coupon_usage WHERE order_id = $1 AND coupon_id = $2',
            [orderId, usage.coupon_id]
          );
          await pool.query(
            'UPDATE public.coupons SET used_count = GREATEST(0, used_count - 1), updated_at = NOW() WHERE id = $1',
            [usage.coupon_id]
          );
        }
        await pool.query(
          `UPDATE public.payments 
           SET status = 'FAILED', updated_at = NOW() 
           WHERE order_id = $1 AND payment_method = 'COD' AND status = 'PENDING'`,
          [orderId]
        );
      }

      // Update public.payments with courier logistics delivery charge (or 0 if cancelled/pending)
      await pool.query(
        `UPDATE public.payments 
         SET shipping_cost_courier = $1, updated_at = NOW() 
         WHERE order_id = $2`,
        [courierCost > 0 ? courierCost : 0, orderId]
      );

      // Update public.orders with courier, AWB, shipment status, and shipment ID
      await pool.query(
        `UPDATE public.orders 
         SET awb_code = $1,
             carrier = $2,
             shipment_status = $3,
             shiprocket_order_id = COALESCE($4, shiprocket_order_id),
             shiprocket_shipment_id = COALESCE($5, shiprocket_shipment_id),
             status = $6,
             updated_at = NOW()
         WHERE id = $7`,
        [
          activeAwb,
          activeCourier,
          nextShipmentStatus,
          srOrderId,
          shipmentId,
          nextCommercialStatus,
          orderId,
        ]
      );

      // Audit history if commercial status changed
      if (nextCommercialStatus !== order.status) {
        await pool.query(
          `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [randomUUID(), orderId, order.status, nextCommercialStatus, `Synced from Shiprocket (${srRawStatus})`]
        );

        if (nextCommercialStatus === 'DELIVERED') {
          await pool.query(
            `UPDATE public.payments 
             SET status = 'PAID', paid_at = COALESCE(paid_at, NOW()), updated_at = NOW() 
             WHERE order_id = $1 AND payment_method = 'COD' AND status <> 'PAID'`,
            [orderId]
          );
        } else if (nextCommercialStatus === 'CANCELLED') {
          await pool.query(
            `UPDATE public.payments 
             SET status = 'FAILED', updated_at = NOW() 
             WHERE order_id = $1 AND payment_method = 'COD' AND status = 'PENDING'`,
            [orderId]
          );
        }
      }

      return {
        success: true,
        data: {
          courierName: activeCourier,
          courierId: nextShipmentStatus === 'AWB_PENDING' ? null : courierId,
          awb: activeAwb,
          shipmentId,
          shipmentStatus: nextShipmentStatus,
          status: nextCommercialStatus,
          courierCost,
        },
      };
    } catch (err: any) {
      logger.error({ err, orderId }, 'Failed to sync order details from Shiprocket');
      return { success: false, message: err?.message };
    }
  }

  /**
   * Assign courier and generate AWB
   */
  async generateAwb(shipmentId: string | number, courierId?: number): Promise<{ awbCode: string; courierName: string; shipmentId: string }> {
    const token = await this.getAuthToken();
    if (!token) {
      throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });
    }

    try {
      const payload: any = { shipment_id: Number(shipmentId) || shipmentId };
      if (courierId) {
        payload.courier_id = Number(courierId);
      }

      const res = await fetch(`${this.baseUrl}/courier/assign/awb`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
      });

      const data = (await res.json()) as any;
      const responseObj = data.response?.data || data;

      if (!res.ok || !responseObj.awb_code) {
        const errorMsg = data.message || responseObj?.error || data.response?.data?.error || responseObj?.awb_assign_error || 'Shiprocket did not assign an AWB for the selected courier.';
        throw new AppError({
          message: errorMsg,
          statusCode: 502,
          code: 'AWB_ASSIGN_FAILED',
        });
      }

      return {
        awbCode: responseObj.awb_code,
        courierName: responseObj.courier_name || 'Shiprocket Courier',
        shipmentId: String(responseObj.shipment_id || shipmentId),
      };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, shipmentId, courierId }, 'Failed to assign AWB in Shiprocket');
      throw new AppError({ message: err?.message || 'AWB assignment failed', statusCode: 502, code: 'AWB_ASSIGN_FAILED' });
    }
  }

  /**
   * Reassign courier for a shipment (allowed once per 24 hours)
   */
  async reassignAwb(shipmentId: string | number, courierId: number): Promise<{ awbCode: string; courierName: string }> {
    const token = await this.getAuthToken();
    if (!token) {
      throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });
    }

    try {
      const res = await fetch(`${this.baseUrl}/courier/assign/awb`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          shipment_id: Number(shipmentId) || shipmentId,
          courier_id: Number(courierId),
          status: 'reassign',
        }),
      });

      const data = (await res.json()) as any;
      const responseObj = data.response?.data || data;

      if (!res.ok || !responseObj.awb_code) {
        const errorMsg = data.message || responseObj?.error || data.response?.data?.error || 'Failed to reassign courier in Shiprocket.';
        throw new AppError({
          message: errorMsg,
          statusCode: 502,
          code: 'AWB_REASSIGN_FAILED',
        });
      }

      return {
        awbCode: responseObj.awb_code,
        courierName: responseObj.courier_name || 'Shiprocket Courier',
      };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, shipmentId, courierId }, 'Failed to reassign AWB in Shiprocket');
      throw new AppError({ message: err?.message || 'AWB reassignment failed', statusCode: 502, code: 'AWB_REASSIGN_FAILED' });
    }
  }

  /**
   * Track shipment by AWB or order number
   */
  async trackShipment(identifier: string): Promise<TrackingResult> {
    const token = await this.getAuthToken();
    if (!token) {
      throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });
    }

    try {
      const cleanId = identifier.trim();
      let awbToTrack = cleanId;
      let dbCarrier: string | null = null;
      let dbStatus: string | null = null;

      const { rows: orderRows } = await pool.query(
        `SELECT o.id, o.order_number, o.status, o.awb_code, o.carrier, p.billing_address
         FROM public.orders o
         LEFT JOIN public.payments p ON p.order_id = o.id
         WHERE o.order_number = $1 OR o.id::text = $1 OR o.awb_code = $1
         LIMIT 1`,
        [cleanId]
      );

      let orderIdFromDb: string | null = null;
      let cityLocation = '';
      if (orderRows.length > 0) {
        orderIdFromDb = orderRows[0].id;
        dbStatus = orderRows[0].status;
        cityLocation = orderRows[0].billing_address?.city || '';
        dbCarrier = orderRows[0].carrier || null;
        if (orderRows[0].awb_code) {
          awbToTrack = orderRows[0].awb_code;
        }
      }

      let dbHistoryActivities: TrackingActivity[] = [];
      if (orderIdFromDb) {
        const { rows: histRows } = await pool.query(
          `SELECT new_status, notes, created_at 
           FROM public.order_status_history 
           WHERE order_id = $1 
           ORDER BY created_at ASC`,
          [orderIdFromDb]
        );
        dbHistoryActivities = histRows.map((h: any) => ({
          date: new Date(h.created_at).toLocaleString('en-IN'),
          status: h.new_status,
          activity: h.notes || `Order status: ${h.new_status}`,
          location: cityLocation,
        }));
      }

      const res = await fetch(`${this.baseUrl}/courier/track/awb/${encodeURIComponent(awbToTrack)}`, {
        headers: this.getHeaders(token),
      });

      const data = (await res.json()) as any;
      const trackingData = data?.tracking_data;
      const trackItem = trackingData?.shipment_track?.[0];
      const hasValidTrack = trackingData?.track_status === 1 && Boolean(trackItem?.current_status) && !trackingData?.error;

      if (!hasValidTrack) {
        return {
          orderId: cleanId,
          awbCode: awbToTrack,
          currentStatus: dbStatus || 'PROCESSING',
          carrierName: dbCarrier || 'Shiprocket Partner',
          activities: dbHistoryActivities,
        };
      }

      const activities: TrackingActivity[] = (trackingData.shipment_track_activities || []).map((act: any) => ({
        date: act.date,
        status: act.status,
        activity: act.activity,
        location: act.location,
      }));

      const resolvedStatus = (dbStatus === 'DELIVERED' || trackItem.current_status?.toUpperCase() === 'DELIVERED')
        ? 'DELIVERED'
        : (trackItem.current_status || dbStatus || 'IN_TRANSIT');

      return {
        orderId: identifier,
        awbCode: identifier,
        currentStatus: resolvedStatus,
        carrierName: trackItem?.courier_name || dbCarrier || 'Shiprocket Partner',
        estimatedDelivery: trackItem?.edd || null,
        activities,
      };
    } catch (err) {
      logger.error({ err, identifier }, 'Shiprocket tracking fetch error');
      throw new AppError({ message: 'Tracking information unavailable', statusCode: 502, code: 'TRACKING_ERROR' });
    }
  }

  /**
   * Check delivery serviceability by destination PIN code
   */
  async checkServiceability(input: ShiprocketServiceabilityRequest): Promise<{ serviceable: boolean; couriers: ShiprocketCourierOption[]; estimatedDays?: number }> {
    const token = await this.getAuthToken();
    if (!token) {
      throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });
    }

    try {
      const params = new URLSearchParams({
        pickup_postcode: input.pickupPincode || config.SHIPROCKET_PICKUP_PINCODE,
        delivery_postcode: input.deliveryPincode,
        weight: String(input.weightKg),
        cod: input.cod ? '1' : '0',
        declared_value: String(input.declaredValue || 0),
      });
      if (input.lengthCm) params.set('length', String(input.lengthCm));
      if (input.breadthCm) params.set('breadth', String(input.breadthCm));
      if (input.heightCm) params.set('height', String(input.heightCm));

      const url = `${this.baseUrl}/courier/serviceability/?${params.toString()}`;
      const res = await fetch(url, {
        headers: this.getHeaders(token),
      });

      const data = (await res.json()) as any;
      if (!res.ok) {
        throw new AppError({ message: data.message || 'Shiprocket courier serviceability check failed.', statusCode: 502, code: 'SERVICEABILITY_ERROR' });
      }
      const couriers = data?.data?.available_courier_companies || [];

      return {
        serviceable: couriers.length > 0,
        couriers: couriers.map((c: any) => ({
          courierId: Number(c.courier_company_id || c.id),
          name: c.courier_name,
          rate: Number(c.rate) || 0,
          etd: c.etd || null,
          estimatedDeliveryDays: Number(c.estimated_delivery_days) || null,
          codAvailable: c.cod === true || c.cod === 1 || c.cod === '1',
        })),
        estimatedDays: Number(couriers[0]?.estimated_delivery_days) || undefined,
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.error({ err, deliveryPincode: input.deliveryPincode }, 'Failed to check serviceability');
      throw new AppError({ message: 'Shiprocket serviceability is unavailable.', statusCode: 502, code: 'SERVICEABILITY_ERROR' });
    }
  }

  /**
   * Get printable shipping label URL
   */
  async getShippingLabel(shipmentId: string): Promise<{ labelUrl: string }> {
    const token = await this.getAuthToken();
    if (!token) {
      throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });
    }

    try {
      const res = await fetch(`${this.baseUrl}/courier/generate/label`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ shipment_id: [shipmentId] }),
      });

      const data = (await res.json()) as any;
      const labelUrl = data.label_url || data.response?.label_url || '';
      if (!res.ok || !labelUrl) {
        throw new AppError({
          message: data.message || 'Shiprocket could not generate a label for this shipment.',
          statusCode: 502,
          code: 'LABEL_GEN_FAILED',
        });
      }
      return {
        labelUrl,
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      logger.error({ err, shipmentId }, 'Failed to generate shipping label');
      throw new AppError({ message: 'Label generation failed', statusCode: 502, code: 'LABEL_GEN_FAILED' });
    }
  }

  /**
   * Cancel shipment in Shiprocket
   */
  async cancelShipment(awbs: string[]): Promise<{ success: boolean; message: string }> {
    const token = await this.getAuthToken();
    if (!token) {
      throw new AppError({
        message: 'Shiprocket API credentials are not configured.',
        statusCode: 503,
        code: 'SHIPROCKET_NOT_CONFIGURED',
      });
    }

    try {
      const res = await fetch(`${this.baseUrl}/orders/cancel/shipment/awbs`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ awbs }),
      });

      const data = (await res.json()) as any;
      return {
        success: res.ok,
        message: data.message || (res.ok ? 'Shipment cancelled in Shiprocket' : 'Cancellation failed'),
      };
    } catch (err) {
      logger.error({ err, awbs }, 'Failed to cancel shipment in Shiprocket');
      return { success: false, message: 'Could not connect to Shiprocket' };
    }
  }

  /**
   * Cancel order in Shiprocket
   */
  async cancelOrder(orderIds: (string | number)[]): Promise<{ success: boolean; message: string }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const res = await fetch(`${this.baseUrl}/orders/cancel`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ids: orderIds }),
      });

      const data = (await res.json()) as any;
      return {
        success: res.ok,
        message: data.message || (res.ok ? 'Order cancelled in Shiprocket' : 'Cancellation failed'),
      };
    } catch (err) {
      logger.error({ err, orderIds }, 'Failed to cancel order in Shiprocket');
      return { success: false, message: 'Could not connect to Shiprocket' };
    }
  }

  /**
   * Update customer delivery address on an active Shiprocket order
   */
  async updateDeliveryAddress(payload: {
    orderId: string | number;
    shippingCustomerName: string;
    shippingPhone: string;
    shippingAddress: string;
    shippingAddress2?: string;
    shippingCity: string;
    shippingState: string;
    shippingCountry?: string;
    shippingPincode: string;
    shippingEmail?: string;
  }): Promise<{ success: boolean; message: string }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    const res = await fetch(`${this.baseUrl}/orders/address/update`, {
      method: 'POST',
      headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        order_id: payload.orderId,
        shipping_customer_name: payload.shippingCustomerName,
        shipping_phone: payload.shippingPhone,
        shipping_address: payload.shippingAddress,
        shipping_address_2: payload.shippingAddress2 || '',
        shipping_city: payload.shippingCity,
        shipping_state: payload.shippingState,
        shipping_country: payload.shippingCountry || 'India',
        shipping_pincode: payload.shippingPincode,
        shipping_email: payload.shippingEmail || '',
      }),
    });

    const text = await res.text();
    let data: any = {};
    if (text) {
      try { data = JSON.parse(text); } catch { data = { message: text }; }
    }

    if (res.status === 200 || res.status === 202) {
      return { success: true, message: data.message || 'Delivery address update request accepted by Shiprocket.' };
    }

    throw new AppError({
      message: data.message || 'Failed to update delivery address in Shiprocket',
      statusCode: res.status || 400,
      code: 'UPDATE_ADDRESS_FAILED',
    });
  }

  /**
   * Create Return (Reverse Pickup) Order in Shiprocket
   */
  async getWarehouseAddress(token?: string): Promise<{
    name: string;
    address: string;
    address2: string;
    city: string;
    state: string;
    country: string;
    pincode: string;
    phone: string;
    email: string;
  }> {
    const authToken = token || (await this.getAuthToken());
    if (!authToken) {
      throw new AppError({
        message: 'Shiprocket API credentials are not configured.',
        statusCode: 503,
        code: 'SHIPROCKET_NOT_CONFIGURED',
      });
    }

    const res = await fetch(`${this.baseUrl}/settings/company/pickup`, {
      headers: this.getHeaders(authToken),
    });
    const data = (await res.json()) as any;
    const addrs = data?.data?.shipping_address;
    if (!Array.isArray(addrs) || addrs.length === 0) {
      throw new AppError({
        message: 'No warehouse pickup address found in Shiprocket account settings.',
        statusCode: 502,
        code: 'SHIPROCKET_WAREHOUSE_NOT_FOUND',
      });
    }

    const match =
      addrs.find((a: any) => a.pickup_location === config.SHIPROCKET_PICKUP_LOCATION) ||
      addrs.find((a: any) => a.is_primary_location === 1) ||
      addrs[0];

    if (!match?.address || !match?.city || !match?.pin_code) {
      throw new AppError({
        message: 'Configured Shiprocket warehouse address is incomplete.',
        statusCode: 502,
        code: 'SHIPROCKET_WAREHOUSE_INCOMPLETE',
      });
    }

    return {
      name: match.name || match.company_name || 'Warehouse',
      address: match.address,
      address2: match.address_2 || '',
      city: match.city,
      state: match.state || '',
      country: match.country || 'India',
      pincode: String(match.pin_code),
      phone: match.phone || '',
      email: match.email || '',
    };
  }

  async createReturnOrder(order: Order, returnReason?: string, returnNotes?: string): Promise<{
    orderId: string;
    shipmentId: string;
    awbCode?: string | null;
    courierName?: string | null;
    status: string;
  }> {
    const token = await this.getAuthToken();
    if (!token) {
      throw new AppError({
        message: 'Shiprocket API credentials are not configured.',
        statusCode: 503,
        code: 'SHIPROCKET_NOT_CONFIGURED',
      });
    }

    const warehouse = await this.getWarehouseAddress(token);

    const addr = (order.shippingAddress || order.billingAddress || {}) as any;
    const addressLine1 = (addr.addressLine1 || addr.line1 || addr.address || (order.billingAddress as any)?.addressLine1 || '').trim();
    const city = (addr.city || (order.billingAddress as any)?.city || '').trim();
    const state = (addr.state || (order.billingAddress as any)?.state || '').trim();
    const pincode = String(addr.postalCode || addr.pincode || (order.billingAddress as any)?.postalCode || (order.billingAddress as any)?.pincode || '').trim();
    const phoneClean = (addr.phone || (order.billingAddress as any)?.phone || '').replace(/[^0-9]/g, '').slice(-10);

    if (!addressLine1 || !city || !state || !pincode || !phoneClean) {
      throw new AppError({
        message: 'Original order has incomplete customer pickup address for reverse pickup.',
        statusCode: 400,
        code: 'INCOMPLETE_PICKUP_ADDRESS',
      });
    }

    const secondaryAddress = (addr.landmark || addr.addressLine2 || addr.line2 || '').trim();
    const nameParts = (addr.fullName || addr.firstName || addr.name || (order.billingAddress as any)?.fullName || 'Customer').trim().split(/\s+/);
    const firstName = nameParts[0] || 'Customer';
    const lastName = nameParts.slice(1).join(' ') || '';

    const customerEmail = (addr.email || (order.billingAddress as any)?.email || order.customerEmail || '').trim();

    const orderItems = (order.items || []).map((item: any) => ({
      name: item.productName || 'DClub Apparel',
      sku: item.variantSku || item.productSku || `SKU-${item.id}`,
      units: Number(item.quantity) || 1,
      selling_price: Number(item.unitPrice) || 0,
      qc_enable: 0,
    }));

    const itemsSubtotal = orderItems.reduce((acc, i) => acc + (i.selling_price * i.units), 0) || Number(order.summary?.subtotal) || Number(order.summary?.total) || 0;
    const subtotal = Math.round(Number(order.summary?.subtotal ?? itemsSubtotal) * 100) / 100;
    const shippingCharges = Math.round(Number(order.summary?.shipping ?? 0) * 100) / 100;
    const discount = Math.round(Number(order.summary?.discount ?? 0) * 100) / 100;
    const grandTotal = Math.round(Number(order.summary?.total ?? (subtotal - discount + shippingCharges)) * 100) / 100;
    const lineDiscounts = allocateShiprocketLineDiscounts(
      orderItems.map((item) => ({ sellingPrice: item.selling_price, units: item.units })),
      discount
    );
    const returnItems = orderItems.map((item, index) => ({ ...item, discount: lineDiscounts[index] }));

    const returnPayload = {
      order_id: `${order.orderNumber || order.id}-RET`,
      order_date: new Date().toISOString().slice(0, 19).replace('T', ' '),
      channel_id: '',
      pickup_customer_name: firstName,
      pickup_last_name: lastName,
      pickup_address: addressLine1,
      pickup_address_2: secondaryAddress,
      pickup_city: city,
      pickup_state: state,
      pickup_country: addr.country || (order.billingAddress as any)?.country || 'India',
      pickup_pincode: pincode,
      pickup_phone: phoneClean,
      pickup_email: customerEmail,
      shipping_customer_name: warehouse.name,
      shipping_address: warehouse.address,
      shipping_address_2: warehouse.address2,
      shipping_city: warehouse.city,
      shipping_state: warehouse.state,
      shipping_country: warehouse.country,
      shipping_pincode: warehouse.pincode,
      shipping_phone: warehouse.phone,
      shipping_email: warehouse.email,
      order_items: returnItems,
      payment_method: 'PREPAID',
      sub_total: calculateShiprocketNetSubtotal(subtotal, discount),
      shipping_charges: shippingCharges,
      total_discount: discount,
      total: grandTotal,
      length: 15,
      breadth: 15,
      height: 5,
      weight: 0.5,
    };

    const res = await fetch(`${this.baseUrl}/orders/create/return`, {
      method: 'POST',
      headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(returnPayload),
    });

    const data = (await res.json()) as any;
    if (!res.ok || (!data.order_id && !data.shipment_id)) {
      const errMsg =
        data.message ||
        (data.errors && typeof data.errors === 'object'
          ? Object.values(data.errors).flat().join('; ')
          : 'Failed to initiate return order in Shiprocket');
      logger.error({ data }, 'Shiprocket return order creation failed');
      throw new AppError({
        message: errMsg,
        statusCode: 400,
        code: 'SHIPROCKET_RETURN_FAILED',
      });
    }

    const shiprocketOrderId = String(data.order_id || '');
    const shiprocketShipmentId = String(data.shipment_id || '');

    let awbCode: string | null = null;
    let courierName: string | null = null;

    if (shiprocketShipmentId) {
      try {
        const awbRes = await fetch(`${this.baseUrl}/courier/assign/awb`, {
          method: 'POST',
          headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
          body: JSON.stringify({
            shipment_id: Number(shiprocketShipmentId),
            is_return: 1,
          }),
        });
        const awbData = (await awbRes.json()) as any;
        if (awbRes.ok && awbData?.response?.data?.awb_code) {
          awbCode = awbData.response.data.awb_code;
          courierName = awbData.response.data.courier_name || null;
        }
      } catch (awbErr) {
        logger.warn({ awbErr, shiprocketShipmentId }, 'Auto reverse AWB assignment deferred');
      }
    }

    return {
      orderId: shiprocketOrderId,
      shipmentId: shiprocketShipmentId,
      awbCode,
      courierName,
      status: data.status || 'RETURN_REQUESTED',
    };
  }

  /**
   * Schedule courier pickup
   */
  async schedulePickup(shipmentIds: (string | number)[], pickupDate?: string): Promise<{
    success: boolean;
    pickupScheduledDate?: string;
    pickupTokenNumber?: string;
    message: string;
  }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const bodyPayload: any = {
        shipment_id: shipmentIds.map((id) => Number(id) || id),
      };
      if (pickupDate) {
        bodyPayload.pickup_date = [pickupDate];
      }

      const res = await fetch(`${this.baseUrl}/courier/generate/pickup`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(bodyPayload),
      });

      const data = (await res.json()) as any;
      const responseData = data.response?.data || data;

      if (!res.ok || data.status === 0) {
        const errMsg = data.message || responseData?.message || 'Pickup scheduling failed in Shiprocket.';
        throw new AppError({
          message: errMsg,
          statusCode: 502,
          code: 'PICKUP_SCHEDULE_FAILED',
        });
      }

      return {
        success: true,
        pickupScheduledDate: responseData?.pickup_scheduled_date || pickupDate,
        pickupTokenNumber: responseData?.pickup_token_number ? String(responseData.pickup_token_number) : undefined,
        message: data.message || 'Pickup scheduled successfully with courier partner.',
      };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, shipmentIds }, 'Failed to schedule pickup in Shiprocket');
      throw new AppError({ message: err?.message || 'Failed to schedule pickup', statusCode: 502, code: 'PICKUP_SCHEDULE_FAILED' });
    }
  }

  /**
   * Reschedule courier pickup
   */
  async reschedulePickup(shipmentId: string | number, pickupDate: string): Promise<{ success: boolean; message: string }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const res = await fetch(`${this.baseUrl}/courier/reschedule/pickup`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          shipment_id: Number(shipmentId) || shipmentId,
          pickup_date: pickupDate,
        }),
      });

      const data = (await res.json()) as any;
      if (!res.ok) {
        throw new AppError({
          message: data.message || 'Failed to reschedule pickup.',
          statusCode: 502,
          code: 'PICKUP_RESCHEDULE_FAILED',
        });
      }

      return {
        success: true,
        message: data.message || 'Pickup rescheduled successfully.',
      };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, shipmentId }, 'Failed to reschedule pickup in Shiprocket');
      throw new AppError({ message: err?.message || 'Failed to reschedule pickup', statusCode: 502, code: 'PICKUP_RESCHEDULE_FAILED' });
    }
  }

  /**
   * Generate tax invoice PDF for order package insertion
   */
  async getInvoice(orderIds: (string | number)[]): Promise<{ invoiceUrl: string }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const res = await fetch(`${this.baseUrl}/orders/print/invoice`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ ids: orderIds.map((id) => Number(id) || id) }),
      });

      const data = (await res.json()) as any;
      const invoiceUrl = data.invoice_url || data.response?.invoice_url || data.is_invoice_created || '';
      if (!res.ok || !invoiceUrl) {
        throw new AppError({
          message: data.message || 'Failed to generate tax invoice from Shiprocket.',
          statusCode: 502,
          code: 'INVOICE_GEN_FAILED',
        });
      }

      return { invoiceUrl };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, orderIds }, 'Failed to print invoice from Shiprocket');
      throw new AppError({ message: err?.message || 'Invoice generation failed', statusCode: 502, code: 'INVOICE_GEN_FAILED' });
    }
  }

  /**
   * Generate shipment manifest for physical handover
   */
  async generateManifest(shipmentIds: (string | number)[]): Promise<{ manifestUrl: string; manifestId?: string }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const res = await fetch(`${this.baseUrl}/manifests/generate`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ shipment_id: shipmentIds.map((id) => Number(id) || id) }),
      });

      const data = (await res.json()) as any;
      const manifestUrl = data.manifest_url || data.response?.manifest_url || '';
      if (!res.ok || !manifestUrl) {
        throw new AppError({
          message: data.message || 'Failed to generate manifest in Shiprocket.',
          statusCode: 502,
          code: 'MANIFEST_GEN_FAILED',
        });
      }

      return {
        manifestUrl,
        manifestId: data.manifest_id ? String(data.manifest_id) : undefined,
      };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, shipmentIds }, 'Failed to generate manifest in Shiprocket');
      throw new AppError({ message: err?.message || 'Manifest generation failed', statusCode: 502, code: 'MANIFEST_GEN_FAILED' });
    }
  }

  /**
   * Print/download manifest PDF
   */
  async printManifest(shipmentIds: (string | number)[]): Promise<{ manifestUrl: string }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const res = await fetch(`${this.baseUrl}/manifests/print`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({ shipment_id: shipmentIds.map((id) => Number(id) || id) }),
      });

      const data = (await res.json()) as any;
      const manifestUrl = data.manifest_url || data.response?.manifest_url || '';
      if (!res.ok || !manifestUrl) {
        throw new AppError({
          message: data.message || 'Failed to print manifest from Shiprocket.',
          statusCode: 502,
          code: 'MANIFEST_PRINT_FAILED',
        });
      }

      return { manifestUrl };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, shipmentIds }, 'Failed to print manifest from Shiprocket');
      throw new AppError({ message: err?.message || 'Manifest print failed', statusCode: 502, code: 'MANIFEST_PRINT_FAILED' });
    }
  }

  /**
   * Update order box weight and dimensions before AWB assignment
   */
  async updateOrderDimensions(
    orderId: string | number,
    dims: { weightKg: number; lengthCm: number; breadthCm: number; heightCm: number }
  ): Promise<{ success: boolean; message: string }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const res = await fetch(`${this.baseUrl}/orders/update/adhoc`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify({
          order_id: orderId,
          weight: dims.weightKg,
          length: dims.lengthCm,
          breadth: dims.breadthCm,
          height: dims.heightCm,
        }),
      });

      const data = (await res.json()) as any;
      return {
        success: res.ok,
        message: data.message || (res.ok ? 'Dimensions updated successfully.' : 'Dimension update deferred.'),
      };
    } catch (err: any) {
      logger.error({ err, orderId }, 'Failed to update order dimensions in Shiprocket');
      return { success: false, message: err?.message || 'Dimension update failed' };
    }
  }

  /**
   * Retrieve active Non-Delivery Report (NDR) exceptions
   */
  async getNdrList(page: number = 1): Promise<{
    success: boolean;
    data: any[];
    total: number;
  }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const res = await fetch(`${this.baseUrl}/ndr/all?page=${page}`, {
        headers: this.getHeaders(token),
      });

      const data = (await res.json()) as any;
      const ndrRows = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
      return {
        success: res.ok,
        data: ndrRows,
        total: Number(data?.total || ndrRows.length || 0),
      };
    } catch (err: any) {
      logger.error({ err }, 'Failed to fetch NDR list from Shiprocket');
      return { success: false, data: [], total: 0 };
    }
  }

  /**
   * Process NDR action (Re-attempt delivery or Return to Origin)
   */
  async processNdrAction(payload: {
    awb: string;
    action: 'reattempt' | 'rto';
    deferredDate?: string;
    address?: string;
    phone?: string;
    comments?: string;
  }): Promise<{ success: boolean; message: string }> {
    const token = await this.getAuthToken();
    if (!token) throw new AppError({ message: 'Shiprocket API credentials are not configured.', statusCode: 503, code: 'SHIPROCKET_NOT_CONFIGURED' });

    try {
      const actionBody: any = {
        awb: payload.awb,
        action: payload.action === 'rto' ? 'rto' : 'reattempt',
      };
      if (payload.deferredDate) actionBody.deferred_date = payload.deferredDate;
      if (payload.address) actionBody.address = payload.address;
      if (payload.phone) actionBody.phone = payload.phone;
      if (payload.comments) actionBody.comments = payload.comments;

      const res = await fetch(`${this.baseUrl}/ndr/process`, {
        method: 'POST',
        headers: this.getHeaders(token, { 'Content-Type': 'application/json' }),
        body: JSON.stringify(actionBody),
      });

      const data = (await res.json()) as any;
      if (!res.ok) {
        throw new AppError({
          message: data.message || 'Failed to submit NDR resolution to Shiprocket.',
          statusCode: 502,
          code: 'NDR_ACTION_FAILED',
        });
      }

      return {
        success: true,
        message: data.message || `NDR action '${payload.action}' successfully registered with courier.`,
      };
    } catch (err: any) {
      if (err instanceof AppError) throw err;
      logger.error({ err, payload }, 'Failed to process NDR action in Shiprocket');
      throw new AppError({ message: err?.message || 'NDR action submission failed', statusCode: 502, code: 'NDR_ACTION_FAILED' });
    }
  }

  /**
   * Get Shiprocket recharge wallet balance
   */
  async getWalletBalance(): Promise<{ balance: number; currency: string }> {
    const token = await this.getAuthToken();
    if (!token) return { balance: 0, currency: 'INR' };

    try {
      const res = await fetch(`${this.baseUrl}/account/details/wallet-balance`, {
        headers: this.getHeaders(token),
      });
      const data = (await res.json()) as any;
      const amount = parseFloat(data?.data?.balance_amount || data?.balance || '0') || 0;
      return { balance: amount, currency: 'INR' };
    } catch {
      return { balance: 0, currency: 'INR' };
    }
  }
}

export const shiprocketService = new ShiprocketService();

