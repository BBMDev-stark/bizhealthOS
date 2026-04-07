/**
 * BizHealth OS v6 Controllers
 * All 15 QA findings implemented:
 * #1 Data Import (Excel/CSV)  #2 Data Validation  #3 Historical Analytics
 * #4 Forecast  #5 Anti-gaming  #6 Benchmark  #7 Decision Support
 * #8 Root Cause Drill-down  #9 Team Accountability  #10 Action Workflow
 * #11 Dept Permissions  #12 Audit Log  #13 KPI Framework
 * #14 Data Export  #15 Mobile-ready API
 */
const jwt    = require('jsonwebtoken');
const multer = require('multer');
const path   = require('path');
const {
  User,Company,Membership,FinanceMetric,HrMetric,OpsMetric,StrategyMetric,
  HealthScore,Alert,Insight,Notification,Benchmark,
  DataImport,DataAnomaly,Action,KpiFramework,Forecast,AuditLog,
} = require('../models');
const { computeBHI, simulateBHI }      = require('../engines/bhiEngine');
const { runAlertEngine }               = require('../engines/alertEngine');
const { generateInsights }             = require('../engines/insightEngine');
const { validateMetric, parseRow }     = require('../engines/dataQualityEngine');
const { generateForecasts }            = require('../engines/forecastEngine');
const { audit }                        = require('./audit');
const { generateAIInsights, generateAIRootCause, chatWithData } = require('../engines/aiEngine');

exports.uploadMiddleware = multer({
  storage: multer.memoryStorage(),
  limits:  { fileSize:10*1024*1024 },
  fileFilter:(_,file,cb)=>{
    const ok=['.csv','.xlsx','.xls'].includes(path.extname(file.originalname).toLowerCase());
    cb(ok?null:new Error('Chỉ chấp nhận .csv .xlsx .xls'),ok);
  },
}).single('file');

const genTokens = id=>({
  accessToken:  jwt.sign({userId:id},process.env.JWT_SECRET,{expiresIn:process.env.JWT_EXPIRES_IN||'24h'}),
  refreshToken: jwt.sign({userId:id},process.env.REFRESH_TOKEN_SECRET||process.env.JWT_SECRET,{expiresIn:'7d'}),
});

// ═══ AUTH ════════════════════════════════════════════════
exports.register = async(req,res,next)=>{try{
  const{email,password,name,role,company_name,company_industry}=req.body;
  if(await User.findOne({email})) return res.status(400).json({success:false,message:'Email đã được sử dụng.'});
  let company=null;
  if(company_name) company=await Company.create({name:company_name,industry:company_industry||'SaaS'});
  const user=await User.create({email,password,name,role:role||'Manager',company_id:company?._id});
  if(company) await Membership.create({user_id:user._id,company_id:company._id,role:user.role});
  const tokens=genTokens(user._id);
  user.refresh_token=tokens.refreshToken; user.last_login=new Date(); await user.save();
  await audit({req:{ip:req.ip,user,companyId:company?._id},action:'REGISTER',resource:'User',resourceId:user._id});
  res.status(201).json({success:true,message:'Đăng ký thành công!',data:{
    user:{id:user._id,email:user.email,name:user.name,role:user.role,avatar:user.avatar,
          company:company?{id:company._id,name:company.name}:null,permissions:user.getPermissions()},...tokens}});
}catch(e){next(e);}};

exports.login = async(req,res,next)=>{try{
  const{email,password}=req.body;
  const user=await User.findOne({email,is_active:true}).select('+password').populate('company_id','name industry logo color bhi_score bhi_weights');
  if(!user||!(await user.comparePassword(password)))
    return res.status(401).json({success:false,message:'Email hoặc mật khẩu không đúng.'});
  const tokens=genTokens(user._id);
  user.refresh_token=tokens.refreshToken; user.last_login=new Date(); await user.save();
  await audit({req:{ip:req.ip,headers:req.headers,user,companyId:user.company_id?._id},action:'LOGIN',resource:'User',resourceId:user._id});
  res.json({success:true,message:'Đăng nhập thành công!',data:{
    user:{id:user._id,email:user.email,name:user.name,role:user.role,avatar:user.avatar,
          department:user.department,company:user.company_id,permissions:user.getPermissions(),last_login:user.last_login},...tokens}});
}catch(e){next(e);}};

exports.refreshToken = async(req,res,next)=>{try{
  const{refreshToken}=req.body;
  if(!refreshToken) return res.status(401).json({success:false,message:'Refresh token bắt buộc.'});
  const decoded=jwt.verify(refreshToken,process.env.REFRESH_TOKEN_SECRET||process.env.JWT_SECRET);
  const user=await User.findById(decoded.userId).select('+refresh_token');
  if(!user||user.refresh_token!==refreshToken) return res.status(401).json({success:false,message:'Refresh token không hợp lệ.'});
  const tokens=genTokens(user._id); user.refresh_token=tokens.refreshToken; await user.save();
  res.json({success:true,data:tokens});
}catch(e){next(e);}};

