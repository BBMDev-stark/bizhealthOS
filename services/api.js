/**
 * BizHealth OS v6 — API Service Layer
 *
 * FIXES:
 *   BUG 1: Token key — 'access_token'/'refresh_token' (matches AuthContext)
 *   BUG 2: metricsAPI named shortcuts (getFinance/getHr/getOps/getStrategy etc.)
 *   BUG 3 [CRITICAL]: aiAPI was missing — all AI clicks caused TypeError crash
 *   BUG 4: Global 30s timeout too short for AI — per-request overrides on AI calls
 *   BUG 5: Token refresh infinite loop — _isRetry flag prevents retry storm
 *   BUG 6: Network/timeout errors now surface as Vietnamese user-friendly messages
 *   BUG 7: forecastAPI.regenerate now sends POST body + has 60s timeout override
 */
import axios from 'axios';

// ─── Axios instance ───────────────────────────────────────────────────────────
const API = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL || '/api/v1',
  timeout: 30000,
});

// ─── Request interceptor: attach JWT ─────────────────────────────────────────
API.interceptors.request.use(cfg => {
  if (typeof window !== 'undefined') {
    const t = localStorage.getItem('access_token');
    if (t) cfg.headers.Authorization = `Bearer ${t}`;
  }
  return cfg;
});

// ─── Normalize errors into user-friendly Vietnamese messages ─────────────────
function _normalizeError(err) {
  if (!err) return new Error('Lỗi không xác định');
  if (err.code === 'ECONNABORTED' || err.message?.includes('timeout')) {
    const e = new Error('Yêu cầu mất quá nhiều thời gian. Vui lòng thử lại.');
    e.response = err.response;
    e.status = err.response?.status;
    return e;
  }
  if (!err.response) {
    return new Error('Không thể kết nối máy chủ. Kiểm tra kết nối mạng.');
  }
  const serverMsg = err.response?.data?.message;
  if (serverMsg) err.message = serverMsg;
  return err;
}

// ─── Response interceptor: token refresh + graceful errors ───────────────────
API.interceptors.response.use(
  res => res,
  async err => {
    const url    = err.config?.url || '';
    const status = err.response?.status;

    // CRITICAL: prevent infinite retry loop — if this is already a retry, bail out
    if (err.config?._isRetry) {
      return Promise.reject(_normalizeError(err));
    }

    const isAuthEndpoint =
      url.includes('/auth/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/register');

    if (status === 401 && typeof window !== 'undefined' && !isAuthEndpoint) {
      const rt = localStorage.getItem('refresh_token');
      if (rt) {
        try {
          const { data } = await axios.post(
            `${API.defaults.baseURL}/auth/refresh`,
            { refreshToken: rt }
          );
          const newAccess  = data.data.accessToken;
          const newRefresh = data.data.refreshToken;
          localStorage.setItem('access_token',  newAccess);
          localStorage.setItem('refresh_token', newRefresh);
          // Mark as retry so interceptor won't loop again
          const retryConfig = {
            ...err.config,
            _isRetry: true,
            headers: {
              ...err.config.headers,
              Authorization: `Bearer ${newAccess}`,
            },
          };
          return API(retryConfig);
        } catch {
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          if (typeof window !== 'undefined') window.location.href = '/';
        }
      }
    }

    return Promise.reject(_normalizeError(err));
  }
);

// ─── Helper ───────────────────────────────────────────────────────────────────
const ok = r => r.data;

// ─── Auth ─────────────────────────────────────────────────────────────────────
export const authAPI = {
  login:    d => API.post('/auth/login',    d).then(ok),
  register: d => API.post('/auth/register', d).then(ok),
  logout:   () => API.post('/auth/logout').then(ok),
  refresh:  d => API.post('/auth/refresh',  d).then(ok),
  me:       () => API.get('/auth/me').then(ok),
};

// ─── Dashboard ────────────────────────────────────────────────────────────────
export const dashboardAPI = {
  get: () => API.get('/dashboard').then(ok),
};

// ─── Company ──────────────────────────────────────────────────────────────────
export const companyAPI = {
  get:               () => API.get('/company').then(ok),
  update:            d  => API.put('/company', d).then(ok),
  updateIntegration: d  => API.patch('/company/integration', d).then(ok),
};

// ─── Health ───────────────────────────────────────────────────────────────────
export const healthAPI = {
  getScore:   ()     => API.get('/health-score').then(ok),
  getHistory: (l=30) => API.get(`/health-history?limit=${l}`).then(ok),
};

