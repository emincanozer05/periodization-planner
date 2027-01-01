/* ÜRETİLMİŞ DOSYA — elle düzenleme. Kaynak: src/app (app/020-constants-session-focus.jsx, app/030-dates-language-factories.jsx, app/080-periods-weeks-load-monotony.jsx, app/085-monotony-engine.jsx, app/090-rhr-team-sync-picker.jsx, app/350-athlete-detail-snapshot.jsx, app/430-staff-roster-backup.jsx, app/468-store-map.jsx, app/520-exercise-library-export.jsx, app/670-checkin-wellness-alerts-client.jsx, app/675-lift-log.jsx).
   Yeniden üret: node tools/applib.js (bkz. orada). CI: node tools/applib.js --check. */
/* eslint-disable */

// app/020-constants-session-focus.jsx
const FOCUS_TREE=[
  {id:'Strength', tr:'Kuvvet', c:'#00ff7f',
   sub:['Foundational Strength','Maximal Strength','Hypertrophy','Strength Endurance','Eccentric Strength','Isometric Strength','Unilateral Strength','Core Strength']},
  {id:'Power', tr:'Güç', c:'#a3e635',
   sub:['Strength-Speed','Speed-Strength','Explosive Strength','Reactive Strength','Rate of Force Development','Ballistic Power']},
  {id:'Speed', tr:'Hız & Çeviklik', c:'#c000ff',
   sub:['Acceleration','Max Velocity','Deceleration','Change of Direction','Reactive Agility','Speed Endurance','Sprint Technique']},
  {id:'Conditioning', tr:'Kondisyon', c:'#00ffd5',
   sub:['Aerobic Capacity','Aerobic Power','Anaerobic Capacity','Anaerobic Power','Repeated Sprint Ability','Lactate Tolerance','Tempo / Extensive']},
  {id:'Movement', tr:'Hareket Kalitesi', c:'#38bdf8',
   sub:['Mobility','Stability','Motor Control','Movement Quality','Landing Mechanics','Injury Prevention','Tendon Health','Balance & Proprioception']},
  {id:'Technical / Tactical', tr:'Teknik / Taktik', c:'#ff7c00',
   sub:['Individual Skill','Team Offense','Team Defense','Set Plays','Transition','Small-Sided Game','Scrimmage']},
  {id:'Recovery', tr:'Toparlanma', c:'#00bfff',
   sub:['Active Recovery','Regeneration','Soft Tissue','Breathing / Parasympathetic','Mobility Flow']},
  {id:'Return to Play', tr:'Sahaya Dönüş', c:'#2dd4a7',
   sub:['Reconditioning','Load Reintroduction','Return to Run','Return to Train','Return to Perform','Criteria-Based Progression']},
  {id:'Testing', tr:'Test', c:'#a6a6a6',
   sub:['Anthropometry','Strength Testing','Power / Jump Testing','Speed Testing','Aerobic Testing','Movement Screen','Asymmetry Profiling']},
  /* A match is not a capacity trained inside a practice — it is what the practices are
     for, it is the day the season is cut around, and it is the one session type the
     Season screen keeps a list of. So it is a focus of its own rather than a sub-focus
     buried under Technical / Tactical, and ticking it writes the day into the season's
     Competition Dates. */
  {id:'Competition', tr:'Müsabaka', c:'#ef4444',
   sub:['League Match','Cup Match','Tournament','Friendly','Practice Game']},
];

// app/020-constants-session-focus.jsx
const FOCUS_BY=FOCUS_TREE.reduce((m,f)=>(m[f.id]=f,m),{});

// app/020-constants-session-focus.jsx
const FOCUS_L1_FROM_LEGACY={
  'Strength':'Strength','Hypertrophy':'Strength','Power':'Power','Plyometrics':'Power',
  'Speed':'Speed','Acceleration':'Speed','Deceleration':'Speed','Change of Direction':'Speed','Agility':'Speed',
  'Conditioning':'Conditioning','Mobility':'Movement','Stability':'Movement','Injury Prevention':'Movement',
  'Movement Quality':'Movement','COD / Agility':'Speed',
  'Technical':'Technical / Tactical','Tactical':'Technical / Tactical','Competition':'Competition',
  'Recovery':'Recovery','Assessment':'Testing','Return to Play':'Return to Play','Testing':'Testing',
};

// app/020-constants-session-focus.jsx
const LEGACY_FOCUS_MAP={'Fundamental Strength':['Strength'],'Maximal Strength':['Strength'],'Hypertrophy':['Hypertrophy'],'Power':['Power'],'Speed & Agility':['Speed','Agility'],'Aerobic Endurance':['Conditioning'],'Anaerobic Capacity':['Conditioning'],'Technical':['Technical'],'Ball Practice':['Technical'],'Team Practice':['Technical'],'Game Day':['Competition'],'Recovery':['Recovery'],'Mobility':['Mobility']};

// app/020-constants-session-focus.jsx
const uniq=a=>[...new Set(a)];

// app/020-constants-session-focus.jsx
const sesFocusRaw=s=>{
  if(Array.isArray(s?.focus))return s.focus;
  const p=(s?.purpose||'').trim();if(!p)return[];
  if(LEGACY_FOCUS_MAP[p])return LEGACY_FOCUS_MAP[p];
  return p.split(',').map(x=>x.trim()).filter(Boolean);
};

// app/020-constants-session-focus.jsx
const sesFocus=s=>uniq(sesFocusRaw(s).map(f=>FOCUS_BY[f]?f:FOCUS_L1_FROM_LEGACY[f]).filter(Boolean));

// app/020-constants-session-focus.jsx
const sesRpeTarget=s=>{const v=Math.round(Number(s?.rpeTarget));return(v>=1&&v<=10)?v:7;};

// app/020-constants-session-focus.jsx
const SES_KINDS=['tp','match','test','blank'];

// app/020-constants-session-focus.jsx
const isBlankSes=s=>!!s&&s.kind==='blank';

// app/020-constants-session-focus.jsx
const sesKind=s=>{
  if(!s)return'';
  if(SES_KINDS.includes(s.kind))return s.kind;
  if(s.kind==='sc')return'';
  if((s.blocks||[]).some(b=>(b.exercises||[]).length))return'';
  const f=sesFocus(s);
  if(f.includes('Competition'))return'match';
  if(f.length===1&&f[0]==='Testing')return'test';
  if(f.length===1&&f[0]==='Technical / Tactical')return'tp';
  return'';
};

// app/030-dates-language-factories.jsx
const pad=n=>String(n).padStart(2,'0');

// app/030-dates-language-factories.jsx
const fmt=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;

// app/030-dates-language-factories.jsx
const parseD=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};

// app/030-dates-language-factories.jsx
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};

// app/030-dates-language-factories.jsx
const today=new Date();

// app/080-periods-weeks-load-monotony.jsx
function weekMono(loads){
  const a=(loads||[]).map(l=>{const v=l!=null&&typeof l==='object'?l.load:l;
    return v===''||v==null||!isFinite(Number(v))?null:Number(v);});
  const known=a.filter(v=>v!=null),total=known.reduce((s,v)=>s+v,0);
  const base={total,validDays:known.length,missingDays:a.length-known.length};
  if(!a.length||known.length<a.length)
    return{...base,mean:null,sd:null,monotony:null,strain:null,status:'incomplete',isComplete:false};
  const mean=total/a.length,sd=Math.sqrt(a.reduce((s,v)=>s+(v-mean)**2,0)/a.length);
  if(total===0)return{...base,mean:0,sd:0,monotony:null,strain:0,status:'no_load',isComplete:true};
  /* Equal loads can leave an sd of 1e-14 behind in floating point: that is still zero. */
  if(sd<=1e-9*Math.max(1,Math.abs(mean)))
    return{...base,mean,sd:0,monotony:null,strain:null,status:'no_variability',isComplete:true};
  return{...base,mean,sd,monotony:mean/sd,strain:total*mean/sd,status:'ok',isComplete:true};
}

