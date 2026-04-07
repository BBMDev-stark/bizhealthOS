/**
 * Data Quality Engine v6 — Validation + Anomaly Detection
 * QA #2 + #5: Outlier detection, hard rules, MoM drop detection
 */
const { DataAnomaly, FinanceMetric, HrMetric, OpsMetric, StrategyMetric } = require('../models');

const HARD_RULES = {
  finance: [
    { field:'revenue',       min:0,    max:null, rule:'NEGATIVE_VALUE',  msg:'Doanh thu không thể âm' },
    { field:'expenses',      min:0,    max:null, rule:'NEGATIVE_VALUE',  msg:'Chi phí không thể âm' },
    { field:'profit_margin', min:-100, max:100,  rule:'OUT_OF_RANGE',    msg:'Profit margin phải trong -100% đến 100%' },
    { field:'cash_runway',   min:0,    max:120,  rule:'IMPLAUSIBLE',     msg:'Cash runway bất thường (>10 năm)' },
    { field:'revenue_growth',min:-100, max:2000, rule:'IMPLAUSIBLE',     msg:'Revenue growth >2000%' },
    { field:'cac',           min:0,    max:null, rule:'NEGATIVE_VALUE',  msg:'CAC không thể âm' },
    { field:'ltv',           min:0,    max:null, rule:'NEGATIVE_VALUE',  msg:'LTV không thể âm' },
  ],
  hr: [
    { field:'churn_rate',        min:0, max:100, rule:'OUT_OF_RANGE',  msg:'Churn rate không thể vượt 100%' },
    { field:'hiring_rate',       min:0, max:300, rule:'IMPLAUSIBLE',   msg:'Hiring rate bất thường' },
    { field:'satisfaction_score',min:0, max:100, rule:'OUT_OF_RANGE',  msg:'Satisfaction phải trong 0-100' },
    { field:'employee_count',    min:0, max:null,rule:'NEGATIVE_VALUE',msg:'Số nhân viên không thể âm' },
    { field:'avg_salary',        min:0, max:null,rule:'NEGATIVE_VALUE',msg:'Lương không thể âm' },
  ],
  ops: [
    { field:'project_completion_rate',  min:0, max:100,  rule:'OUT_OF_RANGE',  msg:'Project completion phải 0-100%' },
    { field:'on_time_delivery_rate',    min:0, max:100,  rule:'OUT_OF_RANGE',  msg:'On-time delivery phải 0-100%' },
    { field:'customer_satisfaction',    min:0, max:100,  rule:'OUT_OF_RANGE',  msg:'CSAT phải 0-100' },
    { field:'operational_efficiency',   min:0, max:100,  rule:'OUT_OF_RANGE',  msg:'Efficiency phải 0-100%' },
    { field:'nps_score',                min:-100,max:100,rule:'OUT_OF_RANGE',  msg:'NPS phải -100 đến 100' },
    { field:'support_ticket_resolution',min:0, max:100,  rule:'OUT_OF_RANGE',  msg:'Support resolution phải 0-100%' },
  ],
  strategy: [
    { field:'market_growth',    min:-100,max:500, rule:'IMPLAUSIBLE',  msg:'Market growth >500%' },
    { field:'kpi_completion',   min:0,   max:100, rule:'OUT_OF_RANGE', msg:'KPI completion phải 0-100%' },
    { field:'okr_progress',     min:0,   max:100, rule:'OUT_OF_RANGE', msg:'OKR progress phải 0-100%' },
    { field:'product_score',    min:0,   max:100, rule:'OUT_OF_RANGE', msg:'Product score phải 0-100' },
    { field:'competitive_index',min:0,   max:100, rule:'OUT_OF_RANGE', msg:'Competitive index phải 0-100' },
  ],
};

