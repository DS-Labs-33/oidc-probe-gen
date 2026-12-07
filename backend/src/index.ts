import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import multipart from '@fastify/multipart';
import { config } from './config/env';
import { logger } from './logger';
import { errorHandler } from './errors/error-handler';
import { securityPlugin } from './middleware/security';
import { rateLimitPlugin } from './middleware/rate-limit';
import { swaggerPlugin } from './plugins/swagger';
import { systemRoutes } from './modules/system/system.routes';
import { settingsService } from './modules/settings/settings.service';
import { initializeDatabase, shutdownDatabase } from './infrastructure/database';

declare module 'fastify' {
  interface FastifyRequest {
    rawBody?: string;
  }
}

export const buildApp = async () => {
  const app = Fastify({
    logger: false,
    disableRequestLogging: true,
    maxParamLength: 500,
    trustProxy: true,
  }).withTypeProvider<ZodTypeProvider>();

  app.addHook('onRequest', async (request) => {
    if (request.url === '/health' || request.method === 'OPTIONS') return;
    logger.info({ reqId: request.id, method: request.method, url: request.url }, 'Incoming request');
  });

  app.addHook('onResponse', async (request, reply) => {
    if (request.url === '/health' || request.method === 'OPTIONS') return;
    logger.info(
      { reqId: request.id, method: request.method, url: request.url, status: reply.statusCode, responseTime: reply.elapsedTime },
      'Request completed'
    );
  });

  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.setErrorHandler(errorHandler);

  app.addContentTypeParser('application/json', { parseAs: 'string' }, (request, body, done) => {
    if (!body || (typeof body === 'string' && body.trim().length === 0)) {
      done(null, undefined);
      return;
    }
    try {
      request.rawBody = body as string;
      const json = JSON.parse(body as string);
      done(null, json);
    } catch (err: any) {
      err.statusCode = 400;
      done(err, undefined);
    }
  });

  await app.register(securityPlugin);
  await app.register(rateLimitPlugin);
  await app.register(swaggerPlugin);
  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024,
      files: 10,
      fields: 10,
      parts: 20,
    },
  });

  app.addHook('onRequest', async (req, reply) => {
    const url = req.url;
    if (
      req.method === 'OPTIONS' ||
      url === '/health' ||
      url === '/' ||
      url.startsWith('/docs') ||
      url.startsWith('/api/v1/admin') ||
      url.startsWith('/api/v1/system/settings')
    ) {
      return;
    }

    const inMaintenance = await settingsService.isMaintenanceMode();
    if (inMaintenance) {
      return reply.status(503).send({
        error: {
          code: 'MAINTENANCE_MODE',
          message: 'DClub is temporarily offline for scheduled maintenance. Please check back shortly.',
        },
      });
    }
  });

  app.register(async (apiContext) => {
    apiContext.register(async (v1Context) => {
      v1Context.register(systemRoutes, { prefix: '/system' });

      const { authRoutes } = await import('./modules/auth/auth.routes');
      v1Context.register(authRoutes, { prefix: '/auth' });

      const { wishlistRoutes } = await import('./modules/wishlist/wishlist.routes');
      v1Context.register(wishlistRoutes, { prefix: '/wishlist' });

      const { publicPagesRoutes, adminPagesRoutes } = await import('./modules/pages/pages.routes');
      v1Context.register(publicPagesRoutes, { prefix: '/system/pages' });

      const { ordersRoutes } = await import('./modules/orders/orders.routes');
      v1Context.register(ordersRoutes, { prefix: '/orders' });

      const { checkoutRoutes } = await import('./modules/checkout/checkout.routes');
      v1Context.register(checkoutRoutes, { prefix: '/checkout' });

      const { cartRoutes } = await import('./modules/cart/cart.routes');
      v1Context.register(cartRoutes, { prefix: '/cart' });

      const { categoryRoutes } = await import('./modules/categories/categories.routes');
      v1Context.register(categoryRoutes, { prefix: '/categories' });

      const { publicHomeBannersRoutes, adminHomeBannersRoutes } = await import('./modules/home-banners/home-banners.routes');
      v1Context.register(publicHomeBannersRoutes, { prefix: '/home-banners' });
      v1Context.register(adminHomeBannersRoutes, { prefix: '/admin/home-banners' });

      const { productRoutes } = await import('./modules/products/products.routes');
      v1Context.register(productRoutes, { prefix: '/products' });

      const { adminRoutes } = await import('./modules/admin/admin.routes');
      v1Context.register(adminRoutes, { prefix: '/admin' });
      v1Context.register(adminPagesRoutes, { prefix: '/admin/pages' });

      const { adminCouponsRoutes } = await import('./modules/coupons/admin-coupons.routes');
      v1Context.register(adminCouponsRoutes, { prefix: '/admin/coupons' });

      const { shippingRoutes } = await import('./modules/shipping/shipping.routes');
      v1Context.register(shippingRoutes, { prefix: '/shipping' });

      const { addressesRoutes } = await import('./modules/addresses/addresses.routes');
      v1Context.register(addressesRoutes, { prefix: '/addresses' });


      const { publicSettingsRoutes, adminSettingsRoutes } = await import('./modules/settings/settings.routes');
      v1Context.register(publicSettingsRoutes, { prefix: '/system/settings' });
      v1Context.register(adminSettingsRoutes, { prefix: '/admin/settings' });

      const { mediaRoutes } = await import('./modules/media/media.routes');
      v1Context.register(mediaRoutes, { prefix: '/media' });
    }, { prefix: '/v1' });
  }, { prefix: '/api' });

  app.get('/', async () => {
    return { message: 'Welcome to DClub API. Documentation available at /docs' };
  });

  app.get('/health', async () => {
    return { status: 'ok', timestamp: new Date().toISOString() };
  });

  return app;
};

export const startServer = async () => {
  try {
    await initializeDatabase();

    const app = await buildApp();

    await app.listen({
      port: config.PORT,
      host: config.HOST,
    });

    logger.info(`🚀 Server listening on http://${config.HOST}:${config.PORT}`);
    logger.info(`📚 Swagger documentation available at http://${config.HOST}:${config.PORT}/docs`);

    const { checkoutService } = await import('./modules/checkout/checkout.service');
    const reconciliationInterval = setInterval(() => {
      checkoutService.reconcileStalePendingOrders().catch((err) => {
        logger.error({ err }, 'Background payment reconciliation error');
      });
    }, 10 * 60 * 1000);
    reconciliationInterval.unref?.();

    const signals = ['SIGINT', 'SIGTERM'];
    for (const signal of signals) {
      process.on(signal, async () => {
        logger.info(`Received ${signal}. Starting graceful shutdown...`);
        clearInterval(reconciliationInterval);
        try {
          await app.close();
          await shutdownDatabase();
          logger.info('Graceful shutdown completed successfully.');
          process.exit(0);
        } catch (err) {
          logger.error({ err }, 'Error during graceful shutdown');
          process.exit(1);
        }
      });
    }
  } catch (err) {
    logger.fatal({ err }, 'Failed to start server');
    process.exit(1);
  }
};

if (require.main === module) {
  startServer();
}