// app/080-periods-weeks-load-monotony.jsx
function loadWindows(loadAt,ref,first){const r=parseD(ref);let ac=0,ch=0,inWin=0;
  for(let i=0;i<28;i++){const v=loadAt(fmt(addD(r,-i)))||0;ch+=v;if(v>0)inWin=i+1;if(i<7)ac+=v;}
  /* Days of record up to ref, capped at the window. Without a known first day, the
     oldest load inside the window stands in for it. */
  const since=first&&first<=ref?Math.round((r-parseD(first))/864e5)+1:inWin;
  const hist=Math.min(28,Math.max(since,inWin));
  return{ac,ch,hist,weeks:Math.min(4,Math.max(1,hist/7))};}

// app/080-periods-weeks-load-monotony.jsx
function acwrFrom(loadAt,ref,first){const w=loadWindows(loadAt,ref,first);const c=w.ch/w.weeks;return c===0?0:w.ac/c;}

// app/080-periods-weeks-load-monotony.jsx
const _slotLoad=(e,k)=>Number(e[k+'Load'])||((Number(e[k+'RPE'])||0)*(Number(e[k+'Duration'])||0));

// app/080-periods-weeks-load-monotony.jsx
function athDayLoad(a,dk){let v=0;(a.srpeLog||[]).forEach(e=>{if(e.date!==dk)return;
  v+=Number(e.totalLoad)||(_slotLoad(e,'tp')+_slotLoad(e,'sc')+_slotLoad(e,'game'));});
  if(v===0){const ss=(((a.days||{})[dk]||{}).sessions)||[];
    ss.forEach(s=>{v+=Number(s.au)||((s.sRPE!==''&&s.sRPE!=null)?Number(s.sRPE)*Number(s.duration||0):0);});}
  return Math.round(v);}

// app/080-periods-weeks-load-monotony.jsx
function athLoadSum(a,from,to){let s=0,c=parseD(from);const e=parseD(to);while(c<=e){s+=athDayLoad(a,fmt(c));c=addD(c,1);}return s;}

// app/080-periods-weeks-load-monotony.jsx
function athTrend(a,ref,n){const r=parseD(ref),out=[];for(let i=n-1;i>=0;i--)out.push(athDayLoad(a,fmt(addD(r,-i))));return out;}

// app/080-periods-weeks-load-monotony.jsx
function athFirstLoad(a){let m=null;const see=k=>{if(k&&(m==null||k<m))m=k;};
  (a.srpeLog||[]).forEach(e=>{if(e.date&&(Number(e.totalLoad)||(_slotLoad(e,'tp')+_slotLoad(e,'sc')+_slotLoad(e,'game')))>0)see(e.date);});
  Object.entries(a.days||{}).forEach(([k,d])=>{if(((d&&d.sessions)||[]).some(s=>(Number(s.au)||((s.sRPE!==''&&s.sRPE!=null)?Number(s.sRPE)*Number(s.duration||0):0))>0))see(k);});
  return m;}

// app/080-periods-weeks-load-monotony.jsx
function athLoadWindows(a,ref){return loadWindows(k=>athDayLoad(a,k),ref,athFirstLoad(a));}

// app/080-periods-weeks-load-monotony.jsx
function athACWR(a,ref){return acwrFrom(k=>athDayLoad(a,k),ref,athFirstLoad(a));}

// app/080-periods-weeks-load-monotony.jsx
function athWellnessVal(a,field,ref){const ws=(a.wellness||[]).filter(w=>w.date&&w[field]!==''&&w[field]!=null&&(!ref||w.date<=ref))
  .sort((x,y)=>x.date.localeCompare(y.date));return ws.length?Number(ws[ws.length-1][field]):null;}

// app/080-periods-weeks-load-monotony.jsx
function acwrZoneOf(v,has=v!==0){return !has?{t:'No data',c:'var(--dim)',dot:'#646464'}
  :v>1.5?{t:'High risk',c:'#f43f5e',dot:'#f43f5e'}
  :(v>=0.8&&v<=1.3)?{t:'Optimal',c:'#2dd4a7',dot:'#2dd4a7'}
  :v<0.8?{t:'Low',c:'#f59e0b',dot:'#f59e0b'}
  :{t:'Caution',c:'#f59e0b',dot:'#f59e0b'};}

// app/080-periods-weeks-load-monotony.jsx
function getAthleteRisks(team,ref=fmt(today),tk){
  const out=[];
  const ctx=monoCtx(team.days,team.athletes,tk);
  (team.athletes||[]).forEach(a=>{
    const acwr=athACWR(a,ref);
    const ev=monoRolling(ctx,a,ref),z=ev.cls.mono.z,mk=ev.cls.mono.key;
    const rd=athWellnessVal(a,'readiness',ref);
    const cand=[];
    if(acwr>1.5)cand.push({reason:'Yüksek ACWR',value:acwr,metric:'acwr',severity:acwr>1.8?'high':'medium'});
    if(mk==='high'||mk==='vhigh')cand.push({reason:'Yüksek monotoni',value:ev.monotony,metric:'mono',severity:mk==='vhigh'?'high':'medium',
      z,action:mk==='vhigh'?'priority':'review',refWeeks:ev.ref.mono.n,combos:monoCombos(ev,monoReadinessChange([a],ev.end))});
    if(rd!=null&&rd<=2)cand.push({reason:'Düşük readiness',value:rd,metric:'readiness',severity:'medium'});
    if(!cand.length)return;
    cand.sort((x,y)=>(x.severity==='high'?0:1)-(y.severity==='high'?0:1));
    out.push({athleteId:a.id,name:a.name||'—',...cand[0],mono:cand.find(c=>c.metric==='mono')});
  });
  return out.sort((x,y)=>(x.severity==='high'?0:1)-(y.severity==='high'?0:1));
}

// app/080-periods-weeks-load-monotony.jsx
function painEntries(map){
  return Object.entries(map||{}).map(([region,sev])=>({region,sev:Number(sev)||0}))
    // Severity 0 stays: the region was reported, only its grading was never asked. It
    // sorts last, after everything that carries one.
    .sort((a,b)=>b.sev-a.sev||a.region.localeCompare(b.region));
}

// app/080-periods-weeks-load-monotony.jsx
function painTagsFromMap(map){
  const out={};
  painEntries(map).forEach(({region,sev})=>{
    const t=(region+' ').toLowerCase();
    CONSTRAINT_TAGS.forEach(tag=>{
      if(tag.kw.some(k=>t.includes(k)))out[tag.id]=Math.max(out[tag.id]||0,sev);
    });
  });
  return Object.keys(out).length?out:null;
}

// app/085-monotony-engine.jsx
const MONO_CFG={
  refWeeks:12,         // referans penceresi (takvim haftası)
  minProvisional:4,    // bundan az geçerli hafta → "Yetersiz geçmiş veri"
  minActive:8,         // bundan az → "Ön referans": sayılar görünür, sınıf rengi ve uyarı yok
  minCompleteness:90,  // takım monotonisi için en az veri tamlığı (%); takım ayarı: setup.monoMinPct
  zWarn:1,zHigh:2,     // |Z| sınırları
  readinessDrop:.5,    // hazır oluşta "olumsuz değişim" (1–5 ölçeğinde puan)
};

// app/085-monotony-engine.jsx
let _monoMinPct=MONO_CFG.minCompleteness;

// app/085-monotony-engine.jsx
const _mNum=v=>{if(v===''||v==null||typeof v==='boolean')return null;const n=Number(v);return isFinite(n)?n:null;};

// app/085-monotony-engine.jsx
const _mShift=(dk,n)=>fmt(addD(parseD(dk),n));

// app/085-monotony-engine.jsx
const DAY_STATUS=['rest','cancelled','absent'];

// app/085-monotony-engine.jsx
const dayStatusOf=day=>day&&DAY_STATUS.includes(day.dayStatus)?day.dayStatus:'';

