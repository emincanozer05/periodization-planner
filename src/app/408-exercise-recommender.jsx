/* =========================================================
   EGZERSİZ ÖNERİ MOTORU — testten egzersize, yazılı kurallarla
   =========================================================
   Kararı bu dosyadaki tablo verir; yapay zekâ bu dosyada YOKTUR. Aynı sporcu, aynı testler ve
   aynı kütüphane her zaman aynı öneriyi üretir ve her önerinin gerekçesi yanında durur.

     rxReadings  1. OKU      her testin son geçerli değeri, tarihi, bir öncekiyle farkı
     rxFindings  2. YORUMLA  değer + takım + ölçüm hatası → hangi kural çalıştı, neye dayanarak
     rxPick      3. SÜZ      ağrı, sakatlık, kontrendikasyon, zorluk → kapalı egzersizler
                 4. PUANLA   kalan kütüphane egzersizleri → her hareket türünden en uygunu
     rxRecommend hepsi bir arada; ekran (411) yalnız bunun döndürdüğünü çizer.

   Hiçbir şey kaydetmez ve takvime yazmaz. Eksik test varsayılmaz, `missing` listesine düşer. */

/* Elle ayarlanabilir sınırlar. `cmjMdc` dışındakiler literatürden alınmış kesin eşikler değil,
   uygulamanın çalışma varsayımlarıdır; ekran da onları böyle söyler. */
const RX_CFG={
  fresh:90,          // gün: bundan yeni test "güncel"
  stale:180,         // gün: bundan eski test karar vermez, "yeniden ölç" listesine girer
  z:-0.5,            // takım ortalamasının bu kadar altı bir bulgudur
  minPeers:5,        // takım karşılaştırması için en az bu kadar takım arkadaşı
  jumpPct:20,        // iki test arasında bundan büyük değişim önce ölçüm kontrolü ister
  cmjMdc:3.66,       // cm — ergen erkek basketbolcu, kuvvet platformu (RX_SRC.cmjRel)
  ankleMin:35,ankleHard:30,ankleDiff:5,
  asymPct:10,rsiMin:1.5,
  needs:2,perNeed:4, // en çok iki öncelik, öncelik başına en çok dört egzersiz
};

/* Kaynaklar. `k` kanıtın bu sporcu grubuna ne kadar doğrudan uyduğudur, makalenin kalitesi değil. */
const RX_SRC={
  cmjRel:{t:'CMJ reliability, male basketball players 12–18 y',doi:'10.1186/s12887-026-07523-w'},
  bbPlyo:{t:'Ramirez-Campillo 2022, plyometrics in basketball (meta-analysis)',doi:'10.1016/j.jshs.2020.12.005'},
  youthBb:{t:'Zhou 2024, plyometrics in youth basketball (meta-analysis)',doi:'10.3389/fphys.2024.1427291'},
  rsi:{t:'Ramirez-Campillo 2023, plyometrics and RSI (meta-analysis)',doi:'10.1007/s40279-023-01825-0'},
  youthRt:{t:'Lesinski 2016, resistance training in youth athletes (meta-analysis)',doi:'10.1136/bjsports-2015-095497'},
  codRt:{t:'Chaabene 2020, resistance training and change of direction (meta-analysis)',doi:'10.1007/s40279-020-01293-w'},
  uni:{t:'Unilateral vs bilateral plyometrics (meta-analysis)',doi:'10.1186/s13102-025-01113-6'},
  ankle:{t:'Medeiros 2018, stretching and ankle dorsiflexion (meta-analysis)',doi:'10.1016/j.foot.2017.09.006'},
  ankleNma:{t:'Park 2026, ankle flexibility methods (network meta-analysis)',doi:'10.1055/a-2876-9237'},
};

/* Okunan ölçümler. `lo` = düşük değer iyidir; `mv` = hareket taraması (yanında durduğu
   performans testinden önce gelir); `get` tek bir test kaydını okur. */
