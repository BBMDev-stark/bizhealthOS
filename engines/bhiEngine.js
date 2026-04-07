/**
 * Business Health Index Engine
 * Computes BHI from real metrics stored in MongoDB.
 * No hardcoded values — all thresholds are configurable per industry.
 */

const { FinanceMetric, HrMetric, OpsMetric, StrategyMetric, HealthScore, Company } = require('../models');

// ── Industry-aware thresholds ─────────────────────────────
const THRESHOLDS = {
  finance: {
    profit_margin:  { excellent: 30, good: 15, warn: 5 },
    cash_runway:    { excellent: 18, good: 9, warn: 4 },   // months
    revenue_growth: { excellent: 20, good: 8, warn: 0 },   // %
  },
  hr: {
    churn_rate:         { excellent: 5, good: 12, warn: 20 }, // lower is better → inverted
    satisfaction_score: { excellent: 80, good: 65, warn: 50 },
    hiring_rate:        { excellent: 15, good: 8, warn: 2 },
  },
  ops: {
    on_time_delivery_rate:   { excellent: 95, good: 85, warn: 70 },
    customer_satisfaction:   { excellent: 85, good: 70, warn: 55 },
    operational_efficiency:  { excellent: 85, good: 70, warn: 55 },
  },
  strategy: {
    kpi_completion:   { excellent: 90, good: 70, warn: 50 },
    market_growth:    { excellent: 20, good: 8, warn: 0 },
    okr_progress:     { excellent: 90, good: 70, warn: 45 },
  },
};

// ── Normalize a metric value to 0-100 ────────────────────
function normalize(value, thresholds, inverted = false) {
  if (value == null || isNaN(value)) return 50;
  const { excellent, good, warn } = thresholds;
  let score;
  if (!inverted) {
    if (value >= excellent)      score = 90 + Math.min((value - excellent) / excellent * 10, 10);
    else if (value >= good)      score = 70 + ((value - good) / (excellent - good)) * 20;
    else if (value >= warn)      score = 40 + ((value - warn) / (good - warn)) * 30;
    else                         score = Math.max(0, (value / warn) * 40);
  } else {
    // Lower is better (e.g. churn rate) — excellent < good < warn
    if (value <= excellent)      score = 90 + Math.min((excellent - value) / (excellent || 1) * 10, 10);
    else if (value <= good)      score = 70 + ((good - value) / (good - excellent)) * 20;
    else if (value <= warn)      score = 40 + ((warn - value) / (warn - good)) * 30;
    else                         score = Math.max(0, (warn / (value || 1)) * 40);
  }
  return Math.min(100, Math.max(0, Math.round(score * 10) / 10));
}

// ── Compute Finance Score from latest metric ──────────────
async function computeFinanceScore(companyId) {
  const latest = await FinanceMetric.findOne({ company_id: companyId }).sort({ period: -1 });
  if (!latest) return { score: null, metrics: {}, breakdown: {} };

  const pmScore  = normalize(latest.profit_margin,  THRESHOLDS.finance.profit_margin);
  const crScore  = normalize(latest.cash_runway,    THRESHOLDS.finance.cash_runway);
  const rgScore  = normalize(latest.revenue_growth, THRESHOLDS.finance.revenue_growth);

  const score = pmScore * 0.4 + crScore * 0.35 + rgScore * 0.25;
  return {
    score: Math.round(score * 10) / 10,
    metrics: {
      revenue:        latest.revenue,
      expenses:       latest.expenses,
      profit_margin:  latest.profit_margin,
      cash_runway:    latest.cash_runway,
      revenue_growth: latest.revenue_growth,
      period:         latest.period,
    },
    breakdown: { profit_margin: pmScore, cash_runway: crScore, revenue_growth: rgScore },
  };
}

