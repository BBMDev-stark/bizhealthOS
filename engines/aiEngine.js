/**
 * BizHealth OS v6 — AI Engine (Production)
 *
 * Flow: Gemini (primary) → Groq (fallback on 429/timeout) → graceful error
 *
 * Features:
 *  - No blocking retry — throw immediately on 429, fallback instead
 *  - 10s hard timeout per AI call
 *  - In-memory cache: chat 60s, insights 6h, root-cause 5min
 *  - Request deduplication (prevent concurrent identical calls)
 *  - Graceful degradation on all error paths
 */

const {
  FinanceMetric, HrMetric, OpsMetric, StrategyMetric,
  HealthScore, Alert, Action, KpiFramework, Forecast,
  DataAnomaly, Company, Insight,
} = require('../models');

// ─── Provider config ──────────────────────────────────────
const AI_PROVIDER = (process.env.AI_PROVIDER || 'gemini').toLowerCase();

const PROVIDERS = {
  anthropic: {
    url:       'https://api.anthropic.com/v1/messages',
    model:     process.env.CLAUDE_MODEL || 'claude-sonnet-4-6',
    keyEnv:    'ANTHROPIC_API_KEY',
    keyPrefix: 'sk-ant-',
  },
  gemini: {
    url:       'https://generativelanguage.googleapis.com/v1beta/models',
    model:     process.env.GEMINI_MODEL || 'gemini-2.0-flash',
    keyEnv:    'GEMINI_API_KEY',
    keyPrefix: 'AIza',
  },
  groq: {
    url:       'https://api.groq.com/openai/v1/chat/completions',
    model:     process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    keyEnv:    'GROQ_API_KEY',
    keyPrefix: 'gsk_',
  },
};

const PRIMARY  = PROVIDERS[AI_PROVIDER] || PROVIDERS.gemini;
const FALLBACK = AI_PROVIDER !== 'groq' ? PROVIDERS.groq : null;

const AI_TIMEOUT_MS = 10000;

// ─── Cache + dedup ────────────────────────────────────────
const _cache    = new Map();
const _inflight = new Map();

function cacheGet(key) {
  const e = _cache.get(key);
  if (!e) return null;
  if (Date.now() > e.expiresAt) { _cache.delete(key); return null; }
  return e.value;
}
function cacheSet(key, value, ttlMs) {
  _cache.set(key, { value, expiresAt: Date.now() + ttlMs });
}
async function withDedup(key, fn) {
  if (_inflight.has(key)) return _inflight.get(key);
  const p = fn().finally(() => _inflight.delete(key));
  _inflight.set(key, p);
  return p;
}

// ─── Timeout wrapper ──────────────────────────────────────
function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => {
      const err = new Error(`${label} timeout after ${ms / 1000}s`);
      err.statusCode = 504;
      err.isTimeout  = true;
      reject(err);
    }, ms)),
  ]);
}

// ─── API key getter ───────────────────────────────────────
function getKey(providerName) {
  const cfg = PROVIDERS[providerName];
  const key = process.env[cfg.keyEnv];
  return key && key.startsWith(cfg.keyPrefix) ? key : null;
}

// ─── Gemini history dedup ─────────────────────────────────
function fixGeminiHistory(messages) {
  const fixed = [];
  for (const msg of messages) {
    const role = msg.role === 'assistant' ? 'model' : 'user';
    if (fixed.length && fixed[fixed.length - 1].role === role) {
      fixed[fixed.length - 1].parts[0].text += '\n' + msg.content;
    } else {
      fixed.push({ role, parts: [{ text: msg.content }] });
    }
  }
  if (fixed.length && fixed[fixed.length - 1].role === 'model') fixed.pop();
  return fixed;
}

// ─── Low-level fetchers (no retry) ───────────────────────
async function _gemini(url, body) {
  const key = getKey('gemini');
  if (!key) { const e = new Error('GEMINI_API_KEY chưa cấu hình'); e.statusCode = 503; throw e; }

  const res = await withTimeout(
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    AI_TIMEOUT_MS, 'Gemini'
  );

  if (res.status === 429) {
    const e = new Error('Gemini rate limit');
    e.statusCode = 429; e.isRateLimit = true; e.provider = 'gemini'; throw e;
  }
  if (res.status === 403) { const e = new Error('Gemini 403: API key không hợp lệ'); e.statusCode = 403; throw e; }
  if (res.status === 404) { const e = new Error(`Gemini 404: model "${PRIMARY.model}" không tồn tại`); e.statusCode = 404; throw e; }
  if (!res.ok) { const d = await res.json().catch(() => ({})); const e = new Error(d.error?.message || `Gemini error ${res.status}`); e.statusCode = res.status; throw e; }
  return res;
}

