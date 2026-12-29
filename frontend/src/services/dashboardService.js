// Feature 01: Family Dashboard API service.
// Connects to the FastAPI backend using VITE_API_BASE_URL (or Vite's /api proxy)
// and reuses the in-memory JWT bearer token from sarvamApi.js.

import { getAccessToken, hasAccessToken } from './sarvamApi';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

async function dashboardRequest(path, options = {}) {
  const headers = { ...(options.headers || {}) };
  const token = getAccessToken();
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const response = await fetch(`${API_BASE}${path}`, {
      method: options.method || 'GET',
      headers,
      signal: options.signal,
      body: options.json !== undefined ? JSON.stringify(options.json) : undefined,
    });

    const text = await response.text();
    let parsed = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = null;
      }
    }

    if (!response.ok) {
      const detail =
        (parsed && typeof parsed === 'object' && (parsed.detail || parsed.error || parsed.message)) ||
        (response.status === 401
          ? 'Dashboard updates are unavailable right now.'
          : response.status === 502 || response.status === 504
            ? 'Service is temporarily unavailable. Please try again shortly.'
            : `Could not load dashboard (HTTP ${response.status}).`);
      return { ok: false, status: response.status, data: parsed, error: String(detail) };
    }

    return { ok: true, status: response.status, data: parsed, error: '' };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { ok: false, status: 0, aborted: true, data: null, error: '' };
    }
    return {
      ok: false,
      status: 0,
      data: null,
      error: 'Service is temporarily unavailable. Please try again shortly.',
    };
  }
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      qs.set(key, String(value));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : '';
}

export const dashboardService = {
  isConnected: () => hasAccessToken(),

  getSummary: ({ signal } = {}) =>
    dashboardRequest('/api/dashboard/summary', { signal }),

  getRecentMemories: ({ limit = 6, offset = 0, signal } = {}) =>
    dashboardRequest(`/api/dashboard/recent-memories${buildQuery({ limit, offset })}`, { signal }),

  getRecentPhotos: ({ limit = 8, offset = 0, signal } = {}) =>
    dashboardRequest(`/api/dashboard/recent-photos${buildQuery({ limit, offset })}`, { signal }),

  getUpcomingEvents: ({ limit = 6, signal } = {}) =>
    dashboardRequest(`/api/dashboard/upcoming-events${buildQuery({ limit })}`, { signal }),

  getRecentActivities: ({ limit = 8, offset = 0, signal } = {}) =>
    dashboardRequest(`/api/dashboard/recent-activities${buildQuery({ limit, offset })}`, { signal }),

  // On-demand Sarvam 105B highlight summary (never called automatically on load)
  generateHighlights: ({ languageCode = 'en-IN' } = {}) =>
    dashboardRequest('/api/dashboard/highlights', {
      method: 'POST',
      json: { language_code: languageCode },
    }),

  // On-demand Sarvam Prism request routing (never called automatically on load)
  routeRequest: (query) =>
    dashboardRequest('/api/dashboard/route-request', {
      method: 'POST',
      json: { query },
    }),
};

export default dashboardService;