const rxMin=(...v)=>{const a=v.filter(x=>x!=null);return a.length?Math.min(...a):null;};
const rxScore=v=>{const n=v===''||v==null?NaN:Number(v);return Number.isFinite(n)?n:null;};
const RX_METRICS=[
  {id:'ankle',mv:1,tr:'Ayak bileği dorsifleksiyonu (kısıtlı taraf)',en:'Ankle dorsiflexion (limited side)',u:'°',
    get:t=>rxMin(cmpN(t.ankleDF?.right),cmpN(t.ankleDF?.left))},
  {id:'ankleGap',mv:1,sub:1,lo:1,tr:'Ayak bileği sağ–sol farkı',en:'Ankle side-to-side gap',u:'°',
    get:t=>{const r=cmpN(t.ankleDF?.right),l=cmpN(t.ankleDF?.left);return r!=null&&l!=null?Math.abs(r-l):null;}},
  {id:'aslr',mv:1,tr:'Aktif düz bacak kaldırma',en:'Active straight leg raise',u:'/3',
    get:t=>rxMin(rxScore(t.aslr?.right),rxScore(t.aslr?.left),rxScore(t.fms?.aslr?.right),rxScore(t.fms?.aslr?.left))},
  {id:'ohs',mv:1,tr:'Baş üstü squat',en:'Overhead squat',u:'/3',get:t=>rxMin(rxScore(t.ohs?.score),rxScore(t.fms?.deepSquat))},
  {id:'shoulder',mv:1,tr:'Omuz mobilitesi (FMS)',en:'Shoulder mobility (FMS)',u:'/3',
    get:t=>rxMin(rxScore(t.fms?.shoulderMobility?.right),rxScore(t.fms?.shoulderMobility?.left))},
  {id:'ybal',mv:1,lo:1,tr:'Y Balance sağ–sol farkı',en:'Y Balance side-to-side gap',u:' cm',
    get:t=>{const y=ybCalc(t.yBalance),d=[y.dAnt,y.dPm,y.dPl].filter(x=>x!=null);return d.length?Math.max(...d):null;}},
  {id:'asym',lo:1,tr:'Lateral sıçrama sağ–sol farkı',en:'Lateral jump side-to-side gap',u:'%',
    get:t=>asymPct(t.lateralCmj?.right,t.lateralCmj?.left,'hi')},
  {id:'rel',tr:'Göreli squat kuvveti',en:'Relative squat strength',u:' ×VA',get:(t,bw)=>strCalc(t,'backSquat',bw).rel},
  {id:'cmj',peer:1,tr:'CMJ',en:'CMJ',u:' cm',get:t=>cmpN(t.cmj)},
  {id:'rsi',tr:'Drop jump RSI',en:'Drop jump RSI',u:'',get:t=>cmpN(t.dropJump)},
  {id:'ten',lo:1,tr:'10 m sprint',en:'10 m sprint',u:' s',get:t=>sprintGates(t)[1].t},
  {id:'broad',tr:'Durarak uzun atlama',en:'Broad jump',u:' cm',get:t=>cmpN(t.horizontalJump)},
  {id:'cod',lo:1,tr:'505 yön değiştirme',en:'505 change of direction',u:' s',get:t=>cod505Calc(t).best},
];
const rxMetric=id=>RX_METRICS.find(m=>m.id===id);

/* KURAL TABLOSU. Bir satır = bir ihtiyaç:
   m      hangi ölçümler tetikler (eşikler rxTrigger'da)
   q      koçun Atletik Profil'de "Yüksek" verdiğinde bu satırı çağıran nitelikler
   want   kütüphanede aranan hareketler: [kategori, tür | null, ağırlık 1–3, yön?]
   kw     aynı türün içinde bu ihtiyaca daha doğrudan hizmet eden isimler
   ev     kanıtın doğrudanlığı: 'mid' genç sporcu/basketbol, 'low' dolaylı ya da saha uygulaması */
