export class AppError extends Error {
  public statusCode: number;
  public code: string;
  public details?: unknown;

  constructor({
    message,
    statusCode,
    code,
    details,
  }: {
    message: string;
    statusCode: number;
    code: string;
    details?: unknown;
  }) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super({ message, statusCode: 404, code: 'NOT_FOUND' });
  }
}

export class ValidationError extends AppError {
  constructor(message = 'Validation failed', details?: unknown) {
    super({ message, statusCode: 400, code: 'VALIDATION_ERROR', details });
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized access') {
    super({ message, statusCode: 401, code: 'UNAUTHORIZED' });
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'Forbidden access') {
    super({ message, statusCode: 403, code: 'FORBIDDEN' });
  }
}

export class InternalServerError extends AppError {
  constructor(message = 'Internal server error') {
    super({ message, statusCode: 500, code: 'INTERNAL_SERVER_ERROR' });
  }
}
