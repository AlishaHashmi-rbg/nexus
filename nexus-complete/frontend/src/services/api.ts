// Central API client for Nexus Backend
const BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';

// Token storage keys
const ACCESS_TOKEN_KEY = 'nexus_access_token';
const REFRESH_TOKEN_KEY = 'nexus_refresh_token';

export const tokenStorage = {
  getAccess: () => localStorage.getItem(ACCESS_TOKEN_KEY),
  getRefresh: () => localStorage.getItem(REFRESH_TOKEN_KEY),
  set: (access: string, refresh: string) => {
    localStorage.setItem(ACCESS_TOKEN_KEY, access);
    localStorage.setItem(REFRESH_TOKEN_KEY, refresh);
  },
  clear: () => {
    localStorage.removeItem(ACCESS_TOKEN_KEY);
    localStorage.removeItem(REFRESH_TOKEN_KEY);
    localStorage.removeItem('nexus_user');
  }
};

let isRefreshing = false;
let failedQueue: Array<{ resolve: (v: string) => void; reject: (e: unknown) => void }> = [];

const processQueue = (error: unknown, token: string | null) => {
  failedQueue.forEach(p => error ? p.reject(error) : p.resolve(token!));
  failedQueue = [];
};

async function refreshAccessToken(): Promise<string> {
  const refreshToken = tokenStorage.getRefresh();
  if (!refreshToken) throw new Error('No refresh token');

  const res = await fetch(`${BASE_URL}/auth/refresh-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken })
  });
  const data = await res.json();
  if (!data.success) throw new Error('Token refresh failed');

  tokenStorage.set(data.data.accessToken, data.data.refreshToken);
  return data.data.accessToken;
}

interface RequestOptions extends RequestInit {
  skipAuth?: boolean;
  isFormData?: boolean;
}

export async function apiRequest<T = unknown>(
  endpoint: string,
  options: RequestOptions = {}
): Promise<T> {
  const { skipAuth = false, isFormData = false, ...fetchOptions } = options;

  const headers: Record<string, string> = {};

  if (!isFormData) headers['Content-Type'] = 'application/json';

  if (!skipAuth) {
    const token = tokenStorage.getAccess();
    if (token) headers['Authorization'] = `Bearer ${token}`;
  }

  const makeRequest = async (token?: string) => {
    if (token) headers['Authorization'] = `Bearer ${token}`;
    const res = await fetch(`${BASE_URL}${endpoint}`, {
      ...fetchOptions,
      headers: { ...headers, ...(fetchOptions.headers as Record<string, string> || {}) }
    });

    // Handle 401 – try refresh
    if (res.status === 401 && !skipAuth) {
      const data = await res.json().catch(() => ({}));
      if (data.code === 'TOKEN_EXPIRED') {
        if (isRefreshing) {
          return new Promise<Response>((resolve, reject) => {
            failedQueue.push({
              resolve: async (newToken) => resolve(makeRequest(newToken)),
              reject
            });
          });
        }

        isRefreshing = true;
        try {
          const newToken = await refreshAccessToken();
          processQueue(null, newToken);
          isRefreshing = false;
          return makeRequest(newToken);
        } catch (err) {
          processQueue(err, null);
          isRefreshing = false;
          tokenStorage.clear();
          window.location.href = '/login';
          throw err;
        }
      }
    }

    if (!res.ok) {
      let errorData: { message?: string } = {};
      try { errorData = await res.json(); } catch {}
      throw new Error(errorData.message || `HTTP ${res.status}`);
    }

    return res;
  };

  const response = await makeRequest();
  if (response instanceof Response) {
    return response.json() as Promise<T>;
  }
  return response as T;
}

// Convenience methods
export const api = {
  get: <T>(url: string, opts?: RequestOptions) =>
    apiRequest<T>(url, { method: 'GET', ...opts }),

  post: <T>(url: string, body?: unknown, opts?: RequestOptions) =>
    apiRequest<T>(url, {
      method: 'POST',
      body: body instanceof FormData ? body : JSON.stringify(body),
      isFormData: body instanceof FormData,
      ...opts
    }),

  patch: <T>(url: string, body?: unknown, opts?: RequestOptions) =>
    apiRequest<T>(url, {
      method: 'PATCH',
      body: body instanceof FormData ? body : JSON.stringify(body),
      isFormData: body instanceof FormData,
      ...opts
    }),

  delete: <T>(url: string, opts?: RequestOptions) =>
    apiRequest<T>(url, { method: 'DELETE', ...opts }),
};

// ─── Auth API ────────────────────────────────────────────────────────────
export const authApi = {
  register: (data: object) => api.post('/auth/register', data, { skipAuth: true }),
  login: (email: string, password: string) =>
    api.post<{ success: boolean; requiresOTP?: boolean; userId?: string; data?: { user: unknown; accessToken: string; refreshToken: string } }>(
      '/auth/login', { email, password }, { skipAuth: true }),
  verifyOTP: (userId: string, otp: string) =>
    api.post('/auth/verify-otp', { userId, otp }, { skipAuth: true }),
  logout: (refreshToken: string) => api.post('/auth/logout', { refreshToken }),
  forgotPassword: (email: string) =>
    api.post('/auth/forgot-password', { email }, { skipAuth: true }),
  resetPassword: (token: string, newPassword: string) =>
    api.post('/auth/reset-password', { token, newPassword }, { skipAuth: true }),
  toggle2FA: (enable: boolean) => api.patch('/auth/toggle-2fa', { enable }),
};

// ─── Users API ────────────────────────────────────────────────────────────
export const userApi = {
  getMe: () => api.get('/users/me'),
  updateProfile: (data: FormData | object) => {
    const body = data instanceof FormData ? data : data;
    return api.patch('/users/me', body);
  },
  changePassword: (currentPassword: string, newPassword: string) =>
    api.patch('/users/me/password', { currentPassword, newPassword }),
  getInvestors: (params?: object) =>
    api.get('/users/investors?' + new URLSearchParams(params as Record<string, string>).toString()),
  getEntrepreneurs: (params?: object) =>
    api.get('/users/entrepreneurs?' + new URLSearchParams(params as Record<string, string>).toString()),
  getById: (id: string) => api.get(`/users/${id}`),
};

// ─── Meetings API ─────────────────────────────────────────────────────────
export const meetingApi = {
  schedule: (data: object) => api.post('/meetings', data),
  getMyMeetings: (params?: object) =>
    api.get('/meetings?' + new URLSearchParams(params as Record<string, string> || {}).toString()),
  getCalendarEvents: (start?: string, end?: string) =>
    api.get(`/meetings/calendar?${start ? `start=${start}&` : ''}${end ? `end=${end}` : ''}`),
  getById: (id: string) => api.get(`/meetings/${id}`),
  update: (id: string, data: object) => api.patch(`/meetings/${id}`, data),
  accept: (id: string) => api.patch(`/meetings/${id}/accept`),
  reject: (id: string) => api.patch(`/meetings/${id}/reject`),
  cancel: (id: string) => api.patch(`/meetings/${id}/cancel`),
};

// ─── Documents API ────────────────────────────────────────────────────────
export const documentApi = {
  upload: (formData: FormData) => api.post('/documents', formData),
  getMyDocuments: (params?: object) =>
    api.get('/documents?' + new URLSearchParams(params as Record<string, string> || {}).toString()),
  getById: (id: string) => api.get(`/documents/${id}`),
  update: (id: string, data: object) => api.patch(`/documents/${id}`, data),
  delete: (id: string) => api.delete(`/documents/${id}`),
  share: (id: string, userId: string, permission?: string) =>
    api.post(`/documents/${id}/share`, { userId, permission }),
  unshare: (id: string, userId: string) => api.delete(`/documents/${id}/share/${userId}`),
  sign: (id: string, signatureData: string) =>
    api.post(`/documents/${id}/sign`, { signatureData }),
  uploadVersion: (id: string, formData: FormData) =>
    api.post(`/documents/${id}/versions`, formData),
};

// ─── Payments API ─────────────────────────────────────────────────────────
export const paymentApi = {
  getWallet: () => api.get('/payments/wallet'),
  deposit: (amount: number, currency?: string) =>
    api.post('/payments/deposit', { amount, currency }),
  confirmDeposit: (paymentIntentId: string) =>
    api.post('/payments/deposit/confirm', { paymentIntentId }),
  withdraw: (amount: number) => api.post('/payments/withdraw', { amount }),
  transfer: (toUserId: string, amount: number, description?: string) =>
    api.post('/payments/transfer', { toUserId, amount, description }),
  getTransactions: (params?: object) =>
    api.get('/payments/transactions?' + new URLSearchParams(params as Record<string, string> || {}).toString()),
};

// ─── Collaborations API ───────────────────────────────────────────────────
export const collaborationApi = {
  sendRequest: (data: object) => api.post('/collaborations', data),
  getMyCollaborations: (params?: object) =>
    api.get('/collaborations?' + new URLSearchParams(params as Record<string, string> || {}).toString()),
  respond: (id: string, action: 'accept' | 'reject', responseNote?: string) =>
    api.patch(`/collaborations/${id}/respond`, { action, responseNote }),
};

// ─── Messages API ─────────────────────────────────────────────────────────
export const messageApi = {
  getConversations: () => api.get('/messages/conversations'),
  getOrCreateConversation: (userId: string) =>
    api.get(`/messages/conversations/${userId}`),
  getMessages: (conversationId: string, page?: number) =>
    api.get(`/messages/${conversationId}?page=${page || 1}`),
  sendMessage: (conversationId: string, content: string) =>
    api.post('/messages', { conversationId, content }),
};
