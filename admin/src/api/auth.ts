export interface AdminUser {
  id: string;
  roleId: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
}

export interface AdminLoginResponse {
  accessToken: string;
  expiresIn: number;
  admin: AdminUser;
}

const TOKEN_KEY = 'dclub_admin_token';
const USER_KEY = 'dclub_admin_user';

type AuthListener = (isAuthenticated: boolean) => void;
const listeners = new Set<AuthListener>();

function notify(isAuthenticated: boolean) {
  listeners.forEach((listener) => listener(isAuthenticated));
}

function setAuthCookie(value: string, days = 30) {
  if (typeof document === 'undefined') return;
  const expires = new Date(Date.now() + days * 864e5).toUTCString();
  document.cookie = `${TOKEN_KEY}=${encodeURIComponent(value)}; expires=${expires}; path=/; SameSite=Lax`;
}

function deleteAuthCookie() {
  if (typeof document === 'undefined') return;
  document.cookie = `${TOKEN_KEY}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/; SameSite=Lax`;
}

export function getAdminToken(): string | null {
  if (typeof window === 'undefined') return null;
  const token = localStorage.getItem(TOKEN_KEY);
  // Auto-sync cookie for server middleware if missing
  if (token && typeof document !== 'undefined' && !document.cookie.includes(`${TOKEN_KEY}=`)) {
    setAuthCookie(token);
  }
  return token;
}

export function getAdminUser(): AdminUser | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function setAdminSession(token: string, user: AdminUser): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  setAuthCookie(token);
  notify(true);
}

export function clearAdminSession(): void {
  if (typeof window === 'undefined') return;
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  deleteAuthCookie();
  notify(false);
}

export function isAuthenticated(): boolean {
  return Boolean(getAdminToken());
}

export function onAuthStateChange(listener: AuthListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export async function adminLogin(identifier: string, password: string): Promise<AdminLoginResponse> {
  const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3002/api/v1';
  const url = `${apiBase.replace(/\/+$/, '')}/admin/login`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ identifier, password }),
  });

  const body = await res.json();
  if (!res.ok) {
    const message = body?.error?.message || body?.message || body?.error || 'Invalid login credentials';
    throw new Error(message);
  }

  const data: AdminLoginResponse = body.data;
  setAdminSession(data.accessToken, data.admin);
  return data;
}

export async function adminLogout(): Promise<void> {
  clearAdminSession();
}
