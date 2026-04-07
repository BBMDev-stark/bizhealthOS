/**
 * BizHealth OS v6 — Enterprise Dashboard
 * All 9 pages fully implemented: Dashboard, Finance, HR, Operations,
 * Strategy, Alerts, Insights, Analytics, Benchmark, Simulator, Settings
 * Plus: Notifications panel, role-based access, real-time BHI
 *
 * Font: Plus Jakarta Sans + JetBrains Mono
 * Theme: Clean white · Navy accent · Production-grade
 */

import { useState, useEffect, useCallback, useRef } from 'react';
import Head from 'next/head';
import { useAuth } from '../contexts/AuthContext';
import { useSocket } from '../contexts/SocketContext';
import {
  dashboardAPI, metricsAPI, alertsAPI, insightsAPI,
  analyticsAPI, benchmarkAPI, simulatorAPI, companyAPI,
  notificationsAPI, healthAPI,
  importAPI, anomalyAPI, forecastAPI, actionsAPI,
  kpiAPI, auditAPI, rootCauseAPI, teamAPI, exportAPI,
  aiAPI,
} from '../services/api';

const RC = require('recharts');
const {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  RadarChart, Radar, PolarGrid, PolarAngleAxis,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend, ComposedChart,
  ReferenceLine, Cell, PieChart, Pie,
} = RC;

/* ═══════════════════════════════════════════════════════════
   DESIGN TOKENS
═══════════════════════════════════════════════════════════ */
const C = {
  navy:{900:'#040e24',800:'#0a1a3d',700:'#0f2456',600:'#1a3370',500:'#1e3e8c',
        400:'#2952b8',300:'#4f72d4',200:'#95b0f0',100:'#dce6fb',50:'#eef3fd'},
  green:{700:'#047857',600:'#059669',500:'#10b981',200:'#6ee7b7',100:'#d1fae5',50:'#ecfdf5'},
  red:{700:'#b91c1c',600:'#dc2626',500:'#ef4444',200:'#fca5a5',100:'#fee2e2',50:'#fef2f2'},
  amber:{700:'#b45309',600:'#d97706',500:'#f59e0b',200:'#fcd34d',100:'#fde68a',50:'#fffbeb'},
  violet:{700:'#6d28d9',600:'#7c3aed',500:'#8b5cf6',200:'#c4b5fd',100:'#ede9fe',50:'#f5f3ff'},
  teal:{600:'#0d9488',100:'#ccfbf1',50:'#f0fdfa'},
  n:{0:'#fff',25:'#fafafa',50:'#f6f6f6',100:'#f0f0f0',150:'#e8e8e8',
     200:'#e0e0e0',250:'#d0d0d0',300:'#b8b8b8',400:'#989898',
     500:'#717171',600:'#525252',700:'#383838',800:'#222',900:'#111'},
};
const bhiColor = s=>s>=80?C.green[600]:s>=60?C.navy[400]:s>=40?C.amber[600]:C.red[600];
const bhiLabel = s=>s>=80?'Excellent':s>=60?'Stable':s>=40?'At Risk':'Critical';
const bhiPill  = s=>s>=80?'green':s>=60?'navy':s>=40?'amber':'red';
const SEV = {
  critical:{dot:C.red[600],  bg:C.red[50],   bd:C.red[100],  txt:C.red[700],  lbl:'Critical', ico:'🔴'},
  warning: {dot:C.amber[600],bg:C.amber[50],  bd:C.amber[100],txt:C.amber[700],lbl:'Warning',  ico:'⚠️'},
  info:    {dot:C.navy[400], bg:C.navy[50],   bd:C.navy[100], txt:C.navy[600], lbl:'Info',     ico:'ℹ️'},
};
const fmt = {
  vnd:  v=>v==null?'—':`₫${(v/1e9).toFixed(2)}B`,
  vndSh:v=>v==null?'—':`${(v/1e9).toFixed(1)}B`,
  pct:  v=>v==null?'—':`${parseFloat(v).toFixed(1)}%`,
  score:v=>v==null?'—':parseFloat(v).toFixed(1),
  int:  v=>v==null?'—':Number(v).toLocaleString('vi-VN'),
  mill: v=>v==null?'—':`${(v/1e6).toFixed(1)}M`,
  date: v=>v?new Date(v).toLocaleDateString('vi-VN',{day:'2-digit',month:'2-digit',year:'numeric'}):'—',
  rel:  v=>{if(!v)return'—';const d=Date.now()-new Date(v);const m=Math.floor(d/6e4);
            if(m<1)return'Vừa xong';if(m<60)return`${m}p trước`;const h=Math.floor(m/60);
            if(h<24)return`${h}h trước`;return`${Math.floor(h/24)}d trước`;},
};
const TT = {
  contentStyle:{background:'#fff',border:`1px solid ${C.n[150]}`,borderRadius:10,
    boxShadow:'0 4px 20px rgba(10,15,30,.10)',padding:'10px 14px',fontSize:12,
    fontFamily:"'Plus Jakarta Sans',sans-serif"},
  labelStyle:{color:C.n[500],fontWeight:600,marginBottom:4},
  cursor:{stroke:C.n[100],strokeWidth:2},
};
const AX = {fill:C.n[400],fontSize:11,fontFamily:"'JetBrains Mono',monospace"};
const GR = {stroke:C.n[100],strokeDasharray:'3 3'};

/* ═══════════════════════════════════════════════════════════
   ATOMS
═══════════════════════════════════════════════════════════ */
function Spin({sz=18,col='currentColor'}) {
  return(
    <svg width={sz} height={sz} viewBox="0 0 24 24" fill="none"
      style={{animation:'__spin .7s linear infinite',display:'inline-block',flexShrink:0}}>
      <style>{`@keyframes __spin{to{transform:rotate(360deg)}}`}</style>
      <circle cx="12" cy="12" r="10" stroke={col} strokeOpacity=".15" strokeWidth="3"/>
      <path d="M12 2a10 10 0 0 1 10 10" stroke={col} strokeWidth="3" strokeLinecap="round"/>
    </svg>
  );
}

function Card({children,style={},noPad,className='',hover}) {
  const [hov,setHov]=useState(false);
  return(
    <div className={className}
      onMouseEnter={hover?()=>setHov(true):undefined}
      onMouseLeave={hover?()=>setHov(false):undefined}
      style={{background:'#fff',borderRadius:14,border:`1px solid ${C.n[150]}`,
        boxShadow:hov?'0 4px 18px rgba(10,15,30,.08)':'0 1px 3px rgba(10,15,30,.04)',
        padding:noPad?0:20,transition:'box-shadow .15s',...style}}>
      {children}
    </div>
  );
}

function SHead({title,sub,right,border=true}) {
  return(
    <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:12,
      ...(border?{paddingBottom:14,marginBottom:16,borderBottom:`1px solid ${C.n[100]}`}:{marginBottom:14})}}>
      <div>
        <h3 style={{fontWeight:700,fontSize:15,color:C.n[900],letterSpacing:'-.01em'}}>{title}</h3>
        {sub&&<p style={{fontSize:12,color:C.n[400],marginTop:2}}>{sub}</p>}
      </div>
      {right&&<div style={{flexShrink:0,display:'flex',alignItems:'center',gap:8}}>{right}</div>}
    </div>
  );
}

function Tag({children,color='gray'}) {
  const M={gray:{bg:C.n[100],tx:C.n[600]},navy:{bg:C.navy[50],tx:C.navy[500]},
    green:{bg:C.green[50],tx:C.green[600]},amber:{bg:C.amber[50],tx:C.amber[700]},
    red:{bg:C.red[50],tx:C.red[600]},violet:{bg:C.violet[50],tx:C.violet[600]},
    teal:{bg:C.teal[50],tx:C.teal[600]}};
  const s=M[color]||M.gray;
  return <span style={{background:s.bg,color:s.tx,fontSize:11,fontWeight:600,
    padding:'3px 8px',borderRadius:99,display:'inline-flex',alignItems:'center',whiteSpace:'nowrap'}}>{children}</span>;
}

function Pill({children,color='gray'}) {
  const M={gray:{bg:C.n[50],tx:C.n[600],bd:C.n[200]},navy:{bg:C.navy[50],tx:C.navy[500],bd:C.navy[100]},
    green:{bg:C.green[50],tx:C.green[600],bd:C.green[100]},amber:{bg:C.amber[50],tx:C.amber[700],bd:C.amber[100]},
    red:{bg:C.red[50],tx:C.red[600],bd:C.red[100]},violet:{bg:C.violet[50],tx:C.violet[600],bd:C.violet[100]},
    teal:{bg:C.teal[50],tx:C.teal[600],bd:C.teal[100]}};
  const s=M[color]||M.gray;
  return <span style={{background:s.bg,color:s.tx,border:`1px solid ${s.bd}`,
    fontSize:11,fontWeight:700,padding:'3px 10px',borderRadius:99,
    display:'inline-flex',alignItems:'center',whiteSpace:'nowrap'}}>{children}</span>;
}

function Btn({children,onClick,type='button',variant='primary',size='md',loading,disabled,full}) {
  const SZ={sm:{p:'6px 13px',fs:12},md:{p:'9px 18px',fs:13},lg:{p:'11px 24px',fs:14}};
  const V={
    primary:{bg:C.navy[500],tx:'#fff',sh:`0 1px 3px ${C.navy[500]}55`},
    secondary:{bg:'#fff',tx:C.n[700],bd:`1px solid ${C.n[200]}`,sh:'0 1px 2px rgba(0,0,0,.04)'},
    success:{bg:C.green[600],tx:'#fff',sh:`0 1px 3px ${C.green[600]}55`},
    danger:{bg:C.red[600],tx:'#fff',sh:`0 1px 3px ${C.red[600]}55`},
    ghost:{bg:'transparent',tx:C.n[600]},
    violet:{bg:C.violet[600],tx:'#fff',sh:`0 1px 3px ${C.violet[600]}55`},
    amber:{bg:C.amber[600],tx:'#fff',sh:`0 1px 3px ${C.amber[600]}55`},
    teal:{bg:C.teal[600],tx:'#fff',sh:`0 1px 3px ${C.teal[600]}55`},
  };
  const s=SZ[size]||SZ.md; const v=V[variant]||V.primary;
  return(
    <button type={type} onClick={onClick} disabled={disabled||loading}
      style={{display:'inline-flex',alignItems:'center',justifyContent:'center',
        gap:6,fontWeight:600,borderRadius:9,border:v.bd||'none',cursor:'pointer',
        fontFamily:"'Plus Jakarta Sans',sans-serif",transition:'all .15s',outline:'none',
        padding:s.p,fontSize:s.fs,background:v.bg,color:v.tx,boxShadow:v.sh,
        width:full?'100%':'auto',whiteSpace:'nowrap',
        opacity:(disabled||loading)?.55:1,cursor:(disabled||loading)?'not-allowed':'pointer'}}>
      {loading&&<Spin sz={14} col={(variant==='primary'||variant==='success'||variant==='danger'||variant==='violet'||variant==='amber')?'#fff':C.navy[400]}/>}
      {children}
    </button>
  );
}

function Inp({label,value,onChange,placeholder,type='text',required,hint,error,readOnly}) {
  const [foc,setFoc]=useState(false);
  return(
    <div>
      {label&&<label style={{display:'block',fontSize:12,fontWeight:600,color:C.n[600],marginBottom:5}}>{label}</label>}
      <input type={type} value={value??''} onChange={onChange} placeholder={placeholder}
        required={required} readOnly={readOnly}
        onFocus={()=>setFoc(true)} onBlur={()=>setFoc(false)}
        style={{display:'block',width:'100%',padding:'9px 12px',fontSize:13,
          fontFamily:"'Plus Jakarta Sans',sans-serif",color:C.n[900],
          background:readOnly?C.n[25]:'#fff',
          border:`1.5px solid ${error?C.red[500]:foc?C.navy[400]:C.n[200]}`,
          borderRadius:9,outline:'none',
          boxShadow:(foc&&!error)?`0 0 0 3px ${C.navy[100]}`:'none',transition:'all .15s'}}/>
      {(hint||error)&&<p style={{fontSize:11,color:error?C.red[600]:C.n[400],marginTop:4}}>{error||hint}</p>}
    </div>
  );
}

function Sel({label,value,onChange,options,hint,children,style}) {
  const [foc,setFoc]=useState(false);
  return(
    <div>
      {label&&<label style={{display:'block',fontSize:12,fontWeight:600,color:C.n[600],marginBottom:5}}>{label}</label>}
      <select value={value??''} onChange={onChange}
        onFocus={()=>setFoc(true)} onBlur={()=>setFoc(false)}
        style={{display:'block',width:style?.width||'100%',padding:'9px 12px',fontSize:13,cursor:'pointer',
          fontFamily:"'Plus Jakarta Sans',sans-serif",color:C.n[900],background:'#fff',
          border:`1.5px solid ${foc?C.navy[400]:C.n[200]}`,borderRadius:9,outline:'none',
          boxShadow:foc?`0 0 0 3px ${C.navy[100]}`:'none',transition:'all .15s',
          appearance:'none',backgroundImage:`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24'%3E%3Cpath fill='%23999' d='M7 10l5 5 5-5z'/%3E%3C/svg%3E")`,
          backgroundRepeat:'no-repeat',backgroundPosition:'right 10px center'}}>
        {options ? options.map(o=><option key={o.value} value={o.value}>{o.label}</option>) : children}
      </select>
      {hint&&<p style={{fontSize:11,color:C.n[400],marginTop:4}}>{hint}</p>}
    </div>
  );
}

function Toast({msg,type='success',onClose}) {
  useEffect(()=>{const t=setTimeout(onClose,3800);return()=>clearTimeout(t);},[]);
  const M={success:{bg:C.green[50],bd:C.green[100],ic:'✓',co:C.green[600]},
    error:{bg:C.red[50],bd:C.red[100],ic:'✕',co:C.red[600]},
    info:{bg:C.navy[50],bd:C.navy[100],ic:'i',co:C.navy[500]}};
  const c=M[type]||M.success;
  return(
    <div className="anim-in" style={{position:'fixed',bottom:24,right:24,zIndex:9999,
      display:'flex',alignItems:'flex-start',gap:12,padding:'14px 18px',borderRadius:14,maxWidth:380,
      background:c.bg,border:`1px solid ${c.bd}`,boxShadow:'0 8px 30px rgba(0,0,0,.13)'}}>
      <div style={{width:22,height:22,borderRadius:99,background:c.co,color:'#fff',
        display:'flex',alignItems:'center',justifyContent:'center',fontSize:12,fontWeight:700,flexShrink:0}}>{c.ic}</div>
      <p style={{fontSize:13,fontWeight:500,color:c.co,flex:1,lineHeight:1.55}}>{msg}</p>
      <button onClick={onClose} style={{color:c.co,opacity:.5,fontSize:14,background:'none',border:'none',cursor:'pointer',padding:0,flexShrink:0}}>✕</button>
    </div>
  );
}

function PageSkel() {
  return(
    <div style={{display:'flex',flexDirection:'column',gap:16}} className="anim-fade">
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}}>
        {[1,2,3,4].map(i=><div key={i} className="skeleton" style={{height:88,borderRadius:14}}/>)}
      </div>
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:14}}>
        {[1,2,3].map(i=><div key={i} className="skeleton" style={{height:280,borderRadius:14}}/>)}
      </div>
      <div className="skeleton" style={{height:200,borderRadius:14}}/>
    </div>
  );
}

function Empty({icon='📭',title='Không có dữ liệu',hint}) {
  return(
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',
      padding:'56px 24px',gap:10}}>
      <span style={{fontSize:44}}>{icon}</span>
      <p style={{fontWeight:700,fontSize:14,color:C.n[700]}}>{title}</p>
      {hint&&<p style={{fontSize:13,color:C.n[400],textAlign:'center',maxWidth:280}}>{hint}</p>}
    </div>
  );
}

function MiniBar({value,max=100,color,h=5}) {
  const pct=Math.min(Math.max((value||0)/(max||100)*100,0),100);
  return(
    <div style={{height:h,borderRadius:99,background:C.n[100],overflow:'hidden',minWidth:50}}>
      <div style={{height:'100%',borderRadius:99,background:color||C.navy[400],
        width:`${pct}%`,transition:'width .7s cubic-bezier(0.22,1,0.36,1)'}}/>
    </div>
  );
}

function LiveDot({color}) {
  return(
    <span style={{display:'inline-block',width:7,height:7,borderRadius:99,
      background:color||C.green[500],animation:'__livepulse 2s ease infinite'}}>
      <style>{`@keyframes __livepulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.5;transform:scale(.88)}}`}</style>
    </span>
  );
}

function KpiCard({label,value,sub,trend,accent,icon,className=''}) {
  const up=trend>0;
  return(
    <Card className={className} style={{position:'relative',overflow:'hidden'}}>
      <div style={{position:'absolute',left:0,top:14,bottom:14,width:3,borderRadius:99,background:accent||C.navy[400]}}/>
      <div style={{paddingLeft:12}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:10}}>
          <span style={{fontSize:11,fontWeight:700,color:C.n[400],textTransform:'uppercase',letterSpacing:'0.07em'}}>{label}</span>
          {icon&&<div style={{width:30,height:30,borderRadius:8,display:'flex',alignItems:'center',
            justifyContent:'center',fontSize:14,background:`${(accent||C.navy[400])}18`}}>{icon}</div>}
        </div>
        <div style={{fontFamily:"'JetBrains Mono',monospace",fontSize:22,fontWeight:700,
          color:C.n[900],letterSpacing:'-.02em',marginBottom:5}}>{value}</div>
        <div style={{display:'flex',alignItems:'center',gap:7,flexWrap:'wrap'}}>
          {sub&&<span style={{fontSize:12,color:C.n[400]}}>{sub}</span>}
          {trend!=null&&(
            <span style={{fontSize:11,fontWeight:700,padding:'2px 7px',borderRadius:99,
              background:up?C.green[50]:C.red[50],color:up?C.green[600]:C.red[600]}}>
              {up?'↑':'↓'} {Math.abs(trend).toFixed(1)}%
            </span>
          )}
        </div>
      </div>
    </Card>
  );
}

