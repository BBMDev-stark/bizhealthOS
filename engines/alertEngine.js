/**
 * Alert Engine
 * Evaluates latest metrics against thresholds and auto-generates alerts.
 * Called after any metric update and from the daily cron job.
 */

const { Alert, Notification, Membership, FinanceMetric, HrMetric, OpsMetric, StrategyMetric } = require('../models');

const RULES = [
  // ── Finance ──────────────────────────────────────────
  {
    id: 'FINANCE_LOW_CASH_RUNWAY',
    type: 'finance',
    severity: 'critical',
    check: m => m.cash_runway != null && m.cash_runway < 6,
    title: m => `Cash Runway chỉ còn ${m.cash_runway?.toFixed(1)} tháng`,
    message: m => `Với burn rate hiện tại, công ty sẽ cạn tiền trong ${m.cash_runway?.toFixed(1)} tháng. Cần hành động ngay.`,
    action: 'Xem xét cắt giảm chi phí hoặc triển khai kế hoạch huy động vốn khẩn cấp.',
    threshold: 6,
    getMetricValue: m => m.cash_runway,
  },
  {
    id: 'FINANCE_LOW_PROFIT_MARGIN',
    type: 'finance',
    severity: 'warning',
    check: m => m.profit_margin != null && m.profit_margin < 10,
    title: m => `Biên lợi nhuận ${m.profit_margin?.toFixed(1)}% dưới ngưỡng an toàn`,
    message: m => `Profit margin ${m.profit_margin?.toFixed(1)}% thấp hơn mức khuyến nghị 10%. Cần rà soát cấu trúc chi phí.`,
    action: 'Phân tích các khoản chi phí lớn nhất và xác định cơ hội tối ưu hóa.',
    threshold: 10,
    getMetricValue: m => m.profit_margin,
  },
  {
    id: 'FINANCE_NEGATIVE_GROWTH',
    type: 'finance',
    severity: 'warning',
    check: m => m.revenue_growth != null && m.revenue_growth < 0,
    title: m => `Doanh thu giảm ${Math.abs(m.revenue_growth)?.toFixed(1)}% so với tháng trước`,
    message: m => `Doanh thu tháng này thấp hơn tháng trước ${Math.abs(m.revenue_growth)?.toFixed(1)}%. Cần điều tra nguyên nhân.`,
    action: 'Phân tích pipeline bán hàng và tỉ lệ churn khách hàng.',
    threshold: 0,
    getMetricValue: m => m.revenue_growth,
  },
  // ── HR ────────────────────────────────────────────────
  {
    id: 'HR_HIGH_CHURN',
    type: 'hr',
    severity: 'critical',
    check: m => m.churn_rate != null && m.churn_rate > 20,
    title: m => `Tỉ lệ nghỉ việc ${m.churn_rate?.toFixed(1)}% — vượt ngưỡng nguy hiểm`,
    message: m => `Employee churn ${m.churn_rate?.toFixed(1)}% trong kỳ này cao hơn mức khuyến nghị 20%. Ảnh hưởng nghiêm trọng đến năng lực.`,
    action: 'Tiến hành khảo sát exit interview và rà soát chính sách đãi ngộ.',
    threshold: 20,
    getMetricValue: m => m.churn_rate,
  },
  {
    id: 'HR_LOW_SATISFACTION',
    type: 'hr',
    severity: 'warning',
    check: m => m.satisfaction_score != null && m.satisfaction_score < 55,
    title: m => `Điểm hài lòng nhân viên ${m.satisfaction_score?.toFixed(0)}/100 thấp`,
    message: m => `Employee satisfaction ${m.satisfaction_score?.toFixed(0)}/100 dưới mức cần cải thiện. Có thể ảnh hưởng đến productivity.`,
    action: 'Tổ chức khảo sát nội bộ và session 1-on-1 với các team lead.',
    threshold: 55,
    getMetricValue: m => m.satisfaction_score,
  },
  // ── Operations ────────────────────────────────────────
  {
    id: 'OPS_LOW_DELIVERY',
    type: 'ops',
    severity: 'warning',
    check: m => m.on_time_delivery_rate != null && m.on_time_delivery_rate < 85,
    title: m => `Tỉ lệ giao đúng hạn ${m.on_time_delivery_rate?.toFixed(1)}% dưới chuẩn`,
    message: m => `Chỉ ${m.on_time_delivery_rate?.toFixed(1)}% đơn hàng/dự án giao đúng hạn. Ảnh hưởng trực tiếp đến hài lòng khách hàng.`,
    action: 'Review quy trình project management và xác định bottleneck chính.',
    threshold: 85,
    getMetricValue: m => m.on_time_delivery_rate,
  },
  {
    id: 'OPS_LOW_CSAT',
    type: 'ops',
    severity: 'warning',
    check: m => m.customer_satisfaction != null && m.customer_satisfaction < 65,
    title: m => `CSAT ${m.customer_satisfaction?.toFixed(0)}/100 — cần cải thiện gấp`,
    message: m => `Customer satisfaction score ${m.customer_satisfaction?.toFixed(0)}/100. Nguy cơ churn khách hàng tăng cao.`,
    action: 'Lập tức liên hệ top 10 khách hàng có điểm thấp nhất để thu thập feedback.',
    threshold: 65,
    getMetricValue: m => m.customer_satisfaction,
  },
  // ── Strategy ──────────────────────────────────────────
  {
    id: 'STRATEGY_LOW_KPI',
    type: 'strategy',
    severity: 'info',
    check: m => m.kpi_completion != null && m.kpi_completion < 60,
    title: m => `KPI completion ${m.kpi_completion?.toFixed(0)}% — dưới kế hoạch`,
    message: m => `Mới đạt ${m.kpi_completion?.toFixed(0)}% KPI đề ra. Cần đánh giá lại mục tiêu hoặc tăng tốc execution.`,
    action: 'Tổ chức họp OKR review và điều chỉnh resource allocation.',
    threshold: 60,
    getMetricValue: m => m.kpi_completion,
  },
];

