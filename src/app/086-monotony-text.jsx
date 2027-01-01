/* ---- Monotoni: ekran dili (085'in sayılarının yazısı, rengi ve ölçeği) -------------------
   Renkler uygulamanın yerleşik bölge renkleri. Hepsi "kendi geçmişine göre uzaklık" anlatır;
   sakatlık ya da aşırı antrenman riski bildirmez. */
const MONO_ZONES={
  vlow:{c:'#3b82f6',p:'#2563eb',tr:'Çok Düşük',en:'Very low'},
  low:{c:'#38bdf8',p:'#0284c7',tr:'Düşük',en:'Low'},
  normal:{c:'#2dd4a7',p:'#16a34a',tr:'Normal',en:'Normal'},
  high:{c:'#f59e0b',p:'#d97706',tr:'Yüksek',en:'High'},
  vhigh:{c:'#f43f5e',p:'#dc2626',tr:'Çok Yüksek',en:'Very high'},
};
const monoLoc=()=>REPORT_LANG==='tr'?'tr-TR':'en-US';
const monoFmt=(v,d)=>v==null||!isFinite(v)?'—':Number(v).toLocaleString(monoLoc(),{minimumFractionDigits:d,maximumFractionDigits:d});
const monoF2=v=>monoFmt(v,2);
const monoF0=v=>monoFmt(v,0);
const monoPct1=v=>v==null||!isFinite(v)?'—':REPORT_LANG==='tr'?`%${monoFmt(Math.abs(v),1)}`:`${monoFmt(Math.abs(v),1)}%`;
const monoChgTxt=v=>v==null?'':`${v>=0?'↑':'↓'} ${monoPct1(v)}`;
const monoZTxt=z=>z==null?'—':(z>=0?'+':'−')+monoF2(Math.abs(z));
const monoRange=r=>r&&r.lo!=null?`${monoF2(Math.max(0,r.lo))}–${monoF2(r.hi)}`:'—';
const monoRange0=r=>r&&r.lo!=null?`${monoF0(Math.max(0,r.lo))}–${monoF0(r.hi)}`:'—';
/* Bir sınıfın etiketi ve rengi: {t,c,dot,p} (p = beyaz kâğıtta okunan ton). `cls` = monoClass sonucu, `ref` = o ölçünün referansı. */
function monoZoneOf(cls,ref){
  const z=cls&&MONO_ZONES[cls.key];
  if(z)return{t:L(z.tr,z.en),c:z.c,dot:z.c,p:z.p};
  const t=cls&&cls.flat?L('Referans değişkenliği bulunmuyor','No variability in the reference')
    :cls&&cls.prelim?L('Ön referans','Preliminary reference')
    :ref&&ref.stage==='none'?L('Yetersiz geçmiş veri','Not enough history'):'—';
  return{t,c:'var(--dim)',dot:'#646464',p:'#646464'};
}
function monoStatusText(st){
  return st==='ongoing'?L('Hafta devam ediyor','Week in progress')
    :st==='pending'?L('Hafta başlamadı','Week has not started')
    :st==='incomplete'?L('Eksik veri','Missing data')
    :st==='insufficient_data'?L('Veri tamlığı yetersiz','Not enough complete data')
    :st==='no_load'?L('Yük yok','No load')
    :st==='no_variability'?L('Günlük yük değişkenliği bulunmuyor.','There is no variability in the daily loads.'):'';
}
/* Ekrandaki monotoni: kesin değer, yoksa "≈" ile yaklaşık olan (085 → approx). Takvim ve Haftalık Monotoni paneli. */
const monoShown=w=>w.monotony!=null?w.monotony:w.approx?w.approx.monotony:null;
const monoShownTxt=w=>monoShown(w)==null?'—':(w.monotony==null?'≈ ':'')+monoF2(monoShown(w));
/* Yaklaşık değerin neye dayandığı, tek cümle. */
function monoApproxTxt(w){
  return w.src==='plan'?L('Planlanan yükü girilmemiş müsabaka ya da test RPE 7 × süre sayıldı.','A match or test with no planned load was taken as RPE 7 × minutes.')
    :w.eligible==null?L('Seansı ve kaydı olmayan günler dinlenme sayıldı.','Days with no session and no record were taken as rest.')
    :L(`${w.eligible} sporcunun ${w.approx.included} tanesinin kaydı yeterli; değer onlardan. Seansı ve kaydı olmayan günler dinlenme sayıldı.`,`${w.approx.included} of ${w.eligible} athletes have enough records; the value comes from them. Days with no session and no record were taken as rest.`);
}
/* Hafta kutucuğunun altındaki kısa söz: değer varsa sınıfı, yoksa neden olmadığı. */
function monoShort(w){
  if(w.monotony!=null){const z=MONO_ZONES[w.cls.mono.key];return z?L(z.tr,z.en):'';}
  if(w.approx&&w.src==='plan')return L('Yaklaşık','Approximate');
  if(w.approx)return L(`${w.approx.included}/${w.eligible} sporcu`,`${w.approx.included}/${w.eligible} athletes`);
  const st=w.status;
  return st==='ongoing'?L('Sürüyor','In progress'):st==='pending'?L('Başlamadı','Not started'):st==='no_load'?L('Yük yok','No load')
    :st==='no_variability'?L('Günler eşit','Equal days'):w.src==='plan'?L('Plan eksik','Plan missing'):L('Kayıt eksik','Records missing');
}
/* Kartın tek satırlık sonucu: değer varsa dinamik sınıfı, yoksa neden olmadığı. */
function monoVerdict(ev,metric){
  const k=metric||'mono',v=k==='mono'?ev.monotony:k==='strain'?ev.strain:ev.isComplete?ev.total:null;
  if(v==null)return{t:monoStatusText(ev.status)||'—',c:'var(--dim)',dot:'#646464',p:'#646464'};
  return monoZoneOf(ev.cls[k],ev.ref[k]);
}
const monoRefTxt=r=>r.stage==='none'?L(`Referans ${r.n}/${MONO_CFG.refWeeks} hafta · yetersiz`,`Reference ${r.n}/${MONO_CFG.refWeeks} weeks · not enough`)
  :L(`Referans ${r.n}/${MONO_CFG.refWeeks} hafta`,`Reference ${r.n}/${MONO_CFG.refWeeks} weeks`);
