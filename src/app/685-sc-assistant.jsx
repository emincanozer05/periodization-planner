/* =========================================================
   S&C ASİSTANI — koçun kişisel asistanı

   İki işi var:
     1) GÜNLÜK RAPOR. Siteye girildiğinde açılır: sezonun evresi, maça kaç gün kaldığı,
        bugünün ve yarının seansları, son 7 günün yükü, ACWR, haftanın monotonisi,
        check-in'ler, hazır oluşu düşük / ağrı bildiren / sakat sporcular.
     2) PROGRAM UYGUNLUĞU. Takvime yazılan bir günün programını, o günün takvimdeki
        yerine göre değerlendirir: maça yakınlık (MD-1, MD+1…), günün yükü olağan
        günlerin kaçı, programla birlikte ACWR, haftanın monotonisi, üst üste zor
        günler, aynı bölgeye 48 saat dolmadan kuvvet, taper haftası, sakat sporcunun
        seansa atanması. 0–100 bir uygunluk puanı ve gerekçeleri.

   SAYILARI KOD HESAPLAR. Yukarıdaki her sayı ve her uyarı bu dosyadaki saf işlevlerden
   gelir (asDailyReport, asEvaluateDay — assistant-test.js sınar). Yapay zekâ yalnızca
   bu hazır gerçekleri koçun diliyle yorumlar ve öneri yazar; sayı uyduramaz, yeniden
   hesaplamaz. Yapay zekâya ulaşılamazsa rapor ve puan yine eksiksiz görünür.

   GİZLİLİK. Yapay zekâya sporcu ADI gitmez: her sporcu [A3] gibi bir koddur, kod yanıt
   geldikten sonra tarayıcıda ada çevrilir. Giden şey takvimdeki seans adları ve süreleri,
   yük sayıları ve kodlanmış sporcu durumlarıdır.

   MALİYET. Yapay zekâ sunucudaki Gemini anahtarıyla (geminiProxy, 660) çağrılır: koçtan
   anahtar istenmez, ücretsiz kotayla çalışır. Günlük yorum gün başına takım başına bir
   kez üretilir ve cihazda saklanır (veri değişince "güncelle" önerilir); program
   değerlendirmesinin yapay zekâ yorumu yalnızca koç isteyince çağrılır.

   AÇMA / KAPAMA. Ayar paylaşılan çalışma alanında değil, kişinin KENDİ hesabında durur:
   users/{uid}/prefs/assistant (kurallar: yalnızca sahibi okur/yazar). Açmak için koç
   CoachOS hesabıyla yeniden doğrulanır (şifre ya da Google); kapatmak tek tıktır.
   Ayar hesaba bağlı olduğu için her cihazda aynıdır.
   ========================================================= */

const AS_LS='coachos_asst_';
const AS_KEY_RE=/^\d{4}-\d{2}-\d{2}$/;
const asNum=v=>{if(v===''||v==null||typeof v==='object')return null;const n=parseFloat(String(v).replace(',','.'));return isFinite(n)?n:null;};
const asMean=a=>a.length?a.reduce((s,x)=>s+x,0)/a.length:null;
const asMedian=a=>{if(!a.length)return null;const b=[...a].sort((x,y)=>x-y);const m=b.length>>1;return b.length%2?b[m]:(b[m-1]+b[m])/2;};
const asShift=(dk,n)=>fmt(addD(parseD(dk),n));
const asR1=v=>v==null?null:Math.round(v*10)/10;
const asR2=v=>v==null?null:Math.round(v*100)/100;

/* ---- Bir seansın planlanan yoğunluğu ve yükü -------------------------------------
   Takvimdeki seansın sRPE / AU kutuları çoğunlukla seanstan SONRA, sporcuların
   bildirimiyle dolar; planlanan bir seansta boştur. Planlanan yük bu yüzden sırayla:
     AU yazılmışsa o · seansın RPE'si yazılmışsa RPE × süre · egzersizlerin RPE'lerinin
     ortalaması × süre · hiçbiri yoksa seans türünün tipik RPE'si × süre (TAHMİNİ).
   Hangisinin kullanıldığı (`src`) sonuçla birlikte taşınır: ekran tahmini olanı söyler. */
const AS_TYPE_RPE={match:8,strength:6.5,speed:6,endurance:7,practice:6,recovery:3};
function asSesIntensity(s){
  const r=asNum(s&&s.sRPE);
  if(r!=null&&r>0&&r<=10)return{v:r,src:'rpe'};
  const ex=[];
  ((s&&s.blocks)||[]).forEach(b=>((b&&b.exercises)||[]).forEach(e=>{
    const v=asNum(e&&e.rpe);if(v!=null&&v>0&&v<=10)ex.push(v);}));
  if(ex.length)return{v:asR1(asMean(ex)),src:'ex'};
  const k=sesKind(s);
  if(k==='match')return{v:8,src:'est'};
  if(k==='test')return{v:5,src:'est'};
  return{v:AS_TYPE_RPE[sessionType(s)]||6,src:'est'};
}
function asSesVolume(s){
  let ex=0,sets=0;
  ((s&&s.blocks)||[]).forEach(b=>((b&&b.exercises)||[]).forEach(e=>{
    if(!String((e&&e.name)||'').trim())return;ex++;
    const v=asNum(e.sets);if(v!=null&&v>0)sets+=v;}));
  return{ex,sets};
}
function asSesLoad(s){
  const dur=Math.max(0,asNum(s&&s.duration)||0);
  const it=asSesIntensity(s);
  const au=asNum(s&&s.au);
  if(au!=null&&au>0)return{au,dur,rpe:it.v,src:'au'};
  return{au:Math.round(it.v*dur),dur,rpe:it.v,src:it.src};
}
const asDaySessions=(days,dk)=>((days&&days[dk]&&days[dk].sessions)||[]).filter(Boolean);
/* Günlük yük, aynı hesap içinde bir kez: bir değerlendirme aynı günü onlarca kez okur. */
function asLoader(days){
  const c=new Map();
  const f=dk=>{if(c.has(dk))return c.get(dk);const v=asDaySessions(days,dk).reduce((t,s)=>t+asSesLoad(s).au,0);c.set(dk,v);return v;};
  f.first=()=>{let m=null;Object.keys(days||{}).forEach(k=>{if(AS_KEY_RE.test(k)&&f(k)>0&&(m==null||k<m))m=k;});return m;};
  return f;
}
/* Bir günün en zor seansının yoğunluğu — "zor gün" sorusu bununla sorulur. Maç da sayılır. */
function asDayHardness(days,dk){
  return asDaySessions(days,dk).reduce((m,s)=>{const l=asSesLoad(s);return l.dur>0?Math.max(m,l.rpe):m;},0);
}

/* ---- Takvimin iskeleti: maçlar ve sezon evresi -------------------------------- */
function asMatches(team){
  const m=new Map();
  (((team&&team.setup)||{}).competitions||[]).forEach(c=>{
    if(c&&AS_KEY_RE.test(c.date||''))m.set(c.date,{date:c.date,name:String(c.name||'').trim()});});
  Object.entries((team&&team.days)||{}).forEach(([k,d])=>{
    if(!AS_KEY_RE.test(k))return;
    ((d&&d.sessions)||[]).forEach(s=>{
      if(sesKind(s)!=='match')return;
      const line=sesKindLine(s);const cur=m.get(k);
      m.set(k,{date:k,name:line||(cur&&cur.name)||String((s&&s.name)||'').trim()});
    });
  });
  return[...m.values()].sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0);
}
/* Günün maça göre yeri: MD (maç günü), MD-n (maçtan n gün önce, en fazla 7), MD+n (maçtan
   n gün sonra, en fazla 2). İkisi birden geçerliyse (iki maç arası) yakın olan yazılır,
   eşitse sonraki maç: hazırlık, toparlanmadan önce gelir. */
function asMdOf(matches,dk){
  const next=matches.find(x=>x.date>=dk)||null;
  let prev=null;for(const x of matches){if(x.date<dk)prev=x;else break;}
  const toNext=next?diffD(dk,next.date):null;
  const fromPrev=prev?diffD(prev.date,dk):null;
  let md=null,mdN=null;
  if(toNext===0){md='MD';mdN=0;}
  else{
    const pre=toNext!=null&&toNext<=7?toNext:null;
    const post=fromPrev!=null&&fromPrev<=2?fromPrev:null;
    if(pre!=null&&(post==null||pre<=post)){md='MD-'+pre;mdN=-pre;}
    else if(post!=null){md='MD+'+post;mdN=post;}
  }
  return{md,mdN,next,toNext,prev,fromPrev};
}
const AS_PHASE={gp:['Genel Hazırlık','General Preparation'],sp:['Özel Hazırlık','Specific Preparation'],
  comp:['Müsabaka Dönemi','Competition Phase'],trans:['Geçiş Dönemi','Transition']};
function asPhaseAt(team,dk){
  const setup=(team&&team.setup)||{};
  let periods=[],weeks=[];
  try{periods=getPeriods({competitions:[],...setup});}catch(e){periods=[];}
  try{weeks=periods.length?buildWeeks({competitions:[],...setup},periods,(team&&team.weekOverrides)||{}):[];}catch(e){weeks=[];}
  const p=periods.find(x=>x&&dk>=x.start&&dk<=x.end)||null;
  const wk=fmt(sow(parseD(dk)));
  const w=weeks.find(x=>x.week===wk)||null;
  const nm=p?(AS_PHASE[p.id]?L(AS_PHASE[p.id][0],AS_PHASE[p.id][1]):String(p.name||'')):null;
  return{id:p?p.id:null,name:nm,
    week:w?{volume:w.volume,intensity:w.intensity,focus:w.focus||'',taper:!!w.taper}:null};
}

/* ---- Yük istatistikleri, bir güne göre ----------------------------------------
   acute = o gün dahil son 7 günün toplamı; chronic = son 28 günün haftalık ortalaması
   (toplam ÷ 4); ACWR yalnızca takvimde en az 21 günlük geçmiş varken. Monotoni o günün
   haftasının (Pzt–Paz) yüklerinden, en az 4 yüklü gün varken (weekMono, 080). `typical`
   önceki 28 günün yüklü günlerinin ortancası: "olağan bir gün" bu. */
