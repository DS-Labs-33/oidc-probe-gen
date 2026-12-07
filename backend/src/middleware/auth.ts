import { FastifyRequest, FastifyReply } from 'fastify';
import jwt from 'jsonwebtoken';
import { config } from '../config/env';
import { pool } from '../infrastructure/database';
import { logger } from '../logger';

// Extend FastifyRequest to include user context
declare module 'fastify' {
  interface FastifyRequest {
    adminUser?: {
      id: string;
      role_id: string;
      email?: string;
      phone?: string;
      first_name: string;
      last_name: string;
    };
    user?: {
      id: string;
      phone?: string;
      email?: string | null;
      firstName?: string | null;
      lastName?: string | null;
      status?: string;
      role: 'CUSTOMER' | 'ADMIN';
    };
  }
}

export const verifyAdmin = async (request: FastifyRequest, reply: FastifyReply) => {
  try {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      logger.warn('Missing or invalid Authorization header');
      return reply.status(401).send({ error: 'Missing or invalid Authorization header' });
    }

    const token = authHeader.split(' ')[1];

    let decoded: { sub?: string; id?: string; phone?: string; email?: string };
    try {
      decoded = jwt.verify(token, config.JWT_SECRET) as typeof decoded;
    } catch (err: any) {
      const unverified = jwt.decode(token);
      logger.warn({ err: err?.message, name: err?.name, unverified }, 'Invalid or expired token');
      return reply.status(401).send({ error: 'Invalid or expired token' });
    }
    const userId = decoded.sub || decoded.id;

    if (!userId) {
      return reply.status(401).send({ error: 'Invalid or expired token' });
    }

    // Verify user is an active admin in the database
    const { rows } = await pool.query(
      'SELECT * FROM public.admins WHERE id = $1 AND status = $2 LIMIT 1',
      [userId, 'ACTIVE']
    );
    const adminRecord = rows[0];

    if (!adminRecord) {
      logger.warn({ userId }, 'Admin record not found or not ACTIVE');
      return reply.status(403).send({ error: 'Forbidden: You do not have active admin privileges.' });
    }

    // Attach admin context to request
    request.adminUser = {
      id: adminRecord.id,
      role_id: adminRecord.role_id,
      email: adminRecord.email || decoded.email,
      phone: adminRecord.phone || decoded.phone,
      first_name: adminRecord.first_name,
      last_name: adminRecord.last_name,
    };
  } catch (error) {
    request.log.error({ err: error }, 'Error in verifyAdmin middleware');
    return reply.status(500).send({ error: 'Internal Server Error during authentication' });
  }
};

export const tryVerifyAdmin = async (request: FastifyRequest, reply: FastifyReply) => {
  try {
    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return; // Not an error, just anonymous
    }

    const token = authHeader.split(' ')[1];
    let decoded: { sub?: string; id?: string; phone?: string; email?: string };
    try {
      decoded = jwt.verify(token, config.JWT_SECRET) as typeof decoded;
    } catch {
      return;
    }
    const userId = decoded.sub || decoded.id;

    if (!userId) return;

    const { rows } = await pool.query(
      'SELECT * FROM public.admins WHERE id = $1 AND status = $2 LIMIT 1',
      [userId, 'ACTIVE']
    );
    const adminRecord = rows[0];

    if (adminRecord) {
      request.adminUser = {
        id: adminRecord.id,
        role_id: adminRecord.role_id,
        email: adminRecord.email || decoded.email,
        phone: decoded.phone,
        first_name: adminRecord.first_name,
        last_name: adminRecord.last_name,
      };
    }
  } catch (error) {
    // Ignore errors for optional auth
  }
};

interface DecodedTokenPayload {
  sub?: string;
  id?: string;
  phone?: string;
  email?: string;
  role?: string;
  type?: string;
}

export const ACCESS_COOKIE_NAME = 'dclub_access';
export const REFRESH_COOKIE_NAME = 'dclub_refresh';
export const SESSION_HINT_COOKIE_NAME = 'dclub_has_session';

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const cookies: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      cookies[key] = decodeURIComponent(rawValue);
    } catch {
      cookies[key] = rawValue;
    }
  }
  return cookies;
}

function extractCustomerToken(request: FastifyRequest): string | null {
  const authHeader = request.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer && bearer !== 'null' && bearer !== 'undefined') {
      return bearer;
    }
  }
  const cookies = parseCookieHeader(request.headers.cookie);
  return cookies[ACCESS_COOKIE_NAME] || null;
}

