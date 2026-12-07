import path from 'path';
import { z } from 'zod';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3002),
  HOST: z.string().default('127.0.0.1'),
  API_URL: z.string().url().optional(),
  CORS_ORIGIN: z.string().default('*'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATABASE_URL: z.string().url(),
  MEDIA_STORAGE_DIR: z.string().min(1),
  MEDIA_PUBLIC_URL: z.string().url().refine((value) => {
    const url = new URL(value);
    return url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password;
  }, 'MEDIA_PUBLIC_URL must be a public origin without a path, query, or fragment.'),
  MEDIA_URL_PREFIX: z.string().refine(
    (value) => value.split(/[\\/]+/).every((segment) =>
      segment === '' || (segment !== '.' && segment !== '..' && !/[:?*"<>\|]/.test(segment))
    ),
    'MEDIA_URL_PREFIX must be a relative URL path.'
  ),
  JWT_SECRET: z.string().min(1),
  FAST2SMS_API_KEY: z.string().optional(),
  FAST2SMS_OTP_ID: z.string().optional(),
  FRONTEND_URL: z.string().optional(),
  PHONEPE_CLIENT_ID: z.string().optional(),
  PHONEPE_CLIENT_SECRET: z.string().optional(),
  PHONEPE_CLIENT_VERSION: z.preprocess(
    (value) => value === '' ? undefined : value,
    z.coerce.number().int().positive().optional()
  ),
  PHONEPE_ENV: z.enum(['SANDBOX', 'PRODUCTION']).default('SANDBOX'),
  PHONEPE_WEBHOOK_USERNAME: z.string().optional(),
  PHONEPE_WEBHOOK_PASSWORD: z.string().optional(),
  SHIPROCKET_EMAIL: z.string().optional(),
  SHIPROCKET_PASSWORD: z.string().optional(),
  SHIPROCKET_PICKUP_LOCATION: z.string().default('Primary'),
  SHIPROCKET_WEBHOOK_TOKEN: z.string().optional(),
  SHIPROCKET_PICKUP_PINCODE: z.string().default('395006'),
}).superRefine((values, context) => {
  if (values.NODE_ENV === 'production' && values.CORS_ORIGIN.split(',').some((origin) => origin.trim() === '*')) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['CORS_ORIGIN'],
      message: 'Production CORS_ORIGIN must list explicit trusted origins.',
    });
  }
});

const _env = envSchema.safeParse(process.env);

if (!_env.success) {
  console.error('❌ Invalid environment variables:', _env.error.format());
  process.exit(1);
}

export const config = _env.data;