function asLoadStats(days,dk,loader){
  const f=loader||asLoader(days);
  const sum=(a,b)=>{let t=0;for(let i=a;i<=b;i++)t+=f(asShift(dk,i));return t;};
  const acute=sum(-6,0),prev7=sum(-13,-7),c28=sum(-27,0);
  const first=f.first();
  const span=first&&first<=dk?diffD(first,dk)+1:0;
  const acwr=(span>=21&&c28>0)?acute/(c28/4):null;
  const ws=fmt(sow(parseD(dk)));
  const week=[];for(let i=0;i<7;i++){const k=asShift(ws,i);week.push({date:k,load:f(k)});}
  const busy=week.filter(x=>x.load>0).length;
  const mono=busy>=4?weekMono(week).monotony:null;
  const prior=[];for(let i=-28;i<=-1;i++){const v=f(asShift(dk,i));if(v>0)prior.push(v);}
  const typical=prior.length>=4?asMedian(prior):null;
  return{day:f(dk),acute,prev7,change:prev7>0?(acute-prev7)/prev7:null,chronic:c28/4,acwr,mono,week,typical,span};
}

/* ---- Sporcuların bugünkü durumu ------------------------------------------------ */
function asActiveInjuries(a,dk){
  return((a&&a.injuries)||[]).filter(i=>i&&i.sidelinedDate&&i.sidelinedDate<=dk&&(!i.actualReturn||i.actualReturn>dk));
}
function asSquadState(athletes,dk){
  const out={total:(athletes||[]).length,n:0,avg:null,low:[],pain:[],injured:[]};
  const rs=[];
  (athletes||[]).forEach(a=>{
    if(!a)return;
    let d=null;try{d=wvDay(a,dk);}catch(e){d=null;}
    if(d){
      out.n++;
      if(d.readiness!=null){rs.push(d.readiness);if(d.readiness<=2)out.low.push({id:a.id,v:asR1(d.readiness)});}
      if(d.pain&&d.pain.max>=2)out.pain.push({id:a.id,where:(d.pain.list||[]).slice(0,2).map(p=>p.region).filter(Boolean).join(', ')});
    }
    const inj=asActiveInjuries(a,dk);
    if(inj.length){const i=inj[0];out.injured.push({id:a.id,where:String(i.location||i.area||i.diagnosis||'').trim()});}
  });
  out.avg=rs.length?asR1(asMean(rs)):null;
  return out;
}
/* Bir seansa kimin katıldığı: seçili sporcular; liste boşsa takımın hepsi. */
function asParticipants(s,athletes){
  const ids=Array.isArray(s&&s.athletes)?s.athletes.map(x=>typeof x==='object'&&x?x.id:x).filter(Boolean):[];
  return ids.length?(athletes||[]).filter(a=>a&&ids.includes(a.id)):(athletes||[]).filter(Boolean);
}

/* ---- PROGRAM UYGUNLUĞU ---------------------------------------------------------
   Bir günün S&C programını (maç ve test dışındaki seanslar) takvimdeki yerine göre
   değerlendirir. Her bulgu bir düzey taşır:
     high  -25 puan · watch -10 puan · good / info puan değiştirmez.
   Puan 100'den düşülerek bulunur (en az 5). ≥80 uygun, 60–79 dikkatle uygun, <60 gözden
   geçir. Bulgular ekranda düzeyine göre sıralanır; puan gerekçesiz gösterilmez. */
