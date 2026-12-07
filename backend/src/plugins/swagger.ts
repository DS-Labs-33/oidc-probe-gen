import fp from 'fastify-plugin';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import { jsonSchemaTransform } from 'fastify-type-provider-zod';
import { config } from '../config/env';

export const swaggerPlugin = fp(async (fastify) => {
  await fastify.register(swagger, {
    openapi: {
      info: {
        title: 'DClub API',
        description: 'Production API foundation for DClub',
        version: '1.0.0',
      },
      servers: config.API_URL
        ? [
            {
              url: config.API_URL,
              description: 'API Server',
            },
          ]
        : [],
    },
    transform: jsonSchemaTransform,
  });

  await fastify.register(swaggerUi, {
    routePrefix: '/docs',
  });
});