async function _groq(body) {
  const key = getKey('groq');
  if (!key) { const e = new Error('GROQ_API_KEY chưa cấu hình hoặc không hợp lệ'); e.statusCode = 503; throw e; }

  const res = await withTimeout(
    fetch(PROVIDERS.groq.url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${key}` },
      body: JSON.stringify(body),
    }),
    AI_TIMEOUT_MS, 'Groq'
  );

  if (res.status === 429) { const e = new Error('Groq rate limit'); e.statusCode = 429; e.isRateLimit = true; e.provider = 'groq'; throw e; }
  if (!res.ok) { const d = await res.json().catch(() => ({})); const e = new Error(d.error?.message || `Groq error ${res.status}`); e.statusCode = res.status; throw e; }
  return res;
}

// ─── Provider implementations ─────────────────────────────
async function geminiSingle(system, user, maxTokens) {
  const key = getKey('gemini');
  const url = `${PROVIDERS.gemini.url}/${PRIMARY.model}:generateContent?key=${key}`;
  const res  = await _gemini(url, {
    system_instruction: { parts: [{ text: system }] },
    contents:           [{ role: 'user', parts: [{ text: user }] }],
    generationConfig:   { maxOutputTokens: maxTokens, temperature: 0.7 },
  });
  const data = await res.json();
  const c = data.candidates?.[0];
  if (c?.finishReason === 'SAFETY') return 'Gemini từ chối do safety filter.';
  return c?.content?.parts?.[0]?.text || '';
}

async function geminiChat(system, messages, maxTokens) {
  const key = getKey('gemini');
  const url = `${PROVIDERS.gemini.url}/${PRIMARY.model}:generateContent?key=${key}`;
  const res  = await _gemini(url, {
    system_instruction: { parts: [{ text: system }] },
    contents:           fixGeminiHistory(messages),
    generationConfig:   { maxOutputTokens: maxTokens, temperature: 0.7 },
  });
  const data = await res.json();
  const c = data.candidates?.[0];
  if (c?.finishReason === 'SAFETY') return 'Xin lỗi, tôi không thể trả lời câu hỏi này.';
  return c?.content?.parts?.[0]?.text || '';
}

async function groqSingle(system, user, maxTokens) {
  const res  = await _groq({ model: PROVIDERS.groq.model, max_tokens: maxTokens, temperature: 0.7, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] });
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

async function groqChat(system, messages, maxTokens) {
  const res  = await _groq({ model: PROVIDERS.groq.model, max_tokens: maxTokens, temperature: 0.7, messages: [{ role: 'system', content: system }, ...messages] });
  const data = await res.json();
  return data.choices?.[0]?.message?.content || '';
}

// ─── Unified callAI with Groq fallback ───────────────────
async function callAI(system, user, maxTokens = 1500) {
  const t0 = Date.now();
  try {
    let text;
    if      (AI_PROVIDER === 'gemini')    text = await geminiSingle(system, user, maxTokens);
    else if (AI_PROVIDER === 'groq')      text = await groqSingle(system, user, maxTokens);
    else if (AI_PROVIDER === 'anthropic') {
      const key = getKey('anthropic');
      if (!key) { const e = new Error('ANTHROPIC_API_KEY chưa cấu hình'); e.statusCode = 503; throw e; }
      const res = await withTimeout(fetch(PROVIDERS.anthropic.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: PRIMARY.model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: user }] }) }), AI_TIMEOUT_MS, 'Anthropic');
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error?.message || `Anthropic error ${res.status}`); }
      const data = await res.json();
      text = data.content?.[0]?.text || '';
    }
    console.log(`[AI Engine ✓] callAI | ${AI_PROVIDER} | ${Date.now() - t0}ms`);
    return text;
  } catch (err) {
    if (FALLBACK && (err.isRateLimit || err.isTimeout)) {
      console.warn(`[AI Engine ⚠] ${AI_PROVIDER} failed (${err.message}) → fallback groq`);
      try {
        const text = await groqSingle(system, user, maxTokens);
        console.log(`[AI Engine ✓] callAI fallback groq | ${Date.now() - t0}ms`);
        return text;
      } catch (fe) {
        console.error(`[AI Engine ✗] groq fallback failed: ${fe.message}`);
        throw new Error('AI tạm thời không khả dụng. Vui lòng thử lại sau.');
      }
    }
    throw err;
  }
}

async function callAIChat(system, messages, maxTokens = 1200) {
  const t0 = Date.now();
  try {
    let text;
    if      (AI_PROVIDER === 'gemini')    text = await geminiChat(system, messages, maxTokens);
    else if (AI_PROVIDER === 'groq')      text = await groqChat(system, messages, maxTokens);
    else if (AI_PROVIDER === 'anthropic') {
      const key = getKey('anthropic');
      if (!key) { const e = new Error('ANTHROPIC_API_KEY chưa cấu hình'); e.statusCode = 503; throw e; }
      const res = await withTimeout(fetch(PROVIDERS.anthropic.url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: PRIMARY.model, max_tokens: maxTokens, system, messages }) }), AI_TIMEOUT_MS, 'Anthropic');
      if (!res.ok) { const d = await res.json().catch(() => ({})); throw new Error(d.error?.message || `Anthropic error ${res.status}`); }
      const data = await res.json();
      text = data.content?.[0]?.text || '';
    }
    console.log(`[AI Engine ✓] callAIChat | ${AI_PROVIDER} | ${Date.now() - t0}ms`);
    return text || 'Xin lỗi, tôi không thể trả lời lúc này.';
  } catch (err) {
    if (FALLBACK && (err.isRateLimit || err.isTimeout)) {
      console.warn(`[AI Engine ⚠] ${AI_PROVIDER} failed (${err.message}) → fallback groq`);
      try {
        const text = await groqChat(system, messages, maxTokens);
        console.log(`[AI Engine ✓] callAIChat fallback groq | ${Date.now() - t0}ms`);
        return text || 'Xin lỗi, tôi không thể trả lời lúc này.';
      } catch (fe) {
        console.error(`[AI Engine ✗] groq fallback failed: ${fe.message}`);
        return 'AI tạm thời quá tải. Vui lòng thử lại sau vài giây.';
      }
    }
    if (err.isTimeout) return 'AI phản hồi quá lâu. Vui lòng thử lại.';
    console.error(`[AI Engine ✗] callAIChat unhandled error: ${err.message}`);
    return 'AI đang bận, vui lòng thử lại sau vài giây.';
  }
}

// ═══════════════════════════════════════════════════════════
//  buildCompanyContext
// ═══════════════════════════════════════════════════════════
async function buildCompanyContext(companyId) {
  const [
    company, fins, hrs, ops, strats, latestBhi,
    activeAlerts, openActions, activeKpis, latestForecasts, openAnomalies,
  ] = await Promise.all([
    Company.findById(companyId).lean(),
    FinanceMetric .find({ company_id: companyId }).sort({ period:  1 }).limit(12).lean(),
    HrMetric      .find({ company_id: companyId }).sort({ period:  1 }).limit(12).lean(),
    OpsMetric     .find({ company_id: companyId }).sort({ period:  1 }).limit(12).lean(),
    StrategyMetric.find({ company_id: companyId }).sort({ period:  1 }).limit(6 ).lean(),
    HealthScore.findOne({ company_id: companyId }).sort({ computed_at: -1 }).lean(),
    Alert.find({ company_id: companyId, status: 'active', severity: { $in: ['critical', 'warning'] } }).sort({ severity: 1, createdAt: -1 }).limit(10).lean(),
    Action.find({ company_id: companyId, status: { $in: ['open', 'in_progress'] } }).sort({ priority: 1, due_date: 1 }).limit(10).lean(),
    KpiFramework.find({ company_id: companyId, status: 'active' }).sort({ createdAt: -1 }).limit(6).lean(),
    Forecast.find({ company_id: companyId }).sort({ generated_at: -1 }).limit(8).lean(),
    DataAnomaly.find({ company_id: companyId, status: 'open' }).sort({ severity: 1, createdAt: -1 }).limit(8).lean(),
  ]);

  const companyInfo    = company ? `Công ty: ${company.name} | Ngành: ${company.industry} | Headcount: ${company.headcount} người | BHI weights: Tài chính ${company.bhi_weights?.finance||40}%, Nhân sự ${company.bhi_weights?.hr||30}%, Vận hành ${company.bhi_weights?.operations||20}%, Chiến lược ${company.bhi_weights?.strategy||10}%` : 'Chưa có thông tin công ty';
  const finSummary     = fins.map(f    => `${f.period}: DT ${(f.revenue/1e9).toFixed(2)}B VND | Chi phí ${(f.expenses/1e9).toFixed(2)}B | Margin ${f.profit_margin?.toFixed(1)}% | Cash runway ${f.cash_runway}th | Tăng trưởng DT ${f.revenue_growth?.toFixed(1)}% | CAC ${(f.cac/1e6).toFixed(1)}M | LTV ${(f.ltv/1e6).toFixed(1)}M`).join('\n');
  const hrSummary      = hrs.map(h     => `${h.period}: ${h.employee_count} NV | Churn ${h.churn_rate?.toFixed(1)}% | Tuyển mới ${h.hiring_rate?.toFixed(1)}% | Satisfaction ${h.satisfaction_score}/100 | Lương TB ${(h.avg_salary/1e6).toFixed(1)}M`).join('\n');
  const opsSummary     = ops.map(o     => `${o.period}: CSAT ${o.customer_satisfaction}/100 | NPS ${o.nps_score} | Giao đúng hạn ${o.on_time_delivery_rate?.toFixed(1)}% | Hoàn thành dự án ${o.project_completion_rate?.toFixed(1)}% | Hiệu suất ${o.operational_efficiency?.toFixed(1)}%`).join('\n');
  const stratSummary   = strats.map(s  => `${s.period}: Tăng trưởng thị trường ${s.market_growth?.toFixed(1)}% | KPI hoàn thành ${s.kpi_completion?.toFixed(0)}% | OKR tiến độ ${s.okr_progress?.toFixed(0)}% | Product score ${s.product_score?.toFixed(0)} | Competitive index ${s.competitive_index?.toFixed(0)}`).join('\n');
  const bhiSummary     = latestBhi ? `BHI tổng: ${latestBhi.total_score}/100 (${latestBhi.category}) | Tài chính: ${latestBhi.finance_score} | Nhân sự: ${latestBhi.hr_score} | Vận hành: ${latestBhi.ops_score} | Chiến lược: ${latestBhi.strategy_score}` : 'Chưa có BHI score';
  const alertSummary   = activeAlerts.length  ? activeAlerts.map(a  => `[${a.severity.toUpperCase()}][${a.type}] ${a.title}: ${a.message||''} | Đề xuất: ${a.recommended_action||'N/A'}`).join('\n') : 'Không có cảnh báo active';
  const actionSummary  = openActions.length   ? openActions.map(a   => `[${a.priority.toUpperCase()}][${a.status}] ${a.title} | Phụ trách: ${a.owner_name||'N/A'} | Deadline: ${a.due_date?new Date(a.due_date).toISOString().slice(0,10):'N/A'} | Tiến độ: ${a.progress}%`).join('\n') : 'Không có action đang mở';
  const kpiSummary     = activeKpis.length    ? activeKpis.map(k    => `[${k.category.toUpperCase()}] ${k.title} — ${k.overall_progress?.toFixed(0)}% | Kỳ: ${k.period}\n${(k.key_results||[]).map(kr=>`  • ${kr.title}: ${kr.current}/${kr.target} ${kr.unit} (${kr.progress?.toFixed(0)}% - ${kr.status})`).join('\n')}`).join('\n\n') : 'Không có KPI framework active';
  const forecastSummary = latestForecasts.length ? latestForecasts.map(f => `[FORECAST][${f.dimension}][${f.metric}] ${(f.predictions||[]).slice(0,3).map(p=>`${p.period}: ${p.value?.toFixed(1)}`).join(' | ')}`).join('\n') : 'Chưa có forecast';
  const anomalySummary = openAnomalies.length  ? openAnomalies.map(a  => `[${a.severity.toUpperCase()}][${a.metric_type}][${a.field}] Kỳ ${a.period}: giá trị ${a.value} — ${a.description||''}`).join('\n') : 'Không có data anomaly';

  console.log(`[AI Engine] buildCompanyContext | fins=${fins.length} hrs=${hrs.length} ops=${ops.length} strats=${strats.length} alerts=${activeAlerts.length} actions=${openActions.length} kpis=${activeKpis.length} forecasts=${latestForecasts.length} anomalies=${openAnomalies.length}`);

  return { fins, hrs, ops, strats, latestBhi, activeAlerts, openActions, activeKpis, latestForecasts, openAnomalies, companyInfo, finSummary, hrSummary, opsSummary, stratSummary, bhiSummary, alertSummary, actionSummary, kpiSummary, forecastSummary, anomalySummary };
}

// ═══════════════════════════════════════════════════════════
//  generateAIInsights (cache 6h)
// ═══════════════════════════════════════════════════════════
async function generateAIInsights(companyId) {
  const k = `insights:${companyId}`;
  const hit = cacheGet(k);
  if (hit) { console.log('[AI Engine] generateAIInsights cache hit'); return hit; }

  return withDedup(k, async () => {
    const ctx = await buildCompanyContext(companyId);
    const system = `Bạn là chuyên gia phân tích kinh doanh cấp cao với 15 năm kinh nghiệm tư vấn cho các startup và doanh nghiệp SaaS tại Đông Nam Á. Phân tích CROSS-DIMENSION, dẫn số liệu thực, đề xuất hành động cụ thể, tiếng Việt, CHỈ JSON thuần.`;
    const user   = `Tạo 5 insights quan trọng nhất dựa trên dữ liệu:\n\n${ctx.companyInfo}\n\nBHI: ${ctx.bhiSummary}\n\nTài chính:\n${ctx.finSummary}\n\nNhân sự:\n${ctx.hrSummary}\n\nVận hành:\n${ctx.opsSummary}\n\nChiến lược:\n${ctx.stratSummary}\n\nCảnh báo:\n${ctx.alertSummary}\n\nActions:\n${ctx.actionSummary}\n\nKPI:\n${ctx.kpiSummary}\n\nForecast:\n${ctx.forecastSummary}\n\nAnomalies:\n${ctx.anomalySummary}\n\nTrả về JSON array (CHỈ JSON thuần):\n[{"category":"finance|hr|ops|strategy|overall","title":"...","body":"...","action":"...","trend":"positive|negative|neutral","confidence":75,"metrics":[{"label":"...","value":0,"unit":"..."}]}]`;

    const raw = await callAI(system, user, 2000);
    let insights = [];
    try { const m = raw.match(/\[[\s\S]*\]/); if (m) insights = JSON.parse(m[0]); } catch (parseErr) {
      console.warn('[AI Engine] generateAIInsights JSON parse failed:', parseErr.message);
    }
    // Return empty array instead of throwing — controller will fall back to DB insights
    if (!insights.length) {
      console.warn('[AI Engine] generateAIInsights: AI returned no parseable insights');
      return [];
    }

    await Insight.deleteMany({ company_id: companyId });
    const saved = await Insight.insertMany(insights.map(ins => ({
      company_id: companyId, category: ins.category || 'overall',
      title: ins.title, body: ins.body, action: ins.action,
      trend: ins.trend || 'neutral', confidence: ins.confidence || 75,
      data_points: (ins.metrics || []).map(m => ({ label: m.label, value: m.value, period: m.unit })),
      ai_generated: true, expires_at: new Date(Date.now() + 6 * 60 * 60 * 1000),
    })));

    cacheSet(k, saved, 6 * 60 * 60 * 1000);
    console.log(`[AI Engine] generateAIInsights | saved ${saved.length}`);
    return saved;
  });
}

// ═══════════════════════════════════════════════════════════
//  generateAIRootCause (cache 5min)
// ═══════════════════════════════════════════════════════════
async function generateAIRootCause(companyId, bhiData) {
  const k = `rootcause:${companyId}:${Math.round(bhiData.total_score)}`;
  const hit = cacheGet(k);
  if (hit) { console.log('[AI Engine] generateAIRootCause cache hit'); return hit; }

  return withDedup(k, async () => {
    const ctx = await buildCompanyContext(companyId);
    const lf = ctx.fins[ctx.fins.length - 1];
    const lh = ctx.hrs[ctx.hrs.length - 1];
    const lo = ctx.ops[ctx.ops.length - 1];
    const ls = ctx.strats[ctx.strats.length - 1];

    const system = `Bạn là CFO ảo kiêm chuyên gia phân tích sức khỏe doanh nghiệp. Tìm CHUỖI NHÂN QUẢ chính xác. Tiếng Việt. CHỈ JSON thuần.`;
    const user   = `BHI: ${bhiData.total_score}/100 | Finance:${bhiData.finance_score} HR:${bhiData.hr_score} Ops:${bhiData.ops_score} Strategy:${bhiData.strategy_score}\n\nFinance: DT ${(lf?.revenue/1e9)?.toFixed(2)}B | Margin ${lf?.profit_margin?.toFixed(1)}% | Cash ${lf?.cash_runway}th\nHR: ${lh?.employee_count} NV | Churn ${lh?.churn_rate?.toFixed(1)}% | Satisfaction ${lh?.satisfaction_score}/100\nOps: CSAT ${lo?.customer_satisfaction} | NPS ${lo?.nps_score} | Giao đúng hạn ${lo?.on_time_delivery_rate?.toFixed(1)}%\nStrategy: KPI ${ls?.kpi_completion?.toFixed(0)}% | OKR ${ls?.okr_progress?.toFixed(0)}%\n\nAlerts:\n${ctx.alertSummary}\n\nForecast:\n${ctx.forecastSummary}\n\nAnomalies:\n${ctx.anomalySummary}\n\nActions:\n${ctx.actionSummary}\n\nTrả về JSON: {"overall_assessment":"...","critical_chain":"A→B→C","root_causes":[{"dimension":"...","issue":"...","evidence":"...","impact":"...","urgency":"critical|high|medium","recommendation":"..."}],"quick_wins":["..."],"risk_if_ignored":"..."}`;

    const raw = await callAI(system, user, 1500);
    let result = null;
    try { const m = raw.match(/\{[\s\S]*\}/); if (m) result = JSON.parse(m[0]); } catch (parseErr) {
      console.warn('[AI Engine] generateAIRootCause JSON parse failed:', parseErr.message);
    }
    if (result) cacheSet(k, result, 5 * 60 * 1000);
    return result;
  });
}

// ═══════════════════════════════════════════════════════════
//  chatWithData (cache 60s per unique question)
// ═══════════════════════════════════════════════════════════
async function chatWithData(companyId, question, history = []) {
  const k = `chat:${companyId}:${question.trim().toLowerCase().slice(0, 80)}`;
  const hit = cacheGet(k);
  if (hit) { console.log('[AI Engine] chatWithData cache hit'); return hit; }

  return withDedup(k, async () => {
    console.log(`[AI Engine] chatWithData | provider=${AI_PROVIDER} | companyId=${companyId} | q="${question.slice(0, 80)}"`);
    const ctx = await buildCompanyContext(companyId);

    const system = `Bạn là BizHealth AI — trợ lý Business Intelligence của BizHealth OS.
Bạn có TOÀN BỘ dữ liệu dashboard. Trả lời dựa trên dữ liệu thực tế.

━━━ THÔNG TIN CÔNG TY ━━━
${ctx.companyInfo}

━━━ BHI ━━━
${ctx.bhiSummary}

━━━ TÀI CHÍNH (12 tháng) ━━━
${ctx.finSummary}

━━━ NHÂN SỰ (12 tháng) ━━━
${ctx.hrSummary}

━━━ VẬN HÀNH ━━━
${ctx.opsSummary}

━━━ CHIẾN LƯỢC ━━━
${ctx.stratSummary}

━━━ CẢNH BÁO ACTIVE ━━━
${ctx.alertSummary}

━━━ ACTIONS ĐANG MỞ ━━━
${ctx.actionSummary}

━━━ KPI & OKR ━━━
${ctx.kpiSummary}

━━━ FORECAST ━━━
${ctx.forecastSummary}

━━━ DATA ANOMALIES ━━━
${ctx.anomalySummary}

━━━ QUY TẮC ━━━
- Luôn trả lời tiếng Việt, chuyên nghiệp, có cấu trúc.
- Dẫn số liệu cụ thể — không trả lời chung chung.
- Không nói "cần thêm dữ liệu" nếu dữ liệu đã có ở trên.
- Đề xuất hành động cụ thể, ưu tiên quick wins.`;

    const messages = [
      ...history.slice(1).slice(-16).map(h => ({ role: h.role, content: h.content })),
      { role: 'user', content: question },
    ];

    const answer = await callAIChat(system, messages, 4000);
    cacheSet(k, answer, 60 * 1000);
    console.log(`[AI Engine ✓] chatWithData | len=${answer.length}`);
    return answer;
  });
}

module.exports = { generateAIInsights, generateAIRootCause, chatWithData, buildCompanyContext };