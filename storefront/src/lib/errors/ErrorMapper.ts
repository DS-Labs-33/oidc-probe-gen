import { AppError, NetworkError, ServerError, ValidationError, AuthError } from './AppError';

export { AppError, NetworkError, ServerError, ValidationError, AuthError };

/**
 * Normalizes any caught error into a standardized AppError
 */
export function mapToAppError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error;
  }

  // Handle generic native Errors
  if (error instanceof Error) {
    // Basic heuristic to detect network errors from fetch API
    if (error.name === 'TypeError' && error.message.includes('fetch')) {
      return new NetworkError();
    }
    if (error.name === 'AbortError') {
      return new NetworkError('Request timed out or was cancelled.');
    }
    
    return new ServerError(error.message);
  }

  // Fallback for completely unknown throws (e.g. throw "string")
  return new ServerError('An unknown error occurred.');
}