/**
 * Evaluate all rules against the latest metrics for a company.
 * Creates new alerts, skips if identical active alert exists.
 */
async function runAlertEngine(companyId) {
  const generated = [];

  for (const rule of RULES) {
    // Fetch the latest relevant metric
    let metric = null;
    try {
      if (rule.type === 'finance') {
        metric = await FinanceMetric.findOne({ company_id: companyId }).sort({ period: -1 });
      } else if (rule.type === 'hr') {
        metric = await HrMetric.findOne({ company_id: companyId }).sort({ period: -1 });
      } else if (rule.type === 'ops') {
        metric = await OpsMetric.findOne({ company_id: companyId }).sort({ period: -1 });
      } else if (rule.type === 'strategy') {
        metric = await StrategyMetric.findOne({ company_id: companyId }).sort({ period: -1 });
      }
    } catch (_) { continue; }

    if (!metric || !rule.check(metric)) continue;

    // Skip if same active alert already exists within 7 days
    const recent = await Alert.findOne({
      company_id: companyId,
      type: rule.type,
      status: 'active',
      title: rule.title(metric),
      createdAt: { $gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) },
    });
    if (recent) continue;

    const alert = await Alert.create({
      company_id:         companyId,
      type:               rule.type,
      severity:           rule.severity,
      title:              rule.title(metric),
      message:            rule.message(metric),
      recommended_action: rule.action,
      metric_value:       rule.getMetricValue(metric),
      threshold_value:    rule.threshold,
      auto_generated:     true,
    });

    generated.push(alert);

    // Notify all admin/manager users of this company
    await notifyCompanyUsers(companyId, alert);
  }

  return generated;
}

async function notifyCompanyUsers(companyId, alert) {
  const memberships = await Membership.find({ company_id: companyId, role: { $in: ['Admin','Manager'] } });
  const notifications = memberships.map(m => ({
    user_id:    m.user_id,
    company_id: companyId,
    type:       'alert',
    title:      alert.title,
    body:       alert.message,
    link:       `/alerts`,
    ref_id:     alert._id,
  }));
  if (notifications.length > 0) {
    await Notification.insertMany(notifications);
  }
}

module.exports = { runAlertEngine };
