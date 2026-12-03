import api, { unwrap, refreshSession } from './client.js';

/* ── Auth ─────────────────────────────────────────────────── */
export const authApi = {
  register: async (payload) => unwrap(await api.post('/auth/register', payload)),
  login: async (payload) => unwrap(await api.post('/auth/login', payload)),
  logout: async () => unwrap(await api.post('/auth/logout')),
  refresh: async () => refreshSession(),
  me: async () => unwrap(await api.get('/auth/me')),
  verifyEmail: async (token) => unwrap(await api.post('/auth/verify-email', { token })),
  resendVerification: async (email) => unwrap(await api.post('/auth/resend-verification', { email })),
  forgotPassword: async (email) => unwrap(await api.post('/auth/forgot-password', { email })),
  resetPassword: async (payload) => unwrap(await api.post('/auth/reset-password', payload)),
};

/* ── Letters ──────────────────────────────────────────────── */
export const lettersApi = {
  list: async (params = {}) => {
    const res = await api.get('/letters', { params });
    return { items: unwrap(res), pagination: res.data?.pagination };
  },
  overview: async () => unwrap(await api.get('/letters/overview')),
  get: async (id) => unwrap(await api.get(`/letters/${id}`)),
  create: async (payload) => unwrap(await api.post('/letters', payload)),
  update: async (id, payload) => unwrap(await api.patch(`/letters/${id}`, payload)),
  remove: async (id) => unwrap(await api.delete(`/letters/${id}`)),
  seal: async (id, payload) => unwrap(await api.post(`/letters/${id}/seal`, payload)),
  open: async (id, key) => unwrap(await api.post(`/letters/${id}/open`, key ? { k: key } : {})),
  archive: async (id) => unwrap(await api.post(`/letters/${id}/archive`)),
  react: async (id, type) => unwrap(await api.post(`/letters/${id}/reactions`, { type })),
  report: async (id, payload) => unwrap(await api.post(`/letters/${id}/report`, payload)),
};

/* ── Public discover feed ─────────────────────────────────── */
export const openSparkApi = {
  /** GET /api/open-spark/:token — safe states; no content before delivery. */
  get: async (token) => unwrap(await api.get(`/open-spark/${encodeURIComponent(token)}`)),
  revoke: async (id) => unwrap(await api.post(`/letters/${id}/share/revoke`, {})),
};

export const discoverApi = {
  list: async (params = {}) => {
    const res = await api.get('/discover', { params });
    return { items: unwrap(res), pagination: res.data?.pagination, meta: res.data?.meta };
  },
  get: async (id) => unwrap(await api.get(`/discover/${id}`)),
  meta: async () => unwrap(await api.get('/discover/meta')),
};

/* ── Notifications ────────────────────────────────────────── */
export const notificationsApi = {
  list: async (params = {}) => {
    const res = await api.get('/notifications', { params });
    return { items: unwrap(res), pagination: res.data?.pagination, unread: res.data?.unread };
  },
  markRead: async (id) => unwrap(await api.patch(`/notifications/${id}/read`)),
  markAllRead: async () => unwrap(await api.patch('/notifications/read-all')),
  remove: async (id) => unwrap(await api.delete(`/notifications/${id}`)),
};

/* ── Profile ──────────────────────────────────────────────── */
export const profileApi = {
  update: async (payload) => unwrap(await api.patch('/profile', payload)),
  changePassword: async (payload) => unwrap(await api.post('/profile/password', payload)),
  overview: async () => unwrap(await api.get('/profile/overview')),
  stats: async () => unwrap(await api.get('/profile/stats')),
};

/* ── Admin ────────────────────────────────────────────────── */
export const adminApi = {
  dashboard: async () => unwrap(await api.get('/admin/dashboard')),
  analytics: async (days = 30) => unwrap(await api.get('/admin/analytics', { params: { days } })),
  users: async (params = {}) => {
    const res = await api.get('/admin/users', { params });
    return { items: unwrap(res), pagination: res.data?.pagination };
  },
  user: async (id) => unwrap(await api.get(`/admin/users/${id}`)),
  updateUserStatus: async (id, payload) => unwrap(await api.patch(`/admin/users/${id}/status`, payload)),
  deleteUser: async (id) => unwrap(await api.delete(`/admin/users/${id}`)),
  letters: async (params = {}) => {
    const res = await api.get('/admin/letters', { params });
    return { items: unwrap(res), pagination: res.data?.pagination };
  },
  letter: async (id) => unwrap(await api.get(`/admin/letters/${id}`)),
  moderateLetter: async (id, payload) => unwrap(await api.patch(`/admin/letters/${id}/moderation`, payload)),
  reports: async (params = {}) => {
    const res = await api.get('/admin/reports', { params });
    return { items: unwrap(res), pagination: res.data?.pagination };
  },
  updateReport: async (id, payload) => unwrap(await api.patch(`/admin/reports/${id}`, payload)),
  settings: async () => unwrap(await api.get('/admin/settings')),
  updateSettings: async (payload) => unwrap(await api.patch('/admin/settings', payload)),
};
