import axios from 'axios';

/**
 * The one and only Axios instance.
 *
 * - baseURL comes from env (`/api` in dev → Vite proxies to :5000, same origin
 *   so the httpOnly refresh cookie travels naturally)
 * - the access token lives in memory only (never localStorage) and is attached
 *   here, centrally
 * - on a 401 we make ONE silent attempt to refresh the session, replay the
 *   request, and only then give up and broadcast a session-expired event
 */

const baseURL = import.meta.env.VITE_API_BASE_URL || '/api';

export const api = axios.create({
  baseURL,
  withCredentials: true,
  timeout: 30_000,
  headers: { 'Content-Type': 'application/json' },
});

let accessToken = null;
let refreshPromise = null;

export function setAccessToken(token) {
  accessToken = token || null;
}

export function getAccessToken() {
  return accessToken;
}

/**
 * One silent refresh, collapsed across every concurrent caller — StrictMode's
 * double-boot, the 401 interceptor, and the pre-expiry timer all share a single
 * in-flight POST instead of racing each other. Returns the unwrapped payload
 * (`{ user, accessToken, expiresIn }`) or rejects.
 */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = api
      .post('/auth/refresh')
      .then((resp) => resp?.data?.data)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

/** Broadcast so AuthContext can drop the user and route to /login. */
function emitSessionExpired() {
  window.dispatchEvent(new CustomEvent('dearspark:session-expired'));
}

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const code = error.response?.data?.error?.code;

    const isAuthRoute = original?.url?.startsWith('/auth/');
    const alreadyRetried = original?._retried;

    if (status === 401 && !alreadyRetried && !isAuthRoute && code !== 'ACCOUNT_DEACTIVATED') {
      original._retried = true;
      try {
        // Collapse concurrent refreshes into a single request.
        const refreshed = await refreshSession();
        const token = refreshed?.accessToken;
        if (token) {
          setAccessToken(token);
          original.headers.Authorization = `Bearer ${token}`;
          return api(original);
        }
        setAccessToken(null);
        emitSessionExpired();
      } catch {
        setAccessToken(null);
        emitSessionExpired();
      }
    }

    return Promise.reject(error);
  },
);

/** Normalise an Axios error into something UI-friendly. Never leaks stacks. */
export function toApiError(error) {
  const payload = error?.response?.data?.error;

  if (!error?.response) {
    return {
      message: 'We couldn’t reach DearSpark. Check your connection and try again.',
      code: 'NETWORK_ERROR',
      details: null,
      status: 0,
    };
  }

  return {
    message: payload?.message || 'Something went wrong. Please try again.',
    code: payload?.code || 'ERROR',
    details: payload?.details || null,
    status: error.response.status,
  };
}

/** Convenience: unwrap `{ success, data }` envelopes. */
export function unwrap(response) {
  return response.data?.data;
}

export default api;