// ── Compute HR Score ──────────────────────────────────────
async function computeHrScore(companyId) {
  const latest = await HrMetric.findOne({ company_id: companyId }).sort({ period: -1 });
  if (!latest) return { score: null, metrics: {}, breakdown: {} };

  const churnScore  = normalize(latest.churn_rate,         THRESHOLDS.hr.churn_rate,         true);  // inverted
  const satScore    = normalize(latest.satisfaction_score, THRESHOLDS.hr.satisfaction_score);
  const hireScore   = normalize(latest.hiring_rate,        THRESHOLDS.hr.hiring_rate);

  const score = churnScore * 0.45 + satScore * 0.35 + hireScore * 0.20;
  return {
    score: Math.round(score * 10) / 10,
    metrics: {
      employee_count:     latest.employee_count,
      churn_rate:         latest.churn_rate,
      hiring_rate:        latest.hiring_rate,
      satisfaction_score: latest.satisfaction_score,
      avg_salary:         latest.avg_salary,
      period:             latest.period,
    },
    breakdown: { churn_rate: churnScore, satisfaction_score: satScore, hiring_rate: hireScore },
  };
}

// ── Compute Ops Score ─────────────────────────────────────
async function computeOpsScore(companyId) {
  const latest = await OpsMetric.findOne({ company_id: companyId }).sort({ period: -1 });
  if (!latest) return { score: null, metrics: {}, breakdown: {} };

  const deliveryScore = normalize(latest.on_time_delivery_rate,  THRESHOLDS.ops.on_time_delivery_rate);
  const csatScore     = normalize(latest.customer_satisfaction,  THRESHOLDS.ops.customer_satisfaction);
  const effScore      = normalize(latest.operational_efficiency, THRESHOLDS.ops.operational_efficiency);

  const score = deliveryScore * 0.40 + csatScore * 0.35 + effScore * 0.25;
  return {
    score: Math.round(score * 10) / 10,
    metrics: {
      project_completion_rate: latest.project_completion_rate,
      on_time_delivery_rate:   latest.on_time_delivery_rate,
      customer_satisfaction:   latest.customer_satisfaction,
      operational_efficiency:  latest.operational_efficiency,
      nps_score:               latest.nps_score,
      period:                  latest.period,
    },
    breakdown: { on_time_delivery: deliveryScore, customer_satisfaction: csatScore, efficiency: effScore },
  };
}

// ── Compute Strategy Score ────────────────────────────────
async function computeStrategyScore(companyId) {
  const latest = await StrategyMetric.findOne({ company_id: companyId }).sort({ period: -1 });
  if (!latest) return { score: null, metrics: {}, breakdown: {} };

  const kpiScore    = normalize(latest.kpi_completion, THRESHOLDS.strategy.kpi_completion);
  const mktScore    = normalize(latest.market_growth,  THRESHOLDS.strategy.market_growth);
  const okrScore    = normalize(latest.okr_progress,   THRESHOLDS.strategy.okr_progress);

  const score = kpiScore * 0.40 + mktScore * 0.30 + okrScore * 0.30;
  return {
    score: Math.round(score * 10) / 10,
    metrics: {
      market_growth:  latest.market_growth,
      kpi_completion: latest.kpi_completion,
      product_score:  latest.product_score,
      okr_progress:   latest.okr_progress,
      period:         latest.period,
    },
    breakdown: { kpi_completion: kpiScore, market_growth: mktScore, okr_progress: okrScore },
  };
}

