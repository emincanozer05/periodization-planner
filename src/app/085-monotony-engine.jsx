/* =========================================================
   MONOTONİ & ZORLANMA MOTORU — tek hesap yolu
   =========================================================
   Takvim, Yük Takibi, sporcu profili, uyarılar, raporlar ve PDF'ler monotoniyi buradan okur;
   aynı hafta hiçbir iki ekranda farklı görünmez. Hepsi saf işlev, sonuçlar TÜRETİLMİŞ veridir:
   Firestore'a hiçbir şey yazılmaz.

   Formül (Foster 1998, 080 → weekMono): monotoni = 7 günlük yükün ortalaması ÷ popülasyon SS'si,
   zorlanma = haftalık toplam × monotoni. Yuvarlama yalnızca ekranda (monoF2 / monoF0).

   İki kaynak kesin olarak ayrı ve birbirinin yerine geçmez:
     'plan'  planlanan      takvimdeki seansların planlanan yükü (monoPlannedDay)
     'act'   gerçekleşen    sporcuların sRPE kayıtları (monoActualDay); takım = sporcuların ortalaması
   `who` null ise takım, bir sporcu nesnesi ise o sporcu.

   Dinamik referans: takım ya da sporcu yalnız KENDİ geçmişiyle karşılaştırılır — değerlendirilen
   haftadan önceki 12 takvim haftası (içinde bulunulan hafta hariç). Pencere, en az hafta sayısı,
   %90 tamlık ve Z sınırları Atletron'un ayarlanabilir istatistik tercihleridir; doğrulanmış bir
   sakatlık ya da aşırı antrenman eşiği DEĞİLDİR. */
const MONO_CFG={
  refWeeks:12,         // referans penceresi (takvim haftası)
  minProvisional:4,    // bundan az geçerli hafta → "Yetersiz geçmiş veri"
  minActive:8,         // bundan az → "Ön referans": sayılar görünür, sınıf rengi ve uyarı yok
  minCompleteness:90,  // takım monotonisi için en az veri tamlığı (%); takım ayarı: setup.monoMinPct
  zWarn:1,zHigh:2,     // |Z| sınırları
  readinessDrop:.5,    // hazır oluşta "olumsuz değişim" (1–5 ölçeğinde puan)
};
/* Takımın kendi tamlık eşiği: App her çizimde etkin takımınkini kaydeder (clubNameNow kalıbı). */
const monoMinPctOf=setup=>{const v=Number(setup&&setup.monoMinPct);return v>=50&&v<=100?v:MONO_CFG.minCompleteness;};
let _monoMinPct=MONO_CFG.minCompleteness;
function registerMonoCfg(setup){_monoMinPct=monoMinPctOf(setup);}

const _mNum=v=>{if(v===''||v==null||typeof v==='boolean')return null;const n=Number(v);return isFinite(n)?n:null;};
const _mShift=(dk,n)=>fmt(addD(parseD(dk),n));

/* ---- Günün durumu: koçun doğruladığı bilgi --------------------------------------------
   `day.dayStatus` takvim gününün kendisinde durur (takımın ya da sporcunun günü), günle birlikte
   senkronlanır. Boş bir takvim günü tek başına dinlenme SAYILMAZ; yalnız koç doğrularsa 0'dır.
     'rest'       doğrulanmış dinlenme (güne sonradan seans eklenirse geçersizdir)
     'cancelled'  takımın o günkü seansı yapılmadı
     'absent'     sporcu o günkü antrenmana katılmadı (yalnız sporcunun günü) */
const DAY_STATUS=['rest','cancelled','absent'];
const dayStatusOf=day=>day&&DAY_STATUS.includes(day.dayStatus)?day.dayStatus:'';
const dayHasNote=day=>!!(day&&(day.dailyNotes||dayStatusOf(day)));   // seansı kalmasa da silinmeyecek gün
function setDayStatus(days,dk,st){
  const d0=(days||{})[dk]||{date:dk,sessions:[],dailyNotes:''};
  const{dayStatus:_old,...rest}=d0;
  const out={...(days||{})};
  if(st)out[dk]={...rest,dayStatus:st};
  else if(!(rest.sessions||[]).length&&!rest.dailyNotes)delete out[dk];
  else out[dk]=rest;
  return out;
}