exports.logout = async(req,res,next)=>{try{
  await User.findByIdAndUpdate(req.user._id,{refresh_token:null});
  await audit({req,action:'LOGOUT',resource:'User',resourceId:req.user._id});
  res.json({success:true,message:'Đăng xuất thành công.'});
}catch(e){next(e);}};

exports.getMe = (req,res)=>{const u=req.user;
  res.json({success:true,data:{id:u._id,email:u.email,name:u.name,role:u.role,avatar:u.avatar,department:u.department,company:u.company_id,permissions:u.getPermissions(),last_login:u.last_login}});};

// ═══ COMPANY ═════════════════════════════════════════════
exports.createCompany = async(req,res,next)=>{try{
  const company=await Company.create(req.body);
  await Membership.create({user_id:req.user._id,company_id:company._id,role:'Admin'});
  await User.findByIdAndUpdate(req.user._id,{company_id:company._id});
  res.status(201).json({success:true,data:company});
}catch(e){next(e);}};

exports.getCompany = async(req,res,next)=>{try{
  const company=await Company.findById(req.companyId);
  if(!company) return res.status(404).json({success:false,message:'Không tìm thấy công ty.'});
  res.json({success:true,data:company});
}catch(e){next(e);}};

exports.updateCompany = async(req,res,next)=>{try{
  const old=await Company.findById(req.companyId);
  const allowed=['name','industry','logo','color','headcount','annual_revenue','departments','bhi_weights','integrations'];
  const update={};
  allowed.forEach(f=>{if(req.body[f]!==undefined)update[f]=req.body[f];});
  const company=await Company.findByIdAndUpdate(req.companyId,update,{new:true,runValidators:true});
  await audit({req,action:'UPDATE',resource:'Company',resourceId:company._id,oldValue:{name:old.name,bhi_weights:old.bhi_weights},newValue:update});
  res.json({success:true,data:company});
}catch(e){next(e);}};

exports.updateIntegration = async(req,res,next)=>{try{
  const{integration,connected,sheet_url}=req.body;
  const valid=['google_sheets','excel_upload','quickbooks','misa','salesforce','hubspot','jira','sap','zoho'];
  if(!valid.includes(integration)) return res.status(400).json({success:false,message:'Integration không hợp lệ.'});
  const upd={[`integrations.${integration}.connected`]:connected};
  if(sheet_url) upd[`integrations.${integration}.sheet_url`]=sheet_url;
  if(connected) upd[`integrations.${integration}.last_sync`]=new Date();
  const company=await Company.findByIdAndUpdate(req.companyId,upd,{new:true});
  await audit({req,action:'UPDATE_INTEGRATION',resource:'Company',metadata:{integration,connected}});
  res.json({success:true,data:company.integrations});
}catch(e){next(e);}};

// ═══ METRICS ═════════════════════════════════════════════
const MetricModel={finance:FinanceMetric,hr:HrMetric,ops:OpsMetric,strategy:StrategyMetric};

exports.addMetric = (type)=>async(req,res,next)=>{try{
  const Model=MetricModel[type];
  const{period,...rest}=req.body;
  // QA #2+#5: Validate before save
  const validation=await validateMetric(req.companyId,type,{period,...rest});
  if(!validation.valid) return res.status(400).json({success:false,message:'Dữ liệu không hợp lệ',errors:validation.errors});
  const old=await Model.findOne({company_id:req.companyId,period});
  const record=await Model.findOneAndUpdate(
    {company_id:req.companyId,period},
    {...rest,recorded_by:req.user._id,company_id:req.companyId,period,
     has_anomaly:validation.anomalies.length>0||validation.warnings.length>0},
    {upsert:true,new:true,runValidators:true,setDefaultsOnInsert:true}
  );
  // QA #12: Audit log
  await audit({req,action:old?'UPDATE':'CREATE',resource:type+'Metric',resourceId:record._id,period,oldValue:old||null,newValue:rest});
  const[bhi,alerts]=await Promise.all([computeBHI(req.companyId,true),runAlertEngine(req.companyId)]);
  generateInsights(req.companyId).catch(()=>{});
  generateForecasts(req.companyId).catch(()=>{});
  
  
  res.status(201).json({success:true,data:record,bhi_updated:bhi.total_score,validation:{warnings:validation.warnings,anomalies:validation.anomalies}});
}catch(e){next(e);}};

exports.getMetrics = (type)=>async(req,res,next)=>{try{
  const{periods=12}=req.query;
  const records=await MetricModel[type].find({company_id:req.companyId}).sort({period:-1}).limit(parseInt(periods)).populate('recorded_by','name');
  res.json({success:true,data:records.reverse()});
}catch(e){next(e);}};

