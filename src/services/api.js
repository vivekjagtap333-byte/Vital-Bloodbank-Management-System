const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const isSeedMode = import.meta.env.VITE_ENABLE_SEED_DATA !== 'false';
export const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export const API_ENDPOINTS = Object.freeze({
  donors: '/donors',
  banks: '/blood-banks',
  hospitals: '/hospitals',
  stock: '/blood-stock',
  recipients: '/recipients',
  requests: '/blood-requests',
  donations: '/blood-donations',
  appointments: '/appointments',
});

let accessToken = null;
let refreshPromise = null;

export function clearAccessToken() {
  accessToken = null;
}

async function send(path, { method, body, timeoutMs }, token) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${baseUrl}${path.startsWith('/') ? path : `/${path}`}`, {
      method,
      signal: controller.signal,
      credentials: 'include',
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } finally {
    window.clearTimeout(timeout);
  }
}

async function responseData(response) {
  if (response.status === 204) return null;
  return response.json().catch(() => null);
}

async function refreshAccessToken(timeoutMs) {
  if (!refreshPromise) {
    refreshPromise = (async () => {
      const response = await send('/auth/token/refresh', { method: 'POST', body: {}, timeoutMs }, null);
      const details = await responseData(response);
      if (!response.ok || !details?.accessToken) throw new Error('Your session has expired. Sign in again to continue.');
      accessToken = details.accessToken;
      return accessToken;
    })();
  }
  try { return await refreshPromise; }
  finally { refreshPromise = null; }
}

export async function apiRequest(path, { method = 'GET', body, timeoutMs = 10000 } = {}) {
  if (!baseUrl) throw new Error('Set VITE_API_BASE_URL to your backend API URL.');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const canRefresh = !['/auth/login', '/auth/signup', '/auth/google', '/auth/token/refresh'].includes(normalizedPath);

  try {
    let response = await send(normalizedPath, { method, body, timeoutMs }, accessToken);
    if (response.status === 401 && canRefresh) {
      try {
        const freshToken = await refreshAccessToken(timeoutMs);
        response = await send(normalizedPath, { method, body, timeoutMs }, freshToken);
      } catch (error) {
        clearAccessToken();
        throw error;
      }
    }

    const details = await responseData(response);
    if (response.status === 401) clearAccessToken();
    if (!response.ok) throw new Error(details?.message || `The backend returned ${response.status}.`);
    if (details?.accessToken) accessToken = details.accessToken;
    return details;
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The backend request timed out. Please try again.');
    if (error instanceof TypeError) throw new Error('Could not reach the backend. Check its URL, network, and CORS settings.');
    throw error;
  }
}
