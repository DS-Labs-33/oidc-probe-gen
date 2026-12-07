import { FastifyRequest, FastifyReply } from 'fastify';
import { authService, ACCESS_TOKEN_TTL_SECONDS, REFRESH_TOKEN_TTL_SECONDS } from './auth.service';
import {
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME,
  SESSION_HINT_COOKIE_NAME,
  parseCookieHeader,
} from '../../middleware/auth';
import { config } from '../../config/env';
import type { SendOtpInput, VerifyOtpInput, UpdateProfileInput } from '@dclub/schema';

function isSecureRequest(request: FastifyRequest): boolean {
  const forwardedProto = String(request.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return request.protocol === 'https' || forwardedProto === 'https';
}

function serializeCookie(
  name: string,
  value: string,
  opts: { maxAge: number; path: string; httpOnly: boolean; secure: boolean }
): string {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    `Path=${opts.path}`,
    `Max-Age=${opts.maxAge}`,
    'SameSite=Lax',
  ];
  if (opts.httpOnly) parts.push('HttpOnly');
  if (opts.secure) parts.push('Secure');
  return parts.join('; ');
}

function setCustomerSessionCookies(
  request: FastifyRequest,
  reply: FastifyReply,
  accessToken: string,
  refreshToken: string
) {
  const secure = isSecureRequest(request);
  reply.header('Set-Cookie', [
    serializeCookie(ACCESS_COOKIE_NAME, accessToken, {
      maxAge: ACCESS_TOKEN_TTL_SECONDS,
      path: '/',
      httpOnly: true,
      secure,
    }),
    serializeCookie(REFRESH_COOKIE_NAME, refreshToken, {
      maxAge: REFRESH_TOKEN_TTL_SECONDS,
      path: '/api/v1/auth',
      httpOnly: true,
      secure,
    }),
    serializeCookie(SESSION_HINT_COOKIE_NAME, '1', {
      maxAge: REFRESH_TOKEN_TTL_SECONDS,
      path: '/',
      httpOnly: false,
      secure,
    }),
  ]);
}

function clearCustomerSessionCookies(request: FastifyRequest, reply: FastifyReply) {
  const secure = isSecureRequest(request);
  reply.header('Set-Cookie', [
    serializeCookie(ACCESS_COOKIE_NAME, '', { maxAge: 0, path: '/', httpOnly: true, secure }),
    serializeCookie(REFRESH_COOKIE_NAME, '', { maxAge: 0, path: '/api/v1/auth', httpOnly: true, secure }),
    serializeCookie(SESSION_HINT_COOKIE_NAME, '', { maxAge: 0, path: '/', httpOnly: false, secure }),
  ]);
}

function isTrustedOrigin(request: FastifyRequest): boolean {
  const originHeader = request.headers.origin;
  if (!originHeader) return true; // Non-browser / same-origin without Origin header

  try {
    const originUrl = new URL(originHeader);
    const origin = originUrl.origin;
    if (originUrl.hostname === 'localhost' || originUrl.hostname === '127.0.0.1') {
      return true;
    }
    const hostHeader = String(request.headers['x-forwarded-host'] || request.headers.host || '').trim();
    if (hostHeader && originUrl.host === hostHeader) {
      return true;
    }
    const allowedOrigins = config.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
    if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
      return true;
    }
    if (config.FRONTEND_URL) {
      const frontendOrigin = new URL(config.FRONTEND_URL).origin;
      if (frontendOrigin === origin) return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const sendOtp = async (
  request: FastifyRequest<{ Body: SendOtpInput }>,
  reply: FastifyReply
) => {
  const result = await authService.sendOtp(request.body.phone);
  return reply.status(200).send({
    data: result,
  });
};

export const resendOtp = async (
  request: FastifyRequest<{ Body: SendOtpInput }>,
  reply: FastifyReply
) => {
  const result = await authService.resendOtp(request.body.phone);
  return reply.status(200).send({ data: result });
};

export const verifyOtp = async (
  request: FastifyRequest<{ Body: VerifyOtpInput }>,
  reply: FastifyReply
) => {
  const result = await authService.verifyOtp(request.body.phone, request.body.token);
  setCustomerSessionCookies(request, reply, result.accessToken, result.refreshToken);
  return reply.status(200).send({
    data: {
      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      user: result.user,
    },
  });
};

export const refreshSession = async (
  request: FastifyRequest<{ Body?: { refreshToken?: string } }>,
  reply: FastifyReply
) => {
  if (!isTrustedOrigin(request)) {
    return reply.status(403).send({
      error: { code: 'FORBIDDEN', message: 'Untrusted origin for session refresh' },
    });
  }

  const cookies = parseCookieHeader(request.headers.cookie);
  const rawRefreshToken = cookies[REFRESH_COOKIE_NAME] || request.body?.refreshToken;
  if (!rawRefreshToken) {
    return reply.status(401).send({
      error: { code: 'UNAUTHORIZED', message: 'Missing refresh session' },
    });
  }

  try {
    const result = await authService.refreshCustomerSession(rawRefreshToken);
    setCustomerSessionCookies(request, reply, result.accessToken, result.refreshToken);
    return reply.status(200).send({
      data: {
        accessToken: result.accessToken,
        expiresIn: result.expiresIn,
        user: result.user,
      },
    });
  } catch (err: any) {
    if (err?.statusCode === 401 || err?.statusCode === 403) {
      clearCustomerSessionCookies(request, reply);
    }
    throw err;
  }
};

export const getCurrentUser = async (
  request: FastifyRequest,
  reply: FastifyReply
) => {
  if (!request.user) {
    return reply.status(401).send({
      error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
    });
  }

  const user = await authService.getProfile(request.user.id);
  return reply.status(200).send({
    data: user,
  });
};

export const updateProfile = async (
  request: FastifyRequest<{ Body: UpdateProfileInput }>,
  reply: FastifyReply
) => {
  if (!request.user) {
    return reply.status(401).send({
      error: { code: 'UNAUTHORIZED', message: 'Not authenticated' },
    });
  }

  const updatedUser = await authService.updateProfile(request.user.id, request.body);
  return reply.status(200).send({
    data: updatedUser,
  });
};

export const logout = async (
  request: FastifyRequest,
  reply: FastifyReply
) => {
  clearCustomerSessionCookies(request, reply);
  return reply.status(200).send({
    data: { message: 'Logged out successfully' },
  });
};