// ─── Metrics ─────────────────────────────────────────────────────────────────
export const metricsAPI = {
  // Generic
  add: (t, d)    => API.post(`/metrics/${t}`, d).then(ok),
  get: (t, p=12) => API.get(`/metrics/${t}?periods=${p}`).then(ok),

  // Named shortcuts (used directly in pages/index.js)
  getFinance:  (p=12) => API.get(`/metrics/finance?periods=${p}`).then(ok),
  addFinance:  d      => API.post('/metrics/finance', d).then(ok),
  getHr:       (p=12) => API.get(`/metrics/hr?periods=${p}`).then(ok),
  addHr:       d      => API.post('/metrics/hr', d).then(ok),
  getOps:      (p=12) => API.get(`/metrics/operations?periods=${p}`).then(ok),
  addOps:      d      => API.post('/metrics/operations', d).then(ok),
  getStrategy: (p=12) => API.get(`/metrics/strategy?periods=${p}`).then(ok),
  addStrategy: d      => API.post('/metrics/strategy', d).then(ok),
};

// ─── Alerts ───────────────────────────────────────────────────────────────────
export const alertsAPI = {
  get:          (p={}) => API.get('/alerts', { params: p }).then(ok),
  resolve:      id     => API.patch(`/alerts/${id}/resolve`).then(ok),
  createAction: (id,d) => API.post(`/alerts/${id}/action`, d).then(ok),
};

// ─── Insights / Analytics / Benchmark / Simulator ────────────────────────────
export const insightsAPI  = { get: () => API.get('/insights').then(ok) };
export const analyticsAPI = { get: (p={}) => API.get('/analytics', { params: p }).then(ok) };
export const benchmarkAPI = { get: () => API.get('/benchmark').then(ok) };
export const simulatorAPI = { simulate: d => API.post('/simulate', d).then(ok) };

// ─── Notifications ────────────────────────────────────────────────────────────
export const notificationsAPI = {
  get:      () => API.get('/notifications').then(ok),
  markRead: () => API.patch('/notifications/read').then(ok),
};

// ─── Import ───────────────────────────────────────────────────────────────────
export const importAPI = {
  upload: (formData) => API.post('/import', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  }).then(ok),
  history: () => API.get('/import').then(ok),
};

// ─── Anomalies ────────────────────────────────────────────────────────────────
export const anomalyAPI = {
  get:     (p={}) => API.get('/anomalies', { params: p }).then(ok),
  dismiss: id     => API.patch(`/anomalies/${id}/dismiss`).then(ok),
};

// ─── Forecast ────────────────────────────────────────────────────────────────
export const forecastAPI = {
  get:        (p={}) => API.get('/forecast', { params: p }).then(ok),
  // BUG FIX: must send POST body {} and extend timeout — heavy computation
  regenerate: ()     => API.post('/forecast/regenerate', {}, { timeout: 60000 }).then(ok),
};

// ─── Actions ─────────────────────────────────────────────────────────────────
export const actionsAPI = {
  get:    (p={})  => API.get('/actions', { params: p }).then(ok),
  create: d       => API.post('/actions', d).then(ok),
  update: (id, d) => API.patch(`/actions/${id}`, d).then(ok),
  delete: id      => API.delete(`/actions/${id}`).then(ok),
};

// ─── KPI ─────────────────────────────────────────────────────────────────────
export const kpiAPI = {
  get:    (p={})  => API.get('/kpi', { params: p }).then(ok),
  create: d       => API.post('/kpi', d).then(ok),
  update: (id, d) => API.patch(`/kpi/${id}`, d).then(ok),
  delete: id      => API.delete(`/kpi/${id}`).then(ok),
};

// ─── Misc ─────────────────────────────────────────────────────────────────────
export const auditAPI     = { get: (p={}) => API.get('/audit-log', { params: p }).then(ok) };
export const rootCauseAPI = { get: () => API.get('/root-cause').then(ok) };
export const teamAPI      = {
  get:               ()          => API.get('/team').then(ok),
  updatePermissions: (userId, d) => API.patch(`/team/${userId}/permissions`, d).then(ok),
};
export const exportAPI = { get: (p={}) => API.get('/export', { params: p }).then(ok) };

// ─── AI API ──────────────────────────────────────────────────────────────────
// BUG FIX: This entire export was missing — caused TypeError crash on every AI page.
// All AI calls get extended timeouts because inference + DB queries take 10–60s.
export const aiAPI = {
  /**
   * GET /ai/insights — returns cached insights if < 6h old, else generates fresh.
   * timeout: 90s to allow Gemini → Groq fallback chain.
   */
  getInsights: () =>
    API.get('/ai/insights', { timeout: 90000 }).then(ok),

  /**
   * POST /ai/insights — force-regenerate insights (clears cache first).
   * timeout: 120s — full generation pipeline.
   */
  regenerateInsights: () =>
    API.post('/ai/insights', {}, { timeout: 120000 }).then(ok),

  /**
   * GET /ai/root-cause — AI causal chain analysis from BHI + all metrics.
   * timeout: 90s.
   */
  getRootCause: () =>
    API.get('/ai/root-cause', { timeout: 90000 }).then(ok),

  /**
   * POST /ai/chat — send question + history, get AI answer.
   * timeout: 60s — chat is faster than full analysis.
   */
  chat: (question, history = []) =>
    API.post('/ai/chat', { question, history }, { timeout: 60000 }).then(ok),
};

export default API;