const AS_PEN={high:25,watch:10,good:0,info:0};
const AS_LV_ORDER={high:0,watch:1,good:2,info:3};
function asVerdict(score){
  if(score>=80)return{id:'ok',label:L('Uygun','Good fit'),tone:'good'};
  if(score>=60)return{id:'care',label:L('Dikkatle uygun','Fits with care'),tone:'watch'};
  return{id:'review',label:L('Gözden geçir','Review it'),tone:'high'};
}
function asSesBrief(s){
  const l=asSesLoad(s),v=asSesVolume(s);
  return{name:String((s&&s.name)||'').trim()||L('Adsız seans','Untitled session'),kind:sesKind(s)||'sc',type:sessionType(s),
    region:sesRegion(s)||'',duration:l.dur,rpe:l.rpe,rpeSrc:l.src,au:l.au,ex:v.ex,sets:v.sets};
}
function asEvaluateDay(team,dk,opts){
  const o=opts||{};
  const days=(team&&team.days)||{};
  const athletes=((team&&team.athletes)||[]).filter(Boolean);
  const todayKey=o.todayKey||fmt(today);
  const all=asDaySessions(days,dk);
  const targets=all.filter(s=>{const k=sesKind(s);return k!=='match'&&k!=='test';});
  const f=asLoader(days);
  const matches=asMatches(team);
  const mdx=asMdOf(matches,dk);
  const phase=asPhaseAt(team,dk);
  const loads=asLoadStats(days,dk,f);
  const base={date:dk,md:mdx.md,mdN:mdx.mdN,next:mdx.next,toNext:mdx.toNext,phase,loads,
    sessions:all.map(asSesBrief)};
  if(!targets.length)return{...base,status:'empty',score:null,verdict:null,checks:[]};

  const checks=[];
  const add=(level,id,title,detail)=>checks.push({level,id,title,detail:detail||''});
  const tl=targets.map(s=>({s,l:asSesLoad(s),b:asSesBrief(s)}));
  const tLoad=tl.reduce((t,x)=>t+x.l.au,0);
  const tMaxRpe=tl.reduce((m,x)=>x.l.dur>0?Math.max(m,x.l.rpe):m,0);
  const tDur=tl.reduce((t,x)=>t+x.l.dur,0);
  const heavyStr=tl.some(x=>x.b.type==='strength'&&x.l.dur>30&&x.l.rpe>=6);
  const isRecovery=tl.every(x=>x.b.type==='recovery'||x.l.rpe<=4);
  const typ=loads.typical;
  const nm=tl.map(x=>x.b.name).join(', ');

  /* 1) Maça yakınlık */
  if(mdx.mdN===0){
    if(heavyStr||tMaxRpe>=6||tDur>45)add('high','md0',L('Maç günü ağır yüklenme','Heavy work on match day'),
      L('Maç günü yalnızca kısa bir aktivasyon (≤30 dk, düşük RPE) önerilir; bu program maç öncesi yorgunluk bırakabilir.',
        'Only a short activation (≤30 min, low RPE) suits match day; this program may leave the squad fatigued before the game.'));
    else add('good','md0',L('Maç günü aktivasyonu uygun','Match-day activation fits'),
      L('Kısa ve hafif: maç öncesi uyarılma için doğru doz.','Short and light: the right dose to prime before the game.'));
  }else if(mdx.mdN===1){
    if(!isRecovery&&(tMaxRpe>=6||heavyStr))add('high','md+1',L('Maç ertesi yüksek yoğunluk','High intensity the day after a match'),
      L('MD+1 toparlanma günü: düşük yoğunluklu hareket, mobilite ve oynamayanlar için telafi işi daha uygun.',
        'MD+1 is a recovery day: low-intensity movement, mobility, and top-up work for those who did not play fit better.'));
    else add('good','md+1',L('Maç ertesi toparlanmaya uygun','Fits the post-match recovery day'),
      L('Yoğunluk düşük; maçın yükünden toparlanmayı destekler.','Intensity is low; it supports recovery from the game.'));
  }else if(mdx.mdN===2&&tMaxRpe>=7){
    add('watch','md+2',L('Maçtan 2 gün sonra yüksek yoğunluk','High intensity two days after a match'),
      L('Maçı oynayanlarda toparlanma henüz tamamlanmamış olabilir; yoğunluğu oynama süresine göre ayarla.',
        'Players who played may not have recovered yet; scale intensity to minutes played.'));
  }
  if(mdx.mdN===-1){
    if(tMaxRpe>=7||heavyStr||(typ&&tLoad>typ*0.8))add('high','md-1',L('Maç arifesinde fazla yük','Too much load on the eve of a match'),
      L('MD-1 kısa ve keskin olmalı: hız/çabukluk, düşük hacim, RPE ≤5. Ağır kuvveti MD-3/MD-4\'e al.',
        'MD-1 should be short and sharp: speed/quickness, low volume, RPE ≤5. Move heavy strength to MD-3/MD-4.'));
    else add('good','md-1',L('Maç arifesine uygun doz','Right dose for the eve of a match'),
      L('Hacim ve yoğunluk maç öncesi tazeliği korur.','Volume and intensity keep the squad fresh for the game.'));
  }else if(mdx.mdN===-2){
    if(tMaxRpe>=8||(typ&&tLoad>typ*1.3))add('watch','md-2',L('Maça 2 gün kala yüksek yük','High load two days out'),
      L('MD-2\'de yoğunluk korunabilir ama hacmi düşür; tam toparlanma için 48 saat kalıyor.',
        'Intensity can stay at MD-2 but trim the volume; there are only 48 hours to recover.'));
  }else if(mdx.mdN!=null&&mdx.mdN<=-3&&mdx.mdN>=-4&&(heavyStr||tMaxRpe>=7)){
    add('good','md-34',L('Yüksek yoğunluk için doğru pencere','The right window for high intensity'),
      L(`Maça ${-mdx.mdN} gün var: ağır kuvvet ve yüksek yoğunluk için haftanın en uygun günü.`,
        `${-mdx.mdN} days to the match: the best day of the week for heavy strength and high intensity.`));
  }

  /* 2) Günün yükü, olağan bir güne göre */
  const dayLoad=loads.day;
  if(typ&&dayLoad>0){
    const r=dayLoad/typ;
    if(r>1.6)add('high','dayload',L(`Gün yükü olağanın ${asR1(r)} katı`,`Day load is ${asR1(r)}× a typical day`),
      L(`Bu gün ~${Math.round(dayLoad)} AU; son 4 haftanın olağan günü ~${Math.round(typ)} AU. Ani sıçramalar sakatlık riskini artırır.`,
        `~${Math.round(dayLoad)} AU this day against a typical ~${Math.round(typ)} AU over the last 4 weeks. Sudden spikes raise injury risk.`));
    else if(r>1.3)add('watch','dayload',L(`Gün yükü olağanın ${asR1(r)} katı`,`Day load is ${asR1(r)}× a typical day`),
      L(`~${Math.round(dayLoad)} AU, olağan ~${Math.round(typ)} AU. Bilinçli bir yüklenme günü değilse hacmi azalt.`,
        `~${Math.round(dayLoad)} AU against a typical ~${Math.round(typ)} AU. Trim the volume unless this is a deliberate overload day.`));
    else add('good','dayload',L('Gün yükü olağan aralıkta','Day load in the usual range'),
      L(`~${Math.round(dayLoad)} AU (olağan ~${Math.round(typ)} AU).`,`~${Math.round(dayLoad)} AU (typical ~${Math.round(typ)} AU).`));
  }

  /* 3) ACWR, bu programla birlikte */
  if(loads.acwr!=null){
    const a=asR2(loads.acwr);
    if(a>1.5)add('high','acwr',L(`ACWR ${a}: ani yük artışı`,`ACWR ${a}: a sharp load spike`),
      L('Son 7 günün yükü son 4 haftanın ortalamasının çok üstünde (>1,5). Haftanın kalanını hafiflet ya da bu seansın hacmini düşür.',
        'The last 7 days sit well above the 4-week average (>1.5). Lighten the rest of the week or cut this session\'s volume.'));
    else if(a>1.3)add('watch','acwr',L(`ACWR ${a}: sınırda`,`ACWR ${a}: borderline`),
      L('1,3–1,5 arası: dikkatli bölge. Hacmi kontrollü artır.','Between 1.3 and 1.5: the caution zone. Increase volume in small steps.'));
    else if(a<0.8)add('info','acwr',L(`ACWR ${a}: yük düşük`,`ACWR ${a}: load is low`),
      L('Yük son haftaların altında; uzun sürerse kapasite düşebilir.','Load is under recent weeks; if it lasts, capacity may drop.'));
    else add('good','acwr',L(`ACWR ${a}: güvenli bölge`,`ACWR ${a}: safe zone`),
      L('Yük artışı 0,8–1,3 aralığında.','The load progression is within 0.8–1.3.'));
  }else add('info','acwr',L('ACWR hesaplanamadı','ACWR not available'),
    L('Takvimde en az 3 haftalık yük geçmişi olunca hesaplanır.','It is calculated once the calendar holds at least 3 weeks of load.'));

  /* 4) Haftanın monotonisi */
  if(loads.mono!=null&&loads.mono>2)add('watch','mono',L(`Hafta tekdüze (monotoni ${asR2(loads.mono)})`,`A monotonous week (monotony ${asR2(loads.mono)})`),
    L('Günlerin yükü birbirine çok yakın. Zor ve hafif günleri belirgin ayır.','Daily loads are too similar. Separate hard and easy days clearly.'));

  /* 5) Üst üste zor günler */
  const hPrev=asDayHardness(days,asShift(dk,-1)),hNext=asDayHardness(days,asShift(dk,1)),hPrev2=asDayHardness(days,asShift(dk,-2));
  if(tMaxRpe>=7){
    if(hPrev>=7&&hPrev2>=7)add('watch','hard3',L('Üst üste 3 zor gün','Three hard days in a row'),
      L('Önceki iki gün de yüksek yoğunluklu. Arada hafif bir gün toparlanmayı korur.','The two days before are also high intensity. An easy day in between protects recovery.'));
    else if(hPrev>=7||hNext>=7)add('watch','hard2',L('Zor gün, zor günün yanında','A hard day next to another hard day'),
      L(`${hPrev>=7?L('Önceki','The previous'):L('Sonraki','The next')} gün de yüksek yoğunluklu (RPE ≥7). Zor-hafif sırası daha iyi toparlatır.`,
        `The ${hPrev>=7?'previous':'next'} day is also high intensity (RPE ≥7). A hard–easy pattern recovers better.`));
  }

  /* 6) Aynı bölgeye 48 saat dolmadan kuvvet */
  const regs=new Set(tl.filter(x=>x.b.type==='strength').map(x=>x.b.region).filter(Boolean));
  if(regs.size){
    const prevRegs=new Set(asDaySessions(days,asShift(dk,-1)).filter(s=>sessionType(s)==='strength').map(s=>sesRegion(s)).filter(Boolean));
    const full=r=>/^Full/.test(r);
    const clash=[...regs].find(r=>r!=='Corrective'&&[...prevRegs].some(p=>p!=='Corrective'&&(p===r||full(p)||full(r))));
    if(clash)add('watch','region48',L('Aynı bölgeye 48 saat dolmadan kuvvet','Same region trained within 48 hours'),
      L('Dün de aynı bölgeye kuvvet çalışılmış. Bölgeyi değiştir ya da yükü hafiflet.','The same region was trained for strength yesterday. Switch the region or lighten the load.'));
  }

  /* 7) Sezon evresi */
  if(phase.week&&phase.week.taper&&typ&&dayLoad>typ)add('watch','taper',L('Taper haftasında yüksek hacim','High volume in a taper week'),
    L('Plan bu haftayı yüklenme azaltma (taper) haftası olarak görüyor; hacmi düşür, yoğunluğu koru.','The plan marks this as a taper week; cut volume and keep intensity.'));
  if(phase.id==='trans'&&tMaxRpe>=7)add('watch','trans',L('Geçiş döneminde yüksek yoğunluk','High intensity in the transition phase'),
    L('Geçiş dönemi aktif dinlenme içindir.','The transition phase is for active rest.'));

  /* 8) Sporcular (bugün ve yarın için: hazır oluş verisi yalnızca o kadar taze) */
  const parts=new Map();tl.forEach(x=>asParticipants(x.s,athletes).forEach(a=>parts.set(a.id,a)));
  const injured=[...parts.values()].filter(a=>asActiveInjuries(a,dk).length);
  if(injured.length)add('high','injured',L(`${injured.length} sakat sporcu programa atanmış`,`${injured.length} injured athlete(s) assigned`),
    L('Kadro dışı kaydı açık sporcular bu seansta görünüyor. Bireysel/rehabilitasyon programına al.',
      'Athletes with an open time-loss injury are on this session. Move them to an individual / rehab program.'));
  if(injured.length)checks[checks.length-1].athletes=injured.map(a=>a.id);
  if(dk===todayKey||dk===asShift(todayKey,1)){
    const sq=asSquadState([...parts.values()],todayKey);
    const lowIds=[...new Set([...sq.low.map(x=>x.id),...sq.pain.map(x=>x.id)])].filter(id=>!injured.some(a=>a.id===id));
    if(lowIds.length){
      add('watch','ready',L(`${lowIds.length} sporcunun hazır oluşu düşük / ağrı bildirdi`,`${lowIds.length} athlete(s) with low readiness / pain`),
        L('Bugünkü check-in\'e göre bu sporcular için yükü bireyselleştir.','Individualize the load for these athletes based on today\'s check-in.'));
      checks[checks.length-1].athletes=lowIds;
    }
  }

  /* 9) Veri eksikleri — puanı düşürmez, güveni söyler */
  if(tl.some(x=>!x.l.dur))add('info','nodur',L('Süre girilmemiş seans var','A session has no duration'),
    L('Süre olmadan yük hesaplanamaz; değerlendirme eksik kalır.','Without a duration its load cannot be computed, so the check is partial.'));
  if(tl.some(x=>x.l.src==='est'&&x.l.dur>0))add('info','estrpe',L('Yoğunluk tahmini','Intensity is estimated'),
    L('Seansta RPE yazılmamış; yük, seans türünün tipik RPE\'siyle tahmin edildi. Egzersizlere RPE yazarsan değerlendirme kesinleşir.',
      'No RPE is written on the session, so its load is estimated from a typical RPE for its type. Writing RPE on the exercises makes it exact.'));

  const pen=checks.reduce((t,c)=>t+(AS_PEN[c.level]||0),0);
  const score=Math.max(5,Math.min(100,100-pen));
  checks.sort((a,b)=>AS_LV_ORDER[a.level]-AS_LV_ORDER[b.level]);
  return{...base,status:'ok',score,verdict:asVerdict(score),checks,target:{names:nm,load:tLoad,maxRpe:tMaxRpe,duration:tDur}};
}

