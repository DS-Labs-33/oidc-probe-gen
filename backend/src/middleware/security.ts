import fp from 'fastify-plugin';
import helmet from '@fastify/helmet';
import cors from '@fastify/cors';
import { config } from '../config/env';

export const securityPlugin = fp(async (fastify) => {
  const allowedOrigins = new Set(config.CORS_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean));

  await fastify.register(helmet, {
    global: true,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    crossOriginOpenerPolicy: false,
  });

  await fastify.register(cors, {
    origin: (origin, callback) => {
      const isLocalhost = origin ? (origin.startsWith('http://localhost:') || origin.startsWith('http://127.0.0.1:')) : false;
      callback(null, !origin || allowedOrigins.has('*') || allowedOrigins.has(origin) || isLocalhost);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-Order-Receipt-Token'],
  });
});
