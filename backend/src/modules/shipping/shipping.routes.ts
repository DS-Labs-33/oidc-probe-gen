import { FastifyInstance } from 'fastify';
import { ShippingController } from './shipping.controller';
import { verifyAdmin, verifyUser } from '../../middleware/auth';

export async function shippingRoutes(fastify: FastifyInstance) {
  // Admin-only serviceability check via Shiprocket account credentials
  fastify.post('/serviceability', { onRequest: [verifyAdmin] }, ShippingController.checkServiceability);

  // Admin-only tracking lookup via Shiprocket account credentials
  fastify.get('/track/:identifier', { onRequest: [verifyAdmin] }, ShippingController.track as any);

  // Customer-facing order tracking endpoint (authorized to order owner)
  fastify.get('/orders/:orderId/track', { onRequest: [verifyUser] }, ShippingController.trackCustomerOrder as any);

  // Admin: Shiprocket Fulfillment Operations
  fastify.post('/shiprocket/sync-order', { onRequest: [verifyAdmin] }, ShippingController.syncOrder);
  fastify.post('/shiprocket/cancel-shipment', { onRequest: [verifyAdmin] }, ShippingController.cancelShipment);
  fastify.get('/shiprocket/label/:shipmentId', { onRequest: [verifyAdmin] }, ShippingController.getShippingLabel as any);
  fastify.get('/shiprocket/test-connection', { onRequest: [verifyAdmin] }, ShippingController.testConnection);
  fastify.post('/shiprocket/update-address', { onRequest: [verifyAdmin] }, ShippingController.updateDeliveryAddress);

  // Native Complete Fulfillment Endpoints (Eliminating Shiprocket Dashboard dependency)
  fastify.get('/shiprocket/couriers-for-order/:orderId', { onRequest: [verifyAdmin] }, ShippingController.getCouriersForOrder as any);
  fastify.post('/shiprocket/assign-awb', { onRequest: [verifyAdmin] }, ShippingController.assignAwb);
  fastify.post('/shiprocket/reassign-awb', { onRequest: [verifyAdmin] }, ShippingController.reassignAwb);
  fastify.post('/shiprocket/schedule-pickup', { onRequest: [verifyAdmin] }, ShippingController.schedulePickup);
  fastify.post('/shiprocket/reschedule-pickup', { onRequest: [verifyAdmin] }, ShippingController.reschedulePickup);
  fastify.get('/shiprocket/invoice/:orderId', { onRequest: [verifyAdmin] }, ShippingController.getInvoice as any);
  fastify.post('/shiprocket/manifest', { onRequest: [verifyAdmin] }, ShippingController.generateManifest);
  fastify.get('/shiprocket/manifest/:orderId', { onRequest: [verifyAdmin] }, ShippingController.printManifest as any);
  fastify.get('/shiprocket/ndr', { onRequest: [verifyAdmin] }, ShippingController.getNdrList as any);
  fastify.post('/shiprocket/ndr/action', { onRequest: [verifyAdmin] }, ShippingController.processNdrAction);
  fastify.get('/shiprocket/wallet', { onRequest: [verifyAdmin] }, ShippingController.getWalletBalance);

  // Webhook paths must not contain provider-specific keywords.
  fastify.post('/tracking-events', ShippingController.handleWebhook);
}