// ═══ DATA IMPORT (QA #1) ═════════════════════════════════
exports.importData = async(req,res,next)=>{
  const start=Date.now(); let importDoc;
  try{
    const{metric_type,source='excel'}=req.body;
    if(!req.file) return res.status(400).json({success:false,message:'File là bắt buộc.'});
    if(!metric_type) return res.status(400).json({success:false,message:'metric_type bắt buộc.'});
    importDoc=await DataImport.create({company_id:req.companyId,imported_by:req.user._id,source,metric_type,file_name:req.file.originalname,status:'processing'});
    let rows=[];
    const ext=path.extname(req.file.originalname).toLowerCase();
    if(ext==='.csv'){
      const{parse}=require('csv-parse/sync');
      rows=parse(req.file.buffer.toString(),{columns:true,skip_empty_lines:true,trim:true});
    }else{
      const XLSX=require('xlsx');
      const wb=XLSX.read(req.file.buffer,{type:'buffer'});
      rows=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]],{defval:''});
    }
    const Model=MetricModel[metric_type];
    const R={imported:0,skipped:0,errors:[],periods:[],anomalies:0};
    for(let i=0;i<rows.length;i++){
      try{
        const parsed=parseRow(rows[i],metric_type);
        if(!parsed.period){R.errors.push({row:i+2,reason:'Thiếu cột period'});R.skipped++;continue;}
        const v=await validateMetric(req.companyId,metric_type,parsed,importDoc._id);
        if(!v.valid){R.errors.push({row:i+2,period:parsed.period,field:v.errors[0]?.field,reason:v.errors[0]?.message});R.skipped++;continue;}
        await Model.findOneAndUpdate({company_id:req.companyId,period:parsed.period},
          {...parsed,recorded_by:req.user._id,company_id:req.companyId,source,import_id:importDoc._id,has_anomaly:v.anomalies.length>0||v.warnings.length>0},
          {upsert:true,new:true,setDefaultsOnInsert:true});
        R.imported++;
        if(!R.periods.includes(parsed.period))R.periods.push(parsed.period);
        if(v.anomalies.length||v.warnings.length)R.anomalies++;
      }catch(e){R.errors.push({row:i+2,reason:e.message});R.skipped++;}
    }
    const finalStatus=R.errors.length>0&&R.imported===0?'failed':R.errors.length>0?'partial':'success';
    await DataImport.findByIdAndUpdate(importDoc._id,{status:finalStatus,rows_total:rows.length,rows_imported:R.imported,rows_skipped:R.skipped,rows_error:R.errors.length,periods_covered:R.periods,import_errors:R.errors.slice(0,20),anomalies_found:R.anomalies,duration_ms:Date.now()-start});
    if(R.imported>0){
      const[bhi]=await Promise.all([computeBHI(req.companyId,true),runAlertEngine(req.companyId)]);
      generateForecasts(req.companyId).catch(()=>{});
      
      
      const members=await Membership.find({company_id:req.companyId}).select('user_id');
      await Promise.all(members.map(m=>Notification.create({user_id:m.user_id,company_id:req.companyId,type:'import_done',title:`Import hoàn tất: ${R.imported} dòng ${metric_type}`,body:R.anomalies>0?`${R.anomalies} dữ liệu bất thường phát hiện.`:'Dữ liệu sạch.',ref_id:importDoc._id}).catch(()=>{})));
    }
    await audit({req,action:'IMPORT',resource:metric_type+'Metric',metadata:{file:req.file.originalname,imported:R.imported,errors:R.errors.length}});
    res.json({success:true,data:{import_id:importDoc._id,rows_total:rows.length,rows_imported:R.imported,rows_skipped:R.skipped,periods:R.periods,anomalies:R.anomalies,errors:R.errors.slice(0,10)}});
  }catch(e){
    if(importDoc)await DataImport.findByIdAndUpdate(importDoc._id,{status:'failed',notes:e.message}).catch(()=>{});
    next(e);
  }
};

exports.getImports = async(req,res,next)=>{try{
  const imports=await DataImport.find({company_id:req.companyId}).sort({createdAt:-1}).limit(30).populate('imported_by','name avatar');
  res.json({success:true,data:imports});
}catch(e){next(e);}};

// ═══ DATA ANOMALIES (QA #2) ═══════════════════════════
exports.getAnomalies = async(req,res,next)=>{try{
  const{status,metric_type}=req.query;
  const q={company_id:req.companyId};
  if(status)q.status=status; if(metric_type)q.metric_type=metric_type;
  const[anomalies,counts]=await Promise.all([
    DataAnomaly.find(q).sort({createdAt:-1}).limit(50),
    DataAnomaly.aggregate([{$match:{company_id:req.companyId,status:'open'}},{$group:{_id:'$severity',count:{$sum:1}}}]),
  ]);
  res.json({success:true,data:anomalies,counts});
}catch(e){next(e);}};

exports.dismissAnomaly = async(req,res,next)=>{try{
  const a=await DataAnomaly.findOneAndUpdate({_id:req.params.id,company_id:req.companyId},{status:'dismissed',dismissed_by:req.user._id},{new:true});
  if(!a) return res.status(404).json({success:false,message:'Không tìm thấy.'});
  res.json({success:true,data:a});
}catch(e){next(e);}};