// app/085-monotony-engine.jsx
function monoPlannedSes(s,own){
  if(isBlankSes(s))return{v:0,src:'none'};         // boş kutu antrenman değil: yükü bilinmiyor değil, yok
  const pa=_mNum(s.planAU);if(pa!=null&&pa>=0)return{v:pa,src:'au'};
  const dur=_mNum(s.duration);
  const au=_mNum(s.au),r=_mNum(s.sRPE);
  const fed=own&&(s.sourceId||s.indiv);             // sporcunun kopyasındaki sRPE/AU onun geri bildirimi
  if(!fed&&au>0&&(s.auManual||!s.srpeFromManual))return{v:au,src:'au'};
  if(!fed&&!s.srpeFromManual&&r>0&&dur>0)return{v:r*dur,src:'rpe'};
  const set=_mNum(s.rpeTarget)>=1;
  if(!set){
    const k=sesKind(s),fo=sesFocus(s);
    if(k==='match'||k==='test'||(fo.length===1&&(fo[0]==='Testing'||fo[0]==='Recovery')))
      return{v:null,src:'none',guess:dur>0&&fo[0]!=='Recovery'?sesRpeTarget(s)*dur:null};
  }
  if(!(dur>0))return{v:null,src:'none'};
  return{v:sesRpeTarget(s)*dur,src:set?'target':'default'};
}

// app/085-monotony-engine.jsx
function monoPlannedDay(days,dk,a){
  const list=(((a?a.days:days)||{})[dk]||{}).sessions||[];
  let v=0,est=false,guess=0;const unk=[];
  list.forEach(s=>{
    if(!s)return;
    let src=s,own=!!a;
    if(a&&s.sourceId&&!s.indiv){             // takım seansının aynası: plan takımın seansında yazılı
      const t=((((days||{})[dk]||{}).sessions)||[]).find(x=>x&&x.id===s.sourceId);
      if(t){src=t;own=false;}
    }
    const p=monoPlannedSes(src,own);
    if(p.v==null){unk.push(s.name||'');guess=guess==null||p.guess==null?null:guess+p.guess;}else v+=p.v;
    if(p.src==='default')est=true;
  });
  return{v:unk.length?null:v,st:unk.length?'no_target':list.length?'plan':'empty',est,unk,known:v,guess:guess==null?null:v+guess};
}

// app/085-monotony-engine.jsx
const _MSLOT=['tp','sc','game'];

// app/085-monotony-engine.jsx
function _mSlot(e,k){
  const ld=_mNum(e[k+'Load']),r=_mNum(e[k+'RPE']),d=_mNum(e[k+'Duration']);
  if(ld!=null&&ld>0)return{v:ld};
  if(r!=null&&d!=null)return{v:r*d};
  if(r!=null&&r>0)return{v:null,miss:'missing_duration'};
  if(d!=null&&d>0)return{v:null,miss:'missing_srpe'};
  return null;
}

// app/085-monotony-engine.jsx
function _mRow(e,drop){
  const slots=_MSLOT.filter(k=>!(drop&&drop.has(k))).map(k=>_mSlot(e,k)).filter(Boolean);
  const sum=slots.reduce((t,s)=>t+(s.v||0),0),got=slots.some(s=>s.v!=null),miss=slots.find(s=>s.miss);
  const total=drop&&drop.size?null:_mNum(e.totalLoad);
  if(total!=null&&total>0){
    /* Toplam yalnız bilinen parçaların toplamıysa ve bir parçanın süresi/RPE'si eksikse, eksiktir. */
    if(miss&&got&&Math.abs(total-sum)<1.5)return{v:total,miss:'partial'};
    return{v:total};
  }
  if(miss)return{v:got?sum:null,miss:got?'partial':miss.miss};
  return got?{v:sum}:null;
}

// app/085-monotony-engine.jsx
function _mDayRec(rows){
  /* Aynı gönderim ya da aynı seansın kaydı iki kez durabilir (yeniden senkron): en son gelen kalır. */
  const by=new Map();
  rows.forEach((e,i)=>{
    const ext=e.srcId||e.notionId;
    const k=ext?'x:'+ext:e.sessionId?'s:'+e.sessionId:e.id?'i:'+e.id:'n:'+i;
    const p=by.get(k);
    if(p&&p.submittedAt&&(!e.submittedAt||String(e.submittedAt)<String(p.submittedAt)))return;
    by.set(k,e);
  });
  /* Koç bir seansın RPE'sini elle düzeltince ayrı bir satır (sessionId) yazılır; sporcunun aynı günkü
     form satırında o tür (takım / S&C / maç) artık onun yerine geçmiştir, iki kez sayılmaz. */
  const uniq=[...by.values()],over=new Set();
  uniq.forEach(e=>{if(e.sessionId)_MSLOT.forEach(k=>{const s=_mSlot(e,k);if(s&&s.v!=null)over.add(k);});});
  let v=0,any=false,miss='';
  uniq.forEach(e=>{
    const form=!e.sessionId&&(e.srcId||e.notionId);
    const drop=form&&over.size?new Set([...over].filter(k=>_mSlot(e,k))):null;
    const r=_mRow(e,drop);if(!r)return;
    if(r.v!=null){v+=r.v;any=true;}
    if(r.miss)miss=r.miss;
  });
  if(!any&&!miss)return null;
  if(miss)return{v:null,st:any?'partial':miss,known:any?v:null};
  return{v,st:v>0?'done':'rest',known:v};
}

// app/085-monotony-engine.jsx
const _monoIdx=new WeakMap();

// app/085-monotony-engine.jsx
function monoLogIndex(a){
  const log=a&&a.srpeLog;if(!Array.isArray(log))return new Map();
  let ix=_monoIdx.get(log);
  if(!ix){
    const by=new Map();
    log.forEach(e=>{if(!e||!e.date)return;const l=by.get(e.date);if(l)l.push(e);else by.set(e.date,[e]);});
    ix=new Map();by.forEach((rows,dk)=>{const r=_mDayRec(rows);if(r)ix.set(dk,r);});
    _monoIdx.set(log,ix);
  }
  return ix;
}

// app/085-monotony-engine.jsx
function monoActualDay(teamDays,a,dk,tk){
  if(dk>tk)return{v:null,st:'pending'};
  const rec=monoLogIndex(a).get(dk);
  if(rec)return rec;
  const own=((a&&a.days)||{})[dk],team=(teamDays||{})[dk];
  const real=d=>((d&&d.sessions)||[]).filter(s=>s&&!isBlankSes(s)),ownS=real(own),teamS=real(team);   // boş kutudan sRPE beklenmez
  const os=dayStatusOf(own),ts=dayStatusOf(team);
  const mine=teamS.some(s=>teamSessionCovers(s,a&&a.id));
  if(os==='absent')return{v:0,st:'absent'};
  if(os==='rest'&&!ownS.length&&!mine)return{v:0,st:'rest'};
  if(ownS.every(s=>s.sourceId)){
    if(ts==='cancelled')return{v:0,st:'cancelled'};
    if(ts==='rest'&&!teamS.length&&!ownS.length)return{v:0,st:'rest'};
  }
  if(dk===tk)return{v:null,st:'pending'};
  if(mine||ownS.length)return{v:null,st:'missing_srpe'};
  return{v:null,st:teamS.length?'not_assigned':'unverified'};
}

// app/085-monotony-engine.jsx
const _MNODAYS={},_MNOATHS=[];

// app/085-monotony-engine.jsx
const _monoCtxs=new WeakMap();

// app/085-monotony-engine.jsx
function monoCtx(days,athletes,tk,minPct){
  const d=days||_MNODAYS,as=Array.isArray(athletes)?athletes:_MNOATHS;
  const t=tk||fmt(today),p=minPct==null?_monoMinPct:minPct;
  let m1=_monoCtxs.get(d);if(!m1)_monoCtxs.set(d,m1=new WeakMap());
  let m2=m1.get(as);if(!m2)m1.set(as,m2=new Map());
  const k=t+'|'+p;
  if(!m2.has(k))m2.set(k,{days:d,athletes:as,tk:t,minPct:p,ath:new WeakMap(),win:new Map(),ref:new Map(),ev:new Map()});
  return m2.get(k);
}

// app/085-monotony-engine.jsx
const _mKey=(src,who,end)=>src+'|'+end;

// app/085-monotony-engine.jsx
function _mMemo(ctx,box,src,who,end,make){
  let m=ctx[box];
  if(who){let w=ctx.ath.get(who);if(!w)ctx.ath.set(who,w={});m=w[box]||(w[box]=new Map());}
  const k=_mKey(src,who,end);
  if(!m.has(k))m.set(k,make());
  return m.get(k);
}

// app/085-monotony-engine.jsx
const _monoFirst=new WeakMap();

