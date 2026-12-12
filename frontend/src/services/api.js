import axios from 'axios';

let csrfToken = null;

export function setCsrfToken(token) {
  csrfToken = token || null;
}

export function clearCsrfToken() {
  csrfToken = null;
}

function resolveApiBaseUrl() {
  const raw = (import.meta.env.VITE_API_URL || '/api').trim().replace(/\/+$/, '');
  if (!raw) return '/api';
  if (raw === '/api' || raw.endsWith('/api')) return raw;
  return `${raw}/api`;
}

const api = axios.create({
  baseURL: resolveApiBaseUrl(),
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const method = (config.method || 'get').toUpperCase();
  if (csrfToken && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    config.headers['X-CSRF-Token'] = csrfToken;
  }
  return config;
});

export function extractErrorMessage(err, fallback = 'An unexpected error occurred') {
  return err?.response?.data?.error || err?.message || fallback;
}

export const authApi = {
  register: (payload) => api.post('/auth/register', payload),
  login: (payload) => api.post('/auth/login', payload),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  sessions: () => api.get('/auth/sessions'),
  revokeSession: (sessionId) => api.delete(`/auth/sessions/${sessionId}`),
  revokeOtherSessions: () => api.post('/auth/sessions/revoke-others'),
};

export const documentsApi = {
  dashboard: () => api.get('/documents/dashboard'),
  owned: () => api.get('/documents/owned'),
  sharedWithMe: () => api.get('/documents/shared-with-me'),
  getById: (id) => api.get(`/documents/${id}`),
  upload: (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post('/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      onUploadProgress,
    });
  },
  viewBlob: (id) =>
    api.get(`/documents/${id}/view`, {
      responseType: 'blob',
    }),
  downloadBlob: (id) =>
    api.get(`/documents/${id}/download`, {
      responseType: 'blob',
    }),
  verifyIntegrity: (id) => api.get(`/documents/${id}/verify`),
  delete: (id) => api.delete(`/documents/${id}`),
};

export const sharesApi = {
  list: (documentId) => api.get(`/documents/${documentId}/shares`),
  share: (documentId, payload) => api.post(`/documents/${documentId}/share`, payload),
  revoke: (documentId, userId) => api.delete(`/documents/${documentId}/shares/${userId}`),
};

export const usersApi = {
  search: (q) => api.get('/users/search', { params: { q } }),
};

export const auditApi = {
  list: (params) => api.get('/audit', { params }),
  verify: () => api.get('/audit/verify'),
  adminOverview: () => api.get('/audit/admin-overview'),
};

export default api;