/* ---- Planlanan yük ---------------------------------------------------------------------
   Sırayla: koçun yazdığı planlanan AU → seansın AU'su → sRPE × süre → hedef RPE × süre.
   `srpeFromManual` taşıyan sRPE/AU sporcuların verdiği puanların ortalamasıdır (230,
   srpePatchFor), yani GERÇEKLEŞEN yüktür; plana asla karışmaz. Maç, test ve hedefi seçilmemiş
   toparlanma seansının planlanmış bir yoğunluğu yoktur: yükü yazılmadıysa bilinmiyor (null). */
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
/* `guess` o seansın yaklaşık hesaptaki karşılığı: hedefi seçilmemiş öteki seanslardaki varsayılan RPE × süre
   (_mApproxPlan). Toparlanma seansında varsayılan RPE yükü şişireceği için tahmin yoktur.
   Bir günün planı: seans yoksa planlanan yük 0'dır; yükü bilinmeyen seans varsa gün bilinmez. */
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

/* ---- Gerçekleşen yük: sRPE kayıtları, tarihe göre dizinli ------------------------------
   Dizin kayıt dizisinin kendisine bağlı (WeakMap): kayıt değişmedikçe yeniden taranmaz. */
const _MSLOT=['tp','sc','game'];
function _mSlot(e,k){
  const ld=_mNum(e[k+'Load']),r=_mNum(e[k+'RPE']),d=_mNum(e[k+'Duration']);
  if(ld!=null&&ld>0)return{v:ld};
  if(r!=null&&d!=null)return{v:r*d};
  if(r!=null&&r>0)return{v:null,miss:'missing_duration'};
  if(d!=null&&d>0)return{v:null,miss:'missing_srpe'};
  return null;
}
/* Bir satır: {v, partial, miss}. Geçerli totalLoad varsa parçalar yeniden toplanmaz. */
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
const _monoIdx=new WeakMap();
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
/* Bir sporcunun bir günü: {v,st}. v===null → yük bilinmiyor (0 değildir).
   done · rest · cancelled · absent (hepsi bilinen yük) | pending · partial · missing_duration ·
   missing_srpe · not_assigned · unverified (hepsi null). Planlanan yük hiçbir durumda yerine geçmez. */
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

/* ---- Ortak bağlam: aynı veri için tek hesap, bütün ekranlara -------------------------- */
const _MNODAYS={},_MNOATHS=[];
const _monoCtxs=new WeakMap();
function monoCtx(days,athletes,tk,minPct){
  const d=days||_MNODAYS,as=Array.isArray(athletes)?athletes:_MNOATHS;
  const t=tk||fmt(today),p=minPct==null?_monoMinPct:minPct;
  let m1=_monoCtxs.get(d);if(!m1)_monoCtxs.set(d,m1=new WeakMap());
  let m2=m1.get(as);if(!m2)m1.set(as,m2=new Map());
  const k=t+'|'+p;
  if(!m2.has(k))m2.set(k,{days:d,athletes:as,tk:t,minPct:p,ath:new WeakMap(),win:new Map(),ref:new Map(),ev:new Map()});
  return m2.get(k);
}
const _mKey=(src,who,end)=>src+'|'+end;
function _mMemo(ctx,box,src,who,end,make){
  let m=ctx[box];
  if(who){let w=ctx.ath.get(who);if(!w)ctx.ath.set(who,w={});m=w[box]||(w[box]=new Map());}
  const k=_mKey(src,who,end);
  if(!m.has(k))m.set(k,make());
  return m.get(k);
}
/* Sporcunun kaydının başladığı gün: katılım tarihi yoksa bundan önceki haftalarda aranmaz. */
const _monoFirst=new WeakMap();
function monoFirstSeen(a){
  if(_monoFirst.has(a))return _monoFirst.get(a);
  let m=null;const see=k=>{if(k&&(m==null||k<m))m=k;};
  (a.srpeLog||[]).forEach(e=>see(e&&e.date));(a.wellness||[]).forEach(w=>see(w&&w.date));
  Object.entries(a.days||{}).forEach(([k,d])=>{if(((d&&d.sessions)||[]).length||dayStatusOf(d))see(k);});
  _monoFirst.set(a,m);return m;
}
/* O haftanın takım hesabına girmesi beklenen sporcu mu: kulüpte olmalı, haftanın tamamında
   kadro dışı (sakat) olmamalı. */
