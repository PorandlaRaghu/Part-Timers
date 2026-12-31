import type {
  UserRole,
  RouteEstimate,
  Booking,
  BookingOffer,
  Restaurant,
  MenuItem,
  Product,
  CartSummary,
  IncentiveStatus,
  InsurancePolicy,
  AccidentReport,
  NotificationItem,
  AISettings,
  AdminAnalytics,
  PaymentRecord,
  Service,
} from '../types';
import {
  cancelStaticBooking,
  createStaticBooking,
  getStaticBooking,
} from './staticAssistant';

const rawApiUrl = (import.meta.env.VITE_API_URL as string | undefined)?.trim() || '';
const isLocalApiUrl =
  !rawApiUrl || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(rawApiUrl);

export const API_BASE_URL = (rawApiUrl || 'http://localhost:8000').replace(/\/$/, '');

export const IS_STATIC_DEMO =
  isLocalApiUrl &&
  typeof window !== 'undefined' &&
  window.location.hostname.endsWith('github.io');

export const TOKEN_KEYS: Record<UserRole, string> = {
  customer: 'workon_token_customer',
  worker: 'workon_token_worker',
  admin: 'workon_token_admin',
};

export const REFRESH_KEYS: Record<UserRole, string> = {
  customer: 'workon_refresh_customer',
  worker: 'workon_refresh_worker',
  admin: 'workon_refresh_admin',
};

export const USER_KEYS: Record<UserRole, string> = {
  customer: 'workon_user_customer',
  worker: 'workon_user_worker',
  admin: 'workon_user_admin',
};

export function getToken(role: UserRole): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEYS[role]);
}

export function setToken(role: UserRole, token: string, refreshToken?: string): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_KEYS[role], token);
  if (refreshToken) {
    window.localStorage.setItem(REFRESH_KEYS[role], refreshToken);
  }
}

