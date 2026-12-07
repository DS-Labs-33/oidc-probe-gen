export type ErrorType = 'NETWORK_ERROR' | 'VALIDATION_ERROR' | 'AUTH_ERROR' | 'AUTHORIZATION_ERROR' | 'SERVER_ERROR' | 'UNKNOWN_ERROR';

export class AppError extends Error {
  public readonly type: ErrorType;
  public readonly code: string;
  public readonly statusCode?: number;
  public readonly details?: unknown;

  constructor({
    type,
    message,
    code,
    statusCode,
    details,
  }: {
    type: ErrorType;
    message: string;
    code: string;
    statusCode?: number;
    details?: unknown;
  }) {
    super(message);
    this.name = 'AppError';
    this.type = type;
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;

    // Restore prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NetworkError extends AppError {
  constructor(message = 'Network error occurred. Please check your connection.') {
    super({
      type: 'NETWORK_ERROR',
      message,
      code: 'NETWORK_UNAVAILABLE',
    });
    this.name = 'NetworkError';
  }
}

export class ValidationError extends AppError {
  constructor(message: string, details?: unknown) {
    super({
      type: 'VALIDATION_ERROR',
      message,
      code: 'VALIDATION_FAILED',
      statusCode: 400,
      details,
    });
    this.name = 'ValidationError';
  }
}

export class AuthError extends AppError {
  constructor(message = 'Authentication required.') {
    super({
      type: 'AUTH_ERROR',
      message,
      code: 'UNAUTHORIZED',
      statusCode: 401,
    });
    this.name = 'AuthError';
  }
}

export class ServerError extends AppError {
  constructor(
    message = 'An unexpected server error occurred.',
    options?: { code?: string; statusCode?: number; details?: unknown }
  ) {
    super({
      type: 'SERVER_ERROR',
      message,
      code: options?.code || 'INTERNAL_SERVER_ERROR',
      statusCode: options?.statusCode ?? 500,
      details: options?.details,
    });
    this.name = 'ServerError';
  }
}
