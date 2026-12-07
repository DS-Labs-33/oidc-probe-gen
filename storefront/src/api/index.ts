import { createFetchApiClient, getBaseApiUrl } from './client';
import { apiEndpoints } from './endpoints';

export * from './client';
export * from './endpoints';

export const ACCESS_TOKEN_STORAGE_KEY = 'access_token';
export const USER_SNAPSHOT_STORAGE_KEY = 'dclub_user_snapshot';
export const SESSION_HINT_COOKIE_NAME = 'dclub_has_session';
export const SESSION_UPDATED_EVENT = 'dclub:session-updated';
export const SESSION_EXPIRED_EVENT = 'dclub:session-expired';

export function clearStoredSessionArtifacts() {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(ACCESS_TOKEN_STORAGE_KEY);
    localStorage.removeItem(USER_SNAPSHOT_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
  try {
    document.cookie = `${SESSION_HINT_COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
  } catch {
    // Ignore cookie access errors
  }
}

export type RefreshOutcome =
  | { status: 'ok'; accessToken: string; user: unknown }
  | { status: 'unauthorized' }
  | { status: 'transient' };

let inFlightRefreshPromise: Promise<RefreshOutcome> | null = null;

/**
 * Single-flight refresh call using HttpOnly refresh cookie (`credentials: 'include'`).
 * Never wipes local session on transient network/5xx failures.
 */
export async function refreshSessionSingleFlight(): Promise<RefreshOutcome> {
  if (typeof window === 'undefined') {
    return { status: 'unauthorized' };
  }

  if (inFlightRefreshPromise) {
    return inFlightRefreshPromise;
  }

  inFlightRefreshPromise = (async (): Promise<RefreshOutcome> => {
    try {
      const url = `${getBaseApiUrl()}${apiEndpoints.auth.refresh}`;
      const res = await fetch(url, {
        method: 'POST',
        credentials: 'include',
        headers: { Accept: 'application/json' },
      });

      if (res.ok) {
        const json = await res.json();
        const data = json?.data;
        if (data?.accessToken && data?.user) {
          try {
            localStorage.setItem(ACCESS_TOKEN_STORAGE_KEY, data.accessToken);
            localStorage.setItem(USER_SNAPSHOT_STORAGE_KEY, JSON.stringify(data.user));
          } catch {}
          window.dispatchEvent(new CustomEvent(SESSION_UPDATED_EVENT, { detail: data.user }));
          return { status: 'ok', accessToken: data.accessToken, user: data.user };
        }
        return { status: 'transient' };
      }

      if (res.status === 401 || res.status === 403) {
        clearStoredSessionArtifacts();
        window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
        return { status: 'unauthorized' };
      }

      return { status: 'transient' };
    } catch {
      return { status: 'transient' };
    } finally {
      inFlightRefreshPromise = null;
    }
  })();

  return inFlightRefreshPromise;
}

export const apiClient = createFetchApiClient({
  timeout: 15000,
  credentials: 'include',
});

// Attach the current customer's access token to API requests.
apiClient.addRequestInterceptor((config) => {
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem(ACCESS_TOKEN_STORAGE_KEY);
    if (token && token !== 'null' && token !== 'undefined') {
      config.headers = {
        ...config.headers,
        Authorization: `Bearer ${token}`,
      };
    }
  }
  return config;
});

// Transparently recover expired access tokens via single-flight refresh cookie on 401.
apiClient.setUnauthorizedHandler(async (path) => {
  if (
    path.startsWith('/auth/otp/') ||
    path === apiEndpoints.auth.refresh ||
    path === apiEndpoints.auth.logout
  ) {
    return false;
  }
  const outcome = await refreshSessionSingleFlight();
  return outcome.status === 'ok';
});
