const baseUrl = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export const isSeedMode = import.meta.env.VITE_ENABLE_SEED_DATA !== 'false';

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

export async function apiRequest(path, { method = 'GET', body, timeoutMs = 10000 } = {}) {
  if (!baseUrl) throw new Error('Set VITE_API_BASE_URL to your backend API URL.');

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const token = sessionStorage.getItem('vitalflow-token');
    const response = await fetch(`${baseUrl}${path.startsWith('/') ? path : `/${path}`}`, {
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

    if (response.status === 401) throw new Error('Your session has expired. Sign in again to continue.');
    if (!response.ok) {
      const details = await response.json().catch(() => null);
      throw new Error(details?.message || `The backend returned ${response.status}.`);
    }
    if (response.status === 204) return null;
    return response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('The backend request timed out. Please try again.');
    if (error instanceof TypeError) throw new Error('Could not reach the backend. Check its URL, network, and CORS settings.');
    throw error;
  } finally {
    window.clearTimeout(timeout);
  }
}