function monoEligible(a,start,end){
  const jd=typeof a.joinDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(a.joinDate)?a.joinDate:null;
  if(jd){if(jd>start)return false;}
  else{const f=monoFirstSeen(a);if(f&&f>end)return false;}
  return!(a.injuries||[]).some(i=>i&&i.sidelinedDate&&i.sidelinedDate<=start&&(!i.actualReturn||i.actualReturn>end));
}

/* Tamlık eşiği tutmayan haftanın YAKLAŞIK değeri (takım ya da tek sporcu); yalnız takvim ve Haftalık Monotoni
   paneli, "≈" ile gösterir.
   Grup yine sabittir: o hafta en az bir yükü kayıtlı olan ve hiçbir günü eksik olmayanlar. Kesin hesaptan tek
   farkı, ne seansı ne kaydı olan günün dinlenme varsayılmasıdır; seansı olup kaydı olmayan gün yine eksiktir.
   `monotony` alanına yazılmaz: referansa, sınıfa, uyarılara ve raporlara girmez. */
function _mApprox(per,dks){
  const grp=per.map(p=>p.w.days.map(d=>d.v==null&&d.st==='unverified'?0:d.v)).filter(v=>v.every(x=>x!=null)&&v.some(x=>x>0));
  if(!grp.length)return null;
  const days=dks.map((dk,i)=>({dk,v:grp.reduce((t,v)=>t+v[i],0)/grp.length,n:grp.length,st:'done'}));
  const w=weekMono(days.map(d=>d.v));
  return w.monotony==null?null:{days,total:w.total,mean:w.mean,sd:w.sd,monotony:w.monotony,strain:w.strain,included:grp.length};
}
/* Planın yaklaşık değeri: yükü girilmemiş müsabaka ve test, varsayılan RPE × süre sayılır. Sporcuların verdiği
   puan plana yine karışmaz. Süresi yazılmamış ya da toparlanma seansı varsa yaklaşık değer de yoktur. */
function _mApproxPlan(days){
  const ds=days.map(d=>({...d,v:d.v==null?d.guess:d.v}));
  const w=weekMono(ds.map(d=>d.v));
  return w.monotony==null?null:{days:ds,total:w.total,mean:w.mean,sd:w.sd,monotony:w.monotony,strain:w.strain};
}

/* ---- Yedi günlük pencere ----------------------------------------------------------------
   `end` pencerenin son günü. Haftalık monotoni için Pazar, kayan 7 gün için son tamamlanan gün:
   ikisi aynı işlev, ama biri ötekinin referansına girmez (referans hep aynı haftanın günüyle biter). */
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

/* ---- Dinamik referans ------------------------------------------------------------------ */
/* Bir ölçünün geçmişi: ortalama, örneklem SS'si (n−1), alt/üst sınır ve güven aşaması. */
function monoRefStat(vals){
  const n=vals.length,stage=n<MONO_CFG.minProvisional?'none':n<MONO_CFG.minActive?'prelim':n<MONO_CFG.refWeeks?'active':'full';
  if(n<MONO_CFG.minProvisional)return{n,stage,mean:null,sd:null,lo:null,hi:null,flat:false};
  const mean=vals.reduce((s,v)=>s+v,0)/n,sd=Math.sqrt(vals.reduce((s,v)=>s+(v-mean)**2,0)/(n-1));
  const flat=sd<=1e-9*Math.max(1,Math.abs(mean));
  return{n,stage,mean,sd:flat?0:sd,lo:mean-(flat?0:sd),hi:mean+(flat?0:sd),flat};
}
/* Değerlendirilen pencereden ÖNCEKİ 12 hafta; bitmemiş hafta hiç girmez. Geçersiz haftalar her
   ölçü için ayrı elenir (monotonisi hesaplanamayan haftanın yükü yük referansında kalabilir). */