// app/085-monotony-engine.jsx
function monoFirstSeen(a){
  if(_monoFirst.has(a))return _monoFirst.get(a);
  let m=null;const see=k=>{if(k&&(m==null||k<m))m=k;};
  (a.srpeLog||[]).forEach(e=>see(e&&e.date));(a.wellness||[]).forEach(w=>see(w&&w.date));
  Object.entries(a.days||{}).forEach(([k,d])=>{if(((d&&d.sessions)||[]).length||dayStatusOf(d))see(k);});
  _monoFirst.set(a,m);return m;
}

// app/085-monotony-engine.jsx
function monoEligible(a,start,end){
  const jd=typeof a.joinDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(a.joinDate)?a.joinDate:null;
  if(jd){if(jd>start)return false;}
  else{const f=monoFirstSeen(a);if(f&&f>end)return false;}
  return!(a.injuries||[]).some(i=>i&&i.sidelinedDate&&i.sidelinedDate<=start&&(!i.actualReturn||i.actualReturn>end));
}

// app/085-monotony-engine.jsx
function _mApprox(per,dks){
  const grp=per.map(p=>p.w.days.map(d=>d.v==null&&d.st==='unverified'?0:d.v)).filter(v=>v.every(x=>x!=null)&&v.some(x=>x>0));
  if(!grp.length)return null;
  const days=dks.map((dk,i)=>({dk,v:grp.reduce((t,v)=>t+v[i],0)/grp.length,n:grp.length,st:'done'}));
  const w=weekMono(days.map(d=>d.v));
  return w.monotony==null?null:{days,total:w.total,mean:w.mean,sd:w.sd,monotony:w.monotony,strain:w.strain,included:grp.length};
}

// app/085-monotony-engine.jsx
function _mApproxPlan(days){
  const ds=days.map(d=>({...d,v:d.v==null?d.guess:d.v}));
  const w=weekMono(ds.map(d=>d.v));
  return w.monotony==null?null:{days:ds,total:w.total,mean:w.mean,sd:w.sd,monotony:w.monotony,strain:w.strain};
}

// app/085-monotony-engine.jsx
function monoWin(ctx,src,who,end){return _mMemo(ctx,'win',src,who,end,()=>{
  const start=_mShift(end,-6),dks=Array.from({length:7},(_,i)=>_mShift(start,i));
  const phase=start>ctx.tk?'pending':end>=ctx.tk?'ongoing':'';
  const base={src,start,end};
  if(src==='plan'){
    const days=dks.map(dk=>({dk,...monoPlannedDay(ctx.days,dk,who)}));
    const w=weekMono(days.map(d=>d.v));
    return{...base,days,...w,total:w.isComplete?w.total:days.reduce((t,d)=>t+d.known,0),est:days.some(d=>d.est),
      unknown:days.filter(d=>d.unk.length).map(d=>({dk:d.dk,names:d.unk})),completeness:w.validDays/7*100,
      approx:w.isComplete?null:_mApproxPlan(days)};
  }
  if(who){
    const days=dks.map(dk=>({dk,...monoActualDay(ctx.days,who,dk,ctx.tk)}));
    const w=weekMono(days.map(d=>d.v)),past=dks.filter(dk=>dk<ctx.tk).length;
    const out={...base,days,...w,completeness:past?days.filter(d=>d.dk<ctx.tk&&d.v!=null).length/past*100:null};
    if(!phase&&!w.isComplete)out.approx=_mApprox([{w:out}],dks);
    return phase?{...out,mean:null,sd:null,monotony:null,strain:null,status:phase}:out;
  }
  /* Takım: haftanın yedi günü AYNI sporcu grubuyla — yedi günü de bilinenler. Gün gün farklı
     sporcuların ortalaması alınsaydı günler arası fark, kimin form doldurduğunu gösterirdi. */
  const per=ctx.athletes.filter(a=>a&&monoEligible(a,start,end)).map(a=>({a,w:monoWin(ctx,'act',a,end)}));
  const cohort=per.filter(p=>p.w.isComplete),past=dks.filter(dk=>dk<ctx.tk);
  const okNow=per.filter(p=>p.w.days.every(d=>d.dk>=ctx.tk||d.v!=null));
  const inc=phase?okNow:cohort;
  const completeness=per.length&&past.length?inc.length/per.length*100:null;
  const enough=!phase&&cohort.length>0&&completeness+1e-9>=ctx.minPct;
  const days=dks.map((dk,i)=>{
    const vs=(enough?cohort:per).map(p=>p.w.days[i].v).filter(v=>v!=null);
    return{dk,v:vs.length?vs.reduce((x,y)=>x+y,0)/vs.length:null,n:vs.length,st:dk>ctx.tk?'pending':vs.length?'done':'unverified'};
  });
  const w=weekMono(days.map(d=>d.v));
  const extra={days,eligible:per.length,included:past.length?inc.length:0,completeness,
    missing:per.filter(p=>p.w.days.some(d=>d.dk<ctx.tk&&d.v==null)).map(p=>({a:p.a,days:p.w.days.filter(d=>d.dk<ctx.tk&&d.v==null)}))};
  if(enough)return{...base,...w,...extra};
  return{...base,...w,...extra,approx:phase?null:_mApprox(per,dks),mean:null,sd:null,monotony:null,strain:null,isComplete:false,
    status:phase||(per.length?'insufficient_data':'incomplete')};
});}

// app/085-monotony-engine.jsx
function monoRefStat(vals){
  const n=vals.length,stage=n<MONO_CFG.minProvisional?'none':n<MONO_CFG.minActive?'prelim':n<MONO_CFG.refWeeks?'active':'full';
  if(n<MONO_CFG.minProvisional)return{n,stage,mean:null,sd:null,lo:null,hi:null,flat:false};
  const mean=vals.reduce((s,v)=>s+v,0)/n,sd=Math.sqrt(vals.reduce((s,v)=>s+(v-mean)**2,0)/(n-1));
  const flat=sd<=1e-9*Math.max(1,Math.abs(mean));
  return{n,stage,mean,sd:flat?0:sd,lo:mean-(flat?0:sd),hi:mean+(flat?0:sd),flat};
}

// app/085-monotony-engine.jsx
function monoRef(ctx,src,who,end){return _mMemo(ctx,'ref',src,who,end,()=>{
  let e=_mShift(end,-7);while(e>=ctx.tk)e=_mShift(e,-7);
  const ws=Array.from({length:MONO_CFG.refWeeks},(_,i)=>monoWin(ctx,src,who,_mShift(e,-7*i)));
  const ok=ws.filter(w=>w.isComplete&&!(src==='plan'&&w.status==='no_load'));
  return{load:monoRefStat(ok.map(w=>w.total)),
    mono:monoRefStat(ok.filter(w=>w.monotony!=null).map(w=>w.monotony)),
    strain:monoRefStat(ok.filter(w=>w.strain!=null).map(w=>w.strain))};
});}

// app/085-monotony-engine.jsx
function monoClass(v,ref){
  if(v==null||!isFinite(v)||!ref||ref.mean==null)return{key:'none',z:null};
  if(ref.flat)return{key:'none',z:null,flat:true};
  const z=(v-ref.mean)/ref.sd;
  if(ref.stage==='prelim')return{key:'none',z,prelim:true};
  const e=1e-9,{zWarn:a,zHigh:b}=MONO_CFG;
  return{z,key:z+e<-b?'vlow':z+e<-a?'low':z+e<a?'normal':z+e<b?'high':'vhigh'};
}

// app/085-monotony-engine.jsx
const _mChg=(v,p)=>v!=null&&p!=null&&p>0?(v-p)/p*100:null;

// app/085-monotony-engine.jsx
function monoEval(ctx,src,who,end){return _mMemo(ctx,'ev',src,who,end,()=>{
  const w=monoWin(ctx,src,who,end),prev=monoWin(ctx,src,who,_mShift(end,-7)),ref=monoRef(ctx,src,who,end);
  const load=w.isComplete?w.total:null,pl=prev.isComplete?prev.total:null;
  return{...w,ref,prev,cls:{load:monoClass(load,ref.load),mono:monoClass(w.monotony,ref.mono),strain:monoClass(w.strain,ref.strain)},
    chg:{load:_mChg(load,pl),mono:_mChg(w.monotony,prev.monotony),strain:_mChg(w.strain,prev.strain)}};
});}