const RX_RULES=[
  {id:'ankle',mv:1,m:['ankle','ankleGap'],q:[],tr:'Ayak bileği hareket açıklığı',en:'Ankle range of motion',
    want:[['Mobility','Ankle',3],['Accessory','Calf',2],['Accessory','Tibialis',1]],kw:/ankle|dorsi|bilek|calf|soleus|baldır/,
    dose:['Haftada 3–5 gün, ısınmada; germe için taraf başına 2–3 × 30 sn','3–5 days a week in the warm-up; for stretches 2–3 × 30 s per side'],
    src:['ankle','ankleNma'],ev:'low',evWhy:['Çalışmalar sağlıklı yetişkinlerde; genç sporcuya dolaylı uyuyor.','Studies are in healthy adults, so they apply to youth indirectly.']},
  {id:'hinge',mv:1,m:['aslr'],q:[],tr:'Kalça–arka zincir açıklığı ve kontrolü',en:'Hip and posterior-chain range and control',
    want:[['FMS','Active Straight Leg Raise',3],['Mobility','Hip',2],['Hip Dominant','RDL',1]],kw:/leg raise|aslr|hamstring|90.?90/,
    dose:['Haftada 3–5 gün, ısınmada; 1–2 × 6–10 kontrollü tekrar','3–5 days a week in the warm-up; 1–2 × 6–10 controlled reps'],
    src:[],ev:'low',evWhy:['Tarama puanına dayalı saha uygulaması; doğrudan kaynak bağlı değil.','Field practice based on the screen score; no direct source attached.']},
  {id:'squatPattern',mv:1,m:['ohs'],q:['mobility','coordination'],tr:'Squat paterni ve hareket kalitesi',en:'Squat pattern and movement quality',
    want:[['FMS','Deep Squat',3],['Motor Control','Movement Quality',2],['Mobility','Ankle',2],['Mobility','Hip',1]],kw:/squat|goblet/,
    dose:['Haftada 3–5 gün; 2 × 6–8, yük eklemeden önce teknik','3–5 days a week; 2 × 6–8, technique before load'],
    src:[],ev:'low',evWhy:['Tarama puanına dayalı saha uygulaması; doğrudan kaynak bağlı değil.','Field practice based on the screen score; no direct source attached.']},
  {id:'shoulder',mv:1,m:['shoulder'],q:[],tr:'Omuz ve göğüs omurgası hareketliliği',en:'Shoulder and thoracic mobility',
    want:[['FMS','Shoulder Mobility',3],['Mobility','Shoulder',2],['Mobility','Spine',2],['Accessory','Scapula',1]],kw:/thorac|t[- ]?spine|torakal|shoulder|scap/,
    dose:['Haftada 3–5 gün, ısınmada; 1–2 × 6–10','3–5 days a week in the warm-up; 1–2 × 6–10'],
    src:[],ev:'low',evWhy:['Tarama puanına dayalı saha uygulaması; doğrudan kaynak bağlı değil.','Field practice based on the screen score; no direct source attached.']},
  {id:'balance',mv:1,m:['ybal'],q:['stability','landing'],tr:'Tek bacak denge ve kontrol',en:'Single-leg balance and control',
    want:[['Motor Control','Balance',3],['FMS','Single Leg Stance',2],['Motor Control','Landing Mechanics',2],['Knee Dominant','Step-down',2],['Motor Control','Joint Stability',1]],kw:/single|tek bacak|\bsl\b|balance|denge|stick/,
    dose:['Haftada 2–3 gün; taraf başına 2 × 5–8, zayıf tarafa 1 ek set','2–3 days a week; 2 × 5–8 per side, 1 extra set on the weaker side'],
    src:['bbPlyo'],ev:'low',evWhy:['Pliometriğin dengeyi geliştirdiği gösterilmiş; bu sağ–sol farkı için doğrudan kanıt sınırlı.','Plyometrics improve balance; direct evidence for this side-to-side gap is limited.']},
  {id:'unilateral',m:['asym'],q:['unilateral_strength'],tr:'Tek taraflı kuvvet ve güç',en:'Single-leg strength and power',
    want:[['Knee Dominant','Split Squat',3],['Plyometric','Hop',3],['Knee Dominant','Step-up',2],['Knee Dominant','Lunge',2],['Plyometric','Bound',2,'Lateral']],kw:/single|tek bacak|\bsl\b|bulgarian|rfess|lateral/,
    dose:['Haftada 2 gün; taraf başına 3 × 6–8, zayıf taraf önce','2 days a week; 3 × 6–8 per side, weaker side first'],
    src:['uni'],ev:'low',evWhy:['Tek taraflı çalışma tek bacak performansında üstün; farkı kapattığına dair kanıt sınırlı.','Unilateral work is superior for single-leg performance; evidence that it closes the gap is limited.']},
  {id:'strength',m:['rel'],q:['lower_body_strength'],tr:'Alt vücut maksimal kuvveti',en:'Lower-body maximal strength',
    want:[['Knee Dominant','Squat',3],['Hip Dominant','Deadlift',3],['Hip Dominant','RDL',2],['Knee Dominant','Split Squat',2],['Hip Dominant','Hip Thrust',1]],kw:/back squat|front squat|trap ?bar|goblet/,
    dose:['Haftada 2 gün; tekniği oturmuş sporcuda 3–5 × 6–8, 1TM\'nin %80–89\'u','2 days a week; with sound technique 3–5 × 6–8 at 80–89% 1RM'],
    easy:['Haftada 2 gün; 2–3 × 6–8, teknik temiz kaldıkça yük artar','2 days a week; 2–3 × 6–8, load goes up while technique stays clean'],
    src:['youthRt'],ev:'mid',evWhy:['Genç sporcularda kontrollü çalışmaların meta-analizi.','Meta-analysis of controlled studies in youth athletes.']},
  {id:'jump',m:['cmj'],q:['jumping','lower_body_power','rate_of_force_development'],tr:'Dikey sıçrama gücü',en:'Vertical jump power',
    want:[['Plyometric','Jump',3,'Vertical'],['Knee Dominant','Squat',3],['Olympic Lift',null,2],['Medicine Ball','Overhead Throw',1],['Hip Dominant','Swing',1]],kw:/box jump|squat jump|cmj|countermovement|vertical|trap ?bar/,
    dose:['Haftada 2 gün, en az 8 hafta; sıçrama 3–4 × 4–6 tam dinlenmeyle, kuvvet 3–4 × 6–8','2 days a week for at least 8 weeks; jumps 3–4 × 4–6 with full rest, strength 3–4 × 6–8'],
    easy:['Haftada 2 gün; sıçrama 2–3 × 4–5, önce sessiz ve dengeli iniş','2 days a week; jumps 2–3 × 4–5, quiet and stable landings first'],
    src:['bbPlyo','youthBb','youthRt'],ev:'mid',evWhy:['Basketbolcularda ve genç sporcularda meta-analizler.','Meta-analyses in basketball players and youth athletes.']},
  {id:'reactive',m:['rsi'],q:['reactive_strength'],tr:'Reaktif kuvvet (kısa temas)',en:'Reactive strength (short contact)',
    want:[['Plyometric','Hop',3],['Plyometric','Jump',3,'Vertical'],['Motor Control','Landing Mechanics',2],['Accessory','Calf',1]],kw:/pogo|ankle hop|hurdle|rebound|drop jump|depth|engel/,
    dose:['Haftada 2–3 gün, 7 haftadan uzun; 3–4 × 5–8 kısa temas, tam dinlenme','2–3 days a week for more than 7 weeks; 3–4 × 5–8 short contacts, full rest'],
    easy:['Haftada 2 gün; 2–3 × 5–8 alçak temas, yükseklikten düşüş yok','2 days a week; 2–3 × 5–8 low contacts, no drops from height'],
    src:['rsi'],ev:'mid',evWhy:['61 çalışmalık meta-analiz, katılımcıların çoğu 18 yaş altı; gençte etki yetişkinden küçük.','Meta-analysis of 61 studies, most participants under 18; effects are smaller in youth.']},
  {id:'accel',m:['ten','broad'],q:['acceleration','max_velocity'],tr:'İvmelenme ve yatay güç',en:'Acceleration and horizontal power',
    want:[['Multi-Directional Speed','Acceleration',3],['Plyometric','Bound',2,'Forward'],['Plyometric','Jump',2,'Forward'],['Hip Dominant','Hip Thrust',2],['Knee Dominant','Split Squat',1]],kw:/sled|kızak|accel|start|broad|horizontal|wall drill/,
    dose:['Haftada 2 gün; 4–8 × 5–20 m tam dinlenmeyle, yatay sıçrama 3 × 4–5','2 days a week; 4–8 × 5–20 m with full rest, horizontal jumps 3 × 4–5'],
    src:['youthBb','youthRt'],ev:'mid',evWhy:['Genç basketbolda sprint gelişimi var; 15–17 yaşta etki net değil.','Sprint gains exist in youth basketball; the effect at 15–17 is unclear.']},
  {id:'cod',m:['cod'],q:['change_of_direction','deceleration'],tr:'Yavaşlama ve yön değiştirme',en:'Deceleration and change of direction',
    want:[['Multi-Directional Speed','Deceleration',3],['Multi-Directional Speed','Change of Direction',3],['Knee Dominant','Split Squat',2],['Plyometric','Bound',2,'Lateral'],['Plyometric','Jump',1,'Lateral']],kw:/decel|stick|brake|cut|505|shuffle|yavaşla|lateral/,
    dose:['Haftada 2 gün; 3–5 × 2–3 tekrar/taraf tam dinlenmeyle, yanında 3 × 6–8 kuvvet','2 days a week; 3–5 × 2–3 reps per side with full rest, plus 3 × 6–8 strength'],
    src:['codRt','youthBb'],ev:'mid',evWhy:['Genç sporcularda kuvvet ve pliometriğin yön değiştirmeye etkisi meta-analizle gösterilmiş.','Meta-analyses show strength and plyometrics improve change of direction in youth.']},
];

