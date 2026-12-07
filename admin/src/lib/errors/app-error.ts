export type AppErrorCode = 'not-found' | 'unauthorized' | 'forbidden' | 'server' | 'network' | 'validation' | 'unknown';

export class AppError extends Error {
  constructor(
    public readonly code: AppErrorCode,
    message: string,
    public readonly cause?: unknown
  ) {
    super(message);
    this.name = 'AppError';
  }
}

const friendlyMessages: Record<AppErrorCode, string> = {
  'not-found': 'We could not find what you were looking for.',
  unauthorized: 'Please sign in to continue.',
  forbidden: 'You do not have permission to access this.',
  server: 'Something went wrong on our side.',
  network: 'Please check your connection and try again.',
  validation: 'Please review the highlighted fields.',
  unknown: 'Something unexpected happened.',
};

export function toFriendlyError(error: unknown): { code: AppErrorCode; message: string } {
  if (error instanceof AppError) {
    return { code: error.code, message: friendlyMessages[error.code] };
  }

  return { code: 'unknown', message: friendlyMessages.unknown };
}