/* ---- GÜNLÜK RAPOR -------------------------------------------------------------- */
function asDailyReport(team,dk){
  const days=(team&&team.days)||{};
  const athletes=((team&&team.athletes)||[]).filter(Boolean);
  const f=asLoader(days);
  const matches=asMatches(team);
  const mdx=asMdOf(matches,dk);
  const phase=asPhaseAt(team,dk);
  const loads=asLoadStats(days,dk,f);
  const todayS=asDaySessions(days,dk).map(asSesBrief);
  const tomorrowS=asDaySessions(days,asShift(dk,1)).map(asSesBrief);
  const squad=asSquadState(athletes,dk);
  let risks=[];try{risks=getAthleteRisks({athletes},dk)||[];}catch(e){risks=[];}
  const fit=asEvaluateDay(team,dk,{todayKey:dk});
  const fitTomorrow=asEvaluateDay(team,asShift(dk,1),{todayKey:dk});

  const items=[];
  const add=(level,id,text,extra)=>items.push({level,id,text,...(extra||{})});
  if(squad.injured.length)add('high','injured',L(`${squad.injured.length} sporcu sakatlık nedeniyle kadro dışı`,`${squad.injured.length} athlete(s) out injured`),{athletes:squad.injured.map(x=>x.id)});
  const hiRisk=risks.filter(r=>r.severity==='high');
  if(hiRisk.length)add('high','risk',L(`${hiRisk.length} sporcuda yüksek yük uyarısı (ACWR / monotoni)`,`${hiRisk.length} athlete(s) with a high load warning (ACWR / monotony)`),{athletes:hiRisk.map(r=>r.athleteId)});
  if(squad.pain.length)add('high','pain',L(`${squad.pain.length} sporcu orta/şiddetli ağrı bildirdi`,`${squad.pain.length} athlete(s) reported moderate/severe pain`),{athletes:squad.pain.map(x=>x.id)});
  if(squad.low.length)add('watch','low',L(`${squad.low.length} sporcunun hazır oluşu düşük (≤2/5)`,`${squad.low.length} athlete(s) with low readiness (≤2/5)`),{athletes:squad.low.map(x=>x.id)});
  const midRisk=risks.filter(r=>r.severity!=='high');
  if(midRisk.length)add('watch','risk2',L(`${midRisk.length} sporcuda yük takibi önerisi`,`${midRisk.length} athlete(s) to watch on load`),{athletes:midRisk.map(r=>r.athleteId)});
  if(fit.status==='ok'&&fit.checks.some(c=>c.level==='high'))add('high','fit',L(`Bugünün programı gözden geçirilmeli (uygunluk ${fit.score})`,`Today's program needs a review (fit ${fit.score})`),{goEval:dk});
  else if(fit.status==='ok'&&fit.score<80)add('watch','fit',L(`Bugünün programı dikkatle uygun (uygunluk ${fit.score})`,`Today's program fits with care (fit ${fit.score})`),{goEval:dk});
  if(fitTomorrow.status==='ok'&&fitTomorrow.score<60)add('watch','fitT',L(`Yarının programı gözden geçirilmeli (uygunluk ${fitTomorrow.score})`,`Tomorrow's program needs a review (fit ${fitTomorrow.score})`),{goEval:asShift(dk,1)});
  if(loads.acwr!=null&&loads.acwr>1.5)add('high','acwr',L(`Takım ACWR ${asR2(loads.acwr)}: ani yük artışı`,`Team ACWR ${asR2(loads.acwr)}: a sharp load spike`));
  else if(loads.acwr!=null&&loads.acwr>1.3)add('watch','acwr',L(`Takım ACWR ${asR2(loads.acwr)}: sınırda`,`Team ACWR ${asR2(loads.acwr)}: borderline`));
  if(squad.total>0&&squad.n<squad.total*0.5)add('info','checkin',L(`Check-in: ${squad.n}/${squad.total} sporcu doldurdu`,`Check-in: ${squad.n}/${squad.total} athletes responded`));
  if(!todayS.length)add('info','empty',mdx.md==='MD+1'?L('Bugün takvimde seans yok — maç ertesi dinlenme günü.','Nothing on the calendar today — the rest day after the match.')
    :L('Bugün takvimde seans yok.','Nothing on the calendar today.'));
  if(mdx.toNext!=null&&mdx.toNext>0&&mdx.toNext<=2)add('info','match',L(`Maça ${mdx.toNext} gün: hacmi düşük tut, tazeliği koru.`,`${mdx.toNext} day(s) to the match: keep volume low, protect freshness.`));
  if(!items.some(x=>x.level==='high'||x.level==='watch'))add('good','clear',L('Kritik bir uyarı yok — plan yolunda.','No critical flags — the plan is on track.'));
  items.sort((a,b)=>AS_LV_ORDER[a.level]-AS_LV_ORDER[b.level]);
  return{date:dk,md:mdx.md,mdN:mdx.mdN,next:mdx.next,toNext:mdx.toNext,prev:mdx.prev,phase,loads,
    today:todayS,tomorrow:tomorrowS,squad,risks,fit,fitTomorrow,items};
}

/* ---- Yapay zekâya giden gerçekler (sporcular kodlu) --------------------------- */
function asCodebook(athletes){
  const byId=new Map(),byCode=new Map();
  (athletes||[]).filter(Boolean).forEach((a,i)=>{const c=`A${i+1}`;byId.set(a.id,c);byCode.set(c,String(a.name||'').trim()||c);});
  return{code:id=>byId.has(id)?`[${byId.get(id)}]`:null,
    name:c=>byCode.get(c)||null,
    restore:txt=>String(txt||'').replace(/\[A(\d{1,4})\]/g,(m,n)=>byCode.get('A'+n)||m)
      .replace(/\bA(\d{1,4})\b/g,(m,n)=>byCode.get('A'+n)||m)};
}
const asSesFact=s=>({name:s.name,kind:s.kind,type:s.type,region:s.region||undefined,minutes:s.duration,
  rpe:s.rpe,rpe_source:s.rpeSrc==='est'?'estimated':s.rpeSrc==='ex'?'exercise RPEs':s.rpeSrc==='au'?'logged AU':'planned RPE',
  load_au:s.au,exercises:s.ex||undefined,sets:s.sets||undefined});
function asDailyFacts(r,cb){
  const ids=a=>(a||[]).map(cb.code).filter(Boolean);
  return{date:r.date,weekday:dnL((parseD(r.date).getDay()+6)%7),
    season_phase:r.phase.name,week_plan:r.phase.week,
    match_day:r.md,next_match:r.next?{date:r.next.date,in_days:r.toNext,name:r.next.name||undefined}:null,
    today:r.today.map(asSesFact),tomorrow:r.tomorrow.map(asSesFact),
    load:{last7_au:Math.round(r.loads.acute),prev7_au:Math.round(r.loads.prev7),change_pct:r.loads.change==null?null:Math.round(r.loads.change*100),
      acwr:asR2(r.loads.acwr),week_monotony:asR2(r.loads.mono)},
    squad:{checkins:`${r.squad.n}/${r.squad.total}`,avg_readiness_1to5:r.squad.avg,
      low_readiness:ids(r.squad.low.map(x=>x.id)),
      pain:r.squad.pain.map(x=>({athlete:cb.code(x.id),where:x.where||undefined})),
      injured_out:r.squad.injured.map(x=>({athlete:cb.code(x.id),where:x.where||undefined}))},
    load_alerts:(r.risks||[]).map(x=>({athlete:cb.code(x.athleteId),reason:x.metric,value:asR2(x.value),severity:x.severity})),
    today_program_fit:r.fit.status==='ok'?{score:r.fit.score,verdict:r.fit.verdict.label,findings:r.fit.checks.filter(c=>c.level!=='info').map(c=>`${c.level}: ${c.title}`)}:null,
    flags:r.items.map(x=>`${x.level}: ${x.text}`)};
}
function asEvalFacts(ev,team,cb){
  const days=(team&&team.days)||{};
  const around=[];
  for(let i=-2;i<=2;i++){if(!i)continue;const k=asShift(ev.date,i);
    around.push({day_offset:i,date:k,sessions:asDaySessions(days,k).map(s=>{const b=asSesBrief(s);return`${b.name} (${b.kind==='sc'?b.type:b.kind}, ${b.duration} min, RPE ${b.rpe})`;})});}
  return{date:ev.date,weekday:dnL((parseD(ev.date).getDay()+6)%7),match_day:ev.md,
    next_match:ev.next?{date:ev.next.date,in_days:ev.toNext}:null,season_phase:ev.phase.name,week_plan:ev.phase.week,
    program:asDaySessions(days,ev.date).map(s=>{const b=asSesBrief(s);
      const exs=[];((s.blocks)||[]).forEach(bl=>((bl&&bl.exercises)||[]).forEach(e=>{const n=String((e&&e.name)||'').trim();
        if(n&&exs.length<24)exs.push([n,e.sets&&`${e.sets}x${e.reps||''}`,e.rpe&&`RPE ${e.rpe}`,e.load].filter(Boolean).join(' '));}));
      return{...asSesFact(b),exercise_list:exs.length?exs:undefined};}),
    neighbouring_days:around,
    load:{day_au:Math.round(ev.loads.day),typical_day_au:ev.loads.typical==null?null:Math.round(ev.loads.typical),
      acute7_au:Math.round(ev.loads.acute),chronic_weekly_au:Math.round(ev.loads.chronic),acwr:asR2(ev.loads.acwr),week_monotony:asR2(ev.loads.mono)},
    fit_score:ev.score,verdict:ev.verdict&&ev.verdict.label,
    findings:ev.checks.map(c=>({level:c.level,title:c.title,detail:c.detail,athletes:(c.athletes||[]).map(cb.code).filter(Boolean)}))};
}
const asLangName=()=>L('Türkçe','English');
function asSystemDaily(){
  return`You are the personal assistant of a strength & conditioning coach, inside the CoachOS app. You receive a JSON of facts the app computed for TODAY. Write the coach's daily briefing:
- one short opening line on the state of the team,
- then 3 to 5 bullet points: what matters today and exactly what to do about it,
- end with one line starting with "${L('Bugünün odağı:','Today\'s focus:')}".
Rules: use ONLY the facts given; never invent numbers, names, sessions or results, and never recompute the numbers. If something important is missing, say so in a few words. Athletes appear as codes like [A3]: keep these codes exactly as written, never guess who they are. Do not diagnose and do not predict injuries. At most 150 words. Write in ${asLangName()}. Plain markdown only (bullets and **bold**), no headings, no tables.`;
}
function asSystemEval(){
  return`You are the personal assistant of a strength & conditioning coach, inside the CoachOS app. The coach has written a training program for one day of the calendar. You receive the app's facts: where the day sits relative to matches (MD-1 = day before a match, MD+1 = day after), the season phase, the program, the neighbouring days, the loads, and the app's own fit score with its findings.
Write:
- one sentence on how well this program fits that day of the calendar, consistent with the app's score,
- 2 to 4 bullet points of concrete adjustments (volume, intensity, exercise choice, moving the session to another day), each tied to a finding or a fact,
- if the program already fits well, say what makes it fit and keep adjustments optional.
Rules: use ONLY the facts given; never invent numbers or change the score. Athletes appear as codes like [A3]: keep them exactly as written. Do not diagnose. At most 170 words. Write in ${asLangName()}. Plain markdown only (bullets and **bold**), no headings, no tables.`;
}

/* ---- Yapay zekâ çağrısı -----------------------------------------------------------
   Koçun Yapay Zekâ ayarı Claude'u kendi anahtarıyla seçmişse o; yoksa sunucudaki Gemini
   (anahtar istemez, ücretsiz kotayla). */
function asAiEngine(ai){
  const p=aiProviderOf(ai),key=aiKeyOf(ai);
  if(p==='anthropic'&&key&&key!==AI_SERVER_KEY){const id=aiModelOf(ai);
    const m=(AIC_PROVIDERS.anthropic.models||[]).find(x=>x.id===id);return{p:'anthropic',key,model:id,label:'Claude '+((m&&m.label)||id)};}
  const id=p==='gemini'?aiModelOf(ai):GEMINI_SEED_MODELS[0].id;
  const m=GEMINI_SEED_MODELS.find(x=>x.id===id);
  return{p:'gemini',key:AI_SERVER_KEY,model:id,label:(m&&m.label)||id};
}
async function asAsk(ai,system,facts){
  const e=asAiEngine(ai);
  const msgs=[{role:'user',content:'FACTS (JSON):\n'+JSON.stringify(facts)}];
  if(e.p==='anthropic')return askCoach(e.key,e.model,system,msgs,{maxTokens:3000,effort:'low'});
  return askGemini(e.key,e.model,system,msgs,{maxTokens:2000,temperature:0.4});
}

