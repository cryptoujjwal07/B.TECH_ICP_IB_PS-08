const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

export function getStoredToken() {
  return localStorage.getItem('autodev_token') || '';
}

export function setStoredToken(token) {
  if (token) localStorage.setItem('autodev_token', token);
  else localStorage.removeItem('autodev_token');
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({
    success: false,
    error: { code: 'PARSE_ERROR', message: 'Invalid server response' },
  }));

  if (!res.ok || !data.success) {
    const err = new Error(data?.error?.message || `Request failed (${res.status})`);
    err.code = data?.error?.code || 'API_ERROR';
    err.details = data?.error?.details;
    err.status = res.status;
    throw err;
  }

  return data.data;
}

export function getStreamUrl(runId) {
  const token = getStoredToken();
  return `${API_BASE}/runs/${runId}/stream?token=${encodeURIComponent(token)}`;
}
