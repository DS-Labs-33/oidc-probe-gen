import { createFetchApiClient } from './client';
import { getAdminToken, clearAdminSession } from './auth';

export * from './client';
export * from './endpoints';
export * from './auth';

export const apiClient = createFetchApiClient({
  timeout: 30000,
  cache: 'no-store',
});

apiClient.addRequestInterceptor(async (config) => {
  const token = getAdminToken();

  if (token) {
    config.headers = {
      ...(config.headers as Record<string, string> | undefined),
      Authorization: `Bearer ${token}`,
    };
  }
  return config;
});

apiClient.addResponseInterceptor(async (response) => {
  if (response.status === 401) {
    clearAdminSession();
    if (typeof window !== 'undefined' && window.location.pathname !== '/login') {
      window.location.href = '/login';
    }
  }
  return response;
});

