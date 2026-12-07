import fp from 'fastify-plugin';
import rateLimit from '@fastify/rate-limit';

export const rateLimitPlugin = fp(async (fastify) => {
  await fastify.register(rateLimit, {
    global: true,
    max: 500,
    timeWindow: '1 minute',
    allowList: (req) => {
      const url = req.url || '';
      return url === '/health' || url === '/readiness' || url === '/liveness';
    },
  });
});