const monoSrcTxt=src=>src==='plan'?L('Planlanan','Planned'):L('Gerçekleşen','Actual');
function monoDayText(st){
  return st==='done'||st==='plan'?L('Kayıtlı yük','Recorded load'):st==='rest'?L('Doğrulanmış dinlenme','Confirmed rest')
    :st==='cancelled'?L('Antrenman iptal','Training cancelled'):st==='absent'?L('Katılmadı','Did not take part')
    :st==='pending'?L('Bekleniyor','Pending'):st==='partial'?L('Kısmi kayıt','Partial record')
    :st==='missing_duration'?L('Süre eksik','Duration missing'):st==='missing_srpe'?L('sRPE eksik','sRPE missing')
    :st==='not_assigned'?L('Seansa atanmamış, doğrulanmadı','Not assigned to the session, unconfirmed')
    :st==='no_target'?L('Planlanan yük girilmemiş','No planned load entered')
    :st==='empty'?L('Planlı seans yok','No session planned'):L('Kayıt yok, dinlenme doğrulanmadı','No record, rest not confirmed');
}
function monoComboText(k){
  return k==='monoLoad'?L('Haftalık yük ve monotoni birlikte yükselmiş. Günlük yük dağılımını ve toparlanma fırsatlarını inceleyin.','Weekly load and monotony have risen together. Review how the daily load is spread and where recovery fits in.')
    :k==='monoOnly'?L('Günlük yük değişkenliği alışılmış düzeyin altında.','Day-to-day load variability is below its usual level.')
    :k==='monoLow'?L('Düşük ve birbirine benzer günlük yükler mevcut.','The daily loads are low and similar to one another.')
    :k==='spread'?L('Haftalık yük belirli günlerde yoğunlaşmış olabilir.','The weekly load may be concentrated on certain days.')
    :k==='strainWell'?L('Zorlanma artışıyla birlikte toparlanma göstergelerinde olumsuz değişim gözlenmektedir.','Alongside the rise in strain, the recovery markers have changed for the worse.'):'';
}
/* Ölçeğin dinamik bantları: ortalama ± SS ve ± 2 SS. Referans yetersizse tek nötr bant.
   Ölçek referansın çevresinde açılır ve değer dışarıda kalıyorsa ona doğru genişler; ibre
   hiçbir zaman şeridin dışında kalmaz. Sıfırın altına inen sınır (ort < 2 SS) çizilmez. */
