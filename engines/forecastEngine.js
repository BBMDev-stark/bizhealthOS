/**
 * Forecast Engine v6 — Linear Trend + Predictive Alerts
 * QA #4: Revenue, Cash Runway, Churn, BHI forecasting
 */
const { FinanceMetric,HrMetric,HealthScore,Forecast,Notification,Membership } = require('../models');

function linReg(data){
  const n=data.length;
  if(n<2) return{slope:0,intercept:data[0]?.y||0,r2:0};
  const sx=data.reduce((s,d)=>s+d.x,0), sy=data.reduce((s,d)=>s+d.y,0);
  const sxy=data.reduce((s,d)=>s+d.x*d.y,0), sx2=data.reduce((s,d)=>s+d.x*d.x,0);
  const slope=(n*sxy-sx*sy)/(n*sx2-sx*sx);
  const intercept=(sy-slope*sx)/n;
  const ym=sy/n;
  const ssTot=data.reduce((s,d)=>s+(d.y-ym)**2,0);
  const ssRes=data.reduce((s,d)=>s+(d.y-(intercept+slope*d.x))**2,0);
  return{slope,intercept,r2:Math.max(0,ssTot===0?1:1-ssRes/ssTot)};
}

function nextPeriods(last,count){
  const[y,m]=last.split('-').map(Number);
  return Array.from({length:count},(_,i)=>{
    const t=m+i+1,nm=((t-1)%12)+1,ny=y+Math.floor((t-1)/12);
    return`${ny}-${String(nm).padStart(2,'0')}`;
  });
}

function forecastSeries(hist,horizon=4){
  if(hist.length<2) return{predictions:[],confidence:50,slope:0};
  const data=hist.map((d,i)=>({x:i,y:d.value}));
  const{slope,intercept,r2}=linReg(data);
  const n=data.length;
  const se=Math.sqrt(data.map(d=>(d.y-(intercept+slope*d.x))**2).reduce((a,b)=>a+b,0)/Math.max(n-2,1));
  const last=hist[hist.length-1];
  const periods=nextPeriods(last.period,horizon);
  const predictions=periods.map((period,i)=>{
    const x=n+i, val=intercept+slope*x, margin=se*1.96*Math.sqrt(1+1/n);
    return{period,value:Math.round(val*100)/100,lower:Math.round((val-margin)*100)/100,upper:Math.round((val+margin)*100)/100};
  });
  return{predictions,confidence:Math.round(Math.min(95,Math.max(50,r2*100))*10)/10,slope};
}

async function generateForecasts(companyId){
  const results=[];
  const horizon=4;

  // Finance: revenue + cash_runway
  const fins=await FinanceMetric.find({company_id:companyId}).sort({period:1}).limit(18);
  if(fins.length>=2){
    for(const metric of['revenue','cash_runway','profit_margin']){
      const hist=fins.map(f=>({period:f.period,value:f[metric]??0}));
      const{predictions,confidence,slope}=forecastSeries(hist,horizon);
      const alerts=[];
      if(metric==='cash_runway') predictions.forEach(p=>{if(p.value<6)alerts.push({condition:'CASH_LOW',period:p.period,value:p.value,message:`Cash runway dự báo còn ${p.value.toFixed(1)} tháng — dưới ngưỡng an toàn`});});
      if(metric==='revenue'&&slope<0) alerts.push({condition:'REVENUE_DECLINING',period:predictions[0]?.period,value:predictions[0]?.value,message:'Doanh thu đang có xu hướng giảm liên tục'});
      const fc=await Forecast.findOneAndUpdate({company_id:companyId,dimension:'finance',metric},{company_id:companyId,dimension:'finance',metric,horizon,method:'linear_trend',confidence:confidence||75,predictions,historical_data:hist,alerts,generated_at:new Date()},{upsert:true,new:true});
      results.push(fc);
    }
  }

  // HR: churn_rate
  const hrs=await HrMetric.find({company_id:companyId}).sort({period:1}).limit(18);
  if(hrs.length>=2){
    const hist=hrs.map(h=>({period:h.period,value:h.churn_rate??0}));
    const{predictions,confidence}=forecastSeries(hist,horizon);
    const alerts=[];
    predictions.forEach(p=>{if(p.value>20)alerts.push({condition:'CHURN_HIGH',period:p.period,value:p.value,message:`Churn rate dự báo ${p.value.toFixed(1)}% — nguy hiểm`});});
    const fc=await Forecast.findOneAndUpdate({company_id:companyId,dimension:'hr',metric:'churn_rate'},{company_id:companyId,dimension:'hr',metric:'churn_rate',horizon,method:'linear_trend',confidence:confidence||75,predictions,historical_data:hist,alerts,generated_at:new Date()},{upsert:true,new:true});
    results.push(fc);
  }

  // BHI total_score
  const scores=await HealthScore.find({company_id:companyId}).sort({computed_at:1}).limit(24);
  if(scores.length>=3){
    const byM={};
    scores.forEach(s=>{const p=s.computed_at?.toISOString().slice(0,7)||s.period;if(!byM[p])byM[p]=[];byM[p].push(s.total_score);});
    const hist=Object.entries(byM).map(([period,vs])=>({period,value:Math.round(vs.reduce((a,b)=>a+b,0)/vs.length*10)/10})).sort((a,b)=>a.period.localeCompare(b.period));
    const{predictions,confidence}=forecastSeries(hist,horizon);
    const alerts=[];
    predictions.forEach(p=>{if(p.value<40)alerts.push({condition:'BHI_CRITICAL',period:p.period,value:p.value,message:`BHI dự báo ${p.value.toFixed(1)} — sẽ vào vùng Critical`});});
    const fc=await Forecast.findOneAndUpdate({company_id:companyId,dimension:'bhi',metric:'total_score'},{company_id:companyId,dimension:'bhi',metric:'total_score',horizon,method:'linear_trend',confidence:confidence||75,predictions,historical_data:hist,alerts,generated_at:new Date()},{upsert:true,new:true});
    results.push(fc);

    // Push critical forecast notifications
    const urgent=results.flatMap(f=>f.alerts||[]).filter(a=>a.condition);
    if(urgent.length>0){
      const members=await Membership.find({company_id:companyId}).select('user_id');
      await Promise.all(members.map(m=>Notification.create({user_id:m.user_id,company_id:companyId,type:'forecast_alert',title:`⚠ Dự báo cảnh báo: ${urgent[0].message}`,body:`${urgent.length} vấn đề được dự báo trong ${horizon} tháng tới.`,link:'/forecast'}).catch(()=>{})));
    }
  }
  return results;
}

module.exports = { generateForecasts, forecastSeries };