/* ---- 1. OKU --------------------------------------------------------------- */
const rxDays=(a,b)=>Math.round((parseD(b)-parseD(a))/864e5);
function rxReadings(ath,ref){
  const tests=(ath.tests||[]).filter(t=>t&&t.date&&t.date<=ref).sort((a,b)=>a.date.localeCompare(b.date));
  const weights=phvRecords(ath).filter(r=>r.weight).sort((a,b)=>a.date.localeCompare(b.date));
  const out={};
  tests.forEach(t=>{
    const bw=weights.filter(r=>r.date<=t.date).at(-1)?.weight;
    RX_METRICS.forEach(m=>{
      const v=m.get(t,bw);
      if(v==null||!Number.isFinite(v))return;
      const s=out[m.id]||(out[m.id]=[]);
      if(s.at(-1)?.date===t.date)s.pop();
      s.push({v,date:t.date});
    });
  });
  const read={};
  Object.keys(out).forEach(id=>{
    const s=out[id],last=s.at(-1),prev=s.at(-2)||null,age=rxDays(last.date,ref);
    const delta=prev?+(last.v-prev.v).toFixed(2):null;
    /* Puanlı taramalarda (0–3) ve farklarda yüzde değişim anlamsızdır. */
    const pct=prev&&prev.v&&!rxMetric(id).mv&&id!=='asym'?Math.abs(delta/prev.v)*100:0;
    read[id]={id,v:last.v,date:last.date,age,prev,delta,
      state:age>RX_CFG.stale?'old':age>RX_CFG.fresh?'aging':'fresh',doubt:pct>RX_CFG.jumpPct};
  });
  return read;
}
/* Takım: sporcunun KENDİSİ HARİÇ, hâlâ geçerli son değerler. z > 0 her zaman "daha iyi". */
function rxTeam(ath,athletes,ref){
  const vals={};
  (athletes||[]).filter(a=>a&&a.id!==ath.id).forEach(a=>{
    const r=rxReadings(a,ref);
    Object.values(r).forEach(x=>{if(x.state!=='old')(vals[x.id]||(vals[x.id]=[])).push(x.v);});
  });
  return vals;
}
function rxZ(id,v,team){
  const p=team[id]||[];
  if(p.length<RX_CFG.minPeers)return null;
  const mean=p.reduce((a,b)=>a+b,0)/p.length;
  const sd=Math.sqrt(p.reduce((s,x)=>s+(x-mean)**2,0)/(p.length-1));
  if(!(sd>1e-8))return null;
  return+((v-mean)/sd*(rxMetric(id).lo?-1:1)).toFixed(2);
}