/* Yorumlar cihazda saklanır: aynı gün aynı takım için ikinci kez üretilmez. Anahtar
   gün içerir; 10 günden eski olanlar ve 40'ı aşanlar atılır. `sig` yorumun hangi
   gerçeklerden yazıldığını söyler: gerçekler değişince ekran "güncelle" önerir. */
const AS_AI_LS=AS_LS+'ai';
function asCacheAll(){try{const o=JSON.parse(localStorage.getItem(AS_AI_LS)||'{}');return o&&typeof o==='object'?o:{};}catch(e){return{};}}
function asCacheGet(key){const o=asCacheAll();return o[key]||null;}
function asCachePut(key,val){
  const o=asCacheAll();o[key]={...val,d:fmt(today)};
  const cut=asShift(fmt(today),-10);
  const ks=Object.keys(o).filter(k=>o[k]&&o[k].d>=cut).sort((a,b)=>(o[b].at||0)-(o[a].at||0)).slice(0,40);
  const n={};ks.forEach(k=>{n[k]=o[k];});
  try{localStorage.setItem(AS_AI_LS,JSON.stringify(n));}catch(e){}
}
function asSig(x){const s=JSON.stringify(x);let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return(h>>>0).toString(36);}
const AS_INFLIGHT=new Map();
function useAsAi({cacheKey,facts,system,ai,auto}){
  const sig=useMemo(()=>asSig(facts),[facts]);
  const[st,setSt]=useState(()=>asCacheGet(cacheKey));
  const[busy,setBusy]=useState(false);
  const[err,setErr]=useState('');
  const live=useRef(true);
  useEffect(()=>{live.current=true;return()=>{live.current=false;};},[]);
  useEffect(()=>{setSt(asCacheGet(cacheKey));setErr('');setBusy(AS_INFLIGHT.has(cacheKey));
    const p=AS_INFLIGHT.get(cacheKey);
    if(p)p.then(()=>{if(live.current){setSt(asCacheGet(cacheKey));setBusy(false);}},e=>{if(live.current){setErr(String((e&&e.message)||e));setBusy(false);}});
  },[cacheKey]);
  const run=useCallback(()=>{
    if(AS_INFLIGHT.has(cacheKey))return AS_INFLIGHT.get(cacheKey);
    setErr('');setBusy(true);
    const p=asAsk(ai,system,facts).then(text=>{
      const v={text:String(text||'').trim(),sig,at:Date.now(),model:asAiEngine(ai).label};
      asCachePut(cacheKey,v);
      if(live.current){setSt(v);setBusy(false);}
    },e=>{if(live.current){setErr(String((e&&e.message)||e));setBusy(false);}throw e;})
      .finally(()=>{AS_INFLIGHT.delete(cacheKey);});
    AS_INFLIGHT.set(cacheKey,p);
    p.catch(()=>{});
    return p;
  },[cacheKey,sig,system,ai]);
  useEffect(()=>{if(auto&&!asCacheGet(cacheKey)&&!AS_INFLIGHT.has(cacheKey))run();},[auto,cacheKey]);
  return{text:st&&st.text,model:st&&st.model,at:st&&st.at,stale:!!(st&&st.sig!==sig),busy,err,run};
}

/* ---- Paylaşılan durum: açık mı, hangi sekme, hangi gün -------------------------
   Panel App'in altında, Planner'daki küçük kart ve Ayarlar'daki kart başka ağaçlarda:
   hepsi bu küçük depodan okur (useSessionClipboard'ın yaklaşımı). */
let _asState={pref:null,enabled:false,open:false,tab:'daily',evalDate:null,uid:null};
const _asSubs=new Set();
function asSet(p){_asState={..._asState,...p};_asSubs.forEach(f=>{try{f();}catch(e){}});}
function asGet(){return _asState;}
function asSubscribe(f){_asSubs.add(f);return()=>{_asSubs.delete(f);};}
function useAsStore(){return useSyncExternalStore(asSubscribe,asGet);}
function asOpen(tab,evalDate){asSet({open:true,tab:tab||'daily',...(evalDate!==undefined?{evalDate}:{})});}

/* ---- Hesaptaki ayar: users/{uid}/prefs/assistant ------------------------------- */
function asPrefRef(uid){const fb=FB();return fb&&uid?fb.firestore().collection('users').doc(uid).collection('prefs').doc('assistant'):null;}
function asPrefLocal(uid){try{return JSON.parse(localStorage.getItem(AS_LS+'pref_'+uid)||'null');}catch(e){return null;}}
function asPrefKeep(uid,p){try{localStorage.setItem(AS_LS+'pref_'+uid,JSON.stringify(p));}catch(e){}}
function useAssistantPref(user){
  const uid=user&&user.uid;
  useEffect(()=>{
    if(!uid){asSet({pref:null,enabled:false,open:false,uid:null});return;}
    const local=asPrefLocal(uid);
    asSet({uid,pref:local,enabled:!!(local&&local.on)});
    const ref=asPrefRef(uid);if(!ref)return;
    return ref.onSnapshot(s=>{
      /* Çevrimdışı açılışta Firestore önbellekte olmayan belge için "yok" der; bu, ayarın
         kapalı olduğu anlamına gelmez — yereldeki son bilinen değer korunur. */
      if(!s.exists&&s.metadata&&s.metadata.fromCache)return;
      const v=s.exists?(s.data()||{}):{};
      const p={on:!!v.on,autoOpen:v.autoOpen!==false};
      asPrefKeep(uid,p);
      asSet({pref:p,enabled:p.on,...(p.on?{}:{open:false})});
    },e=>console.warn('assistant pref',e));
  },[uid]);
}
/* `patch` yalnızca on / autoOpen taşır (ekranın da okuduğu); `extra` yalnızca buluta gider
   (doğrulama zamanı gibi sunucu damgaları). */
async function asSavePref(uid,patch,extra){
  const ref=asPrefRef(uid);
  if(!ref)throw new Error(L('Oturum bulunamadı — sayfayı yenile.','No session — reload the page.'));
  const prev=asGet().pref;
  const cur=prev||{on:false,autoOpen:true};
  const next={on:'on'in patch?!!patch.on:!!cur.on,autoOpen:'autoOpen'in patch?patch.autoOpen!==false:cur.autoOpen!==false};
  asPrefKeep(uid,next);
  asSet({pref:next,enabled:next.on,...(next.on?{}:{open:false})});
  /* Firestore yazımı ağ yavaşken sunucu onayını uzun süre bekleyebilir; yazım kuyruğa girdiği
     için 8 sn sonra ekran beklemeyi bırakır (yazım bağlantı gelince gider). Gerçek hata
     (izin, oturum) ise hemen döner ve ayar geri alınır. */
  try{const w=ref.set({...next,...(extra||{}),at:firebase.firestore.FieldValue.serverTimestamp()},{merge:true});
    await Promise.race([w,new Promise(r=>setTimeout(r,8000))]);}
  catch(e){
    /* Yazılamadıysa ekran eski hâline döner: açık görünüp bulutta kapalı kalan bir ayar,
       öbür cihazda kendiliğinden kapanırdı. */
    asPrefKeep(uid,cur);asSet({pref:prev,enabled:!!cur.on});
    throw new Error(L('Ayar kaydedilemedi — bağlantını kontrol edip tekrar dene.','The setting could not be saved — check your connection and try again.'));
  }
}

/* Açmak için hesabın kendisiyle yeniden doğrulama — her seferinde, "yakın zamanda girdi"
   istisnası yok: asistan sporcuların sağlık verisini okur ve dışarıya (yapay zekâya) özet
   gönderir; bunu açan kişinin hesabın sahibi olduğu o anda kanıtlanır. */
function asProviders(user){return((user&&user.providerData)||[]).map(p=>p&&p.providerId).filter(Boolean);}
async function asReauth(user,how,password){
  if(how==='password'){
    if(!password)throw new Error(L('Şifreni gir.','Enter your password.'));
    await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email,password));
    return;
  }
  if(how==='session'){
    /* Google penceresi açılamadığında (bazı kurum ağları <proje>.firebaseapp.com'u engelliyor,
       pencere "can't reach this page"de kalıyor): oturum sunucuya sorularak doğrulanır.
       Bu yalnızca identitytoolkit / securetoken uçlarına gider — uygulamanın zaten
       çalışabilmesi için ulaşılabilir olan adresler. Hesap silinmiş, kapatılmış ya da
       oturum geçersizse ikisi de hata verir. */
    await user.reload();
    await user.getIdToken(true);
    const cur=FB().auth().currentUser;
    if(!cur||cur.uid!==user.uid)throw Object.assign(new Error('user-mismatch'),{code:'auth/user-mismatch'});
    return;
  }
  await user.reauthenticateWithPopup(new firebase.auth.GoogleAuthProvider());
}
function asAuthError(e){
  const c=String((e&&e.code)||'');
  if(/wrong-password|invalid-credential|invalid-login-credentials/.test(c))return L('Şifre hatalı.','Wrong password.');
  if(/too-many-requests/.test(c))return L('Çok fazla deneme yapıldı. Birkaç dakika sonra tekrar dene.','Too many attempts. Try again in a few minutes.');
  if(/popup-closed-by-user|cancelled-popup-request/.test(c))return L('Doğrulama penceresi kapatıldı.','The sign-in window was closed.');
  if(/popup-blocked/.test(c))return L('Tarayıcı açılır pencereyi engelledi. Bu site için açılır pencerelere izin verip tekrar dene.','The browser blocked the pop-up. Allow pop-ups for this site and try again.');
  if(/user-mismatch/.test(c))return L('Farklı bir hesap seçildi. CoachOS\'a girdiğin hesabın kendisiyle doğrula.','A different account was chosen. Verify with the account you are signed in with.');
  if(/network-request-failed|internal-error|timeout/.test(c))return L('Google doğrulama sayfasına ulaşılamadı. Aşağıdaki “Açık oturumumla onayla” ile devam edebilirsin.','The Google sign-in page could not be reached. You can continue with “Confirm with my current session” below.');
  if(/requires-recent-login|user-token-expired|user-disabled|user-not-found/.test(c))return L('Oturumun geçersiz — çıkış yapıp tekrar gir.','Your session is no longer valid — sign out and sign in again.');
  return String((e&&e.message)||e||L('Doğrulanamadı.','Could not verify.'));
}

