import { FastifyRequest, FastifyReply } from 'fastify';
import { shiprocketService } from './shiprocket.service';
import { ordersService } from '../orders/orders.service';
import { pool } from '../../infrastructure/database';
import { z } from 'zod';
import { logger } from '../../logger';
import { config } from '../../config/env';
import { timingSafeEqual, randomUUID } from 'crypto';

const ServiceabilitySchema = z.object({
  deliveryPincode: z.string().min(6).max(6),
  pickupPincode: z.string().optional(),
  cod: z.boolean().optional(),
  weightKg: z.number().positive().optional(),
  lengthCm: z.number().positive().optional(),
  breadthCm: z.number().positive().optional(),
  heightCm: z.number().positive().optional(),
  declaredValue: z.number().nonnegative().optional(),
});
const OrderIdSchema = z.object({ orderId: z.string().uuid() });

const shipmentIdParamSchema = z.object({ shipmentId: z.string().regex(/^\d+$/) });

export class ShippingController {
  /**
   * Check delivery PIN code serviceability
   */
  static async checkServiceability(req: FastifyRequest, reply: FastifyReply) {
    try {
      const input = ServiceabilitySchema.parse(req.body);
      const result = await shiprocketService.checkServiceability({
        deliveryPincode: input.deliveryPincode,
        pickupPincode: input.pickupPincode,
        weightKg: input.weightKg || 0.5,
        lengthCm: input.lengthCm,
        breadthCm: input.breadthCm,
        heightCm: input.heightCm,
        declaredValue: input.declaredValue,
        cod: input.cod || false,
      });
      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 400).send({ error: { code: err.code, message: err.message || 'Invalid PIN code parameter' } });
    }
  }

  /**
   * Track order by AWB code or order number
   */
  static async track(req: FastifyRequest<{ Params: { identifier: string } }>, reply: FastifyReply) {
    try {
      const { identifier } = req.params;
      const tracking = await shiprocketService.trackShipment(identifier);
      return reply.send({ data: tracking });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { message: err.message || 'Failed to fetch tracking' } });
    }
  }

  /**
   * Admin: Get printable shipping label
   */
  static async getShippingLabel(req: FastifyRequest<{ Params: { shipmentId: string } }>, reply: FastifyReply) {
    try {
      let { shipmentId } = shipmentIdParamSchema.parse(req.params);
      const { rows } = await pool.query(
        'SELECT id, shiprocket_shipment_id, shiprocket_order_id, order_number FROM orders WHERE id::text = $1 OR order_number = $1 OR shiprocket_order_id = $1 LIMIT 1',
        [shipmentId]
      );
      if (rows[0]) {
        const resolved = await ShippingController.resolveShipmentId(rows[0]);
        if (resolved) shipmentId = resolved;
      }
      const result = await shiprocketService.getShippingLabel(shipmentId);
      return reply.send({ data: result });
    } catch (err: any) {
      return reply.status(500).send({ error: { message: err.message || 'Failed to generate label' } });
    }
  }

  /**
   * Diagnostic: Test Shiprocket credentials & connection
   */
  static async testConnection(req: FastifyRequest, reply: FastifyReply) {
    try {
      const result = await shiprocketService.testConnection();
      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { message: err.message || 'Diagnostic check failed' } });
    }
  }

  /**
   * Webhook: Shiprocket tracking status updates
   */
  static async handleWebhook(req: FastifyRequest, reply: FastifyReply) {
    try {
      const configuredToken = config.SHIPROCKET_WEBHOOK_TOKEN?.trim();
      const suppliedHeader = req.headers['x-api-key'] || req.headers['x-webhook-token'] || req.headers['authorization'] || (req.query as any)?.token;
      const suppliedToken = Array.isArray(suppliedHeader) ? suppliedHeader[0] : suppliedHeader;

      let isVerified = false;
      if (configuredToken && suppliedToken) {
        const cleanSupplied = String(suppliedToken).replace(/^Bearer\s+/i, '').trim();
        const configuredBuffer = Buffer.from(configuredToken);
        const suppliedBuffer = Buffer.from(cleanSupplied);
        if (configuredBuffer.length === suppliedBuffer.length && timingSafeEqual(configuredBuffer, suppliedBuffer)) {
          isVerified = true;
        }
      }

      if (!isVerified) {
        logger.warn('Ignored Shiprocket callback with invalid or missing webhook token.');
        return reply.status(200).send({ received: true, verified: false });
      }

      const body = req.body as any;
      const rawAwb = body?.awb || body?.awb_code || body?.awbCode || body?.tracking_number;
      const rawSrOrderId = body?.sr_order_id || body?.srOrderId || body?.shiprocket_order_id;
      const rawOrderNumber = body?.order_id || body?.orderNumber || body?.order_number || body?.channel_order_id;
      const rawShipmentId = body?.shipment_id || body?.shipmentId || body?.shiprocket_shipment_id;

      const cleanAwb = rawAwb ? String(rawAwb).trim() : null;
      const cleanOrderNumber = rawOrderNumber ? String(rawOrderNumber).trim() : null;
      const cleanSrOrderId = rawSrOrderId ? String(rawSrOrderId).trim() : (cleanOrderNumber && /^\d+$/.test(cleanOrderNumber) ? cleanOrderNumber : null);
      const cleanShipmentId = rawShipmentId ? String(rawShipmentId).trim() : null;

      if (!cleanOrderNumber && !cleanAwb && !cleanSrOrderId && !cleanShipmentId) {
        return reply.status(200).send({ received: true, verified: isVerified, ignored: 'No order identifier found in webhook payload' });
      }

      const SHIPROCKET_STATUS_ID_MAP: Record<number, string> = {
        1: 'AWB ASSIGNED',
        2: 'LABEL GENERATED',
        3: 'PICKUP SCHEDULED',
        4: 'PICKUP QUEUED',
        5: 'MANIFEST GENERATED',
        6: 'SHIPPED',
        7: 'DELIVERED',
        8: 'CANCELLED',
        9: 'RTO INITIATED',
        10: 'RTO DELIVERED',
        11: 'PENDING',
        12: 'LOST',
        13: 'PICKUP ERROR',
        14: 'RTO ACKNOWLEDGED',
        15: 'PICKUP RESCHEDULED',
        16: 'CANCELLATION REQUESTED',
        17: 'OUT FOR DELIVERY',
        18: 'IN TRANSIT',
        19: 'OUT FOR PICKUP',
        20: 'PICKUP EXCEPTION',
        21: 'UNDELIVERED',
        22: 'DELAYED',
        38: 'REACHED AT DESTINATION',
        39: 'MISROUTED',
        40: 'RTO NDR',
        41: 'RTO OFD',
        42: 'PICKED UP',
        43: 'SELF ATTEMPT',
        44: 'DAMAGED',
        45: 'DESTROYED',
        46: 'DISPOSED',
        51: 'RTO INITIATED',
        52: 'RTO IN TRANSIT',
        54: 'RTO OUT FOR DELIVERY',
        57: 'RTO DELIVERED',
        58: 'RTO DELIVERED',
        59: 'RTO IN TRANSIT',
        67: 'RTO INITIATED',
        71: 'RTO OUT FOR DELIVERY',
        77: 'RTO DELIVERED',
      };

      let currentStatus = String(
        body?.current_status || body?.shipment_status || body?.status || body?.['sr-status-label'] || ''
      ).toUpperCase().trim();

      const statusCode = Number(
        body?.current_status_id || body?.shipment_status_id || body?.status_code || body?.['sr-status'] || 0
      );

      if ((!currentStatus || /^\d+$/.test(currentStatus)) && statusCode && SHIPROCKET_STATUS_ID_MAP[statusCode]) {
        currentStatus = SHIPROCKET_STATUS_ID_MAP[statusCode];
      }

      if (!currentStatus && Array.isArray(body?.scans) && body.scans.length > 0) {
        const latestScan = body.scans[0] || body.scans[body.scans.length - 1];
        const scanCode = Number(latestScan?.['sr-status'] || 0);
        currentStatus = String(
          latestScan?.['sr-status-label'] ||
          (scanCode && SHIPROCKET_STATUS_ID_MAP[scanCode]) ||
          latestScan?.status ||
          latestScan?.activity ||
          ''
        ).toUpperCase().trim();
      }

      const location = body?.location || body?.current_location || body?.activity || '';

      const client = await pool.connect();
      try {
        await client.query('BEGIN');

        // Multi-key resilient order lookup matching order_number, shiprocket_order_id, shipment_id, or awb_code
        const { rows } = await client.query(
          `SELECT id, order_number, status, shipment_status, awb_code, carrier, shiprocket_order_id, shiprocket_shipment_id, user_id 
           FROM public.orders 
           WHERE (order_number = $1 AND $1 IS NOT NULL)
              OR (shiprocket_order_id = $1 AND $1 IS NOT NULL)
              OR (shiprocket_order_id = $2 AND $2 IS NOT NULL)
              OR (shiprocket_shipment_id = $3 AND $3 IS NOT NULL)
              OR (awb_code = $4 AND $4 IS NOT NULL)
           ORDER BY created_at DESC 
           LIMIT 1 
           FOR UPDATE`,
          [cleanOrderNumber, cleanSrOrderId, cleanShipmentId, cleanAwb]
        );
        const order = rows[0];

        if (!order) {
          await client.query('ROLLBACK');
          return reply.status(200).send({
            received: true,
            verified: isVerified,
            ignored: `No matching order found (orderNumber: ${cleanOrderNumber}, awb: ${cleanAwb}, srOrderId: ${cleanSrOrderId}, shipmentId: ${cleanShipmentId})`
          });
        }

        const isActuallyReturn = order.order_number.endsWith('-RET') || String(order.status).startsWith('RETURN_') || body?.is_return == 1;

        let nextCommercialStatus: string = order.status;
        let nextShipmentStatus: string = order.shipment_status || 'AWB_PENDING';
        let isShipmentCancelled = false;

        if (isActuallyReturn) {
          // Reverse Logistics Lifecycle for Customer Returns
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
          if (currentStatus.includes('DELIVERED') && !currentStatus.includes('UNDELIVERED')) {
            detectedReturnStatus = 'RETURN_DELIVERED';
          } else if (currentStatus.includes('OUT FOR DELIVERY')) {
            detectedReturnStatus = 'RETURN_OUT_FOR_DELIVERY';
          } else if (currentStatus.includes('IN TRANSIT') || currentStatus.includes('SHIPPED')) {
            detectedReturnStatus = 'RETURN_IN_TRANSIT';
          } else if (currentStatus.includes('PICKED UP')) {
            detectedReturnStatus = 'RETURN_PICKED_UP';
          } else if (
            currentStatus.includes('OUT FOR PICKUP') ||
            currentStatus.includes('PICKUP SCHEDULED') ||
            currentStatus.includes('PICKUP QUEUED') ||
            currentStatus.includes('PICKUP RESCHEDULED')
          ) {
            detectedReturnStatus = 'RETURN_PICKUP_SCHEDULED';
          } else if (currentStatus.includes('CANCEL')) {
            // A cancelled reverse courier pickup must NOT reject the customer's return.
            // The return remains approved/active; pickup will be rescheduled.
            detectedReturnStatus = null;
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
          // Forward Logistics Lifecycle
          const FORWARD_LOGISTICS_RANK: Record<string, number> = {
            'AWB_PENDING': 0,
            'AWB_ASSIGNED': 1,
            'PICKUP_SCHEDULED': 2,
            'PICKED_UP': 3,
            'IN_TRANSIT': 4,
            'OUT_FOR_DELIVERY': 5,
            'DELIVERED': 6,
          };

          const RTO_LOGISTICS_RANK: Record<string, number> = {
            'RTO_INITIATED': 10,
            'RTO_IN_TRANSIT': 11,
            'RTO_OUT_FOR_DELIVERY': 12,
            'RTO_DELIVERED': 13,
          };

          let detectedLogistics: string | null = null;

          // Note: Check UNDELIVERED before DELIVERED because "DELIVERED" is a substring of "UNDELIVERED"!
          if (currentStatus.includes('RTO DELIVERED') || currentStatus.includes('RTO ACKNOWLEDGED')) {
            detectedLogistics = 'RTO_DELIVERED';
          } else if (currentStatus.includes('RTO OFD') || currentStatus.includes('RTO OUT FOR DELIVERY')) {
            detectedLogistics = 'RTO_OUT_FOR_DELIVERY';
          } else if (currentStatus.includes('RTO IN TRANSIT') || currentStatus.includes('RTO IN-TRANSIT')) {
            detectedLogistics = 'RTO_IN_TRANSIT';
          } else if (currentStatus.includes('RTO') || currentStatus.includes('RTO INITIATED') || currentStatus.includes('RTO NDR')) {
            detectedLogistics = 'RTO_INITIATED';
          } else if (
            currentStatus.includes('UNDELIVERED') ||
            currentStatus.includes('PICKUP EXCEPTION') ||
            currentStatus.includes('PICKUP ERROR') ||
            currentStatus.includes('NDR')
          ) {
            detectedLogistics = 'UNDELIVERED_NDR';
          } else if (currentStatus.includes('DELIVERED') && !currentStatus.includes('UNDELIVERED')) {
            detectedLogistics = 'DELIVERED';
          } else if (currentStatus.includes('OUT FOR DELIVERY') || currentStatus.includes('SELF ATTEMPT')) {
            detectedLogistics = 'OUT_FOR_DELIVERY';
          } else if (
            currentStatus.includes('IN TRANSIT') ||
            currentStatus.includes('SHIPPED') ||
            currentStatus.includes('REACHED') ||
            currentStatus.includes('MISROUTED') ||
            currentStatus.includes('DELAYED')
          ) {
            detectedLogistics = 'IN_TRANSIT';
          } else if (currentStatus.includes('PICKED UP')) {
            detectedLogistics = 'PICKED_UP';
          } else if (
            currentStatus.includes('PICKUP SCHEDULED') ||
            currentStatus.includes('PICKUP QUEUED') ||
            currentStatus.includes('OUT FOR PICKUP') ||
            currentStatus.includes('PICKUP RESCHEDULED')
          ) {
            detectedLogistics = 'PICKUP_SCHEDULED';
          } else if (
            currentStatus.includes('AWB ASSIGNED') ||
            currentStatus.includes('LABEL GENERATED') ||
            currentStatus.includes('MANIFEST GENERATED') ||
            currentStatus.includes('PROCESSING') ||
            currentStatus.includes('PENDING')
          ) {
            detectedLogistics = 'AWB_ASSIGNED';
          } else if (
            currentStatus.includes('CANCEL') ||
            currentStatus.includes('LOST') ||
            currentStatus.includes('DAMAGED') ||
            currentStatus.includes('DESTROYED') ||
            currentStatus.includes('DISPOSED')
          ) {
            detectedLogistics = 'CANCELLED';
          }

          // Monotonic progression protection for logistics status
          if (detectedLogistics) {
            if (order.shipment_status === 'DELIVERED') {
              // Once DELIVERED, logistics never regresses
              nextShipmentStatus = 'DELIVERED';
            } else if (order.shipment_status === 'UNDELIVERED_NDR') {
              // From NDR exception, courier can reattempt (OUT_FOR_DELIVERY), succeed (DELIVERED), or RTO/CANCEL
              if (
                detectedLogistics === 'OUT_FOR_DELIVERY' ||
                detectedLogistics === 'DELIVERED' ||
                detectedLogistics.startsWith('RTO_') ||
                detectedLogistics === 'CANCELLED'
              ) {
                nextShipmentStatus = detectedLogistics;
              }
            } else if (RTO_LOGISTICS_RANK[detectedLogistics]) {
              const currentRtoRank = RTO_LOGISTICS_RANK[order.shipment_status] ?? -1;
              const newRtoRank = RTO_LOGISTICS_RANK[detectedLogistics];
              if (newRtoRank >= currentRtoRank) {
                nextShipmentStatus = detectedLogistics;
              }
            } else {
              const currentRank = FORWARD_LOGISTICS_RANK[order.shipment_status] ?? -1;
              const newRank = FORWARD_LOGISTICS_RANK[detectedLogistics] ?? -1;

              if (currentRank !== -1 && newRank !== -1) {
                if (newRank >= currentRank) {
                  nextShipmentStatus = detectedLogistics;
                }
              } else {
                nextShipmentStatus = detectedLogistics;
              }
            }
          }

          // Customer-Friendly Commercial status mapping based on logistics lifecycle:
          // Synchronizes customer-facing order status with logistics progression so customers
          // see active progress (In Transit -> Out for Delivery -> Delivered) on the storefront.
          if (order.status === 'CANCELLED') {
            nextCommercialStatus = 'CANCELLED';
          } else if (nextShipmentStatus === 'DELIVERED') {
            nextCommercialStatus = 'DELIVERED';
          } else if (nextShipmentStatus.startsWith('RTO_')) {
            nextCommercialStatus = nextShipmentStatus;
          } else if (nextShipmentStatus === 'OUT_FOR_DELIVERY') {
            nextCommercialStatus = 'OUT_FOR_DELIVERY';
          } else if (nextShipmentStatus === 'UNDELIVERED_NDR') {
            nextCommercialStatus = 'UNDELIVERED';
          } else if (nextShipmentStatus === 'IN_TRANSIT' || nextShipmentStatus === 'PICKED_UP') {
            if (order.status !== 'OUT_FOR_DELIVERY' && order.status !== 'DELIVERED' && !order.status.startsWith('RTO_')) {
              nextCommercialStatus = 'IN_TRANSIT';
            }
          } else if (nextShipmentStatus === 'CANCELLED') {
            const isOrderCancelledInSr =
              statusCode === 5 ||
              String(body?.order_status || '').toUpperCase().trim() === 'CANCELED' ||
              String(body?.order_status || '').toUpperCase().trim() === 'CANCELLED' ||
              (!cleanAwb && currentStatus.includes('CANCEL'));

            if (isOrderCancelledInSr) {
              // Authoritative order cancellation from Shiprocket
              nextCommercialStatus = 'CANCELLED';
              nextShipmentStatus = 'CANCELLED';
            } else {
              // Shipment/AWB cancelled in Shiprocket dashboard (unassigned for re-fulfillment)
              isShipmentCancelled = true;
              nextCommercialStatus = order.status === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED';
              nextShipmentStatus = 'AWB_PENDING';
            }
          } else {
            // AWB_ASSIGNED, PICKUP_SCHEDULED, AWB_PENDING:
            // Order is confirmed and being prepared/packed by warehouse.
            // Do not regress if already IN_TRANSIT or later!
            if (
              order.status === 'IN_TRANSIT' ||
              order.status === 'OUT_FOR_DELIVERY' ||
              order.status === 'DELIVERED' ||
              order.status.startsWith('RTO_')
            ) {
              nextCommercialStatus = order.status;
            } else {
              nextCommercialStatus = 'CONFIRMED';
            }
          }

          if (detectedLogistics === 'CANCELLED') {
            const isOrderCancelledInSr =
              statusCode === 5 ||
              String(body?.order_status || '').toUpperCase().trim() === 'CANCELED' ||
              String(body?.order_status || '').toUpperCase().trim() === 'CANCELLED' ||
              (!cleanAwb && currentStatus.includes('CANCEL'));

            if (isOrderCancelledInSr) {
              nextCommercialStatus = 'CANCELLED';
              nextShipmentStatus = 'CANCELLED';
            } else {
              isShipmentCancelled = true;
              nextShipmentStatus = 'AWB_PENDING';
              nextCommercialStatus = order.status === 'CANCELLED' ? 'CANCELLED' : 'CONFIRMED';
            }
          }
        }

        const notes = `Shiprocket scan: ${currentStatus}${location ? ` at ${location}` : ''} | Logistics: ${nextShipmentStatus} | Commercial: ${nextCommercialStatus}`;
        const rawWebhookFreight =
          body?.freight_charges ||
          body?.courier_charges ||
          body?.awb_data?.charges?.freight_charges ||
          body?.charges?.freight_charges ||
          body?.rate;
        const incomingCost = rawWebhookFreight ? (parseFloat(rawWebhookFreight) || 0) : (body?.cost ? (parseFloat(body.cost) || 0) : 0);

        if (incomingCost > 0) {
          await client.query(
            `UPDATE public.payments 
             SET shipping_cost_courier = $1, updated_at = NOW() 
             WHERE order_id = $2`,
            [incomingCost, order.id]
          );
        }

        const shipmentChanged = nextShipmentStatus !== (order.shipment_status || 'AWB_PENDING');
        const commercialChanged = nextCommercialStatus !== order.status;
        const awbChanged = cleanAwb && order.awb_code !== cleanAwb;
        const carrierChanged = body?.courier_name && order.carrier !== body.courier_name;
        const srOrderChanged = cleanSrOrderId && order.shiprocket_order_id !== cleanSrOrderId;
        const srShipmentChanged = cleanShipmentId && order.shiprocket_shipment_id !== cleanShipmentId;

        const needsOrderUpdate = shipmentChanged || commercialChanged || awbChanged || carrierChanged || srOrderChanged || srShipmentChanged || isShipmentCancelled;

        if (needsOrderUpdate) {
          if (isShipmentCancelled) {
            await client.query(
              `UPDATE public.orders 
               SET status = $1, 
                   shipment_status = 'AWB_PENDING',
                   awb_code = NULL,
                   carrier = NULL,
                   updated_at = NOW() 
               WHERE id = $2`,
              [nextCommercialStatus, order.id]
            );
          } else {
            await client.query(
              `UPDATE public.orders 
               SET status = $1, 
                   shipment_status = $2,
                   awb_code = COALESCE($3, awb_code),
                   carrier = COALESCE($4, carrier),
                   shiprocket_order_id = COALESCE($5, shiprocket_order_id),
                   shiprocket_shipment_id = COALESCE($6, shiprocket_shipment_id),
                   updated_at = NOW() 
               WHERE id = $7`,
              [
                nextCommercialStatus,
                nextShipmentStatus,
                cleanAwb || null,
                body?.courier_name || null,
                cleanSrOrderId || null,
                cleanShipmentId || null,
                order.id,
              ]
            );
          }

          // Handle delivery side-effects (e.g. COD payment completion)
          if (nextShipmentStatus === 'DELIVERED' && order.status !== 'DELIVERED') {
            await client.query(
              `UPDATE public.payments 
               SET status = 'PAID', paid_at = COALESCE(paid_at, NOW()), updated_at = NOW() 
               WHERE order_id = $1 AND payment_method = 'COD' AND status <> 'PAID'`,
              [order.id]
            );
          } else if (
            (nextCommercialStatus === 'CANCELLED' || nextShipmentStatus === 'RTO_DELIVERED') &&
            order.status !== 'CANCELLED' &&
            order.status !== 'RTO_DELIVERED'
          ) {
            await client.query(
              `UPDATE public.payments 
               SET status = 'FAILED', updated_at = NOW() 
               WHERE order_id = $1 AND payment_method = 'COD' AND status = 'PENDING'`,
              [order.id]
            );
            const { rows: items } = await client.query(
              'SELECT variant_id, quantity FROM public.order_items WHERE order_id = $1 AND variant_id IS NOT NULL',
              [order.id]
            );
            for (const item of items) {
              await client.query(
                'UPDATE public.inventory SET quantity_available = quantity_available + $1, updated_at = NOW() WHERE variant_id = $2',
                [item.quantity, item.variant_id]
              );
            }
            const { rows: usages } = await client.query(
              'SELECT coupon_id FROM public.coupon_usage WHERE order_id = $1',
              [order.id]
            );
            for (const usage of usages) {
              await client.query(
                'DELETE FROM public.coupon_usage WHERE order_id = $1 AND coupon_id = $2',
                [order.id, usage.coupon_id]
              );
              await client.query(
                'UPDATE public.coupons SET used_count = GREATEST(0, used_count - 1), updated_at = NOW() WHERE id = $1',
                [usage.coupon_id]
              );
            }
          }
        }

        // Always record status history if status changed or new physical scan checkpoint arrived
        const { rows: lastHist } = await client.query(
          'SELECT notes FROM public.order_status_history WHERE order_id = $1 ORDER BY created_at DESC LIMIT 1',
          [order.id]
        );

        if (needsOrderUpdate || lastHist.length === 0 || lastHist[0].notes !== notes) {
          await client.query(
            `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
             VALUES ($1, $2, $3, $4, $5, NOW())`,
            [randomUUID(), order.id, order.status, nextCommercialStatus, notes]
          );
        }

        await client.query('COMMIT');
      } catch (dbErr) {
        await client.query('ROLLBACK').catch(() => undefined);
        req.log.error({ dbErr, awb: cleanAwb, orderNumber: cleanOrderNumber }, 'Database error in Shiprocket webhook');
        throw dbErr;
      } finally {
        client.release();
      }

      return reply.status(200).send({
        received: true,
        verified: true,
        updated: true,
      });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(200).send({ received: true, verified: false });
    }
  }

  /**
   * Admin: Cancel active shipment in Shiprocket without canceling commercial order
   */
  static async cancelShipment(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { orderId } = OrderIdSchema.parse(req.body);
      const order = await ordersService.getOrderById(orderId);
      if (!order) {
        return reply.status(404).send({ error: { message: 'Order not found' } });
      }

      let result = { success: true, message: 'Shipment cancelled' };
      if (order.awbCode) {
        result = await shiprocketService.cancelShipment([order.awbCode]);
      }

      // Reset ONLY logistics/shipment fields in public.orders.
      // Commercial order status (e.g. 'CONFIRMED'), payments, inventory, and coupons remain UNTOUCHED.
      await pool.query(
        `UPDATE public.orders 
         SET awb_code = NULL,
             carrier = NULL,
             shipment_status = 'AWB_PENDING',
             updated_at = NOW() 
         WHERE id = $1`,
        [order.id]
      );

      // Audit trail note: records that logistics shipment was cancelled, but commercial order remains active
      await pool.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $3, $4, NOW())`,
        [
          randomUUID(),
          order.id,
          order.status,
          `Shipment (AWB: ${order.awbCode || 'N/A'}) cancelled in Shiprocket. Commercial order remains ${order.status} for re-fulfillment.`,
        ]
      );

      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { code: err.code || 'SHIPMENT_CANCEL_FAILED', message: err.message || 'Shipment cancellation failed' },
      });
    }
  }

  static async trackCustomerOrder(req: FastifyRequest<{ Params: { orderId: string } }>, reply: FastifyReply) {
    try {
      const userId = req.user?.id;
      const { orderId } = req.params;
      const order = await ordersService.getOrderById(orderId, userId);
      if (!order) {
        return reply.status(404).send({ error: { message: 'Order not found' } });
      }
      const awb = order.awbCode || order.trackingNumber;
      if (!awb) {
        return reply.send({
          data: {
            orderId: order.id,
            orderNumber: order.orderNumber,
            awbCode: null,
            carrierName: order.carrier || null,
            currentStatus: order.status,
            activities: [],
          },
        });
      }
      const tracking = await shiprocketService.trackShipment(awb);
      return reply.send({ data: tracking });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { message: err.message || 'Failed to fetch tracking details' } });
    }
  }

  static async updateDeliveryAddress(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { orderId, shippingAddress } = req.body as any;
      const order = await ordersService.getOrderById(orderId);
      if (!order) return reply.status(404).send({ error: { message: 'Order not found' } });

      const srOrderId = (order as any).shiprocketOrderId;
      let result = { message: 'Address updated successfully in database.' };

      if (srOrderId) {
        const phoneClean = (shippingAddress.phone || '').replace(/[^0-9]/g, '').slice(-10) || '9999999999';

        result = await shiprocketService.updateDeliveryAddress({
          orderId: srOrderId,
          shippingCustomerName: shippingAddress.fullName || `${shippingAddress.firstName || ''} ${shippingAddress.lastName || ''}`.trim() || 'Customer',
          shippingPhone: phoneClean,
          shippingAddress: shippingAddress.addressLine1,
          shippingAddress2: shippingAddress.addressLine2 || '',
          shippingCity: shippingAddress.city,
          shippingState: shippingAddress.state,
          shippingCountry: shippingAddress.country || 'India',
          shippingPincode: shippingAddress.postalCode,
          shippingEmail: shippingAddress.email || order.shippingAddress?.email || '',
        });
      }

      await pool.query(
        `UPDATE public.payments SET billing_address = $1, updated_at = NOW() WHERE order_id = $2`,
        [JSON.stringify(shippingAddress), order.id]
      );

      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({ error: { code: err.code, message: err.message || 'Address update failed' } });
    }
  }

  /**
   * Admin: Sync order to Shiprocket dashboard
   */
  static async syncOrder(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { orderId } = req.body as { orderId: string };
      if (!orderId) {
        return reply.status(400).send({ error: { message: 'orderId is required' } });
      }
      const order = await ordersService.getOrderById(orderId);
      if (!order) {
        return reply.status(404).send({ error: { message: 'Order not found' } });
      }

      if (!order.shiprocketOrderId) {
        const pushResult = await shiprocketService.pushOrder(order);
        if (!pushResult.success) {
          return reply.status(400).send({ error: { message: pushResult.message || 'Could not sync order to Shiprocket' } });
        }
      }

      const syncResult = await shiprocketService.syncOrderDetails(orderId);
      if (!syncResult.success) {
        return reply.status(400).send({ error: { message: syncResult.message || 'Sync from Shiprocket failed' } });
      }
      return reply.send({ data: syncResult.data });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { message: err.message || 'Sync failed' } });
    }
  }

  /**
   * Admin: Check available couriers and rates for a specific order
   */
  static async getCouriersForOrder(req: FastifyRequest<{ Params: { orderId: string }; Querystring: { weightKg?: string; lengthCm?: string; breadthCm?: string; heightCm?: string } }>, reply: FastifyReply) {
    try {
      const { orderId } = req.params;
      const order = await ordersService.getOrderById(orderId);
      if (!order) {
        return reply.status(404).send({ error: { message: 'Order not found' } });
      }

      const destPincode = String(order.shippingAddress?.postalCode || (order.shippingAddress as any)?.pincode || '').trim();
      if (!destPincode || destPincode.length !== 6) {
        return reply.status(400).send({ error: { message: 'Order has invalid or missing delivery postal code.' } });
      }

      const q = req.query || {};
      const weightKg = parseFloat(q.weightKg || '0.5') || 0.5;
      const lengthCm = parseFloat(q.lengthCm || '10') || 10;
      const breadthCm = parseFloat(q.breadthCm || '10') || 10;
      const heightCm = parseFloat(q.heightCm || '10') || 10;
      const isCod = order.paymentMethod === 'COD';
      const declaredValue = Number(order.summary?.total || (order as any).total || 0);

      const serviceability = await shiprocketService.checkServiceability({
        deliveryPincode: destPincode,
        weightKg,
        lengthCm,
        breadthCm,
        heightCm,
        cod: isCod,
        declaredValue,
      });

      return reply.send({
        data: {
          ...serviceability,
          availableCouriers: serviceability.couriers,
          orderId: order.id,
          orderNumber: order.orderNumber,
          destinationPincode: destPincode,
          weightKg,
          dimensions: { lengthCm, breadthCm, heightCm },
          declaredValue,
          isCod,
        },
      });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { message: err.message || 'Failed to retrieve couriers for order' } });
    }
  }

  /**
   * Admin: Assign courier and generate Air Waybill (AWB)
   */
  /**
   * Helper to resolve the true Shiprocket shipment_id (not order_id) for an order
   */
  private static async resolveShipmentId(order: any): Promise<string | null> {
    if (order?.shiprocketShipmentId || order?.shiprocket_shipment_id) {
      return String(order.shiprocketShipmentId || order.shiprocket_shipment_id);
    }

    const lookupKey = order?.shiprocketOrderId || order?.shiprocket_order_id || order?.orderNumber || order?.order_number;
    if (!lookupKey) return null;

    const details = await shiprocketService.getOrderDetails(lookupKey);
    if (details?.shipmentId) {
      await pool.query(
        'UPDATE public.orders SET shiprocket_shipment_id = $1, awb_code = COALESCE($2, awb_code), carrier = COALESCE($3, carrier), updated_at = NOW() WHERE id = $4',
        [details.shipmentId, details.awbCode, details.courierName, order.id]
      ).catch(() => undefined);
      return details.shipmentId;
    }

    return null;
  }

  static async assignAwb(req: FastifyRequest, reply: FastifyReply) {
    try {
      const body = req.body as {
        orderId: string;
        courierId?: number;
        weightKg?: number;
        lengthCm?: number;
        breadthCm?: number;
        heightCm?: number;
      };

      if (!body?.orderId) {
        return reply.status(400).send({ error: { message: 'orderId is required' } });
      }

      const order = await ordersService.getOrderById(body.orderId);
      if (!order) {
        return reply.status(404).send({ error: { message: 'Order not found' } });
      }

      // 1. If order not yet pushed to Shiprocket, push it first
      let srOrderId = order.shiprocketOrderId;
      let srShipmentId = order.shiprocketShipmentId;

      if (!srOrderId) {
        const pushRes = await shiprocketService.pushOrder(order);
        if (!pushRes.success || !pushRes.shiprocketOrderId) {
          return reply.status(400).send({ error: { message: pushRes.message || 'Could not push order to Shiprocket.' } });
        }
        srOrderId = String(pushRes.shiprocketOrderId);
        srShipmentId = (pushRes as any).shiprocketShipmentId ? String((pushRes as any).shiprocketShipmentId) : null;
      }

      // 2. Resolve true shipment_id (NOT order_id)
      if (!srShipmentId) {
        srShipmentId = await ShippingController.resolveShipmentId({ ...order, shiprocketOrderId: srOrderId });
      }

      if (!srShipmentId) {
        return reply.status(400).send({
          error: {
            code: 'SHIPMENT_NOT_FOUND',
            message: 'Shiprocket shipment has not been allocated for this order yet. Please re-sync with Shiprocket.',
          },
        });
      }

      // 3. Update package dimensions & weight if custom values provided
      if (body.weightKg && body.lengthCm && body.breadthCm && body.heightCm) {
        await shiprocketService.updateOrderDimensions(srOrderId, {
          weightKg: body.weightKg,
          lengthCm: body.lengthCm,
          breadthCm: body.breadthCm,
          heightCm: body.heightCm,
        }).catch((e) => logger.warn({ err: e, orderId: order.id }, 'Non-blocking dimension update'));
      }

      // 4. Call Shiprocket AWB assignment with the verified shipment_id
      const awbResult = await shiprocketService.generateAwb(srShipmentId, body.courierId);

      // Persist AWB and update shipment_status to 'AWB_ASSIGNED'
      await pool.query(
        `UPDATE public.orders 
         SET awb_code = $1,
             carrier = $2,
             shiprocket_shipment_id = COALESCE($3, shiprocket_shipment_id),
             shipment_status = 'AWB_ASSIGNED',
             updated_at = NOW() 
         WHERE id = $4`,
        [awbResult.awbCode, awbResult.courierName, awbResult.shipmentId || srShipmentId, order.id]
      );

      // Insert status audit log
      await pool.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          randomUUID(),
          order.id,
          order.status,
          order.status,
          `Courier allocated: ${awbResult.courierName}. AWB generated: ${awbResult.awbCode}`,
        ]
      );

      return reply.send({
        data: {
          success: true,
          awbCode: awbResult.awbCode,
          carrier: awbResult.courierName,
          shiprocketShipmentId: awbResult.shipmentId || srShipmentId,
          shipmentStatus: 'AWB_ASSIGNED',
        },
      });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { code: err.code || 'AWB_ASSIGN_FAILED', message: err.message || 'AWB assignment failed' },
      });
    }
  }

  /**
   * Admin: Reassign courier partner (switch courier)
   */
  static async reassignAwb(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { orderId, courierId } = req.body as { orderId: string; courierId: number };
      if (!orderId || !courierId) {
        return reply.status(400).send({ error: { message: 'orderId and courierId are required' } });
      }

      const order = await ordersService.getOrderById(orderId);
      if (!order) return reply.status(404).send({ error: { message: 'Order not found' } });

      const targetShipmentId = order.shiprocketShipmentId || await ShippingController.resolveShipmentId(order);
      if (!targetShipmentId) {
        return reply.status(400).send({ error: { message: 'Shipment has not been created in Shiprocket.' } });
      }

      const result = await shiprocketService.reassignAwb(targetShipmentId, courierId);

      await pool.query(
        `UPDATE public.orders 
         SET awb_code = $1,
             carrier = $2,
             shipment_status = 'AWB_ASSIGNED',
             updated_at = NOW() 
         WHERE id = $3`,
        [result.awbCode, result.courierName, order.id]
      );

      await pool.query(
        `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
         VALUES ($1, $2, $3, $4, $5, NOW())`,
        [
          randomUUID(),
          order.id,
          order.status,
          order.status,
          `Courier reassigned to: ${result.courierName}. New AWB: ${result.awbCode}`,
        ]
      );

      return reply.send({ data: { success: true, ...result } });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { code: err.code || 'REASSIGN_FAILED', message: err.message || 'Courier reassignment failed' },
      });
    }
  }

  /**
   * Admin: Schedule courier pickup
   */
  static async schedulePickup(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { orderId, shipmentIds, pickupDate } = req.body as {
        orderId?: string;
        shipmentIds?: string[];
        pickupDate?: string;
      };

      let targets: string[] = [];
      let resolvedOrderId: string | null = null;

      if (orderId) {
        const order = await ordersService.getOrderById(orderId);
        if (!order) return reply.status(404).send({ error: { message: 'Order not found' } });
        const target = order.shiprocketShipmentId || await ShippingController.resolveShipmentId(order);
        if (!target) return reply.status(400).send({ error: { message: 'Order has not been synced to Shiprocket' } });
        targets = [target];
        resolvedOrderId = order.id;
      } else if (Array.isArray(shipmentIds) && shipmentIds.length > 0) {
        targets = shipmentIds;
      } else {
        return reply.status(400).send({ error: { message: 'orderId or shipmentIds is required' } });
      }

      const result = await shiprocketService.schedulePickup(targets, pickupDate);

      if (resolvedOrderId) {
        await pool.query(
          `UPDATE public.orders 
           SET shipment_status = 'PICKUP_SCHEDULED',
               updated_at = NOW() 
           WHERE id = $1`,
          [resolvedOrderId]
        );

        await pool.query(
          `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            randomUUID(),
            resolvedOrderId,
            'CONFIRMED',
            'CONFIRMED',
            `Courier pickup scheduled for ${result.pickupScheduledDate || pickupDate || 'next business slot'}`,
          ]
        );
      }

      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { code: err.code || 'PICKUP_FAILED', message: err.message || 'Pickup scheduling failed' },
      });
    }
  }

  /**
   * Admin: Reschedule courier pickup
   */
  static async reschedulePickup(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { orderId, pickupDate } = req.body as { orderId: string; pickupDate: string };
      if (!orderId || !pickupDate) {
        return reply.status(400).send({ error: { message: 'orderId and pickupDate are required' } });
      }

      const order = await ordersService.getOrderById(orderId);
      if (!order) return reply.status(404).send({ error: { message: 'Order not found' } });

      const target = order.shiprocketShipmentId || await ShippingController.resolveShipmentId(order);
      if (!target) return reply.status(400).send({ error: { message: 'Order missing Shiprocket shipment identifier' } });

      const result = await shiprocketService.reschedulePickup(target, pickupDate);

      await pool.query(
        `UPDATE public.orders SET updated_at = NOW() WHERE id = $1`,
        [order.id]
      );

      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { code: err.code || 'RESCHEDULE_FAILED', message: err.message || 'Pickup reschedule failed' },
      });
    }
  }

  /**
   * Admin: Get printable invoice URL
   */
  static async getInvoice(req: FastifyRequest<{ Params: { orderId: string } }>, reply: FastifyReply) {
    try {
      const { orderId } = req.params;
      const order = await ordersService.getOrderById(orderId);
      if (!order) return reply.status(404).send({ error: { message: 'Order not found' } });

      const targetOrderId = order.shiprocketOrderId || order.id;
      const result = await shiprocketService.getInvoice([targetOrderId]);
      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { message: err.message || 'Failed to generate invoice' },
      });
    }
  }

  /**
   * Admin: Generate shipment manifest
   */
  static async generateManifest(req: FastifyRequest, reply: FastifyReply) {
    try {
      const { orderId, shipmentIds } = req.body as { orderId?: string; shipmentIds?: string[] };
      let targets: string[] = [];
      let resolvedOrderId: string | null = null;

      if (orderId) {
        const order = await ordersService.getOrderById(orderId);
        if (!order) return reply.status(404).send({ error: { message: 'Order not found' } });
        const target = order.shiprocketShipmentId || await ShippingController.resolveShipmentId(order);
        if (!target) return reply.status(400).send({ error: { message: 'Order missing Shiprocket shipment identifier' } });
        targets = [target];
        resolvedOrderId = order.id;
      } else if (Array.isArray(shipmentIds) && shipmentIds.length > 0) {
        targets = shipmentIds;
      } else {
        return reply.status(400).send({ error: { message: 'orderId or shipmentIds required' } });
      }

      const result = await shiprocketService.generateManifest(targets);

      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { message: err.message || 'Failed to generate manifest' },
      });
    }
  }

  /**
   * Admin: Print / download manifest PDF
   */
  static async printManifest(req: FastifyRequest<{ Params: { orderId: string } }>, reply: FastifyReply) {
    try {
      const { orderId } = req.params;
      const order = await ordersService.getOrderById(orderId);
      if (!order) return reply.status(404).send({ error: { message: 'Order not found' } });

      const target = order.shiprocketShipmentId || await ShippingController.resolveShipmentId(order);
      if (!target) return reply.status(400).send({ error: { message: 'Missing shipment ID' } });

      const result = await shiprocketService.printManifest([target]);
      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { message: err.message || 'Failed to print manifest' },
      });
    }
  }

  /**
   * Admin: List active Non-Delivery Report (NDR) exceptions
   */
  static async getNdrList(req: FastifyRequest<{ Querystring: { page?: string } }>, reply: FastifyReply) {
    try {
      const page = parseInt(req.query?.page || '1', 10) || 1;
      const result = await shiprocketService.getNdrList(page);
      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { message: err.message || 'Failed to fetch NDR list' } });
    }
  }

  /**
   * Admin: Submit NDR resolution action (Re-attempt or RTO)
   */
  static async processNdrAction(req: FastifyRequest, reply: FastifyReply) {
    try {
      const body = req.body as {
        orderId?: string;
        awb: string;
        action: 'reattempt' | 'rto';
        deferredDate?: string;
        address?: string;
        phone?: string;
        comments?: string;
      };

      if (!body?.awb || !body?.action) {
        return reply.status(400).send({ error: { message: 'awb and action (reattempt | rto) are required' } });
      }

      const result = await shiprocketService.processNdrAction(body);

      // If action is RTO, update local shipment status to RTO_INITIATED
      if (body.orderId && body.action === 'rto') {
        await pool.query(
          `UPDATE public.orders SET shipment_status = 'RTO_INITIATED', updated_at = NOW() WHERE id = $1`,
          [body.orderId]
        );
        await pool.query(
          `INSERT INTO public.order_status_history (id, order_id, previous_status, new_status, notes, created_at)
           VALUES ($1, $2, $3, $4, $5, NOW())`,
          [
            randomUUID(),
            body.orderId,
            'UNDELIVERED',
            'RTO_INITIATED',
            `Admin processed NDR: RTO approved. Reason/Notes: ${body.comments || 'Return to Origin requested'}`,
          ]
        );
      }

      return reply.send({ data: result });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(err.statusCode || 500).send({
        error: { code: err.code || 'NDR_ACTION_FAILED', message: err.message || 'Failed to submit NDR action' },
      });
    }
  }

  /**
   * Admin: Get Shiprocket wallet balance
   */
  static async getWalletBalance(req: FastifyRequest, reply: FastifyReply) {
    try {
      const balance = await shiprocketService.getWalletBalance();
      return reply.send({ data: balance });
    } catch (err: any) {
      req.log.error(err);
      return reply.status(500).send({ error: { message: err.message || 'Failed to fetch wallet balance' } });
    }
  }

}