/* ---- 2. YORUMLA ------------------------------------------------------------
   Bir ölçüm tetiklediyse {sev 0–3, why}, tetiklemediyse null. */
const rxNum=v=>Number(v).toLocaleString(REPORT_LANG==='tr'?'tr-TR':'en-US',{maximumFractionDigits:2});
const rxVal=(id,v)=>{const m=rxMetric(id);return m.u==='%'&&REPORT_LANG==='tr'?'%'+rxNum(v):rxNum(v)+(m.u===' ×VA'?L(' ×VA',' ×BW'):m.u);};
function rxTrigger(r,team){
  const id=r.id,v=r.v,c=RX_CFG,hit=(sev,tr,en)=>({sev:Math.min(3,sev),why:L(tr,en)});
  const lim=x=>rxVal(id,x);
  if(id==='ankle')return v<c.ankleMin?hit(v<c.ankleHard?3:2,`eşik ${lim(c.ankleMin)}`,`cut-off ${lim(c.ankleMin)}`):null;
  if(id==='ankleGap')return v>=c.ankleDiff?hit(1.5,`eşik ${lim(c.ankleDiff)}`,`cut-off ${lim(c.ankleDiff)}`):null;
  if(['aslr','ohs','shoulder'].includes(id))return v<=1?hit(v<1?3:2.5,'2 ve üstü beklenir','2 or more expected'):null;
  if(id==='ybal')return v>=DI_YB_DIFF?hit(v>=2*DI_YB_DIFF?2.5:1.5,`eşik ${lim(DI_YB_DIFF)}`,`cut-off ${lim(DI_YB_DIFF)}`):null;
  if(id==='asym')return v>=c.asymPct?hit(v>=1.5*c.asymPct?2.5:1.5,`eşik ${lim(c.asymPct)}`,`cut-off ${lim(c.asymPct)}`):null;
  if(id==='rsi'&&v<c.rsiMin)return hit(2.5,`eşik ${lim(c.rsiMin)}`,`cut-off ${lim(c.rsiMin)}`);
  const z=rxZ(id,v,team);
  if(z!=null&&z<=c.z)return hit(-z*1.25,`takım ortalamasının ${rxNum(-z)} standart sapma gerisinde`,`${rxNum(-z)} SD behind the team average`);
  if(id==='cmj'&&r.delta!=null&&-r.delta>c.cmjMdc)
    return hit(2,`önceki testten ${rxNum(-r.delta)} cm düşük; ölçüm hatası sınırı ${rxNum(c.cmjMdc)} cm`,`${rxNum(-r.delta)} cm below the previous test; measurement error is ${rxNum(c.cmjMdc)} cm`);
  return null;
}
/* Bir önceki teste göre ne oldu: yalnız CMJ'nin kaynaklı bir ölçüm hatası var, ötekilerde
   fark söylenir ama "gelişti" hükmü verilmez. */