export function clearToken(role: UserRole): void {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEYS[role]);
  window.localStorage.removeItem(REFRESH_KEYS[role]);
  window.localStorage.removeItem(USER_KEYS[role]);
}

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(message: string, status: number, data?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

export interface ApiFetchOptions extends RequestInit {
  role?: UserRole;
  skipAuth?: boolean;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  if (IS_STATIC_DEMO) {
    throw new ApiError('Demo mode active', 0);
  }
  const { role, skipAuth = false, headers: customHeaders, body, ...rest } = options;

  const url = path.startsWith('http')
    ? path
    : `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

  const headers = new Headers(customHeaders);

  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;
  if (!isFormData && !headers.has('Content-Type') && body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }

  if (!skipAuth && role) {
    const token = getToken(role);
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const res = await fetch(url, {
    ...rest,
    headers,
    body,
  });

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : await res.text().catch(() => '');

  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && ('detail' in data ? String((data as { detail: unknown }).detail) : 'message' in data ? String((data as { message: unknown }).message) : null)) ||
      `Request failed (${res.status})`;
    throw new ApiError(message, res.status, data);
  }

  return data as T;
}

export const api = {
  get: <T = unknown>(path: string, role?: UserRole) =>
    apiFetch<T>(path, { method: 'GET', role }),

  post: <T = unknown>(path: string, body?: unknown, role?: UserRole) =>
    apiFetch<T>(path, {
      method: 'POST',
      role,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  put: <T = unknown>(path: string, body?: unknown, role?: UserRole) =>
    apiFetch<T>(path, {
      method: 'PUT',
      role,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  patch: <T = unknown>(path: string, body?: unknown, role?: UserRole) =>
    apiFetch<T>(path, {
      method: 'PATCH',
      role,
      body: body instanceof FormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    }),

  delete: <T = unknown>(path: string, role?: UserRole) =>
    apiFetch<T>(path, { method: 'DELETE', role }),

  // Maps & estimates
  estimateFare: (payload: {
    service_type: string;
    pickup_lat: number;
    pickup_lng: number;
    drop_lat: number;
    drop_lng: number;
    pickup_address?: string;
    drop_address?: string;
  }) => apiFetch<RouteEstimate>('/api/maps/estimate', { method: 'POST', body: JSON.stringify(payload) }),

  // Catalog
  getServices: () => apiFetch<Service[]>('/api/catalog/services').catch(() => []),
  getRestaurants: (params?: Record<string, string | number | boolean | undefined>) => {
    const q = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '') q.set(k, String(v));
      });
    }
    const qs = q.toString();
    return apiFetch<Restaurant[]>(`/api/catalog/restaurants${qs ? `?${qs}` : ''}`);
  },
  getRestaurantMenu: (id: number) =>
    apiFetch<{ restaurant: Restaurant; items: MenuItem[] }>(`/api/catalog/restaurants/${id}/menu`),
  getProducts: (params?: Record<string, string | number | boolean | undefined>) => {
    const q = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([k, v]) => {
        if (v !== undefined && v !== '') q.set(k, String(v));
      });
    }
    const qs = q.toString();
    return apiFetch<Product[]>(`/api/catalog/products${qs ? `?${qs}` : ''}`);
  },
  getCart: () => apiFetch<CartSummary>('/api/catalog/cart', { role: 'customer' }),

  // Bookings
  createBooking: async (payload: Record<string, unknown>) => {
    if (IS_STATIC_DEMO) {
      return createStaticBooking(payload);
    }
    return apiFetch<Booking>('/api/bookings', {
      method: 'POST',
      role: 'customer',
      body: JSON.stringify(payload),
    });
  },
  getBooking: async (bookingId: number | string, role: UserRole = 'customer') => {
    if (IS_STATIC_DEMO) {
      const found = getStaticBooking(bookingId);
      if (found) return found;
      throw new ApiError('Booking not found in local demo store', 404);
    }
    return apiFetch<Booking>(`/api/bookings/${bookingId}`, { role });
  },
  cancelBooking: async (bookingId: number | string, reason?: string, role: UserRole = 'customer') => {
    if (IS_STATIC_DEMO) {
      return cancelStaticBooking(bookingId, reason);
    }
    return apiFetch<Booking>(`/api/bookings/${bookingId}/cancel`, {
      method: 'POST',
      role,
      body: JSON.stringify({ reason: reason || 'Cancelled by user' }),
    });
  },

  // Worker
  getWorkerOffers: () => apiFetch<BookingOffer[]>('/api/worker/offers', { role: 'worker' }),
  acceptOffer: (bookingId: number | string) =>
    apiFetch<Booking>(`/api/worker/bookings/${bookingId}/accept`, { method: 'POST', role: 'worker' }),
  rejectOffer: (bookingId: number | string) =>
    apiFetch(`/api/worker/bookings/${bookingId}/reject`, { method: 'POST', role: 'worker' }),
  getWorkerIncentives: () =>
    apiFetch<IncentiveStatus>('/api/worker/incentives', { role: 'worker' }),
  toggleWorkerOnline: (isOnline: boolean) =>
    apiFetch('/api/worker/status', {
      method: 'POST',
      role: 'worker',
      body: JSON.stringify({ is_online: isOnline }),
    }),

  // Notifications
  getNotifications: (role: UserRole) =>
    apiFetch<NotificationItem[]>('/api/notifications', { role }),
  markNotificationRead: (id: number, role: UserRole) =>
    apiFetch(`/api/notifications/${id}/read`, { method: 'POST', role }),

  // Insurance & Emergency SOS
  getInsurancePolicies: (role: UserRole) =>
    apiFetch<InsurancePolicy[]>('/api/insurance/policies', { role }),
  submitAccidentReport: (formData: FormData, role: UserRole) =>
    apiFetch<AccidentReport>('/api/insurance/accident-report', {
      method: 'POST',
      role,
      body: formData,
    }),

  // Payments
  getPayments: (role: UserRole) =>
    apiFetch<PaymentRecord[]>('/api/payments/history', { role }),

  // Assistant
  aiChat: (
    role: UserRole,
    payload: {
      message: string;
      language?: string;
      preferred_language?: string;
      session_id?: string;
      lat?: number;
      lng?: number;
      context?: Record<string, unknown>;
    }
  ) =>
    apiFetch(`/api/ai/${role}/chat`, {
      method: 'POST',
      role,
      body: JSON.stringify(payload),
    }),
  aiAnalyzeImage: (formData: FormData) =>
    apiFetch('/api/ai/customer/analyze-image', {
      method: 'POST',
      role: 'customer',
      body: formData,
    }),
  aiConfirmDraft: (payload: Record<string, unknown>) =>
    apiFetch('/api/ai/customer/confirm-draft', {
      method: 'POST',
      role: 'customer',
      body: JSON.stringify(payload),
    }),

  // Admin
  getAdminDashboard: () =>
    apiFetch<AdminAnalytics>('/api/admin/dashboard', { role: 'admin' }),
  getAdminAISettings: () =>
    apiFetch<AISettings>('/api/ai/admin/settings', { role: 'admin' }),
  updateAdminAISettings: (payload: Partial<AISettings>) =>
    apiFetch<AISettings>('/api/ai/admin/settings', {
      method: 'PUT',
      role: 'admin',
      body: JSON.stringify(payload),
    }),
};