/* ═════════════════════════════════ ARAYÜZ ═════════════════════════════════ */
const AS_LV_LABEL=()=>({high:L('Öncelikli','Priority'),watch:L('Dikkat','Watch'),good:L('Olumlu','Good'),info:L('Bilgi','Note')});
const AsIcon=({k,size})=>{
  const s=size||16;const P={width:s,height:s,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:2,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true};
  if(k==='spark')return<svg {...P}><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 3v4M21 5h-4M5 17v4M7 19H3"/></svg>;
  if(k==='close')return<svg {...P}><path d="M18 6 6 18M6 6l12 12"/></svg>;
  if(k==='power')return<svg {...P}><path d="M12 3v9"/><path d="M6.3 6.3a8 8 0 1 0 11.4 0"/></svg>;
  if(k==='refresh')return<svg {...P}><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>;
  if(k==='left')return<svg {...P}><path d="m15 18-6-6 6-6"/></svg>;
  if(k==='right')return<svg {...P}><path d="m9 18 6-6-6-6"/></svg>;
  if(k==='cal')return<svg {...P}><rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>;
  if(k==='shield')return<svg {...P}><path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.3 7.5 9.5 4.3-1.2 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2 2 4-4"/></svg>;
  if(k==='sun')return<svg {...P}><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>;
  if(k==='check')return<svg {...P}><path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/></svg>;
  if(k==='lock')return<svg {...P}><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>;
  return null;
};
/* Uygunluk halkası: puan ve kararın rengi. Hareket azaltılmışsa çizim anında. */
function AsRing({score,tone,size}){
  const sz=size||84,sw=sz>60?8:5,r=(sz-sw)/2,c=2*Math.PI*r;
  const v=score==null?0:Math.max(0,Math.min(100,score));
  return(<div className={`as-ring as-t-${tone||'info'}`} style={{width:sz,height:sz}}>
    <svg width={sz} height={sz} viewBox={`0 0 ${sz} ${sz}`} aria-hidden="true">
      <circle cx={sz/2} cy={sz/2} r={r} className="as-ring-bg" strokeWidth={sw} fill="none"/>
      <circle cx={sz/2} cy={sz/2} r={r} className="as-ring-fg" strokeWidth={sw} fill="none"
        strokeDasharray={c} strokeDashoffset={c*(1-v/100)} transform={`rotate(-90 ${sz/2} ${sz/2})`} strokeLinecap="round"/>
    </svg>
    <span className="as-ring-v">{score==null?'—':score}</span>
  </div>);
}
function AsAthleteChips({ids,athletes}){
  const list=(ids||[]).map(id=>(athletes||[]).find(a=>a&&a.id===id)).filter(Boolean);
  if(!list.length)return null;
  const shown=list.slice(0,6);
  return(<div className="as-chips">{shown.map(a=><span key={a.id} className="as-chip">{String(a.name||'—')}</span>)}
    {list.length>shown.length&&<span className="as-chip as-chip-more">+{list.length-shown.length}</span>}</div>);
}
function AsSessionRow({s}){
  const col=(SESSION_COLORS[s.kind==='match'?'match':s.type]||SESSION_COLORS.practice).c;
  return(<div className="as-ses">
    <i style={{background:col}}/>
    <span className="as-ses-n">{s.name}</span>
    <span className="as-ses-m">{s.duration?L(`${s.duration} dk`,`${s.duration} min`):'—'}{s.au?` · ~${Math.round(s.au)} AU`:''}</span>
  </div>);
}
/* Yapay zekâ yorumu kartı: yükleniyor / hata / metin / "veri değişti". */
function AsAiCard({ai,restore,title,emptyCta,auto}){
  const txt=ai.text?restore(ai.text):'';
  return(<div className="as-ai" aria-live="polite">
    <div className="as-ai-h"><span className="as-ai-mark"><AsIcon k="spark" size={13}/></span>
      <b>{title}</b>
      {ai.text&&!ai.busy&&<button type="button" className="as-ib as-ib-sm" onClick={()=>ai.run()} title={L('Yeniden yaz','Rewrite')} aria-label={L('Yeniden yaz','Rewrite')}><AsIcon k="refresh" size={13}/></button>}
    </div>
    {ai.busy&&<div className="as-ai-load" role="status"><span/><span/><span/><em>{L('Asistan yazıyor…','The assistant is writing…')}</em></div>}
    {!ai.busy&&ai.err&&<div className="as-ai-err" role="alert">{ai.err}
      <button type="button" className="btn sec sm" onClick={()=>ai.run()}>{L('Tekrar dene','Try again')}</button></div>}
    {!ai.busy&&!ai.err&&txt&&<>
      {ai.stale&&<button type="button" className="as-stale" onClick={()=>ai.run()}><AsIcon k="refresh" size={12}/> {L('Veriler değişti — yorumu güncelle','The data changed — update the commentary')}</button>}
      <div className="as-ai-txt" dangerouslySetInnerHTML={{__html:recMd(txt)}}/>
      <div className="as-ai-f">{L('Sayılar CoachOS\'tan; yorum yapay zekâdan','Numbers from CoachOS; commentary by AI')}{ai.model?` · ${ai.model}`:''}</div>
    </>}
    {!ai.busy&&!ai.err&&!txt&&!auto&&<button type="button" className="btn as-cta" onClick={()=>ai.run()}><AsIcon k="spark" size={14}/> {emptyCta}</button>}
  </div>);
}

function asGreeting(user){
  const h=new Date().getHours();
  const g=h<5?L('İyi geceler','Good evening'):h<12?L('Günaydın','Good morning'):h<18?L('İyi günler','Good afternoon'):L('İyi akşamlar','Good evening');
  const nm=String((user&&user.displayName)||'').trim().split(/\s+/)[0]||String((user&&user.email)||'').split('@')[0]||'';
  return nm?`${g}, ${nm}`:g;
}
const asPct=v=>v==null?'—':`${v>0?'+':''}${Math.round(v*100)}%`;
function asAcwrTone(v){return v==null?'info':v>1.5?'high':v>1.3?'watch':v<0.8?'info':'good';}

function AsDaily({team,user,ai,todayKey,goEval}){
  const r=useMemo(()=>asDailyReport(team,todayKey),[team,todayKey]);
  const athletes=team.athletes||[];
  const cb=useMemo(()=>asCodebook(athletes),[athletes]);
  const facts=useMemo(()=>asDailyFacts(r,cb),[r,cb]);
  const comment=useAsAi({cacheKey:`daily|${user.uid}|${team.id}|${todayKey}|${REPORT_LANG}`,facts,system:asSystemDaily(),ai,auto:true});
  const LV=AS_LV_LABEL();
  const sq=r.squad;
  return(<div className="as-body">
    <div className="as-hello">
      <div className="as-hello-g">{asGreeting(user)}</div>
      <div className="as-hello-d">{fdL(todayKey)} · {dnL((parseD(todayKey).getDay()+6)%7)}</div>
      <div className="as-tags">
        {r.md&&<span className={`as-tag ${r.mdN===0?'as-t-high':r.mdN!=null&&r.mdN<0?'as-t-watch':''}`}>{r.md}</span>}
        {r.next&&r.toNext>0&&<span className="as-tag">{L(`Maça ${r.toNext} gün`,`${r.toNext} d to match`)}{r.next.name?` · ${r.next.name}`:''}</span>}
        {r.phase.name&&<span className="as-tag">{r.phase.name}</span>}
        {r.phase.week&&r.phase.week.taper&&<span className="as-tag as-t-info">Taper</span>}
      </div>
    </div>

    <section className="as-sec">
      <h4>{L('Öncelikler','Priorities')}</h4>
      <ul className="as-items">{r.items.map((it,i)=><li key={it.id+i} className={`as-item as-t-${it.level}`}>
        <span className="as-dot" title={LV[it.level]}/>
        <div className="as-item-b">
          <div className="as-item-t">{it.text}</div>
          <AsAthleteChips ids={it.athletes} athletes={athletes}/>
          {it.goEval&&<button type="button" className="as-link" onClick={()=>goEval(it.goEval)}>{L('Programı değerlendir','Check the program')} →</button>}
        </div>
      </li>)}</ul>
    </section>

    <div className="as-stats">
      <div className="as-stat"><span>{L('Son 7 gün yük','Last 7 days load')}</span><b>{Math.round(r.loads.acute)} <small>AU</small></b>
        <em className={r.loads.change!=null&&r.loads.change>0.3?'as-c-watch':''}>{L('önceki haftaya','vs previous week')} {asPct(r.loads.change)}</em></div>
      <div className={`as-stat as-t-${asAcwrTone(r.loads.acwr)}`}><span>ACWR</span><b>{r.loads.acwr==null?'—':asR2(r.loads.acwr).toFixed(2)}</b>
        <em>{r.loads.acwr==null?L('en az 3 hafta veri gerekir','needs 3+ weeks of data'):r.loads.acwr>1.5?L('ani artış','spike'):r.loads.acwr>1.3?L('sınırda','borderline'):r.loads.acwr<0.8?L('düşük','low'):L('güvenli bölge','safe zone')}</em></div>
      <div className="as-stat"><span>{L('Hazır oluş','Readiness')}</span><b>{sq.avg==null?'—':sq.avg.toFixed(1)}<small>/5</small></b>
        <em>{L(`check-in ${sq.n}/${sq.total}`,`check-in ${sq.n}/${sq.total}`)}</em></div>
      <div className={`as-stat ${sq.injured.length?'as-t-high':''}`}><span>{L('Sakat / kadro dışı','Injured / out')}</span><b>{sq.injured.length}</b>
        <em>{sq.pain.length?L(`${sq.pain.length} ağrı bildirimi`,`${sq.pain.length} pain report(s)`):L('ağrı bildirimi yok','no pain reports')}</em></div>
    </div>

    <section className="as-sec">
      <h4>{L('Bugün','Today')}{r.fit.status==='ok'&&<button type="button" className={`as-pill as-t-${r.fit.verdict.tone}`} onClick={()=>goEval(todayKey)}>{L('Uygunluk','Fit')} {r.fit.score}</button>}</h4>
      {r.today.length?r.today.map((s,i)=><AsSessionRow key={i} s={s}/>):<div className="as-empty">{L('Takvimde seans yok.','No sessions on the calendar.')}</div>}
      <h4 className="as-h-sub">{L('Yarın','Tomorrow')}{r.fitTomorrow.status==='ok'&&<button type="button" className={`as-pill as-t-${r.fitTomorrow.verdict.tone}`} onClick={()=>goEval(asShift(todayKey,1))}>{L('Uygunluk','Fit')} {r.fitTomorrow.score}</button>}</h4>
      {r.tomorrow.length?r.tomorrow.map((s,i)=><AsSessionRow key={i} s={s}/>):<div className="as-empty">{L('Takvimde seans yok.','No sessions on the calendar.')}</div>}
    </section>

    <AsAiCard ai={comment} restore={cb.restore} title={L('Asistanın yorumu','The assistant\'s take')} auto/>
  </div>);
}

