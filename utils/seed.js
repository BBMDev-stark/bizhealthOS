/**
 * Seed Script — BizHealth OS v6
 * Full data: Companies, Users, Metrics (12 periods),
 * Actions, KPIs, Alerts, Insights, Forecasts, Benchmarks, AuditLog
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const mongoose = require('mongoose');
const connectDB = require('../lib/db');
const {
  User, Company, Membership, FinanceMetric, HrMetric, OpsMetric, StrategyMetric,
  HealthScore, Alert, Insight, Notification, Benchmark,
  DataImport, DataAnomaly, Action, KpiFramework, Forecast, AuditLog,
} = require('../models');
const { computeBHI }       = require('../engines/bhiEngine');
const { generateInsights } = require('../engines/insightEngine');
const { generateForecasts } = require('../engines/forecastEngine');
const { runAlertEngine }   = require('../engines/alertEngine');

async function seed() {
  await connectDB();
  console.log('\n🌱 Seeding BizHealth OS v6...\n');

  // Clear all
  await Promise.all([
    User, Company, Membership, FinanceMetric, HrMetric, OpsMetric,
    StrategyMetric, HealthScore, Alert, Insight, Notification,
    DataImport, DataAnomaly, Action, KpiFramework, Forecast, AuditLog,
  ].map(M => M.deleteMany({})));
  console.log('🗑️  Cleared existing data');

  // ── Companies ────────────────────────────────────────────
  const companies = await Company.insertMany([
    {
      name: 'TechVenture JSC', industry: 'SaaS', logo: 'TV', color: '#1a56db',
      headcount: 183, annual_revenue: 52000000000,
      departments: ['Engineering','Product','Sales','Marketing','Design','HR','Finance'],
      bhi_weights: { finance: 40, hr: 30, operations: 20, strategy: 10 },
    },
    {
      name: 'GreenGrow Corp', industry: 'AgriTech', logo: 'GG', color: '#0a8a5c',
      headcount: 97, annual_revenue: 28000000000,
      departments: ['Engineering','Sales','Operations','HR'],
      bhi_weights: { finance: 35, hr: 35, operations: 20, strategy: 10 },
    },
  ]);
  const C = companies[0];
  console.log(`✅ Companies: ${companies.length}`);

  // ── Users ────────────────────────────────────────────────
  const userData = [
    { email: 'ceo@techventure.vn',   password: 'Admin@2025', name: 'Nguyen Van An',   role: 'Admin',   company_id: C._id, department: 'Executive' },
    { email: 'cfo@techventure.vn',   password: 'Admin@2025', name: 'Tran Le Binh',    role: 'Manager', company_id: C._id, department: 'Finance' },
    { email: 'hr@techventure.vn',    password: 'Admin@2025', name: 'Le Minh Chau',    role: 'Analyst', company_id: C._id, department: 'HR' },
    { email: 'ops@techventure.vn',   password: 'Admin@2025', name: 'Pham Duc Dung',   role: 'Viewer',  company_id: C._id, department: 'Operations' },
    { email: 'dev@techventure.vn',   password: 'Admin@2025', name: 'Hoang Thi Mai',   role: 'Manager', company_id: C._id, department: 'Engineering' },
  ];
  const users = [];
  for (const u of userData) {
    const created = await User.create(u);
    users.push(created);
  }
  const [admin, cfo, hrUser, opsUser, dev] = users;
  await Membership.insertMany(users.map(u => ({ user_id: u._id, company_id: C._id, role: u.role })));
  console.log(`✅ Users: ${users.length}`);

  // ── Finance Metrics (12 months) ──────────────────────────
  const finData = [
    { period:'2024-04', revenue:2800000000, expenses:2600000000, cash_runway:5.2, revenue_growth:-1.2, cac:1200000, ltv:18000000 },
    { period:'2024-05', revenue:3100000000, expenses:2750000000, cash_runway:5.8, revenue_growth:10.7, cac:1180000, ltv:18500000 },
    { period:'2024-06', revenue:3200000000, expenses:2800000000, cash_runway:6.4, revenue_growth: 3.2, cac:1150000, ltv:19000000 },
    { period:'2024-07', revenue:3500000000, expenses:2900000000, cash_runway:7.1, revenue_growth: 9.4, cac:1100000, ltv:19800000 },
    { period:'2024-08', revenue:3400000000, expenses:2950000000, cash_runway:7.0, revenue_growth:-2.9, cac:1120000, ltv:19500000 },
    { period:'2024-09', revenue:3800000000, expenses:3100000000, cash_runway:7.8, revenue_growth:11.8, cac:1080000, ltv:20200000 },
    { period:'2024-10', revenue:4000000000, expenses:3200000000, cash_runway:8.2, revenue_growth: 5.3, cac:1050000, ltv:21000000 },
    { period:'2024-11', revenue:4200000000, expenses:3350000000, cash_runway:8.6, revenue_growth: 5.0, cac:1020000, ltv:21500000 },
    { period:'2024-12', revenue:4800000000, expenses:3600000000, cash_runway:9.1, revenue_growth:14.3, cac: 980000, ltv:22000000 },
    { period:'2025-01', revenue:4400000000, expenses:3500000000, cash_runway:8.8, revenue_growth:-8.3, cac:1000000, ltv:22500000 },
    { period:'2025-02', revenue:4600000000, expenses:3550000000, cash_runway:9.0, revenue_growth: 4.5, cac: 990000, ltv:23000000 },
    { period:'2025-03', revenue:5000000000, expenses:3750000000, cash_runway:9.3, revenue_growth: 8.7, cac: 960000, ltv:24000000 },
  ];
  await FinanceMetric.insertMany(finData.map(d => ({ ...d, company_id: C._id, source:'manual', recorded_by: admin._id })));
  console.log(`✅ Finance metrics: ${finData.length}`);

  // ── HR Metrics ────────────────────────────────────────────
  const hrData = [
    { period:'2024-04', employee_count:145, churn_rate:22.0, hiring_rate:8.0,  satisfaction_score:62, avg_salary:22000000 },
    { period:'2024-05', employee_count:150, churn_rate:19.5, hiring_rate:9.5,  satisfaction_score:63, avg_salary:22500000 },
    { period:'2024-06', employee_count:153, churn_rate:18.2, hiring_rate:8.8,  satisfaction_score:64, avg_salary:23000000 },
    { period:'2024-07', employee_count:158, churn_rate:16.8, hiring_rate:10.0, satisfaction_score:66, avg_salary:23200000 },
    { period:'2024-08', employee_count:161, churn_rate:15.5, hiring_rate:9.2,  satisfaction_score:67, avg_salary:23500000 },
    { period:'2024-09', employee_count:165, churn_rate:14.0, hiring_rate:10.5, satisfaction_score:69, avg_salary:23800000 },
    { period:'2024-10', employee_count:169, churn_rate:13.2, hiring_rate:9.8,  satisfaction_score:70, avg_salary:24000000 },
    { period:'2024-11', employee_count:172, churn_rate:12.5, hiring_rate:9.0,  satisfaction_score:72, avg_salary:24300000 },
    { period:'2024-12', employee_count:176, churn_rate:11.8, hiring_rate:11.0, satisfaction_score:74, avg_salary:24800000 },
    { period:'2025-01', employee_count:178, churn_rate:12.0, hiring_rate:8.5,  satisfaction_score:73, avg_salary:25000000 },
    { period:'2025-02', employee_count:180, churn_rate:11.5, hiring_rate:9.0,  satisfaction_score:74, avg_salary:25200000 },
    { period:'2025-03', employee_count:183, churn_rate:11.2, hiring_rate:9.8,  satisfaction_score:75, avg_salary:25500000 },
  ];
  await HrMetric.insertMany(hrData.map(d => ({ ...d, company_id: C._id, recorded_by: admin._id })));
  console.log(`✅ HR metrics: ${hrData.length}`);

  // ── Ops Metrics ───────────────────────────────────────────
  const opsData = [
    { period:'2024-04', project_completion_rate:72, on_time_delivery_rate:78, customer_satisfaction:68, operational_efficiency:70, nps_score:22, support_ticket_resolution:75 },
    { period:'2024-06', project_completion_rate:75, on_time_delivery_rate:80, customer_satisfaction:70, operational_efficiency:72, nps_score:28, support_ticket_resolution:78 },
    { period:'2024-09', project_completion_rate:80, on_time_delivery_rate:84, customer_satisfaction:73, operational_efficiency:76, nps_score:34, support_ticket_resolution:82 },
    { period:'2024-12', project_completion_rate:85, on_time_delivery_rate:88, customer_satisfaction:78, operational_efficiency:80, nps_score:42, support_ticket_resolution:87 },
    { period:'2025-03', project_completion_rate:88, on_time_delivery_rate:91, customer_satisfaction:81, operational_efficiency:83, nps_score:48, support_ticket_resolution:91 },
  ];
  await OpsMetric.insertMany(opsData.map(d => ({ ...d, company_id: C._id, recorded_by: admin._id })));
  console.log(`✅ Ops metrics: ${opsData.length}`);

  // ── Strategy Metrics ──────────────────────────────────────
  const stratData = [
    { period:'2024-06', market_growth:12.0, kpi_completion:58, product_score:65, competitive_index:60, okr_progress:55 },
    { period:'2024-09', market_growth:14.5, kpi_completion:65, product_score:70, competitive_index:64, okr_progress:63 },
    { period:'2024-12', market_growth:16.0, kpi_completion:73, product_score:75, competitive_index:70, okr_progress:72 },
    { period:'2025-03', market_growth:18.0, kpi_completion:80, product_score:80, competitive_index:75, okr_progress:78 },
  ];
  await StrategyMetric.insertMany(stratData.map(d => ({ ...d, company_id: C._id, recorded_by: admin._id })));
  console.log(`✅ Strategy metrics: ${stratData.length}`);

  // ── BHI Compute ───────────────────────────────────────────
  const bhi = await computeBHI(C._id, true);
  console.log(`✅ BHI: ${bhi.total_score} (${bhi.category})`);

  // ── Actions ───────────────────────────────────────────────
  const now = new Date();
  const d = (days) => new Date(now.getTime() + days * 86400000);
  const actionsData = [
    {
      company_id:C._id, created_by:admin._id,
      title:'Tối ưu hóa cấu trúc chi phí Q2/2025',
      description:'Rà soát các khoản chi phí vận hành, xác định 3 khoản tiết kiệm lớn nhất, lập kế hoạch cắt giảm 15% chi phí gián tiếp.',
      category:'finance', priority:'high', status:'in_progress',
      owner_id:cfo._id, owner_name:cfo.name, department:'Finance',
      due_date:d(14), progress:35,
      comments:[{user_id:admin._id,name:admin.name,text:'Đã hoàn thành phân tích sơ bộ, cần họp CFO tuần này.',at:d(-2)}],
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Triển khai chương trình Retention 2025',
      description:'Thiết kế và triển khai chương trình giữ chân nhân tài: tăng equity options, flexible work, career path rõ ràng.',
      category:'hr', priority:'critical', status:'open',
      owner_id:hrUser._id, owner_name:hrUser.name, department:'HR',
      due_date:d(30), progress:0,
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Nâng cấp hệ thống Customer Support',
      description:'Triển khai Zendesk, đào tạo đội ngũ support, thiết lập SLA mới và dashboard theo dõi ticket real-time.',
      category:'ops', priority:'medium', status:'in_progress',
      owner_id:opsUser._id, owner_name:opsUser.name, department:'Operations',
      due_date:d(21), progress:60,
      comments:[{user_id:opsUser._id,name:opsUser.name,text:'Zendesk đã cài đặt xong, đang training team.',at:d(-1)}],
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Hoàn thiện OKR Q2 Engineering',
      description:'Sync lại OKR với roadmap sản phẩm, gắn KPIs cụ thể cho từng squad trong Engineering.',
      category:'strategy', priority:'medium', status:'open',
      owner_id:dev._id, owner_name:dev.name, department:'Engineering',
      due_date:d(7), progress:0,
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Audit bảo mật hệ thống Q1/2025',
      description:'Kiểm tra toàn bộ access logs, review IAM policies, penetration test hệ thống API.',
      category:'system', priority:'high', status:'completed',
      owner_id:dev._id, owner_name:dev.name, department:'Engineering',
      due_date:d(-5), progress:100, completed_at:d(-5),
    },
    {
      company_id:C._id, created_by:cfo._id,
      title:'Chuẩn bị báo cáo tài chính Q1/2025',
      description:'Tổng hợp P&L, balance sheet, cash flow statement Q1/2025 để trình Board of Directors.',
      category:'finance', priority:'critical', status:'completed',
      owner_id:cfo._id, owner_name:cfo.name, department:'Finance',
      due_date:d(-10), progress:100, completed_at:d(-10),
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Khảo sát Employee Engagement Q2',
      description:'Thiết kế và triển khai khảo sát engagement toàn công ty, phân tích kết quả và đề xuất action plan.',
      category:'hr', priority:'medium', status:'open',
      owner_id:hrUser._id, owner_name:hrUser.name, department:'HR',
      due_date:d(45), progress:0,
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Triển khai CI/CD pipeline mới',
      description:'Migrate từ Jenkins sang GitHub Actions, thiết lập automated testing và deployment pipeline.',
      category:'ops', priority:'high', status:'in_progress',
      owner_id:dev._id, owner_name:dev.name, department:'Engineering',
      due_date:d(10), progress:75,
    },
  ];
  const actions = await Action.insertMany(actionsData);
  console.log(`✅ Actions: ${actions.length}`);

  // ── KPI Framework ─────────────────────────────────────────
  const kpiData = [
    {
      company_id:C._id, created_by:admin._id,
      title:'Tăng trưởng doanh thu bền vững Q2/2025',
      description:'Đạt tăng trưởng doanh thu ổn định, cải thiện biên lợi nhuận và tối ưu chi phí vận hành.',
      category:'finance', period:'2025-Q2', status:'active',
      owner_id:cfo._id, owner_name:cfo.name, department:'Finance',
      overall_progress:42,
      key_results:[
        { title:'Đạt doanh thu 6.2B VND tháng 6/2025', metric:'revenue', target:6200000000, current:5000000000, unit:'VND', progress:81, status:'on_track', due_date:d(90) },
        { title:'Tăng Profit Margin lên 28%', metric:'profit_margin', target:28, current:25, unit:'%', progress:54, status:'at_risk', due_date:d(90) },
        { title:'Giảm CAC xuống dưới 900K', metric:'cac', target:900000, current:960000, unit:'VND', progress:38, status:'at_risk', due_date:d(90) },
        { title:'Tăng LTV/CAC ratio lên 28x', metric:'ltv_cac', target:28, current:25, unit:'x', progress:35, status:'behind', due_date:d(90) },
      ],
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Xây dựng văn hóa doanh nghiệp xuất sắc',
      description:'Nâng cao employee satisfaction, giảm churn rate và xây dựng employer brand mạnh mẽ.',
      category:'hr', period:'2025-Q2', status:'active',
      owner_id:hrUser._id, owner_name:hrUser.name, department:'HR',
      overall_progress:68,
      key_results:[
        { title:'Satisfaction score đạt 80/100', metric:'satisfaction_score', target:80, current:75, unit:'điểm', progress:80, status:'on_track', due_date:d(90) },
        { title:'Giảm churn rate xuống 9%', metric:'churn_rate', target:9, current:11.2, unit:'%', progress:45, status:'at_risk', due_date:d(90) },
        { title:'Hoàn thành 90% khóa training L&D', metric:'training_completion', target:90, current:72, unit:'%', progress:80, status:'on_track', due_date:d(90) },
        { title:'eNPS đạt 30+', metric:'enps', target:30, current:28, unit:'điểm', progress:93, status:'on_track', due_date:d(90) },
      ],
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Nâng cấp chất lượng vận hành & khách hàng',
      description:'Cải thiện trải nghiệm khách hàng, tăng CSAT và NPS, tối ưu quy trình vận hành nội bộ.',
      category:'ops', period:'2025-Q2', status:'active',
      owner_id:opsUser._id, owner_name:opsUser.name, department:'Operations',
      overall_progress:71,
      key_results:[
        { title:'CSAT đạt 88/100', metric:'customer_satisfaction', target:88, current:81, unit:'điểm', progress:72, status:'on_track', due_date:d(90) },
        { title:'NPS đạt 55', metric:'nps_score', target:55, current:48, unit:'điểm', progress:80, status:'on_track', due_date:d(90) },
        { title:'On-time delivery rate ≥ 95%', metric:'on_time_delivery_rate', target:95, current:91, unit:'%', progress:78, status:'on_track', due_date:d(90) },
        { title:'Support resolution time < 4h', metric:'resolution_time', target:4, current:5.5, unit:'giờ', progress:55, status:'at_risk', due_date:d(90) },
      ],
    },
    {
      company_id:C._id, created_by:admin._id,
      title:'Chiến lược mở rộng thị trường 2025',
      description:'Tăng market share tại Đông Nam Á, ra mắt sản phẩm mới và củng cố vị thế cạnh tranh.',
      category:'strategy', period:'2025-H1', status:'active',
      owner_id:admin._id, owner_name:admin.name, department:'Executive',
      overall_progress:55,
      key_results:[
        { title:'Đạt 3 khách hàng Enterprise mới', metric:'enterprise_clients', target:3, current:2, unit:'khách', progress:67, status:'on_track', due_date:d(90) },
        { title:'Market growth ≥ 20%', metric:'market_growth', target:20, current:18, unit:'%', progress:90, status:'on_track', due_date:d(90) },
        { title:'Hoàn thành MVP sản phẩm v2', metric:'product_milestone', target:100, current:60, unit:'%', progress:60, status:'at_risk', due_date:d(60) },
        { title:'OKR completion rate ≥ 85%', metric:'okr_progress', target:85, current:78, unit:'%', progress:78, status:'on_track', due_date:d(90) },
      ],
    },
  ];
  const kpis = await KpiFramework.insertMany(kpiData);
  console.log(`✅ KPIs: ${kpis.length}`);

  // ── Alerts ────────────────────────────────────────────────
  const alerts = await runAlertEngine(C._id);
  // Ensure at least a few manual alerts
  await Alert.insertMany([
    { company_id:C._id, type:'finance', severity:'warning',
      title:'Profit margin 25% — giảm nhẹ so với Q4/2024',
      message:'Margin Q1/2025 thấp hơn Q4/2024 do tăng chi phí nhân sự. Cần theo dõi sát.',
      recommended_action:'Review hiring plan và optimize chi phí vận hành ngay Q2.',
      metric_value:25, threshold_value:28, status:'active', auto_generated:false },
    { company_id:C._id, type:'hr', severity:'info',
      title:'Employee satisfaction 75/100 — cải thiện tích cực',
      message:'Từ 62 lên 75 trong 12 tháng — xu hướng rất tốt. Tiếp tục duy trì.',
      recommended_action:'Duy trì chương trình L&D, tăng cường 1-on-1 coaching.',
      metric_value:75, threshold_value:70, status:'active', auto_generated:false },
    { company_id:C._id, type:'ops', severity:'info',
      title:'NPS 48 — đang tăng tốt, mục tiêu 55 trong Q2',
      message:'NPS tăng từ 22 lên 48 trong 12 tháng — momentum tốt.',
      recommended_action:'Tập trung onboarding experience và customer success program.',
      metric_value:48, threshold_value:55, status:'active', auto_generated:false },
  ]);
  console.log(`✅ Alerts generated`);

  // ── Insights (generate from engine) ──────────────────────
  try { await generateInsights(C._id); console.log('✅ Insights generated'); }
  catch(e) { console.log('⚠ Insights skipped:', e.message); }

  // ── Forecasts (generate from engine) ─────────────────────
  try { await generateForecasts(C._id); console.log('✅ Forecasts generated'); }
  catch(e) { console.log('⚠ Forecasts skipped:', e.message); }

  // ── Notifications ─────────────────────────────────────────
  await Notification.insertMany([
    { user_id:admin._id, company_id:C._id, type:'health_change', title:'BHI Score cập nhật: 65.0 — Stable', body:'Hệ thống vừa tính lại BHI dựa trên dữ liệu Q1/2025.', is_read:false },
    { user_id:admin._id, company_id:C._id, type:'kpi_milestone', title:'KPI Finance đạt 42% tiến độ', body:'Objective "Tăng trưởng doanh thu Q2" đang on-track.', is_read:false },
    { user_id:cfo._id,   company_id:C._id, type:'action_due', title:'Action sắp đến hạn: Tối ưu chi phí Q2', body:'Deadline còn 14 ngày — tiến độ 35%.', is_read:false },
    { user_id:hrUser._id,company_id:C._id, type:'action_due', title:'Bạn được giao: Chương trình Retention 2025', body:'Deadline: 30 ngày tới. Cần lập kế hoạch ngay.', is_read:false },
    { user_id:admin._id, company_id:C._id, type:'system', title:'Import dữ liệu Finance Q1 thành công', body:'12 kỳ dữ liệu tài chính đã được nhập vào hệ thống.', is_read:true },
  ]);
  console.log('✅ Notifications seeded');

  // ── Audit Log ─────────────────────────────────────────────
  await AuditLog.insertMany([
    { company_id:C._id, user_id:admin._id, user_name:admin.name, user_role:'Admin', action:'LOGIN', resource:'User', resource_id:admin._id, ip_address:'192.168.1.10', metadata:{agent:'Chrome/120'} },
    { company_id:C._id, user_id:admin._id, user_name:admin.name, user_role:'Admin', action:'CREATE', resource:'KpiFramework', resource_id:kpis[0]._id, new_value:{title:kpiData[0].title}, changed_fields:['title','category','period'] },
    { company_id:C._id, user_id:cfo._id,   user_name:cfo.name,   user_role:'Manager', action:'CREATE', resource:'FinanceMetric', period:'2025-03', new_value:{revenue:5000000000}, changed_fields:['revenue','expenses'] },
    { company_id:C._id, user_id:admin._id, user_name:admin.name, user_role:'Admin', action:'CREATE', resource:'Action', resource_id:actions[0]._id, new_value:{title:actionsData[0].title} },
    { company_id:C._id, user_id:admin._id, user_name:admin.name, user_role:'Admin', action:'RESOLVE_ALERT', resource:'Alert', metadata:{alert_type:'finance'} },
    { company_id:C._id, user_id:hrUser._id, user_name:hrUser.name, user_role:'Analyst', action:'LOGIN', resource:'User', resource_id:hrUser._id, ip_address:'192.168.1.15', metadata:{agent:'Chrome/120'} },
    { company_id:C._id, user_id:admin._id, user_name:admin.name, user_role:'Admin', action:'UPDATE', resource:'Company', resource_id:C._id, old_value:{bhi_weights:{finance:35}}, new_value:{bhi_weights:{finance:40}}, changed_fields:['bhi_weights'] },
  ]);
  console.log('✅ Audit log seeded');

  // ── Benchmarks ────────────────────────────────────────────
  await Benchmark.deleteMany({});
  await Benchmark.insertMany([
    { industry:'SaaS', metric:'profit_margin',         avg_value:18, p25_value:10, p75_value:28, unit:'%' },
    { industry:'SaaS', metric:'cash_runway',           avg_value:12, p25_value:7,  p75_value:18, unit:'months' },
    { industry:'SaaS', metric:'revenue_growth',        avg_value:12, p25_value:5,  p75_value:22, unit:'%' },
    { industry:'SaaS', metric:'churn_rate',            avg_value:12, p25_value:6,  p75_value:20, unit:'%' },
    { industry:'SaaS', metric:'satisfaction_score',    avg_value:72, p25_value:62, p75_value:82, unit:'score' },
    { industry:'SaaS', metric:'customer_satisfaction', avg_value:76, p25_value:68, p75_value:85, unit:'score' },
    { industry:'SaaS', metric:'on_time_delivery_rate', avg_value:87, p25_value:80, p75_value:93, unit:'%' },
    { industry:'AgriTech', metric:'profit_margin',     avg_value:14, p25_value:8,  p75_value:22, unit:'%' },
    { industry:'AgriTech', metric:'churn_rate',        avg_value:10, p25_value:5,  p75_value:16, unit:'%' },
    { industry:'E-Commerce', metric:'profit_margin',   avg_value:8,  p25_value:3,  p75_value:15, unit:'%' },
    { industry:'E-Commerce', metric:'churn_rate',      avg_value:25, p25_value:15, p75_value:38, unit:'%' },
  ]);
  console.log('✅ Benchmarks seeded');

  console.log('\n╔══════════════════════════════════════════════════╗');
  console.log('║  ✅  BizHealth OS v6 — Seed hoàn thành!          ║');
  console.log('║                                                  ║');
  console.log('║  CEO   : ceo@techventure.vn / Admin@2025         ║');
  console.log('║  CFO   : cfo@techventure.vn / Admin@2025         ║');
  console.log('║  HR    : hr@techventure.vn  / Admin@2025         ║');
  console.log('║  OPS   : ops@techventure.vn / Admin@2025         ║');
  console.log('║                                                  ║');
  console.log(`║  BHI Score: ${bhi.total_score} (${bhi.category})                   ║`);
  console.log('╚══════════════════════════════════════════════════╝\n');

  await mongoose.disconnect();
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