function monoScale(v,ref){
  const live=ref&&ref.mean!=null&&!ref.flat&&(ref.stage==='active'||ref.stage==='full');
  if(!live){
    const max=Math.max(2.5,Math.ceil((v||0)*1.15*2)/2);
    return{live:false,min:0,max,bands:[{from:0,to:max,c:'#646464',k:'none'}],ticks:[0,max/2,max]};
  }
  const{mean,sd}=ref,p=[-2,-1,1,2].map(k=>mean+k*sd);
  const min=Math.max(0,Math.min(mean-3.2*sd,v!=null?v-.4*sd:Infinity)),max=Math.max(mean+3.2*sd,v!=null?v+.4*sd:0);
  const at=[min,...p.map(x=>Math.max(min,x)),max],ks=['vlow','low','normal','high','vhigh'];
  return{live:true,min,max,ticks:p.filter(x=>x>min),
    bands:ks.map((k,i)=>({k,from:at[i],to:at[i+1],c:MONO_ZONES[k].c,tr:MONO_ZONES[k].tr,en:MONO_ZONES[k].en})).filter(b=>b.to-b.from>1e-9)};
}
const MONO_METHOD=()=>L('Monotoni (Foster 1998) = 7 günlük yükün ortalaması ÷ günlük yüklerin standart sapması. Zorlanma = haftalık toplam yük × monotoni.\nReferans, önceki 12 tamamlanmış haftanın kendi ortalaması ± standart sapmasıdır (en az 8 geçerli hafta). Bu sınırlar Atletron\'un ayarlanabilir istatistik tercihleridir, doğrulanmış bir sakatlık eşiği değildir; geçmişte yüksek seyreden monotoni ideal olduğu anlamına gelmez.',
  'Monotony (Foster 1998) = mean of the 7 daily loads ÷ their standard deviation. Strain = weekly total load × monotony.\nThe reference is the squad\'s or athlete\'s own mean ± SD over the previous 12 completed weeks (at least 8 valid). These limits are Atletron\'s adjustable statistical preferences, not validated injury thresholds; a history of high monotony does not make it ideal.');
/* Segmented monotony scale with a marker at the value — same visual language as AcwrBar. The
   segments are the reference's own bands (monoScale), so they differ per squad and athlete. */
function MonoBar({value,refr}){
  const sc=monoScale(value,refr),pc=v=>Math.max(0,Math.min(100,(v-sc.min)/(sc.max-sc.min)*100));
  const pos=Math.max(2,Math.min(98,pc(value||0)));
  const on=value!=null?sc.bands.find((b,i)=>value<b.to||i===sc.bands.length-1):null;
  return(<div className="acwr-bar mn-bar">
    <div className="ab-track">
      {sc.bands.map(b=><span key={b.k} className="ab-seg" style={{flexGrow:(b.to-b.from)/(sc.max-sc.min)*100,background:b.c,opacity:!sc.live?.45:on&&on.k===b.k?1:.5}}/>)}
      {value!=null&&<span className="ab-marker" style={{left:`${pos}%`,borderColor:on?on.c:'#646464'}}/>}
    </div>
    <div className="ab-ticks">{sc.ticks.map((t,i)=>{const p=pc(t);const tx=p<=0?'0':p>=97?'-100%':'-50%';return<span key={i} style={{left:`${p}%`,transform:`translateX(${tx})`}}>{t===0?'0':monoF2(t)}</span>;})}</div>
    {sc.live&&<div className="mn-bar-lg">{sc.bands.map(b=><span key={b.k} style={{color:on&&on.k===b.k?b.c:undefined}}><i style={{background:b.c}}/>{L(b.tr,b.en)}</span>)}</div>}
  </div>);
}
/* [Planlanan] [Gerçekleşen] — gösterilen yükün kaynağı. Yalnız görünümü değiştirir. */
function MonoSrcToggle({src,onPick}){
  return(<div className="lb-seg mono-src" role="group" aria-label={L('Yük kaynağı','Load source')}>
    {['plan','act'].map(k=><button key={k} type="button" className={src===k?'on':''} aria-pressed={src===k} onClick={()=>onPick(k)}>{monoSrcTxt(k)}</button>)}
  </div>);
}
