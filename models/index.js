/**
 * BizHealth OS v6 Models
 * NEW: DataImport · DataAnomaly · Action · KpiFramework · Forecast · AuditLog
 * UPDATED: User(+dept_pages) · Company(+integrations) · Metrics(+import_id,has_anomaly)
 */
const mongoose = require('mongoose');
const bcrypt   = require('bcryptjs');
const { Schema } = mongoose;

// ═══ USER ════════════════════════════════════════════════
const userSchema = new Schema({
  email:      { type:String, required:true, unique:true, lowercase:true, trim:true },
  password:   { type:String, required:true, minlength:6, select:false },
  name:       { type:String, required:true, trim:true },
  avatar:     { type:String },
  role:       { type:String, enum:['Admin','Manager','Analyst','Viewer'], default:'Manager' },
  department: { type:String, default:'' },
  company_id: { type:Schema.Types.ObjectId, ref:'Company', default:null },
  is_active:  { type:Boolean, default:true },
  last_login: { type:Date },
  refresh_token:{ type:String, select:false },
  dept_pages: [{ type:String }],
},{ timestamps:true });

userSchema.pre('save', async function(next){
  if(!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, parseInt(process.env.BCRYPT_SALT_ROUNDS)||12);
  if(!this.avatar) this.avatar = this.name.split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2);
  next();
});
userSchema.methods.comparePassword = function(p){ return bcrypt.compare(p,this.password); };
userSchema.methods.getPermissions = function(){
  if(this.dept_pages&&this.dept_pages.length>0)
    return{pages:this.dept_pages,canWrite:['Admin','Manager'].includes(this.role),canAdmin:this.role==='Admin'};
  const M={
    Admin:  {pages:['dashboard','finance','hr','ops','strategy','alerts','insights','analytics','benchmark','simulator','import','forecast','actions','auditlog','kpi','settings'],canWrite:true,canAdmin:true},
    Manager:{pages:['dashboard','finance','hr','ops','strategy','alerts','insights','analytics','benchmark','simulator','import','forecast','actions','kpi'],canWrite:true,canAdmin:false},
    Analyst:{pages:['dashboard','finance','hr','ops','strategy','alerts','insights','analytics','benchmark','forecast','kpi'],canWrite:false,canAdmin:false},
    Viewer: {pages:['dashboard','alerts'],canWrite:false,canAdmin:false},
  };
  return M[this.role]||M.Viewer;
};

// ═══ COMPANY ═════════════════════════════════════════════
const companySchema = new Schema({
  name:      { type:String, required:true, trim:true },
  industry:  { type:String, default:'SaaS', enum:['SaaS','AgriTech','E-Commerce','FinTech','EdTech','HealthTech','Logistics','Manufacturing','Retail','Consulting','Other'] },
  logo:      { type:String, default:'CO' },
  color:     { type:String, default:'#1a56db' },
  headcount: { type:Number, default:0 },
  annual_revenue:{ type:Number, default:0 },
  departments:[{ type:String }],
  bhi_weights:{ finance:{type:Number,default:40},hr:{type:Number,default:30},operations:{type:Number,default:20},strategy:{type:Number,default:10} },
  bhi_score: { type:Number, default:0 },
  subscription:{ plan:{ type:String, enum:['free','starter','growth','enterprise'], default:'free' } },
  integrations:{
    google_sheets:{ connected:{type:Boolean,default:false}, sheet_url:String, last_sync:Date },
    excel_upload: { connected:{type:Boolean,default:false}, last_sync:Date },
    quickbooks:   { connected:{type:Boolean,default:false}, last_sync:Date },
    misa:         { connected:{type:Boolean,default:false}, last_sync:Date },
    salesforce:   { connected:{type:Boolean,default:false}, last_sync:Date },
    hubspot:      { connected:{type:Boolean,default:false}, last_sync:Date },
    jira:         { connected:{type:Boolean,default:false}, last_sync:Date },
    sap:          { connected:{type:Boolean,default:false}, last_sync:Date },
    zoho:         { connected:{type:Boolean,default:false}, last_sync:Date },
  },
},{ timestamps:true });