// ═══ HEALTH SCORE ════════════════════════════════════════
exports.getHealthScore = async(req,res,next)=>{try{res.json({success:true,data:await computeBHI(req.companyId,false)});}catch(e){next(e);}};

exports.getHealthHistory = async(req,res,next)=>{try{
  const{limit=30}=req.query;
  const h=await HealthScore.find({company_id:req.companyId}).sort({computed_at:-1}).limit(parseInt(limit));
  res.json({success:true,data:h.reverse()});
}catch(e){next(e);}};

// ═══ DASHBOARD ════════════════════════════════════════════
exports.getDashboard = async(req,res,next)=>{try{
  const[bhi,fins,hrs,ops,alerts,notifCount,openActions,openAnomalies]=await Promise.all([
    computeBHI(req.companyId,false),
    FinanceMetric.find({company_id:req.companyId}).sort({period:-1}).limit(6),
    HrMetric.findOne({company_id:req.companyId}).sort({period:-1}),
    OpsMetric.findOne({company_id:req.companyId}).sort({period:-1}),
    Alert.find({company_id:req.companyId,status:'active'}).sort({createdAt:-1}).limit(5),
    Notification.countDocuments({user_id:req.user._id,is_read:false}),
    Action.countDocuments({company_id:req.companyId,status:{$in:['open','in_progress']}}),
    DataAnomaly.countDocuments({company_id:req.companyId,status:'open'}),
  ]);
  res.json({success:true,data:{bhi,revenue_trend:fins.map(m=>({period:m.period,revenue:m.revenue,expenses:m.expenses,profit_margin:m.profit_margin})).reverse(),latest_hr:hrs,latest_ops:ops,active_alerts:alerts,unread_notifications:notifCount,open_actions:openActions,open_anomalies:openAnomalies,company:req.user.company_id}});
}catch(e){next(e);}};

// ═══ ALERTS ══════════════════════════════════════════════
exports.getAlerts = async(req,res,next)=>{try{
  const{type,severity,status,page=1,limit=20}=req.query;
  const q={company_id:req.companyId};
  if(type)q.type=type; if(severity)q.severity=severity; if(status)q.status=status;
  const skip=(parseInt(page)-1)*parseInt(limit);
  const[alerts,total]=await Promise.all([Alert.find(q).populate('resolved_by','name avatar').sort({createdAt:-1}).skip(skip).limit(parseInt(limit)),Alert.countDocuments(q)]);
  res.json({success:true,data:{alerts,pagination:{total,page:+page,limit:+limit}}});
}catch(e){next(e);}};

exports.resolveAlert = async(req,res,next)=>{try{
  const old=await Alert.findOne({_id:req.params.id,company_id:req.companyId});
  const alert=await Alert.findOneAndUpdate({_id:req.params.id,company_id:req.companyId},{status:'resolved',resolved_by:req.user._id,resolved_at:new Date()},{new:true});
  if(!alert) return res.status(404).json({success:false,message:'Không tìm thấy.'});
  await audit({req,action:'RESOLVE_ALERT',resource:'Alert',resourceId:alert._id,oldValue:{status:old.status},newValue:{status:'resolved'}});
  res.json({success:true,data:alert});
}catch(e){next(e);}};

// Create action from alert (QA #10)
exports.createActionFromAlert = async(req,res,next)=>{try{
  const alert=await Alert.findOne({_id:req.params.id,company_id:req.companyId});
  if(!alert) return res.status(404).json({success:false,message:'Không tìm thấy.'});
  const{title,description,owner_id,due_date,priority='high',department}=req.body;
  const owner=owner_id?await User.findById(owner_id).select('name'):null;
  const action=await Action.create({company_id:req.companyId,title:title||alert.title,description:description||alert.recommended_action,category:alert.type,priority,owner_id,owner_name:owner?.name,department,due_date,created_by:req.user._id,alert_id:alert._id});
  await Alert.findByIdAndUpdate(alert._id,{action_id:action._id});
  if(owner_id)await Notification.create({user_id:owner_id,company_id:req.companyId,type:'action_due',title:`Bạn được giao: ${action.title}`,body:`Deadline: ${due_date?new Date(due_date).toLocaleDateString('vi-VN'):'Chưa xác định'}`,ref_id:action._id});
  await audit({req,action:'CREATE',resource:'Action',resourceId:action._id,newValue:{title:action.title}});
  res.status(201).json({success:true,data:action});
}catch(e){next(e);}};

// ═══ ACTIONS (QA #10) ════════════════════════════════════
exports.getActions = async(req,res,next)=>{try{
  const{status,category,priority,page=1,limit=20}=req.query;
  const q={company_id:req.companyId};
  if(status)q.status=status; if(category)q.category=category; if(priority)q.priority=priority;
  const skip=(parseInt(page)-1)*parseInt(limit);
  const[actions,total,summary]=await Promise.all([
    Action.find(q).populate('owner_id','name avatar').populate('created_by','name').sort({createdAt:-1}).skip(skip).limit(parseInt(limit)),
    Action.countDocuments(q),
    Action.aggregate([{$match:{company_id:req.companyId}},{$group:{_id:'$status',count:{$sum:1}}}]),
  ]);
  res.json({success:true,data:{actions,pagination:{total,page:+page,limit:+limit},summary}});
}catch(e){next(e);}};