// app/085-monotony-engine.jsx
const monoRollEnd=(ctx,ref)=>ref&&ref<ctx.tk?ref:_mShift(ctx.tk,-1);

// app/085-monotony-engine.jsx
const monoRolling=(ctx,who,ref)=>monoEval(ctx,'act',who,monoRollEnd(ctx,ref));

// app/085-monotony-engine.jsx
function monoReadinessChange(athletes,end){
  const c0=_mShift(end,-6),b0=_mShift(end,-34),ds=[];
  (athletes||[]).forEach(a=>{const cur=[],base=[];
    (a.wellness||[]).forEach(w=>{const v=_mNum(w.readiness);if(v==null||!w.date||w.date>end||w.date<b0)return;(w.date>=c0?cur:base).push(v);});
    if(cur.length>=2&&base.length>=4)ds.push(cur.reduce((x,y)=>x+y,0)/cur.length-base.reduce((x,y)=>x+y,0)/base.length);});
  return ds.length?ds.reduce((x,y)=>x+y,0)/ds.length:null;
}

// app/085-monotony-engine.jsx
function monoCombos(ev,rdChange){
  const up=k=>k==='high'||k==='vhigh',dn=k=>k==='low'||k==='vlow';
  const m=ev.cls.mono.key,l=ev.cls.load.key,out=[];
  if(up(m))out.push(up(l)?'monoLoad':dn(l)?'monoLow':l==='normal'?'monoOnly':'');
  else if(dn(m)&&up(l))out.push('spread');
  if(up(ev.cls.strain.key)&&rdChange!=null&&rdChange<=-MONO_CFG.readinessDrop)out.push('strainWell');
  return out.filter(Boolean);
}

// app/090-rhr-team-sync-picker.jsx
function wellFatigue(w){
  const v=[recNum(w&&w.mentalFatigue),recNum(w&&w.physicalFatigue)].filter(x=>x!=null);
  if(v.length)return +(v.reduce((a,b)=>a+b,0)/v.length).toFixed(1);
  return recNum(w&&w.fatigue);
}

// app/090-rhr-team-sync-picker.jsx
function wellReadiness(w){
  if(!w)return null;
  const split=recNum(w.mentalFatigue)!=null||recNum(w.physicalFatigue)!=null;
  const keys=split?['sleep','mentalFatigue','physicalFatigue','soreness']:['sleep','fatigue','soreness'];
  const v=keys.map(k=>recNum(w[k])).filter(x=>x!=null);
  return v.length?+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(1):null;
}

// app/090-rhr-team-sync-picker.jsx
function teamSessionCovers(teamSes,athId){
  if(!teamSes)return false;
  const ids=Array.isArray(teamSes.athletes)?teamSes.athletes:[];
  return ids.length===0||ids.includes(athId);
}

// app/350-athlete-detail-snapshot.jsx
function recNum(v){return v!==''&&v!=null&&!isNaN(Number(v))?Number(v):null;}

// app/430-staff-roster-backup.jsx
const NORM=s=>(s||'').toString()
  .replace(/[İIı]/g,'i').replace(/Ş/g,'ş').replace(/Ğ/g,'ğ')
  .replace(/Ü/g,'ü').replace(/Ö/g,'ö').replace(/Ç/g,'ç')
  .toLowerCase()
  .replace(/ş/g,'s').replace(/ğ/g,'g').replace(/ü/g,'u')
  .replace(/ö/g,'o').replace(/ç/g,'c').replace(/â/g,'a').replace(/î/g,'i').replace(/û/g,'u')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'')
  .trim().replace(/\s+/g,' ').toUpperCase();

// app/468-store-map.jsx
var SM_WS_COLS=['exercises','templates','customTests','tryouts','researches'];

// app/468-store-map.jsx
var SM_ATH_SUBS=['tests','injuries','measurements'];

// app/468-store-map.jsx
var SM_ATH_LOGS={srpeLog:'srpe',wellness:'wellness',nightLog:'night',liftLog:'lift'};

// app/468-store-map.jsx
var SM_GAP=1024;

// app/468-store-map.jsx
function smValidId(id){
  return typeof id==='string'&&id.length>0&&id.length<=200&&id.indexOf('/')<0
    &&id!=='.'&&id!=='..'&&!/^__.*__$/.test(id);
}

// app/468-store-map.jsx
function smIsObj(x){return !!x&&typeof x==='object'&&!Array.isArray(x);}

// app/468-store-map.jsx
function smOmit(o,keys){
  var r={};for(var k in o){if(Object.prototype.hasOwnProperty.call(o,k)&&keys.indexOf(k)<0)r[k]=o[k];}
  return r;
}

// app/468-store-map.jsx
function smListKeys(arr){
  var keys=[],seen={},objs=arr.length&&smIsObj(arr[0]);
  for(var i=0;i<arr.length;i++){
    var x=arr[i],k;
    if(objs){if(!smIsObj(x)||!smValidId(x.id))return null;k='k_'+x.id;}
    else{if(typeof x!=='string')return null;k='s_'+smHash(x);}
    if(seen[k])return null;
    seen[k]=1;keys.push(k);
  }
  return keys;
}

// app/468-store-map.jsx
function smIsKl(v){return smIsObj(v)&&Object.keys(v).length===1&&smIsObj(v._kl);}

// app/468-store-map.jsx
function smKlEntryOk(k,e){
  if(!smIsObj(e)||typeof e._o!=='number')return false;
  return k.slice(0,2)==='k_'?smIsObj(e.v)&&'k_'+e.v.id===k:typeof e.v==='string'&&'s_'+smHash(e.v)===k;
}

// app/468-store-map.jsx
function smLogEntryOk(k,e){
  if(!smIsObj(e)||typeof e._o!=='number'||!('v'in e))return false;
  return k.slice(0,2)!=='k_'||(smIsObj(e.v)&&'k_'+e.v.id===k);
}

// app/468-store-map.jsx
function smEncArr(a){return a.map(function(x){return x===undefined?null:Array.isArray(x)?{_arr:smEncArr(x)}:smEnc(x);});}

// app/468-store-map.jsx
function smEnc(v,p){
  if(Array.isArray(v)){
    var keys=smListKeys(v);
    if(!keys)return smEncArr(v);
    var pk=smIsKl(p)?p._kl:null,prevO={};
    if(pk)keys.forEach(function(k){var e=pk[k];if(smIsObj(e)&&typeof e._o==='number')prevO[k]=e._o;});
    var o=smOrder(keys,prevO),m={};
    v.forEach(function(x,i){var e=pk&&pk[keys[i]];m[keys[i]]={v:smEnc(x,smIsObj(e)?e.v:undefined),_o:o[i]};});
    return{_kl:m};
  }
  if(v&&typeof v==='object'){
    var r={},pp=smIsObj(p)?p:null;
    for(var k in v)if(v[k]!==undefined)r[k]=smEnc(v[k],pp?pp[k]:undefined);
    return r;
  }
  return v;
}

// app/468-store-map.jsx
function smDec(v){
  if(Array.isArray(v))return v.map(function(x){
    return smIsObj(x)&&Object.keys(x).length===1&&Array.isArray(x._arr)?smDec(x._arr):smDec(x);});
  if(smIsKl(v)){
    var rows=[];
    for(var key in v._kl){var e=v._kl[key];if(smKlEntryOk(key,e))rows.push({o:e._o,k:key,v:e.v});}
    return rows.sort(smByOrder).map(function(r){return smDec(r.v);});
  }
  if(v&&typeof v==='object'){var r={};for(var k in v)r[k]=smDec(v[k]);return r;}
  return v;
}

// app/468-store-map.jsx
function smMonth(date){return typeof date==='string'&&/^\d{4}-\d{2}/.test(date)?date.slice(0,7):'nodate';}

// app/468-store-map.jsx
function smCanon(v){
  if(Array.isArray(v))return '['+v.map(function(x){return x===undefined?'null':smCanon(x);}).join(',')+']';
  if(v&&typeof v==='object')return '{'+Object.keys(v).filter(function(k){return v[k]!==undefined;}).sort().map(function(k){return JSON.stringify(k)+':'+smCanon(v[k]);}).join(',')+'}';
  return JSON.stringify(v);
}

