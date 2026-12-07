import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { pool } from '../../infrastructure/database';
import { config } from '../../config/env';
import { logger } from '../../logger';
import { AppError } from '../../errors/AppError';
import type { User } from '@dclub/types';
import { fast2SmsService } from './fast2sms.service';
import { otpThrottleService } from './otp-throttle.service';

export const normalizePhone = (phone: string): string => {
  const digits = phone.replace(/\D/g, '');
  const mobile = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  if (!/^[6-9]\d{9}$/.test(mobile)) {
    throw new AppError({
      message: 'Enter a valid 10-digit Indian mobile number.',
      statusCode: 400,
      code: 'INVALID_PHONE_NUMBER',
    });
  }
  return `+91${mobile}`;
};

export const formatDob = (val: unknown): string | null => {
  if (!val) return null;
  if (val instanceof Date) {
    const year = val.getFullYear();
    const month = String(val.getMonth() + 1).padStart(2, '0');
    const day = String(val.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  if (typeof val === 'string') {
    return val.split('T')[0] || null;
  }
  return null;
};

export const ACCESS_TOKEN_TTL_SECONDS = 60 * 60 * 2; // 2 hours
export const REFRESH_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export class AuthService {
  private issueCustomerTokens(userId: string, phone: string) {
    const accessToken = jwt.sign(
      {
        sub: userId,
        id: userId,
        phone,
        role: 'authenticated',
        aud: 'authenticated',
        type: 'access',
      },
      config.JWT_SECRET,
      { expiresIn: ACCESS_TOKEN_TTL_SECONDS }
    );

    const refreshToken = jwt.sign(
      {
        sub: userId,
        id: userId,
        phone,
        role: 'authenticated',
        aud: 'authenticated',
        type: 'refresh',
      },
      config.JWT_SECRET,
      { expiresIn: REFRESH_TOKEN_TTL_SECONDS }
    );

    return { accessToken, refreshToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS };
  }

  /**
   * Send OTP to phone number
   */
  async sendOtp(rawPhone: string): Promise<{ phone: string; message: string }> {
    const phone = normalizePhone(rawPhone);
    otpThrottleService.assertCanSend(phone);
    const message = await fast2SmsService.sendOtp(phone);
    otpThrottleService.recordSent(phone);
    return { phone, message };
  }

  async resendOtp(rawPhone: string): Promise<{ phone: string; message: string }> {
    const phone = normalizePhone(rawPhone);
    otpThrottleService.assertCanSend(phone);
    const message = await fast2SmsService.resendOtp(phone);
    otpThrottleService.recordSent(phone);
    return { phone, message };
  }

  /**
   * Verify OTP and return session + user profile
   */
  async verifyOtp(rawPhone: string, token: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    user: User;
  }> {
    const phone = normalizePhone(rawPhone);
    otpThrottleService.assertCanVerify(phone);

    try {
      await fast2SmsService.verifyOtp(phone, token);
      otpThrottleService.recordVerifySuccess(phone);
    } catch (error) {
      otpThrottleService.recordVerifyFailure(phone);
      throw error;
    }

    const newUserId = randomUUID();
    const now = new Date().toISOString();
    let dbUser;
    try {
      const existing = await pool.query(
        'SELECT * FROM public.users WHERE phone = $1 AND deleted_at IS NULL LIMIT 1',
        [phone]
      );
      if (existing.rows[0]) {
        if (existing.rows[0].status === 'BANNED') {
          throw new AppError({
            message: 'This account has been suspended.',
            statusCode: 403,
            code: 'ACCOUNT_SUSPENDED',
          });
        }
        const updated = await pool.query(
          "UPDATE public.users SET status = 'ACTIVE', last_login_at = $1, updated_at = $1 WHERE id = $2 RETURNING *",
          [now, existing.rows[0].id]
        );
        dbUser = updated.rows[0] || existing.rows[0];
      } else {
        const created = await pool.query(
          `INSERT INTO public.users (id, phone, status, created_at, updated_at, last_login_at)
           VALUES ($1, $2, 'ACTIVE', $3, $3, $3)
           RETURNING *`,
          [newUserId, phone, now]
        );
        dbUser = created.rows[0];
      }
    } catch (error) {
      if (error instanceof AppError) throw error;
      logger.error({ error, phone }, 'Failed to load or create user after OTP verification');
      throw new AppError({
        message: 'Could not complete sign in. Please try again.',
        statusCode: 503,
        code: 'USER_LOOKUP_FAILED',
      });
    }

    const userId: string = dbUser.id;
    const tokens = this.issueCustomerTokens(userId, phone);
    const user = await this.getProfile(userId);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      user,
    };
  }

  /**
   * Rotate access + refresh tokens for an active customer session
   */
  async refreshCustomerSession(rawRefreshToken: string): Promise<{
    accessToken: string;
    refreshToken: string;
    expiresIn: number;
    user: User;
  }> {
    let decoded: { sub?: string; id?: string; phone?: string; type?: string };
    try {
      decoded = jwt.verify(rawRefreshToken, config.JWT_SECRET) as typeof decoded;
    } catch {
      throw new AppError({
        message: 'Session expired. Please sign in again.',
        statusCode: 401,
        code: 'INVALID_REFRESH_TOKEN',
      });
    }

    if (decoded.type !== 'refresh') {
      throw new AppError({
        message: 'Invalid refresh token.',
        statusCode: 401,
        code: 'INVALID_REFRESH_TOKEN',
      });
    }

    const userId = decoded.sub || decoded.id;
    if (!userId) {
      throw new AppError({
        message: 'Invalid refresh token.',
        statusCode: 401,
        code: 'INVALID_REFRESH_TOKEN',
      });
    }

    const { rows } = await pool.query(
      'SELECT * FROM public.users WHERE id = $1 AND deleted_at IS NULL LIMIT 1',
      [userId]
    );
    const dbUser = rows[0];
    if (!dbUser) {
      throw new AppError({
        message: 'User account not found.',
        statusCode: 401,
        code: 'USER_NOT_FOUND',
      });
    }

    if (dbUser.status === 'BANNED') {
      throw new AppError({
        message: 'This account has been suspended.',
        statusCode: 403,
        code: 'ACCOUNT_SUSPENDED',
      });
    }

    if (dbUser.status !== 'ACTIVE') {
      throw new AppError({
        message: 'User account is inactive.',
        statusCode: 401,
        code: 'ACCOUNT_INACTIVE',
      });
    }

    const phone = dbUser.phone || decoded.phone || '';
    const tokens = this.issueCustomerTokens(dbUser.id, phone);
    const user = await this.getProfile(dbUser.id);

    return {
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: tokens.expiresIn,
      user,
    };
  }

  /**
   * Get user profile by ID
   */
  async getProfile(userId: string): Promise<User> {
    const { rows } = await pool.query('SELECT * FROM public.users WHERE id = $1 LIMIT 1', [userId]);
    const dbUser = rows[0];

    if (!dbUser) {
      throw new AppError({ message: 'User profile not found', statusCode: 404, code: 'USER_NOT_FOUND' });
    }

    // Fetch relational addresses from public.addresses table
    let addresses: any[] = [];
    try {
      const { rows: dbAddresses } = await pool.query(
        `SELECT * FROM public.addresses
         WHERE user_id = $1 AND deleted_at IS NULL
         ORDER BY is_default DESC, created_at DESC`,
        [userId]
      );

      if (dbAddresses.length > 0) {
        addresses = dbAddresses.map((a: any) => {
          const firstName = a.first_name || '';
          const lastName = a.last_name || '';
          return {
            id: a.id,
            userId: a.user_id,
            tag: a.tag || 'HOME',
            isDefault: !!a.is_default,
            firstName,
            lastName,
            fullName: `${firstName} ${lastName}`.trim() || 'Customer',
            phone: a.phone || '',
            alternativePhone: a.alternative_phone || undefined,
            addressLine1: a.address_line1 || '',
            addressLine2: a.address_line2 || undefined,
            landmark: a.landmark || undefined,
            city: a.city || '',
            state: a.state || '',
            postalCode: a.postal_code || '',
            country: a.country || 'India',
          };
        });
      } else {
        addresses = [];
      }
    } catch {
      addresses = [];
    }

    return {
      id: dbUser.id,
      phone: dbUser.phone || undefined,
      email: dbUser.email || null,
      firstName: dbUser.first_name || null,
      lastName: dbUser.last_name || null,
      dob: formatDob(dbUser.dob),
      status: (dbUser.status as 'ACTIVE' | 'BANNED' | 'INACTIVE') || 'ACTIVE',
      role: 'CUSTOMER',
      wishlist: [],
      orders: [],
      addresses,
      lastLoginAt: dbUser.last_login_at instanceof Date ? dbUser.last_login_at.toISOString() : (dbUser.last_login_at || null),
      createdAt: dbUser.created_at instanceof Date ? dbUser.created_at.toISOString() : dbUser.created_at,
      updatedAt: dbUser.updated_at instanceof Date ? dbUser.updated_at.toISOString() : dbUser.updated_at,
    };
  }

  /**
   * Update user profile
   */
  async updateProfile(
    userId: string,
    data: {
      firstName?: string | null;
      lastName?: string | null;
      email?: string | null;
      dob?: string | null;
      addresses?: any[];
    }
  ): Promise<User> {
    const columns: Record<string, unknown> = {
      updated_at: new Date(),
    };

    if (data.firstName !== undefined) columns.first_name = data.firstName ? data.firstName.trim() : null;
    if (data.lastName !== undefined) columns.last_name = data.lastName ? data.lastName.trim() : null;
    if (data.email !== undefined) columns.email = data.email && data.email.trim() ? data.email.trim().toLowerCase() : null;
    if (data.dob !== undefined) columns.dob = data.dob && data.dob.trim() ? data.dob.trim() : null;

    const entries = Object.entries(columns);
    const values = entries.map(([, value]) => value);
    values.push(userId);
    const setClause = entries.map(([column], index) => `${column} = $${index + 1}`).join(', ');

    let updated;
    try {
      const result = await pool.query(
        `UPDATE public.users SET ${setClause} WHERE id = $${values.length} RETURNING *`,
        values
      );
      updated = result.rows[0];
    } catch (error) {
      logger.error({ error, userId }, 'Failed to update profile');
      throw new AppError({ message: 'Could not update profile. Email or phone may already be in use.', statusCode: 400, code: 'UPDATE_PROFILE_FAILED' });
    }

    if (!updated) {
      throw new AppError({ message: 'Could not update profile. Email or phone may already be in use.', statusCode: 400, code: 'UPDATE_PROFILE_FAILED' });
    }

    return {
      id: updated.id,
      phone: updated.phone || undefined,
      email: updated.email || null,
      firstName: updated.first_name || null,
      lastName: updated.last_name || null,
      dob: formatDob(updated.dob),
      status: (updated.status as 'ACTIVE' | 'BANNED' | 'INACTIVE') || 'ACTIVE',
      role: 'CUSTOMER',
      wishlist: [],
      orders: [],
      addresses: [],
      lastLoginAt: updated.last_login_at instanceof Date ? updated.last_login_at.toISOString() : (updated.last_login_at || null),
      createdAt: updated.created_at instanceof Date ? updated.created_at.toISOString() : updated.created_at,
      updatedAt: updated.updated_at instanceof Date ? updated.updated_at.toISOString() : updated.updated_at,
    };
  }

  /**
   * Admin Password Authentication
   */
  async adminLogin(rawIdentifier: string, password: string): Promise<{
    accessToken: string;
    expiresIn: number;
    admin: {
      id: string;
      roleId: string;
      firstName: string;
      lastName: string;
      email: string | null;
      phone: string | null;
    };
  }> {
    const identifier = (rawIdentifier || '').trim();
    if (!identifier || !password) {
      throw new AppError({
        message: 'Phone number/email and password are required',
        statusCode: 400,
        code: 'INVALID_CREDENTIALS',
      });
    }

    let cleanPhone = identifier;
    let proxyEmail = '';
    if (!identifier.includes('@')) {
      const cleanDigits = identifier.replace(/\D/g, '');
      const fullDigits = cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
      proxyEmail = `${fullDigits}@admin.dclub.com`;
      cleanPhone = `+${fullDigits}`;
    }

    const { rows } = await pool.query(
      `SELECT * FROM public.admins 
       WHERE (LOWER(email) = LOWER($1) OR phone = $1 OR phone = $2 OR LOWER(email) = LOWER($3))
         AND status = 'ACTIVE' 
       LIMIT 1`,
      [identifier, cleanPhone, proxyEmail]
    );

    const admin = rows[0];
    if (!admin) {
      throw new AppError({
        message: 'Invalid phone number/email or password',
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
      });
    }

    if (!admin.password_hash) {
      throw new AppError({
        message: 'Admin account has no password set',
        statusCode: 400,
        code: 'PASSWORD_NOT_CONFIGURED',
      });
    }

    const isValid = await bcrypt.compare(password, admin.password_hash);
    if (!isValid) {
      throw new AppError({
        message: 'Invalid phone number/email or password',
        statusCode: 401,
        code: 'INVALID_CREDENTIALS',
      });
    }

    const now = new Date().toISOString();
    await pool.query('UPDATE public.admins SET last_login_at = $1, updated_at = $1 WHERE id = $2', [now, admin.id]);

    const expiresInSeconds = 60 * 60 * 24 * 7;
    const accessToken = jwt.sign(
      {
        sub: admin.id,
        id: admin.id,
        email: admin.email,
        phone: admin.phone,
        role: 'ADMIN',
        role_id: admin.role_id,
        aud: 'authenticated',
      },
      config.JWT_SECRET,
      { expiresIn: expiresInSeconds }
    );

    return {
      accessToken,
      expiresIn: expiresInSeconds,
      admin: {
        id: admin.id,
        roleId: admin.role_id,
        firstName: admin.first_name,
        lastName: admin.last_name,
        email: admin.email || null,
        phone: admin.phone || null,
      },
    };
  }
}

export const authService = new AuthService();