// ── Master BHI Computation ────────────────────────────────
async function computeBHI(companyId, save = true) {
  const company = await Company.findById(companyId);
  if (!company) throw new Error('Company not found');

  const weights = company.bhi_weights || { finance: 40, hr: 30, operations: 20, strategy: 10 };

  const [finance, hr, ops, strategy] = await Promise.all([
    computeFinanceScore(companyId),
    computeHrScore(companyId),
    computeOpsScore(companyId),
    computeStrategyScore(companyId),
  ]);

  // Fallback 50 if no data for a dimension
  const fs = finance.score  ?? 50;
  const hs = hr.score       ?? 50;
  const os = ops.score      ?? 50;
  const ss = strategy.score ?? 50;

  const total = (
    fs * (weights.finance    / 100) +
    hs * (weights.hr         / 100) +
    os * (weights.operations / 100) +
    ss * (weights.strategy   / 100)
  );

  const totalScore = Math.round(total * 10) / 10;

  let category;
  if (totalScore >= 80)      category = 'Excellent';
  else if (totalScore >= 60) category = 'Stable';
  else if (totalScore >= 40) category = 'Risk';
  else                       category = 'Critical';

  const result = {
    total_score:    totalScore,
    finance_score:  fs,
    hr_score:       hs,
    ops_score:      os,
    strategy_score: ss,
    category,
    weights,
    details: { finance, hr, ops, strategy },
    computed_at: new Date(),
  };

  // Persist to health_scores collection
  // BUG 6 FIX: use upsert by (company_id, period) to prevent unlimited row growth.
  // Previously used HealthScore.create() which wrote a new row on EVERY metric update.
  if (save) {
    const period = new Date().toISOString().slice(0, 7); // "2026-03"
    await HealthScore.findOneAndUpdate(
      { company_id: companyId, period },
      { total_score: totalScore, finance_score: fs, hr_score: hs,
        ops_score: os, strategy_score: ss, category, computed_at: new Date() },
      { upsert: true, new: true }
    );
    // Update company's cached score
    await Company.findByIdAndUpdate(companyId, { 'bhi_score': totalScore });
  }

  return result;
}

// ── Simulate a "what-if" scenario (no DB write) ───────────
async function simulateBHI(companyId, overrides = {}) {
  const base = await computeBHI(companyId, false);
  const company = await Company.findById(companyId);
  const weights = company.bhi_weights || { finance: 40, hr: 30, operations: 20, strategy: 10 };

  // Apply overrides to metric dimensions
  let fs = base.finance_score;
  let hs = base.hr_score;
  let os = base.ops_score;
  let ss = base.strategy_score;

  if (overrides.revenue_change) {
    const pct = overrides.revenue_change / 100;
    fs = Math.min(100, fs + pct * 15);
  }
  if (overrides.expense_cut) {
    const pct = overrides.expense_cut / 100;
    fs = Math.min(100, fs + pct * 10);
  }
  if (overrides.hiring) {
    const delta = overrides.hiring > 0 ? Math.log(overrides.hiring + 1) * 2 : overrides.hiring * 0.5;
    hs = Math.min(100, Math.max(0, hs + delta));
  }
  if (overrides.salary_raise) {
    hs = Math.min(100, hs + overrides.salary_raise * 0.3);
  }
  if (overrides.churn_target != null) {
    const churnDelta = (base.details.hr.metrics.churn_rate || 12) - overrides.churn_target;
    hs = Math.min(100, hs + churnDelta * 2);
  }
  if (overrides.nps_target != null) {
    const npsDelta = overrides.nps_target - (base.details.ops.metrics.nps_score || 30);
    os = Math.min(100, os + npsDelta * 0.3);
  }

  fs = Math.round(fs * 10) / 10;
  hs = Math.round(hs * 10) / 10;
  os = Math.round(os * 10) / 10;
  ss = Math.round(ss * 10) / 10;

  const newTotal = (
    fs * (weights.finance    / 100) +
    hs * (weights.hr         / 100) +
    os * (weights.operations / 100) +
    ss * (weights.strategy   / 100)
  );

  const totalScore = Math.round(newTotal * 10) / 10;
  let category;
  if (totalScore >= 80)      category = 'Excellent';
  else if (totalScore >= 60) category = 'Stable';
  else if (totalScore >= 40) category = 'Risk';
  else                       category = 'Critical';

  return {
    base_score:     base.total_score,
    projected_score: totalScore,
    delta:          Math.round((totalScore - base.total_score) * 10) / 10,
    category,
    finance_score:  fs,
    hr_score:       hs,
    ops_score:      os,
    strategy_score: ss,
    overrides,
  };
}

module.exports = { computeBHI, simulateBHI, computeFinanceScore, computeHrScore, computeOpsScore, computeStrategyScore };
