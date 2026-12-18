const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/$/, '');
const TOKEN_KEY = 'aarogyanest_admin_token';

export const tokenStore = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token) => {
    try {
      if (token) localStorage.setItem(TOKEN_KEY, token);
      else localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage unavailable */
    }
  },
};

export class ApiError extends Error {
  constructor(message, code, status, details) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

/**
 * Small fetch wrapper for the AarogyaNest API.
 * - Adds the admin Bearer token automatically.
 * - Unwraps `{ success, data }` and throws ApiError for `{ success:false, error }`.
 * - Broadcasts a 401 (expired token) so the app can return to the login screen.
 */
export async function api(path, { method = 'GET', body, token, signal } = {}) {
  const authToken = token === undefined ? tokenStore.get() : token;
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      signal,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('Cannot reach the AarogyaNest server. Is the backend running on port 4000?', 'NETWORK_ERROR', 0);
  }

  let payload = null;
  try {
    payload = await res.json();
  } catch {
    /* non-JSON response */
  }

  if (!res.ok || payload?.success === false) {
    const error = payload?.error;
    if (res.status === 401 && authToken) {
      window.dispatchEvent(new CustomEvent('aarogyanest:unauthorized'));
    }
    throw new ApiError(error?.message || `Request failed (${res.status})`, error?.code || 'REQUEST_FAILED', res.status, error?.details);
  }
  return payload?.data;
}
