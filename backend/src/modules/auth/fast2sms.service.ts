import { AppError } from '../../errors/AppError';
import { config } from '../../config/env';
import { logger } from '../../logger';

interface Fast2SmsResponse {
  return?: boolean;
  status_code?: number;
  request_id?: string;
  message?: string;
}

type OtpAction = 'send' | 'verify' | 'resend';

const FAST2SMS_API_URL = 'https://www.fast2sms.com/dev/otp';

export class Fast2SmsService {
  private requireConfiguration() {
    if (!config.FAST2SMS_API_KEY || !config.FAST2SMS_OTP_ID) {
      throw new AppError({
        message: 'Phone verification is not configured yet. Please try again later.',
        statusCode: 503,
        code: 'OTP_PROVIDER_NOT_CONFIGURED',
      });
    }
  }

  private toMobile(phone: string): string {
    const digits = phone.replace(/\D/g, '');
    const mobile = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
    if (!/^[6-9]\d{9}$/.test(mobile)) {
      throw new AppError({
        message: 'Enter a valid 10-digit Indian mobile number.',
        statusCode: 400,
        code: 'INVALID_PHONE_NUMBER',
      });
    }
    return mobile;
  }

  private async request(action: OtpAction, payload: Record<string, string | number>): Promise<Fast2SmsResponse> {
    this.requireConfiguration();

    let response: Response;
    try {
      response = await fetch(`${FAST2SMS_API_URL}/${action}`, {
        method: 'POST',
        headers: {
          Authorization: config.FAST2SMS_API_KEY!,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(12_000),
      });
    } catch (error) {
      logger.error({ error, action }, 'Fast2SMS OTP request failed');
      throw new AppError({
        message: 'Could not reach the verification service. Please try again.',
        statusCode: 503,
        code: 'OTP_PROVIDER_UNAVAILABLE',
      });
    }

    let result: Fast2SmsResponse;
    try {
      result = await response.json() as Fast2SmsResponse;
    } catch (error) {
      logger.error({ error, action, status: response.status }, 'Fast2SMS returned an invalid response');
      throw new AppError({
        message: 'The verification service returned an unexpected response.',
        statusCode: 502,
        code: 'OTP_PROVIDER_INVALID_RESPONSE',
      });
    }

    if (response.ok && result.return === true) {
      if (action !== 'verify') {
        logger.info({ action, requestId: result.request_id }, 'Fast2SMS OTP request accepted');
      }
      return result;
    }

    if (action === 'verify' && [400, 404].includes(response.status)) {
      throw new AppError({
        message: 'That code is invalid or expired. Request a new code and try again.',
        statusCode: 400,
        code: 'INVALID_OTP',
      });
    }

    logger.error({ action, status: response.status, providerCode: result.status_code, message: result.message }, 'Fast2SMS rejected an OTP request');
    const fallbackMsg = action === 'resend'
      ? 'Could not resend the verification code. Please wait a moment and try again.'
      : 'Could not send the verification code. Please try again later.';
    throw new AppError({
      message: result.message || fallbackMsg,
      statusCode: response.status === 400 ? 400 : 503,
      code: action === 'resend' ? 'OTP_RESEND_FAILED' : 'OTP_SEND_FAILED',
    });
  }

  async sendOtp(phone: string): Promise<string> {
    const result = await this.request('send', {
      otp_id: config.FAST2SMS_OTP_ID!,
      mobile: this.toMobile(phone),
      otp_length: 6,
    });
    return result.message || 'Verification code sent.';
  }

  async verifyOtp(phone: string, otp: string): Promise<void> {
    await this.request('verify', {
      mobile: this.toMobile(phone),
      otp,
    });
  }

  async resendOtp(phone: string): Promise<string> {
    const result = await this.request('resend', {
      mobile: this.toMobile(phone),
    });
    return result.message || 'Verification code resent.';
  }
}

export const fast2SmsService = new Fast2SmsService();