function monoRef(ctx,src,who,end){return _mMemo(ctx,'ref',src,who,end,()=>{
  let e=_mShift(end,-7);while(e>=ctx.tk)e=_mShift(e,-7);
  const ws=Array.from({length:MONO_CFG.refWeeks},(_,i)=>monoWin(ctx,src,who,_mShift(e,-7*i)));
  const ok=ws.filter(w=>w.isComplete&&!(src==='plan'&&w.status==='no_load'));
  return{load:monoRefStat(ok.map(w=>w.total)),
    mono:monoRefStat(ok.filter(w=>w.monotony!=null).map(w=>w.monotony)),
    strain:monoRefStat(ok.filter(w=>w.strain!=null).map(w=>w.strain))};
});}
/* Sınıf: {key,z}. Tam hassasiyette; 1e-9 yalnız ikili kayan nokta gürültüsü içindir (Z tam 2,00). */
function monoClass(v,ref){
  if(v==null||!isFinite(v)||!ref||ref.mean==null)return{key:'none',z:null};
  if(ref.flat)return{key:'none',z:null,flat:true};
  const z=(v-ref.mean)/ref.sd;
  if(ref.stage==='prelim')return{key:'none',z,prelim:true};
  const e=1e-9,{zWarn:a,zHigh:b}=MONO_CFG;
  return{z,key:z+e<-b?'vlow':z+e<-a?'low':z+e<a?'normal':z+e<b?'high':'vhigh'};
}
const _mChg=(v,p)=>v!=null&&p!=null&&p>0?(v-p)/p*100:null;
/* Pencerenin tam değerlendirmesi: değerler, her ölçünün referansı ve sınıfı, önceki haftaya fark. */
function monoEval(ctx,src,who,end){return _mMemo(ctx,'ev',src,who,end,()=>{
  const w=monoWin(ctx,src,who,end),prev=monoWin(ctx,src,who,_mShift(end,-7)),ref=monoRef(ctx,src,who,end);
  const load=w.isComplete?w.total:null,pl=prev.isComplete?prev.total:null;
  return{...w,ref,prev,cls:{load:monoClass(load,ref.load),mono:monoClass(w.monotony,ref.mono),strain:monoClass(w.strain,ref.strain)},
    chg:{load:_mChg(load,pl),mono:_mChg(w.monotony,prev.monotony),strain:_mChg(w.strain,prev.strain)}};
});}
/* Kısa yollar: Pzt–Paz haftası (`ws` pazartesi) ve son tamamlanan 7 gün (`ref` günü itibarıyla). */
const monoWeek=(ctx,src,who,ws)=>monoEval(ctx,src,who,_mShift(ws,6));
const monoRollEnd=(ctx,ref)=>ref&&ref<ctx.tk?ref:_mShift(ctx.tk,-1);
const monoRolling=(ctx,who,ref)=>monoEval(ctx,'act',who,monoRollEnd(ctx,ref));
/* Haftanın varsayılan kaynağı: biten hafta gerçekleşen, süren ve gelecek hafta planlanan. */
const monoDefaultSrc=(ws,tk)=>_mShift(ws,6)<(tk||fmt(today))?'act':'plan';

/* Hazır oluş: son 7 günün ortalaması eksi önceki 28 günün ortalaması (sporcu başına, sonra ortalama). */
function monoReadinessChange(athletes,end){
  const c0=_mShift(end,-6),b0=_mShift(end,-34),ds=[];
  (athletes||[]).forEach(a=>{const cur=[],base=[];
    (a.wellness||[]).forEach(w=>{const v=_mNum(w.readiness);if(v==null||!w.date||w.date>end||w.date<b0)return;(w.date>=c0?cur:base).push(v);});
    if(cur.length>=2&&base.length>=4)ds.push(cur.reduce((x,y)=>x+y,0)/cur.length-base.reduce((x,y)=>x+y,0)/base.length);});
  return ds.length?ds.reduce((x,y)=>x+y,0)/ds.length:null;
}
/* Yük + monotoni + zorlanma + hazır oluşun birlikte okunması: açıklama anahtarları.
   Referans yeterli değilse sınıf 'none'dur ve hiçbir açıklama çıkmaz. */
function monoCombos(ev,rdChange){
  const up=k=>k==='high'||k==='vhigh',dn=k=>k==='low'||k==='vlow';
  const m=ev.cls.mono.key,l=ev.cls.load.key,out=[];
  if(up(m))out.push(up(l)?'monoLoad':dn(l)?'monoLow':l==='normal'?'monoOnly':'');
  else if(dn(m)&&up(l))out.push('spread');
  if(up(ev.cls.strain.key)&&rdChange!=null&&rdChange<=-MONO_CFG.readinessDrop)out.push('strainWell');
  return out.filter(Boolean);
}