function rxChange(r){
  if(r.delta==null)return null;
  const m=rxMetric(r.id),good=m.lo?r.delta<0:r.delta>0;
  const base=(r.delta>0?'+':'−')+rxNum(Math.abs(r.delta));
  if(r.delta===0)return{tone:'',text:L('değişmedi','unchanged')};
  if(r.id==='cmj'){
    const real=Math.abs(r.delta)>RX_CFG.cmjMdc;
    return{tone:real?(good?'good':'low'):'',text:base+' cm · '+(real?(good?L('gerçek artış','real gain'):L('gerçek düşüş','real drop')):L('ölçüm hatası içinde','within measurement error'))};
  }
  return{tone:'',text:base+' · '+(good?L('iyi yönde','better'):L('kötü yönde','worse'))};
}
function rxFindings(ath,read,team){
  const high=atpRead(ath).qualities||{},phv=phvCompute(ath);
  const list=RX_RULES.map(rule=>{
    const hits=rule.m.map(id=>read[id]).filter(r=>r&&r.state!=='old')
      .map(r=>({r,t:rxTrigger(r,team)})).filter(x=>x.t).sort((a,b)=>b.t.sev-a.t.sev);
    const coach=rule.q.some(q=>high[q]&&high[q].priority==='high');
    if(!hits.length&&!coach)return null;
    const lead=hits[0]||null;
    let conf=lead?3:1;const doubts=[];
    if(lead){
      if(lead.r.state==='aging'){conf--;doubts.push(L(`Test ${lead.r.age} günlük.`,`The test is ${lead.r.age} days old.`));}
      if(lead.r.doubt){conf--;doubts.push(L('Önceki teste göre değişim çok büyük; önce ölçümü tekrarla.','The change since the previous test is very large; repeat the measurement first.'));}
      if(!rule.mv&&phv.ok&&phv.status.id==='pre'){conf--;doubts.push(L('Büyüme atağından önce; takımın gerisinde olması antrenmandan çok olgunlaşma farkı olabilir.','Before the growth spurt; being behind the team may reflect maturation more than training.'));}
      if(rule.ev==='low')conf--;
    }else doubts.push(L('Test bulgusu yok; koç bu niteliğe Yüksek öncelik verdiği için burada.','No test finding; listed because the coach set this quality to High.'));
    return{rule,coach,conf:Math.max(1,conf),doubts,
      evidence:hits.map(({r,t})=>({id:r.id,label:L(rxMetric(r.id).tr,rxMetric(r.id).en),value:rxVal(r.id,r.v),date:r.date,why:t.why,change:rxChange(r)})),
      rank:(lead?lead.t.sev:0)+(coach?2:0)-(lead&&lead.r.doubt?1:0)};
  }).filter(Boolean).sort((a,b)=>b.rank-a.rank||RX_RULES.indexOf(a.rule)-RX_RULES.indexOf(b.rule));
  return list;
}
/* En çok iki öncelik; hareket bulgusu ile performans bulgusu birlikte varsa biri ondan biri
   bundan — ısınmada yapılan iş ana setin yerini yemez. */
function rxChoose(list){
  const first=list[0];
  if(!first)return[];
  const other=list.find(f=>!!f.rule.mv!==!!first.rule.mv);
  return[first,other||list[1]].filter(Boolean).slice(0,RX_CFG.needs);
}

/* ---- 3. SÜZ ---------------------------------------------------------------- */
/* Kütüphane kategorisi → PAIN_RULES'un hareket paterni. exPatternOf'un kapsamadığı raflar
   (yön, motor kontrol, aksesuar) da burada karşılığını bulur ki ağrı süzgecinden kaçmasın. */
const RX_PATTERN={'Knee Dominant':['Squat'],'Hip Dominant':['Hinge'],'Upper Body Push':['Push'],'Upper Body Pull':['Pull'],'Core':['Core / Brace'],
  'Carry':['Carry'],'Olympic Lift':['Hinge','Squat'],'Plyometric':['Jump / Plyo'],'Multi-Directional Speed':['Sprint / Locomotion'],'Medicine Ball':['Rotation'],
  'Full Body':['Squat','Hinge'],'Mobility':['Mobility']};
const RX_TYPE_PATTERN={'Split Squat':['Lunge / Unilateral'],'Lunge':['Lunge / Unilateral'],'Step-up':['Lunge / Unilateral'],'Step-down':['Lunge / Unilateral'],
  'Landing Mechanics':['Jump / Plyo'],'Deep Squat':['Squat'],'Inline Lunge':['Lunge / Unilateral']};
