import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import * as systemController from './system.controller';
import { z } from 'zod';

export const systemRoutes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get('/health', {
    schema: {
      description: 'Check if the API is running',
      tags: ['System'],
      response: {
        200: z.object({
          status: z.string(),
          timestamp: z.string(),
        }),
      },
    },
  }, systemController.getHealth);

  fastify.get('/readiness', {
    schema: {
      description: 'Check if the API is ready to accept traffic',
      tags: ['System'],
      response: {
        200: z.object({
          status: z.string(),
          timestamp: z.string(),
        }),
      },
    },
  }, systemController.getReadiness);

  fastify.get('/liveness', {
    schema: {
      description: 'Check if the API process is alive',
      tags: ['System'],
      response: {
        200: z.object({
          status: z.string(),
          timestamp: z.string(),
        }),
      },
    },
  }, systemController.getLiveness);

  fastify.get('/version', {
    schema: {
      description: 'Get API version information',
      tags: ['System'],
      response: {
        200: z.object({
          name: z.string(),
          version: z.string(),
        }),
      },
    },
  }, systemController.getVersion);
};
