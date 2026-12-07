import { FastifyInstance } from 'fastify';
import * as authController from './auth.controller';
import {
  sendOtpSchema,
  verifyOtpSchema,
  refreshSessionSchema,
  updateProfileSchema,
  sendOtpResponseSchema,
  verifyOtpResponseSchema,
  userProfileResponseSchema,
} from './auth.schema';
import { verifyUser } from '../../middleware/auth';

export async function authRoutes(fastify: FastifyInstance) {
  // 1. Send OTP to Phone
  fastify.post(
    '/otp/send',
    {
      schema: {
        description: 'Send OTP to phone number for customer login/registration',
        tags: ['Auth'],
        body: sendOtpSchema,
        response: {
          200: sendOtpResponseSchema,
        },
      },
      config: { rateLimit: { max: 5, timeWindow: '10 minutes' } },
    },
    authController.sendOtp as any
  );

  fastify.post(
    '/otp/resend',
    {
      schema: {
        description: 'Resend the active Fast2SMS verification code',
        tags: ['Auth'],
        body: sendOtpSchema,
        response: { 200: sendOtpResponseSchema },
      },
      config: { rateLimit: { max: 5, timeWindow: '10 minutes' } },
    },
    authController.resendOtp as any
  );

  // 2. Verify OTP
  fastify.post(
    '/otp/verify',
    {
      schema: {
        description: 'Verify phone OTP and obtain access token session',
        tags: ['Auth'],
        body: verifyOtpSchema,
        response: {
          200: verifyOtpResponseSchema,
        },
      },
      config: { rateLimit: { max: 10, timeWindow: '10 minutes' } },
    },
    authController.verifyOtp as any
  );

  // 2b. Refresh Access Token using HttpOnly Refresh Cookie
  fastify.post(
    '/refresh',
    {
      schema: {
        description: 'Rotate access and refresh session tokens cleanly',
        tags: ['Auth'],
        body: refreshSessionSchema,
        response: {
          200: verifyOtpResponseSchema,
        },
      },
      config: { rateLimit: { max: 60, timeWindow: '5 minutes' } },
    },
    authController.refreshSession as any
  );

  // 3. Get Current User Profile (Authenticated)
  fastify.get(
    '/me',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Get profile of current authenticated customer',
        tags: ['Auth'],
        response: {
          200: userProfileResponseSchema,
        },
      },
    },
    authController.getCurrentUser as any
  );

  // 4. Update Profile (Authenticated)
  fastify.put(
    '/profile',
    {
      onRequest: [verifyUser],
      schema: {
        description: 'Update profile details (name, email, dob)',
        tags: ['Auth'],
        body: updateProfileSchema,
        response: {
          200: userProfileResponseSchema,
        },
      },
    },
    authController.updateProfile as any
  );

  // 5. Logout
  fastify.post(
    '/logout',
    {
      schema: {
        description: 'Sign out and invalidate session',
        tags: ['Auth'],
      },
    },
    authController.logout as any
  );
}