function AsWeekStrip({ev,matches,onPick}){
  const max=Math.max(1,...ev.loads.week.map(x=>x.load));
  const ms=new Set(matches.map(m=>m.date));
  return(<div className="as-week" role="group" aria-label={L('Haftanın yükü','The week\'s load')}>
    {ev.loads.week.map((d,i)=>{const sel=d.date===ev.date;const m=ms.has(d.date);
      return<button type="button" key={d.date} className={`as-wd${sel?' sel':''}${m?' match':''}`} onClick={()=>onPick(d.date)}
        title={`${fdL(d.date)} · ${Math.round(d.load)} AU${m?' · '+L('Maç','Match'):''}`}>
        <span className="as-wd-bar"><i style={{height:`${Math.max(d.load>0?8:0,Math.round(d.load/max*100))}%`}}/></span>
        <span className="as-wd-n">{dnL(i)}</span>
      </button>;})}
  </div>);
}

function AsEval({team,user,ai,dateKey,setDate,openDay,todayKey}){
  const ev=useMemo(()=>asEvaluateDay(team,dateKey,{todayKey}),[team,dateKey,todayKey]);
  const matches=useMemo(()=>asMatches(team),[team]);
  const athletes=team.athletes||[];
  const cb=useMemo(()=>asCodebook(athletes),[athletes]);
  const facts=useMemo(()=>ev.status==='ok'?asEvalFacts(ev,team,cb):null,[ev,team,cb]);
  const comment=useAsAi({cacheKey:`eval|${user.uid}|${team.id}|${dateKey}|${REPORT_LANG}`,facts,system:asSystemEval(),ai,auto:false});
  const LV=AS_LV_LABEL();
  return(<div className="as-body">
    <div className="as-dnav">
      <button type="button" className="as-ib" onClick={()=>setDate(asShift(dateKey,-1))} aria-label={L('Önceki gün','Previous day')}><AsIcon k="left"/></button>
      <div className="as-dnav-d"><b>{fdL(dateKey)}</b><span>{dnL((parseD(dateKey).getDay()+6)%7)}{dateKey===todayKey?' · '+L('bugün','today'):''}</span></div>
      <button type="button" className="as-ib" onClick={()=>setDate(asShift(dateKey,1))} aria-label={L('Sonraki gün','Next day')}><AsIcon k="right"/></button>
    </div>
    <AsWeekStrip ev={ev} matches={matches} onPick={setDate}/>
    {ev.status==='empty'?<div className="as-blank">
      <AsIcon k="cal" size={28}/>
      <b>{L('Bu gün için değerlendirilecek program yok','No program to check on this day')}</b>
      <span>{L('Takvimde bu güne bir antrenman yaz; asistan maça yakınlığa, yüke ve haftanın akışına göre anında değerlendirir.',
        'Write a session on this day; the assistant checks it at once against the match, the load and the flow of the week.')}</span>
      {openDay&&<button type="button" className="btn sec sm" onClick={()=>openDay(dateKey)}>{L('Bu günü takvimde aç','Open this day in the planner')}</button>}
    </div>:<>
      <div className={`as-score as-t-${ev.verdict.tone}`}>
        <AsRing score={ev.score} tone={ev.verdict.tone}/>
        <div className="as-score-b">
          <div className="as-score-v">{ev.verdict.label}</div>
          <div className="as-score-s">{[ev.md,ev.phase.name,ev.target&&L(`${Math.round(ev.target.load)} AU · ${ev.target.duration} dk`,`${Math.round(ev.target.load)} AU · ${ev.target.duration} min`)].filter(Boolean).join(' · ')}</div>
          <div className="as-score-n" title={ev.target&&ev.target.names}>{ev.target&&ev.target.names}</div>
        </div>
      </div>
      <ul className="as-checks">{ev.checks.map((c,i)=><li key={c.id+i} className={`as-check as-t-${c.level}`}>
        <span className="as-dot" title={LV[c.level]}/>
        <div><div className="as-check-t">{c.title}</div>{c.detail&&<div className="as-check-d">{c.detail}</div>}
          <AsAthleteChips ids={c.athletes} athletes={athletes}/></div>
      </li>)}</ul>
      {openDay&&<button type="button" className="as-link as-link-c" onClick={()=>openDay(dateKey)}>{L('Programı takvimde düzenle','Edit the program in the planner')} →</button>}
      <AsAiCard ai={comment} restore={cb.restore} title={L('Ayrıntılı değerlendirme','Detailed review')}
        emptyCta={L('Asistandan öneri iste','Ask the assistant for suggestions')}/>
    </>}
  </div>);
}

/* Paneli açan düğme (panel kapalıyken köşede). Öncelikli uyarı varsa üstünde sayı. */
function AsLauncher({count,onOpen}){
  return(<button type="button" className="as-fab" onClick={onOpen} aria-label={L('Asistanı aç','Open the assistant')}>
    <span className="as-fab-i"><AsIcon k="spark" size={18}/></span>
    <span className="as-fab-l">{L('Asistan','Assistant')}</span>
    {count>0&&<span className="as-fab-c" aria-label={L(`${count} öncelikli uyarı`,`${count} priority flag(s)`)}>{count}</span>}
  </button>);
}

function AsPanel({team,user,ai,ctxDate,openDay,onClose}){
  const st=useAsStore();
  const todayKey=fmt(today);
  const evalDate=st.evalDate||ctxDate||todayKey;
  const ref=useRef(null);
  useEffect(()=>{
    const esc=e=>{if(e.key==='Escape'&&!document.querySelector('.modal-bg'))onClose();};
    window.addEventListener('keydown',esc);
    const t=setTimeout(()=>{try{ref.current&&ref.current.focus();}catch(e){}},30);
    return()=>{window.removeEventListener('keydown',esc);clearTimeout(t);};
  },[]);
  const turnOff=async()=>{
    if(!confirm(L('Asistan kapatılsın mı? Ayarlar → S&C Asistanı\'ndan yeniden açabilirsin.','Turn the assistant off? You can turn it back on in Settings → S&C Assistant.')))return;
    try{await asSavePref(user.uid,{on:false});}catch(e){alert(String((e&&e.message)||e));}
  };
  return(<aside className="as-panel" role="dialog" aria-modal="false" aria-label={L('S&C Asistanı','S&C Assistant')} tabIndex={-1} ref={ref}>
    <div className="as-head">
      <span className="as-mark"><AsIcon k="spark" size={18}/></span>
      <div className="as-head-t"><b>{L('Asistan','Assistant')}</b><span>{L('Kişisel S&C asistanın','Your personal S&C assistant')} · {team.setup.teamName}</span></div>
      <button type="button" className="as-ib" onClick={turnOff} title={L('Asistanı kapat','Turn the assistant off')} aria-label={L('Asistanı kapat','Turn the assistant off')}><AsIcon k="power"/></button>
      <button type="button" className="as-ib" onClick={onClose} title={L('Küçült','Minimize')} aria-label={L('Küçült','Minimize')}><AsIcon k="close"/></button>
    </div>
    <div className="as-tabs" role="tablist">
      <button type="button" role="tab" aria-selected={st.tab==='daily'} className={st.tab==='daily'?'on':''} onClick={()=>asSet({tab:'daily'})}>
        <AsIcon k="sun" size={14}/> {L('Günlük Rapor','Daily Report')}</button>
      <button type="button" role="tab" aria-selected={st.tab==='eval'} className={st.tab==='eval'?'on':''} onClick={()=>asSet({tab:'eval'})}>
        <AsIcon k="check" size={14}/> {L('Program Uygunluğu','Program Fit')}</button>
    </div>
    <div className="as-scroll">
      {st.tab==='daily'
        ?<AsDaily team={team} user={user} ai={ai} todayKey={todayKey} goEval={d=>asSet({tab:'eval',evalDate:d})}/>
        :<AsEval team={team} user={user} ai={ai} todayKey={todayKey} dateKey={evalDate} setDate={d=>asSet({evalDate:d})} openDay={openDay}/>}
    </div>
  </aside>);
}

/* App'in altına bir kez. Ayar kapalıysa hiçbir şey çizmez (yalnızca ayarı dinler).
   Açıksa: siteye her girişte (tarayıcı sekmesi başına bir kez) günlük raporla açılır —
   koç "girişte otomatik aç"ı kapatmadıysa. Panel kapalıyken köşede düğme durur. */
function AssistantRoot({sync,data,team,view,dayKey,calDate,openDay}){
  useAssistantPref(sync.user);
  const st=useAsStore();
  const user=sync.user;
  const uid=user&&user.uid;
  const on=!!(st.enabled&&st.uid===uid&&uid);
  const autoOpen=!!(st.pref&&st.pref.autoOpen!==false);
  const[ready,setReady]=useState(false);
  useEffect(()=>{
    if(sync.status==='synced'||sync.status==='offline'){setReady(true);return;}
    const t=setTimeout(()=>setReady(true),6000);
    return()=>clearTimeout(t);
  },[sync.status]);
  useEffect(()=>{
    if(!on||!ready||!autoOpen)return;
    const k=AS_LS+'shown_'+uid;
    try{if(sessionStorage.getItem(k))return;sessionStorage.setItem(k,'1');}catch(e){}
    asOpen('daily');
  },[on,ready,autoOpen,uid]);
  const todayKey=fmt(today);
  const flags=useMemo(()=>{
    if(!on||st.open)return 0;
    try{return asDailyReport(team,todayKey).items.filter(x=>x.level==='high').length;}catch(e){return 0;}
  },[on,st.open,team,todayKey]);
  if(!on||!user)return null;
  const goDay=k=>{asSet({evalDate:null});openDay(k);if((window.innerWidth||1200)<760)asSet({open:false});};
  /* Değerlendirilen gün, koçun baktığı güne eşlik eder: Planner'da açık gün, Takvim'de seçili gün. */
  const ctxDate=view==='program'?dayKey:view==='calendar'?calDate:todayKey;
  return(st.open
    ?<AsPanel team={team} user={user} ai={data.ai} ctxDate={ctxDate} openDay={goDay} onClose={()=>asSet({open:false})}/>
    :<AsLauncher count={flags} onOpen={()=>asOpen(st.tab)}/>);
}