async function detectOutliers(companyId, metricType, data) {
  const Model = {finance:FinanceMetric,hr:HrMetric,ops:OpsMetric,strategy:StrategyMetric}[metricType];
  if(!Model) return [];
  const history = await Model.find({company_id:companyId}).sort({period:-1}).limit(12);
  if(history.length<3) return [];
  const anomalies = [];
  const numFields = Object.keys(data).filter(k=>typeof data[k]==='number');
  for(const field of numFields){
    const vals = history.map(h=>h[field]).filter(v=>v!=null&&!isNaN(v));
    if(vals.length<3) continue;
    const mean = vals.reduce((a,b)=>a+b,0)/vals.length;
    const std  = Math.sqrt(vals.map(v=>(v-mean)**2).reduce((a,b)=>a+b,0)/vals.length);
    if(std===0) continue;
    const z = Math.abs((data[field]-mean)/std);
    if(z>3) anomalies.push({
      field, rule:'OUTLIER_3SIGMA', severity:'warning', value:data[field],
      expected_min:Math.round((mean-3*std)*100)/100,
      expected_max:Math.round((mean+3*std)*100)/100,
      description:`${field}=${data[field]} lệch ${z.toFixed(1)}σ so với trung bình (${mean.toFixed(1)})`,
    });
    if(field==='revenue'&&history[0]?.revenue>0){
      const drop=(data[field]-history[0].revenue)/history[0].revenue*100;
      if(drop<-50) anomalies.push({
        field, rule:'SUDDEN_DROP', severity:'error', value:data[field],
        expected_min:history[0].revenue*0.5,
        description:`Doanh thu giảm ${Math.abs(drop).toFixed(0)}% so với kỳ trước — có thể nhập sai`,
      });
    }
  }
  return anomalies;
}

async function validateMetric(companyId, metricType, data, importId=null){
  const rules = HARD_RULES[metricType]||[];
  const period = data.period||'unknown';
  const result = { valid:true, errors:[], warnings:[], anomalies:[] };
  for(const r of rules){
    const val = data[r.field];
    if(val==null) continue;
    if(r.min!==null&&val<r.min){ result.errors.push({field:r.field,rule:r.rule,message:r.msg,value:val}); result.valid=false; }
    if(r.max!==null&&val>r.max){ result.warnings.push({field:r.field,rule:r.rule,message:r.msg,value:val}); }
  }
  try{ result.anomalies = await detectOutliers(companyId,metricType,data); }catch(e){}
  const all=[...result.errors,...result.warnings,...result.anomalies];
  if(all.length>0){
    await Promise.all(all.map(a=>DataAnomaly.create({
      company_id:companyId,metric_type:metricType,field:a.field,period,value:a.value,
      expected_min:a.expected_min,expected_max:a.expected_max,rule:a.rule,
      severity:a.severity||(result.errors.includes(a)?'error':'warning'),
      description:a.description||a.message,import_id:importId,
    }).catch(()=>{})));
  }
  return result;
}

function parseRow(row, metricType){
  const MAPS={
    finance:{ period:'period',revenue:'revenue',expenses:'expenses',profit_margin:'profit_margin',
      cash_runway:'cash_runway',revenue_growth:'revenue_growth',cac:'cac',ltv:'ltv',
      'doanh thu':'revenue','chi phi':'expenses','tang truong':'revenue_growth' },
    hr:{ period:'period',employee_count:'employee_count',churn_rate:'churn_rate',
      hiring_rate:'hiring_rate',satisfaction_score:'satisfaction_score',avg_salary:'avg_salary',
      'nhan vien':'employee_count','nghi viec':'churn_rate','hai long':'satisfaction_score' },
    ops:{ period:'period',project_completion_rate:'project_completion_rate',
      on_time_delivery_rate:'on_time_delivery_rate',customer_satisfaction:'customer_satisfaction',
      operational_efficiency:'operational_efficiency',nps_score:'nps_score',
      support_ticket_resolution:'support_ticket_resolution' },
    strategy:{ period:'period',market_growth:'market_growth',kpi_completion:'kpi_completion',
      product_score:'product_score',competitive_index:'competitive_index',okr_progress:'okr_progress' },
  };
  const map=MAPS[metricType]||{};
  const out={};
  for(const[k,v] of Object.entries(row)){
    const key=map[k.toLowerCase().trim()]||k.toLowerCase().replace(/\s+/g,'_');
    out[key]=isNaN(v)?v:parseFloat(v);
  }
  return out;
}

module.exports = { validateMetric, parseRow, HARD_RULES };
