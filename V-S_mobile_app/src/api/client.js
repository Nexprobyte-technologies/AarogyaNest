import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { APP_MODE } from '../appMode.js';

const metroHost = Constants.expoConfig?.hostUri?.replace(/:\d+$/, '');
const androidHost = Constants.isDevice ? metroHost || 'localhost' : '10.0.2.2';
const PROD_API_URL = 'https://aarogyanest.vercel.app/api';
const CONFIGURED_API_URL = process.env.EXPO_PUBLIC_API_URL || (!__DEV__ ? PROD_API_URL : '');
const DEFAULT_BASE =
  CONFIGURED_API_URL ||
  (Platform.OS === 'android' ? `http://${androidHost}:4000/api` : 'http://localhost:4000/api');
const BASE_KEY = `aarogyanest_${APP_MODE}_api_base`;
const TOKEN_KEY = `aarogyanest_${APP_MODE}_token`;

let apiBase = DEFAULT_BASE.replace(/\/+$/, '');
let authToken = null;
let unauthorizedHandler = null;
let subscriptionHandler = null;

export class ApiError extends Error {
  constructor(message, code = 'REQUEST_FAILED', status = 0, details = undefined, payload = undefined) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.status = status;
    this.details = details;
    this.payload = payload;
  }
}

export const defaultApiBase = () => DEFAULT_BASE;

/** Accepts "192.168.1.5:4000", "http://10.0.2.2:4000/api" etc. and normalises the /api suffix. */
export function normalizeBase(url) {
  let v = String(url || '').trim().replace(/\s+/g, '');
  if (!v) return '';
  if (!/^https?:\/\//i.test(v)) v = `http://${v}`;
  v = v.replace(/\/+$/, '');
  if (!/\/api$/i.test(v)) v += '/api';
  return v;
}

export const getApiBase = () => apiBase;

export async function setApiBase(url) {
  const next = normalizeBase(url);
  if (!next) throw new Error('Enter your server address, for example http://192.168.1.5:4000/api');
  apiBase = next;
  try {
    await AsyncStorage.setItem(BASE_KEY, next);
  } catch {
    /* non-fatal */
  }
  return next;
}

export async function resetApiBase() {
  apiBase = defaultApiBase();
  try {
    await AsyncStorage.removeItem(BASE_KEY);
  } catch {
    /* non-fatal */
  }
  return apiBase;
}

export async function loadStoredSettings() {
  // A production build with a configured API URL must always use that URL.
  // Never reuse a server address saved by an older dev build (10.0.2.2, localhost,
  // LAN IP, etc.), otherwise the APK can silently keep reading a local database.
  if (CONFIGURED_API_URL) {
    apiBase = DEFAULT_BASE.replace(/\/+$/, '');
    try {
      await AsyncStorage.removeItem(BASE_KEY);
      if (APP_MODE === 'customer') await AsyncStorage.removeItem('aarogyanest_api_base');
    } catch {
      /* ignore */
    }
    return;
  }
  try {
    let saved = await AsyncStorage.getItem(BASE_KEY);
    if (!saved && APP_MODE === 'customer') {
      saved = await AsyncStorage.getItem('aarogyanest_api_base');
      if (saved) await AsyncStorage.setItem(BASE_KEY, saved);
    }
    if (!saved) return;

    const normalized = normalizeBase(saved);
    if (!normalized) return;

    const isLegacyAndroidLoopback =
      Platform.OS === 'android' &&
      !CONFIGURED_API_URL &&
      /^https?:\/\/(?:localhost|127\.0\.0\.1):4000\/api$/i.test(normalized);
    const isLegacyAndroidEmulatorHost =
      Platform.OS === 'android' &&
      Constants.isDevice &&
      !CONFIGURED_API_URL &&
      /^https?:\/\/10\.0\.2\.2:4000\/api$/i.test(normalized);

    apiBase = isLegacyAndroidLoopback || isLegacyAndroidEmulatorHost ? DEFAULT_BASE : normalized;
    if (isLegacyAndroidLoopback || isLegacyAndroidEmulatorHost) await AsyncStorage.setItem(BASE_KEY, apiBase);
  } catch {
    /* ignore */
  }
}

export const getToken = () => authToken;

export async function loadToken() {
  try {
    authToken = await AsyncStorage.getItem(TOKEN_KEY);
    if (!authToken && APP_MODE === 'customer') {
      authToken = await AsyncStorage.getItem('aarogyanest_token');
      if (authToken) {
        await AsyncStorage.setItem(TOKEN_KEY, authToken);
        await AsyncStorage.removeItem('aarogyanest_token');
      }
    }
  } catch {
    authToken = null;
  }
  return authToken;
}

export async function setToken(token) {
  authToken = token || null;
  try {
    if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/** Called by AuthProvider when the API reports a 401 for the signed-in session. */
export const setUnauthorizedHandler = (fn) => {
  unauthorizedHandler = fn;
};

/** Called by NavProvider when a vendor hits a locked (402) endpoint. */
export const setSubscriptionRequiredHandler = (fn) => {
  subscriptionHandler = fn;
};

export async function api(path, { method = 'GET', body, token, timeout = 15000, baseUrl } = {}) {
  const requestBase = baseUrl === undefined ? apiBase : normalizeBase(baseUrl);
  if (!requestBase) {
    throw new ApiError(
      'Enter your server address, for example http://192.168.1.5:4000/api',
      'INVALID_BASE_URL',
    );
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  const t = token !== undefined ? token : authToken;
  if (t) headers.Authorization = `Bearer ${t}`;

  let res;
  try {
    res = await fetch(`${requestBase}${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (error) {
    clearTimeout(timer);
    if (error?.name === 'AbortError') {
      throw new ApiError('The server took too long to respond. Please try again.', 'TIMEOUT', 0);
    }
    console.warn('[api] Network request failed', {
      url: `${requestBase}${path}`,
      reason: error?.message || String(error),
    });
    throw new ApiError(
      `Cannot reach the Trunestt server at ${requestBase}. Check that the backend is running and the server URL is correct.`,
      'NETWORK',
      0,
    );
  }
  clearTimeout(timer);

  let json = null;
  try {
    json = await res.json();
  } catch {
    json = null;
  }

  if (!res.ok || !json || json.success === false) {
    const info = json?.error || {};
    const err = new ApiError(
      info.message || `Request failed with status ${res.status}.`,
      info.code || 'REQUEST_FAILED',
      res.status,
      info.details,
      json,
    );
    if (res.status === 401 && token === undefined && unauthorizedHandler) unauthorizedHandler(err);
    if (err.code === 'SUBSCRIPTION_REQUIRED' && token === undefined && subscriptionHandler) subscriptionHandler(err);
    throw err;
  }

  return json.data;
}

export const apiGet = (path) => api(path);
export const apiPost = (path, body) => api(path, { method: 'POST', body });
export const apiPatch = (path, body) => api(path, { method: 'PATCH', body });
export const apiPut = (path, body) => api(path, { method: 'PUT', body });
export const apiDelete = (path) => api(path, { method: 'DELETE' });