// ═══ MEMBERSHIP ══════════════════════════════════════════
const membershipSchema = new Schema({
  user_id:   { type:Schema.Types.ObjectId, ref:'User', required:true },
  company_id:{ type:Schema.Types.ObjectId, ref:'Company', required:true },
  role:      { type:String, enum:['Admin','Manager','Analyst','Viewer'], default:'Manager' },
  joined_at: { type:Date, default:Date.now },
},{ timestamps:true });
membershipSchema.index({ user_id:1,company_id:1 },{ unique:true });

// ═══ FINANCE ═════════════════════════════════════════════
const financeMetricSchema = new Schema({
  company_id:    { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  period:        { type:String, required:true },
  revenue:       { type:Number, default:0 },
  expenses:      { type:Number, default:0 },
  profit_margin: { type:Number, default:0 },
  cash_runway:   { type:Number, default:0 },
  revenue_growth:{ type:Number, default:0 },
  cac:           { type:Number, default:0 },
  ltv:           { type:Number, default:0 },
  source:        { type:String, enum:['manual','excel','csv','google_sheets','quickbooks','misa','api'], default:'manual' },
  recorded_by:   { type:Schema.Types.ObjectId, ref:'User' },
  import_id:     { type:Schema.Types.ObjectId, ref:'DataImport' },
  has_anomaly:   { type:Boolean, default:false },
},{ timestamps:true });
// BUG 4 FIX: pre('save') never fires because controllers use findOneAndUpdate.
// Use pre('findOneAndUpdate') + pre('save') to cover both paths.
financeMetricSchema.pre('save', function(n){
  if(this.revenue > 0) this.profit_margin = ((this.revenue - this.expenses) / this.revenue) * 100;
  n();
});
financeMetricSchema.pre('findOneAndUpdate', function(n){
  const u = this.getUpdate();
  const revenue  = u.revenue  ?? u['$set']?.revenue;
  const expenses = u.expenses ?? u['$set']?.expenses;
  if(revenue != null && expenses != null && revenue > 0){
    const pm = ((revenue - expenses) / revenue) * 100;
    if(!u['$set']) u['$set'] = {};
    u['$set'].profit_margin = Math.round(pm * 100) / 100;
    this.setUpdate(u);
  }
  n();
});
financeMetricSchema.index({ company_id:1,period:-1 });

// ═══ HR ══════════════════════════════════════════════════
const hrMetricSchema = new Schema({
  company_id:        { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  period:            { type:String, required:true },
  employee_count:    { type:Number, default:0 },
  churn_rate:        { type:Number, default:0 },
  hiring_rate:       { type:Number, default:0 },
  satisfaction_score:{ type:Number, default:0, min:0, max:100 },
  avg_salary:        { type:Number, default:0 },
  absenteeism_rate:  { type:Number, default:0 },
  promotion_rate:    { type:Number, default:0 },
  source:            { type:String, default:'manual' },
  recorded_by:       { type:Schema.Types.ObjectId, ref:'User' },
  import_id:         { type:Schema.Types.ObjectId, ref:'DataImport' },
  has_anomaly:       { type:Boolean, default:false },
},{ timestamps:true });
hrMetricSchema.index({ company_id:1,period:-1 });

// ═══ OPS ═════════════════════════════════════════════════
const opsMetricSchema = new Schema({
  company_id:               { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  period:                   { type:String, required:true },
  project_completion_rate:  { type:Number, default:0 },
  on_time_delivery_rate:    { type:Number, default:0 },
  customer_satisfaction:    { type:Number, default:0, min:0, max:100 },
  operational_efficiency:   { type:Number, default:0 },
  nps_score:                { type:Number, default:0, min:-100, max:100 },
  support_ticket_resolution:{ type:Number, default:0 },
  source:                   { type:String, default:'manual' },
  recorded_by:              { type:Schema.Types.ObjectId, ref:'User' },
  import_id:                { type:Schema.Types.ObjectId, ref:'DataImport' },
  has_anomaly:              { type:Boolean, default:false },
},{ timestamps:true });
opsMetricSchema.index({ company_id:1,period:-1 });

// ═══ STRATEGY ════════════════════════════════════════════
const strategyMetricSchema = new Schema({
  company_id:       { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  period:           { type:String, required:true },
  market_growth:    { type:Number, default:0 },
  kpi_completion:   { type:Number, default:0 },
  product_score:    { type:Number, default:0 },
  competitive_index:{ type:Number, default:0 },
  okr_progress:     { type:Number, default:0 },
  source:           { type:String, default:'manual' },
  recorded_by:      { type:Schema.Types.ObjectId, ref:'User' },
  import_id:        { type:Schema.Types.ObjectId, ref:'DataImport' },
  has_anomaly:      { type:Boolean, default:false },
},{ timestamps:true });
strategyMetricSchema.index({ company_id:1,period:-1 });

// ═══ HEALTH SCORE ════════════════════════════════════════
const healthScoreSchema = new Schema({
  company_id:    { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  period:        { type:String },
  total_score:   { type:Number, required:true, min:0, max:100 },
  finance_score: { type:Number, min:0, max:100 },
  hr_score:      { type:Number, min:0, max:100 },
  ops_score:     { type:Number, min:0, max:100 },
  strategy_score:{ type:Number, min:0, max:100 },
  category:      { type:String, enum:['Critical','Risk','Stable','Excellent'] },
  computed_at:   { type:Date, default:Date.now },
},{ timestamps:false });
healthScoreSchema.index({ company_id:1,computed_at:-1 });

// ═══ ALERT ═══════════════════════════════════════════════
const alertSchema = new Schema({
  company_id:        { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  type:              { type:String, enum:['finance','hr','ops','strategy','data_quality','system'], default:'system' },
  severity:          { type:String, enum:['critical','warning','info'], default:'info' },
  title:             { type:String, required:true },
  message:           { type:String },
  recommended_action:{ type:String },
  metric_value:      { type:Number },
  threshold_value:   { type:Number },
  status:            { type:String, enum:['active','resolved','snoozed'], default:'active' },
  resolved_by:       { type:Schema.Types.ObjectId, ref:'User' },
  resolved_at:       { type:Date },
  auto_generated:    { type:Boolean, default:true },
  action_id:         { type:Schema.Types.ObjectId, ref:'Action' },
},{ timestamps:true });
alertSchema.index({ company_id:1,status:1,createdAt:-1 });

// ═══ INSIGHT ═════════════════════════════════════════════
const insightSchema = new Schema({
  company_id:    { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  category:      { type:String, enum:['finance','hr','ops','strategy','overall'], default:'overall' },
  title:         { type:String, required:true },
  body:          { type:String, required:true },
  action:        { type:String },
  trend:         { type:String, enum:['positive','negative','neutral'], default:'neutral' },
  confidence:    { type:Number, default:0, min:0, max:100 },
  data_points:   [{ label:String, value:Number, period:String }],
  is_read:       { type:Boolean, default:false },
  ai_generated:  { type:Boolean, default:false },
  expires_at:    { type:Date },
},{ timestamps:true });
insightSchema.index({ company_id:1,createdAt:-1 });

// ═══ NOTIFICATION ════════════════════════════════════════
const notificationSchema = new Schema({
  user_id:   { type:Schema.Types.ObjectId, ref:'User', required:true, index:true },
  company_id:{ type:Schema.Types.ObjectId, ref:'Company' },
  type:      { type:String, enum:['alert','health_change','kpi_milestone','action_due','import_done','forecast_alert','system'], default:'system' },
  title:     { type:String, required:true },
  body:      { type:String },
  link:      { type:String },
  is_read:   { type:Boolean, default:false },
  ref_id:    { type:Schema.Types.ObjectId },
},{ timestamps:true });
notificationSchema.index({ user_id:1,is_read:1,createdAt:-1 });

// ═══ BENCHMARK ═══════════════════════════════════════════
const benchmarkSchema = new Schema({
  industry: { type:String, required:true },
  metric:   { type:String, required:true },
  avg_value:{ type:Number, required:true },
  p25_value:{ type:Number },
  p75_value:{ type:Number },
  unit:     { type:String, default:'%' },
  year:     { type:Number, default:()=>new Date().getFullYear() },
},{ timestamps:false });
benchmarkSchema.index({ industry:1,metric:1 });

// ═══ DATA IMPORT (NEW) ═══════════════════════════════════
const dataImportSchema = new Schema({
  company_id:     { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  imported_by:    { type:Schema.Types.ObjectId, ref:'User' },
  source:         { type:String, enum:['excel','csv','google_sheets','quickbooks','misa','salesforce','manual'], required:true },
  metric_type:    { type:String, enum:['finance','hr','ops','strategy','mixed'], required:true },
  file_name:      { type:String },
  status:         { type:String, enum:['pending','processing','success','partial','failed'], default:'pending' },
  rows_total:     { type:Number, default:0 },
  rows_imported:  { type:Number, default:0 },
  rows_skipped:   { type:Number, default:0 },
  rows_error:     { type:Number, default:0 },
  periods_covered:[{ type:String }],
  import_errors:  [{ row:Number, period:String, field:String, reason:String }], // renamed from 'errors' (Mongoose reserved key)
  anomalies_found:{ type:Number, default:0 },
  duration_ms:    { type:Number },
  notes:          { type:String },
},{ timestamps:true });
dataImportSchema.index({ company_id:1,createdAt:-1 });

// ═══ DATA ANOMALY (NEW) ══════════════════════════════════
const dataAnomalySchema = new Schema({
  company_id:  { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  metric_type: { type:String, enum:['finance','hr','ops','strategy'], required:true },
  field:       { type:String, required:true },
  period:      { type:String, required:true },
  value:       { type:Number },
  expected_min:{ type:Number },
  expected_max:{ type:Number },
  rule:        { type:String },
  severity:    { type:String, enum:['error','warning','info'], default:'warning' },
  description: { type:String },
  status:      { type:String, enum:['open','dismissed','corrected'], default:'open' },
  dismissed_by:{ type:Schema.Types.ObjectId, ref:'User' },
  import_id:   { type:Schema.Types.ObjectId, ref:'DataImport' },
},{ timestamps:true });
dataAnomalySchema.index({ company_id:1,status:1,createdAt:-1 });

// ═══ ACTION / WORKFLOW (NEW) ══════════════════════════════
const actionSchema = new Schema({
  company_id:  { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  title:       { type:String, required:true },
  description: { type:String },
  category:    { type:String, enum:['finance','hr','ops','strategy','data_quality','system'], default:'system' },
  priority:    { type:String, enum:['critical','high','medium','low'], default:'medium' },
  status:      { type:String, enum:['open','in_progress','completed','cancelled'], default:'open' },
  owner_id:    { type:Schema.Types.ObjectId, ref:'User' },
  owner_name:  { type:String },
  department:  { type:String },
  due_date:    { type:Date },
  completed_at:{ type:Date },
  created_by:  { type:Schema.Types.ObjectId, ref:'User' },
  alert_id:    { type:Schema.Types.ObjectId, ref:'Alert' },
  kpi_id:      { type:Schema.Types.ObjectId, ref:'KpiFramework' },
  progress:    { type:Number, default:0, min:0, max:100 },
  comments:    [{ user_id:{type:Schema.Types.ObjectId,ref:'User'}, name:String, text:String, at:{type:Date,default:Date.now} }],
},{ timestamps:true });
actionSchema.index({ company_id:1,status:1,due_date:1 });

// ═══ KPI FRAMEWORK (NEW) ══════════════════════════════════
const kpiFrameworkSchema = new Schema({
  company_id:      { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  title:           { type:String, required:true },
  description:     { type:String },
  category:        { type:String, enum:['finance','hr','ops','strategy','overall'], default:'overall' },
  period:          { type:String, required:true },
  owner_id:        { type:Schema.Types.ObjectId, ref:'User' },
  owner_name:      { type:String },
  department:      { type:String },
  status:          { type:String, enum:['active','completed','paused','cancelled'], default:'active' },
  key_results:     [{
    title:   { type:String, required:true },
    metric:  { type:String },
    target:  { type:Number, required:true },
    current: { type:Number, default:0 },
    unit:    { type:String, default:'%' },
    progress:{ type:Number, default:0, min:0, max:100 },
    due_date:{ type:Date },
    status:  { type:String, enum:['on_track','at_risk','behind','completed'], default:'on_track' },
  }],
  overall_progress:{ type:Number, default:0 },
  created_by:      { type:Schema.Types.ObjectId, ref:'User' },
},{ timestamps:true });
kpiFrameworkSchema.index({ company_id:1,period:1 });

// ═══ FORECAST (NEW) ══════════════════════════════════════
const forecastSchema = new Schema({
  company_id:     { type:Schema.Types.ObjectId, ref:'Company', required:true, index:true },
  dimension:      { type:String, enum:['finance','hr','ops','strategy','bhi'], required:true },
  metric:         { type:String, required:true },
  generated_at:   { type:Date, default:Date.now },
  horizon:        { type:Number, default:4 },
  method:         { type:String, default:'linear_trend' },
  confidence:     { type:Number, default:75 },
  predictions:    [{ period:String, value:Number, lower:Number, upper:Number }],
  historical_data:[{ period:String, value:Number }],
  alerts:         [{ condition:String, period:String, value:Number, message:String }],
},{ timestamps:true });
forecastSchema.index({ company_id:1,dimension:1,generated_at:-1 });

// ═══ AUDIT LOG (NEW) ═════════════════════════════════════
const auditLogSchema = new Schema({
  company_id:    { type:Schema.Types.ObjectId, ref:'Company', index:true },
  user_id:       { type:Schema.Types.ObjectId, ref:'User' },
  user_name:     { type:String },
  user_role:     { type:String },
  action:        { type:String, required:true },
  resource:      { type:String, required:true },
  resource_id:   { type:Schema.Types.ObjectId },
  period:        { type:String },
  old_value:     { type:Schema.Types.Mixed },
  new_value:     { type:Schema.Types.Mixed },
  changed_fields:[{ type:String }],
  ip_address:    { type:String },
  metadata:      { type:Schema.Types.Mixed },
},{ timestamps:true });
auditLogSchema.index({ company_id:1,createdAt:-1 });
auditLogSchema.index({ user_id:1,createdAt:-1 });

module.exports = {
  User:          mongoose.model('User',          userSchema),
  Company:       mongoose.model('Company',       companySchema),
  Membership:    mongoose.model('Membership',    membershipSchema),
  FinanceMetric: mongoose.model('FinanceMetric', financeMetricSchema),
  HrMetric:      mongoose.model('HrMetric',      hrMetricSchema),
  OpsMetric:     mongoose.model('OpsMetric',     opsMetricSchema),
  StrategyMetric:mongoose.model('StrategyMetric',strategyMetricSchema),
  HealthScore:   mongoose.model('HealthScore',   healthScoreSchema),
  Alert:         mongoose.model('Alert',         alertSchema),
  Insight:       mongoose.model('Insight',       insightSchema),
  Notification:  mongoose.model('Notification',  notificationSchema),
  Benchmark:     mongoose.model('Benchmark',     benchmarkSchema),
  DataImport:    mongoose.model('DataImport',    dataImportSchema),
  DataAnomaly:   mongoose.model('DataAnomaly',   dataAnomalySchema),
  Action:        mongoose.model('Action',        actionSchema),
  KpiFramework:  mongoose.model('KpiFramework',  kpiFrameworkSchema),
  Forecast:      mongoose.model('Forecast',      forecastSchema),
  AuditLog:      mongoose.model('AuditLog',      auditLogSchema),
};