function BhiGauge({score=0,size=200}) {
  const color=bhiColor(score);
  const pct=Math.min(Math.max(score,0),100)/100;
  const W=size,H=Math.round(size*.72),CX=W/2,CY=Math.round(H*.92),R=Math.round(W*.39);
  const toXY=(deg,r)=>[CX+r*Math.cos((deg*Math.PI)/180),CY+r*Math.sin((deg*Math.PI)/180)];
  const arcD=(start,sweep)=>{const[x1,y1]=toXY(start,R),[x2,y2]=toXY(start+sweep,R);
    return `M${x1.toFixed(1)} ${y1.toFixed(1)} A${R} ${R} 0 ${sweep>180?1:0} 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;};
  const na=-205+pct*230;
  const[nx,ny]=toXY(na,R-Math.round(R*.22));
  return(
    <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:10}}>
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
        <defs>
          <linearGradient id="gg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={W} y2="0">
            <stop offset="0%"   stopColor={C.red[600]}/>
            <stop offset="33%"  stopColor={C.amber[500]}/>
            <stop offset="66%"  stopColor={C.navy[400]}/>
            <stop offset="100%" stopColor={C.green[600]}/>
          </linearGradient>
        </defs>
        <path d={arcD(155,230)} fill="none" stroke={C.n[100]} strokeWidth="11" strokeLinecap="round"/>
        <path d={arcD(155,230*pct)} fill="none" stroke="url(#gg)" strokeWidth="11" strokeLinecap="round"
          style={{transition:'all .9s cubic-bezier(0.22,1,0.36,1)'}}/>
        <circle cx={nx} cy={ny} r="6.5" fill={color} style={{transition:'all .9s cubic-bezier(0.22,1,0.36,1)'}}/>
        <circle cx={CX} cy={CY} r="3.5" fill={C.n[250]}/>
        <text x={CX} y={CY-16} textAnchor="middle" fill={C.n[900]}
          fontSize={Math.round(W*.145)} fontWeight="800" fontFamily="JetBrains Mono,monospace">{score?.toFixed(0)}</text>
        <text x={CX} y={CY+2} textAnchor="middle" fill={C.n[400]}
          fontSize={Math.round(W*.057)} fontFamily="Plus Jakarta Sans,sans-serif">/ 100</text>
      </svg>
      <Pill color={bhiPill(score)}>{bhiLabel(score)}</Pill>
    </div>
  );
}

function DataTable({heads,rows,loading,empty='Không có dữ liệu'}) {
  if(loading) return <div style={{height:80}} className="skeleton"/>;
  if(!rows?.length) return <p style={{textAlign:'center',padding:'32px 24px',color:C.n[400],fontSize:13}}>{empty}</p>;
  return(
    <div style={{overflowX:'auto'}}>
      <table style={{width:'100%',borderCollapse:'collapse',fontSize:13}}>
        <thead>
          <tr style={{background:C.n[25]}}>
            {heads.map(h=>(
              <th key={h} style={{textAlign:'left',padding:'10px 16px',fontSize:11,
                fontWeight:700,color:C.n[400],textTransform:'uppercase',letterSpacing:'0.06em',
                whiteSpace:'nowrap',borderBottom:`1px solid ${C.n[100]}`}}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row,i)=>(
            <tr key={i} style={{borderBottom:`1px solid ${C.n[50]}`}}
              onMouseEnter={e=>e.currentTarget.style.background=C.n[25]}
              onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
              {row.map((cell,j)=>(
                <td key={j} style={{padding:'10px 16px',verticalAlign:'middle'}}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AlertBanner({type='info',children}) {
  const M={info:{bg:C.navy[50],bd:C.navy[100],co:C.navy[500],ic:'ℹ'},
    warning:{bg:C.amber[50],bd:C.amber[100],co:C.amber[700],ic:'⚠'},
    error:{bg:C.red[50],bd:C.red[100],co:C.red[600],ic:'✕'},
    success:{bg:C.green[50],bd:C.green[100],co:C.green[600],ic:'✓'}};
  const s=M[type]||M.info;
  return(
    <div style={{display:'flex',gap:10,padding:'11px 14px',borderRadius:10,
      background:s.bg,border:`1px solid ${s.bd}`}}>
      <span style={{color:s.co,fontSize:13,flexShrink:0}}>{s.ic}</span>
      <div style={{fontSize:12,color:s.co,lineHeight:1.6}}>{children}</div>
    </div>
  );
}

function Divider({my=16}) {
  return <div style={{height:1,background:C.n[100],margin:`${my}px 0`}}/>;
}

/* ═══════════════════════════════════════════════════════════
   LOGIN PAGE
═══════════════════════════════════════════════════════════ */
function LoginPage() {
  const {login}=useAuth();
  const [email,setEmail]=useState('');
  const [pass,setPass]=useState('');
  const [err,setErr]=useState('');
  const [busy,setBusy]=useState(false);

  const submit=async e=>{
    e.preventDefault();setErr('');setBusy(true);
    try{await login(email,pass);}
    catch(e){setErr(e.message||'Email hoặc mật khẩu không đúng.');}
    finally{setBusy(false);}
  };

  return(
    <div style={{minHeight:'100vh',display:'flex',background:'#f4f5f9'}}>
      {/* Brand panel */}
      <div style={{width:460,flexShrink:0,display:'flex',flexDirection:'column',
        justifyContent:'space-between',padding:48,
        background:`linear-gradient(160deg,${C.navy[900]} 0%,${C.navy[700]} 55%,${C.navy[600]} 100%)`}}
        className="hidden lg:flex">
        <div style={{display:'flex',alignItems:'center',gap:12}}>
          <div style={{width:40,height:40,borderRadius:12,background:'rgba(255,255,255,.12)',
            display:'flex',alignItems:'center',justifyContent:'center',
            fontWeight:900,fontSize:18,color:'#fff'}}>B</div>
          <div>
            <div style={{color:'#fff',fontWeight:800,fontSize:16,letterSpacing:'-.02em'}}>BizHealth OS</div>
            <div style={{color:'rgba(255,255,255,.4)',fontSize:11,fontWeight:500}}>v5.0 Enterprise</div>
          </div>
        </div>
        <div>
          <div style={{color:'rgba(255,255,255,.45)',fontSize:11,fontWeight:700,
            textTransform:'uppercase',letterSpacing:'.1em',marginBottom:16}}>Business Intelligence Platform</div>
          <h1 style={{color:'#fff',fontSize:38,fontWeight:800,lineHeight:1.18,
            letterSpacing:'-.03em',marginBottom:18}}>
            Đo lường<br/>sức khỏe<br/><span style={{color:C.navy[200]}}>doanh nghiệp</span><br/>realtime.
          </h1>
          <p style={{color:'rgba(255,255,255,.45)',fontSize:14,lineHeight:1.7}}>
            Finance · HR · Operations · Strategy<br/>
            Tính điểm BHI tự động — alert thông minh.
          </p>
        </div>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12}}>
          {[['BHI Engine','Auto scoring'],['Real-time','Live updates'],['AI Insights','Trend analysis'],['11 Modules','Full coverage']].map(([v,l])=>(
            <div key={l} style={{borderRadius:12,padding:'14px 16px',background:'rgba(255,255,255,.06)'}}>
              <div style={{color:'#fff',fontWeight:800,fontSize:16,marginBottom:2}}>{v}</div>
              <div style={{color:'rgba(255,255,255,.4)',fontSize:12}}>{l}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Form */}
      <div style={{flex:1,display:'flex',alignItems:'center',justifyContent:'center',padding:32}}>
        <div style={{width:'100%',maxWidth:400}} className="anim-in">
          <div className="lg:hidden" style={{display:'flex',alignItems:'center',gap:10,marginBottom:32}}>
            <div style={{width:36,height:36,borderRadius:10,background:C.navy[500],
              display:'flex',alignItems:'center',justifyContent:'center',color:'#fff',fontWeight:900,fontSize:16}}>B</div>
            <span style={{fontWeight:800,fontSize:16,color:C.n[900]}}>BizHealth OS</span>
          </div>
          <h2 style={{fontSize:26,fontWeight:800,color:C.n[900],letterSpacing:'-.02em',marginBottom:6}}>Đăng nhập</h2>
          <p style={{fontSize:13,color:C.n[400],marginBottom:32}}>Nhập thông tin tài khoản để tiếp tục</p>
          <form onSubmit={submit} style={{display:'flex',flexDirection:'column',gap:16}}>
            <Inp label="Email" value={email} placeholder="ceo@techventure.vn" type="email" required onChange={e=>setEmail(e.target.value)}/>
            <Inp label="Mật khẩu" value={pass} placeholder="••••••••" type="password" required onChange={e=>setPass(e.target.value)}/>
            {err&&<AlertBanner type="error">{err}</AlertBanner>}
            <Btn type="submit" loading={busy} size="lg" full>{!busy&&'Đăng nhập →'}</Btn>
          </form>
          <div style={{marginTop:28,padding:'16px 18px',borderRadius:12,
            background:C.n[25],border:`1px solid ${C.n[150]}`}}>
            <p style={{fontSize:11,fontWeight:700,color:C.n[400],textTransform:'uppercase',letterSpacing:'.07em',marginBottom:10}}>Demo Accounts</p>
            <div style={{display:'grid',gridTemplateColumns:'auto 1fr',gap:'5px 14px',fontSize:12}}>
              {[['CEO/Admin','ceo@techventure.vn'],['CFO/Manager','cfo@techventure.vn'],
                ['HR Analyst','hr@techventure.vn'],['Ops Viewer','ops@techventure.vn']].map(([role,mail])=>(
                [<span key={'r'+role} style={{color:C.n[400],fontWeight:600}}>{role}</span>,
                 <span key={'m'+role} style={{fontFamily:"'JetBrains Mono',monospace",color:C.n[700]}}>{mail}</span>]
              ))}
            </div>
            <div style={{marginTop:10,paddingTop:10,borderTop:`1px solid ${C.n[150]}`}}>
              <span style={{fontSize:12,color:C.n[400]}}>Password: </span>
              <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:C.n[700],fontWeight:600}}>Admin@2025</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   DASHBOARD
═══════════════════════════════════════════════════════════ */
function DashboardPage() {
  const[data,setData]=useState(null);
  const[busy,setBusy]=useState(true);
  const{on,off}=useSocket();

  const load=useCallback(async()=>{
    try{const r=await dashboardAPI.get();setData(r.data);}
    catch{}finally{setBusy(false);}
  },[]);

  useEffect(()=>{
    load();
    const h=({bhi})=>setData(p=>p?{...p,bhi}:p);
    on('bhi_update',h);return()=>off('bhi_update',h);
  },[load,on,off]);

  if(busy)return<PageSkel/>;
  if(!data)return<Empty icon="📊" title="Không tải được dữ liệu" hint="Kiểm tra backend đang chạy"/>;

  const{bhi,revenue_trend=[],active_alerts=[],latest_hr,latest_ops}=data;
  const lastFin=revenue_trend[revenue_trend.length-1];
  const radarData=[
    {s:'Finance',v:bhi.finance_score??0},{s:'HR',v:bhi.hr_score??0},
    {s:'Ops',v:bhi.ops_score??0},{s:'Strategy',v:bhi.strategy_score??0},
  ];

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {/* KPIs */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}}>
        <KpiCard className="anim-in"   label="BHI Score"       value={fmt.score(bhi.total_score)}         sub={bhiLabel(bhi.total_score)} accent={bhiColor(bhi.total_score)} icon="◎"/>
        <KpiCard className="anim-in-1" label="Doanh thu tháng" value={fmt.vnd(lastFin?.revenue)}          sub={`Kỳ ${lastFin?.period??'—'}`} trend={lastFin?.revenue_growth} accent={C.navy[400]} icon="₫"/>
        <KpiCard className="anim-in-2" label="Nhân viên"       value={fmt.int(latest_hr?.employee_count)} sub={`Churn ${fmt.pct(latest_hr?.churn_rate)}`} accent={C.violet[600]} icon="人"/>
        <KpiCard className="anim-in-3" label="CSAT"            value={fmt.score(latest_ops?.customer_satisfaction)??'—'} sub={`NPS ${latest_ops?.nps_score??'—'}`} accent={C.green[600]} icon="★"/>
      </div>

      {/* BHI + Radar + Alerts */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr 1fr',gap:14}}>
        {/* BHI Breakdown */}
        <Card className="anim-in-1" style={{display:'flex',flexDirection:'column',alignItems:'center'}}>
          <SHead title="Business Health Index" sub="Điểm sức khoẻ tổng thể"/>
          <BhiGauge score={bhi.total_score??0}/>
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginTop:14,width:'100%'}}>
            {[{l:'Finance',s:bhi.finance_score,c:C.navy[400]},{l:'HR',s:bhi.hr_score,c:C.violet[600]},
              {l:'Ops',s:bhi.ops_score,c:C.green[600]},{l:'Strategy',s:bhi.strategy_score,c:C.amber[600]}].map(({l,s,c})=>(
              <div key={l} style={{borderRadius:10,padding:'10px 12px',background:C.n[25],border:`1px solid ${C.n[100]}`}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:5}}>
                  <span style={{fontSize:11,fontWeight:600,color:C.n[400]}}>{l}</span>
                  <span style={{fontSize:12,fontWeight:700,color:c,fontFamily:"'JetBrains Mono',monospace"}}>{fmt.score(s)}</span>
                </div>
                <MiniBar value={s??0} color={c} h={3}/>
              </div>
            ))}
          </div>
        </Card>

        {/* Radar */}
        <Card className="anim-in-2">
          <SHead title="Health Radar" sub="Tổng quan 4 chiều đo lường"/>
          <ResponsiveContainer width="100%" height={248}>
            <RadarChart data={radarData} margin={{top:8,right:24,bottom:8,left:24}}>
              <PolarGrid stroke={C.n[100]}/>
              <PolarAngleAxis dataKey="s" tick={{fill:C.n[500],fontSize:11,fontFamily:"'Plus Jakarta Sans',sans-serif",fontWeight:600}}/>
              <Radar dataKey="v" stroke={C.navy[400]} fill={C.navy[400]} fillOpacity={0.1} strokeWidth={2.5}
                dot={{fill:C.navy[400],r:3}}/>
              <Tooltip {...TT} formatter={v=>[`${v?.toFixed(1)}`,'']}/>
            </RadarChart>
          </ResponsiveContainer>
        </Card>

        {/* Alerts */}
        <Card className="anim-in-3" noPad>
          <div style={{padding:'18px 18px 14px',borderBottom:`1px solid ${C.n[100]}`}}>
            <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
              <div>
                <h3 style={{fontWeight:700,fontSize:15,color:C.n[900]}}>Cảnh báo</h3>
                <p style={{fontSize:12,color:C.n[400],marginTop:2}}>{active_alerts.length} đang hoạt động</p>
              </div>
              {active_alerts.length>0&&<span style={{width:24,height:24,borderRadius:99,background:C.red[600],
                color:'#fff',fontSize:11,fontWeight:700,display:'flex',alignItems:'center',
                justifyContent:'center'}}>{active_alerts.length}</span>}
            </div>
          </div>
          <div style={{overflowY:'auto',maxHeight:288}}>
            {active_alerts.length===0?(
              <div style={{textAlign:'center',padding:'28px 18px'}}>
                <div style={{fontSize:28,marginBottom:8,color:'#059669'}}>◎</div>
                <p style={{fontSize:13,color:C.n[400]}}>Không có cảnh báo</p>
              </div>
            ):active_alerts.map(a=>{
              const s=SEV[a.severity]||SEV.info;
              return(
                <div key={a._id} style={{display:'flex',alignItems:'flex-start',gap:12,
                  padding:'12px 18px',borderBottom:`1px solid ${C.n[50]}`}}
                  onMouseEnter={e=>e.currentTarget.style.background=C.n[25]}
                  onMouseLeave={e=>e.currentTarget.style.background='transparent'}>
                  <div style={{width:7,height:7,borderRadius:99,background:s.dot,marginTop:4,flexShrink:0}}/>
                  <div style={{flex:1,minWidth:0}}>
                    <p style={{fontSize:12,fontWeight:600,color:C.n[800],
                      overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.title}</p>
                    <p style={{fontSize:11,color:C.n[400],marginTop:1,
                      overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.message}</p>
                  </div>
                  <span style={{flexShrink:0,fontSize:10,fontWeight:700,padding:'2px 8px',
                    borderRadius:99,background:s.bg,color:s.txt}}>{s.lbl}</span>
                </div>
              );
            })}
          </div>
        </Card>
      </div>

      {/* Revenue trend */}
      <Card className="anim-in-4">
        <SHead title="Revenue Trend" sub={`${revenue_trend.length} kỳ gần nhất — tỷ VND`}
          right={<Tag color="navy">{lastFin?.period}</Tag>}/>
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={revenue_trend} margin={{left:0,right:8}}>
            <defs>
              <linearGradient id="rg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor={C.navy[400]} stopOpacity={0.15}/>
                <stop offset="100%" stopColor={C.navy[400]} stopOpacity={0}/>
              </linearGradient>
              <linearGradient id="eg" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor={C.red[600]} stopOpacity={0.10}/>
                <stop offset="100%" stopColor={C.red[600]} stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid {...GR}/>
            <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
            <YAxis tickFormatter={v=>`${(v/1e9).toFixed(1)}B`} tick={AX} axisLine={false} tickLine={false} width={46}/>
            <Tooltip {...TT} formatter={(v,n)=>[fmt.vnd(v),n==='revenue'?'Doanh thu':'Chi phí']}/>
            <Area type="monotone" dataKey="revenue"  stroke={C.navy[400]} strokeWidth={2.5} fill="url(#rg)" name="revenue"  dot={false} activeDot={{r:4,fill:C.navy[400]}}/>
            <Area type="monotone" dataKey="expenses" stroke={C.red[600]}  strokeWidth={2}   fill="url(#eg)" name="expenses" dot={false} activeDot={{r:4,fill:C.red[600]}}/>
            <Legend formatter={n=>n==='revenue'?'Doanh thu':'Chi phí'} iconType="circle" iconSize={8}
              wrapperStyle={{fontSize:12,color:C.n[400],fontFamily:"'Plus Jakarta Sans',sans-serif",paddingTop:8}}/>
          </AreaChart>
        </ResponsiveContainer>
      </Card>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   FINANCE PAGE
═══════════════════════════════════════════════════════════ */
function FinancePage() {
  const[metrics,setMetrics]=useState([]);
  const[busy,setBusy]=useState(true);
  const[form,setForm]=useState({period:'',revenue:'',expenses:'',cash_runway:'',revenue_growth:'',cac:'',ltv:''});
  const[saving,setSaving]=useState(false);
  const[toast,setToast]=useState(null);
  const f=k=>e=>setForm(p=>({...p,[k]:e.target.value}));

  const load=async()=>{setBusy(true);try{const r=await metricsAPI.getFinance(12);setMetrics(r.data||[]);}catch{}finally{setBusy(false);}};
  useEffect(()=>{load();},[]);

  const save=async e=>{
    e.preventDefault();setSaving(true);
    try{
      await metricsAPI.addFinance({period:form.period,revenue:+form.revenue,expenses:+form.expenses,
        cash_runway:+form.cash_runway,revenue_growth:+form.revenue_growth,cac:+form.cac,ltv:+form.ltv});
      setToast({msg:'Đã lưu dữ liệu tài chính!',type:'success'});
      setForm({period:'',revenue:'',expenses:'',cash_runway:'',revenue_growth:'',cac:'',ltv:''});
      load();
    }catch(e){setToast({msg:e.message||'Lỗi khi lưu',type:'error'});}finally{setSaving(false);}
  };

  if(busy)return<PageSkel/>;
  const latest=metrics[metrics.length-1];
  const prev=metrics[metrics.length-2];

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}

      {/* KPIs */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}}>
        <KpiCard className="anim-in"   label="Doanh thu"     value={fmt.vnd(latest?.revenue)}       trend={latest?.revenue_growth}    accent={C.navy[400]} icon="₫"/>
        <KpiCard className="anim-in-1" label="Profit Margin" value={fmt.pct(latest?.profit_margin)} sub="Biên lợi nhuận thuần"         accent={C.green[600]} icon="%"/>
        <KpiCard className="anim-in-2" label="Cash Runway"   value={latest?.cash_runway?`${latest.cash_runway} tháng`:'—'}
          sub={latest?.cash_runway<6?'Dưới ngưỡng an toàn':'Đủ vốn'} accent={latest?.cash_runway<6?C.red[600]:C.amber[600]} icon="🏦"/>
        <KpiCard className="anim-in-3" label="LTV / CAC"     value={latest&&latest.cac>0?`${(latest.ltv/latest.cac).toFixed(1)}x`:'—'}
          sub={`CAC ${fmt.mill(latest?.cac)}`} accent={C.violet[600]} icon="⚡"/>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <Card>
          <SHead title="Profit Margin" sub="% lợi nhuận theo kỳ"/>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis tickFormatter={v=>`${v.toFixed(0)}%`} tick={AX} axisLine={false} tickLine={false} width={40}/>
              <Tooltip {...TT} formatter={v=>[`${(+v).toFixed(2)}%`,'Profit Margin']}/>
              <Line type="monotone" dataKey="profit_margin" stroke={C.green[600]} strokeWidth={2.5} dot={false} activeDot={{r:4}}/>
            </LineChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <SHead title="Doanh thu & Chi phí" sub="Tỷ VND theo kỳ"/>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={metrics} margin={{left:0,right:8}} barGap={3}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis tickFormatter={v=>`${(v/1e9).toFixed(0)}B`} tick={AX} axisLine={false} tickLine={false} width={40}/>
              <Tooltip {...TT} formatter={(v,n)=>[fmt.vnd(v),n==='revenue'?'Doanh thu':'Chi phí']}/>
              <Bar dataKey="revenue"  fill={C.navy[300]}          radius={[5,5,0,0]} maxBarSize={26} name="revenue"/>
              <Bar dataKey="expenses" fill={`${C.red[500]}88`}   radius={[5,5,0,0]} maxBarSize={26} name="expenses"/>
              <Legend formatter={n=>n==='revenue'?'Doanh thu':'Chi phí'} iconType="circle" iconSize={8}
                wrapperStyle={{fontSize:12,color:C.n[400],fontFamily:"'Plus Jakarta Sans',sans-serif",paddingTop:8}}/>
            </BarChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* LTV vs CAC trend */}
      {metrics.some(m=>m.ltv&&m.cac)&&(
        <Card>
          <SHead title="LTV vs CAC" sub="Lifetime Value so với Customer Acquisition Cost — VND"/>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis tickFormatter={v=>`${(v/1e6).toFixed(1)}M`} tick={AX} axisLine={false} tickLine={false} width={50}/>
              <Tooltip {...TT} formatter={(v,n)=>[fmt.mill(v),n==='ltv'?'LTV':'CAC']}/>
              <Line type="monotone" dataKey="ltv" stroke={C.green[600]}  strokeWidth={2.5} dot={false} activeDot={{r:4}} name="ltv"/>
              <Line type="monotone" dataKey="cac" stroke={C.amber[600]}  strokeWidth={2}   dot={false} activeDot={{r:4}} name="cac"/>
              <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:12,color:C.n[400],fontFamily:"'Plus Jakarta Sans',sans-serif",paddingTop:8}}/>
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {/* History table */}
      <Card noPad>
        <div style={{padding:'18px 20px 14px',borderBottom:`1px solid ${C.n[100]}`}}>
          <h3 style={{fontWeight:700,fontSize:15,color:C.n[900]}}>Lịch sử tài chính</h3>
          <p style={{fontSize:12,color:C.n[400],marginTop:2}}>{metrics.length} kỳ gần nhất</p>
        </div>
        <DataTable
          heads={['Kỳ','Doanh thu','Chi phí','Profit Margin','Cash Runway','CAC','LTV']}
          rows={[...metrics].reverse().slice(0,8).map(m=>[
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,fontWeight:600,color:C.n[700]}}>{m.period}</span>,
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12}}>{fmt.vnd(m.revenue)}</span>,
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:C.n[500]}}>{fmt.vndSh(m.expenses)}</span>,
            <Pill color={m.profit_margin>=20?'green':m.profit_margin>=10?'navy':'amber'}>{fmt.pct(m.profit_margin)}</Pill>,
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:m.cash_runway<6?C.red[600]:C.n[700]}}>{m.cash_runway} tháng</span>,
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:C.n[600]}}>{fmt.mill(m.cac)}</span>,
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:C.n[600]}}>{fmt.mill(m.ltv)}</span>,
          ])}
        />
      </Card>

      {/* Input form */}
      <Card>
        <SHead title="Nhập dữ liệu tài chính" sub="Thêm mới hoặc cập nhật kỳ báo cáo (upsert theo kỳ)"/>
        <form onSubmit={save}>
          <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14,marginBottom:14}}>
            <Inp label="Kỳ báo cáo *"       value={form.period}         placeholder="2025-04"    onChange={f('period')} required/>
            <Inp label="Doanh thu (VND)"     value={form.revenue}        placeholder="5000000000" onChange={f('revenue')} type="number"/>
            <Inp label="Chi phí (VND)"       value={form.expenses}       placeholder="3800000000" onChange={f('expenses')} type="number"/>
            <Inp label="Cash Runway (tháng)" value={form.cash_runway}    placeholder="9.5"        onChange={f('cash_runway')} type="number"/>
            <Inp label="Revenue Growth %"    value={form.revenue_growth} placeholder="8.7"        onChange={f('revenue_growth')} type="number"/>
            <Inp label="CAC (VND)"           value={form.cac}            placeholder="960000"     onChange={f('cac')} type="number"/>
            <Inp label="LTV (VND)"           value={form.ltv}            placeholder="24000000"   onChange={f('ltv')} type="number"/>
          </div>
          <Divider my={12}/>
          <div style={{display:'flex',alignItems:'center',gap:12}}>
            <Btn type="submit" loading={saving}>Lưu dữ liệu</Btn>
            <span style={{fontSize:12,color:C.n[400]}}>Profit margin tự động tính từ doanh thu và chi phí</span>
          </div>
        </form>
      </Card>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   HR PAGE
═══════════════════════════════════════════════════════════ */
function HrPage() {
  const[metrics,setMetrics]=useState([]);
  const[busy,setBusy]=useState(true);
  const[form,setForm]=useState({period:'',employee_count:'',churn_rate:'',hiring_rate:'',satisfaction_score:'',avg_salary:''});
  const[saving,setSaving]=useState(false);
  const[toast,setToast]=useState(null);
  const f=k=>e=>setForm(p=>({...p,[k]:e.target.value}));

  const load=async()=>{setBusy(true);try{const r=await metricsAPI.getHr(12);setMetrics(r.data||[]);}catch{}finally{setBusy(false);}};
  useEffect(()=>{load();},[]);

  const save=async e=>{
    e.preventDefault();setSaving(true);
    try{
      await metricsAPI.addHr({period:form.period,employee_count:+form.employee_count,
        churn_rate:+form.churn_rate,hiring_rate:+form.hiring_rate,
        satisfaction_score:+form.satisfaction_score,avg_salary:+form.avg_salary});
      setToast({msg:'Đã lưu dữ liệu HR!',type:'success'});
      setForm({period:'',employee_count:'',churn_rate:'',hiring_rate:'',satisfaction_score:'',avg_salary:''});
      load();
    }catch(e){setToast({msg:e.message,type:'error'});}finally{setSaving(false);}
  };

  if(busy)return<PageSkel/>;
  const latest=metrics[metrics.length-1];

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}}>
        <KpiCard className="anim-in"   label="Tổng nhân viên"   value={fmt.int(latest?.employee_count)} sub={`Kỳ ${latest?.period??'—'}`}     accent={C.violet[600]} icon="人"/>
        <KpiCard className="anim-in-1" label="Churn Rate"       value={fmt.pct(latest?.churn_rate)}     sub={latest?.churn_rate>20?'⚠ Vượt ngưỡng':'Trong tầm kiểm soát'} accent={latest?.churn_rate>20?C.red[600]:C.amber[600]} icon="↩"/>
        <KpiCard className="anim-in-2" label="Hiring Rate"      value={fmt.pct(latest?.hiring_rate)}    sub="Tỉ lệ tuyển dụng mới"             accent={C.teal[600]} icon="➕"/>
        <KpiCard className="anim-in-3" label="Satisfaction"     value={`${fmt.score(latest?.satisfaction_score)}/100`} sub={latest?.satisfaction_score>=70?'Tốt':'Cần cải thiện'} accent={C.green[600]} icon="★"/>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <Card>
          <SHead title="Churn Rate Trend" sub="% nhân sự rời công ty — ngưỡng an toàn 20%"/>
          <ResponsiveContainer width="100%" height={200}>
            <AreaChart data={metrics} margin={{left:0,right:8}}>
              <defs>
                <linearGradient id="cg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%"   stopColor={C.red[600]} stopOpacity={0.12}/>
                  <stop offset="100%" stopColor={C.red[600]} stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis tickFormatter={v=>`${v}%`} tick={AX} axisLine={false} tickLine={false} width={35}/>
              <ReferenceLine y={20} stroke={C.red[200]} strokeDasharray="4 4" label={{value:'Ngưỡng',fill:C.red[500],fontSize:10}}/>
              <Tooltip {...TT} formatter={v=>[`${(+v).toFixed(1)}%`,'Churn']}/>
              <Area type="monotone" dataKey="churn_rate" stroke={C.red[600]} strokeWidth={2.5} fill="url(#cg)" dot={false} activeDot={{r:4}}/>
            </AreaChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <SHead title="Satisfaction Score" sub="Điểm hài lòng nhân viên (0–100)"/>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis domain={[0,100]} tick={AX} axisLine={false} tickLine={false} width={35}/>
              <ReferenceLine y={70} stroke={C.green[200]} strokeDasharray="4 4" label={{value:'Target',fill:C.green[600],fontSize:10}}/>
              <Tooltip {...TT} formatter={v=>[`${v}/100`,'Satisfaction']}/>
              <Line type="monotone" dataKey="satisfaction_score" stroke={C.green[600]} strokeWidth={2.5} dot={{fill:C.green[600],r:3}} activeDot={{r:5}}/>
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Headcount + Salary trend */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <Card>
          <SHead title="Headcount" sub="Số nhân viên theo kỳ"/>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis tick={AX} axisLine={false} tickLine={false} width={40}/>
              <Tooltip {...TT} formatter={v=>[fmt.int(v),'Nhân viên']}/>
              <Bar dataKey="employee_count" fill={C.violet[500]} radius={[5,5,0,0]} maxBarSize={28} name="Nhân viên"/>
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <SHead title="Lương trung bình" sub="VND / tháng theo kỳ"/>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis tickFormatter={v=>`${(v/1e6).toFixed(0)}M`} tick={AX} axisLine={false} tickLine={false} width={42}/>
              <Tooltip {...TT} formatter={v=>[fmt.mill(v),'Lương TB']}/>
              <Line type="monotone" dataKey="avg_salary" stroke={C.navy[400]} strokeWidth={2.5} dot={false} activeDot={{r:4}}/>
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Table */}
      <Card noPad>
        <div style={{padding:'18px 20px 14px',borderBottom:`1px solid ${C.n[100]}`}}>
          <h3 style={{fontWeight:700,fontSize:15,color:C.n[900]}}>Lịch sử nhân sự</h3>
        </div>
        <DataTable
          heads={['Kỳ','Nhân viên','Churn %','Hiring %','Satisfaction','Lương TB']}
          rows={[...metrics].reverse().slice(0,8).map(m=>[
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,fontWeight:600,color:C.n[700]}}>{m.period}</span>,
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12}}>{fmt.int(m.employee_count)}</span>,
            <Pill color={m.churn_rate>20?'red':'amber'}>{fmt.pct(m.churn_rate)}</Pill>,
            <div style={{display:'flex',alignItems:'center',gap:8}}>
              <MiniBar value={m.hiring_rate} max={30} color={C.teal[600]}/>
              <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",color:C.n[700]}}>{fmt.pct(m.hiring_rate)}</span>
            </div>,
            <div style={{display:'flex',alignItems:'center',gap:8}}>
              <MiniBar value={m.satisfaction_score} color={C.green[600]}/>
              <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",color:C.n[700]}}>{m.satisfaction_score}</span>
            </div>,
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:C.n[600]}}>{fmt.mill(m.avg_salary)}</span>,
          ])}
        />
      </Card>

      <Card>
        <SHead title="Nhập dữ liệu HR" sub="Cập nhật chỉ số nhân sự theo kỳ"/>
        <form onSubmit={save}>
          <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:14}}>
            <Inp label="Kỳ báo cáo *"        value={form.period}             placeholder="2025-04"  onChange={f('period')} required/>
            <Inp label="Tổng nhân viên"       value={form.employee_count}     placeholder="185"      onChange={f('employee_count')} type="number"/>
            <Inp label="Churn Rate %"         value={form.churn_rate}         placeholder="11.0"     onChange={f('churn_rate')} type="number"/>
            <Inp label="Hiring Rate %"        value={form.hiring_rate}        placeholder="9.5"      onChange={f('hiring_rate')} type="number"/>
            <Inp label="Satisfaction (0–100)" value={form.satisfaction_score} placeholder="76"       onChange={f('satisfaction_score')} type="number"/>
            <Inp label="Lương TB (VND)"       value={form.avg_salary}         placeholder="25800000" onChange={f('avg_salary')} type="number"/>
          </div>
          <Divider my={12}/>
          <Btn type="submit" loading={saving}>Lưu dữ liệu HR</Btn>
        </form>
      </Card>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   OPERATIONS PAGE
═══════════════════════════════════════════════════════════ */
function OpsPage() {
  const[metrics,setMetrics]=useState([]);
  const[busy,setBusy]=useState(true);
  const[form,setForm]=useState({period:'',project_completion_rate:'',on_time_delivery_rate:'',
    customer_satisfaction:'',operational_efficiency:'',nps_score:'',support_ticket_resolution:''});
  const[saving,setSaving]=useState(false);
  const[toast,setToast]=useState(null);
  const f=k=>e=>setForm(p=>({...p,[k]:e.target.value}));

  const load=async()=>{setBusy(true);try{const r=await metricsAPI.getOps(12);setMetrics(r.data||[]);}catch{}finally{setBusy(false);}};
  useEffect(()=>{load();},[]);

  const save=async e=>{
    e.preventDefault();setSaving(true);
    try{
      await metricsAPI.addOps({
        period:form.period,
        project_completion_rate:+form.project_completion_rate,
        on_time_delivery_rate:+form.on_time_delivery_rate,
        customer_satisfaction:+form.customer_satisfaction,
        operational_efficiency:+form.operational_efficiency,
        nps_score:+form.nps_score,
        support_ticket_resolution:+form.support_ticket_resolution,
      });
      setToast({msg:'Đã lưu dữ liệu Operations!',type:'success'});
      setForm({period:'',project_completion_rate:'',on_time_delivery_rate:'',
        customer_satisfaction:'',operational_efficiency:'',nps_score:'',support_ticket_resolution:''});
      load();
    }catch(e){setToast({msg:e.message,type:'error'});}finally{setSaving(false);}
  };

  if(busy)return<PageSkel/>;
  const latest=metrics[metrics.length-1];

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}}>
        <KpiCard className="anim-in"   label="CSAT Score"       value={`${fmt.score(latest?.customer_satisfaction)??'—'}/100`} sub="Điểm hài lòng khách hàng" accent={C.green[600]} icon="★"/>
        <KpiCard className="anim-in-1" label="NPS"              value={fmt.score(latest?.nps_score)} sub={latest?.nps_score>=50?'Xuất sắc':latest?.nps_score>=30?'Tốt':'Cần cải thiện'} accent={C.navy[400]} icon="🏆"/>
        <KpiCard className="anim-in-2" label="On-time Delivery" value={fmt.pct(latest?.on_time_delivery_rate)} sub="Tỉ lệ giao đúng hạn" accent={C.teal[600]} icon="📦"/>
        <KpiCard className="anim-in-3" label="Ops Efficiency"   value={fmt.pct(latest?.operational_efficiency)} sub="Hiệu quả vận hành" accent={C.amber[600]} icon="⚙"/>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <Card>
          <SHead title="CSAT & NPS Trend" sub="Điểm hài lòng khách hàng theo kỳ"/>
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis yAxisId="l" domain={[0,100]} tick={AX} axisLine={false} tickLine={false} width={35}/>
              <YAxis yAxisId="r" orientation="right" domain={[-100,100]} tick={AX} axisLine={false} tickLine={false} width={40}/>
              <Tooltip {...TT}/>
              <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:12,color:C.n[400],paddingTop:8}}/>
              <Area yAxisId="l" type="monotone" dataKey="customer_satisfaction" stroke={C.green[600]} fill={`${C.green[600]}15`} strokeWidth={2.5} dot={false} name="CSAT" activeDot={{r:4}}/>
              <Line yAxisId="r" type="monotone" dataKey="nps_score" stroke={C.navy[400]} strokeWidth={2} dot={false} name="NPS" activeDot={{r:4}} strokeDasharray="5 3"/>
            </ComposedChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <SHead title="Delivery & Efficiency" sub="% On-time delivery & Operational efficiency"/>
          <ResponsiveContainer width="100%" height={200}>
            <LineChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis domain={[0,100]} tickFormatter={v=>`${v}%`} tick={AX} axisLine={false} tickLine={false} width={35}/>
              <Tooltip {...TT} formatter={v=>[`${(+v).toFixed(1)}%`]}/>
              <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:12,color:C.n[400],paddingTop:8}}/>
              <Line type="monotone" dataKey="on_time_delivery_rate"   stroke={C.teal[600]}  strokeWidth={2.5} dot={false} activeDot={{r:4}} name="On-time Delivery"/>
              <Line type="monotone" dataKey="operational_efficiency"  stroke={C.amber[600]} strokeWidth={2}   dot={false} activeDot={{r:4}} name="Ops Efficiency"/>
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Project completion + Support */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        <Card>
          <SHead title="Project Completion Rate" sub="% dự án hoàn thành theo kỳ"/>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis domain={[0,100]} tickFormatter={v=>`${v}%`} tick={AX} axisLine={false} tickLine={false} width={35}/>
              <Tooltip {...TT} formatter={v=>[`${(+v).toFixed(1)}%`,'Completion']}/>
              <Bar dataKey="project_completion_rate" fill={C.navy[300]} radius={[5,5,0,0]} maxBarSize={28} name="Completion"/>
            </BarChart>
          </ResponsiveContainer>
        </Card>
        <Card>
          <SHead title="Support Ticket Resolution" sub="% ticket được giải quyết trong SLA"/>
          <ResponsiveContainer width="100%" height={180}>
            <AreaChart data={metrics} margin={{left:0,right:8}}>
              <defs>
                <linearGradient id="stg" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%"   stopColor={C.teal[600]} stopOpacity={0.15}/>
                  <stop offset="100%" stopColor={C.teal[600]} stopOpacity={0}/>
                </linearGradient>
              </defs>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis domain={[0,100]} tickFormatter={v=>`${v}%`} tick={AX} axisLine={false} tickLine={false} width={35}/>
              <Tooltip {...TT} formatter={v=>[`${(+v).toFixed(1)}%`,'Support Resolution']}/>
              <Area type="monotone" dataKey="support_ticket_resolution" stroke={C.teal[600]} fill="url(#stg)" strokeWidth={2.5} dot={false} activeDot={{r:4}}/>
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Table */}
      <Card noPad>
        <div style={{padding:'18px 20px 14px',borderBottom:`1px solid ${C.n[100]}`}}>
          <h3 style={{fontWeight:700,fontSize:15,color:C.n[900]}}>Lịch sử Operations</h3>
        </div>
        <DataTable
          heads={['Kỳ','CSAT','NPS','On-time %','Ops Eff.%','Proj.Comp%','Support%']}
          rows={[...metrics].reverse().slice(0,8).map(m=>[
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,fontWeight:600,color:C.n[700]}}>{m.period}</span>,
            <Pill color={m.customer_satisfaction>=80?'green':m.customer_satisfaction>=60?'navy':'amber'}>{fmt.score(m.customer_satisfaction)}/100</Pill>,
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,
              color:m.nps_score>=50?C.green[600]:m.nps_score>=30?C.navy[400]:C.amber[600]}}>{m.nps_score}</span>,
            <div style={{display:'flex',alignItems:'center',gap:7}}>
              <MiniBar value={m.on_time_delivery_rate} color={C.teal[600]}/>
              <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace"}}>{fmt.pct(m.on_time_delivery_rate)}</span>
            </div>,
            <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",color:C.n[600]}}>{fmt.pct(m.operational_efficiency)}</span>,
            <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",color:C.n[600]}}>{fmt.pct(m.project_completion_rate)}</span>,
            <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",color:C.n[600]}}>{fmt.pct(m.support_ticket_resolution)}</span>,
          ])}
        />
      </Card>

      <Card>
        <SHead title="Nhập dữ liệu Operations" sub="Cập nhật chỉ số vận hành theo kỳ"/>
        <form onSubmit={save}>
          <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:14}}>
            <Inp label="Kỳ báo cáo *"                 value={form.period}                       placeholder="2025-04" onChange={f('period')} required/>
            <Inp label="CSAT Score (0–100)"            value={form.customer_satisfaction}        placeholder="82"      onChange={f('customer_satisfaction')} type="number"/>
            <Inp label="NPS Score (-100–100)"          value={form.nps_score}                    placeholder="55"      onChange={f('nps_score')} type="number"/>
            <Inp label="On-time Delivery %"            value={form.on_time_delivery_rate}        placeholder="91.5"    onChange={f('on_time_delivery_rate')} type="number"/>
            <Inp label="Operational Efficiency %"      value={form.operational_efficiency}       placeholder="78.0"    onChange={f('operational_efficiency')} type="number"/>
            <Inp label="Project Completion %"          value={form.project_completion_rate}      placeholder="88.0"    onChange={f('project_completion_rate')} type="number"/>
            <Inp label="Support Ticket Resolution %"   value={form.support_ticket_resolution}   placeholder="94.5"    onChange={f('support_ticket_resolution')} type="number"/>
          </div>
          <Divider my={12}/>
          <Btn type="submit" loading={saving} variant="teal">Lưu dữ liệu Ops</Btn>
        </form>
      </Card>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   STRATEGY PAGE
═══════════════════════════════════════════════════════════ */
function StrategyPage() {
  const[metrics,setMetrics]=useState([]);
  const[busy,setBusy]=useState(true);
  const[form,setForm]=useState({period:'',market_growth:'',kpi_completion:'',
    product_score:'',competitive_index:'',okr_progress:''});
  const[saving,setSaving]=useState(false);
  const[toast,setToast]=useState(null);
  const f=k=>e=>setForm(p=>({...p,[k]:e.target.value}));

  const load=async()=>{setBusy(true);try{const r=await metricsAPI.getStrategy(12);setMetrics(r.data||[]);}catch{}finally{setBusy(false);}};
  useEffect(()=>{load();},[]);

  const save=async e=>{
    e.preventDefault();setSaving(true);
    try{
      await metricsAPI.addStrategy({
        period:form.period,
        market_growth:+form.market_growth,kpi_completion:+form.kpi_completion,
        product_score:+form.product_score,competitive_index:+form.competitive_index,
        okr_progress:+form.okr_progress,
      });
      setToast({msg:'Đã lưu dữ liệu Strategy!',type:'success'});
      setForm({period:'',market_growth:'',kpi_completion:'',product_score:'',competitive_index:'',okr_progress:''});
      load();
    }catch(e){setToast({msg:e.message,type:'error'});}finally{setSaving(false);}
  };

  if(busy)return<PageSkel/>;
  const latest=metrics[metrics.length-1];

  // OKR and KPI gauge data
  const gaugeData=[
    {name:'KPI Completion', value:latest?.kpi_completion??0,   color:C.navy[400]},
    {name:'OKR Progress',   value:latest?.okr_progress??0,     color:C.violet[600]},
    {name:'Product Score',  value:latest?.product_score??0,    color:C.green[600]},
    {name:'Competitive',    value:latest?.competitive_index??0, color:C.amber[600]},
  ];

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:14}}>
        <KpiCard className="anim-in"   label="Market Growth"    value={fmt.pct(latest?.market_growth)}    sub="Tăng trưởng thị trường" accent={C.green[600]} icon="📈"/>
        <KpiCard className="anim-in-1" label="KPI Completion"   value={fmt.pct(latest?.kpi_completion)}   sub="% KPIs đạt được"        accent={C.navy[400]} icon="🎯"/>
        <KpiCard className="anim-in-2" label="OKR Progress"     value={fmt.pct(latest?.okr_progress)}     sub="% OKR hoàn thành"       accent={C.violet[600]} icon="◎"/>
        <KpiCard className="anim-in-3" label="Competitive Index" value={`${fmt.score(latest?.competitive_index)}/100`} sub="Chỉ số cạnh tranh" accent={C.amber[600]} icon="⚔"/>
      </div>

      {/* Scorecard */}
      <div style={{display:'grid',gridTemplateColumns:'1fr 2fr',gap:14}}>
        <Card>
          <SHead title="Strategy Scorecard" sub={`Kỳ ${latest?.period??'—'}`}/>
          {gaugeData.map(({name,value,color})=>(
            <div key={name} style={{marginBottom:16}}>
              <div style={{display:'flex',justifyContent:'space-between',marginBottom:6}}>
                <span style={{fontSize:12,color:C.n[600],fontWeight:600}}>{name}</span>
                <span style={{fontSize:13,fontWeight:700,fontFamily:"'JetBrains Mono',monospace",color}}>{value?.toFixed(1)}%</span>
              </div>
              <div style={{height:8,borderRadius:99,background:C.n[100],overflow:'hidden'}}>
                <div style={{height:'100%',borderRadius:99,background:color,
                  width:`${Math.min(value??0,100)}%`,transition:'width .7s cubic-bezier(0.22,1,0.36,1)'}}/>
              </div>
            </div>
          ))}
          <div style={{marginTop:8,paddingTop:12,borderTop:`1px solid ${C.n[100]}`}}>
            <div style={{display:'flex',justifyContent:'space-between'}}>
              <span style={{fontSize:12,color:C.n[500]}}>Market Growth</span>
              <Pill color={latest?.market_growth>=10?'green':latest?.market_growth>=5?'navy':'amber'}>{fmt.pct(latest?.market_growth)}</Pill>
            </div>
          </div>
        </Card>

        <Card>
          <SHead title="Strategy Metrics Trend" sub="Xu hướng theo kỳ — %"/>
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={metrics} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis tickFormatter={v=>`${v}%`} tick={AX} axisLine={false} tickLine={false} width={35}/>
              <Tooltip {...TT} formatter={v=>[`${(+v).toFixed(1)}%`]}/>
              <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:12,color:C.n[400],paddingTop:8}}/>
              <Line type="monotone" dataKey="kpi_completion"   stroke={C.navy[400]}   strokeWidth={2.5} dot={false} activeDot={{r:4}} name="KPI Completion"/>
              <Line type="monotone" dataKey="okr_progress"     stroke={C.violet[600]} strokeWidth={2}   dot={false} activeDot={{r:4}} name="OKR Progress"/>
              <Line type="monotone" dataKey="competitive_index"stroke={C.amber[600]}  strokeWidth={2}   dot={false} activeDot={{r:4}} name="Competitive Index"/>
              <Line type="monotone" dataKey="market_growth"    stroke={C.green[600]}  strokeWidth={2}   dot={false} activeDot={{r:4}} name="Market Growth"/>
            </LineChart>
          </ResponsiveContainer>
        </Card>
      </div>

      {/* Table */}
      <Card noPad>
        <div style={{padding:'18px 20px 14px',borderBottom:`1px solid ${C.n[100]}`}}>
          <h3 style={{fontWeight:700,fontSize:15,color:C.n[900]}}>Lịch sử Strategy</h3>
        </div>
        <DataTable
          heads={['Kỳ','Market Growth','KPI Completion','OKR Progress','Product Score','Competitive']}
          rows={[...metrics].reverse().slice(0,8).map(m=>[
            <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,fontWeight:600,color:C.n[700]}}>{m.period}</span>,
            <Pill color={m.market_growth>=10?'green':m.market_growth>=5?'navy':'amber'}>{fmt.pct(m.market_growth)}</Pill>,
            <div style={{display:'flex',alignItems:'center',gap:7}}><MiniBar value={m.kpi_completion} color={C.navy[400]}/><span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace"}}>{fmt.pct(m.kpi_completion)}</span></div>,
            <div style={{display:'flex',alignItems:'center',gap:7}}><MiniBar value={m.okr_progress} color={C.violet[600]}/><span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace"}}>{fmt.pct(m.okr_progress)}</span></div>,
            <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",color:C.n[600]}}>{fmt.score(m.product_score)}/100</span>,
            <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",color:C.n[600]}}>{fmt.score(m.competitive_index)}/100</span>,
          ])}
        />
      </Card>

      <Card>
        <SHead title="Nhập dữ liệu Strategy" sub="Cập nhật chỉ số chiến lược theo kỳ"/>
        <form onSubmit={save}>
          <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14,marginBottom:14}}>
            <Inp label="Kỳ báo cáo *"            value={form.period}             placeholder="2025-04" onChange={f('period')} required/>
            <Inp label="Market Growth %"          value={form.market_growth}      placeholder="12.5"    onChange={f('market_growth')} type="number"/>
            <Inp label="KPI Completion %"         value={form.kpi_completion}     placeholder="78.0"    onChange={f('kpi_completion')} type="number"/>
            <Inp label="OKR Progress %"           value={form.okr_progress}       placeholder="65.0"    onChange={f('okr_progress')} type="number"/>
            <Inp label="Product Score (0–100)"    value={form.product_score}      placeholder="72"      onChange={f('product_score')} type="number"/>
            <Inp label="Competitive Index (0–100)"value={form.competitive_index}  placeholder="68"      onChange={f('competitive_index')} type="number"/>
          </div>
          <Divider my={12}/>
          <Btn type="submit" loading={saving} variant="violet">Lưu dữ liệu Strategy</Btn>
        </form>
      </Card>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   ALERTS PAGE
═══════════════════════════════════════════════════════════ */
function AlertsPage() {
  const[alerts,setAlerts]=useState([]);
  const[busy,setBusy]=useState(true);
  const[toast,setToast]=useState(null);
  const[filter,setFilter]=useState({status:'active',severity:'',type:''});

  const load=useCallback(async()=>{
    setBusy(true);
    try{const r=await alertsAPI.get({status:filter.status||undefined,severity:filter.severity||undefined,type:filter.type||undefined});setAlerts(r.data?.alerts||[]);}
    catch(e){setToast({msg:e.message||'Không thể tải cảnh báo',type:'error'});}finally{setBusy(false);}
  },[filter]);
  useEffect(()=>{load();},[load]);

  const resolve=async id=>{
    try{await alertsAPI.resolve(id);setToast({msg:'Đã resolve cảnh báo!',type:'success'});load();}
    catch(e){setToast({msg:e.message,type:'error'});}
  };

  const counts={critical:alerts.filter(a=>a.severity==='critical').length,
    warning:alerts.filter(a=>a.severity==='warning').length,info:alerts.filter(a=>a.severity==='info').length};

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}

      {/* Summary */}
      <div style={{display:'flex',gap:12,flexWrap:'wrap'}}>
        {[['critical','Nghiêm trọng',C.red[600],C.red[50],C.red[100]],
          ['warning','Cảnh báo',C.amber[600],C.amber[50],C.amber[100]],
          ['info','Thông tin',C.navy[400],C.navy[50],C.navy[100]]].map(([k,lbl,co,bg,bd])=>(
          <div key={k} style={{display:'flex',alignItems:'center',gap:10,padding:'12px 18px',
            borderRadius:12,background:bg,border:`1px solid ${bd}`}}>
            <span style={{display:'inline-block',width:7,height:7,borderRadius:99,background:co,
              animation:counts[k]>0?'__livepulse 2s ease infinite':undefined}}/>
            <span style={{fontWeight:800,fontSize:20,color:co,fontFamily:"'JetBrains Mono',monospace",lineHeight:1}}>{counts[k]}</span>
            <span style={{fontSize:12,fontWeight:600,color:co}}>{lbl}</span>
          </div>
        ))}
      </div>

      {/* Filter */}
      <Card style={{padding:'12px 16px'}}>
        <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'center'}}>
          <span style={{fontSize:12,fontWeight:600,color:C.n[400]}}>Lọc:</span>
          {[
            {k:'status',   o:[{value:'',label:'Tất cả trạng thái'},{value:'active',label:'Active'},{value:'resolved',label:'Resolved'}]},
            {k:'severity', o:[{value:'',label:'Mức độ'},{value:'critical',label:'Critical'},{value:'warning',label:'Warning'},{value:'info',label:'Info'}]},
            {k:'type',     o:[{value:'',label:'Phân loại'},{value:'finance',label:'Finance'},{value:'hr',label:'HR'},{value:'ops',label:'Operations'},{value:'strategy',label:'Strategy'},{value:'system',label:'System'}]},
          ].map(({k,o})=>(
            <Sel key={k} value={filter[k]} onChange={e=>setFilter(p=>({...p,[k]:e.target.value}))} options={o}/>
          ))}
        </div>
      </Card>

      {busy?<PageSkel/>:alerts.length===0?(
        <Empty icon="◎" title="Không có cảnh báo" hint="Hệ thống đang hoạt động bình thường"/>
      ):(
        <div style={{display:'flex',flexDirection:'column',gap:10}}>
          {alerts.map(a=>{
            const s=SEV[a.severity]||SEV.info;
            return(
              <Card key={a._id} hover>
                <div style={{display:'flex',gap:16,alignItems:'flex-start'}}>
                  <div style={{width:38,height:38,borderRadius:10,display:'flex',alignItems:'center',
                    justifyContent:'center',flexShrink:0,background:s.bg,fontSize:16}}>{s.ico}</div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',marginBottom:6}}>
                      <span style={{fontWeight:700,fontSize:14,color:C.n[900]}}>{a.title}</span>
                      <span style={{fontSize:10,fontWeight:700,padding:'2px 9px',borderRadius:99,
                        background:s.bg,color:s.txt}}>{s.lbl}</span>
                      <Tag color={a.type==='finance'?'navy':a.type==='hr'?'violet':a.type==='ops'?'teal':a.type==='strategy'?'amber':'gray'}>{a.type}</Tag>
                    </div>
                    <p style={{fontSize:13,color:C.n[500],marginBottom:a.recommended_action?10:4,lineHeight:1.6}}>{a.message}</p>
                    {a.recommended_action&&(
                      <div style={{display:'flex',gap:8,padding:'10px 14px',borderRadius:10,
                        background:C.navy[50],border:`1px solid ${C.navy[100]}`,marginBottom:8}}>
                        <span style={{color:C.navy[400],flexShrink:0}}>💡</span>
                        <p style={{fontSize:12,color:C.navy[500],lineHeight:1.6}}>
                          <strong style={{fontWeight:700}}>Đề xuất: </strong>{a.recommended_action}
                        </p>
                      </div>
                    )}
                    <div style={{display:'flex',gap:14,flexWrap:'wrap'}}>
                      <span style={{fontSize:11,color:C.n[400]}}>{fmt.date(a.createdAt)}</span>
                      {a.metric_value!=null&&<span style={{fontSize:11,color:C.n[400],fontFamily:"'JetBrains Mono',monospace"}}>Giá trị: {a.metric_value?.toFixed?.(2)}</span>}
                      {a.threshold_value!=null&&<span style={{fontSize:11,color:C.n[400],fontFamily:"'JetBrains Mono',monospace"}}>Ngưỡng: {a.threshold_value?.toFixed?.(2)}</span>}
                      {a.resolved_by&&<span style={{fontSize:11,color:C.green[600]}}>Resolved bởi {a.resolved_by.name}</span>}
                    </div>
                  </div>
                  <div style={{flexShrink:0}}>
                    {a.status==='active'?<Btn size="sm" variant="success" onClick={()=>resolve(a._id)}>Resolve</Btn>:<Pill color="green">Resolved</Pill>}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   INSIGHTS PAGE — AI-Powered
═══════════════════════════════════════════════════════════ */
function InsightsPage() {
  const[items,setItems]=useState([]);
  const[busy,setBusy]=useState(true);
  const[regen,setRegen]=useState(false);
  const[cached,setCached]=useState(false);
  const[aiError,setAiError]=useState(null);
  const[toast,setToast]=useState(null);

  const loadingRef=useRef(false);

  const load=async(forceRegen=false)=>{
    if(loadingRef.current)return;
    loadingRef.current=true;
    forceRegen?setRegen(true):setBusy(true);
    setAiError(null);
    try{
      const r=forceRegen?await aiAPI.regenerateInsights():await aiAPI.getInsights();
      setItems(r.data||[]);
      setCached(r.cached||false);
      if(r.ai_error)setAiError(r.ai_error);
    }catch(e){
      setAiError(e.message||'Không thể tải insights');
      try{const fb=await insightsAPI.get();setItems(fb.data||[]);}catch{}
    }finally{setBusy(false);setRegen(false);loadingRef.current=false;}
  };

  useEffect(()=>{load();},[]);

  const TREND={
    positive:{ico:'↑',co:C.green[600],bg:C.green[50],bd:C.green[100],lbl:'Tích cực'},
    negative:{ico:'↓',co:C.red[600],  bg:C.red[50],  bd:C.red[100],  lbl:'Tiêu cực'},
    neutral: {ico:'→',co:C.amber[600],bg:C.amber[50], bd:C.amber[100],lbl:'Trung tính'},
  };
  const CAT_META={
    finance: {lbl:'Finance',    color:C.navy[400]},
    hr:      {lbl:'HR',         color:C.violet[600]},
    ops:     {lbl:'Operations', color:C.teal[600]},
    strategy:{lbl:'Strategy',   color:C.amber[600]},
    overall: {lbl:'Overall',    color:C.n[500]},
  };

  return(
    <div style={{display:'flex',flexDirection:'column',gap:20}}>
      {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}

      {/* Header */}
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',flexWrap:'wrap',gap:12}}>
        <div>
          <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:4}}>
            <h2 style={{fontSize:20,fontWeight:800,color:C.n[900],letterSpacing:'-.025em'}}>AI Insights</h2>
            <div style={{display:'flex',alignItems:'center',gap:6,padding:'3px 10px',borderRadius:99,
              background:'linear-gradient(135deg,#ede9fe,#dce6fb)',border:'1px solid #c4b5fd'}}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" fill="#7c3aed"/></svg>
              <span style={{fontSize:10,fontWeight:700,color:'#7c3aed',letterSpacing:'.05em'}}>CLAUDE AI</span>
            </div>
          </div>
          <p style={{fontSize:13,color:C.n[400]}}>
            Phân tích chuyên sâu từ Claude AI — dựa trên toàn bộ dữ liệu thực của doanh nghiệp
          </p>
        </div>
        <div style={{display:'flex',gap:8,alignItems:'center'}}>
          {cached&&<span style={{fontSize:11,color:C.n[400],padding:'4px 10px',borderRadius:99,background:C.n[50],border:`1px solid ${C.n[150]}`}}>Cached · {items.length} insights</span>}
          <Btn variant="primary" loading={regen} onClick={()=>load(true)}
            size="sm">
            {!regen&&<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>}
            Phân tích lại
          </Btn>
        </div>
      </div>

      {/* AI Error banner */}
      {aiError&&(
        <AlertBanner type="warning">
          <strong>AI tạm thời không khả dụng:</strong> {aiError}. Đang hiển thị kết quả dự phòng.
        </AlertBanner>
      )}

      {busy?(
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
          {[1,2,3,4].map(i=>(
            <Card key={i} style={{padding:20}}>
              <div style={{display:'flex',gap:12,alignItems:'flex-start'}}>
                <div className="skeleton" style={{width:44,height:44,borderRadius:12,flexShrink:0}}/>
                <div style={{flex:1,display:'flex',flexDirection:'column',gap:8}}>
                  <div className="skeleton" style={{height:16,borderRadius:6,width:'80%'}}/>
                  <div className="skeleton" style={{height:12,borderRadius:6,width:'100%'}}/>
                  <div className="skeleton" style={{height:12,borderRadius:6,width:'70%'}}/>
                </div>
              </div>
            </Card>
          ))}
        </div>
      ):items.length===0?(
        <Card style={{padding:'56px 24px',textAlign:'center'}}>
          <div style={{fontSize:40,marginBottom:12}}>◈</div>
          <p style={{fontWeight:700,fontSize:15,color:C.n[800],marginBottom:8}}>Chưa có Insights</p>
          <p style={{fontSize:13,color:C.n[400],marginBottom:20}}>Cần ít nhất 3 tháng dữ liệu để AI phân tích xu hướng</p>
          <Btn variant="primary" onClick={()=>load(true)}>Chạy phân tích AI ngay</Btn>
        </Card>
      ):(
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16}}>
          {items.map((ins,i)=>{
            const t=TREND[ins.trend]||TREND.neutral;
            const cat=CAT_META[ins.category]||CAT_META.overall;
            return(
              <Card key={i} hover className="anim-in"
                style={{borderTop:`3px solid ${cat.color}`,position:'relative',overflow:'hidden'}}>
                {ins.ai_generated&&(
                  <div style={{position:'absolute',top:12,right:12,
                    display:'flex',alignItems:'center',gap:4,padding:'2px 8px',
                    borderRadius:99,background:'#f5f3ff',border:'1px solid #ede9fe'}}>
                    <svg width="9" height="9" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" fill="#7c3aed"/></svg>
                    <span style={{fontSize:9,fontWeight:700,color:'#7c3aed'}}>AI</span>
                  </div>
                )}
                <div style={{display:'flex',gap:14}}>
                  <div style={{width:42,height:42,borderRadius:11,display:'flex',alignItems:'center',
                    justifyContent:'center',background:t.bg,border:`1px solid ${t.bd}`,
                    color:t.co,fontSize:18,fontWeight:900,flexShrink:0}}>{t.ico}</div>
                  <div style={{flex:1,minWidth:0,paddingRight:ins.ai_generated?28:0}}>
                    <div style={{marginBottom:8}}>
                      <div style={{display:'flex',gap:6,flexWrap:'wrap',alignItems:'center',marginBottom:5}}>
                        <Tag color={ins.category==='finance'?'navy':ins.category==='hr'?'violet':ins.category==='ops'?'teal':ins.category==='strategy'?'amber':'gray'}>{cat.lbl}</Tag>
                        <Pill color={ins.trend==='positive'?'green':ins.trend==='negative'?'red':'amber'}>{t.lbl}</Pill>
                        <span style={{fontSize:11,color:C.n[400],fontFamily:"'JetBrains Mono',monospace"}}>{ins.confidence}% tin cậy</span>
                      </div>
                      <h3 style={{fontWeight:700,fontSize:14,color:C.n[900],lineHeight:1.4}}>{ins.title}</h3>
                    </div>
                    <p style={{fontSize:13,color:C.n[600],lineHeight:1.7,marginBottom:ins.action?12:8}}>{ins.body}</p>
                    {ins.action&&(
                      <div style={{display:'flex',gap:8,padding:'10px 12px',borderRadius:9,
                        background:C.navy[50],border:`1px solid ${C.navy[100]}`}}>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.navy[400]} strokeWidth="2" strokeLinecap="round" style={{flexShrink:0,marginTop:1}}><polyline points="9 18 15 12 9 6"/></svg>
                        <p style={{fontSize:12,color:C.navy[600],lineHeight:1.6}}>
                          <strong style={{fontWeight:700}}>Đề xuất: </strong>{ins.action}
                        </p>
                      </div>
                    )}
                    {ins.data_points?.length>0&&(
                      <div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:10}}>
                        {ins.data_points.slice(0,4).map((dp,j)=>(
                          <div key={j} style={{padding:'5px 10px',borderRadius:7,
                            background:C.n[25],border:`1px solid ${C.n[100]}`}}>
                            <div style={{fontSize:9,color:C.n[400],fontWeight:600,marginBottom:1}}>{dp.label||dp.period}</div>
                            <div style={{fontSize:12,fontWeight:700,color:C.n[800],fontFamily:"'JetBrains Mono',monospace"}}>{typeof dp.value==='number'?dp.value.toLocaleString('vi-VN'):dp.value}</div>
                          </div>
                        ))}
                      </div>
                    )}
                    <div style={{marginTop:10,fontSize:11,color:C.n[300]}}>{fmt.rel(ins.createdAt)}</div>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   ANALYTICS PAGE
═══════════════════════════════════════════════════════════ */
function AnalyticsPage() {
  const[data,setData]=useState(null);
  const[busy,setBusy]=useState(true);
  const[period,setPeriod]=useState({from:'',to:''});

  const load=useCallback(async()=>{
    setBusy(true);
    const p={};if(period.from)p.from=period.from;if(period.to)p.to=period.to;
    try{const r=await analyticsAPI.get(p);setData(r.data||null);}catch{}finally{setBusy(false);}
  },[period]);
  useEffect(()=>{
    const timer=setTimeout(()=>load(),400);
    return()=>clearTimeout(timer);
  },[load]);

  if(busy)return<PageSkel/>;
  if(!data)return<Empty icon="📊" title="Không tải được dữ liệu"/>;

  const{finance=[],hr=[],ops=[],strategy=[],health_history=[]}=data;
  const combined=finance.map(f=>{
    const h=hr.find(r=>r.period===f.period);
    const o=ops.find(r=>r.period===f.period);
    return{period:f.period,profit_margin:f.profit_margin,churn_rate:h?.churn_rate,
      satisfaction:h?.satisfaction_score,csat:o?.customer_satisfaction,nps:o?.nps_score};
  });

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {/* Date filter */}
      <Card style={{padding:'12px 16px'}}>
        <div style={{display:'flex',gap:12,alignItems:'flex-end',flexWrap:'wrap'}}>
          <Inp label="Từ kỳ" value={period.from} placeholder="2024-01" onChange={e=>setPeriod(p=>({...p,from:e.target.value}))}/>
          <Inp label="Đến kỳ" value={period.to}   placeholder="2025-12" onChange={e=>setPeriod(p=>({...p,to:e.target.value}))}/>
          <Btn onClick={load} variant="secondary" size="sm">Áp dụng</Btn>
          <Btn onClick={()=>{setPeriod({from:'',to:''});}} variant="ghost" size="sm">Reset</Btn>
        </div>
      </Card>

      {/* BHI History */}
      <Card>
        <SHead title="BHI Score History" sub="Lịch sử điểm sức khoẻ doanh nghiệp theo thời gian"
          right={
            <div style={{display:'flex',gap:14}}>
              {[[C.navy[400],'BHI Trend'],[C.green[200],'Excellent ≥80'],[C.amber[200],'Stable ≥60']].map(([c,l])=>(
                <div key={l} style={{display:'flex',alignItems:'center',gap:5}}>
                  <div style={{width:18,height:2,borderRadius:99,background:c}}/>
                  <span style={{fontSize:11,color:C.n[400]}}>{l}</span>
                </div>
              ))}
            </div>
          }/>
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={health_history} margin={{left:0,right:8}}>
            <defs>
              <linearGradient id="bhiG" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%"   stopColor={C.navy[400]} stopOpacity={0.15}/>
                <stop offset="100%" stopColor={C.navy[400]} stopOpacity={0}/>
              </linearGradient>
            </defs>
            <CartesianGrid {...GR}/>
            <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
            <YAxis domain={[0,100]} tick={AX} axisLine={false} tickLine={false} width={35}/>
            <ReferenceLine y={80} stroke={C.green[200]}  strokeDasharray="4 4"/>
            <ReferenceLine y={60} stroke={C.amber[200]}  strokeDasharray="4 4"/>
            <Tooltip {...TT} formatter={v=>[`${(+v).toFixed(1)}`,'BHI Score']}/>
            <Area type="monotone" dataKey="total_score" stroke={C.navy[400]} strokeWidth={2.5} fill="url(#bhiG)" dot={false} activeDot={{r:5,fill:C.navy[400]}}/>
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      {/* Finance analytics */}
      <Card>
        <SHead title="Finance × HR Correlation" sub="Profit Margin · Churn Rate · Employee Satisfaction · CSAT"/>
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={combined} margin={{left:0,right:8}}>
            <CartesianGrid {...GR}/>
            <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
            <YAxis tick={AX} axisLine={false} tickLine={false} width={35}/>
            <Tooltip {...TT}/>
            <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:12,color:C.n[400],paddingTop:8}}/>
            <Line type="monotone" dataKey="profit_margin" stroke={C.green[600]}  strokeWidth={2.5} dot={false} activeDot={{r:4}} name="Profit Margin %"/>
            <Line type="monotone" dataKey="churn_rate"    stroke={C.red[600]}    strokeWidth={2}   dot={false} activeDot={{r:4}} name="Churn Rate %"/>
            <Line type="monotone" dataKey="satisfaction"  stroke={C.violet[600]} strokeWidth={2}   dot={false} activeDot={{r:4}} name="HR Satisfaction"/>
            <Line type="monotone" dataKey="csat"          stroke={C.teal[600]}   strokeWidth={2}   dot={false} activeDot={{r:4}} name="CSAT"/>
          </LineChart>
        </ResponsiveContainer>
      </Card>

      {/* Strategy trends */}
      {strategy.length>0&&(
        <Card>
          <SHead title="Strategy Performance" sub="KPI Completion · OKR Progress · Market Growth theo kỳ"/>
          <ResponsiveContainer width="100%" height={200}>
            <ComposedChart data={strategy} margin={{left:0,right:8}}>
              <CartesianGrid {...GR}/>
              <XAxis dataKey="period" tick={AX} axisLine={false} tickLine={false}/>
              <YAxis tick={AX} axisLine={false} tickLine={false} width={35}/>
              <Tooltip {...TT}/>
              <Legend iconType="circle" iconSize={8} wrapperStyle={{fontSize:12,color:C.n[400],paddingTop:8}}/>
              <Bar dataKey="kpi_completion" fill={C.navy[200]} radius={[4,4,0,0]} maxBarSize={22} name="KPI Completion %"/>
              <Line type="monotone" dataKey="okr_progress"  stroke={C.violet[600]} strokeWidth={2.5} dot={false} activeDot={{r:4}} name="OKR Progress %"/>
              <Line type="monotone" dataKey="market_growth" stroke={C.green[600]}  strokeWidth={2}   dot={false} activeDot={{r:4}} name="Market Growth %"/>
            </ComposedChart>
          </ResponsiveContainer>
        </Card>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   BENCHMARK PAGE
═══════════════════════════════════════════════════════════ */
function BenchmarkPage() {
  const[data,setData]=useState(null);
  const[busy,setBusy]=useState(true);
  useEffect(()=>{ benchmarkAPI.get().then(r=>setData(r.data)).catch(()=>{}).finally(()=>setBusy(false)); },[]);
  if(busy)return<PageSkel/>;
  if(!data)return<Empty icon="📊" title="Không có dữ liệu benchmark"/>;

  const PERF={
    above_avg:{lbl:'Trên TB',   co:C.green[600],bg:C.green[50], bd:C.green[100]},
    avg:      {lbl:'Đạt TB',    co:C.navy[500], bg:C.navy[50],  bd:C.navy[100]},
    below_avg:{lbl:'Dưới TB',   co:C.amber[700],bg:C.amber[50], bd:C.amber[100]},
    no_data:  {lbl:'Chưa có',   co:C.n[400],    bg:C.n[50],     bd:C.n[200]},
  };
  const LABELS={profit_margin:'Profit Margin',cash_runway:'Cash Runway',revenue_growth:'Revenue Growth',
    churn_rate:'Churn Rate',satisfaction_score:'HR Satisfaction',
    customer_satisfaction:'CSAT',on_time_delivery_rate:'On-time Delivery'};

  const above=data.comparison.filter(c=>c.performance==='above_avg').length;
  const below=data.comparison.filter(c=>c.performance==='below_avg').length;

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {/* Header summary */}
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-end',flexWrap:'wrap',gap:12}}>
        <div>
          <h2 style={{fontSize:20,fontWeight:800,color:C.n[900],letterSpacing:'-.025em'}}>Industry Benchmark</h2>
          <p style={{fontSize:13,color:C.n[400],marginTop:3}}>So sánh với trung bình ngành <strong style={{color:C.n[700]}}>{data.industry}</strong></p>
        </div>
        <div style={{display:'flex',gap:10}}>
          <Pill color="green">↑ {above} trên TB</Pill>
          <Pill color="amber">↓ {below} dưới TB</Pill>
        </div>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
        {data.comparison.map((item,i)=>{
          const p=PERF[item.performance]||PERF.no_data;
          const maxV=item.p75_value||item.industry_avg*1.6||100;
          const cpct=item.company_val!=null?Math.min((item.company_val/maxV)*100,100):0;
          const ipct=item.industry_avg!=null?Math.min((item.industry_avg/maxV)*100,100):0;
          const p25pct=item.p25!=null?Math.min((item.p25/maxV)*100,100):0;
          const p75pct=item.p75!=null?Math.min((item.p75/maxV)*100,100):0;

          return(
            <Card key={i} hover>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16}}>
                <div>
                  <h3 style={{fontWeight:700,fontSize:14,color:C.n[900]}}>{LABELS[item.metric]||item.metric}</h3>
                  <span style={{fontSize:11,color:C.n[400]}}>Đơn vị: {item.unit}</span>
                </div>
                <span style={{fontSize:11,fontWeight:700,padding:'3px 10px',borderRadius:99,
                  background:p.bg,color:p.co,border:`1px solid ${p.bd}`}}>{p.lbl}</span>
              </div>

              <div style={{display:'flex',flexDirection:'column',gap:12}}>
                {[
                  {lbl:'Chỉ số của bạn',   val:item.company_val,  pct:cpct, co:p.co,       bold:true},
                  {lbl:'Trung bình ngành', val:item.industry_avg, pct:ipct, co:C.n[250],   bold:false},
                ].map(({lbl,val,pct,co,bold})=>(
                  <div key={lbl}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:6}}>
                      <span style={{fontSize:12,color:bold?C.n[700]:C.n[400],fontWeight:bold?600:400}}>{lbl}</span>
                      <span style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",
                        fontWeight:bold?700:400,color:bold?C.n[900]:C.n[500]}}>
                        {val?.toFixed(1)??'—'} {item.unit}
                      </span>
                    </div>
                    <div style={{height:6,borderRadius:99,background:C.n[100],overflow:'hidden',position:'relative'}}>
                      <div style={{height:'100%',borderRadius:99,background:co,
                        width:`${pct}%`,transition:'width .7s cubic-bezier(0.22,1,0.36,1)'}}/>
                    </div>
                  </div>
                ))}

                {/* P25-P75 range */}
                <div style={{padding:'8px 12px',borderRadius:9,background:C.n[25],
                  border:`1px solid ${C.n[100]}`,display:'flex',justifyContent:'space-between'}}>
                  {[['P25',item.p25],['Avg',item.industry_avg],['P75',item.p75]].map(([lbl,val])=>(
                    <div key={lbl} style={{textAlign:'center'}}>
                      <div style={{fontSize:10,color:C.n[400],fontWeight:600}}>{lbl}</div>
                      <div style={{fontSize:12,fontFamily:"'JetBrains Mono',monospace",fontWeight:700,color:C.n[700]}}>{val?.toFixed(1)??'—'}</div>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SIMULATOR PAGE
═══════════════════════════════════════════════════════════ */
function SimulatorPage() {
  const[params,setParams]=useState({revenue_change:0,expense_cut:0,hiring:0,salary_raise:0,churn_target:'',nps_target:''});
  const[result,setResult]=useState(null);
  const[busy,setBusy]=useState(false);
  const[toast,setToast]=useState(null);

  const run=async()=>{
    setBusy(true);
    try{
      const body={...params};
      if(body.churn_target==='')delete body.churn_target; else body.churn_target=+body.churn_target;
      if(body.nps_target==='')  delete body.nps_target;   else body.nps_target=+body.nps_target;
      const r=await simulatorAPI.simulate(body);setResult(r.data);
    }catch(e){setToast({msg:e.message||'Lỗi khi chạy mô phỏng',type:'error'});}finally{setBusy(false);}
  };

  const reset=()=>{setParams({revenue_change:0,expense_cut:0,hiring:0,salary_raise:0,churn_target:'',nps_target:''});setResult(null);};

  const SLIDERS=[
    {k:'revenue_change',lbl:'Thay đổi doanh thu',  min:-30,max:50, co:C.navy[400]},
    {k:'expense_cut',   lbl:'Cắt giảm chi phí',    min:0,  max:40, co:C.green[600]},
    {k:'hiring',        lbl:'Tuyển thêm nhân sự',   min:-20,max:50, co:C.violet[600]},
    {k:'salary_raise',  lbl:'Tăng lương trung bình',min:0,  max:30, co:C.amber[600]},
  ];

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18}}>
      {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}
      <div>
        <h2 style={{fontSize:20,fontWeight:800,color:C.n[900],letterSpacing:'-.025em'}}>What-if Simulator</h2>
        <p style={{fontSize:13,color:C.n[400],marginTop:3}}>Mô phỏng tác động của các quyết định kinh doanh lên BHI Score</p>
      </div>

      <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:20}}>
        {/* Params */}
        <Card>
          <SHead title="Tham số kịch bản" sub="Kéo slider để điều chỉnh từng biến số"/>
          <div style={{display:'flex',flexDirection:'column',gap:22}}>
            {SLIDERS.map(s=>{
              const v=params[s.k];
              const pct=((v-s.min)/(s.max-s.min))*100;
              return(
                <div key={s.k}>
                  <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
                    <span style={{fontSize:13,fontWeight:600,color:C.n[700]}}>{s.lbl}</span>
                    <span style={{fontSize:14,fontWeight:800,fontFamily:"'JetBrains Mono',monospace",
                      color:v===0?C.n[300]:v>0?C.green[600]:C.red[600]}}>
                      {v>0?'+':''}{v}%
                    </span>
                  </div>
                  <input type="range" min={s.min} max={s.max} step={1} value={v}
                    onChange={e=>setParams(p=>({...p,[s.k]:+e.target.value}))}
                    style={{width:'100%',background:`linear-gradient(to right,${s.co} ${pct}%,${C.n[150]} ${pct}%)`}}/>
                  <div style={{display:'flex',justifyContent:'space-between',marginTop:3,fontSize:10,color:C.n[300]}}>
                    <span>{s.min>0?`+${s.min}`:s.min}%</span><span>+{s.max}%</span>
                  </div>
                </div>
              );
            })}

            <Divider my={8}/>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
              <Inp label="Churn target (%)"  value={params.churn_target} placeholder="9.0 (tuỳ chọn)" type="number"
                onChange={e=>setParams(p=>({...p,churn_target:e.target.value}))}/>
              <Inp label="NPS target"        value={params.nps_target}   placeholder="55 (tuỳ chọn)"  type="number"
                onChange={e=>setParams(p=>({...p,nps_target:e.target.value}))}/>
            </div>
            <div style={{display:'flex',gap:10}}>
              <Btn size="lg" onClick={run} loading={busy} full>{!busy&&'▶  Chạy mô phỏng'}</Btn>
              <Btn size="lg" variant="ghost" onClick={reset}>Reset</Btn>
            </div>
          </div>
        </Card>

        {/* Result */}
        <Card>
          <SHead title="Kết quả dự báo"
            sub={result?`${Object.entries(params).filter(([,v])=>v!==0&&v!=='').length} biến được thay đổi`:'Chưa chạy mô phỏng'}/>
          {!result?(
            <div style={{display:'flex',flexDirection:'column',alignItems:'center',justifyContent:'center',
              height:380,gap:12,color:C.n[300]}}>
              <span style={{fontSize:52}}>🔬</span>
              <p style={{fontSize:13,textAlign:'center',color:C.n[400]}} >Điều chỉnh tham số và<br/>nhấn "Chạy mô phỏng"</p>
            </div>
          ):(
            <div style={{display:'flex',flexDirection:'column',gap:18}}>
              {/* Score compare */}
              <div style={{display:'flex',alignItems:'center',justifyContent:'center',gap:24,
                padding:'24px 16px',borderRadius:14,background:C.n[25],border:`1px solid ${C.n[100]}`}}>
                {[['HIỆN TẠI',result.base_score],['DỰ KIẾN',result.projected_score]].map(([lbl,val],idx)=>(
                  <div key={lbl} style={{textAlign:'center'}}>
                    <div style={{fontSize:10,fontWeight:700,color:C.n[400],letterSpacing:'.1em',marginBottom:8}}>{lbl}</div>
                    <div style={{fontSize:48,fontWeight:800,lineHeight:1,
                      fontFamily:"'JetBrains Mono',monospace",color:bhiColor(val)}}>{val?.toFixed(1)}</div>
                    <div style={{marginTop:8}}><Pill color={bhiPill(val)}>{bhiLabel(val)}</Pill></div>
                  </div>
                ))}
                <div style={{display:'flex',flexDirection:'column',alignItems:'center',gap:6}}>
                  <div style={{fontSize:22,color:C.n[200]}}>→</div>
                  <div style={{padding:'6px 14px',borderRadius:99,fontWeight:800,fontSize:16,
                    fontFamily:"'JetBrains Mono',monospace",
                    background:result.delta>=0?C.green[50]:C.red[50],
                    color:result.delta>=0?C.green[600]:C.red[600]}}>
                    {result.delta>=0?'+':''}{result.delta?.toFixed?.(1)}
                  </div>
                </div>
              </div>

              {/* Dimension scores */}
              <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:10}}>
                {[['Finance',result.finance_score,C.navy[400]],['HR',result.hr_score,C.violet[600]],
                  ['Ops',result.ops_score,C.green[600]],['Strategy',result.strategy_score,C.amber[600]]].map(([lbl,val,co])=>(
                  <div key={lbl} style={{borderRadius:10,padding:'12px 14px',
                    background:C.n[25],border:`1px solid ${C.n[100]}`}}>
                    <div style={{display:'flex',justifyContent:'space-between',marginBottom:8}}>
                      <span style={{fontSize:11,fontWeight:600,color:C.n[400]}}>{lbl}</span>
                      <span style={{fontSize:14,fontWeight:700,color:co,fontFamily:"'JetBrains Mono',monospace"}}>{val?.toFixed(1)}</span>
                    </div>
                    <MiniBar value={val??0} color={co} h={5}/>
                  </div>
                ))}
              </div>

              {/* Interpretation */}
              <AlertBanner type={result.delta>=5?'success':result.delta>=0?'info':'warning'}>
                {result.delta>=5?`Kịch bản này cải thiện đáng kể BHI ${result.delta>=0?'+':''}${result.delta?.toFixed?.(1)} điểm. Nên cân nhắc thực hiện.`:
                 result.delta>=0?`Kịch bản cho thấy cải thiện nhỏ (${result.delta>=0?'+':''}${result.delta?.toFixed?.(1)} điểm). Cần đánh giá thêm.`:
                 `Kịch bản này làm giảm BHI ${result.delta?.toFixed?.(1)} điểm. Không khuyến nghị.`}
              </AlertBanner>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   SETTINGS PAGE
═══════════════════════════════════════════════════════════ */

/* ═══════════════════════════════════════════════════════════
   PAGE: DATA IMPORT  (QA #1 — Data Integration Hub)
═══════════════════════════════════════════════════════════ */
function ImportPage() {
  const[tab,setTab]=useState('upload');
  const[imports,setImports]=useState([]);
  const[anomalies,setAnomalies]=useState([]);
  const[loadingImports,setLI]=useState(true);
  const[uploading,setUploading]=useState(false);
  const[result,setResult]=useState(null);
  const[form,setForm]=useState({metric_type:'finance',source:'excel'});
  const[file,setFile]=useState(null);
  const{user}=useAuth();
  const fileRef=useRef();

  useEffect(()=>{
    Promise.all([importAPI.history(),anomalyAPI.get({status:'open'})]).then(([ir,ar])=>{
      setImports(ir.data||[]); setAnomalies(ar.data||[]);
    }).catch(()=>{}).finally(()=>setLI(false));
  },[]);

  async function handleUpload(){
    if(!file)return;
    setUploading(true);setResult(null);
    try{
      const fd=new FormData();
      fd.append('file',file);
      fd.append('metric_type',form.metric_type);
      fd.append('source',form.source);
      const r=await importAPI.upload(fd);
      setResult(r.data);
      importAPI.history().then(ir=>setImports(ir.data||[]));
      anomalyAPI.get({status:'open'}).then(ar=>setAnomalies(ar.data||[]));
    }catch(e){setResult({error:e.response?.data?.message||e.message});}
    setUploading(false);
  }

  async function handleDismissAnomaly(id){
    await anomalyAPI.dismiss(id);
    setAnomalies(prev=>prev.filter(a=>a._id!==id));
  }

  const INTEGRATIONS=[
    {key:'misa',        name:'MISA Accounting', ico:'💼', desc:'Phần mềm kế toán phổ biến tại VN', color:C.navy[500]},
    {key:'quickbooks',  name:'QuickBooks',       ico:'📊', desc:'Accounting & Finance automation',  color:C.green[600]},
    {key:'salesforce',  name:'Salesforce CRM',   ico:'☁', desc:'CRM & Sales pipeline data',        color:C.navy[400]},
    {key:'hubspot',     name:'HubSpot',          ico:'🔶', desc:'Marketing & Sales metrics',        color:C.amber[600]},
    {key:'sap',         name:'SAP ERP',          ico:'🏭', desc:'ERP system integration',           color:C.violet[600]},
    {key:'zoho',        name:'Zoho CRM',         ico:'🔵', desc:'CRM & HR data sync',               color:C.teal[600]},
    {key:'jira',        name:'Jira',             ico:'📋', desc:'Project & Ops metrics',            color:C.navy[400]},
    {key:'google_sheets',name:'Google Sheets',   ico:'📄', desc:'Manual spreadsheet sync',          color:C.green[500]},
  ];

  const cmpIntegrations=user?.company?.integrations||{};
  const STATUS_TAG={success:{bg:C.green[50],txt:C.green[700],lbl:'✓ Thành công'},partial:{bg:C.amber[50],txt:C.amber[700],lbl:'⚠ Một phần'},failed:{bg:C.red[50],txt:C.red[700],lbl:'✕ Thất bại'},processing:{bg:C.navy[50],txt:C.navy[600],lbl:'⟳ Đang xử lý'}};

  return(
    <div className="anim-in">
      <SHead title="Data Import" sub="Nhập dữ liệu từ file hoặc kết nối hệ thống bên ngoài"/>

      {/* Summary bar */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:24}}>
        {[
          {lbl:'Lần import',val:imports.length,ico:'↑',color:C.navy[500]},
          {lbl:'Thành công',val:imports.filter(i=>i.status==='success').length,ico:'check',color:C.green[600]},
          {lbl:'Lỗi / Partial',val:imports.filter(i=>['failed','partial'].includes(i.status)).length,ico:'warn',color:C.amber[600]},
          {lbl:'Dị thường mở',val:anomalies.length,ico:'⚑',color:C.red[600]},
        ].map((s,i)=>(
          <Card key={i} style={{padding:'14px 16px'}}>
            <div style={{display:'flex',alignItems:'center',gap:10}}>
              <div style={{width:34,height:34,borderRadius:9,background:`${s.color}15`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:16,color:s.color}}>{s.ico}</div>
              <div>
                <div style={{fontSize:20,fontWeight:800,color:C.n[800],fontFamily:"'JetBrains Mono',monospace"}}>{s.val}</div>
                <div style={{fontSize:11,color:C.n[400]}}>{s.lbl}</div>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <div style={{display:'flex',gap:4,marginBottom:20}}>
        {[{k:'upload',lbl:'Upload File'},{k:'integrations',lbl:'Integrations'},{k:'history',lbl:'Lịch sử Import'},{k:'anomalies',lbl:`Dị thường (${anomalies.length})`}].map(t=>(
          <button key={t.k} onClick={()=>setTab(t.k)}
            style={{padding:'8px 16px',borderRadius:9,border:`1px solid ${tab===t.k?C.navy[400]:C.n[200]}`,
              background:tab===t.k?C.navy[500]:'#fff',color:tab===t.k?'#fff':C.n[600],
              fontWeight:600,fontSize:12,cursor:'pointer',transition:'all .15s'}}>
            {t.lbl}
          </button>
        ))}
      </div>

      {/* Upload Tab */}
      {tab==='upload'&&(
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:20}}>
          <Card>
            <h3 style={{fontWeight:700,color:C.n[800],marginBottom:16}}>Upload File</h3>
            <div style={{marginBottom:12}}>
              <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Loại dữ liệu</label>
              <Sel value={form.metric_type} onChange={e=>setForm(p=>({...p,metric_type:e.target.value}))}>
                {['finance','hr','ops','strategy'].map(t=><option key={t} value={t}>{t.charAt(0).toUpperCase()+t.slice(1)}</option>)}
              </Sel>
            </div>
            <div style={{marginBottom:12}}>
              <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Nguồn</label>
              <Sel value={form.source} onChange={e=>setForm(p=>({...p,source:e.target.value}))}>
                {['excel','csv','google_sheets','quickbooks','misa'].map(s=><option key={s} value={s}>{s}</option>)}
              </Sel>
            </div>
            <div onClick={()=>fileRef.current?.click()}
              style={{border:`2px dashed ${file?C.navy[300]:C.n[200]}`,borderRadius:10,padding:24,
                textAlign:'center',cursor:'pointer',marginBottom:16,
                background:file?C.navy[50]:'#fafafa',transition:'all .15s'}}>
              <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls" style={{display:'none'}}
                onChange={e=>{if(e.target.files[0])setFile(e.target.files[0]);}}/>
              {file
                ? <><div style={{fontSize:22,marginBottom:8}}>📄</div><div style={{fontWeight:600,color:C.navy[500],fontSize:13}}>{file.name}</div><div style={{fontSize:11,color:C.n[400]}}>{(file.size/1024).toFixed(1)} KB</div></>
                : <><div style={{fontSize:28,marginBottom:8}}>↑</div><div style={{fontWeight:600,color:C.n[600],fontSize:13}}>Kéo thả hoặc click để chọn file</div><div style={{fontSize:11,color:C.n[400],marginTop:4}}>Hỗ trợ: .xlsx .xls .csv</div></>
              }
            </div>
            <Btn variant="primary" full disabled={!file||uploading} onClick={handleUpload}>
              {uploading?<><Spin sz={14}/> Đang import...</>:'↑ Import dữ liệu'}
            </Btn>
          </Card>

          <Card>
            <h3 style={{fontWeight:700,color:C.n[800],marginBottom:16}}>Kết quả Import</h3>
            {!result&&<Empty icon="📋" title="Chưa có kết quả" hint="Upload file để xem kết quả xử lý"/>}
            {result?.error&&(<div style={{padding:14,borderRadius:10,background:C.red[50],border:`1px solid ${C.red[100]}`,color:C.red[700],fontSize:13}}><strong>Lỗi:</strong> {result.error}</div>)}
            {result&&!result.error&&(
              <div>
                <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:8,marginBottom:16}}>
                  {[{lbl:'Tổng dòng',val:result.rows_total,c:C.n[700]},{lbl:'Đã import',val:result.rows_imported,c:C.green[600]},{lbl:'Bỏ qua',val:result.rows_skipped,c:C.amber[600]},{lbl:'Dị thường',val:result.anomalies,c:C.red[600]}].map((s,i)=>(
                    <div key={i} style={{padding:'10px 12px',borderRadius:9,background:C.n[25],border:`1px solid ${C.n[100]}`}}>
                      <div style={{fontSize:18,fontWeight:800,color:s.c,fontFamily:"'JetBrains Mono',monospace"}}>{s.val}</div>
                      <div style={{fontSize:10,color:C.n[400]}}>{s.lbl}</div>
                    </div>
                  ))}
                </div>
                {result.periods?.length>0&&<div style={{marginBottom:12}}><div style={{fontSize:11,fontWeight:600,color:C.n[500],marginBottom:6}}>Kỳ đã import:</div><div style={{display:'flex',flexWrap:'wrap',gap:4}}>{result.periods.map(p=><Tag key={p}>{p}</Tag>)}</div></div>}
                {result.errors?.length>0&&(
                  <div style={{background:C.amber[50],borderRadius:9,padding:12,border:`1px solid ${C.amber[100]}`}}>
                    <div style={{fontSize:11,fontWeight:700,color:C.amber[700],marginBottom:6}}>⚠ {result.errors.length} dòng lỗi:</div>
                    {result.errors.slice(0,5).map((e,i)=><div key={i} style={{fontSize:11,color:C.amber[700]}}>Dòng {e.row}: {e.reason}</div>)}
                  </div>
                )}
              </div>
            )}
            <Divider/>
            <div style={{fontSize:12,color:C.n[500],fontWeight:600,marginBottom:8}}>Template format:</div>
            {[
              {type:'finance',cols:'period, revenue, expenses, cash_runway, revenue_growth, cac, ltv'},
              {type:'hr',cols:'period, employee_count, churn_rate, hiring_rate, satisfaction_score, avg_salary'},
              {type:'ops',cols:'period, project_completion_rate, on_time_delivery_rate, nps_score, customer_satisfaction'},
              {type:'strategy',cols:'period, market_growth, kpi_completion, okr_progress, product_score'},
            ].map(t=>(
              <div key={t.type} style={{marginBottom:8,padding:10,background:C.n[25],borderRadius:8,border:`1px solid ${C.n[100]}`}}>
                <div style={{fontSize:11,fontWeight:700,color:C.navy[500],marginBottom:2}}>{t.type.toUpperCase()}</div>
                <div style={{fontSize:10,color:C.n[500],fontFamily:"'JetBrains Mono',monospace"}}>{t.cols}</div>
              </div>
            ))}
          </Card>
        </div>
      )}

      {/* Integrations Tab */}
      {tab==='integrations'&&(
        <div style={{display:'grid',gridTemplateColumns:'repeat(3,1fr)',gap:14}}>
          {INTEGRATIONS.map(intg=>{
            const conn=cmpIntegrations[intg.key]?.connected;
            return(
              <Card key={intg.key} hover style={{padding:18}}>
                <div style={{display:'flex',alignItems:'center',gap:12,marginBottom:10}}>
                  <div style={{width:38,height:38,borderRadius:10,background:`${intg.color}15`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:20}}>{intg.ico}</div>
                  <div style={{flex:1}}>
                    <div style={{fontWeight:700,color:C.n[800],fontSize:13}}>{intg.name}</div>
                    <div style={{fontSize:10,color:C.n[400]}}>{intg.desc}</div>
                  </div>
                </div>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
                  <span style={{fontSize:11,padding:'3px 8px',borderRadius:6,background:conn?C.green[50]:C.n[50],color:conn?C.green[700]:C.n[400],fontWeight:600}}>{conn?'● Connected':'○ Not connected'}</span>
                  <Btn variant="ghost" style={{fontSize:11,padding:'5px 10px'}}>{conn?'Disconnect':'Connect'}</Btn>
                </div>
                {cmpIntegrations[intg.key]?.last_sync&&<div style={{fontSize:10,color:C.n[300],marginTop:6}}>Last sync: {fmt.rel(cmpIntegrations[intg.key].last_sync)}</div>}
              </Card>
            );
          })}
        </div>
      )}

      {/* History Tab */}
      {tab==='history'&&(
        <Card noPad>
          {loadingImports?<div style={{padding:40,textAlign:'center'}}><Spin/></div>:imports.length===0?<Empty icon="📂" title="Chưa có lần import nào"/>:(
            <table style={{width:'100%',borderCollapse:'collapse'}}>
              <thead><tr style={{background:C.n[25],borderBottom:`1px solid ${C.n[150]}`}}>
                {['File','Loại','Nguồn','Trạng thái','Dòng / Import','Dị thường','Người import','Thời gian'].map(h=><th key={h} style={{padding:'10px 14px',textAlign:'left',fontSize:11,fontWeight:700,color:C.n[500]}}>{h}</th>)}
              </tr></thead>
              <tbody>{imports.map((im,i)=>{
                const st=STATUS_TAG[im.status]||{bg:C.n[50],txt:C.n[500],lbl:im.status};
                return(
                  <tr key={im._id} style={{borderBottom:`1px solid ${C.n[100]}`,background:i%2?C.n[25]:'#fff'}}>
                    <td style={{padding:'10px 14px',fontSize:12,color:C.n[700],fontWeight:600}}>{im.file_name||'—'}</td>
                    <td style={{padding:'10px 14px'}}><Tag>{im.metric_type}</Tag></td>
                    <td style={{padding:'10px 14px',fontSize:12,color:C.n[500]}}>{im.source}</td>
                    <td style={{padding:'10px 14px'}}><span style={{fontSize:11,padding:'3px 8px',borderRadius:6,background:st.bg,color:st.txt,fontWeight:600}}>{st.lbl}</span></td>
                    <td style={{padding:'10px 14px',fontSize:11,fontFamily:"'JetBrains Mono',monospace",color:C.n[600]}}>{im.rows_imported}/{im.rows_total}</td>
                    <td style={{padding:'10px 14px',fontSize:12,color:im.anomalies_found>0?C.amber[600]:C.n[400]}}>{im.anomalies_found||0}</td>
                    <td style={{padding:'10px 14px',fontSize:12,color:C.n[600]}}>{im.imported_by?.name||'—'}</td>
                    <td style={{padding:'10px 14px',fontSize:11,color:C.n[400]}}>{fmt.rel(im.createdAt)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          )}
        </Card>
      )}

      {/* Anomalies Tab */}
      {tab==='anomalies'&&(
        <div>
          {anomalies.length===0?<Card><Empty icon="✓" title="Không có dị thường mở" hint="Dữ liệu của bạn đang sạch và hợp lệ"/></Card>:(
            anomalies.map(a=>(
              <Card key={a._id} style={{marginBottom:12,padding:16,borderLeft:`3px solid ${a.severity==='error'?C.red[500]:C.amber[500]}`}}>
                <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:12}}>
                  <div>
                    <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4}}>
                      <span style={{fontSize:13,fontWeight:700,color:C.n[800]}}>{a.field}</span>
                      <Tag>{a.metric_type}</Tag>
                      <span style={{fontSize:11,padding:'2px 7px',borderRadius:5,background:a.severity==='error'?C.red[50]:C.amber[50],color:a.severity==='error'?C.red[700]:C.amber[700],fontWeight:600}}>{a.rule}</span>
                    </div>
                    <div style={{fontSize:12,color:C.n[600],marginBottom:4}}>{a.description}</div>
                    <div style={{fontSize:11,color:C.n[400]}}>Kỳ: <strong>{a.period}</strong> · Giá trị: <strong style={{fontFamily:"'JetBrains Mono',monospace"}}>{a.value}</strong>{a.expected_min!=null&&` · Kỳ vọng: ${a.expected_min}–${a.expected_max}`}</div>
                  </div>
                  <Btn variant="ghost" style={{fontSize:11,whiteSpace:'nowrap'}} onClick={()=>handleDismissAnomaly(a._id)}>Bỏ qua</Btn>
                </div>
              </Card>
            ))
          )}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   PAGE: FORECAST  (QA #4 — Predictive Analytics)
═══════════════════════════════════════════════════════════ */
function ForecastPage() {
  const[forecasts,setForecasts]=useState([]);
  const[loading,setLoading]=useState(true);
  const[regenerating,setRegen]=useState(false);
  const[regenError,setRegenError]=useState(null);
  const[selected,setSelected]=useState(null);
  const{user}=useAuth();

  useEffect(()=>{
    forecastAPI.get().then(r=>{
      const data=r.data||[];
      setForecasts(data);
      if(data.length>0)setSelected(data[0]);
    }).catch(()=>{}).finally(()=>setLoading(false));
  },[]);

  async function regen(){
    if(regenerating)return;
    setRegen(true);setRegenError(null);
    try{
      await forecastAPI.regenerate();
      const fr=await forecastAPI.get();
      const data=fr.data||[];
      setForecasts(data);
      if(data.length>0)setSelected(data[0]);
    }catch(e){setRegenError(e.message||'Không thể tạo lại dự báo');}
    setRegen(false);
  }

  const DIM_META={
    finance:{color:C.navy[500],label:'Finance',ico:'₫'},
    hr:{color:C.violet[600],label:'HR',ico:'人'},
    bhi:{color:C.green[600],label:'BHI',ico:'◈'},
    ops:{color:C.teal[600],label:'Operations',ico:'⚙'},
    strategy:{color:C.amber[600],label:'Strategy',ico:'🎯'},
  };

  const allData=selected?[
    ...(selected.historical_data||[]).map(d=>({period:d.period,historical:d.value})),
    ...(selected.predictions||[]).map(d=>({period:d.period,forecast:d.value,lower:d.lower,upper:d.upper})),
  ]:[];

  const meta=DIM_META[selected?.dimension]||DIM_META.finance;
  const hasAlerts=selected?.alerts?.length>0;

  return(
    <div className="anim-in">
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:20}}>
        <SHead title="Forecast & Prediction" sub="Dự báo xu hướng dựa trên dữ liệu lịch sử (Linear Regression)"/>
        <Btn variant="primary" onClick={regen} disabled={regenerating}>
          {regenerating?<><Spin sz={14}/> Đang tính...</>:'⟳ Tạo lại dự báo'}
        </Btn>
      </div>

      {regenError&&<div style={{padding:'10px 14px',borderRadius:8,background:'#fef2f2',border:'1px solid #fecaca',color:'#dc2626',fontSize:13,marginBottom:8}}>{regenError}</div>}

      {loading?<div style={{textAlign:'center',padding:60}}><Spin sz={28}/></div>:forecasts.length===0?<Card><Empty icon="📈" title="Chưa có dự báo" hint="Cần ít nhất 2 kỳ dữ liệu. Nhấn 'Tạo lại dự báo' để bắt đầu."/></Card>:(
        <div style={{display:'grid',gridTemplateColumns:'240px 1fr',gap:20}}>
          {/* Forecast list */}
          <div>
            <div style={{fontSize:11,fontWeight:700,color:C.n[400],marginBottom:8,textTransform:'uppercase',letterSpacing:'.08em'}}>Chỉ số dự báo</div>
            {forecasts.map(f=>{
              const m=DIM_META[f.dimension]||DIM_META.finance;
              const isActive=selected?._id===f._id;
              const hasAlert=f.alerts?.length>0;
              return(
                <button key={f._id} onClick={()=>setSelected(f)}
                  style={{width:'100%',padding:'10px 12px',borderRadius:10,border:`1px solid ${isActive?m.color:C.n[150]}`,background:isActive?`${m.color}08`:'#fff',cursor:'pointer',textAlign:'left',marginBottom:6,display:'flex',alignItems:'center',gap:10,transition:'all .15s'}}>
                  <div style={{width:32,height:32,borderRadius:8,background:`${m.color}15`,display:'flex',alignItems:'center',justifyContent:'center',fontSize:14,color:m.color}}>{m.ico}</div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:12,fontWeight:600,color:C.n[700]}}>{m.label}</div>
                    <div style={{fontSize:10,color:C.n[400],overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{f.metric}</div>
                  </div>
                  {hasAlert&&<span style={{fontSize:12,color:C.amber[600]}}>⚠</span>}
                </button>
              );
            })}
          </div>

          {/* Chart area */}
          {selected&&(
            <div>
              {/* Alert banner */}
              {hasAlerts&&(
                <div style={{background:C.amber[50],border:`1px solid ${C.amber[200]}`,borderRadius:10,padding:'12px 16px',marginBottom:16}}>
                  {selected.alerts.map((a,i)=>(
                    <div key={i} style={{fontSize:13,color:C.amber[700],display:'flex',alignItems:'flex-start',gap:8}}>
                      <span>⚠</span><div><strong>{a.period}</strong>: {a.message}</div>
                    </div>
                  ))}
                </div>
              )}

              <Card style={{marginBottom:16}}>
                <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:16}}>
                  <div>
                    <div style={{fontWeight:800,color:C.n[800],fontSize:15}}>{meta.label} → {selected.metric}</div>
                    <div style={{fontSize:12,color:C.n[400]}}>{selected.horizon} tháng dự báo · Method: {selected.method}</div>
                  </div>
                  <div style={{display:'flex',gap:8,alignItems:'center'}}>
                    <div style={{fontSize:11,color:C.n[500]}}>Độ tin cậy:</div>
                    <div style={{padding:'4px 10px',borderRadius:8,background:meta.color+'18',color:meta.color,fontWeight:700,fontSize:13,fontFamily:"'JetBrains Mono',monospace"}}>{selected.confidence}%</div>
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={280}>
                  <ComposedChart data={allData} margin={{left:0,right:10}}>
                    <CartesianGrid {...GR}/>
                    <XAxis dataKey="period" {...AX}/>
                    <YAxis {...AX}/>
                    <Tooltip {...TT}/>
                    <Legend wrapperStyle={{fontSize:11}}/>
                    <ReferenceLine x={selected.historical_data?.[selected.historical_data.length-1]?.period} stroke={C.n[200]} strokeDasharray="4 4" label={{value:'Now',position:'insideTopRight',fontSize:10,fill:C.n[400]}}/>
                    <Area dataKey="upper" fill={meta.color+'22'} stroke="none" name="Khoảng tin cậy" legendType="none"/>
                    <Area dataKey="lower" fill="#fff" stroke="none" legendType="none"/>
                    <Line dataKey="historical" stroke={meta.color} strokeWidth={2.5} dot={{r:3}} name="Lịch sử" connectNulls/>
                    <Line dataKey="forecast" stroke={meta.color} strokeWidth={2} strokeDasharray="6 3" dot={{r:4}} name="Dự báo" connectNulls/>
                  </ComposedChart>
                </ResponsiveContainer>
              </Card>

              {/* Prediction table */}
              <Card>
                <div style={{fontWeight:700,color:C.n[700],marginBottom:12,fontSize:13}}>Chi tiết dự báo</div>
                <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:8}}>
                  {selected.predictions.map(p=>(
                    <div key={p.period} style={{padding:'10px 12px',borderRadius:9,background:C.n[25],border:`1px solid ${C.n[100]}`,textAlign:'center'}}>
                      <div style={{fontSize:10,color:C.n[400],marginBottom:4}}>{p.period}</div>
                      <div style={{fontSize:16,fontWeight:800,color:meta.color,fontFamily:"'JetBrains Mono',monospace"}}>{typeof p.value==='number'?p.value.toFixed(1):p.value}</div>
                      {p.lower!=null&&<div style={{fontSize:9,color:C.n[300],marginTop:2}}>{p.lower.toFixed(1)} – {p.upper.toFixed(1)}</div>}
                    </div>
                  ))}
                </div>
              </Card>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   PAGE: ACTIONS  (QA #10 — Workflow System)
═══════════════════════════════════════════════════════════ */
function ActionsPage() {
  const[actions,setActions]=useState([]);
  const[summary,setSummary]=useState([]);
  const[loading,setLoading]=useState(true);
  const[filter,setFilter]=useState({status:'',category:'',priority:''});
  const[showCreate,setShowCreate]=useState(false);
  const[form,setForm]=useState({title:'',description:'',category:'system',priority:'medium',due_date:'',department:''});
  const[saving,setSaving]=useState(false);
  const[team,setTeam]=useState([]);

  const loadActions = useCallback(async()=>{
    setLoading(true);
    try{
      const[ar,tr]=await Promise.all([actionsAPI.get(filter),teamAPI.get()]);
      setActions(ar.data?.actions||[]);setSummary(ar.data?.summary||[]);
      setTeam(tr.data||[]);
    }catch(e){}finally{setLoading(false);}
  },[filter]);
  useEffect(()=>{loadActions();},[loadActions]);

  async function handleCreate(){
    setSaving(true);
    try{
      await actionsAPI.create(form);
      setShowCreate(false);
      setForm({title:'',description:'',category:'system',priority:'medium',due_date:'',department:''});
      loadActions();
    }catch(e){console.error(e);}
    setSaving(false);
  }

  async function handleStatusChange(id,status){
    try{
      const r=await actionsAPI.update(id,{status});
      setActions(p=>p.map(a=>a._id===id?{...a,...(r.data||{})}:a));
    }catch(e){console.error('Status update failed:',e.message);}
  }

  const PRIORITY_COLORS={critical:C.red[600],high:C.amber[600],medium:C.navy[400],low:C.n[400]};
  const STATUS_CONFIG={open:{bg:C.navy[50],txt:C.navy[600],lbl:'Open'},in_progress:{bg:C.amber[50],txt:C.amber[600],lbl:'In Progress'},completed:{bg:C.green[50],txt:C.green[600],lbl:'Completed'},cancelled:{bg:C.n[50],txt:C.n[400],lbl:'Cancelled'}};
  const sumMap=Object.fromEntries(summary.map(s=>[s._id,s.count]));

  return(
    <div className="anim-in">
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:20}}>
        <SHead title="Action Management" sub="Workflow xử lý vấn đề — giao việc, theo dõi tiến độ"/>
        <Btn variant="primary" onClick={()=>setShowCreate(true)}>+ Tạo Action</Btn>
      </div>

      {/* Summary */}
      <div style={{display:'grid',gridTemplateColumns:'repeat(4,1fr)',gap:12,marginBottom:20}}>
        {[{k:'open',lbl:'Open',c:C.navy[500]},{k:'in_progress',lbl:'In Progress',c:C.amber[600]},{k:'completed',lbl:'Completed',c:C.green[600]},{k:'cancelled',lbl:'Cancelled',c:C.n[400]}].map(s=>(
          <Card key={s.k} hover style={{padding:'14px 16px',cursor:'pointer',borderLeft:`3px solid ${s.c}`}} onClick={()=>setFilter(p=>({...p,status:filter.status===s.k?'':s.k}))}>
            <div style={{fontSize:22,fontWeight:800,color:s.c,fontFamily:"'JetBrains Mono',monospace"}}>{sumMap[s.k]||0}</div>
            <div style={{fontSize:11,color:C.n[400]}}>{s.lbl}</div>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div style={{display:'flex',gap:8,marginBottom:16,flexWrap:'wrap',alignItems:'center'}}>
        <Sel value={filter.status} onChange={e=>setFilter(p=>({...p,status:e.target.value}))} style={{width:150}}>
          <option value="">Tất cả trạng thái</option>
          {['open','in_progress','completed','cancelled'].map(s=><option key={s} value={s}>{s==='open'?'Open':s==='in_progress'?'In Progress':s==='completed'?'Completed':'Cancelled'}</option>)}
        </Sel>
        <Sel value={filter.category} onChange={e=>setFilter(p=>({...p,category:e.target.value}))} style={{width:140}}>
          <option value="">Tất cả phân loại</option>
          {['finance','hr','ops','strategy','system'].map(c=><option key={c} value={c}>{c.charAt(0).toUpperCase()+c.slice(1)}</option>)}
        </Sel>
        <Sel value={filter.priority} onChange={e=>setFilter(p=>({...p,priority:e.target.value}))} style={{width:140}}>
          <option value="">Mức ưu tiên</option>
          {['critical','high','medium','low'].map(p=><option key={p} value={p}>{p.charAt(0).toUpperCase()+p.slice(1)}</option>)}
        </Sel>
        {(filter.status||filter.category||filter.priority)&&(
          <Btn variant="ghost" size="sm" onClick={()=>setFilter({status:'',category:'',priority:''})}>× Reset</Btn>
        )}
        <span style={{marginLeft:'auto',fontSize:12,color:'#717171'}}>{actions.length} actions</span>
      </div>

      {/* Create modal */}
      {showCreate&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.4)',zIndex:1000,display:'flex',alignItems:'center',justifyContent:'center'}}>
          <Card style={{width:480,maxWidth:'95vw',maxHeight:'85vh',overflow:'auto'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:16}}>
              <h3 style={{fontWeight:700,color:C.n[800]}}>Tạo Action mới</h3>
              <button onClick={()=>setShowCreate(false)} style={{border:'none',background:'none',fontSize:20,cursor:'pointer',color:C.n[400]}}>×</button>
            </div>
            {[
              {lbl:'Tiêu đề*',key:'title',type:'text'},
              {lbl:'Mô tả',key:'description',type:'textarea'},
              {lbl:'Deadline',key:'due_date',type:'date'},
              {lbl:'Phòng ban',key:'department',type:'text'},
            ].map(f=>(
              <div key={f.key} style={{marginBottom:12}}>
                <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>{f.lbl}</label>
                {f.type==='textarea'
                  ?<textarea value={form[f.key]} onChange={e=>setForm(p=>({...p,[f.key]:e.target.value}))} rows={3} style={{width:'100%',padding:'9px 12px',borderRadius:9,border:`1px solid ${C.n[200]}`,fontSize:13,fontFamily:'inherit',resize:'vertical',boxSizing:'border-box'}}/>
                  :<Inp type={f.type} value={form[f.key]} onChange={e=>setForm(p=>({...p,[f.key]:e.target.value}))}/>
                }
              </div>
            ))}
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:16}}>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Category</label>
                <Sel value={form.category} onChange={e=>setForm(p=>({...p,category:e.target.value}))}>
                  {['finance','hr','ops','strategy','system'].map(c=><option key={c} value={c}>{c}</option>)}
                </Sel>
              </div>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Priority</label>
                <Sel value={form.priority} onChange={e=>setForm(p=>({...p,priority:e.target.value}))}>
                  {['critical','high','medium','low'].map(p=><option key={p} value={p}>{p}</option>)}
                </Sel>
              </div>
            </div>
            <div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
              <Btn variant="ghost" onClick={()=>setShowCreate(false)}>Huỷ</Btn>
              <Btn variant="primary" disabled={!form.title||saving} onClick={handleCreate}>{saving?<Spin sz={14}/>:'Tạo'}</Btn>
            </div>
          </Card>
        </div>
      )}

      {/* Actions list */}
      {loading?<div style={{textAlign:'center',padding:40}}><Spin sz={24}/></div>:actions.length===0?<Card style={{padding:'48px 24px',textAlign:'center'}}>
          <div style={{fontSize:48,marginBottom:12}}>📋</div>
          <p style={{fontWeight:700,fontSize:15,color:'#383838',marginBottom:8}}>Chưa có Action nào</p>
          <p style={{fontSize:13,color:'#717171',marginBottom:20}}>Tạo action đầu tiên để bắt đầu theo dõi công việc</p>
          <Btn variant="primary" onClick={()=>setShowCreate(true)}>+ Tạo Action đầu tiên</Btn>
        </Card>:(
        <div>{actions.map(a=>{
          const sc=STATUS_CONFIG[a.status]||{bg:C.n[50],txt:C.n[500],lbl:a.status};
          const pc=PRIORITY_COLORS[a.priority]||C.n[400];
          const isOverdue=a.due_date&&new Date(a.due_date)<new Date()&&a.status!=='completed';
          return(
            <Card key={a._id} style={{marginBottom:10,padding:16,borderLeft:`3px solid ${pc}`}}>
              <div style={{display:'flex',alignItems:'flex-start',gap:14}}>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:4,flexWrap:'wrap'}}>
                    <span style={{fontWeight:700,color:C.n[800],fontSize:13}}>{a.title}</span>
                    <span style={{fontSize:10,padding:'2px 7px',borderRadius:5,background:sc.bg,color:sc.txt,fontWeight:600}}>{sc.lbl}</span>
                    <Tag>{a.category}</Tag>
                    {isOverdue&&<span style={{fontSize:10,padding:'2px 7px',borderRadius:5,background:C.red[50],color:C.red[700],fontWeight:600}}>! Quá hạn</span>}
                  </div>
                  {a.description&&<div style={{fontSize:12,color:C.n[500],marginBottom:6}}>{a.description}</div>}
                  <div style={{display:'flex',gap:16,fontSize:11,color:C.n[400]}}>
                    {a.owner_name&&<span>👤 {a.owner_name}</span>}
                    {a.department&&<span>🏢 {a.department}</span>}
                    {a.due_date&&<span style={{color:isOverdue?C.red[600]:'inherit'}}>📅 {fmt.date(a.due_date)}</span>}
                    {a.progress>0&&<span>📊 {a.progress}%</span>}
                  </div>
                  <div style={{marginTop:8,height:3,background:C.n[100],borderRadius:99,overflow:'hidden'}}>
                    <div style={{width:`${a.progress||0}%`,height:'100%',
                      background:a.progress>=100?C.green[600]:a.progress>=60?C.navy[400]:C.amber[600],
                      borderRadius:99,transition:'width .5s cubic-bezier(0.22,1,0.36,1)'}}/> 
                  </div>
                </div>
                <div style={{display:'flex',gap:6,flexShrink:0}}>
                  {a.status==='open'&&<Btn variant="ghost" style={{fontSize:11,padding:'5px 9px'}} onClick={()=>handleStatusChange(a._id,'in_progress')}>▶ Start</Btn>}
                  {a.status==='in_progress'&&<Btn variant="success" style={{fontSize:11,padding:'5px 9px'}} onClick={()=>handleStatusChange(a._id,'completed')}>Hoàn thành</Btn>}
                </div>
              </div>
            </Card>
          );
        })}</div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   PAGE: KPI FRAMEWORK  (QA #13)
═══════════════════════════════════════════════════════════ */
function KpiPage() {
  const[kpis,setKpis]=useState([]);
  const[loading,setLoading]=useState(true);
  const[showCreate,setShowCreate]=useState(false);
  const[form,setForm]=useState({title:'',description:'',category:'overall',period:'',owner_name:'',department:'',key_results:[{title:'',target:0,unit:'%',current:0}]});
  const[saving,setSaving]=useState(false);

  useEffect(()=>{
    kpiAPI.get().then(r=>setKpis(r.data||[])).catch(()=>{}).finally(()=>setLoading(false));
  },[]);

  function addKR(){ setForm(p=>({...p,key_results:[...p.key_results,{title:'',target:0,unit:'%',current:0}]})); }
  function updateKR(i,k,v){ setForm(p=>{ const kr=[...p.key_results]; kr[i]={...kr[i],[k]:v}; return{...p,key_results:kr}; }); }
  function removeKR(i){ setForm(p=>({...p,key_results:p.key_results.filter((_,idx)=>idx!==i)})); }

  async function handleCreate(){
    setSaving(true);
    try{
      const r=await kpiAPI.create({...form,key_results:form.key_results.map(kr=>({...kr,target:parseFloat(kr.target)||0,current:parseFloat(kr.current)||0}))});
      if(r.data)setKpis(p=>[r.data,...p]);
      setShowCreate(false);
      setForm({title:'',description:'',category:'overall',period:'',owner_name:'',department:'',key_results:[{title:'',target:0,unit:'%',current:0}]});
    }catch(e){console.error('KPI create failed:',e.message);}
    setSaving(false);
  }

  async function handleUpdateKRProgress(kpiId,krIndex,current,kpi){
    try{
      const updKRs=kpi.key_results.map((kr,i)=>{
        if(i!==krIndex)return kr;
        const progress=Math.min(100,Math.round((parseFloat(current)||0)/(kr.target||1)*100));
        const status=progress>=100?'completed':progress>=70?'on_track':progress>=40?'at_risk':'behind';
        return{...kr,current:parseFloat(current)||0,progress,status};
      });
      const r=await kpiAPI.update(kpiId,{key_results:updKRs});
      if(r.data)setKpis(p=>p.map(k=>k._id===kpiId?r.data:k));
    }catch(e){console.error('KPI update failed:',e.message);}
  }

  const CAT_COLORS={finance:C.navy[500],hr:C.violet[600],ops:C.teal[600],strategy:C.amber[600],overall:C.green[600]};
  const KR_STATUS={on_track:{c:C.green[600],lbl:'On Track'},at_risk:{c:C.amber[600],lbl:'At Risk'},behind:{c:C.red[600],lbl:'Behind'},completed:{c:C.navy[400],lbl:'Done'}};

  return(
    <div className="anim-in">
      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:20}}>
        <SHead title="KPI Framework" sub="OKR-style: Objectives & Key Results — gắn KPI với từng bộ phận"/>
        <Btn variant="primary" onClick={()=>setShowCreate(true)}>+ Tạo Objective</Btn>
      </div>

      {/* Create Modal */}
      {showCreate&&(
        <div style={{position:'fixed',inset:0,background:'rgba(0,0,0,.4)',zIndex:1000,display:'flex',alignItems:'center',justifyContent:'center',padding:20}}>
          <Card style={{width:560,maxWidth:'95vw',maxHeight:'90vh',overflow:'auto'}}>
            <div style={{display:'flex',justifyContent:'space-between',marginBottom:16}}>
              <h3 style={{fontWeight:700,color:C.n[800]}}>Tạo Objective mới</h3>
              <button onClick={()=>setShowCreate(false)} style={{border:'none',background:'none',fontSize:20,cursor:'pointer'}}>×</button>
            </div>
            <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:12,marginBottom:12}}>
              <div style={{gridColumn:'1/-1'}}>
                <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Objective *</label>
                <Inp value={form.title} onChange={e=>setForm(p=>({...p,title:e.target.value}))} placeholder="VD: Cải thiện hiệu quả vận hành"/>
              </div>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Category</label>
                <Sel value={form.category} onChange={e=>setForm(p=>({...p,category:e.target.value}))}>
                  {['overall','finance','hr','ops','strategy'].map(c=><option key={c} value={c}>{c}</option>)}
                </Sel>
              </div>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Quý / Period *</label>
                <Inp value={form.period} onChange={e=>setForm(p=>({...p,period:e.target.value}))} placeholder="VD: 2025-Q2"/>
              </div>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Owner</label>
                <Inp value={form.owner_name} onChange={e=>setForm(p=>({...p,owner_name:e.target.value}))}/>
              </div>
              <div>
                <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Phòng ban</label>
                <Inp value={form.department} onChange={e=>setForm(p=>({...p,department:e.target.value}))}/>
              </div>
            </div>
            <div style={{fontWeight:600,color:C.n[700],fontSize:12,marginBottom:8}}>Key Results</div>
            {form.key_results.map((kr,i)=>(
              <div key={i} style={{padding:'10px 12px',border:`1px solid ${C.n[150]}`,borderRadius:9,marginBottom:8,background:C.n[25]}}>
                <div style={{display:'grid',gridTemplateColumns:'1fr 80px 60px auto',gap:8,alignItems:'center'}}>
                  <Inp value={kr.title} onChange={e=>updateKR(i,'title',e.target.value)} placeholder={`KR ${i+1}: VD: Giảm thời gian giao hàng 20%`}/>
                  <Inp type="number" value={kr.target} onChange={e=>updateKR(i,'target',e.target.value)} placeholder="Target"/>
                  <Inp value={kr.unit} onChange={e=>updateKR(i,'unit',e.target.value)} placeholder="Unit"/>
                  <button onClick={()=>removeKR(i)} style={{border:'none',background:'none',color:C.red[500],cursor:'pointer',fontSize:16,padding:'4px'}}>×</button>
                </div>
              </div>
            ))}
            <button onClick={addKR} style={{width:'100%',padding:'8px',border:`1px dashed ${C.n[200]}`,borderRadius:9,background:'none',color:C.navy[400],cursor:'pointer',fontSize:12,fontWeight:600,marginBottom:16}}>+ Thêm Key Result</button>
            <div style={{display:'flex',gap:8,justifyContent:'flex-end'}}>
              <Btn variant="ghost" onClick={()=>setShowCreate(false)}>Huỷ</Btn>
              <Btn variant="primary" disabled={!form.title||!form.period||saving} onClick={handleCreate}>{saving?<Spin sz={14}/>:'Tạo'}</Btn>
            </div>
          </Card>
        </div>
      )}

      {loading?<div style={{textAlign:'center',padding:40}}><Spin sz={24}/></div>:kpis.length===0?<Card style={{padding:'48px 24px',textAlign:'center'}}>
          <div style={{fontSize:48,marginBottom:12}}>🎯</div>
          <p style={{fontWeight:700,fontSize:15,color:'#383838',marginBottom:8}}>Chưa có Objective nào</p>
          <p style={{fontSize:13,color:'#717171',marginBottom:20}}>Định nghĩa OKRs để gắn KPI với từng bộ phận</p>
          <Btn variant="primary" onClick={()=>setShowCreate(true)}>+ Tạo Objective đầu tiên</Btn>
        </Card>:(
        <div>{kpis.map(kpi=>{
          const catColor=CAT_COLORS[kpi.category]||C.navy[400];
          const statusColors={active:{bg:C.green[50],txt:C.green[700]},completed:{bg:C.navy[50],txt:C.navy[600]},paused:{bg:C.amber[50],txt:C.amber[600]},cancelled:{bg:C.n[50],txt:C.n[400]}};
          const sc=statusColors[kpi.status]||statusColors.active;
          return(
            <Card key={kpi._id} style={{marginBottom:14,padding:20,borderTop:`3px solid ${catColor}`}}>
              <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',marginBottom:12}}>
                <div>
                  <div style={{display:'flex',gap:8,alignItems:'center',marginBottom:4}}>
                    <span style={{fontWeight:800,color:C.n[800],fontSize:15}}>{kpi.title}</span>
                    <span style={{fontSize:10,padding:'2px 7px',borderRadius:5,background:sc.bg,color:sc.txt,fontWeight:600}}>{kpi.status}</span>
                    <Tag>{kpi.category}</Tag>
                  </div>
                  <div style={{fontSize:11,color:C.n[400]}}>
                    {kpi.period&&<span style={{marginRight:12}}>📅 {kpi.period}</span>}
                    {kpi.owner_name&&<span style={{marginRight:12}}>👤 {kpi.owner_name}</span>}
                    {kpi.department&&<span>🏢 {kpi.department}</span>}
                  </div>
                </div>
                <div style={{textAlign:'center',flexShrink:0}}>
                  <div style={{fontSize:24,fontWeight:800,color:catColor,fontFamily:"'JetBrains Mono',monospace"}}>{kpi.overall_progress||0}%</div>
                  <div style={{fontSize:10,color:C.n[400]}}>Overall</div>
                  <div style={{marginTop:4,width:60,height:4,background:C.n[100],borderRadius:99,overflow:'hidden'}}>
                    <div style={{width:`${kpi.overall_progress||0}%`,height:'100%',background:catColor,borderRadius:99}}/>
                  </div>
                </div>
              </div>
              {/* Key Results */}
              <div style={{borderTop:`1px solid ${C.n[100]}`,paddingTop:12}}>
                <div style={{fontSize:11,fontWeight:700,color:C.n[500],marginBottom:8}}>Key Results</div>
                {kpi.key_results?.map((kr,i)=>{
                  const krs=KR_STATUS[kr.status]||KR_STATUS.on_track;
                  return(
                    <div key={i} style={{display:'flex',alignItems:'center',gap:12,marginBottom:8}}>
                      <div style={{flex:1,minWidth:0}}>
                        <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:3}}>
                          <span style={{fontSize:12,color:C.n[700]}}>{kr.title}</span>
                          <span style={{fontSize:10,padding:'1px 6px',borderRadius:4,background:`${krs.c}15`,color:krs.c,fontWeight:600}}>{krs.lbl}</span>
                        </div>
                        <div style={{height:5,background:C.n[100],borderRadius:99,overflow:'hidden'}}>
                          <div style={{width:`${kr.progress||0}%`,height:'100%',background:krs.c,borderRadius:99,transition:'width .4s'}}/>
                        </div>
                      </div>
                      <div style={{display:'flex',alignItems:'center',gap:4,flexShrink:0}}>
                        <input type="number" defaultValue={kr.current}
                          onBlur={e=>{if(+e.target.value!==kr.current)handleUpdateKRProgress(kpi._id,i,e.target.value,kpi);}}
                          onKeyDown={e=>{if(e.key==='Enter')e.target.blur();}}
                          style={{width:64,padding:'4px 6px',border:`1.5px solid ${C.n[200]}`,borderRadius:7,
                            fontSize:11,fontFamily:"'JetBrains Mono',monospace",textAlign:'right',outline:'none'}}
                        />
                        <span style={{fontSize:11,color:C.n[400]}}>/ {kr.target} {kr.unit}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          );
        })}</div>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   PAGE: AUDIT LOG  (QA #12)
═══════════════════════════════════════════════════════════ */
function AuditLogPage() {
  const[logs,setLogs]=useState([]);
  const[loading,setLoading]=useState(true);
  const[filter,setFilter]=useState({resource:'',action:'',from:'',to:''});
  const[page,setPage]=useState(1);
  const[total,setTotal]=useState(0);
  const LIMIT=30;

  useEffect(()=>{
    setLoading(true);
    // Debounce: wait 400ms after filter changes before firing request
    const timer=setTimeout(()=>{
      auditAPI.get({...filter,page,limit:LIMIT}).then(r=>{
        setLogs(r.data?.logs||[]);
        setTotal(r.data?.pagination?.total||0);
      }).catch(()=>{}).finally(()=>setLoading(false));
    },400);
    return()=>clearTimeout(timer);
  },[filter,page]);

  const ACTION_COLORS={CREATE:C.green[600],UPDATE:C.navy[400],DELETE:C.red[600],LOGIN:C.teal[600],LOGOUT:C.n[400],IMPORT:C.violet[600],RESOLVE_ALERT:C.amber[600],EXPORT:C.n[500],UPDATE_PERMISSIONS:C.amber[700]};
  const RESOURCES=['','User','Company','FinanceMetric','HrMetric','OpsMetric','StrategyMetric','Action','KpiFramework','Alert','DataImport','Report'];
  const ACTIONS=['','CREATE','UPDATE','DELETE','LOGIN','LOGOUT','IMPORT','RESOLVE_ALERT','EXPORT','UPDATE_PERMISSIONS'];

  return(
    <div className="anim-in">
      <SHead title="Audit Log" sub="Lịch sử thay đổi — ai làm gì, khi nào, trước/sau như thế nào"/>

      {/* Filters */}
      <Card style={{marginBottom:20,padding:14}}>
        <div style={{display:'flex',gap:10,flexWrap:'wrap',alignItems:'flex-end'}}>
          <div>
            <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Resource</label>
            <Sel value={filter.resource} onChange={e=>{setFilter(p=>({...p,resource:e.target.value}));setPage(1);}} style={{width:160}}>
              {RESOURCES.map(r=><option key={r} value={r}>{r||'Tất cả'}</option>)}
            </Sel>
          </div>
          <div>
            <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Action</label>
            <Sel value={filter.action} onChange={e=>{setFilter(p=>({...p,action:e.target.value}));setPage(1);}} style={{width:160}}>
              {ACTIONS.map(a=><option key={a} value={a}>{a||'Tất cả'}</option>)}
            </Sel>
          </div>
          <div>
            <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Từ ngày</label>
            <Inp type="date" value={filter.from} onChange={e=>{setFilter(p=>({...p,from:e.target.value}));setPage(1);}} style={{width:140}}/>
          </div>
          <div>
            <label style={{fontSize:11,fontWeight:600,color:C.n[500],display:'block',marginBottom:4}}>Đến ngày</label>
            <Inp type="date" value={filter.to} onChange={e=>{setFilter(p=>({...p,to:e.target.value}));setPage(1);}} style={{width:140}}/>
          </div>
          <Btn variant="ghost" onClick={()=>{setFilter({resource:'',action:'',from:'',to:''});setPage(1);}}>Reset</Btn>
        </div>
      </Card>

      <Card noPad>
        {loading?<div style={{padding:40,textAlign:'center'}}><Spin sz={24}/></div>:logs.length===0?<div style={{padding:40}}><Empty icon="📋" title="Không có log nào"/></div>:(
          <>
          <table style={{width:'100%',borderCollapse:'collapse'}}>
            <thead><tr style={{background:C.n[25],borderBottom:`1px solid ${C.n[150]}`}}>
              {['Thời gian','User','Role','Action','Resource','Kỳ','IP','Chi tiết'].map(h=><th key={h} style={{padding:'10px 14px',textAlign:'left',fontSize:11,fontWeight:700,color:C.n[500]}}>{h}</th>)}
            </tr></thead>
            <tbody>{logs.map((log,i)=>{
              const ac=ACTION_COLORS[log.action]||C.n[500];
              return(
                <tr key={log._id} style={{borderBottom:`1px solid ${C.n[100]}`,background:i%2?C.n[25]:'#fff'}}>
                  <td style={{padding:'9px 14px',fontSize:11,color:C.n[500],fontFamily:"'JetBrains Mono',monospace",whiteSpace:'nowrap'}}>{fmt.rel(log.createdAt)}</td>
                  <td style={{padding:'9px 14px',fontSize:12,fontWeight:600,color:C.n[700]}}>{log.user_name||'—'}</td>
                  <td style={{padding:'9px 14px'}}>{log.user_role&&<Tag>{log.user_role}</Tag>}</td>
                  <td style={{padding:'9px 14px'}}><span style={{fontSize:10,padding:'2px 7px',borderRadius:5,background:`${ac}15`,color:ac,fontWeight:700}}>{log.action}</span></td>
                  <td style={{padding:'9px 14px',fontSize:12,color:C.n[600]}}>{log.resource}</td>
                  <td style={{padding:'9px 14px',fontSize:11,color:C.n[500],fontFamily:"'JetBrains Mono',monospace"}}>{log.period||'—'}</td>
                  <td style={{padding:'9px 14px',fontSize:10,color:C.n[400]}}>{log.ip_address||'—'}</td>
                  <td style={{padding:'9px 14px',fontSize:11,color:C.n[400],maxWidth:200}}>
                    {log.changed_fields?.length>0&&<span>Changed: {log.changed_fields.join(', ')}</span>}
                    {log.metadata&&<span>{JSON.stringify(log.metadata).slice(0,60)}</span>}
                  </td>
                </tr>
              );
            })}</tbody>
          </table>
          {/* Pagination */}
          <div style={{padding:'12px 16px',display:'flex',alignItems:'center',justifyContent:'space-between',borderTop:`1px solid ${C.n[100]}`}}>
            <div style={{fontSize:12,color:C.n[500]}}>Tổng {total} logs · Trang {page}/{Math.ceil(total/LIMIT)}</div>
            <div style={{display:'flex',gap:6}}>
              <Btn variant="ghost" disabled={page<=1} onClick={()=>setPage(p=>p-1)} style={{padding:'5px 12px',fontSize:12}}>← Trước</Btn>
              <Btn variant="ghost" disabled={page>=Math.ceil(total/LIMIT)} onClick={()=>setPage(p=>p+1)} style={{padding:'5px 12px',fontSize:12}}>Sau →</Btn>
            </div>
          </div>
          </>
        )}
      </Card>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   PAGE: ROOT CAUSE  (QA #8 — embedded in Dashboard widget)
   + Enhanced SETTINGS with Team Permissions (QA #9+#11)
═══════════════════════════════════════════════════════════ */

function SettingsPage() {
  const{user,logout}=useAuth();
  const[company,setCompany]=useState({name:'',industry:'',color:'',headcount:'',annual_revenue:''});
  const[bhiW,setBhiW]=useState({finance:40,hr:30,operations:20,strategy:10});
  const[saving,setSaving]=useState(false);
  const[toast,setToast]=useState(null);
  const f=k=>e=>setCompany(p=>({...p,[k]:e.target.value}));

  useEffect(()=>{
    companyAPI.get().then(r=>{
      const d=r.data;
      if(!d)return;
      setCompany({name:d.name||'',industry:d.industry||'',color:d.color||'',
        headcount:d.headcount||'',annual_revenue:d.annual_revenue||''});
      setBhiW(d.bhi_weights||{finance:40,hr:30,operations:20,strategy:10});
    }).catch(()=>{});
  },[]);

  const save=async()=>{
    setSaving(true);
    try{
      await companyAPI.update({...company,headcount:+company.headcount||0,
        annual_revenue:+company.annual_revenue||0,bhi_weights:bhiW});
      setToast({msg:'Đã lưu cài đặt thành công!',type:'success'});
    }catch(e){setToast({msg:e.message,type:'error'});}finally{setSaving(false);}
  };

  const totalW=bhiW.finance+bhiW.hr+bhiW.operations+bhiW.strategy;
  const WCONF=[
    {k:'finance',   lbl:'Finance',    co:C.navy[400]},
    {k:'hr',        lbl:'HR',         co:C.violet[600]},
    {k:'operations',lbl:'Operations', co:C.green[600]},
    {k:'strategy',  lbl:'Strategy',   co:C.amber[600]},
  ];
  const INDUSTRIES=['SaaS','AgriTech','E-Commerce','FinTech','EdTech','HealthTech','Logistics','Manufacturing','Retail','Consulting','Other'];

  return(
    <div style={{display:'flex',flexDirection:'column',gap:18,maxWidth:660}}>
      {toast&&<Toast {...toast} onClose={()=>setToast(null)}/>}

      {/* Account */}
      <Card>
        <SHead title="Tài khoản" sub="Thông tin người dùng hiện tại"/>
        <div style={{display:'flex',alignItems:'center',gap:16,marginBottom:16}}>
          <div style={{width:52,height:52,borderRadius:14,display:'flex',alignItems:'center',
            justifyContent:'center',fontWeight:900,fontSize:20,color:'#fff',
            background:`linear-gradient(135deg,${C.navy[500]},${C.violet[600]})`}}>{user?.avatar}</div>
          <div>
            <div style={{fontWeight:700,fontSize:16,color:C.n[900]}}>{user?.name}</div>
            <div style={{fontSize:13,color:C.n[400],marginTop:2}}>{user?.email}</div>
            <div style={{marginTop:6,display:'flex',gap:6}}>
              <Pill color="navy">{user?.role}</Pill>
              {user?.company&&<Pill color="gray">{user.company.name}</Pill>}
            </div>
          </div>
        </div>
        <Divider/>
        <div style={{display:'flex',gap:10}}>
          <Btn variant="secondary" size="sm" onClick={logout}>⏻ Đăng xuất</Btn>
        </div>
      </Card>

      {/* Company info */}
      <Card>
        <SHead title="Thông tin công ty" sub="Cập nhật thông tin cơ bản"/>
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
          <Inp label="Tên công ty"       value={company.name}           placeholder="TechVenture JSC" onChange={f('name')}/>
          <Sel label="Ngành nghề"        value={company.industry}        onChange={f('industry')}
            options={INDUSTRIES.map(i=>({value:i,label:i}))}/>
          <Inp label="Số nhân viên"      value={company.headcount}       placeholder="185"            onChange={f('headcount')} type="number"/>
          <Inp label="Doanh thu năm (VND)"value={company.annual_revenue} placeholder="60000000000"   onChange={f('annual_revenue')} type="number"/>
          <div>
            <label style={{display:'block',fontSize:12,fontWeight:600,color:C.n[600],marginBottom:5}}>Màu thương hiệu</label>
            <div style={{display:'flex',alignItems:'center',gap:12}}>
              <input type="color" value={company.color||'#1e3e8c'} onChange={f('color')}
                style={{width:44,height:44,borderRadius:10,border:`1.5px solid ${C.n[200]}`,cursor:'pointer',padding:3}}/>
              <span style={{fontFamily:"'JetBrains Mono',monospace",fontSize:12,color:C.n[600]}}>{company.color}</span>
            </div>
          </div>
        </div>
      </Card>

      {/* BHI Weights */}
      <Card>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'flex-start',marginBottom:16,
          paddingBottom:14,borderBottom:`1px solid ${C.n[100]}`}}>
          <div>
            <h3 style={{fontWeight:700,fontSize:15,color:C.n[900]}}>BHI Weights</h3>
            <p style={{fontSize:12,color:C.n[400],marginTop:2}}>Tỉ trọng từng chiều trong tổng BHI Score</p>
          </div>
          <Pill color={totalW===100?'green':'red'}>{totalW===100?'✓ ':''} Tổng: {totalW}%</Pill>
        </div>

        {/* Pie preview */}
        <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:16,marginBottom:16}}>
          <div>
            {WCONF.map(({k,lbl,co})=>(
              <div key={k} style={{marginBottom:16}}>
                <div style={{display:'flex',justifyContent:'space-between',marginBottom:7}}>
                  <div style={{display:'flex',alignItems:'center',gap:8}}>
                    <div style={{width:8,height:8,borderRadius:99,background:co}}/>
                    <span style={{fontSize:13,fontWeight:600,color:C.n[700]}}>{lbl}</span>
                  </div>
                  <span style={{fontSize:14,fontWeight:800,fontFamily:"'JetBrains Mono',monospace",color:C.n[900]}}>{bhiW[k]}%</span>
                </div>
                <input type="range" min={0} max={100} step={5} value={bhiW[k]}
                  onChange={e=>setBhiW(p=>({...p,[k]:+e.target.value}))}
                  style={{width:'100%',background:`linear-gradient(to right,${co} ${bhiW[k]}%,${C.n[150]} ${bhiW[k]}%)`}}/>
              </div>
            ))}
          </div>
          {/* Pie chart */}
          <div style={{display:'flex',alignItems:'center',justifyContent:'center'}}>
            <ResponsiveContainer width="100%" height={160}>
              <PieChart>
                <Pie data={WCONF.map(({k,lbl,co})=>({name:lbl,value:bhiW[k],fill:co}))}
                  cx="50%" cy="50%" innerRadius={40} outerRadius={72}
                  dataKey="value" strokeWidth={2} stroke="#fff">
                  {WCONF.map(({co},idx)=><Cell key={idx} fill={co}/>)}
                </Pie>
                <Tooltip formatter={(v,n)=>[`${v}%`,n]} contentStyle={{...TT.contentStyle,fontSize:11}}/>
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {totalW!==100&&<AlertBanner type="error">Tổng weights phải đúng 100%. Hiện tại: <strong>{totalW}%</strong></AlertBanner>}
      </Card>

      {/* Role permissions table */}
      <Card>
        <SHead title="Phân quyền hệ thống" sub="Vai trò và quyền truy cập"/>
        <DataTable
          heads={['Vai trò','Quyền ghi','Quản trị','Trang được truy cập']}
          rows={[
            ['Admin',   <Pill color="green">Có</Pill>, <Pill color="green">Có</Pill>,  <Tag color="navy">Toàn bộ</Tag>],
            ['Manager', <Pill color="green">Có</Pill>, <Pill color="gray">Không</Pill>,<Tag color="navy">8 trang</Tag>],
            ['Analyst', <Pill color="gray">Không</Pill>,<Pill color="gray">Không</Pill>,<Tag color="gray">7 trang</Tag>],
            ['Viewer',  <Pill color="gray">Không</Pill>,<Pill color="gray">Không</Pill>,<Tag color="gray">2 trang</Tag>],
          ]}
        />
      </Card>

      <div style={{display:'flex',alignItems:'center',gap:14}}>
        <Btn onClick={save} loading={saving} disabled={totalW!==100}>Lưu tất cả thay đổi</Btn>
        <span style={{fontSize:12,color:C.n[400]}}>BHI weights áp dụng từ lần tính tiếp theo</span>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   NOTIFICATIONS PANEL (slide-in)
═══════════════════════════════════════════════════════════ */
function NotifPanel({open,onClose,onMarkRead}) {
  const[items,setItems]=useState([]);
  const[busy,setBusy]=useState(true);
  const[unread,setUnread]=useState(0);

  useEffect(()=>{
    if(!open)return;
    setBusy(true);
    notificationsAPI.get().then(r=>{
      setItems(r.data?.notifications||[]);
      setUnread(r.data?.unread_count||0);
    }).catch(()=>{}).finally(()=>setBusy(false));
  },[open]);

  const markAll=async()=>{
    try{await notificationsAPI.markRead();setItems(p=>p.map(n=>({...n,is_read:true})));setUnread(0);onMarkRead&&onMarkRead();}catch{}
  };

  const TYPE_ICO={alert:'⚡',health_change:'💚',kpi_milestone:'🏆',system:'⚙'};

  if(!open)return null;
  return(
    <>
      <div onClick={onClose} style={{position:'fixed',inset:0,zIndex:99,background:'rgba(0,0,0,.15)'}}/>
      <div className="anim-in" style={{
        position:'fixed',top:0,right:0,bottom:0,width:380,zIndex:100,
        background:'#fff',boxShadow:'-4px 0 32px rgba(10,15,30,.12)',
        display:'flex',flexDirection:'column',
      }}>
        {/* Header */}
        <div style={{padding:'18px 20px',borderBottom:`1px solid ${C.n[100]}`,
          display:'flex',alignItems:'center',justifyContent:'space-between',flexShrink:0}}>
          <div>
            <h3 style={{fontWeight:700,fontSize:15,color:C.n[900]}}>Thông báo</h3>
            {unread>0&&<p style={{fontSize:12,color:C.n[400],marginTop:2}}>{unread} chưa đọc</p>}
          </div>
          <div style={{display:'flex',gap:8}}>
            {unread>0&&<Btn size="sm" variant="ghost" onClick={markAll}>Đọc tất cả</Btn>}
            <button onClick={onClose} style={{width:30,height:30,borderRadius:9,border:'none',
              cursor:'pointer',background:C.n[50],color:C.n[500],fontSize:16,
              display:'flex',alignItems:'center',justifyContent:'center'}}>✕</button>
          </div>
        </div>

        {/* List */}
        <div style={{flex:1,overflowY:'auto'}}>
          {busy?(
            <div style={{padding:20,display:'flex',flexDirection:'column',gap:10}}>
              {[1,2,3].map(i=><div key={i} className="skeleton" style={{height:60,borderRadius:10}}/>)}
            </div>
          ):items.length===0?(
            <div style={{textAlign:'center',padding:'48px 24px',color:C.n[400]}}>
              <div style={{fontSize:36,marginBottom:12}}>🔔</div>
              <p style={{fontSize:13}}>Không có thông báo nào</p>
            </div>
          ):items.map(n=>{
            const ico=TYPE_ICO[n.type]||'🔔';
            return(
              <div key={n._id} style={{
                padding:'14px 20px',borderBottom:`1px solid ${C.n[50]}`,
                background:n.is_read?'transparent':C.navy[50],
                transition:'background .1s',
              }}
                onMouseEnter={e=>{if(n.is_read)e.currentTarget.style.background=C.n[25];}}
                onMouseLeave={e=>{if(n.is_read)e.currentTarget.style.background='transparent';}}>
                <div style={{display:'flex',gap:12,alignItems:'flex-start'}}>
                  <div style={{width:34,height:34,borderRadius:9,flexShrink:0,
                    background:n.is_read?C.n[50]:C.navy[100],
                    display:'flex',alignItems:'center',justifyContent:'center',fontSize:16}}>{ico}</div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{display:'flex',justifyContent:'space-between',gap:8,marginBottom:3}}>
                      <p style={{fontSize:13,fontWeight:n.is_read?500:700,color:C.n[900]}}>{n.title}</p>
                      {!n.is_read&&<span style={{width:7,height:7,borderRadius:99,background:C.navy[400],flexShrink:0,marginTop:4}}/>}
                    </div>
                    {n.body&&<p style={{fontSize:12,color:C.n[500],lineHeight:1.5,marginBottom:4}}>{n.body}</p>}
                    <span style={{fontSize:11,color:C.n[300]}}>{fmt.rel(n.createdAt)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </>
  );
}

/* ═══════════════════════════════════════════════════════════
   AI ROOT CAUSE PAGE
═══════════════════════════════════════════════════════════ */
function AiRootCausePage() {
  const[data,setData]=useState(null);
  const[busy,setBusy]=useState(true);
  const[error,setError]=useState(null);
  const[retrying,setRetrying]=useState(false);

  const loadData=async()=>{
    setBusy(true);setError(null);
    try{
      const r=await aiAPI.getRootCause();
      setData(r.data||null);
      if(r.data?.error)setError(r.data.error);
    }catch(e){
      setError(e.message||'Không thể tải dữ liệu');
    }finally{setBusy(false);}
  };

  useEffect(()=>{loadData();},[]);

  const retry=async()=>{
    setRetrying(true);
    await loadData();
    setRetrying(false);
  };

  const URGENCY={
    critical:{bg:C.red[50],  bd:C.red[100],  tx:C.red[700],  label:'Khẩn cấp'},
    high:    {bg:C.amber[50],bd:C.amber[100],tx:C.amber[700],label:'Ưu tiên cao'},
    medium:  {bg:C.navy[50], bd:C.navy[100], tx:C.navy[600], label:'Trung bình'},
  };
  const DIM_COLOR={finance:C.navy[400],hr:C.violet[600],ops:C.teal[600],strategy:C.amber[600]};

  if(busy) return <PageSkel/>;

  return(
    <div style={{display:'flex',flexDirection:'column',gap:20}}>
      {/* Header */}
      <div style={{display:'flex',alignItems:'flex-end',justifyContent:'space-between',flexWrap:'wrap',gap:12}}>
        <div>
          <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:4}}>
            <h2 style={{fontSize:20,fontWeight:800,color:C.n[900],letterSpacing:'-.025em'}}>Root Cause Analysis</h2>
            <div style={{display:'flex',alignItems:'center',gap:6,padding:'3px 10px',borderRadius:99,
              background:'linear-gradient(135deg,#ede9fe,#dce6fb)',border:'1px solid #c4b5fd'}}>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" fill="#7c3aed"/></svg>
              <span style={{fontSize:10,fontWeight:700,color:'#7c3aed',letterSpacing:'.05em'}}>CLAUDE AI</span>
            </div>
          </div>
          <p style={{fontSize:13,color:C.n[400]}}>AI phân tích chuỗi nhân quả — từ triệu chứng đến gốc rễ vấn đề</p>
        </div>
        {data&&(
          <div style={{display:'flex',alignItems:'center',gap:10,padding:'10px 18px',borderRadius:12,
            background:'#fff',border:`1px solid ${C.n[150]}`}}>
            <span style={{fontSize:12,color:C.n[500]}}>BHI Score</span>
            <span style={{fontSize:24,fontWeight:800,fontFamily:"'JetBrains Mono',monospace",
              color:bhiColor(data.bhi_score)}}>{data.bhi_score?.toFixed(1)}</span>
            <Pill color={bhiPill(data.bhi_score)}>{bhiLabel(data.bhi_score)}</Pill>
          </div>
        )}
      </div>

      {error&&(
        <div style={{padding:'14px 18px',borderRadius:10,background:'#fffbeb',border:'1px solid #fde68a',display:'flex',alignItems:'center',justifyContent:'space-between',gap:12}}>
          <span style={{fontSize:13,color:'#92400e'}}>⚠ AI đang bận: {error}</span>
          <button onClick={retry} disabled={retrying}
            style={{padding:'6px 14px',borderRadius:8,background:'#f59e0b',border:'none',color:'#fff',fontSize:12,fontWeight:600,cursor:'pointer',opacity:retrying?.6:1}}>
            {retrying?'Đang thử lại...':'Thử lại'}
          </button>
        </div>
      )}

      {!data&&!error&&!busy&&(
        <Card><Empty icon="🔍" title="Không có dữ liệu" hint="Cần nhập ít nhất 1 kỳ dữ liệu để AI phân tích."/></Card>
      )}

      {data?.ai_analysis&&(
        <>
          {/* Overall Assessment */}
          <Card style={{background:`linear-gradient(135deg,${C.navy[800]},${C.navy[700]})`,border:'none'}}>
            <div style={{display:'flex',gap:14,alignItems:'flex-start'}}>
              <div style={{width:40,height:40,borderRadius:10,background:'rgba(255,255,255,.12)',
                display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
              </div>
              <div>
                <p style={{fontSize:11,fontWeight:700,color:'rgba(255,255,255,.5)',
                  textTransform:'uppercase',letterSpacing:'.1em',marginBottom:6}}>Đánh giá tổng thể</p>
                <p style={{fontSize:14,color:'rgba(255,255,255,.9)',lineHeight:1.7,fontWeight:500}}>
                  {data.ai_analysis.overall_assessment}
                </p>
              </div>
            </div>
          </Card>

          {/* Causal Chain */}
          {data.ai_analysis.critical_chain&&(
            <Card>
              <SHead title="Chuỗi nhân quả" sub="Luồng tác động chính được AI xác định"/>
              <div style={{display:'flex',alignItems:'center',gap:6,flexWrap:'wrap',padding:'14px 0 4px'}}>
                {data.ai_analysis.critical_chain.split('→').map((step,i,arr)=>(
                  <div key={i} style={{display:'flex',alignItems:'center',gap:6}}>
                    <div style={{padding:'8px 14px',borderRadius:9,background:C.n[25],
                      border:`1px solid ${C.n[150]}`,fontSize:13,fontWeight:600,color:C.n[800]}}>
                      {step.trim()}
                    </div>
                    {i<arr.length-1&&(
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.n[300]} strokeWidth="2.5"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          )}

          {/* Root Causes */}
          {data.ai_analysis.root_causes?.length>0&&(
            <div>
              <h3 style={{fontSize:14,fontWeight:700,color:C.n[700],marginBottom:12}}>Nguyên nhân gốc rễ ({data.ai_analysis.root_causes.length})</h3>
              <div style={{display:'flex',flexDirection:'column',gap:12}}>
                {data.ai_analysis.root_causes.map((rc,i)=>{
                  const urg=URGENCY[rc.urgency]||URGENCY.medium;
                  const dc=DIM_COLOR[rc.dimension]||C.n[400];
                  return(
                    <Card key={i} style={{borderLeft:`3px solid ${dc}`,padding:18}}>
                      <div style={{display:'flex',gap:14,alignItems:'flex-start'}}>
                        <div style={{width:36,height:36,borderRadius:9,background:`${dc}15`,
                          display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0,
                          fontSize:13,fontWeight:800,color:dc}}>
                          {i+1}
                        </div>
                        <div style={{flex:1,minWidth:0}}>
                          <div style={{display:'flex',gap:8,flexWrap:'wrap',alignItems:'center',marginBottom:8}}>
                            <span style={{fontWeight:700,fontSize:14,color:C.n[900]}}>{rc.issue}</span>
                            <Tag color={rc.dimension==='finance'?'navy':rc.dimension==='hr'?'violet':rc.dimension==='ops'?'teal':'amber'}>{rc.dimension}</Tag>
                            <span style={{fontSize:11,fontWeight:700,padding:'2px 8px',borderRadius:99,
                              background:urg.bg,color:urg.tx,border:`1px solid ${urg.bd}`}}>{urg.label}</span>
                          </div>
                          <p style={{fontSize:13,color:C.n[500],marginBottom:8,lineHeight:1.6}}>
                            <strong style={{color:C.n[700]}}>Bằng chứng: </strong>{rc.evidence}
                          </p>
                          <p style={{fontSize:13,color:C.n[500],marginBottom:10,lineHeight:1.6}}>
                            <strong style={{color:C.n[700]}}>Tác động: </strong>{rc.impact}
                          </p>
                          <div style={{display:'flex',gap:8,padding:'10px 12px',borderRadius:9,
                            background:C.green[50],border:`1px solid ${C.green[100]}`}}>
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={C.green[600]} strokeWidth="2" strokeLinecap="round" style={{flexShrink:0,marginTop:1}}><polyline points="9 18 15 12 9 6"/></svg>
                            <p style={{fontSize:12,color:C.green[700],lineHeight:1.6,fontWeight:500}}>{rc.recommendation}</p>
                          </div>
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quick Wins + Risk */}
          <div style={{display:'grid',gridTemplateColumns:'1fr 1fr',gap:14}}>
            {data.ai_analysis.quick_wins?.length>0&&(
              <Card>
                <SHead title="Quick Wins" sub="Hành động có thể làm ngay tuần này"/>
                <div style={{display:'flex',flexDirection:'column',gap:8}}>
                  {data.ai_analysis.quick_wins.map((w,i)=>(
                    <div key={i} style={{display:'flex',gap:10,padding:'10px 12px',borderRadius:9,
                      background:C.green[50],border:`1px solid ${C.green[100]}`}}>
                      <div style={{width:20,height:20,borderRadius:99,background:C.green[600],
                        color:'#fff',fontSize:10,fontWeight:800,display:'flex',alignItems:'center',
                        justifyContent:'center',flexShrink:0}}>{i+1}</div>
                      <p style={{fontSize:13,color:C.green[700],lineHeight:1.5}}>{w}</p>
                    </div>
                  ))}
                </div>
              </Card>
            )}
            {data.ai_analysis.risk_if_ignored&&(
              <Card style={{borderTop:`3px solid ${C.red[500]}`}}>
                <SHead title="Rủi ro nếu không hành động" sub="Kịch bản trong 90 ngày tới"/>
                <div style={{display:'flex',gap:12,padding:'12px 14px',borderRadius:10,
                  background:C.red[50],border:`1px solid ${C.red[100]}`}}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={C.red[600]} strokeWidth="2" strokeLinecap="round" style={{flexShrink:0,marginTop:2}}><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                  <p style={{fontSize:13,color:C.red[700],lineHeight:1.7}}>{data.ai_analysis.risk_if_ignored}</p>
                </div>
              </Card>
            )}
          </div>
        </>
      )}

      {!data?.ai_analysis&&!error&&(
        <Card><Empty icon="◈" title="Chưa có phân tích" hint="Cần dữ liệu metrics để AI phân tích root cause"/></Card>
      )}
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════
   AI CHAT WIDGET — floating button + slide-in panel
═══════════════════════════════════════════════════════════ */
function AiChatWidget() {
  const[open,setOpen]=useState(false);
  const[messages,setMessages]=useState([
    {role:'assistant',content:'Xin chào! Tôi là AI Assistant của BizHealth OS. Tôi có thể phân tích toàn bộ dữ liệu doanh nghiệp của bạn và trả lời bất kỳ câu hỏi nào. Hãy thử hỏi tôi điều gì đó!'}
  ]);
  const[input,setInput]=useState('');
  const[loading,setLoading]=useState(false);
  const endRef=useRef();
  const inputRef=useRef();

  useEffect(()=>{
    if(open&&endRef.current)endRef.current.scrollIntoView({behavior:'smooth'});
  },[messages,open]);

  const sendRef=useRef(false);

  const send=async()=>{
    const q=input.trim();
    if(!q||loading||sendRef.current)return;
    sendRef.current=true;
    setInput('');
    // Build clean history excluding the initial greeting (index 0)
    const history=messages.slice(1).map(m=>({role:m.role,content:m.content}));
    setMessages(p=>[...p,{role:'user',content:q},{role:'assistant',content:'...',loading:true}]);
    setLoading(true);
    try{
      const r=await aiAPI.chat(q,history.slice(-6));
      const answer=r?.data?.answer||'AI không trả về câu trả lời. Vui lòng thử lại.';
      setMessages(p=>p.map((m,i)=>i===p.length-1?{role:'assistant',content:answer}:m));
    }catch(e){
      setMessages(p=>p.map((m,i)=>i===p.length-1?{role:'assistant',content:'AI đang bận, vui lòng thử lại sau vài giây.'}:m));
    }finally{setLoading(false);sendRef.current=false;}
  };

  const SUGGESTIONS=['Tại sao doanh thu tháng 8 giảm?','Nhân viên nào bộ phận nào đang có vấn đề?','BHI 65 có tốt không?','Đề xuất cải thiện Operations'];

  return(
    <>
      {/* Floating button */}
      <button onClick={()=>setOpen(p=>!p)}
        style={{position:'fixed',bottom:28,right:28,width:52,height:52,borderRadius:99,
          background:`linear-gradient(135deg,${C.navy[600]},${C.violet[600]})`,
          border:'none',cursor:'pointer',zIndex:200,
          display:'flex',alignItems:'center',justifyContent:'center',
          boxShadow:'0 4px 20px rgba(41,82,184,.4)',
          transition:'transform .15s, box-shadow .15s'}}
        onMouseEnter={e=>{e.currentTarget.style.transform='scale(1.08)';e.currentTarget.style.boxShadow='0 6px 28px rgba(41,82,184,.5)';}}
        onMouseLeave={e=>{e.currentTarget.style.transform='scale(1)';e.currentTarget.style.boxShadow='0 4px 20px rgba(41,82,184,.4)';}}>
        {open
          ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.5"><path d="M18 6L6 18M6 6l12 12"/></svg>
          : <svg width="22" height="22" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" fill="white"/></svg>
        }
      </button>
      {/* Pulse ring */}
      {!open&&(
        <div style={{position:'fixed',bottom:28,right:28,width:52,height:52,borderRadius:99,
          border:'2px solid rgba(124,58,237,.4)',zIndex:199,pointerEvents:'none',
          animation:'__livepulse 2s ease infinite'}}/>
      )}

      {/* Panel */}
      {open&&(
        <>
          <div onClick={()=>setOpen(false)}
            style={{position:'fixed',inset:0,zIndex:198,background:'transparent'}}/>
          <div className="anim-in" style={{
            position:'fixed',bottom:92,right:28,width:380,height:540,zIndex:199,
            background:'#fff',borderRadius:18,
            boxShadow:'0 16px 48px rgba(10,15,30,.18), 0 2px 8px rgba(10,15,30,.08)',
            display:'flex',flexDirection:'column',overflow:'hidden',
            border:`1px solid ${C.n[150]}`,
          }}>
            {/* Header */}
            <div style={{padding:'14px 18px',borderBottom:`1px solid ${C.n[100]}`,flexShrink:0,
              background:`linear-gradient(135deg,${C.navy[800]},${C.navy[700]})`}}>
              <div style={{display:'flex',alignItems:'center',gap:10}}>
                <div style={{width:34,height:34,borderRadius:10,background:'rgba(255,255,255,.12)',
                  display:'flex',alignItems:'center',justifyContent:'center'}}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" fill="white"/></svg>
                </div>
                <div>
                  <div style={{color:'#fff',fontWeight:700,fontSize:13}}>BizHealth AI</div>
                  <div style={{color:'rgba(255,255,255,.5)',fontSize:10}}>Powered by Claude · Biết toàn bộ data của bạn</div>
                </div>
                <div style={{marginLeft:'auto',display:'flex',alignItems:'center',gap:5}}>
                  <div style={{width:6,height:6,borderRadius:99,background:'#4ade80',animation:'__livepulse 2s ease infinite'}}/>
                  <span style={{fontSize:10,color:'rgba(255,255,255,.5)'}}>Online</span>
                </div>
              </div>
            </div>

            {/* Messages */}
            <div style={{flex:1,overflowY:'auto',padding:'14px 16px',display:'flex',flexDirection:'column',gap:12}}>
              {messages.map((m,i)=>(
                <div key={i} style={{display:'flex',justifyContent:m.role==='user'?'flex-end':'flex-start',gap:8,alignItems:'flex-end'}}>
                  {m.role==='assistant'&&(
                    <div style={{width:26,height:26,borderRadius:8,background:`linear-gradient(135deg,${C.navy[600]},${C.violet[600]})`,
                      display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none"><path d="M12 2l2.4 7.4H22l-6.2 4.5 2.4 7.4L12 17l-6.2 4.3 2.4-7.4L2 9.4h7.6z" fill="white"/></svg>
                    </div>
                  )}
                  <div style={{maxWidth:'78%',padding:'10px 13px',borderRadius:m.role==='user'?'12px 12px 4px 12px':'12px 12px 12px 4px',
                    background:m.role==='user'?C.navy[500]:'#fff',
                    color:m.role==='user'?'#fff':C.n[800],
                    fontSize:13,lineHeight:1.65,
                    border:m.role==='user'?'none':`1px solid ${C.n[150]}`,
                    boxShadow:m.role==='user'?'none':'0 1px 4px rgba(0,0,0,.06)'}}>
                    {m.loading
                      ? <div style={{display:'flex',gap:4,alignItems:'center',padding:'2px 0'}}>
                          {[0,1,2].map(j=>(
                            <div key={j} style={{width:5,height:5,borderRadius:99,background:C.n[300],
                              animation:`__livepulse 1.2s ease ${j*0.2}s infinite`}}/>
                          ))}
                        </div>
                      : <span style={{whiteSpace:'pre-wrap'}}>{m.content}</span>
                    }
                  </div>
                </div>
              ))}
              <div ref={endRef}/>
            </div>

            {/* Suggestions */}
            {messages.length<=1&&(
              <div style={{padding:'0 16px 10px',display:'flex',gap:6,flexWrap:'wrap'}}>
                {SUGGESTIONS.map((s,i)=>(
                  <button key={i} onClick={()=>{setInput(s);setTimeout(()=>inputRef.current?.focus(),50);}}
                    style={{fontSize:11,padding:'5px 10px',borderRadius:99,border:`1px solid ${C.n[200]}`,
                      background:'#fff',color:C.n[600],cursor:'pointer',transition:'all .15s',whiteSpace:'nowrap'}}
                    onMouseEnter={e=>{e.currentTarget.style.background=C.navy[50];e.currentTarget.style.borderColor=C.navy[200];e.currentTarget.style.color=C.navy[500];}}
                    onMouseLeave={e=>{e.currentTarget.style.background='#fff';e.currentTarget.style.borderColor=C.n[200];e.currentTarget.style.color=C.n[600];}}>
                    {s}
                  </button>
                ))}
              </div>
            )}

            {/* Input */}
            <div style={{padding:'10px 12px',borderTop:`1px solid ${C.n[100]}`,flexShrink:0,
              display:'flex',gap:8,alignItems:'flex-end'}}>
              <textarea ref={inputRef} value={input}
                onChange={e=>setInput(e.target.value)}
                onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();send();}}}
                placeholder="Hỏi về dữ liệu của bạn... (Enter để gửi)"
                rows={1}
                style={{flex:1,padding:'9px 12px',borderRadius:10,border:`1.5px solid ${C.n[200]}`,
                  fontSize:13,fontFamily:"'Plus Jakarta Sans',sans-serif",color:C.n[900],
                  resize:'none',outline:'none',lineHeight:1.5,
                  maxHeight:80,overflowY:'auto',
                  transition:'border-color .15s'}}
                onFocus={e=>e.target.style.borderColor=C.navy[400]}
                onBlur={e=>e.target.style.borderColor=C.n[200]}
              />
              <button onClick={send} disabled={!input.trim()||loading}
                style={{width:36,height:36,borderRadius:10,border:'none',cursor:'pointer',
                  background:input.trim()&&!loading?C.navy[500]:C.n[150],
                  display:'flex',alignItems:'center',justifyContent:'center',
                  transition:'all .15s',flexShrink:0}}
                onMouseEnter={e=>{if(input.trim()&&!loading)e.currentTarget.style.background=C.navy[600];}}
                onMouseLeave={e=>{if(input.trim()&&!loading)e.currentTarget.style.background=C.navy[500];}}>
                {loading
                  ? <Spin sz={14} col={C.n[400]}/>
                  : <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={input.trim()?'white':C.n[400]} strokeWidth="2.5"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                }
              </button>
            </div>
          </div>
        </>
      )}
    </>
  );
}

/* ═══════════════════════════════════════════════════════════
   SHELL LAYOUT
═══════════════════════════════════════════════════════════ */
const NAV=[
  {k:'dashboard', lbl:'Dashboard',    ico:'◈', desc:'Tổng quan doanh nghiệp',   color:C.navy[400]},
  {k:'finance',   lbl:'Finance',      ico:'₫', desc:'Tài chính & doanh thu',     color:C.navy[400]},
  {k:'hr',        lbl:'HR Health',    ico:'人', desc:'Nhân sự & nguồn lực',      color:C.violet[600]},
  {k:'ops',       lbl:'Operations',   ico:'⚙', desc:'Vận hành & hiệu suất',     color:C.teal[600]},
  {k:'strategy',  lbl:'Strategy',     ico:'🎯', desc:'Chiến lược & KPI',         color:C.amber[600]},
  {k:'alerts',    lbl:'Alerts',       ico:'⚡', desc:'Cảnh báo hệ thống',        color:C.red[600]},
  {k:'actions',   lbl:'Actions',      ico:'✅', desc:'Workflow & Giao việc',     color:C.green[600]},
  {k:'kpi',       lbl:'KPI Framework',ico:'🎯', desc:'OKR & Key Results',        color:C.amber[600]},
  {k:'import',    lbl:'Data Import',  ico:'↑',  desc:'Import dữ liệu & Tích hợp',color:C.navy[500]},
  {k:'forecast',  lbl:'Forecast',     ico:'📈', desc:'Dự báo & Predictive',      color:C.violet[600]},
  {k:'insights',  lbl:'Insights',     ico:'✦', desc:'AI phân tích xu hướng',    color:C.violet[600]},
  {k:'ai-rootcause',lbl:'AI Root Cause',ico:'◎', desc:'Phân tích nhân quả bởi AI', color:C.violet[600]},
  {k:'analytics', lbl:'Analytics',    ico:'◎', desc:'Phân tích tổng hợp',       color:C.navy[400]},
  {k:'benchmark', lbl:'Benchmark',    ico:'⊞', desc:'So sánh với ngành',        color:C.green[600]},
  {k:'simulator', lbl:'Simulator',    ico:'⟳', desc:'Mô phỏng kịch bản',       color:C.amber[600]},
  {k:'auditlog',  lbl:'Audit Log',    ico:'📋', desc:'Lịch sử thay đổi',        color:C.n[500]},
  {k:'settings',  lbl:'Settings',     ico:'☰', desc:'Cấu hình hệ thống',       color:C.n[500]},
];

// Map permission page key → nav key
const PAGE_PERM={dashboard:'dashboard',finance:'finance',hr:'hr',
  ops:'ops',strategy:'strategy',alerts:'alerts',insights:'insights',
  analytics:'analytics',benchmark:'benchmark',simulator:'simulator',settings:'settings','ai-rootcause':'insights',
  actions:'actions',kpi:'kpi',import:'import',forecast:'forecast',auditlog:'auditlog'};

const PAGE_MAP={
  dashboard:DashboardPage, finance:FinancePage, hr:HrPage, ops:OpsPage,
  strategy:StrategyPage,   alerts:AlertsPage,  insights:InsightsPage,
  analytics:AnalyticsPage, benchmark:BenchmarkPage, simulator:SimulatorPage,
  settings:SettingsPage,
  import:ImportPage, forecast:ForecastPage, actions:ActionsPage,
  kpi:KpiPage, auditlog:AuditLogPage, 'ai-rootcause':AiRootCausePage,
};

export default function Home() {
  const{user,logout,can,loading}=useAuth();
  const[page,setPage]=useState('dashboard');
  const[collapsed,setCollapsed]=useState(false);
  const[notifOpen,setNotifOpen]=useState(false);
  const[unreadCount,setUnreadCount]=useState(0);
  const{on,off}=useSocket();

  // Load unread count
  useEffect(()=>{
    if(!user)return;
    notificationsAPI.get().then(r=>setUnreadCount(r.data.unread_count)).catch(()=>{});
    const h=()=>setUnreadCount(n=>n+1);
    on('new_alerts',h);return()=>off('new_alerts',h);
  },[user,on,off]);

  if(loading)return(
    <div style={{minHeight:'100vh',display:'flex',flexDirection:'column',alignItems:'center',
      justifyContent:'center',gap:16,background:'#f4f5f9'}}>
      <div style={{width:44,height:44,borderRadius:13,background:C.navy[500],
        display:'flex',alignItems:'center',justifyContent:'center',color:'#fff',fontWeight:900,fontSize:20}}>B</div>
      <Spin sz={20}/>
    </div>
  );
  if(!user)return<LoginPage/>;

  const navItems=NAV.filter(n=>can(PAGE_PERM[n.k]||n.k));
  const current=NAV.find(n=>n.k===page)||NAV[0];
  const PageComp=PAGE_MAP[page]||DashboardPage;

  return(
    <>
      <Head>
        <title>{`${current.lbl} — BizHealth OS`}</title>
      </Head>
      <div style={{display:'flex',height:'100vh',overflow:'hidden',
        fontFamily:"'Plus Jakarta Sans',-apple-system,sans-serif",background:'#f4f5f9'}}>

        {/* ───────── SIDEBAR ───────── */}
        <aside style={{
          width:collapsed?60:220,flexShrink:0,display:'flex',flexDirection:'column',
          background:'#fff',borderRight:`1px solid ${C.n[150]}`,
          transition:'width .2s ease',overflow:'hidden',
        }}>
          {/* Logo */}
          <div style={{display:'flex',alignItems:'center',gap:12,padding:collapsed?'14px 15px':'16px 18px',
            borderBottom:`1px solid ${C.n[100]}`,height:60,flexShrink:0}}>
            <div style={{width:30,height:30,borderRadius:9,background:C.navy[500],flexShrink:0,
              display:'flex',alignItems:'center',justifyContent:'center',
              color:'#fff',fontWeight:900,fontSize:14}}>B</div>
            {!collapsed&&(
              <div style={{minWidth:0}}>
                <div style={{fontWeight:800,fontSize:14,color:C.n[900],letterSpacing:'-.01em',whiteSpace:'nowrap'}}>BizHealth OS</div>
                <div style={{fontSize:10,color:C.n[400],fontWeight:500}}>v5.0 Enterprise</div>
              </div>
            )}
          </div>

          {/* Company badge */}
          {!collapsed&&user?.company&&(
            <div style={{padding:'11px 18px',borderBottom:`1px solid ${C.n[100]}`,flexShrink:0}}>
              <div style={{fontSize:9,fontWeight:700,color:C.n[300],textTransform:'uppercase',letterSpacing:'.12em',marginBottom:3}}>Công ty</div>
              <div style={{fontSize:12,fontWeight:700,color:C.n[800],overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{user.company.name}</div>
              <div style={{fontSize:11,color:C.n[400]}}>{user.company.industry}</div>
            </div>
          )}

          {/* Nav */}
          <nav style={{flex:1,overflowY:'auto',padding:'8px 8px',overflowX:'hidden'}}>
            {/* Sections */}
            {!collapsed&&<div style={{fontSize:9,fontWeight:700,color:C.n[300],textTransform:'uppercase',letterSpacing:'.12em',padding:'8px 10px 4px'}}>Metrics</div>}
            {navItems.filter(n=>['dashboard','finance','hr','ops','strategy'].includes(n.k)).map(n=><NavItem key={n.k} n={n} active={page===n.k} onClick={()=>setPage(n.k)} collapsed={collapsed}/>)}
            {!collapsed&&<div style={{fontSize:9,fontWeight:700,color:C.n[300],textTransform:'uppercase',letterSpacing:'.12em',padding:'12px 10px 4px'}}>Operations</div>}
            {navItems.filter(n=>['alerts','actions','kpi'].includes(n.k)).map(n=><NavItem key={n.k} n={n} active={page===n.k} onClick={()=>setPage(n.k)} collapsed={collapsed}/>)}
            {!collapsed&&<div style={{fontSize:9,fontWeight:700,color:C.n[300],textTransform:'uppercase',letterSpacing:'.12em',padding:'12px 10px 4px'}}>Intelligence</div>}
            {navItems.filter(n=>['import','forecast','insights','ai-rootcause','analytics','benchmark','simulator'].includes(n.k)).map(n=><NavItem key={n.k} n={n} active={page===n.k} onClick={()=>setPage(n.k)} collapsed={collapsed}/>)}
            {navItems.find(n=>n.k==='auditlog')&&(
              <>
                {!collapsed&&<div style={{fontSize:9,fontWeight:700,color:C.n[300],textTransform:'uppercase',letterSpacing:'.12em',padding:'12px 10px 4px'}}>Governance</div>}
                <NavItem n={navItems.find(n=>n.k==='auditlog')} active={page==='auditlog'} onClick={()=>setPage('auditlog')} collapsed={collapsed}/>
              </>
            )}
            {navItems.find(n=>n.k==='settings')&&(
              <>
                {!collapsed&&<div style={{height:1,background:C.n[100],margin:'8px 4px'}}/>}
                <NavItem n={navItems.find(n=>n.k==='settings')} active={page==='settings'} onClick={()=>setPage('settings')} collapsed={collapsed}/>
              </>
            )}
          </nav>

          {/* User */}
          <div style={{borderTop:`1px solid ${C.n[100]}`,flexShrink:0}}>
            {!collapsed&&(
              <div style={{display:'flex',alignItems:'center',gap:10,padding:'12px 14px'}}>
                <div style={{width:30,height:30,borderRadius:9,flexShrink:0,
                  background:`linear-gradient(135deg,${C.navy[500]},${C.violet[600]})`,
                  display:'flex',alignItems:'center',justifyContent:'center',
                  color:'#fff',fontSize:11,fontWeight:700}}>{user.avatar}</div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:12,fontWeight:700,color:C.n[800],overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{user.name}</div>
                  <div style={{fontSize:10,color:C.n[400]}}>{user.role}</div>
                </div>
                <button onClick={logout} title="Đăng xuất"
                  style={{width:26,height:26,borderRadius:7,border:'none',cursor:'pointer',
                    background:'transparent',color:C.n[300],fontSize:13,
                    display:'flex',alignItems:'center',justifyContent:'center',transition:'all .1s'}}
                  onMouseEnter={e=>{e.currentTarget.style.background=C.red[50];e.currentTarget.style.color=C.red[600];}}
                  onMouseLeave={e=>{e.currentTarget.style.background='transparent';e.currentTarget.style.color=C.n[300];}}>
                  ⏻
                </button>
              </div>
            )}
            <button onClick={()=>setCollapsed(p=>!p)}
              style={{width:'100%',padding:'9px 0',border:'none',cursor:'pointer',
                background:'transparent',color:C.n[300],fontSize:11,
                fontFamily:"'Plus Jakarta Sans',sans-serif",fontWeight:500,
                display:'flex',alignItems:'center',justifyContent:'center',gap:4,
                transition:'all .1s',borderTop:`1px solid ${C.n[100]}`}}
              onMouseEnter={e=>{e.currentTarget.style.background=C.n[25];e.currentTarget.style.color=C.n[600];}}
              onMouseLeave={e=>{e.currentTarget.style.background='transparent';e.currentTarget.style.color=C.n[300];}}>
              {collapsed?'→':'← Thu gọn'}
            </button>
          </div>
        </aside>

        {/* ───────── MAIN ───────── */}
        <div style={{flex:1,display:'flex',flexDirection:'column',minWidth:0,overflow:'hidden'}}>
          {/* Topbar */}
          <header style={{height:60,flexShrink:0,display:'flex',alignItems:'center',
            padding:'0 24px',gap:12,background:'#fff',borderBottom:`1px solid ${C.n[150]}`}}>
            <div style={{flex:1,minWidth:0}}>
              <h1 style={{fontSize:16,fontWeight:800,color:C.n[900],letterSpacing:'-.02em'}}>{current.lbl}</h1>
              <p style={{fontSize:11,color:C.n[400],marginTop:1}}>{current.desc}</p>
            </div>
            <div style={{display:'flex',alignItems:'center',gap:8}}>
              {/* Live BHI chip */}
              {user?.company?.bhi_score!=null&&(
                <div style={{display:'flex',alignItems:'center',gap:8,padding:'7px 14px',
                  borderRadius:9,background:C.n[25],border:`1px solid ${C.n[150]}`}}>
                  <LiveDot color={bhiColor(user.company.bhi_score)}/>
                  <span style={{fontSize:12,fontWeight:700,fontFamily:"'JetBrains Mono',monospace",color:C.n[700]}}>
                    BHI {user.company.bhi_score?.toFixed(1)}
                  </span>
                  <Pill color={bhiPill(user.company.bhi_score)}>{bhiLabel(user.company.bhi_score)}</Pill>
                </div>
              )}

              {/* Date */}
              <div style={{padding:'7px 12px',borderRadius:9,background:C.n[25],
                border:`1px solid ${C.n[150]}`,fontSize:11,
                fontFamily:"'JetBrains Mono',monospace",color:C.n[500]}}>
                {new Date().toLocaleDateString('vi-VN')}
              </div>

              {/* Notification bell */}
              <button onClick={()=>setNotifOpen(true)}
                style={{width:36,height:36,borderRadius:9,border:`1px solid ${C.n[150]}`,
                  background:C.n[25],cursor:'pointer',display:'flex',alignItems:'center',
                  justifyContent:'center',position:'relative',transition:'all .1s'}}
                onMouseEnter={e=>{e.currentTarget.style.background=C.n[100];}}
                onMouseLeave={e=>{e.currentTarget.style.background=C.n[25];}}>
                <span style={{fontSize:16}}>🔔</span>
                {unreadCount>0&&(
                  <span style={{position:'absolute',top:-4,right:-4,width:18,height:18,
                    borderRadius:99,background:C.red[600],color:'#fff',
                    fontSize:10,fontWeight:700,display:'flex',alignItems:'center',
                    justifyContent:'center',border:'2px solid #fff'}}>
                    {unreadCount>9?'9+':unreadCount}
                  </span>
                )}
              </button>
            </div>
          </header>

          {/* Page content */}
          <main style={{flex:1,overflowY:'auto',padding:24}}>
            <PageComp key={page}/>
          </main>
        </div>

        {/* Notifications panel */}
        <NotifPanel open={notifOpen} onClose={()=>setNotifOpen(false)} onMarkRead={()=>setUnreadCount(0)}/>

        {/* AI Chat Widget */}
        <AiChatWidget/>
      </div>
    </>
  );
}

/* NavItem helper */
function NavItem({n,active,onClick,collapsed}) {
  const[hov,setHov]=useState(false);
  return(
    <button onClick={onClick} title={collapsed?n.lbl:''}
      onMouseEnter={()=>setHov(true)} onMouseLeave={()=>setHov(false)}
      style={{
        display:'flex',alignItems:'center',gap:10,
        padding:collapsed?'9px 15px':'9px 12px',
        width:'100%',borderRadius:9,border:'none',cursor:'pointer',
        textAlign:'left',marginBottom:2,
        background:active?C.navy[50]:hov&&!active?C.n[25]:'transparent',
        color:active?C.navy[500]:C.n[500],
        transition:'all .1s',
        justifyContent:collapsed?'center':'flex-start',
      }}>
      <span style={{fontSize:15,flexShrink:0,lineHeight:1}}>{n.ico}</span>
      {!collapsed&&(
        <span style={{fontSize:12,fontWeight:active?700:500,
          overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',flex:1}}>
          {n.lbl}
        </span>
      )}
      {!collapsed&&active&&<div style={{width:5,height:5,borderRadius:99,background:n.color||C.navy[400],flexShrink:0}}/>}
    </button>
  );
}
