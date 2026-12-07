import { mapToAppError, AuthError, ServerError, ValidationError } from '../lib/errors/ErrorMapper';
import type { ApiErrorResponse } from '@dclub/types';

export interface ApiClientOptions extends RequestInit {
  baseUrl?: string;
  timeout?: number;
  params?: Record<string, string | number | boolean | undefined>;
  retries?: number;
  retryDelay?: number;
}

export type RequestInterceptor = (config: RequestInit) => RequestInit | Promise<RequestInit>;
export type ResponseInterceptor = (response: Response) => Response | Promise<Response>;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function getBaseApiUrl(customBaseUrl?: string): string {
  if (typeof window === 'undefined') {
    const serverOrigin = process.env.INTERNAL_API_URL || process.env.API_URL || 'http://localhost:3002';
    const cleanOrigin = serverOrigin.replace(/\/+$/, '');
    const serverApiBase = cleanOrigin.endsWith('/api/v1') ? cleanOrigin : `${cleanOrigin}/api/v1`;

    if (!customBaseUrl || customBaseUrl.startsWith('/') || customBaseUrl === process.env.NEXT_PUBLIC_API_URL) {
      if (customBaseUrl && customBaseUrl.startsWith('/')) {
        return `${cleanOrigin}${customBaseUrl}`;
      }
      return serverApiBase;
    }
    return customBaseUrl.replace(/\/+$/, '');
  }

  const clientUrl = customBaseUrl || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002/api/v1';
  return clientUrl.replace(/\/+$/, '');
}

export class ApiClient {
  private requestInterceptors: RequestInterceptor[] = [];
  private responseInterceptors: ResponseInterceptor[] = [];
  
  constructor(private defaultOptions: ApiClientOptions = {}) {
    this.defaultOptions.retries = defaultOptions.retries ?? 0;
    this.defaultOptions.retryDelay = defaultOptions.retryDelay ?? 1000;
  }

  addRequestInterceptor(interceptor: RequestInterceptor) {
    this.requestInterceptors.push(interceptor);
  }

  addResponseInterceptor(interceptor: ResponseInterceptor) {
    this.responseInterceptors.push(interceptor);
  }

  private async fetchWithTimeout(url: string, options: RequestInit & { timeout?: number }): Promise<Response> {
    const { timeout = 30000, ...fetchOptions } = options;
    const controller = new AbortController();
    const id = setTimeout(() => controller.abort(), timeout);

    // Wire up parent abort signal if provided
    if (fetchOptions.signal) {
      fetchOptions.signal.addEventListener('abort', () => controller.abort());
    }

    try {
      return await fetch(url, {
        ...fetchOptions,
        signal: controller.signal,
      });
    } finally {
      clearTimeout(id);
    }
  }

  async request<T>(path: string, options: ApiClientOptions = {}): Promise<T> {
    let attempt = 0;
    const maxRetries = options.retries ?? this.defaultOptions.retries ?? 0;
    const retryDelay = options.retryDelay ?? this.defaultOptions.retryDelay ?? 1000;


    while (attempt <= maxRetries) {
      try {
        const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
        const baseHeaders: Record<string, string> = {
          ...(!isFormData ? { 'Content-Type': 'application/json' } : {}),
          ...(this.defaultOptions.headers as Record<string, string>),
          ...(options.headers as Record<string, string>),
        };
        // If FormData, remove Content-Type so browser sets multipart boundary
        if (isFormData) {
          delete baseHeaders['Content-Type'];
          delete baseHeaders['content-type'];
        }
        let config: RequestInit = {
          ...this.defaultOptions,
          ...options,
          headers: baseHeaders,
        };

        for (const interceptor of this.requestInterceptors) {
          config = await interceptor(config);
        }

        // Build query string
        let queryString = '';
        if (options.params) {
          const urlParams = new URLSearchParams();
          Object.entries(options.params).forEach(([key, value]) => {
            if (value !== undefined) {
              urlParams.append(key, String(value));
            }
          });
          const str = urlParams.toString();
          if (str) queryString = `?${str}`;
        }

        const cleanBaseUrl = getBaseApiUrl(options.baseUrl || this.defaultOptions.baseUrl);
        const cleanPath = path.startsWith('/') ? path : `/${path}`;
        const url = `${cleanBaseUrl}${cleanPath}${queryString}`;

        let response = await this.fetchWithTimeout(url, {
          ...config,
          timeout: options.timeout ?? this.defaultOptions.timeout,
        });

        for (const interceptor of this.responseInterceptors) {
          response = await interceptor(response);
        }

        if (!response.ok) {
          // Retry logic for 5xx errors (server-side) on idempotent methods
          const method = config.method || 'GET';
          const isIdempotent = ['GET', 'PUT', 'DELETE'].includes(method.toUpperCase());
          if (response.status >= 500 && isIdempotent && attempt < maxRetries) {
            attempt++;
            const backoff = retryDelay * Math.pow(2, attempt - 1); // Exponential backoff
            await wait(backoff);
            continue; // Retry
          }

          await this.handleError(response);
        }

        // 204 No Content
        if (response.status === 204) {
          return {} as T;
        }

        return await response.json() as T;
      } catch (error: unknown) {
        // Network errors or timeouts
        const method = options.method || 'GET';
        const isIdempotent = ['GET', 'PUT', 'DELETE'].includes(method.toUpperCase());
        
        // Don't retry aborts
        if (error instanceof Error && error.name === 'AbortError') {
          throw mapToAppError(error);
        }

        if (isIdempotent && attempt < maxRetries) {
          attempt++;
          const backoff = retryDelay * Math.pow(2, attempt - 1);
          await wait(backoff);
          continue; // Retry
        }

        throw mapToAppError(error);
      }
    }

    throw new ServerError('Maximum retries exceeded');
  }

  private async handleError(response: Response): Promise<never> {
    let errorData: ApiErrorResponse | null = null;
    try {
      errorData = await response.json();
    } catch {
      // Ignore if not JSON
    }

    const message = errorData?.error?.message ?? `Request failed with status ${response.status}`;
    
    if (response.status === 401 || response.status === 403) {
      throw new AuthError(message);
    }
    
    if (response.status === 400 || response.status === 422) {
      throw new ValidationError(message, errorData?.error?.details);
    }

    throw new ServerError(message, {
      code: errorData?.error?.code,
      statusCode: response.status,
      details: errorData?.error?.details,
    });
  }

  get<T>(path: string, options?: ApiClientOptions) {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  post<T>(path: string, body?: unknown, options?: ApiClientOptions) {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    return this.request<T>(path, { ...options, method: 'POST', body: isFormData ? body as any : (body ? JSON.stringify(body) : undefined) });
  }

  put<T>(path: string, body?: unknown, options?: ApiClientOptions) {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    return this.request<T>(path, { ...options, method: 'PUT', body: isFormData ? body as any : (body ? JSON.stringify(body) : undefined) });
  }

  patch<T>(path: string, body?: unknown, options?: ApiClientOptions) {
    const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
    return this.request<T>(path, { ...options, method: 'PATCH', body: isFormData ? body as any : (body ? JSON.stringify(body) : undefined) });
  }

  delete<T>(path: string, options?: ApiClientOptions) {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

export const createFetchApiClient = (defaultOptions?: ApiClientOptions) => new ApiClient(defaultOptions);