type ResolvedUserResult =
  | { kind: 'ok'; user: NonNullable<FastifyRequest['user']> }
  | { kind: 'forbidden'; message: string }
  | { kind: 'unauthorized'; message: string };

async function resolveCustomerOrAdminUser(
  userId: string,
  decoded: DecodedTokenPayload
): Promise<ResolvedUserResult> {
  const { rows } = await pool.query('SELECT * FROM public.users WHERE id = $1 LIMIT 1', [userId]);
  let userRecord = rows[0];

  if (!userRecord) {
    const { rows: adminRows } = await pool.query('SELECT * FROM public.admins WHERE id = $1 LIMIT 1', [userId]);
    const adminRecord = adminRows[0];
    const matchEmail = adminRecord?.email || decoded.email;
    const matchPhone = adminRecord?.phone || decoded.phone;

    if (matchEmail || matchPhone) {
      const { rows: matchedUsers } = await pool.query(
        'SELECT * FROM public.users WHERE deleted_at IS NULL AND ((email IS NOT NULL AND LOWER(email) = LOWER($1)) OR (phone IS NOT NULL AND (phone = $2 OR RIGHT(phone, 10) = RIGHT($2, 10)))) LIMIT 1',
        [matchEmail || '', matchPhone || '']
      );
      userRecord = matchedUsers[0];
    }

    if (!userRecord && adminRecord && adminRecord.status === 'ACTIVE') {
      return {
        kind: 'ok',
        user: {
          id: adminRecord.id,
          phone: adminRecord.phone || decoded.phone,
          email: adminRecord.email || decoded.email,
          firstName: adminRecord.first_name,
          lastName: adminRecord.last_name,
          status: adminRecord.status,
          role: 'ADMIN',
        },
      };
    }
  }

  if (!userRecord || userRecord.deleted_at) {
    return { kind: 'unauthorized', message: 'User account not found' };
  }

  if (userRecord.status === 'BANNED') {
    return { kind: 'forbidden', message: 'This account has been suspended' };
  }

  if (userRecord.status && userRecord.status !== 'ACTIVE') {
    return { kind: 'unauthorized', message: 'User account is inactive' };
  }

  return {
    kind: 'ok',
    user: {
      id: userRecord.id,
      phone: userRecord.phone || decoded.phone,
      email: userRecord.email || decoded.email,
      firstName: userRecord.first_name,
      lastName: userRecord.last_name,
      status: userRecord.status,
      role: 'CUSTOMER',
    },
  };
}

export const verifyUser = async (request: FastifyRequest, reply: FastifyReply) => {
  try {
    const token = extractCustomerToken(request);
    if (!token) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Missing or invalid authentication credentials' },
      });
    }

    let decoded: DecodedTokenPayload;
    try {
      decoded = jwt.verify(token, config.JWT_SECRET) as DecodedTokenPayload;
    } catch {
      logger.warn('Invalid or expired user token');
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Invalid or expired authentication token' },
      });
    }

    if (decoded.type === 'refresh') {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Invalid authentication token type' },
      });
    }

    const userId = decoded.sub || decoded.id;
    if (!userId) {
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: 'Invalid authentication token' },
      });
    }

    const resolved = await resolveCustomerOrAdminUser(userId, decoded);
    if (resolved.kind === 'unauthorized') {
      logger.warn({ userId }, 'User record not found or inactive in public.users');
      return reply.status(401).send({
        error: { code: 'UNAUTHORIZED', message: resolved.message },
      });
    }
    if (resolved.kind === 'forbidden') {
      return reply.status(403).send({
        error: { code: 'FORBIDDEN', message: resolved.message },
      });
    }

    request.user = resolved.user;
  } catch (error) {
    request.log.error({ err: error }, 'Error in verifyUser middleware');
    return reply.status(500).send({
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error during authentication' },
    });
  }
};

export const tryVerifyUser = async (request: FastifyRequest, _reply: FastifyReply) => {
  try {
    const token = extractCustomerToken(request);
    if (!token) return;

    let decoded: DecodedTokenPayload;
    try {
      decoded = jwt.verify(token, config.JWT_SECRET) as DecodedTokenPayload;
    } catch {
      return;
    }

    if (decoded.type === 'refresh') return;

    const userId = decoded.sub || decoded.id;
    if (!userId) return;

    const resolved = await resolveCustomerOrAdminUser(userId, decoded);
    if (resolved.kind === 'ok') {
      request.user = resolved.user;
    }
  } catch {
    // Ignore errors for optional auth
  }
};