// app/468-store-map.jsx
function smHash(s){
  var h1=0x811c9dc5,h2=0x01000193;
  for(var i=0;i<s.length;i++){var c=s.charCodeAt(i);h1=Math.imul(h1^c,16777619)>>>0;h2=Math.imul(h2^c,2246822507)>>>0;}
  return ('0000000'+h1.toString(16)).slice(-8)+('0000000'+h2.toString(16)).slice(-8);
}

// app/468-store-map.jsx
function smOrder(keys,prevO){
  var n=keys.length,o=new Array(n),p=keys.map(function(k){var v=prevO&&prevO[k];return typeof v==='number'&&isFinite(v)?v:undefined;});
  // artan en uzun alt dizi (yalnızca önceki değeri olanlar)
  var tails=[],tailIdx=[],par=new Array(n);
  for(var i=0;i<n;i++){
    if(p[i]===undefined)continue;
    var lo=0,hi=tails.length;
    while(lo<hi){var mid=(lo+hi)>>1;if(tails[mid]<p[i])lo=mid+1;else hi=mid;}
    tails[lo]=p[i];tailIdx[lo]=i;par[i]=lo>0?tailIdx[lo-1]:-1;
  }
  var keep={};
  if(tails.length){var j=tailIdx[tails.length-1];while(j>=0&&j!==undefined){keep[j]=1;j=par[j];}}
  for(i=0;i<n;i++)if(keep[i])o[i]=p[i];
  // boşlukları doldur
  var ok=true;
  for(i=0;i<n;){
    if(keep[i]){i++;continue;}
    var s=i;while(i<n&&!keep[i])i++;
    var left=s>0?o[s-1]:undefined,right=i<n?o[i]:undefined,cnt=i-s;
    for(var k=0;k<cnt;k++){
      var v=left===undefined&&right===undefined?(s+k)*SM_GAP
        :left===undefined?right-(cnt-k)*SM_GAP
        :right===undefined?left+(k+1)*SM_GAP
        :left+(right-left)*(k+1)/(cnt+1);
      o[s+k]=v;
    }
    if(left!==undefined&&right!==undefined&&(right-left)/(cnt+1)<1e-6)ok=false;
  }
  if(!ok)for(i=0;i<n;i++)o[i]=i*SM_GAP;   // sıkıştı: baştan numarala
  return o;
}

// app/468-store-map.jsx
function smLogKeys(arr){
  var ids={},keyed=arr.every(function(x){if(!smIsObj(x)||!smValidId(x.id)||ids[x.id])return false;ids[x.id]=1;return true;});
  var seen={};
  return arr.map(function(x){
    if(keyed)return 'k_'+x.id;
    var h='h_'+smHash(smCanon(x));
    seen[h]=(seen[h]||0)+1;
    return seen[h]>1?h+'_'+seen[h]:h;
  });
}

// app/468-store-map.jsx
function smByOrder(a,b){return (a.o-b.o)||(a.k<b.k?-1:a.k>b.k?1:0);}

// app/468-store-map.jsx
function smFromDocs(docs){
  var D={};for(var p in docs)D[p]=smDec(docs[p]);
  // koleksiyon → [ {id, doc} ] (doğrudan çocuklar)
  var cols={};
  for(var path in D){
    if(path==='')continue;
    var i=path.lastIndexOf('/');
    (cols[path.slice(0,i)]||(cols[path.slice(0,i)]=[])).push({id:path.slice(i+1),doc:D[path]});
  }
  var col=function(c){return cols[c]||[];};
  var sorted=function(list){return list.map(function(e){return{o:e.doc._o||0,k:e.id,e:e};}).sort(smByOrder).map(function(x){return x.e;});};
  var ws=D['']||{};
  var data=smOmit(ws,['schemaVersion','_fmt','_split','_hasTeams']);
  (ws._split||[]).forEach(function(c){data[c]=sorted(col(c)).map(function(e){return smOmit(e.doc,['_o']);});});
  if(ws._hasTeams)data.teams=sorted(col('teams')).map(function(e){return smTeamFromDocs(e.id,'teams/'+e.id,e.doc,col,sorted);});
  return data;
}

// app/468-store-map.jsx
function smDaysFromDocs(col,sorted,base,season,owner){
  var dayCol=owner==null?'days':'athleteDays',sesCol=owner==null?'sessions':'athleteSessions';
  var match=function(d){return owner==null?d._season===season:d._a===owner;};
  return smDaysBuild(col(base+'/'+dayCol).filter(function(e){return match(e.doc);}),
    sorted(col(base+'/'+sesCol).filter(function(e){return match(e.doc);})));
}

// app/468-store-map.jsx
function smDaysBuild(dayDocs,sesSorted){
  var days={},bySes={};
  sesSorted.forEach(function(e){(bySes[e.doc._date]||(bySes[e.doc._date]=[])).push(e.doc);});
  dayDocs.forEach(function(e){var d=e.doc;days[d._key]=smDayBuild(d,bySes[d._key]||[]);});
  return days;
}

// app/468-store-map.jsx
function smDayBuild(d,ses){
  var day=smOmit(d,['_key','_season','_sessions','_a']);
  if(d._sessions)day.sessions=ses.map(function(x){return smOmit(x,['_date','_season','_o','_a']);});
  return day;
}

// app/468-store-map.jsx
function smTeamFromDocs(id,base,td,col,sorted){
  return smTeamBuild(td,col(base+'/seasons'),function(sid){return smDaysFromDocs(col,sorted,base,sid,null);},function(){
    var subs={};
    SM_ATH_SUBS.forEach(function(c){
      sorted(col(base+'/'+c)).forEach(function(e){(subs[c+'|'+e.doc._a]||(subs[c+'|'+e.doc._a]=[])).push(e);});
    });
    var logs={};col(base+'/logs').forEach(function(e){(logs[e.doc._a]||(logs[e.doc._a]=[])).push(e);});
    return sorted(col(base+'/athletes')).map(function(e){
      var aid=e.id;
      return smAthBuild(e.doc,function(c){return subs[c+'|'+aid]||[];},logs[aid]||[],function(){return smDaysFromDocs(col,sorted,base,null,aid);});
    });
  });
}

// app/468-store-map.jsx
function smTeamBuild(td,seasons,daysOf,aths){
  var t=smOmit(td,['_o','_hasSeasonData','_seasonDataRaw','_hasAthletes']);
  var restore=function(s,sid){
    var o=smOmit(s,['_active','_hasDays']);
    if(s._hasDays)o.days=daysOf(sid);
    return o;
  };
  seasons.forEach(function(e){if(e.doc._active){var o=restore(e.doc,e.id);for(var k in o)t[k]=o[k];}});
  if(td._hasSeasonData){
    t.seasonData={};
    seasons.forEach(function(e){if(!e.doc._active)t.seasonData[e.id]=restore(e.doc,e.id);});
    if(td._seasonDataRaw)for(var k in td._seasonDataRaw)t.seasonData[k]=td._seasonDataRaw[k];
  }
  if(td._hasAthletes)t.athletes=aths();
  return t;
}

// app/468-store-map.jsx
function smAthBuild(ad,subs,logs,days){
  var a=smOmit(ad,['_o','_split','_logs','_hasDays']);
  (ad._split||[]).forEach(function(c){a[c]=subs(c).map(function(e){return smOmit(e.doc,['_a','_o']);});});
  if((ad._logs||[]).length){
    var bs=logs.slice().sort(function(x,y){return x.id<y.id?-1:x.id>y.id?1:0;});
    ad._logs.forEach(function(c){
      var f=SM_ATH_LOGS[c],rows=[];
      bs.forEach(function(e){var m=e.doc[f];if(m)for(var k in m)if(smLogEntryOk(k,m[k]))rows.push({o:m[k]._o,k:k,v:m[k].v});});
      a[c]=rows.sort(smByOrder).map(function(r){return r.v;});
    });
  }
  if(ad._hasDays)a.days=days();
  return a;
}

// app/468-store-map.jsx
function smIsDel(d){return !!(d&&d._delG!=null);}