/* Planner'da günün başlığının altında: programı yazarken uygunluk canlı değişir. */
function AsPlannerCheck({team,dateKey}){
  const st=useAsStore();
  const on=!!st.enabled;
  const ev=useMemo(()=>on&&team?asEvaluateDay(team,dateKey,{todayKey:fmt(today)}):null,[on,team,dateKey]);
  if(!on||!ev||ev.status!=='ok')return null;
  const top=ev.checks.find(c=>c.level==='high')||ev.checks.find(c=>c.level==='watch')||ev.checks.find(c=>c.level==='good');
  const n=ev.checks.filter(c=>c.level==='high'||c.level==='watch').length;
  return(<div className={`as-pc as-t-${ev.verdict.tone}`} role="status" aria-live="polite">
    <AsRing score={ev.score} tone={ev.verdict.tone} size={44}/>
    <div className="as-pc-b">
      <div className="as-pc-t"><span className="as-mark as-mark-sm"><AsIcon k="spark" size={11}/></span>
        {L('Takvim uygunluğu','Calendar fit')}: <b>{ev.verdict.label}</b>{ev.md?<span className="as-tag">{ev.md}</span>:null}</div>
      {top&&<div className="as-pc-d">{top.title}{n>1?L(` · +${n-1} bulgu daha`,` · +${n-1} more`):''}</div>}
    </div>
    <button type="button" className="btn sec sm" onClick={()=>asOpen('eval',dateKey)}>{L('Ayrıntı','Details')}</button>
  </div>);
}

/* ---- Ayarlar → S&C Asistanı ------------------------------------------------------- */
function AsEnableModal({user,onClose,onDone}){
  const provs=asProviders(user);
  const hasPw=provs.includes('password'),hasG=provs.includes('google.com');
  const[pw,setPw]=useState('');
  const[busy,setBusy]=useState('');
  const[err,setErr]=useState('');
  /* Google penceresi bir kez başarısız olunca (kapandı, engellendi, sayfaya ulaşılamadı)
     açık oturumla onaylama yolu görünür. */
  const[gFail,setGFail]=useState(false);
  const go=async how=>{
    setErr('');setBusy(how);
    try{
      await asReauth(user,how,pw);
      await asSavePref(user.uid,{on:true,autoOpen:true},{verifiedAt:firebase.firestore.FieldValue.serverTimestamp(),verifiedBy:how});
      try{sessionStorage.setItem(AS_LS+'shown_'+user.uid,'1');}catch(e){}
      onDone();
    }catch(e){
      if(how==='google'&&!/user-mismatch/.test(String((e&&e.code)||'')))setGFail(true);
      setErr(asAuthError(e));setBusy('');
    }
  };
  return(<div className="modal-bg" onClick={()=>!busy&&onClose()}>
    <div className="modal as-modal" role="dialog" aria-modal="true" aria-label={L('Asistanı aç','Turn on the assistant')} onClick={e=>e.stopPropagation()}>
      <div className="modal-head"><span className="as-mark"><AsIcon k="spark" size={16}/></span>
        <h2 style={{margin:0,fontSize:17,flex:1}}>{L('S&C Asistanını aç','Turn on the S&C Assistant')}</h2>
        <button type="button" className="x-btn" onClick={onClose} disabled={!!busy} aria-label={L('Kapat','Close')}>✕</button></div>
      <div className="as-modal-b">
        <p className="as-modal-lead"><AsIcon k="lock" size={15}/> {L('Güvenlik için CoachOS hesabınla yeniden doğrula. Asistan bu hesaba bağlanır ve her cihazında açık olur.',
          'For security, verify again with your CoachOS account. The assistant is tied to this account and is on on every device you use.')}</p>
        <div className="as-acct"><span className="as-av" aria-hidden="true">{String(user.displayName||user.email||'?').slice(0,1).toUpperCase()}</span>
          <div><b>{user.displayName||user.email}</b>{user.displayName&&<span>{user.email}</span>}</div></div>
        {hasPw&&<form onSubmit={e=>{e.preventDefault();go('password');}} className="as-pwf">
          <label htmlFor="as-pw">{L('Şifre','Password')}</label>
          <input id="as-pw" type="password" value={pw} onChange={e=>setPw(e.target.value)} autoComplete="current-password" autoFocus disabled={!!busy}/>
          <button type="submit" className="btn" disabled={!pw||!!busy}>{busy==='password'?L('Doğrulanıyor…','Verifying…'):L('Doğrula ve aç','Verify and turn on')}</button>
        </form>}
        {hasG&&<button type="button" className={`btn ${hasPw||gFail?'sec':''} as-gbtn`} onClick={()=>go('google')} disabled={!!busy}>
          <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>
          {busy==='google'?L('Google penceresi bekleniyor…','Waiting for the Google window…'):L('Google hesabınla doğrula','Verify with your Google account')}</button>}
        {hasG&&busy==='google'&&<p className="as-modal-hint">{L('Google penceresi “sayfaya ulaşılamıyor” derse pencereyi kapat; buradan açık oturumunla onaylayabilirsin.',
          'If the Google window says the page can\'t be reached, close it; you can then confirm with your current session here.')}</p>}
        {hasG&&gFail&&!busy&&<div className="as-alt">
          <p>{L(`Google penceresi bu ağda açılamıyorsa: şu an ${user.email||''} ile oturumun açık. Bu oturum sunucuda doğrulanır ve asistan bu hesaba bağlanır.`,
            `If the Google window won't open on this network: you are signed in as ${user.email||''}. This session is checked with the server and the assistant is tied to this account.`)}</p>
          <button type="button" className="btn" onClick={()=>go('session')}>{L('Açık oturumumla onayla','Confirm with my current session')}</button>
        </div>}
        {busy==='session'&&<p className="as-modal-hint">{L('Oturum doğrulanıyor…','Checking your session…')}</p>}
        {!hasPw&&!hasG&&<p className="as-modal-lead">{L('Bu hesap türü yeniden doğrulamayı desteklemiyor.','This account type does not support re-verification.')}</p>}
        {err&&<div className="as-err" role="alert">{err}</div>}
      </div>
    </div>
  </div>);
}
function AssistantSettingsCard({sync}){
  const st=useAsStore();
  const user=sync&&sync.user;
  const[modal,setModal]=useState(false);
  const[busy,setBusy]=useState(false);
  const[err,setErr]=useState('');
  if(!user)return null;
  const on=!!(st.pref&&st.pref.on&&st.uid===user.uid);
  const autoOpen=!st.pref||st.pref.autoOpen!==false;
  const save=async p=>{setErr('');setBusy(true);try{await asSavePref(user.uid,p);}catch(e){setErr(String((e&&e.message)||e));}finally{setBusy(false);}};
  const eng=asAiEngine(null);
  return(<div className="panel su-panel as-set"><h2><span className="as-mark as-mark-sm"><AsIcon k="spark" size={12}/></span> {L('S&C Asistanı','S&C Assistant')}</h2>
    <p className="su-lead">{L('Kişisel antrenör asistanın: siteye girdiğinde günün raporunu verir, takvime yazdığın programın o güne ne kadar uygun olduğunu söyler.',
      'Your personal coaching assistant: it gives you the day\'s report when you open the site and tells you how well the program you write fits that day of the calendar.')}</p>
    <div className="as-feat">
      <div><AsIcon k="sun"/><b>{L('Günlük rapor','Daily report')}</b><span>{L('Maça kalan gün, yük, ACWR, check-in\'ler, sakat ve ağrılı sporcular, bugünün öncelikleri.','Days to the match, load, ACWR, check-ins, injured and sore athletes, today\'s priorities.')}</span></div>
      <div><AsIcon k="check"/><b>{L('Program uygunluğu','Program fit')}</b><span>{L('Programı takvime göre 0–100 puanlar: maça yakınlık, günün yükü, üst üste zor günler, taper.','Scores the program 0–100 against the calendar: match proximity, day load, hard days in a row, taper.')}</span></div>
      <div><AsIcon k="shield"/><b>{L('Gizlilik ve maliyet','Privacy and cost')}</b><span>{L(`Sayıları CoachOS hesaplar; yapay zekâ (${eng.label}, ücretsiz kota) yalnızca yorum yazar. Sporcu adları yapay zekâya gönderilmez.`,`CoachOS computes the numbers; the AI (${eng.label}, free quota) only writes the commentary. Athlete names are never sent to the AI.`)}</span></div>
    </div>
    <div className="as-set-row">
      <div className="as-set-st"><span className={`as-sw ${on?'on':''}`} aria-hidden="true"><i/></span>
        <div><b>{on?L('Açık','On'):L('Kapalı','Off')}</b><span>{on?L(`${user.email||''} hesabına bağlı`,`Tied to ${user.email||''}`):L('Açmak için hesabınla doğrulaman gerekir','Verify with your account to turn it on')}</span></div></div>
      {on?<div className="as-set-act">
        <button type="button" className="btn sm" onClick={()=>asOpen('daily')}>{L('Asistanı göster','Show the assistant')}</button>
        <button type="button" className="btn sec sm" onClick={()=>save({on:false})} disabled={busy}>{L('Kapat','Turn off')}</button>
      </div>:<button type="button" className="btn" onClick={()=>setModal(true)}><AsIcon k="lock" size={14}/> {L('Hesabınla doğrula ve aç','Verify and turn on')}</button>}
    </div>
    {on&&<label className="as-chk"><input type="checkbox" checked={autoOpen} disabled={busy} onChange={e=>save({autoOpen:e.target.checked})}/>
      {L('Siteye girdiğimde günlük raporu otomatik aç','Open the daily report automatically when I open the site')}</label>}
    {err&&<div className="as-err" role="alert">{err}</div>}
    {modal&&<AsEnableModal user={user} onClose={()=>setModal(false)} onDone={()=>{setModal(false);asOpen('daily');}}/>}
  </div>);
}