exports.createAction = async(req,res,next)=>{try{
  const{title,description,category='system',priority='medium',owner_id,department,due_date,alert_id,kpi_id}=req.body;
  const owner=owner_id?await User.findById(owner_id).select('name'):null;
  const action=await Action.create({company_id:req.companyId,title,description,category,priority,owner_id,owner_name:owner?.name,department,due_date,created_by:req.user._id,alert_id,kpi_id});
  if(owner_id)await Notification.create({user_id:owner_id,company_id:req.companyId,type:'action_due',title:`Bạn được giao: ${title}`,body:`Deadline: ${due_date?new Date(due_date).toLocaleDateString('vi-VN'):'Chưa xác định'}`,ref_id:action._id});
  await audit({req,action:'CREATE',resource:'Action',resourceId:action._id,newValue:{title,category,priority}});
  res.status(201).json({success:true,data:action});
}catch(e){next(e);}};

exports.updateAction = async(req,res,next)=>{try{
  const old=await Action.findOne({_id:req.params.id,company_id:req.companyId});
  if(!old) return res.status(404).json({success:false,message:'Không tìm thấy.'});
  const allowed=['title','description','status','priority','owner_id','owner_name','department','due_date','progress'];
  const update={};
  allowed.forEach(f=>{if(req.body[f]!==undefined)update[f]=req.body[f];});
  if(update.status==='completed'&&old.status!=='completed')update.completed_at=new Date();
  const action=req.body.comment
    ? await Action.findByIdAndUpdate(req.params.id,{...update,$push:{comments:{user_id:req.user._id,name:req.user.name,text:req.body.comment}}},{new:true}).populate('owner_id','name avatar')
    : await Action.findByIdAndUpdate(req.params.id,update,{new:true}).populate('owner_id','name avatar');
  await audit({req,action:'UPDATE',resource:'Action',resourceId:action._id,oldValue:{status:old.status,progress:old.progress},newValue:update});
  res.json({success:true,data:action});
}catch(e){next(e);}};

exports.deleteAction = async(req,res,next)=>{try{
  const a=await Action.findOneAndDelete({_id:req.params.id,company_id:req.companyId});
  if(!a) return res.status(404).json({success:false,message:'Không tìm thấy.'});
  await audit({req,action:'DELETE',resource:'Action',resourceId:a._id,oldValue:{title:a.title}});
  res.json({success:true,message:'Đã xoá.'});
}catch(e){next(e);}};

// ═══ KPI FRAMEWORK (QA #13) ══════════════════════════════
exports.getKpis = async(req,res,next)=>{try{
  const{period,status,category}=req.query;
  const q={company_id:req.companyId};
  if(period)q.period=period; if(status)q.status=status; if(category)q.category=category;
  const kpis=await KpiFramework.find(q).sort({createdAt:-1}).populate('owner_id','name avatar');
  res.json({success:true,data:kpis});
}catch(e){next(e);}};

exports.createKpi = async(req,res,next)=>{try{
  const{title,description,category,period,owner_id,department,key_results}=req.body;
  const owner=owner_id?await User.findById(owner_id).select('name'):null;
  const kpi=await KpiFramework.create({company_id:req.companyId,title,description,category,period,owner_id,owner_name:owner?.name,department,key_results:(key_results||[]).map(kr=>({...kr,progress:0,status:'on_track'})),created_by:req.user._id});
  await audit({req,action:'CREATE',resource:'KpiFramework',resourceId:kpi._id,newValue:{title,period}});
  res.status(201).json({success:true,data:kpi});
}catch(e){next(e);}};

exports.updateKpi = async(req,res,next)=>{try{
  const old=await KpiFramework.findOne({_id:req.params.id,company_id:req.companyId});
  if(!old) return res.status(404).json({success:false,message:'Không tìm thấy.'});
  const allowed=['title','description','status','key_results','owner_id','owner_name','department'];
  const update={};
  allowed.forEach(f=>{if(req.body[f]!==undefined)update[f]=req.body[f];});
  if(update.key_results){const tot=update.key_results.reduce((s,kr)=>s+(kr.progress||0),0);update.overall_progress=Math.round(tot/update.key_results.length);}
  const kpi=await KpiFramework.findByIdAndUpdate(req.params.id,update,{new:true}).populate('owner_id','name avatar');
  await audit({req,action:'UPDATE',resource:'KpiFramework',resourceId:kpi._id,oldValue:{status:old.status,overall_progress:old.overall_progress},newValue:update});
  if(kpi.overall_progress>=100&&old.overall_progress<100){
    const members=await Membership.find({company_id:req.companyId}).select('user_id');
    await Promise.all(members.map(m=>Notification.create({user_id:m.user_id,company_id:req.companyId,type:'kpi_milestone',title:`🏆 Objective đạt 100%: ${kpi.title}`,body:'Tất cả Key Results đã hoàn thành!',ref_id:kpi._id}).catch(()=>{})));
  }
  res.json({success:true,data:kpi});
}catch(e){next(e);}};