// app/520-exercise-library-export.jsx
const CONSTRAINT_TAGS=[
  {id:'knee',     label:'Knee',            kw:['diz','knee','patell','menisk','çapraz bağ','acl','pcl','jumper','quadriceps','ön uyluk','dış uyluk','quad']},
  {id:'back',     label:'Back / Lower back',kw:['sırt','bel ','bel,','beli','lomber','lumbar','disk','omurga','back pain','spine','fıtık','sakrum','kuyruk sokumu','sacrum','tailbone']},
  {id:'shoulder', label:'Shoulder',        kw:['omuz','shoulder','rotator','sıkışma','impingement','supraspinatus']},
  {id:'ankle',    label:'Ankle',           kw:['ayak bileği','ankle','burkulma','sprain','aşil','achilles','baldır','calf','tibialis','kaval','shin','topuk','heel','ayak tabanı','plantar','ayak üstü','ayak parmak']},
  {id:'hip',      label:'Hip / Groin',     kw:['kalça','hip','kasık','groin','adduktor','adductor']},
  {id:'hamstring',label:'Hamstring',       kw:['hamstring','arka bacak','biceps femoris']},
  {id:'neck',     label:'Head / Neck',     kw:['baş ','çene','boyun','ense ','head','jaw','neck','whiplash']},
  {id:'trunk',    label:'Chest / Ribs / Abdomen',kw:['göğüs','kaburga','yan gövde','karın','chest','ribs','rib ','abdom','oblik','oblique']},
  {id:'wrist',    label:'Wrist / Elbow',   kw:['el bileği','wrist','dirsek','elbow','üst kol','ön kol','upper arm','forearm','sağ el ','sol el ','sağ parmaklar ','sol parmaklar ']},
];

// app/670-checkin-wellness-alerts-client.jsx
function checkinSrcId(kind,athleteId,date){
  return `ci-${kind==='wellness'?'w':'srpe'}-${athleteId}-${date}`;
}

// app/670-checkin-wellness-alerts-client.jsx
function checkinAt(d){
  const t=d&&d.at&&d.at.toDate?d.at.toDate().getTime():(d&&d.atIso?Date.parse(d.atIso):NaN);
  return isNaN(t)?Infinity:t;
}

// app/670-checkin-wellness-alerts-client.jsx
function checkinWins(incomingAt,prev){
  const a=Date.parse(incomingAt||'');
  const b=Date.parse((prev&&prev.submittedAt)||'');
  if(isNaN(a)||isNaN(b))return true;
  return a>=b;
}

// app/670-checkin-wellness-alerts-client.jsx
const CHECKIN_DRAFT_MS=12*60*60*1000;

// app/670-checkin-wellness-alerts-client.jsx
function checkinMoved(ath,nid,at){
  const t=Date.parse(at||'');
  return !isNaN(t)&&(ath.movedCheckins||[]).some(m=>{
    const k=m.lastIndexOf('@'),gap=Date.parse(m.slice(k+1))-t;
    return m.slice(0,k)===nid&&gap>=0&&gap<=CHECKIN_DRAFT_MS;
  });
}

// app/670-checkin-wellness-alerts-client.jsx
function checkinRow(log,nid,date,at){
  const same=e=>(e.srcId||e.notionId)===nid;
  const k=log.findIndex(e=>same(e)&&e.date===date);
  if(k>=0)return k;
  const m=log.find(same);
  return m&&!(Date.parse(at||'')>Date.parse(m.submittedAt||''))?-2:-1;
}

// app/670-checkin-wellness-alerts-client.jsx
function mergeCheckins(team,docs){
  if(!docs.length)return null;
  // Eskiden yeniye: zamanı bilinmeyen (damgasız, yani yeni yazılmış) en sonda.
  docs=docs.slice().sort((a,b)=>checkinAt(a)-checkinAt(b));
  const byId=new Map((team.athletes||[]).map((a,i)=>[a.id,i]));
  const byName=new Map((team.athletes||[]).map((a,i)=>[NORM(a.name),i]));
  let athletes=null,touched=0,unknown=0;
  const clone=i=>{
    if(!athletes)athletes=(team.athletes||[]).map(a=>({...a}));
    const a=athletes[i];
    if(!a._ciCloned){athletes[i]={...a,srpeLog:[...(a.srpeLog||[])],wellness:[...(a.wellness||[])],_ciCloned:1};}
    return athletes[i];
  };
  /* Gönderimler açık bir uçtan geliyor: link'i bilen herkes yazabilir. Kurallar
     dokümanın şeklini kontrol eder ama içindeki sayıların makul olduğunu kontrol edemez,
     bu yüzden sınırlar burada uygulanır — koçun grafiklerine 10.000'lik bir RPE ya da
     kilometrelerce uzunlukta bir bölge adı girmesin. */
  const clamp=(v,lo,hi)=>{
    if(v==null||v===''||isNaN(Number(v)))return null;
    const n=Number(v);
    return n<lo?lo:(n>hi?hi:n);
  };
  for(const d of docs){
    if(d.teamId!==team.id)continue;
    /* Kimlik önce: sporcu formda kendi adını seçtiği için kimlik zaten elimizde.
       Ad, yalnızca kadro kimliği değiştiyse (dışa/içe aktarma) devreye giren yedek yol. */
    let i=byId.has(d.athleteId)?byId.get(d.athleteId):(byName.has(NORM(d.athleteName))?byName.get(NORM(d.athleteName)):-1);
    if(i<0){unknown++;continue;}
    const p=d.payload||{},date=d.date;
    const at=d.at&&d.at.toDate?d.at.toDate().toISOString():(d.atIso||null);
    if(d.kind==='srpe'){
      const nid=checkinSrcId('srpe',d.athleteId,date);
      const ath=clone(i);
      // Koç bu check-in'i silmişse geri getirme — mezar taşı Tally yolundakiyle aynı.
      if((ath.deletedSrpeSrcIds||[]).includes(nid)||checkinMoved(ath,nid,at))continue;
      const tpRPE=clamp(p.tpRPE,0,10),tpDur=clamp(p.tpDuration,0,400);
      const scRPE=clamp(p.scRPE,0,10),scDur=clamp(p.scDuration,0,400);
      const gmRPE=clamp(p.gameRPE,0,10),gmDur=clamp(p.gameDuration,0,400);
      const tpLoad=tpRPE&&tpDur?tpRPE*tpDur:null;
      const scLoad=scRPE&&scDur?scRPE*scDur:null;
      const gmLoad=gmRPE&&gmDur?gmRPE*gmDur:null;
      const total=((tpLoad||0)+(scLoad||0)+(gmLoad||0))||null;
      const entry={id:nid,srcId:nid,date,submittedAt:at,
        tpRPE,tpDuration:tpDur,tpLoad:tpLoad?Math.round(tpLoad):null,
        scRPE,scDuration:scDur,scLoad:scLoad?Math.round(scLoad):null,
        gameRPE:gmRPE,gameDuration:gmDur,gameLoad:gmLoad?Math.round(gmLoad):null,
        totalLoad:total?Math.round(total):null};
      /* Antrenman günlüğü (formun 2. bölümü): üç açık uçlu cevap, kayda `journal` olarak. */
      const jt=v=>typeof v==='string'?v.trim().slice(0,1000):'';
      const journal={good:jt(p.jGood),hard:jt(p.jHard),next:jt(p.jNext)};
      if(journal.good||journal.hard||journal.next)entry.journal=journal;
      const k=checkinRow(ath.srpeLog,nid,date,at);
      if(k===-2)continue;
      if(k>=0){
        // Aynı günün daha ESKİ bir gönderimi, duran kaydın üstüne yazmıyor.
        if(!checkinWins(at,ath.srpeLog[k]))continue;
        // Bu gönderim zaten işlenmiş (gönderim 14 gün duruyor, her açılışta yeniden gelir).
        if(at&&ath.srpeLog[k].submittedAt===at)continue;
        entry.id=ath.srpeLog[k].id;ath.srpeLog[k]=entry;
      }else{if(ath.srpeLog.some(e=>e.id===nid))entry.id=nid+'-2';ath.srpeLog.push(entry);}
      touched++;
    }else if(d.kind==='wellness'){
      const nid=checkinSrcId('wellness',d.athleteId,date);
      const ath=clone(i);
      // Koç bu satırı silmişse geri getirme — RPE'deki mezar taşının aynısı.
      if((ath.deletedWellnessSrcIds||[]).includes(nid)||checkinMoved(ath,nid,at))continue;
      const sleep=clamp(p.sleep,1,5),sor=clamp(p.soreness,1,5),rhr=clamp(p.RHR,20,250);
      const mental=clamp(p.mentalFatigue,1,5),physical=clamp(p.physicalFatigue,1,5);
      /* Yorgunluk formda iki soru. `fatigue` ikisinin ortalaması olarak kayda yine
         yazılıyor: bireyselleştirme, AI dışa aktarımı ve eski grafikler o alanı
         okuyor. Eski formdan (tek yorgunluk sorusu) gelen gönderimde doğrudan o. */
      const fat=wellFatigue({mentalFatigue:mental,physicalFatigue:physical,fatigue:clamp(p.fatigue,1,5)});
      // Bölge → şiddet. Sporcu şiddeti kendi işaretlediği için tahmine gerek yok.
      let painMap=null;
      const pm=(p.painMap&&typeof p.painMap==='object')?p.painMap:{};
      Object.keys(pm).slice(0,40).forEach(raw=>{
        const rg=String(raw||'').trim().slice(0,40);
        const sev=clamp(pm[raw],1,3);
        if(!rg||!sev)return;
        (painMap||(painMap={}))[rg]=Math.round(sev);
      });
      const entry={id:nid,srcId:nid,date,submittedAt:at,
        RHR:rhr,sleep,mentalFatigue:mental,physicalFatigue:physical,fatigue:fat,soreness:sor,
        areaOfPain:'',painMap,pain:painTagsFromMap(painMap),readiness:null};
      entry.readiness=wellReadiness(entry);
      const k=checkinRow(ath.wellness,nid,date,at);
      if(k===-2)continue;
      if(k>=0){
        /* AYNI GÜNÜN SON GÖNDERİMİ geçerli: daha eski bir gönderim (rastgele sırada
           gelmiş olabilir) sporcunun sonradan yaptığı düzeltmeyi geri almıyor. */
        if(!checkinWins(at,ath.wellness[k]))continue;
        if(at&&ath.wellness[k].submittedAt===at)continue;   // zaten işlenmiş
        /* Koçun elle düzelttiği alanlar yeniden gönderimde de korunur — Tally yolundaki
           kuralın aynısı, yoksa koçun düzeltmesi sessizce geri alınırdı. */
        const prev=ath.wellness[k],kept=prev.manualEdits||[];
        if(kept.length){
          kept.forEach(f=>{entry[f]=prev[f];});
          entry.manualEdits=kept;
          if(!kept.includes('fatigue'))entry.fatigue=wellFatigue(entry);
          if(!kept.includes('readiness'))entry.readiness=wellReadiness(entry);
        }
        entry.id=prev.id;ath.wellness[k]=entry;
      }else{if(ath.wellness.some(e=>e.id===nid))entry.id=nid+'-2';ath.wellness.push(entry);}
      touched++;
    }
  }
  if(!athletes)return null;
  athletes=athletes.map(a=>{const{_ciCloned,...rest}=a;return rest;});
  return{athletes,touched,unknown};
}

