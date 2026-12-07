import { AppError } from '../../errors/AppError';

interface PhoneThrottleRecord {
  lastSentAt: number;
  sendCountInHour: number;
  hourWindowStart: number;
  failedAttempts: number;
  lockedUntil?: number;
}

const COOLDOWN_SECONDS = 60;
const MAX_SENDS_PER_HOUR = 5;
const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;

export class OtpThrottleService {
  private records = new Map<string, PhoneThrottleRecord>();

  constructor() {
    setInterval(() => this.cleanup(), 10 * 60 * 1000).unref();
  }

  assertCanSend(phone: string): void {
    const now = Date.now();
    const record = this.records.get(phone);

    if (!record) return;

    if (record.lockedUntil && now < record.lockedUntil) {
      const waitMinutes = Math.ceil((record.lockedUntil - now) / 60000);
      throw new AppError({
        message: `Too many attempts. This number is temporarily locked for ${waitMinutes} more minute(s).`,
        statusCode: 429,
        code: 'OTP_PHONE_LOCKED',
      });
    }

    const elapsedSeconds = Math.floor((now - record.lastSentAt) / 1000);
    if (elapsedSeconds < COOLDOWN_SECONDS) {
      const remaining = COOLDOWN_SECONDS - elapsedSeconds;
      throw new AppError({
        message: `Please wait ${remaining} second${remaining === 1 ? '' : 's'} before requesting another code.`,
        statusCode: 429,
        code: 'OTP_COOLDOWN_ACTIVE',
      });
    }

    if (now - record.hourWindowStart > 60 * 60 * 1000) {
      record.hourWindowStart = now;
      record.sendCountInHour = 0;
    }

    if (record.sendCountInHour >= MAX_SENDS_PER_HOUR) {
      const remainingMinutes = Math.ceil((record.hourWindowStart + 60 * 60 * 1000 - now) / 60000);
      throw new AppError({
        message: `Hourly OTP limit reached for this number. Please try again in ${remainingMinutes} minute(s).`,
        statusCode: 429,
        code: 'OTP_HOURLY_LIMIT_EXCEEDED',
      });
    }
  }

  recordSent(phone: string): void {
    const now = Date.now();
    const existing = this.records.get(phone);

    if (!existing || now - existing.hourWindowStart > 60 * 60 * 1000) {
      this.records.set(phone, {
        lastSentAt: now,
        sendCountInHour: 1,
        hourWindowStart: now,
        failedAttempts: 0,
      });
    } else {
      existing.lastSentAt = now;
      existing.sendCountInHour += 1;
    }
  }

  assertCanVerify(phone: string): void {
    const now = Date.now();
    const record = this.records.get(phone);
    if (record?.lockedUntil && now < record.lockedUntil) {
      const waitMinutes = Math.ceil((record.lockedUntil - now) / 60000);
      throw new AppError({
        message: `Too many failed attempts. This number is locked for ${waitMinutes} more minute(s).`,
        statusCode: 429,
        code: 'OTP_PHONE_LOCKED',
      });
    }
  }

  recordVerifyFailure(phone: string): void {
    const now = Date.now();
    const record = this.records.get(phone) || {
      lastSentAt: 0,
      sendCountInHour: 0,
      hourWindowStart: now,
      failedAttempts: 0,
    };

    record.failedAttempts += 1;
    if (record.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      record.lockedUntil = now + LOCKOUT_MINUTES * 60 * 1000;
    }
    this.records.set(phone, record);
  }

  recordVerifySuccess(phone: string): void {
    const record = this.records.get(phone);
    if (record) {
      record.failedAttempts = 0;
      delete record.lockedUntil;
    }
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [phone, record] of this.records.entries()) {
      const isPastHour = now - record.hourWindowStart > 60 * 60 * 1000;
      const isPastLock = !record.lockedUntil || now > record.lockedUntil;
      if (isPastHour && isPastLock) {
        this.records.delete(phone);
      }
    }
  }
}

export const otpThrottleService = new OtpThrottleService();