exports.deleteKpi = async(req,res,next)=>{try{
  const k=await KpiFramework.findOneAndDelete({_id:req.params.id,company_id:req.companyId});
  if(!k) return res.status(404).json({success:false,message:'Không tìm thấy.'});
  res.json({success:true,message:'Đã xoá.'});
}catch(e){next(e);}};

// ═══ FORECAST (QA #4) ════════════════════════════════════
exports.getForecast = async(req,res,next)=>{try{
  const{dimension,metric}=req.query;
  const q={company_id:req.companyId};
  if(dimension)q.dimension=dimension; if(metric)q.metric=metric;
  const all=await Forecast.find(q).sort({generated_at:-1});
  const seen=new Set();
  const unique=all.filter(f=>{const k=`${f.dimension}:${f.metric}`;if(seen.has(k))return false;seen.add(k);return true;});
  res.json({success:true,data:unique});
}catch(e){next(e);}};

exports.regenerateForecast = async(req,res,next)=>{try{
  const results=await generateForecasts(req.companyId);
  res.json({success:true,message:'Đã tạo lại dự báo.',data:results});
}catch(e){next(e);}};

// ═══ INSIGHTS (QA #7) ════════════════════════════════════
exports.getInsights = async(req,res,next)=>{try{
  const insights=await Insight.find({company_id:req.companyId}).sort({createdAt:-1}).limit(10);
  if(insights.length===0){const gen=await generateInsights(req.companyId);return res.json({success:true,data:gen});}
  res.json({success:true,data:insights});
}catch(e){next(e);}};

// ═══ ANALYTICS (QA #3 — Historical + Drill-down) ══════════
exports.getAnalytics = async(req,res,next)=>{try{
  const{from,to}=req.query;
  const filt=from||to?{period:{...(from&&{$gte:from}),...(to&&{$lte:to})}}:{};
  const[finance,hr,ops,strategy,healthHistory]=await Promise.all([
    FinanceMetric.find({company_id:req.companyId,...filt}).sort({period:1}),
    HrMetric.find({company_id:req.companyId,...filt}).sort({period:1}),
    OpsMetric.find({company_id:req.companyId,...filt}).sort({period:1}),
    StrategyMetric.find({company_id:req.companyId,...filt}).sort({period:1}),
    HealthScore.find({company_id:req.companyId}).sort({computed_at:1}).limit(30),
  ]);
  res.json({success:true,data:{finance,hr,ops,strategy,health_history:healthHistory}});
}catch(e){next(e);}};

// ROOT CAUSE drill-down (QA #8)
exports.getRootCause = async(req,res,next)=>{try{
  const bhi=await computeBHI(req.companyId,false);
  const{details}=bhi;
  const rootCause=[];
  const dims=[
    {key:'finance',score:bhi.finance_score,items:[
      {label:'Profit Margin',val:details.finance.metrics.profit_margin,sc:details.finance.breakdown.profit_margin,unit:'%'},
      {label:'Cash Runway',val:details.finance.metrics.cash_runway,sc:details.finance.breakdown.cash_runway,unit:'mo'},
      {label:'Revenue Growth',val:details.finance.metrics.revenue_growth,sc:details.finance.breakdown.revenue_growth,unit:'%'},
    ]},
    {key:'hr',score:bhi.hr_score,items:[
      {label:'Churn Rate',val:details.hr.metrics.churn_rate,sc:details.hr.breakdown.churn_rate,unit:'%'},
      {label:'Satisfaction',val:details.hr.metrics.satisfaction_score,sc:details.hr.breakdown.satisfaction_score,unit:'/100'},
      {label:'Hiring Rate',val:details.hr.metrics.hiring_rate,sc:details.hr.breakdown.hiring_rate,unit:'%'},
    ]},
    {key:'operations',score:bhi.ops_score,items:[
      {label:'On-time Delivery',val:details.ops.metrics.on_time_delivery_rate,sc:details.ops.breakdown.on_time_delivery,unit:'%'},
      {label:'CSAT',val:details.ops.metrics.customer_satisfaction,sc:details.ops.breakdown.customer_satisfaction,unit:'/100'},
      {label:'Efficiency',val:details.ops.metrics.operational_efficiency,sc:details.ops.breakdown.efficiency,unit:'%'},
    ]},
    {key:'strategy',score:bhi.strategy_score,items:[
      {label:'KPI Completion',val:details.strategy.metrics.kpi_completion,sc:details.strategy.breakdown.kpi_completion,unit:'%'},
      {label:'Market Growth',val:details.strategy.metrics.market_growth,sc:details.strategy.breakdown.market_growth,unit:'%'},
      {label:'OKR Progress',val:details.strategy.metrics.okr_progress,sc:details.strategy.breakdown.okr_progress,unit:'%'},
    ]},
  ];
  for(const d of dims){
    if(d.score<60){
      const worst=d.items.filter(i=>i.sc!=null).sort((a,b)=>a.sc-b.sc)[0];
      if(worst)rootCause.push({dimension:d.key,score:d.score,worst_metric:worst,all_metrics:d.items,recommendation:`${worst.label} = ${worst.val?.toFixed?worst.val.toFixed(1):worst.val}${worst.unit} đang kéo ${d.key} score xuống.`});
    }
  }
  res.json({success:true,data:{bhi_score:bhi.total_score,category:bhi.category,root_causes:rootCause,summary:rootCause.length===0?'Hệ thống ổn định.':`${rootCause.length} chiều cần cải thiện: ${rootCause.map(r=>r.dimension).join(', ')}`}});
}catch(e){next(e);}};