/* Desenle anlatılamayan raflarda çalışılan bölgenin kendisi ağrıyorsa hareket yine kapanır. */
const RX_TYPE_REGION={'Ankle':'ankle','Calf':'ankle','Tibialis':'ankle','Hip':'hip','Hip Isolation':'hip','Adductor':'hip','Abductor':'hip','Knee Extension':'knee','Knee Flexion':'hamstring',
  'Shoulder':'shoulder','Shoulder Mobility':'shoulder','Scapula':'shoulder','Rotator Cuff':'shoulder','Spine':'back','Active Straight Leg Raise':'hamstring','Wrist':'wrist','Neck':'neck'};
const RX_VAGUE=/^(active|slider|tempo|stabili\w*|warm ?up|mobility|core|test|deneme|exercise|egzersiz)$|\btest\b|^y[- ]?balance$|^fun based/i;
const RX_HARD=/depth jump|drop jump|weighted jump|derinlik|\bmax(imal)?\b/i;

function rxLibrary(exercises){
  const seen=new Set(),rows=[],skip={untyped:0,vague:0,dup:0};
  (exercises||[]).forEach(e=>{
    if(!e)return;
    const name=String(e.name||'').trim(),key=diExName(name);
    if(key.length<3||RX_VAGUE.test(name)){skip.vague++;return;}
    const cat=mvLibCat(e)||([e.type,e.exPattern].includes('Multi Directional Speed')?'Multi-Directional Speed':'');
    const type=cat?mvLibType(e,cat):'';
    if(!cat||(!type&&cat!=='Olympic Lift')){skip.untyped++;return;}
    if(seen.has(key)){skip.dup++;return;}
    seen.add(key);
    const pats=new Set([...(RX_PATTERN[cat]||[]),...(RX_TYPE_PATTERN[type]||[])]);
    if(e.movePattern)pats.add(e.movePattern);
    rows.push({e,name,key,cat,type,dir:mvLibDir(e,cat,type),pats:[...pats],
      level:DIFFICULTIES.indexOf(e.difficulty)+1,contra:exContraOf(e)});
  });
  return{rows,skip};
}
/* Bugün kapalı olanlar. Ağrı DI_PAIN_BLOCK'ta, koçun kalıcı kısıtında ya da derecesi
   yazılmamışsa kapatır; daha hafif ağrı yalnız uyarıdır. Bölgesi okunamayan etkin sakatlık
   hiçbir şeyi sessizce açık bırakmaz: `unknown` olarak ekrana çıkar ve öneri durur. */
function rxLimits(ath,ref,read){
  const regions=new Map(),mild=[];
  const close=(id,why)=>{if(!regions.has(id))regions.set(id,why);};
  diPain(ath,ref).regions.forEach(r=>{
    const name=ctLabelIn(r.region,REPORT_LANG==='tr');
    if(r.standing)close(r.region,L(`${name}: koç kısıtı`,`${name}: coach restriction`));
    else if(r.severity_0_5==null||r.severity_0_5>=DI_PAIN_BLOCK)close(r.region,L(`${name}: ağrı bildirimi`,`${name}: pain report`));
    else mild.push(name);
  });
  const inj=diInjury(ath,ref),unknown=[];
  inj.active.forEach(i=>{
    const txt=' '+[i.region,i.type,i.diagnosis].filter(Boolean).join(' ').toLowerCase()+' ';
    const tags=CONSTRAINT_TAGS.filter(t=>t.kw.some(k=>txt.includes(k)));
    if(!tags.length)unknown.push(i.region||i.type||L('bölge yazılmamış','no region given'));
    tags.forEach(t=>{const name=ctLabelIn(t.id,REPORT_LANG==='tr');close(t.id,L(`${name}: etkin sakatlık`,`${name}: active injury`));});
  });
  const phv=phvCompute(ath);
  const ok=id=>read[id]&&read[id].state!=='old';
  const screened=ok('ohs')||ok('ankle');
  const hardWhy=!screened?L('güncel hareket taraması yok','no recent movement screen')
    :(ok('ohs')&&read.ohs.v<=1)||(ok('ankle')&&read.ankle.v<RX_CFG.ankleHard)?L('hareket taraması düşük','low movement screen')
    :phv.ok&&phv.status.id==='pre'?L('büyüme atağından önce','before the growth spurt'):'';
  return{regions,mild,unknown,hardWhy,restrictions:diRestrictions({injury:inj},null),circa:phv.ok&&phv.status.id==='circa'};
}
function rxBlocked(x,lim){
  for(const[id,why]of lim.regions){
    if(x.contra.includes(id)||RX_TYPE_REGION[x.type]===id||((PAIN_RULES[id]||{}).hit||[]).some(p=>x.pats.includes(p)))return why;
  }
  for(const r of lim.restrictions){
    const h=diRestrictionHits(x.name,r);
    if(h.length)return L(`sakatlık kısıtı: ${h.join(', ')}`,`injury restriction: ${h.join(', ')}`);
  }
  if(lim.hardWhy&&(x.level===3||RX_HARD.test(x.name)))return L(`ileri düzey — ${lim.hardWhy}`,`advanced — ${lim.hardWhy}`);
  return'';
}