// app/675-lift-log.jsx
const liftClamp=(v,lo,hi)=>{if(v===''||v==null||typeof v==='boolean')return null;const n=Number(v);return isFinite(n)&&n>=lo&&n<=hi?n:null;};

// app/675-lift-log.jsx
function liftAtIso(d){
  const t=d&&d.at;
  if(t&&typeof t.toDate==='function'){try{return t.toDate().toISOString();}catch(e){return'';}}
  return typeof t==='string'?t:'';
}

// app/675-lift-log.jsx
function liftEntryFromDoc(d){
  const ex=[];
  (Array.isArray(d.ex)?d.ex:[]).slice(0,40).forEach(x=>{
    if(!x||typeof x!=='object')return;
    const n=String(x.n||'').trim().slice(0,80);
    const s=[];
    (Array.isArray(x.s)?x.s:[]).slice(0,20).forEach(r=>{
      if(!r||typeof r!=='object')return;
      const reps=liftClamp(r.r,1,1000),kg=liftClamp(r.kg==null?0:r.kg,0,1000);
      if(reps==null||kg==null)return;
      const p=r.p==null?null:liftClamp(r.p,1,10);
      s.push([Math.round(kg*100)/100,Math.round(reps),p==null?null:p]);
    });
    if(!n||!s.length)return;
    const pl=x.pl&&typeof x.pl==='object'?x.pl:{};
    const u=pl.u===1||pl.u===2?pl.u:0,m=pl.m===1||pl.m===2?pl.m:0;
    ex.push({k:String(x.k||'').slice(0,24),n,
      pl:{s:String(pl.s||'').slice(0,12),r:String(pl.r||'').slice(0,16),l:String(pl.l||'').slice(0,24),kg:liftClamp(pl.kg,0,1000),...(u?{u}:{}),...(m?{m}:{})},s});
  });
  return{id:String(d._docId||''),date:String(d.date||''),at:liftAtIso(d),pid:String(d.planId||''),
    note:String(d.note||'').slice(0,500),ex};
}

// app/675-lift-log.jsx
function liftMerge(team,docs){
  if(!docs||!docs.length)return null;
  const byId=new Map((team.athletes||[]).map((a,i)=>[a.id,i]));
  const sorted=docs.slice().sort((a,b)=>String(liftAtIso(a)).localeCompare(String(liftAtIso(b))));
  let athletes=null,touched=0;
  sorted.forEach(d=>{
    const i=byId.get(d.athleteId);
    if(i==null||!/^\d{4}-\d{2}-\d{2}$/.test(String(d.date||'')))return;
    const entry=liftEntryFromDoc(d);
    if(!entry.ex.length)return;
    const a=(athletes||team.athletes)[i];
    const log=a.liftLog||[];
    const k=log.findIndex(e=>e.date===entry.date&&(e.pid||'')===entry.pid);
    if(k>=0){
      if(log[k].id===entry.id)return;                                  // zaten işlendi
      if(entry.at&&log[k].at&&entry.at<log[k].at)return;                // eskisi yenisini ezmesin
    }
    if(!athletes)athletes=team.athletes.slice();
    const nl=k>=0?log.map((e,j)=>j===k?entry:e):[...log,entry];
    athletes[i]={...a,liftLog:nl.sort((x,y)=>x.date.localeCompare(y.date))};
    touched++;
  });
  return touched?{athletes,touched}:null;
}

module.exports = { CHECKIN_DRAFT_MS, CONSTRAINT_TAGS, DAY_STATUS, FOCUS_BY, FOCUS_L1_FROM_LEGACY, FOCUS_TREE, LEGACY_FOCUS_MAP, MONO_CFG, NORM, SES_KINDS, SM_ATH_LOGS, SM_ATH_SUBS, SM_GAP, SM_WS_COLS, _MNOATHS, _MNODAYS, _MSLOT, _mApprox, _mApproxPlan, _mChg, _mDayRec, _mKey, _mMemo, _mNum, _mRow, _mShift, _mSlot, _monoCtxs, _monoFirst, _monoIdx, _monoMinPct, _slotLoad, acwrFrom, acwrZoneOf, addD, athACWR, athDayLoad, athFirstLoad, athLoadSum, athLoadWindows, athTrend, athWellnessVal, checkinAt, checkinMoved, checkinRow, checkinSrcId, checkinWins, dayStatusOf, fmt, getAthleteRisks, isBlankSes, liftAtIso, liftClamp, liftEntryFromDoc, liftMerge, loadWindows, mergeCheckins, monoActualDay, monoClass, monoCombos, monoCtx, monoEligible, monoEval, monoFirstSeen, monoLogIndex, monoPlannedDay, monoPlannedSes, monoReadinessChange, monoRef, monoRefStat, monoRollEnd, monoRolling, monoWin, pad, painEntries, painTagsFromMap, parseD, recNum, sesFocus, sesFocusRaw, sesKind, sesRpeTarget, smAthBuild, smByOrder, smCanon, smDayBuild, smDaysBuild, smDaysFromDocs, smDec, smEnc, smEncArr, smFromDocs, smHash, smIsDel, smIsKl, smIsObj, smKlEntryOk, smListKeys, smLogEntryOk, smLogKeys, smMonth, smOmit, smOrder, smTeamBuild, smTeamFromDocs, smValidId, teamSessionCovers, today, uniq, weekMono, wellFatigue, wellReadiness };