// ═══ BENCHMARK (QA #6) ═══════════════════════════════════
exports.getBenchmark = async(req,res,next)=>{try{
  const company=await Company.findById(req.companyId);
  const industry=company?.industry||'SaaS';
  const[benchmarks,fin,hr,ops]=await Promise.all([
    Benchmark.find({industry}),
    FinanceMetric.findOne({company_id:req.companyId}).sort({period:-1}),
    HrMetric.findOne({company_id:req.companyId}).sort({period:-1}),
    OpsMetric.findOne({company_id:req.companyId}).sort({period:-1}),
  ]);
  const cm={profit_margin:fin?.profit_margin,cash_runway:fin?.cash_runway,revenue_growth:fin?.revenue_growth,churn_rate:hr?.churn_rate,satisfaction_score:hr?.satisfaction_score,customer_satisfaction:ops?.customer_satisfaction,on_time_delivery_rate:ops?.on_time_delivery_rate};
  const comparison=benchmarks.map(b=>({metric:b.metric,unit:b.unit,company_val:cm[b.metric]??null,industry_avg:b.avg_value,p25:b.p25_value,p75:b.p75_value,performance:cm[b.metric]!=null?(cm[b.metric]>=b.p75_value?'above_avg':cm[b.metric]>=b.avg_value?'avg':'below_avg'):'no_data'}));
  res.json({success:true,data:{industry,comparison}});
}catch(e){next(e);}};

// ═══ SIMULATOR ════════════════════════════════════════════
exports.simulate = async(req,res,next)=>{try{res.json({success:true,data:await simulateBHI(req.companyId,req.body)});}catch(e){next(e);}};

// ═══ AUDIT LOG (QA #12) ══════════════════════════════════
exports.getAuditLog = async(req,res,next)=>{try{
  const{user_id,resource,action,from,to,page=1,limit=30}=req.query;
  const q={company_id:req.companyId};
  if(user_id)q.user_id=user_id; if(resource)q.resource=resource; if(action)q.action=action;
  if(from||to){q.createdAt={};if(from)q.createdAt.$gte=new Date(from);if(to)q.createdAt.$lte=new Date(to);}
  const skip=(parseInt(page)-1)*parseInt(limit);
  const[logs,total]=await Promise.all([AuditLog.find(q).sort({createdAt:-1}).skip(skip).limit(parseInt(limit)),AuditLog.countDocuments(q)]);
  res.json({success:true,data:{logs,pagination:{total,page:+page,limit:+limit}}});
}catch(e){next(e);}};

// ═══ NOTIFICATIONS ════════════════════════════════════════
exports.getNotifications = async(req,res,next)=>{try{
  const[notifications,unreadCount]=await Promise.all([Notification.find({user_id:req.user._id}).sort({createdAt:-1}).limit(30),Notification.countDocuments({user_id:req.user._id,is_read:false})]);
  res.json({success:true,data:{notifications,unread_count:unreadCount}});
}catch(e){next(e);}};

exports.markNotificationsRead = async(req,res,next)=>{try{
  await Notification.updateMany({user_id:req.user._id,is_read:false},{is_read:true});
  res.json({success:true,message:'Đã đánh dấu đã đọc.'});
}catch(e){next(e);}};

// ═══ TEAM + PERMISSIONS (QA #9 + #11) ════════════════════
exports.getTeamMembers = async(req,res,next)=>{try{
  const memberships=await Membership.find({company_id:req.companyId}).populate('user_id','name email role avatar department dept_pages last_login');
  res.json({success:true,data:memberships.map(m=>m.user_id)});
}catch(e){next(e);}};

exports.updateUserPermissions = async(req,res,next)=>{try{
  const{userId}=req.params;
  const{dept_pages,department,role}=req.body;
  const old=await User.findById(userId);
  const update={};
  if(dept_pages!==undefined)update.dept_pages=dept_pages;
  if(department)update.department=department;
  if(role)update.role=role;
  const user=await User.findByIdAndUpdate(userId,update,{new:true});
  await audit({req,action:'UPDATE_PERMISSIONS',resource:'User',resourceId:user._id,oldValue:{dept_pages:old.dept_pages,role:old.role},newValue:update});
  res.json({success:true,data:user});
}catch(e){next(e);}};