/* ---- 4. PUANLA --------------------------------------------------------------
   Hareket türü 10/20/30 puan, yön +3, isimdeki doğrudan karşılık +3, seviye bilgisi +1.
   Son 28 günde 1–5 kez yapılmışsa +2 (tanıdık), 6 ve üstünde −4 (değişiklik zamanı).
   Artıların toplamı (9) bir tür basamağından (10) küçüktür: önce hareket türü karar verir. Her türden bir egzersiz seçilir; eşitlikte alfabetik sıra. */
function rxUsage(ath,ref){
  const n={};
  atpSessions(ath,fmt(addD(parseD(ref),-28)),ref).forEach(s=>{
    new Set(s.rows.map(r=>diExName(r.name))).forEach(k=>{n[k]=(n[k]||0)+1;});});
  return n;
}
function rxPick(rule,lib,lim,usage,taken){
  const cand=[],blocked=[];
  lib.forEach(x=>{
    const w=rule.want.filter(([c,t])=>c===x.cat&&(t==null||t===x.type)).sort((a,b)=>b[2]-a[2])[0];
    if(!w||taken.has(x.key))return;
    const no=rxBlocked(x,lim);
    if(no){blocked.push({name:x.name,why:no});return;}
    const why=[mvTermOr(x.cat,x.type)||mvCatLabel(x.cat)];
    let score=w[2]*10;
    if(w[3]&&x.dir===w[3]){score+=3;why.push(L('yönü uygun','right direction'));}
    if(rule.kw.test(x.name.toLowerCase())){score+=3;why.push(L('ihtiyaca doğrudan','targets the need'));}
    if(x.level)score+=1;
    const u=usage[x.key]||0;
    if(u>=6){score-=4;why.push(L(`28 günde ${u} kez yapıldı`,`done ${u} times in 28 days`));}
    else if(u){score+=2;why.push(L(`tanıdık, 28 günde ${u} kez`,`familiar, ${u}× in 28 days`));}
    cand.push({e:x.e,name:x.name,key:x.key,score,main:w[2]===3,slot:x.cat+'|'+(w[1]==null?'':x.type),why});
  });
  cand.sort((a,b)=>b.score-a.score||a.key.localeCompare(b.key));
  const slots=new Set(),picks=[];
  cand.forEach(c=>{if(picks.length<RX_CFG.perNeed&&!slots.has(c.slot)){slots.add(c.slot);picks.push(c);}});
  picks.forEach(p=>taken.add(p.key));
  /* `indirect`: asıl hareketlerin hiçbiri seçilemedi (kapalı ya da kütüphanede yok). Kalanlar
     dolaylıdır ve tablodaki doz onlar için yazılmamıştır; ekran dozu göstermez. */
  return{picks,blocked,indirect:picks.length>0&&!picks.some(p=>p.main),pool:cand.length,
    gaps:rule.want.filter(([c,t,w])=>w>=2&&!lib.some(x=>x.cat===c&&(t==null||t===x.type))).map(([c,t])=>mvCatLabel(c)+(t?' · '+mvTermOr(c,t):''))};
}
function rxRecommend(ath,athletes,exercises,ref){
  const read=rxReadings(ath,ref),team=rxTeam(ath,athletes,ref);
  const all=rxFindings(ath,read,team),chosen=rxChoose(all);
  const lim=rxLimits(ath,ref,read),{rows,skip}=rxLibrary(exercises);
  const usage=rxUsage(ath,ref),taken=new Set();
  const stop=lim.unknown.length>0;
  const needs=chosen.map(f=>({...f,dose:L(...((lim.hardWhy&&f.rule.easy)||f.rule.dose)),
    ...(stop?{picks:[],blocked:[],indirect:false,pool:0,gaps:[]}:rxPick(f.rule,rows,lim,usage,taken))}));
  const mains=RX_METRICS.filter(m=>!m.sub),name=m=>L(m.tr,m.en);
  return{needs,stop,limits:lim,skip,usable:rows.length,
    later:all.filter(f=>!chosen.includes(f)).map(f=>L(f.rule.tr,f.rule.en)),
    missing:mains.filter(m=>!read[m.id]).map(name),
    old:mains.filter(m=>read[m.id]&&read[m.id].state==='old').map(m=>({label:name(m),date:read[m.id].date})),
    tested:Object.keys(read).length};
}
