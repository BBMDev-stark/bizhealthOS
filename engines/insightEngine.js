/**
 * Insight Engine
 * Detects multi-period trends and generates actionable insights.
 * Uses statistical trend analysis — no external AI API required.
 */

const { FinanceMetric, HrMetric, OpsMetric, HealthScore, Insight } = require('../models');

// ── Linear regression slope (positive = uptrend) ─────────
function slope(values) {
  const n = values.length;
  if (n < 2) return 0;
  const xMean = (n - 1) / 2;
  const yMean = values.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  values.forEach((y, x) => {
    num += (x - xMean) * (y - yMean);
    den += (x - xMean) ** 2;
  });
  return den === 0 ? 0 : num / den;
}

// ── Detect trend direction ────────────────────────────────
function trendDir(sl, threshold = 0.5) {
  if (sl > threshold)  return 'positive';
  if (sl < -threshold) return 'negative';
  return 'neutral';
}

async function generateInsights(companyId) {
  const insights = [];
  const periods = 4; // look at last 4 periods

  // ── Finance trends ───────────────────────────────────
  const finMetrics = await FinanceMetric.find({ company_id: companyId })
    .sort({ period: -1 }).limit(periods).lean();
  if (finMetrics.length >= 3) {
    const rev = finMetrics.map(m => m.revenue).reverse();
    const margin = finMetrics.map(m => m.profit_margin).reverse();
    const revSlope = slope(rev);
    const marginSlope = slope(margin);

    if (trendDir(revSlope / (rev[0] || 1) * 1000) === 'negative') {
      insights.push({
        category: 'finance',
        title: 'Doanh thu đang giảm dần trong ' + finMetrics.length + ' kỳ liên tiếp',
        body: `Doanh thu có xu hướng giảm trong ${finMetrics.length} kỳ vừa qua. Đây là tín hiệu cần xem xét pipeline bán hàng và customer retention.`,
        trend: 'negative',
        confidence: 78,
        data_points: rev.map((v, i) => ({ label: finMetrics[finMetrics.length - 1 - i]?.period || `T-${i}`, value: v, period: finMetrics[finMetrics.length - 1 - i]?.period })).reverse(),
      });
    } else if (trendDir(revSlope / (rev[0] || 1) * 1000) === 'positive') {
      insights.push({
        category: 'finance',
        title: `Doanh thu tăng trưởng tích cực +${((revSlope / (rev[0] || 1)) * 100).toFixed(1)}% trend`,
        body: `Doanh thu có xu hướng tăng ổn định trong ${finMetrics.length} kỳ. Đây là tín hiệu tốt — hãy đảm bảo operations scale kịp tốc độ tăng trưởng.`,
        trend: 'positive',
        confidence: 82,
        data_points: rev.map((v, i) => ({ label: `T-${i}`, value: v })).reverse(),
      });
    }

    if (trendDir(marginSlope) === 'negative' && margin[margin.length - 1] < 15) {
      insights.push({
        category: 'finance',
        title: 'Biên lợi nhuận đang thu hẹp liên tục',
        body: `Profit margin đã giảm từ ${margin[0]?.toFixed(1)}% xuống ${margin[margin.length - 1]?.toFixed(1)}% trong ${finMetrics.length} kỳ. Chi phí đang tăng nhanh hơn doanh thu.`,
        trend: 'negative',
        confidence: 85,
        data_points: margin.map((v, i) => ({ label: `T-${i}`, value: v, period: finMetrics[finMetrics.length - 1 - i]?.period })).reverse(),
      });
    }
  }

  // ── HR trends ────────────────────────────────────────
  const hrMetrics = await HrMetric.find({ company_id: companyId })
    .sort({ period: -1 }).limit(periods).lean();
  if (hrMetrics.length >= 3) {
    const churn = hrMetrics.map(m => m.churn_rate).reverse();
    const sat   = hrMetrics.map(m => m.satisfaction_score).reverse();
    const churnSlope = slope(churn);
    const satSlope   = slope(sat);

    if (churnSlope > 0.5) {
      insights.push({
        category: 'hr',
        title: `Tỉ lệ nghỉ việc tăng ${finMetrics.length} kỳ liên tiếp`,
        body: `Churn rate tăng từ ${churn[0]?.toFixed(1)}% lên ${churn[churn.length - 1]?.toFixed(1)}%. Nếu xu hướng này tiếp tục, sẽ ảnh hưởng nghiêm trọng đến năng lực đội ngũ và chi phí tuyển dụng.`,
        trend: 'negative',
        confidence: 80,
        data_points: churn.map((v, i) => ({ label: `T-${i}`, value: v })).reverse(),
      });
    }

    if (satSlope < -1) {
      insights.push({
        category: 'hr',
        title: 'Điểm hài lòng nhân viên đang suy giảm',
        body: `Employee satisfaction giảm ${Math.abs(satSlope).toFixed(1)} điểm mỗi kỳ. Nguy cơ tăng churn trong các kỳ tới.`,
        trend: 'negative',
        confidence: 72,
        data_points: sat.map((v, i) => ({ label: `T-${i}`, value: v })).reverse(),
      });
    }
  }

  // ── BHI trend ────────────────────────────────────────
  const bhiHistory = await HealthScore.find({ company_id: companyId })
    .sort({ computed_at: -1 }).limit(5).lean();
  if (bhiHistory.length >= 3) {
    const scores = bhiHistory.map(h => h.total_score).reverse();
    const bhiSlope = slope(scores);
    if (trendDir(bhiSlope) === 'positive') {
      insights.push({
        category: 'overall',
        title: 'Business Health Index đang cải thiện tích cực',
        body: `BHI tăng từ ${scores[0]?.toFixed(1)} lên ${scores[scores.length - 1]?.toFixed(1)} trong ${bhiHistory.length} kỳ vừa qua. Tiếp tục duy trì đà tăng trưởng này.`,
        trend: 'positive',
        confidence: 90,
        data_points: scores.map((v, i) => ({ label: `T-${i}`, value: v })).reverse(),
      });
    } else if (trendDir(bhiSlope) === 'negative') {
      insights.push({
        category: 'overall',
        title: 'Business Health Index đang có xu hướng giảm',
        body: `BHI giảm từ ${scores[0]?.toFixed(1)} xuống ${scores[scores.length - 1]?.toFixed(1)} trong ${bhiHistory.length} kỳ. Cần review tất cả các module để xác định nguyên nhân.`,
        trend: 'negative',
        confidence: 88,
        data_points: scores.map((v, i) => ({ label: `T-${i}`, value: v })).reverse(),
      });
    }
  }

  // Persist new insights (delete old ones first to avoid duplicates)
  if (insights.length > 0) {
    await Insight.deleteMany({ company_id: companyId, createdAt: { $lt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) } });
    const docs = insights.map(i => ({ ...i, company_id: companyId }));
    await Insight.insertMany(docs);
  }

  return insights;
}

module.exports = { generateInsights };