// ═══ EXPORT (QA #14) ═════════════════════════════════════
exports.exportData = async(req,res,next)=>{try{
  const{from,to}=req.query;
  const filt=from||to?{period:{...(from&&{$gte:from}),...(to&&{$lte:to})}}:{};
  const[company,bhi,finance,hr,ops,strategy,alerts,insights]=await Promise.all([
    Company.findById(req.companyId),
    computeBHI(req.companyId,false),
    FinanceMetric.find({company_id:req.companyId,...filt}).sort({period:1}),
    HrMetric.find({company_id:req.companyId,...filt}).sort({period:1}),
    OpsMetric.find({company_id:req.companyId,...filt}).sort({period:1}),
    StrategyMetric.find({company_id:req.companyId,...filt}).sort({period:1}),
    Alert.find({company_id:req.companyId,status:'active'}).limit(20),
    Insight.find({company_id:req.companyId}).sort({createdAt:-1}).limit(10),
  ]);
  await audit({req,action:'EXPORT',resource:'Report',metadata:{from,to}});
  res.json({success:true,data:{exported_at:new Date().toISOString(),exported_by:req.user.name,company:{name:company?.name,industry:company?.industry,headcount:company?.headcount},bhi,metrics:{finance,hr,ops,strategy},active_alerts:alerts,insights}});
}catch(e){next(e);}};

// ═══ AI FEATURES ═════════════════════════════════════════
exports.getAIInsights = async(req,res,next)=>{
  try{
    // Return cached DB insights if still fresh (< 6h)
    const cached = await Insight.find({
      company_id: req.companyId,
      ai_generated: true,
      expires_at: { $gt: new Date() }
    }).sort({createdAt:-1}).limit(10);
    if(cached.length > 0) return res.json({success:true,data:cached,cached:true});
    // Generate fresh — may return [] if AI fails to produce valid JSON
    const insights = await generateAIInsights(req.companyId);
    if(insights.length > 0) return res.json({success:true,data:insights,cached:false});
    // AI returned empty — serve any existing DB insights as fallback
    const fallback = await Insight.find({company_id:req.companyId}).sort({createdAt:-1}).limit(10);
    return res.json({success:true,data:fallback,cached:true,ai_error:'AI không thể tạo insights mới. Đang hiển thị dữ liệu cũ.'});
  }catch(e){
    console.error('[ctrl] getAIInsights error:', e.message);
    try{
      const fallback = await Insight.find({company_id:req.companyId}).sort({createdAt:-1}).limit(10);
      return res.json({success:true,data:fallback,cached:true,ai_error:'AI đang bận, vui lòng thử lại sau.'});
    }catch(dbErr){
      return res.status(200).json({success:true,data:[],cached:false,ai_error:'Không thể tải insights. Vui lòng thử lại.'});
    }
  }
};

exports.regenerateAIInsights = async(req,res,next)=>{
  try{
    await Insight.deleteMany({company_id:req.companyId,ai_generated:true});
    const insights = await generateAIInsights(req.companyId);
    if(insights.length > 0) return res.json({success:true,data:insights,cached:false});
    return res.json({success:true,data:[],cached:false,ai_error:'AI không trả về insights hợp lệ. Vui lòng thử lại sau.'});
  }catch(e){
    console.error('[ctrl] regenerateAIInsights error:', e.message);
    return res.status(200).json({success:true,data:[],cached:false,ai_error:'AI đang bận, vui lòng thử lại sau.'});
  }
};

exports.getAIRootCause = async(req,res,next)=>{
  try{
    const bhi = await computeBHI(req.companyId, false);
    const aiAnalysis = await generateAIRootCause(req.companyId, bhi);
    return res.json({success:true,data:{bhi_score:bhi.total_score,category:bhi.category,ai_analysis:aiAnalysis}});
  }catch(e){
    console.error('[ctrl] getAIRootCause error:', e.message);
    try{
      const bhi = await computeBHI(req.companyId, false);
      return res.json({success:true,data:{bhi_score:bhi.total_score,category:bhi.category,ai_analysis:null,error:'AI đang bận, vui lòng thử lại sau.'}});
    }catch(e2){
      return res.status(200).json({success:false,message:'Không thể tải dữ liệu. Vui lòng thử lại.',data:null});
    }
  }
};

exports.aiChat = async(req,res,next)=>{
  try{
    const{question,history=[]}=req.body;
    if(!question?.trim()) return res.status(400).json({success:false,message:'Câu hỏi không được để trống.'});
    const answer = await chatWithData(req.companyId, question.trim(), Array.isArray(history)?history:[]);
    return res.json({success:true,data:{answer,question}});
  }catch(e){
    console.error('[ctrl] aiChat error:', e.message);
    return res.json({success:true,data:{answer:'AI đang bận, vui lòng thử lại sau vài giây.',question:req.body?.question||''}});
  }
};;
