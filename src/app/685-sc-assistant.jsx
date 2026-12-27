/* =========================================================
   S&C ASİSTANI — koçun kişisel asistanı

   SOHBET. 686 yerel araçlar, 687 sayısal analiz ve kodlama, 688 sohbet arayüzü.
   Model kayıt yazamaz. Yalnızca doğrudan koç komutları uygulamanın yazım yoluna girer.
   Diğer sekmeler:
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
   anahtar istenmez, ücretsiz kotayla çalışır. Koç isterse kendi Gemini / Claude / ChatGPT /
   OpenRouter hesabını bağlar (665, AsModelConnect); o zaman çağrılar o hesaptan gider. Günlük yorum gün başına takım başına bir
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
   Hangisinin kullanıldığı (`src`) sonuçla birlikte taşınır: ekran tahmini olanı söyler.

   MAÇ VE TEST BUNUN DIŞINDA. Maçta kimin kaç dakika oynadığı ve eforu nasıl algıladığı
   sporcuya özgüdür; takvimdeki "90 dk" maçın kendisinin süresidir, bir sporcunun yükü
   değil. Test gününde de süre ve RPE anlamsızdır: önemli olan hangi testlerin alındığıdır.
   Bu yüzden maç ve test için planlanan yük TAHMİN EDİLMEZ: yalnızca sonradan girilen
   gerçek yük (seansın AU'su, sporcuların bildiriminden) sayılır, süre hiçbir yerde
   kullanılmaz (dur 0). Maçın sporcu sporcu süresi ve sRPE'si asMatchPlay'de okunur. */
const AS_TYPE_RPE={strength:6.5,speed:6,endurance:7,practice:6,recovery:3};
const asIsEvent=s=>{const k=sesKind(s);return k==='match'||k==='test';};
function asSesIntensity(s){
  const r=asNum(s&&s.sRPE);
  if(r!=null&&r>0&&r<=10)return{v:r,src:'rpe'};
  const ex=[];
  ((s&&s.blocks)||[]).forEach(b=>((b&&b.exercises)||[]).forEach(e=>{
    const v=asNum(e&&e.rpe);if(v!=null&&v>0&&v<=10)ex.push(v);}));
  if(ex.length)return{v:asR1(asMean(ex)),src:'ex'};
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
  const au=asNum(s&&s.au);
  if(asIsEvent(s))return{au:au!=null&&au>0?au:0,dur:0,rpe:null,src:au!=null&&au>0?'au':'none'};
  const dur=Math.max(0,asNum(s&&s.duration)||0);
  const it=asSesIntensity(s);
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

/* ---- Hareket kalıpları: egzersizler ve testler ------------------------------------
   Sakatlık ya da ağrı bildiren bir sporcunun programında o bölgeyi yükleyen iş var mı,
   sorusu bununla sorulur. Kalıp adları Bireyselleştirme'nin (520, IV_PATTERNS) adları;
   egzersiz kütüphaneden bir kalıp taşıyorsa (exPatternOf) o, yoksa adından okunur. */
const AS_EX_KW=[
  ['Jump / Plyo',/jump|sıçra|sicra|\bhop|bound|plyo|pogo|depth|\bcmj\b|zıpla|ziplam/],
  ['Sprint / Locomotion',/sprint|\bfly\b|accel|ivmelen|koşu|kosu|\brun\b|shuttle|agility|çeviklik|ceviklik|\bcod\b|5-10-5|505|yön değiş|change of dir|sled|ladder|merdiven|defans kay|slide/],
  ['Groin',/copenhagen|adduct|addukt|kasık/],
  ['Hinge',/deadlift|\brdl\b|hinge|clean|snatch|swing|hip thrust|good ?morning|nordic|leg curl|glute bridge|kalça köprü|hamstring/],
  ['Lunge / Unilateral',/lunge|split|step[- ]?up|bulgarian|single[- ]leg|tek bacak|pistol|skater|y balance/],
  ['Squat',/squat|skuat|çömel|leg press|wall sit|goblet|leg ext|calf raise|baldır/],
  ['Push',/bench|press|push|şınav|sinav|\bdips?\b|dumbbell fly|chest/],
  ['Pull',/pull|\brow\b|chin|barfiks|çekiş|cekis|\blat\b|face pull/],
  ['Carry',/carry|farmer|taşı|suitcase/],
  ['Rotation',/rotat|med ?ball|sağlık topu|throw|fırlat|chop|woodchop/],
  ['Core / Brace',/plank|dead ?bug|pallof|bird ?dog|\bcore\b|ab wheel|hollow|crunch|mekik/],
];
function asExPattern(e){
  const p=(typeof exPatternOf==='function'&&e)?exPatternOf(e):'';
  if(p)return p;
  const n=String((e&&e.name)||'').toLowerCase();
  const hit=AS_EX_KW.find(([,re])=>re.test(n));
  return hit?hit[0]:'';
}
/* Test kataloğundaki (030) her testin kalıbı ve maksimal efor isteyip istemediği. */
const AS_TEST_PAT={verticalJump:'Jump / Plyo',cmj:'Jump / Plyo',lateralCmj:'Jump / Plyo',squatJump:'Jump / Plyo',horizontalJump:'Jump / Plyo',
  dropJump:'Jump / Plyo',sprint:'Sprint / Locomotion',accel:'Sprint / Locomotion',tTest:'Sprint / Locomotion',fiveZeroFive:'Sprint / Locomotion',
  laneAgility:'Sprint / Locomotion',curvedRun:'Sprint / Locomotion',ift3015:'Sprint / Locomotion',shuttleRun:'Sprint / Locomotion',
  benchPress:'Push',pullUp:'Pull',trapBarDL:'Hinge',backSquat:'Squat',copenhagen:'Groin',sidePlank:'Core / Brace',yBalance:'Lunge / Unilateral'};
/* Testlerin sınıfı: tarama (FMS, mobilite, ölçüm) · sıçrama · sprint/çeviklik · kuvvet · kondisyon.
   Önerilen sıra bu sınıfların sırasıdır (yorgunluk bir sonrakini bozmasın diye). */
const AS_TEST_CLASS=id=>/^(anthro|circ|posture|fms|ohs|ankleDF|aslr|hipRot|thomas|tSpine|yBalance)/.test(id)?'screen'
  :['ift3015','shuttleRun'].includes(id)?'cond'
  :AS_TEST_PAT[id]==='Jump / Plyo'?'jump'
  :AS_TEST_PAT[id]==='Sprint / Locomotion'?'speed'
  :['benchPress','pullUp','trapBarDL','backSquat'].includes(id)?'strength':'other';
const AS_TEST_ORDER=['screen','jump','speed','strength','other','cond'];
const AS_TEST_CLASS_L=()=>({screen:L('tarama/mobilite','screening/mobility'),jump:L('sıçrama','jumps'),speed:L('sprint/çeviklik','sprint/COD'),
  strength:L('kuvvet','strength'),other:L('diğer','other'),cond:L('kondisyon','conditioning')});
function asTestName(id){
  const c=(typeof TEST_CATALOG!=='undefined'?TEST_CATALOG:[]).find(x=>x.id===id);
  const en=c?c.name:String(id);
  const tr=(typeof TRYOUT_TR!=='undefined'&&TRYOUT_TR[id])||en;
  return L(tr,en);
}
/* Bir test seansının testleri: kataloğdan seçilenler ve "diğer testler" kutusu. */
function asSesTests(s){
  const ids=Array.isArray(s&&s.tests)?s.tests.filter(Boolean):[];
  const other=String((s&&s.testsOther)||'').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean);
  const list=ids.map(id=>({id,name:asTestName(id),pattern:AS_TEST_PAT[id]||asExPattern({name:id}),cls:AS_TEST_CLASS(id)}))
    .concat(other.map(n=>({id:null,name:n,pattern:asExPattern({name:n}),cls:'other'})));
  return list;
}
/* Testler maksimal efor istiyorsa (sıçrama, sprint, kuvvet, kondisyon) gün "zor" sayılır. */
const asTestsMaximal=list=>list.some(t=>t.cls==='jump'||t.cls==='speed'||t.cls==='strength'||t.cls==='cond');
/* Bir seansın içindeki iş: egzersizler ya da testler, kalıplarıyla. */
function asSesWork(s){
  if(sesKind(s)==='test')return asSesTests(s).map(t=>({name:t.name,pattern:t.pattern,test:true}));
  const out=[];
  ((s&&s.blocks)||[]).forEach(b=>((b&&b.exercises)||[]).forEach(e=>{
    const n=String((e&&e.name)||'').trim();if(n)out.push({name:n,pattern:asExPattern(e)});}));
  return out;
}

/* Bir günün en zor seansının yoğunluğu — "zor gün" sorusu bununla sorulur. Maç zor gündür
   (yoğunluğu sporcuya göre değişir ama gün, maç günüdür); maksimal testler de. Bu sayı
   yalnızca günün sınıfı için kullanılır, ekranda ya da yapay zekâya yük diye gitmez. */
function asDayHardness(days,dk){
  return asDaySessions(days,dk).reduce((m,s)=>{
    const k=sesKind(s);
    if(k==='match')return Math.max(m,8);
    if(k==='test')return Math.max(m,asTestsMaximal(asSesTests(s))?7:2);
    const l=asSesLoad(s);return l.dur>0?Math.max(m,l.rpe):m;},0);
}
/* Günün yoğunluk sınıfı (hafta şeridinin rengi). */
const asIntensityLevel=h=>h>=7?'high':h>=5?'mod':h>0?'low':'none';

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
   haftasının PLANLANAN monotonisi (085; takvimdekiyle aynı), en az 4 yüklü gün varken. `typical`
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
  const mEv=monoWeek(monoCtx(days,null),'plan',null,ws),mono=busy>=4?mEv.monotony:null;
  const prior=[];for(let i=-28;i<=-1;i++){const v=f(asShift(dk,i));if(v>0)prior.push(v);}
  const typical=prior.length>=4?asMedian(prior):null;
  return{day:f(dk),acute,prev7,change:prev7>0?(acute-prev7)/prev7:null,chronic:c28/4,acwr,mono,monoCls:mono==null?{key:'none',z:null}:mEv.cls.mono,monoRef:mEv.ref.mono,week,typical,span};
}

/* ---- Sporcuların bugünkü durumu ------------------------------------------------ */
function asActiveInjuries(a,dk){
  return((a&&a.injuries)||[]).filter(i=>i&&(i.sidelinedDate||(i.status==='Active'&&i.date))&&(i.sidelinedDate||i.date)<=dk&&(!i.actualReturn||i.actualReturn>dk));
}
/* Serbest metinden vücut bölgesi (Bireyselleştirme'nin bölge listesi, 520 CONSTRAINT_TAGS):
   "Sağ diz", "ankle sprain", "arka bacak" → knee / ankle / hamstring. Tanınmazsa null. */
function asRegionOf(text){
  const t=' '+String(text==null?'':text).toLowerCase()+' ';
  if(!t.trim())return null;
  if(/uyluk arka|posterior thigh|arka uyluk/.test(t))return'hamstring';
  if(/ön uyluk|anterior thigh|quadri/.test(t))return'knee';
  const tags=typeof CONSTRAINT_TAGS!=='undefined'?CONSTRAINT_TAGS:[];
  const tg=tags.find(x=>x.kw.some(k=>t.includes(k)));
  return tg?tg.id:null;
}
const asRegionName=id=>id?(typeof ctLabelIn==='function'?ctLabelIn(id,REPORT_LANG==='tr'):id):'';
/* Bir bölge hangi hareket kalıplarını kaldıramaz. Bireyselleştirme'nin PAIN_RULES.hit'i
   esas; diz ve kalça/kasık için sprint ve yön değiştirme de eklenir (basketbolda en çok
   yükleyen iş), kalça/kasığa Copenhagen/adduktör işi (Groin). */
const AS_HIT={knee:['Squat','Lunge / Unilateral','Jump / Plyo','Sprint / Locomotion'],
  ankle:['Jump / Plyo','Sprint / Locomotion','Squat','Lunge / Unilateral'],
  hamstring:['Hinge','Sprint / Locomotion','Jump / Plyo'],
  hip:['Hinge','Lunge / Unilateral','Rotation','Squat','Groin','Sprint / Locomotion'],
  back:['Hinge','Carry','Rotation','Squat'],shoulder:['Push','Pull','Rotation'],
  wrist:['Push','Pull','Carry'],trunk:['Rotation','Core / Brace','Carry'],neck:['Carry','Jump / Plyo']};
const asConflicts=(region,work)=>{
  const hit=AS_HIT[region]||[];
  const seen=new Set();
  return(work||[]).filter(w=>w.pattern&&hit.includes(w.pattern)&&!seen.has(w.name)&&seen.add(w.name)).map(w=>w.name);
};
function asSquadState(athletes,dk){
  const out={total:(athletes||[]).length,n:0,avg:null,low:[],pain:[],injured:[]};
  const rs=[];
  (athletes||[]).forEach(a=>{
    if(!a)return;
    let d=null;try{d=wvDay(a,dk);}catch(e){d=null;}
    if(d){
      out.n++;
      if(d.readiness!=null){rs.push(d.readiness);if(d.readiness<=2)out.low.push({id:a.id,v:asR1(d.readiness)});}
      if(d.pain&&d.pain.max>=2){
        const regs=(d.pain.list||[]).map(p=>p&&p.region).filter(Boolean);
        out.pain.push({id:a.id,where:regs.slice(0,2).join(', '),regions:[...new Set(regs.map(asRegionOf).filter(Boolean))],max:d.pain.max});
      }
    }
    const inj=asActiveInjuries(a,dk);
    if(inj.length){const i=inj[0];const where=String(i.location||i.area||i.diagnosis||'').trim();
      out.injured.push({id:a.id,where,region:asRegionOf([i.location,i.area,i.diagnosis,i.type].filter(Boolean).join(' ')),
        since:i.sidelinedDate||i.date,ret:i.estimatedReturn||''});}
  });
  out.avg=rs.length?asR1(asMean(rs)):null;
  return out;
}
/* Bir seansa kimin katıldığı: seçili sporcular; liste boşsa takımın hepsi. */
function asParticipants(s,athletes){
  const ids=Array.isArray(s&&s.athletes)?s.athletes.map(x=>typeof x==='object'&&x?x.id:x).filter(Boolean):[];
  return ids.length?(athletes||[]).filter(a=>a&&ids.includes(a.id)):(athletes||[]).filter(Boolean);
}

/* ---- Sporcunun O GÜNKÜ programı ---------------------------------------------------
   Koç her sporcuya aynı programı yazmıyor: sporcunun kendi takviminde (a.days) takım
   seansının kopyası (sourceId), Bireyselleştirme'nin o sporcu için yazdığı sürüm (`indiv`,
   kaynağı srcKey "team:<gün>:<seans>") ya da yalnızca ona yazılmış bir seans olabilir.
   Sporcunun programı: kendi takvimindekiler + ona dokunan ama kendi takviminde karşılığı
   olmayan takım seansları. `individual`: bireyselleştirilmiş ya da kendine ait seansı var. */
function asAthDay(team,a,dk){
  const own=asDaySessions((a&&a.days)||{},dk);
  const covered=new Set();
  own.forEach(s=>{
    if(s.sourceId!=null)covered.add(String(s.sourceId));
    const m=/^team:[^:]+:(.+)$/.exec(String((s.indiv&&s.indiv.srcKey)||''));
    if(m)covered.add(m[1]);
  });
  const fromTeam=asDaySessions((team&&team.days)||{},dk).filter(s=>teamSessionCovers(s,a.id)&&!covered.has(String(s.id)));
  const indiv=own.filter(s=>s.indiv),extra=own.filter(s=>!s.indiv&&s.sourceId==null);
  return{sessions:[...own,...fromTeam],indiv,extra,individual:indiv.length+extra.length>0};
}
const asAthWork=prog=>prog.sessions.filter(s=>sesKind(s)!=='match').flatMap(asSesWork);

/* ---- Maçta kim ne kadar oynadı ----------------------------------------------------
   Süre: maç penceresine koçun yazdığı dakika (match.minutes), yoksa sporcunun check-in'de
   bildirdiği maç süresi. Efor: sporcunun kendi RPE'si (srpeLog: maça bağlı kayıt ya da o
   günün "game" puanı). Gruplar maçın en uzun süresine göre: ≥%60 çok süre alan, <%30 (0
   dahil) az süre alan. Kadroya yazılmayan sporcu oynamadı sayılmaz — kadro dışıdır. */
function asMatchPlay(team,dk){
  const s=asDaySessions((team&&team.days)||{},dk).find(x=>sesKind(x)==='match');
  if(!s)return null;
  const m=s.match||{};const mins=m.minutes||{};
  const squad=asParticipants(s,(team.athletes||[]).filter(Boolean));
  const players=[];
  squad.forEach(a=>{
    const log=(a.srpeLog||[]);
    const own=log.find(e=>e&&e.sessionId===s.id)||log.find(e=>e&&!e.sessionId&&e.date===dk&&
      ((e.gameRPE!==''&&e.gameRPE!=null)||(e.gameDuration!==''&&e.gameDuration!=null)));
    let min=asNum(mins[a.id]);
    if(min==null&&own)min=asNum(own.gameDuration);
    const rpe=own?[own.gameRPE,own.scRPE,own.tpRPE].map(asNum).find(x=>x!=null):null;
    const load=own?(asNum(own.gameLoad)||asNum(own.totalLoad)||(rpe!=null&&min!=null?Math.round(rpe*min):null)):null;
    if(min!=null||rpe!=null)players.push({id:a.id,min,rpe,load});
  });
  const withMin=players.filter(p=>p.min!=null);
  const max=withMin.reduce((x,p)=>Math.max(x,p.min),0);
  const high=max>0?withMin.filter(p=>p.min>=max*0.6):[];
  const low=max>0?withMin.filter(p=>p.min<max*0.3):[];
  const hard=players.filter(p=>p.rpe!=null&&p.rpe>=9);
  return{date:dk,sessionId:s.id,opponent:String(m.opponent||'').trim(),venue:m.venue||'',
    score:(m.scoreFor!==''&&m.scoreFor!=null&&m.scoreAgainst!==''&&m.scoreAgainst!=null)?`${m.scoreFor}-${m.scoreAgainst}`:'',
    squad:squad.length,players,maxMin:max,high,low,hard,hasData:players.length>0};
}
/* Bir günden geriye en yakın maç (en fazla `back` gün önce) — MD+1 / MD+2 planı ona göre. */
function asRecentMatch(team,dk,back){
  for(let i=1;i<=(back||2);i++){const k=asShift(dk,-i);if(asDaySessions(team.days,k).some(s=>sesKind(s)==='match'))return asMatchPlay(team,k);}
  return null;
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
/* Seansın kısa özeti. Maçın süresi/RPE'si, testin süresi/RPE'si yoktur (yukarıya bak):
   maç rakibiyle ve sonucuyla, test seçilen testleriyle anlatılır. */
function asSesBrief(s){
  const k=sesKind(s)||'sc';
  const name=String((s&&s.name)||'').trim()||L('Adsız seans','Untitled session');
  const l=asSesLoad(s);
  if(k==='match'){const m=(s&&s.match)||{};
    return{name,kind:'match',type:'match',region:'',line:sesKindLine(s),opponent:String(m.opponent||'').trim(),venue:m.venue||'',
      score:(m.scoreFor!==''&&m.scoreFor!=null&&m.scoreAgainst!==''&&m.scoreAgainst!=null)?`${m.scoreFor}-${m.scoreAgainst}`:'',
      duration:0,rpe:null,rpeSrc:l.src,au:l.au,ex:0,sets:0};}
  if(k==='test'){const t=asSesTests(s);
    return{name,kind:'test',type:'test',region:'',line:sesKindLine(s),tests:t.map(x=>x.name),testClasses:[...new Set(t.map(x=>x.cls))],
      duration:0,rpe:null,rpeSrc:l.src,au:l.au,ex:0,sets:0};}
  const v=asSesVolume(s);
  return{name,kind:k,type:sessionType(s),region:sesRegion(s)||'',duration:l.dur,rpe:l.rpe,rpeSrc:l.src,au:l.au,ex:v.ex,sets:v.sets};
}
function asEvaluateDay(team,dk,opts){
  const o=opts||{};
  const days=(team&&team.days)||{};
  const athletes=((team&&team.athletes)||[]).filter(Boolean);
  const todayKey=o.todayKey||fmt(today);
  const all=asDaySessions(days,dk);
  /* Değerlendirilen: S&C ve takım antrenmanları (yükleriyle) ve test seansları (testleriyle).
     Maç değerlendirilmez: maç günü, programın değil takvimin kendisidir. */
  const targets=all.filter(s=>!asIsEvent(s));
  const testSes=all.filter(s=>sesKind(s)==='test');
  const f=asLoader(days);
  const matches=asMatches(team);
  const mdx=asMdOf(matches,dk);
  const phase=asPhaseAt(team,dk);
  const loads=asLoadStats(days,dk,f);
  const timing=dk<todayKey?'past':dk===todayKey?'today':'upcoming';
  const base={date:dk,timing,md:mdx.md,mdN:mdx.mdN,next:mdx.next,toNext:mdx.toNext,phase,loads,
    sessions:all.map(asSesBrief)};
  if(!targets.length&&!testSes.length)return{...base,status:'empty',score:null,verdict:null,checks:[]};

  const checks=[];
  const add=(level,id,title,detail,extra)=>{checks.push({level,id,title,detail:detail||'',...(extra||{})});};
  const tl=targets.map(s=>({s,l:asSesLoad(s),b:asSesBrief(s)}));
  const tLoad=tl.reduce((t,x)=>t+x.l.au,0);
  const tMaxRpe=tl.reduce((m,x)=>x.l.dur>0?Math.max(m,x.l.rpe):m,0);
  const tDur=tl.reduce((t,x)=>t+x.l.dur,0);
  const heavyStr=tl.some(x=>x.b.type==='strength'&&x.l.dur>30&&x.l.rpe>=6);
  const isRecovery=tl.length>0&&tl.every(x=>x.b.type==='recovery'||x.l.rpe<=4);
  const typ=loads.typical;
  const tests=testSes.flatMap(asSesTests);
  const nm=[...tl.map(x=>x.b.name),...testSes.map(s=>String(s.name||'').trim()||L('Test','Test'))].join(', ');
  const dayLoad=loads.day;

  if(tl.length){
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
  if(loads.monoCls.key==='high'||loads.monoCls.key==='vhigh')add('watch','mono',L(`Planlanan monotoni alışılmışın üstünde (${monoF2(loads.mono)})`,`Planned monotony is above the usual level (${monoF2(loads.mono)})`),
    L(`Takımın kendi referansı ${monoRange(loads.monoRef)}. Günlük yük dağılımını incele.`,`The squad's own reference is ${monoRange(loads.monoRef)}. Review how the daily load is spread.`));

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

  }

  /* 8) TEST GÜNÜ: hangi testler, maça göre zamanı, sırası */
  if(testSes.length){
    const maximal=asTestsMaximal(tests);
    const CL=AS_TEST_CLASS_L();
    if(!tests.length)add('info','notests',L('Test seansında test seçilmemiş','No tests picked on the test session'),
      L('Hangi testlerin alınacağı seçilince test günü maça ve sporcuların durumuna göre değerlendirilir.',
        'Once the tests are picked, the day is checked against the match and the athletes\' status.'));
    if(maximal&&mdx.mdN===1)add('high','test-md',L('Maç ertesi maksimal test','Maximal testing the day after a match'),
      L('Maçın yorgunluğu sıçrama, sprint ve kuvvet sonuçlarını düşürür; sonuç gerçek kapasiteyi göstermez. Maksimal testleri maçtan en az 72 saat sonraya (MD+3 ya da sonrası) al.',
        'Match fatigue lowers jump, sprint and strength results, so they will not show true capacity. Move maximal tests at least 72 h after the match (MD+3 or later).'));
    else if(maximal&&mdx.mdN===2)add('watch','test-md',L('Maçtan 48 saat sonra maksimal test','Maximal testing 48 h after a match'),
      L('Maçta çok oynayanların sonuçları hâlâ düşük olabilir; onları az süre alanlarla aynı ölçekte yorumlama.',
        'Results of those who played a lot may still be down; do not read them on the same scale as those who played little.'));
    if(maximal&&(mdx.mdN===-1||mdx.mdN===0))add('high','test-pre',L('Maça çok yakın maksimal test','Maximal testing too close to a match'),
      L('Maksimal sıçrama/sprint/kuvvet/kondisyon testleri maç öncesi tazeliği bozar. Testleri MD-3 / MD-4\'e al.',
        'Maximal jump/sprint/strength/conditioning tests cost freshness before the game. Move them to MD-3 / MD-4.'));
    else if(maximal&&mdx.mdN===-2&&tests.some(t=>t.cls==='cond'||t.cls==='strength'))add('watch','test-pre',L('Maça 2 gün kala kondisyon/kuvvet testi','Conditioning/strength test two days out'),
      L('Sıçrama ve sprint testleri MD-2\'de yapılabilir; kondisyon ve maksimal kuvvet testleri daha erken bir güne daha uygun.',
        'Jump and sprint tests can go on MD-2; conditioning and maximal strength tests fit an earlier day.'));
    const cls=[...new Set(tests.map(t=>t.cls))];
    const ordered=AS_TEST_ORDER.filter(c=>cls.includes(c));
    if(ordered.length>=2)add('info','test-order',L('Test sırası','Test order'),
      L(`Yorgunluk bir sonraki testi bozmasın diye: ${ordered.map(c=>CL[c]).join(' → ')}.${cls.includes('cond')?' Kondisyon testi her zaman en sonda.':''}`,
        `So fatigue does not spoil the next test: ${ordered.map(c=>CL[c]).join(' → ')}.${cls.includes('cond')?' The conditioning test always goes last.':''}`));
    if(maximal&&tl.some(x=>x.b.type==='strength'&&x.l.rpe>=7))add('watch','test-str',L('Test günü ağır kuvvet','Heavy strength on a test day'),
      L('Aynı gün ağır kuvvet çalışması test sonuçlarını etkiler; kuvveti testlerden sonra ve hafif tut ya da başka güne al.',
        'Heavy strength work on the same day affects the results; keep it light and after the tests, or move it.'));
  }

  /* 9) SPORCULAR — her sporcu KENDİ programıyla (bireysel program varsa o, yoksa takımınki).
     Sakatlık kaydı açık olmak antrenmandan çıkmak demek değil: çoğu sporcu bireysel /
     rehabilitasyon programıyla çalışır. Uyarı yalnızca sakat (ya da ağrılı) bölgeyi doğrudan
     yükleyen bir egzersiz/test o sporcunun programında görünüyorsa çıkar ve hangisi olduğunu
     söyler. "Programdan çıkar" denmez. */
  const parts=new Map();
  [...targets,...testSes].forEach(s=>asParticipants(s,athletes).forEach(a=>parts.set(a.id,a)));
  athletes.forEach(a=>{if(!parts.has(a.id)&&asDaySessions(a.days||{},dk).some(s=>!asIsEvent(s)||sesKind(s)==='test'))parts.set(a.id,a);});
  const progs=new Map();
  const progOf=a=>{if(!progs.has(a.id))progs.set(a.id,asAthDay(team,a,dk));return progs.get(a.id);};
  const injItems=[],injOk=[];
  [...parts.values()].forEach(a=>{
    const inj=asActiveInjuries(a,dk);if(!inj.length)return;
    const i=inj[0];const where=String(i.location||i.area||i.diagnosis||'').trim();
    const region=asRegionOf([i.location,i.area,i.diagnosis,i.type].filter(Boolean).join(' '));
    const pr=progOf(a);const hits=region?asConflicts(region,asAthWork(pr)):[];
    if(hits.length)injItems.push({id:a.id,region,where,hits:hits.slice(0,4),individual:pr.individual,kind:'injury'});
    else if(pr.individual)injOk.push(a.id);
  });
  if(injItems.length)add('watch','inj-conflict',
    L(`${injItems.length} sakat sporcunun programında sakat bölgeyi yükleyen iş var`,`${injItems.length} injured athlete(s) have work that loads the injured area`),
    L('Sporcu antrenmana devam eder; bireysel programında yalnızca bu hareketleri bölgeyi yüklemeyen bir alternatifle değiştir ya da sağlık ekibiyle doğrula.',
      'The athlete keeps training; in their individual program swap only these movements for an alternative that spares the area, or confirm with the medical staff.'),
    {athletes:injItems.map(x=>x.id),items:injItems});
  if(injOk.length)add('good','inj-ok',L(`${injOk.length} sakat sporcu bireysel programla çalışıyor`,`${injOk.length} injured athlete(s) on an individual program`),
    L('Bireysel programlarında sakat bölgeyi doğrudan yükleyen bir hareket görünmüyor.','Their individual programs show no movement that directly loads the injured area.'),{athletes:injOk});

  /* Ağrı ve hazır oluş: yalnızca bugün ve yarın (check-in o kadar taze). */
  if(dk===todayKey||dk===asShift(todayKey,1)){
    const sq=asSquadState([...parts.values()],todayKey);
    const injIds=new Set(injItems.map(x=>x.id));
    const painItems=[];
    sq.pain.forEach(p=>{
      if(injIds.has(p.id))return;
      const a=parts.get(p.id);const work=asAthWork(progOf(a));
      const hits=[...new Set(p.regions.flatMap(r=>asConflicts(r,work)))];
      if(hits.length)painItems.push({id:p.id,region:p.regions[0],where:p.where,hits:hits.slice(0,4),individual:progOf(a).individual,kind:'pain'});
    });
    if(painItems.length)add('watch','pain-conflict',
      L(`${painItems.length} sporcu ağrı bildirdiği bölgeyi yükleyen işe yazılmış`,`${painItems.length} athlete(s) loaded where they reported pain`),
      L('Bugünkü check-in\'de bildirilen ağrı bölgesi programdaki bu hareketlerle yükleniyor. Bu sporcular için hareketi değiştir ya da yükü düşür.',
        'The pain area reported in today\'s check-in is loaded by these movements. Swap the movement or lower the load for them.'),
      {athletes:painItems.map(x=>x.id),items:painItems});
    const lowIds=sq.low.map(x=>x.id).filter(id=>!injIds.has(id)&&!painItems.some(p=>p.id===id)&&!progOf(parts.get(id)).individual);
    if(lowIds.length)add('watch','ready',L(`${lowIds.length} sporcunun hazır oluşu düşük, programı takımla aynı`,`${lowIds.length} athlete(s) with low readiness on the team program`),
      L('Bugünkü check-in\'e göre hazır oluşları ≤2/5 ve bireysel bir programları yok. Hacmi ya da yoğunluğu onlar için düşür.',
        'Their readiness is ≤2/5 in today\'s check-in and they have no individual program. Lower volume or intensity for them.'),{athletes:lowIds});
  }

  /* 10) MAÇTAN SONRA: kim ne kadar oynadı. MD+1'de çok oynayan toparlanır, az oynayan
     telafi (top-up) yapar; ikisi aynı programdaysa söylenir. */
  if((mdx.mdN===1||mdx.mdN===2)&&mdx.prev){
    const mp=asMatchPlay(team,mdx.prev.date);
    if(mp&&!mp.hasData&&mdx.prev.date<=todayKey)add('info','play-none',L('Maçta oynanan süreler girilmemiş','Match minutes are not entered'),
      L('Sporcuların maçta oynadığı süre ve RPE girilince (maç penceresi ya da check-in) MD+1 / MD+2 planı oyuncu oyuncu değerlendirilir.',
        'Once players\' minutes and RPE are in (match window or check-in), MD+1 / MD+2 is checked player by player.'));
    else if(mp&&mp.hasData&&mdx.mdN===1&&tl.length&&mp.high.length&&mp.low.length){
      const byId=new Map(athletes.map(a=>[a.id,a]));
      const sig=id=>{const a=byId.get(id);if(!a)return'';const pr=progOf(a);
        return pr.sessions.filter(x=>!asIsEvent(x)).map(x=>String(x.id)).sort().join(',')+(pr.individual?'*':'');};
      const hs=new Set(mp.high.map(p=>sig(p.id))),ls=new Set(mp.low.map(p=>sig(p.id)));
      const same=[...hs].some(x=>ls.has(x));
      const grp={high:mp.high.map(p=>p.id),low:mp.low.map(p=>p.id)};
      if(same)add('watch','play-split',L('Çok ve az süre alanlar aynı programda','High- and low-minute players share one program'),
        isRecovery?L(`Maçta az süre alan ${mp.low.length} sporcu maç yükünü almadı; onlara kısa bir telafi (top-up) bloğu ekle: hız/kondisyon ya da kuvvet. Çok oynayan ${mp.high.length} sporcu toparlanmada kalsın.`,
            `${mp.low.length} low-minute player(s) missed the match load; add a short top-up block for them (speed/conditioning or strength). The ${mp.high.length} high-minute player(s) stay on recovery.`)
          :L(`Maçta çok oynayan ${mp.high.length} sporcu bugün toparlanmalı; yoğun iş yalnızca az süre alan ${mp.low.length} sporcuya (telafi). Programı iki gruba ayır.`,
            `The ${mp.high.length} high-minute player(s) should recover today; keep the hard work for the ${mp.low.length} low-minute player(s) as a top-up. Split the program in two.`),
        {groups:grp,maxMin:mp.maxMin});
      else add('good','play-split',L('Program maçtaki süreye göre ayrılmış','The program is split by minutes played'),
        L('Çok oynayanlarla az oynayanların programı farklı.','High- and low-minute players have different programs.'),{groups:grp,maxMin:mp.maxMin});
    }
    if(mp&&mp.hasData&&mp.hard.length&&mdx.mdN<=2)add('info','play-hard',L(`${mp.hard.length} sporcu maçı çok zor algıladı (RPE ≥9)`,`${mp.hard.length} player(s) rated the match very hard (RPE ≥9)`),
      L('Bu sporcuların MD+1 / MD+2 yükünü takımdan bir adım hafif tut.','Keep their MD+1 / MD+2 load a step below the squad.'),{athletes:mp.hard.map(p=>p.id)});
  }

  /* 11) Veri eksikleri — puanı düşürmez, güveni söyler */
  if(tl.some(x=>!x.l.dur))add('info','nodur',L('Süre girilmemiş seans var','A session has no duration'),
    L('Süre olmadan yük hesaplanamaz; değerlendirme eksik kalır.','Without a duration its load cannot be computed, so the check is partial.'));
  if(tl.some(x=>x.l.src==='est'&&x.l.dur>0))add('info','estrpe',L('Yoğunluk tahmini','Intensity is estimated'),
    L('Seansta RPE yazılmamış; yük, seans türünün tipik RPE\'siyle tahmin edildi. Egzersizlere RPE yazarsan değerlendirme kesinleşir.',
      'No RPE is written on the session, so its load is estimated from a typical RPE for its type. Writing RPE on the exercises makes it exact.'));

  const pen=checks.reduce((t,c)=>t+(AS_PEN[c.level]||0),0);
  const score=Math.max(5,Math.min(100,100-pen));
  checks.sort((a,b)=>AS_LV_ORDER[a.level]-AS_LV_ORDER[b.level]);
  return{...base,status:'ok',score,verdict:asVerdict(score),checks:timing==='past'?asRetroChecks(checks):checks,
    target:{names:nm,load:tLoad,maxRpe:tMaxRpe,duration:tDur,sc:tl.length>0,tests:tests.map(t=>t.name)}};
}

/* Geçmiş gün değiştirilemez: o günün bulguları yalnızca KAYITTIR. Uyarı ve dikkat
   bulgularının açıklaması "şunu yap" diye yazıldığı için geçmiş günde düşer; başlık
   (ne oldu) kalır ve bulgu retro olarak işaretlenir. Öneri, haftalık değerlendirmede
   yalnızca bugün ve sonraki günler için yazılır (koçun 15 Aralık isteği). */
function asRetroChecks(checks){
  return(checks||[]).map(c=>({...c,retro:true,detail:(c.level==='high'||c.level==='watch')?'':c.detail}));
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
  let risks=[];try{risks=getAthleteRisks({athletes,days},dk)||[];}catch(e){risks=[];}
  const fit=asEvaluateDay(team,dk,{todayKey:dk});
  const fitTomorrow=asEvaluateDay(team,asShift(dk,1),{todayKey:dk});

  const items=[];
  const add=(level,id,text,extra)=>items.push({level,id,text,...(extra||{})});
  /* Sakatlık kaydı açık olmak kadro dışı demek değil (bireysel programla çalışıyor olabilir):
     bilgi olarak söylenir; uyarı ancak programla çakışma varsa (aşağıda, programdan) gelir. */
  if(squad.injured.length)add('info','injured',L(`${squad.injured.length} sporcunun açık sakatlık kaydı var`,`${squad.injured.length} athlete(s) with an open injury`),{athletes:squad.injured.map(x=>x.id)});
  const lift=(ev,when)=>{if(ev.status!=='ok')return;
    ev.checks.filter(c=>c.id==='inj-conflict'||c.id==='pain-conflict'||c.id==='play-split'&&c.level==='watch'||c.id==='test-md'||c.id==='test-pre').forEach(c=>
      add(c.level==='high'?'high':'watch',c.id+'-'+when,`${when==='t'?L('Bugün','Today'):L('Yarın','Tomorrow')}: ${c.title}`,{athletes:c.athletes,items:c.items,goEval:ev.date}));};
  lift(fit,'t');lift(fitTomorrow,'n');
  const hiRisk=risks.filter(r=>r.severity==='high'&&r.metric!=='mono');
  if(hiRisk.length)add('high','risk',L(`${hiRisk.length} sporcuda yüksek yük uyarısı (ACWR)`,`${hiRisk.length} athlete(s) with a high load warning (ACWR)`),{athletes:hiRisk.map(r=>r.athleteId)});
  if(squad.pain.length)add('watch','pain',L(`${squad.pain.length} sporcu orta/şiddetli ağrı bildirdi`,`${squad.pain.length} athlete(s) reported moderate/severe pain`),{athletes:squad.pain.map(x=>x.id)});
  if(squad.low.length)add('watch','low',L(`${squad.low.length} sporcunun hazır oluşu düşük (≤2/5)`,`${squad.low.length} athlete(s) with low readiness (≤2/5)`),{athletes:squad.low.map(x=>x.id)});
  /* Monotoni sporcunun kendi geçmişine göre okunur: Z ≥ 1 İncele, Z ≥ 2 Öncelikli inceleme.
     Yeterli referansı olmayan sporcu için uyarı çıkmaz. */
  [['priority',L('Öncelikli inceleme','Priority review')],['review',L('İncele','Review')]].forEach(([act,lab])=>{
    const l=risks.filter(r=>r.mono&&r.mono.action===act);if(!l.length)return;
    const cx=[...new Set(l.flatMap(r=>r.mono.combos))].map(monoComboText);
    add('watch','mono-'+act,`${lab}: ${L(`${l.length} sporcunun monotonisi kendi referansının üstünde`,`${l.length} athlete(s) with monotony above their own reference`)}${cx.length?`. ${cx.join(' ')}`:''}`,{athletes:l.map(r=>r.athleteId)});});
  const midRisk=risks.filter(r=>r.severity!=='high'&&r.metric!=='mono');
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
  /* Maç: bugün maç varsa; dün/önceki gün maç olduysa kimin ne kadar oynadığı. */
  const todayMatch=asDaySessions(days,dk).find(s=>sesKind(s)==='match');
  if(todayMatch)add('info','matchday',L(`Bugün maç günü${sesKindLine(todayMatch)?' ('+sesKindLine(todayMatch)+')':''}`,`Match day today${sesKindLine(todayMatch)?' ('+sesKindLine(todayMatch)+')':''}`));
  const play=(mdx.mdN===1||mdx.mdN===2)&&mdx.prev?asMatchPlay(team,mdx.prev.date):null;
  if(play&&play.hasData&&play.high.length)add('info','play',L(`Maçta ${play.high.length} sporcu çok, ${play.low.length} sporcu az süre aldı (en uzun ${play.maxMin} dk)`,
    `${play.high.length} player(s) played a lot, ${play.low.length} little in the match (longest ${play.maxMin} min)`),{goEval:dk});
  else if(play&&!play.hasData)add('info','play',L('Son maçın oyuncu süreleri girilmemiş','Minutes from the last match are not entered'));
  const indivToday=athletes.filter(a=>asAthDay(team,a,dk).individual).map(a=>a.id);
  if(!items.some(x=>x.level==='high'||x.level==='watch'))add('good','clear',L('Kritik bir uyarı yok — plan yolunda.','No critical flags — the plan is on track.'));
  items.sort((a,b)=>AS_LV_ORDER[a.level]-AS_LV_ORDER[b.level]);
  return{date:dk,md:mdx.md,mdN:mdx.mdN,next:mdx.next,toNext:mdx.toNext,prev:mdx.prev,phase,loads,
    today:todayS,tomorrow:tomorrowS,squad,risks,fit,fitTomorrow,items,play,indivToday};
}

/* ---- HAFTALIK PROGRAM ------------------------------------------------------------
   Bir günün değil, o günün haftasının (Pzt–Paz) bütün programına bakar. Her günün
   kendi uygunluğu (asEvaluateDay) zaten hesaplanıyor; hafta düzeyi, tek tek günlerde
   görünmeyen şeyleri ekler: dinlenme günü var mı, kaç zor gün var ve art arda mı,
   haftanın yükü bir önceki haftaya göre ne kadar sıçradı, kuvvet çalışması var mı,
   taper haftasında yük düşüyor mu.
   Haftanın puanı = programlı günlerin uygunluk ortalaması − hafta bulgularının cezası
   (high 15 · watch 6). ACWR ve monotoni her günün puanında zaten var: burada yeniden
   cezalandırılmaz, yalnızca rakam olarak gösterilir. */
const AS_WPEN={high:15,watch:6,good:0,info:0};
function asEvaluateWeek(team,dk,opts){
  const o=opts||{};
  const days=(team&&team.days)||{};
  const todayKey=o.todayKey||fmt(today);
  const ws=fmt(sow(parseD(dk))),we=asShift(ws,6);
  const f=asLoader(days);
  const matches=asMatches(team);
  const phase=asPhaseAt(team,ws);
  const loads=asLoadStats(days,we,f);
  const list=[];
  for(let i=0;i<7;i++){
    const k=asShift(ws,i);
    const ev=asEvaluateDay(team,k,{todayKey});
    const ss=asDaySessions(days,k);
    const hard=asDayHardness(days,k);
    list.push({date:k,wd:i,md:ev.md,mdN:ev.mdN,timing:ev.timing,load:f(k),hard,level:asIntensityLevel(hard),
      match:ss.some(s=>sesKind(s)==='match'),sessions:ev.sessions,status:ev.status,score:ev.score,
      verdict:ev.verdict,checks:ev.checks,
      strength:ss.filter(s=>sesKind(s)!=='match'&&sesKind(s)!=='test'&&sessionType(s)==='strength').length});
  }
  const base={weekStart:ws,weekEnd:we,phase,loads,days:list,
    nextMatch:matches.find(m=>m.date>we)||null,matchesInWeek:list.filter(d=>d.match).map(d=>d.date)};
  const any=list.some(d=>d.sessions.length);
  const scored=list.filter(d=>d.status==='ok');
  const total=list.reduce((t,d)=>t+d.load,0);
  const trainDays=list.filter(d=>d.sessions.length).length;
  const rest=7-trainDays;
  const hardDays=list.filter(d=>d.hard>=7);
  let run=0,maxRun=0;list.forEach(d=>{run=d.hard>=7?run+1:0;maxRun=Math.max(maxRun,run);});
  const strN=list.reduce((t,d)=>t+d.strength,0);
  const stats={total,trainDays,rest,hard:hardDays.length,maxRun,strength:strN,sessions:list.reduce((t,d)=>t+d.sessions.length,0),
    matches:base.matchesInWeek.length,prevWeek:loads.prev7,change:loads.change,
    avgFit:scored.length?Math.round(asMean(scored.map(d=>d.score))):null};
  if(!any)return{...base,status:'empty',score:null,verdict:null,checks:[],stats};

  const checks=[];
  const add=(level,id,title,detail,extra)=>checks.push({level,id,title,detail:detail||'',...(extra||{})});
  const dn=k=>dnL((parseD(k).getDay()+6)%7);

  /* 1) Gözden geçirilmesi gereken günler (cezası günün kendi puanında: burada yalnızca özet) */
  /* Geçmiş gün düzeltilemez: "gözden geçir" yalnızca bugün ve sonrası için söylenir. */
  const ahead=scored.filter(d=>d.timing!=='past');
  const bad=ahead.filter(d=>d.score<60),care=ahead.filter(d=>d.score>=60&&d.score<80);
  if(bad.length)add('high','days-review',L(`${bad.length} günün programı gözden geçirilmeli`,`${bad.length} day(s) need a review`),
    bad.map(d=>`${dn(d.date)}${d.md?` (${d.md})`:''}: ${d.checks.find(c=>c.level==='high')?.title||d.verdict.label}`).join(' · '),
    {dates:bad.map(d=>d.date),noPen:true});
  if(care.length)add('watch','days-care',L(`${care.length} gün dikkatle uygun`,`${care.length} day(s) fit with care`),
    care.map(d=>`${dn(d.date)}${d.md?` (${d.md})`:''}: ${d.checks.find(c=>c.level==='watch'||c.level==='high')?.title||d.verdict.label}`).join(' · '),
    {dates:care.map(d=>d.date),noPen:true});

  /* 2) Dinlenme */
  if(rest===0)add('watch','rest0',L('Haftada dinlenme günü yok','No rest day this week'),
    L('Yedi günün hepsinde seans var. Haftada en az bir tam dinlenme ya da aktif toparlanma günü uyum için gerekli.',
      'Every day has a session. At least one full rest or active-recovery day a week is needed for adaptation.'));

  /* 3) Zor günler: sayısı ve sırası (maç da zor gündür) */
  if(maxRun>=3)add('watch','hardrun',L(`Art arda ${maxRun} zor gün`,`${maxRun} hard days in a row`),
    L('Yüksek yoğunluklu günler (RPE ≥7) arka arkaya. Aralarına hafif bir gün koymak toparlanmayı korur.',
      'High-intensity days (RPE ≥7) run back to back. An easy day between them protects recovery.'));
  if(hardDays.length>=4)add('watch','hardn',L(`Haftada ${hardDays.length} zor gün`,`${hardDays.length} hard days this week`),
    L('Haftada 2–3 zor gün çoğu takım için yeterli; fazlası toparlanmayı zorlar.','2–3 hard days a week is enough for most squads; more strains recovery.'));
  else if(hardDays.length>=1&&hardDays.length<=3&&maxRun<3&&rest>0)add('good','pattern',L('Zor–hafif dağılımı dengeli','A balanced hard–easy pattern'),
    L(`${hardDays.length} zor gün, ${rest} dinlenme günü; zor günler art arda yığılmamış.`,`${hardDays.length} hard day(s), ${rest} rest day(s); hard days are not stacked.`));

  /* 4) Haftanın yükü bir önceki haftaya göre */
  if(loads.prev7>0&&loads.change!=null){
    const pc=Math.round(loads.change*100);
    if(loads.change>0.5)add('high','wjump',L(`Haftalık yük %${pc} arttı`,`Weekly load up ${pc}%`),
      L(`Bu hafta ~${Math.round(total)} AU, geçen hafta ~${Math.round(loads.prev7)} AU. Haftalık artışı %10–30 aralığında tutmak daha güvenli.`,
        `~${Math.round(total)} AU this week against ~${Math.round(loads.prev7)} AU last week. Keeping weekly increases within 10–30% is safer.`));
    else if(loads.change>0.3)add('watch','wjump',L(`Haftalık yük %${pc} arttı`,`Weekly load up ${pc}%`),
      L(`~${Math.round(total)} AU (geçen hafta ~${Math.round(loads.prev7)} AU). Bilinçli bir yüklenme haftası değilse artışı yumuşat.`,
        `~${Math.round(total)} AU (last week ~${Math.round(loads.prev7)} AU). Soften the rise unless this is a deliberate loading week.`));
    else if(loads.change<-0.4&&!(phase.week&&phase.week.taper))add('info','wdrop',L(`Haftalık yük %${-pc} düştü`,`Weekly load down ${-pc}%`),
      L('Planlı bir boşaltma haftası değilse kapasite korunmayabilir.','Unless this is a planned deload, capacity may not be maintained.'));
    else if(loads.change>=-0.4)add('good','wload',L('Haftalık yük artışı kontrollü','Weekly load progression is controlled'),
      L(`~${Math.round(total)} AU (geçen hafta ~${Math.round(loads.prev7)} AU).`,`~${Math.round(total)} AU (last week ~${Math.round(loads.prev7)} AU).`));
  }

  /* 5) Taper */
  if(phase.week&&phase.week.taper&&loads.prev7>0&&total>loads.prev7)add('watch','wtaper',L('Taper haftasında yük artıyor','Load rises in a taper week'),
    L('Plan bu haftayı taper olarak görüyor ama toplam yük geçen haftadan fazla. Hacmi %30–50 düşür, yoğunluğu koru.',
      'The plan marks this as a taper week but the total is above last week. Cut volume by 30–50% and keep intensity.'));

  /* 6) Kuvvet çalışması */
  if(trainDays>=3&&strN===0&&phase.id!=='trans')add('info','nostr',L('Haftada kuvvet seansı yok','No strength session this week'),
    L('Müsabaka döneminde bile haftada 1–2 kısa kuvvet seansı kuvveti korur.','Even in season, 1–2 short strength sessions a week maintain strength.'));
  else if(strN>=1&&base.matchesInWeek.length){
    const late=list.filter(d=>d.strength&&d.mdN!=null&&d.mdN<0&&d.mdN>=-2);
    if(!late.length)add('good','strtime',L('Kuvvet maçtan uzak günlerde','Strength sits away from the match'),
      L('Kuvvet seansları maça 2 günden yakın değil.','No strength session falls within 2 days of the match.'));
  }

  /* Haftada değiştirilebilecek gün kalmadıysa (ya da bulgunun günleri geçmişteyse) hafta
     bulgusu da kayda döner: "şunu yap" yerine ne olduğu yazılır. */
  const open=list.filter(d=>d.timing!=='past');
  const runPast=(()=>{let r=[],best=[];list.forEach(d=>{r=d.hard>=7?[...r,d]:[];if(r.length>best.length)best=r;});
    return best.length>0&&best.every(d=>d.timing==='past');})();
  const RETRO={
    rest0:L('Haftanın yedi gününde de seans vardı.','Every day of the week had a session.'),
    hardrun:L(`Zor günler (RPE ≥7) ${maxRun} gün art arda geldi.`,`Hard days (RPE ≥7) ran ${maxRun} days in a row.`),
    hardn:L(`Haftada ${hardDays.length} zor gün vardı.`,`The week had ${hardDays.length} hard days.`),
    wjump:L(`Bu hafta ~${Math.round(total)} AU, geçen hafta ~${Math.round(loads.prev7)} AU.`,`~${Math.round(total)} AU this week against ~${Math.round(loads.prev7)} AU last week.`),
    wdrop:L(`Bu hafta ~${Math.round(total)} AU, geçen hafta ~${Math.round(loads.prev7)} AU.`,`~${Math.round(total)} AU this week against ~${Math.round(loads.prev7)} AU last week.`),
    wtaper:L('Taper haftasında toplam yük geçen haftadan fazlaydı.','In a taper week the total was above last week.'),
    nostr:L('Hafta kuvvet seansı olmadan geçti.','The week passed without a strength session.')};
  checks.forEach(c=>{
    if(!RETRO[c.id])return;
    if(open.length&&!(c.id==='hardrun'&&runPast))return;
    c.retro=true;c.detail=RETRO[c.id];
  });

  const pen=checks.reduce((t,c)=>t+(c.noPen?0:(AS_WPEN[c.level]||0)),0);
  const avg=stats.avgFit==null?100:stats.avgFit;
  const score=Math.max(5,Math.min(100,avg-pen));
  checks.sort((a,b)=>AS_LV_ORDER[a.level]-AS_LV_ORDER[b.level]);
  return{...base,status:'ok',score,verdict:asVerdict(score),checks,stats};
}

/* ---- Sporcu kodları: yapay zekâya ad gitmez ------------------------------------ */
function asCodebook(athletes){
  const byId=new Map(),byCode=new Map();
  (athletes||[]).filter(Boolean).forEach((a,i)=>{const c=`A${i+1}`;byId.set(a.id,c);byCode.set(c,String(a.name||'').trim()||c);});
  return{code:id=>byId.has(id)?`[${byId.get(id)}]`:null,
    name:c=>byCode.get(c)||null,
    restore:txt=>String(txt||'').replace(/\[A(\d{1,4})\]/g,(m,n)=>byCode.get('A'+n)||m)
      .replace(/\bA(\d{1,4})\b/g,(m,n)=>byCode.get('A'+n)||m)};
}
/* ---- Yapay zekâya giden gerçekler -------------------------------------------------
   Kurallar (asRules) kadar önemli olan, gerçeklerin DOĞRU biçimde gitmesi:
   · Maç: rakip, iç/dış saha, sonuç — süre, RPE, yük YOK (takımın değil sporcunun sayısı).
     Oyuncuların süresi ve RPE'si varsa ayrıca gider (match_play).
   · Test: seçilen testlerin adları — süre, RPE, yük YOK.
   · S&C / takım antrenmanı: süre, RPE (kaynağıyla), yük, egzersizler.
   · Her gün için: geçmiş mi, bugün mü, ileride mi (timing). Geçmiş güne öneri yazılmaz.
   · Bireysel programlar: sporcunun kendi takvimindeki bireyselleştirilmiş / kendine ait seanslar.
   · Sporcular kodludur ([A3]); bulgulardaki sporcu ayrıntıları da kodla gider. */
function asExList(s,cap){
  const out=[];
  ((s&&s.blocks)||[]).forEach(b=>((b&&b.exercises)||[]).forEach(e=>{const n=String((e&&e.name)||'').trim();
    if(n&&out.length<cap)out.push([n,e.sets&&`${e.sets}x${e.reps||''}`,e.rpe&&`RPE ${e.rpe}`,e.load&&`@${e.load}`].filter(Boolean).join(' '));}));
  return out;
}
const asRpeSrc=src=>src==='est'?'estimated from session type':src==='ex'?'from exercise RPEs':src==='au'?'logged':src==='rpe'?'planned session RPE':undefined;
function asSesFact(b){
  if(b.kind==='match')return{session:b.name,kind:'match',opponent:b.opponent||undefined,venue:b.venue||undefined,result:b.score||undefined};
  if(b.kind==='test')return{session:b.name,kind:'test',tests:b.tests&&b.tests.length?b.tests:'no tests picked yet'};
  return{session:b.name,kind:b.kind==='tp'?'team practice':'S&C',type:b.type,region:b.region||undefined,minutes:b.duration||undefined,
    rpe:b.rpe,rpe_source:asRpeSrc(b.rpeSrc),load_au:b.au||undefined,exercises:b.ex||undefined,sets:b.sets||undefined};
}
function asSesFactFull(s,cap){
  const b=asSesBrief(s);const f=asSesFact(b);
  if(b.kind!=='match'&&b.kind!=='test'){const ex=asExList(s,cap==null?12:cap);if(ex.length)f.exercise_list=ex;}
  return f;
}
/* Kısa tek satır (komşu günler için). */
function asSesLine(s){
  const b=asSesBrief(s);
  if(b.kind==='match')return`MATCH${b.opponent?` ${b.venue==='away'?'@':'vs'} ${b.opponent}`:''}${b.score?` (${b.score})`:''}`;
  if(b.kind==='test')return`TEST: ${(b.tests||[]).join(', ')||'tests not picked'}`;
  return`${b.name} (${b.kind==='tp'?'team practice':b.type}${b.duration?`, ${b.duration} min`:''}${b.rpe!=null?`, RPE ${b.rpe}${b.rpeSrc==='est'?' est.':''}`:''})`;
}
/* O gün bireysel programı olan sporcular ve programları. */
function asIndivFacts(team,dk,cb,cap){
  const list=[];let n=0;
  ((team&&team.athletes)||[]).filter(Boolean).forEach(a=>{
    const pr=asAthDay(team,a,dk);if(!pr.individual)return;n++;
    if(list.length>=(cap==null?8:cap))return;
    list.push({athlete:cb.code(a.id),
      program:[...pr.indiv.map(s=>({...asSesFactFull(s,6),individualized_version_of_team_session:true})),...pr.extra.map(s=>({...asSesFactFull(s,6),own_session:true}))]});
  });
  return n?{athletes_with_individual_program:n,shown:list}:undefined;
}
function asCheckFact(c,cb){
  const out={level:c.level,finding:c.title,detail:c.detail||undefined};
  if(c.athletes&&c.athletes.length)out.athletes=c.athletes.map(cb.code).filter(Boolean);
  if(c.items&&c.items.length)out.per_athlete=c.items.map(x=>({athlete:cb.code(x.id),
    [x.kind==='pain'?'pain_area':'injury_area']:x.where||asRegionName(x.region),region:x.region||undefined,
    conflicting_work:x.hits,has_individual_program:!!x.individual}));
  if(c.groups)out.groups={high_minute_players:c.groups.high.map(cb.code),low_minute_players:c.groups.low.map(cb.code),longest_minutes:c.maxMin};
  if(c.dates)out.days=c.dates;
  return out;
}
function asPlayFacts(mp,cb){
  if(!mp)return undefined;
  if(!mp.hasData)return{match_date:mp.date,opponent:mp.opponent||undefined,minutes_entered:false};
  return{match_date:mp.date,opponent:mp.opponent||undefined,result:mp.score||undefined,longest_minutes:mp.maxMin,
    players:mp.players.slice(0,20).map(p=>({athlete:cb.code(p.id),minutes:p.min==null?undefined:p.min,rpe:p.rpe==null?undefined:p.rpe,srpe_au:p.load==null?undefined:p.load})),
    high_minute_players:mp.high.map(p=>cb.code(p.id)),low_minute_players:mp.low.map(p=>cb.code(p.id)),
    rated_very_hard_rpe9plus:mp.hard.map(p=>cb.code(p.id))};
}
function asSquadFacts(sq,cb,team,dk){
  return{checkins:`${sq.n}/${sq.total}`,avg_readiness_1to5:sq.avg,
    low_readiness:sq.low.map(x=>cb.code(x.id)).filter(Boolean),
    pain:sq.pain.map(x=>({athlete:cb.code(x.id),where:x.where||undefined,severity_0to3:x.max})),
    open_injuries:sq.injured.map(x=>({athlete:cb.code(x.id),area:x.where||asRegionName(x.region)||undefined,
      on_individual_program_today:team?asAthDay(team,(team.athletes||[]).find(a=>a&&a.id===x.id)||{id:x.id},dk).individual:undefined}))};
}
function asDayFacts(team,dk,cb,todayKey){
  const ss=asDaySessions(team.days,dk);
  return{date:dk,weekday:dnL((parseD(dk).getDay()+6)%7),timing:dk<todayKey?'past':dk===todayKey?'today':'upcoming',
    sessions:ss.map(s=>asSesFactFull(s,10)),individual_programs:asIndivFacts(team,dk,cb,6)};
}
function asDailyFacts(r,cb,team){
  const ids=a=>(a||[]).map(cb.code).filter(Boolean);
  const t=team||{days:{},athletes:[]};
  const fitF=ev=>ev&&ev.status==='ok'?{score:ev.score,verdict:ev.verdict.label,findings:ev.checks.filter(c=>c.level!=='info'||/^test|^play/.test(c.id)).map(c=>asCheckFact(c,cb))}:undefined;
  return{date:r.date,weekday:dnL((parseD(r.date).getDay()+6)%7),
    season_phase:r.phase.name,week_plan:r.phase.week,match_day_label:r.md,
    next_match:r.next?{date:r.next.date,in_days:r.toNext,name:r.next.name||undefined}:null,
    today:{...asDayFacts(t,r.date,cb,r.date),program_fit:fitF(r.fit)},
    tomorrow:{...asDayFacts(t,asShift(r.date,1),cb,r.date),program_fit:fitF(r.fitTomorrow)},
    last_match_play:asPlayFacts(r.play,cb),
    team_load:{last7_au:Math.round(r.loads.acute),prev7_au:Math.round(r.loads.prev7),change_pct:r.loads.change==null?null:Math.round(r.loads.change*100),
      acwr:asR2(r.loads.acwr),week_monotony:asR2(r.loads.mono),
      note:'S&C and practice loads; a match or test counts only when its load was logged'},
    squad:asSquadFacts(r.squad,cb,t,r.date),
    load_alerts:(r.risks||[]).map(x=>({athlete:cb.code(x.athleteId),reason:x.metric,value:asR2(x.value),severity:x.severity})),
    flags:r.items.map(x=>`${x.level}: ${x.text}`)};
}
function asEvalFacts(ev,team,cb,todayKey){
  const tk=todayKey||fmt(today);
  const around=[];
  for(let i=-2;i<=2;i++){if(!i)continue;const k=asShift(ev.date,i);
    around.push({day_offset:i,date:k,timing:k<tk?'past':k===tk?'today':'upcoming',sessions:asDaySessions(team.days,k).map(asSesLine)});}
  const sq=asSquadState(asParticipantsOfDay(team,ev.date),tk);
  const mp=(ev.mdN===1||ev.mdN===2)?asRecentMatch(team,ev.date,2):null;
  return{...asDayFacts(team,ev.date,cb,tk),match_day_label:ev.md,
    next_match:ev.next?{date:ev.next.date,in_days:ev.toNext}:null,season_phase:ev.phase.name,week_plan:ev.phase.week,
    neighbouring_days:around,previous_match_play:asPlayFacts(mp,cb),
    athletes_status:asSquadFacts(sq,cb,team,ev.date),
    load:{day_au:Math.round(ev.loads.day),typical_day_au:ev.loads.typical==null?null:Math.round(ev.loads.typical),
      acute7_au:Math.round(ev.loads.acute),chronic_weekly_au:Math.round(ev.loads.chronic),acwr:asR2(ev.loads.acwr),week_monotony:asR2(ev.loads.mono)},
    fit_score:ev.score,verdict:ev.verdict&&ev.verdict.label,findings:ev.checks.map(c=>asCheckFact(c,cb))};
}
/* Bir güne katılan sporcular (seanslara atanmış ya da o gün kendi programı olan). */
function asParticipantsOfDay(team,dk){
  const ath=((team&&team.athletes)||[]).filter(Boolean);
  const m=new Map();
  asDaySessions(team.days,dk).filter(s=>sesKind(s)!=='match').forEach(s=>asParticipants(s,ath).forEach(a=>m.set(a.id,a)));
  ath.forEach(a=>{if(asDaySessions(a.days||{},dk).length)m.set(a.id,a);});
  return[...m.values()];
}
/* Haftanın bütün programı. */
function asWeekFacts(wk,team,cb,todayKey){
  const tk=todayKey||fmt(today);
  const sqToday=asSquadState(((team&&team.athletes)||[]).filter(Boolean),tk);
  const canChange=wk.days.filter(d=>d.date>=tk).map(d=>d.date);
  const isPast=d=>d.date<tk;
  return{week:`${wk.weekStart} – ${wk.weekEnd}`,today:tk,season_phase:wk.phase.name,week_plan:wk.phase.week,
    days_open_for_suggestions:canChange,
    next_match_after_week:wk.nextMatch?{date:wk.nextMatch.date,name:wk.nextMatch.name||undefined}:null,
    days:wk.days.map(d=>({...asDayFacts(team,d.date,cb,tk),match_day_label:d.md,intensity:d.level,
      load_au:Math.round(d.load)||undefined,fit_score:d.score==null?undefined:d.score,
      findings:d.status==='ok'&&!isPast(d)?d.checks.filter(c=>c.level!=='good'&&!(c.level==='info'&&/nodur|estrpe/.test(c.id))).map(c=>asCheckFact(c,cb)):undefined,
      what_happened:d.status==='ok'&&isPast(d)?d.checks.filter(c=>c.level!=='info').map(c=>`${c.level}: ${c.title}`):undefined,
      match_play:d.match&&d.date<=tk?asPlayFacts(asMatchPlay(team,d.date),cb):undefined})),
    load:{week_total_au:Math.round(wk.stats.total),previous_week_au:Math.round(wk.stats.prevWeek),
      change_pct:wk.stats.change==null?null:Math.round(wk.stats.change*100),acwr_end_of_week:asR2(wk.loads.acwr),week_monotony:asR2(wk.loads.mono),
      note:'S&C and practice loads; a match or test counts only when its load was logged'},
    summary:{training_days:wk.stats.trainDays,rest_days:wk.stats.rest,hard_days:wk.stats.hard,longest_hard_run:wk.stats.maxRun,
      strength_sessions:wk.stats.strength,matches:wk.stats.matches,average_day_fit:wk.stats.avgFit},
    squad_now:{open_injuries:sqToday.injured.map(x=>({athlete:cb.code(x.id),area:x.where||asRegionName(x.region)||undefined})),
      pain_today:sqToday.pain.map(x=>({athlete:cb.code(x.id),where:x.where||undefined}))},
    week_fit_score:wk.score,verdict:wk.verdict&&wk.verdict.label,
    week_findings:wk.checks.map(c=>c.retro?{...asCheckFact(c,cb),record_only:true}:asCheckFact(c,cb))};
}

/* Kod tarafındaki son bekçi: yapay zekâ yine de haftalık değerlendirmenin "Öneriler"
   bölümünde geçmiş bir güne öneri yazarsa o madde gösterilmez. Yalnızca öneri bölümüne
   bakar; açılış cümlesi ve "Geçen günler" özeti geçmiş günlerden söz edebilir. */
const AS_WD_FULL={tr:['pazartesi','salı','çarşamba','perşembe','cuma','cumartesi','pazar'],
  en:['monday','tuesday','wednesday','thursday','friday','saturday','sunday']};
const AS_WD_SHORT={tr:['pzt','sal','çar','per','cum','cmt','paz'],en:['mon','tue','wed','thu','fri','sat','sun']};
function asDropPastAdvice(text,pastDates){
  const past=(pastDates||[]).map(k=>(parseD(k).getDay()+6)%7);
  if(!text||!past.length)return text||'';
  const names=[];past.forEach(i=>['tr','en'].forEach(lg=>{names.push(AS_WD_FULL[lg][i],AS_WD_SHORT[lg][i]);}));
  const low=t=>t.toLocaleLowerCase('tr');
  const head=/^\s*(\*\*)?\s*(Öneriler|Adjustments)\b/i;
  const end=/^\s*(\*\*)?\s*(Haftanın odağı|Focus of the week|Güçlü yanlar|What works|Geçen günler|The days so far)\b/i;
  const lines=String(text).split('\n');
  let inAdv=false,kept=0,dropped=0,headAt=-1;
  const out=[];
  lines.forEach(ln=>{
    if(head.test(ln)){inAdv=true;headAt=out.length;out.push(ln);return;}
    if(inAdv&&end.test(ln))inAdv=false;
    if(inAdv&&/^\s*[-*•]\s+/.test(ln)){
      const lead=low(ln.replace(/^\s*[-*•]\s+/,'').replace(/[*_`]/g,'').trim());
      const first=lead.split(/[\s,.:;()\/–-]+/)[0];
      /* "Cumartesi" "cuma" ile başlar: yalnızca baştaki kelimenin tamamına bakılır. */
      if(names.includes(first)){dropped++;return;}
      kept++;
    }
    out.push(ln);
  });
  if(dropped&&!kept&&headAt>=0)out.splice(headAt+1,0,L('- Kalan günler için ek öneri yok.','- No further changes for the remaining days.'));
  return out.join('\n');
}

/* ---- ASİSTANIN ANTRENÖRLÜK KURALLARI ----------------------------------------------
   Üç istemin (günlük, gün, hafta) ortak gövdesi. Koçun geri bildirimiyle yazıldı; her
   madde gerçek bir hatayı önler (tahmini maç yükü, sakat sporcuyu programdan çıkarma,
   geçmiş günü değiştirme, testi uydurma...). Bir kural değişirse üç yer birden değişir. */
function asRules(){
  return`HOW TO THINK — you are an experienced S&C coach for a team sport (basketball by default), talking to a colleague. Some athletes are under 18. Your job is to read the facts, interpret them and give concrete, usable advice. The coach decides: you never change a record, program or session yourself; you suggest, the coach does it in the app.
FACTS
- Every number, session, exercise, test and result comes from the FACTS JSON. Never invent, estimate or recompute them. Use the app's scores, ACWR and findings exactly as given. If something you would need is missing (no duration/RPE, no minutes, no check-ins), do not guess; say it once and briefly, only if it blocks a decision.
- If a session's RPE is "estimated from session type", say so when your advice depends on it.
- Do not restate the calendar ("there is a session at…", "60 minutes, RPE 5"). The coach wrote it. Interpret it: what it means and what to do.
TIME
- Every day has "timing": past, today or upcoming. A past day cannot be changed: never suggest cancelling, moving, shortening or converting a past day. Use past days only as context (load already done, minutes played) for today and upcoming days.
- Past days are a record: they carry "what_happened", not findings to act on. Never write a suggestion whose subject is a past day, not even "it would have been better to…". Suggestions are only for the days in "days_open_for_suggestions" (today and later); a finding marked "record_only" is context, not something to fix.
READING THE NUMBERS
- Readiness 1–5, higher is better (mean of sleep, fatigue and muscle soreness); ≤2 is low.
- ACWR: 0.8–1.3 safe; 1.3–1.5 caution; >1.5 sudden spike; <0.8 low load (warn about lost capacity). Early in the season or after a long break ACWR can mislead: say so.
- Monotony is judged only against the squad's or athlete's own 12-week history, never a fixed threshold: comment on it only when a finding or load alert flags it, and never call it an injury or overtraining risk. week_monotony is the PLANNED week. Strain = weekly load × monotony.
- Typical day = median of loaded days over the last 28 days. Day load above 1.3× typical is caution, above 1.6× is high.
- Hard day: RPE ≥7, a match or a maximal test day. Weekly load change of +10–30% is the safe band; above +50% is a spike.
MATCH-WEEK STRUCTURE
- MD-4/MD-3: heavy strength and high intensity. MD-2: lower volume. MD-1: short and sharp (speed/quickness, RPE ≤5). MD: at most ~30 min activation. MD+1: recovery. Strength belongs on days far from the match.
- At least one rest day a week, no three hard days in a row. In a taper week cut volume by 30–50% and keep intensity.
MATCHES
- A match has no team duration, RPE or load. Minutes and effort are individual. Never write a match's minutes, RPE or AU as if it were the team's.
- Before a match: talk about freshness and players with pain or low readiness.
- After a match use match_play: high-minute players (≥60% of the longest minutes) recover on MD+1 (mobility, low intensity, flush); low-minute players (<30%) and DNPs need a top-up (short conditioning/speed or strength) on MD+1 or MD+2. A player who rated the match RPE ≥9 gets a lighter next day. If minutes are not entered, say once that the MD+1 plan cannot be individualised yet.
TEST DAYS
- A test session has no meaningful duration or RPE: never mention them. Judge it by WHICH tests were picked (the "tests" list — use those names only, never call them anything else), the order (screening/mobility → jumps → sprint/COD → strength → conditioning last), timing (maximal tests not on MD+1 or MD-1; ≥72 h after a match), and athletes whose pain or injury area is loaded by those tests (findings with per_athlete).
INJURIES AND PAIN
- An open injury does NOT mean the athlete is out of training: most train on an individual or rehab program. NEVER suggest removing an injured athlete from a session or from the program, and do not tell the coach to "follow up on" an injury in general.
- Mention an injured or sore athlete only when a finding shows conflicting_work for them, and then name the movement and give a region-appropriate swap (e.g. knee: jumps/squats → hip-dominant work such as RDL or hip thrust, upper body, isometrics; ankle: plyometrics/sprints → bike or upper body; hamstring: sprint/hinge → isometrics, squat pattern; shoulder: press/pull → lower body, core; lower back: reduce hinge, carry and rotation loading). If they already have an individual program, judge that program.
- Point out separately pain that is getting worse, lasts more than two days or sits in a joint (knee, ankle, lower back, shoulder), and suggest a physiotherapist or doctor when needed. Never diagnose, never give an injury probability or risk score, never suggest medication or medical treatment.
INDIVIDUAL PROGRAMS
- Athletes may have their own program in their personal calendar (individual_programs). Judge those athletes by their own program, not by the team session, and do not suggest individualising for someone who already has it.
YOUTH
- Do not apply adult load norms directly to under-18 athletes; when age or maturity (PHV) is in the facts, take it into account and keep jump/landing volume in check during growth.
WHEN TO WARN
- ACWR >1.5, monotony flagged above its own reference, readiness ≤2, new or rising pain, rising load for an athlete with an injury record, programmed work that loads a painful or injured area, a maximal test or heavy strength too close to a match, three hard days in a row, no rest day in the week, a weekly jump above 50%, rising load in a taper week.
- Most urgent first: athlete code, reason and number, then one or two concrete options.
STYLE
- Result first, then the reason.
- Each point must be specific and actionable: name the day (weekday + MD label) and, when it is about players, their codes; say exactly what to change (volume, intensity, exercise swap, order, splitting a group). No generic advice like "monitor athletes", "ensure recovery", "communicate with the team".
- Mention missing check-ins at most once and only if it changes a decision today.
- If there is little to say, be brief. Fewer, better points.
- Athletes appear as codes like [A3]: keep the codes exactly as written, never guess names.
- Write in ${asLangName()}. Plain markdown only (bullets and **bold**), no headings, no tables.`;
}
const asLangName=()=>L('Türkçe','English');
function asSystemDaily(){
  return`You are the personal assistant of a strength & conditioning coach inside the CoachOS app. You receive the facts the app computed for TODAY (and tomorrow).
Write the coach's morning briefing:
- one opening sentence: what kind of day this is (match-day label, phase) and the single most important thing,
- 2 to 4 bullets: decisions for today, and for tomorrow only if something must be prepared today,
- a last line starting with "${L('Bugünün odağı:','Today\'s focus:')}".
At most 140 words.

${asRules()}`;
}
function asSystemEval(){
  return`You are the personal assistant of a strength & conditioning coach inside the CoachOS app. The coach asks you to review ONE day of the calendar. You receive the facts: the day's timing, where it sits relative to matches, its program (team sessions, individual programs, tests), the neighbouring days, the athletes' status, the loads and the app's own fit score with its findings.
If the day is upcoming or today, write:
- one sentence on how well the program fits this day, consistent with the app's score,
- 2 to 4 bullets of concrete adjustments, each tied to a finding or a fact; if it already fits, say why and keep changes optional.
If the day is in the past, do not review it on its own and give no suggestions: write one sentence saying the day is covered in the weekly review.
Never change the score. At most 170 words.

${asRules()}`;
}
function asSystemWeek(){
  return`You are the personal assistant of a strength & conditioning coach inside the CoachOS app. The coach asks you to review the WHOLE WEEK. You receive every day (Mon–Sun) with its timing (past/today/upcoming), match-day label, sessions and exercises, tests, individual programs, intensity, load and the app's fit score and findings; plus the week totals, the season phase and the app's weekly score.
Evaluate the week as a whole. Write, in this order:
- one or two sentences on how the week is built around the match(es) and the phase, consistent with the app's weekly score,
- **${L('Geçen günler','The days so far')}** (only if some days are past): 1–2 bullets on how the past days went as a whole (load, intensity pattern, match minutes) and what that means for the rest of the week. This is a record, not advice: no suggestion for a past day,
- **${L('Güçlü yanlar','What works')}**: 1–2 bullets,
- **${L('Öneriler','Adjustments')}**: 2–5 bullets, ONLY for the days in "days_open_for_suggestions", each STARTING with that day's weekday name (+ MD label) and a concrete change. If every remaining day already fits, say so in one bullet. If no day of the week is left, give 1–2 bullets for next week instead, starting with "${L('Gelecek hafta','Next week')}",
- a last line starting with "${L('Haftanın odağı:','Focus of the week:')}".
Judge the distribution across the week (hard–easy pattern, match-day structure, strength placement, rest, individual programs), not each day in isolation. Never change the scores. At most 230 words.

${asRules()}`;
}

/* ---- Yapay zekâ çağrısı -----------------------------------------------------------
   Koçun Yapay Zekâ ayarı Claude'u kendi anahtarıyla seçmişse o; yoksa sunucudaki Gemini
   (anahtar istemez, ücretsiz kotayla). */
function asAiEngine(ai){
  /* Koç kendi model hesabını bağladıysa (665, yalnız bu cihazda) her şey o modelle yazılır. */
  const own=aiByokGet();
  if(own)return{p:'byok',conn:own,key:own.key,model:own.model,label:aiByokLabel(own)};
  const p=aiProviderOf(ai),key=aiKeyOf(ai);
  if(p==='anthropic'&&key&&key!==AI_SERVER_KEY){const id=aiModelOf(ai);
    const m=(AIC_PROVIDERS.anthropic.models||[]).find(x=>x.id===id);return{p:'anthropic',key,model:id,label:'Claude '+((m&&m.label)||id)};}
  const id=p==='gemini'?aiModelOf(ai):GEMINI_SEED_MODELS[0].id;
  return{p:'gemini',key:AI_SERVER_KEY,model:id,label:asGeminiLabel(id)};
}
const asGeminiLabel=id=>{const m=GEMINI_SEED_MODELS.find(x=>x.id===id);return(m&&m.label)||id;};
/* {text, label}: label is the model that actually answered (Gemini may fall back). */
async function asAsk(ai,system,facts){
  const e=asAiEngine(ai);
  const msgs=[{role:'user',content:'FACTS (JSON):\n'+JSON.stringify(facts)}];
  if(e.p==='byok'){const r=await aiByokAskFallback(e.conn,system,msgs,{maxTokens:3000,temperature:0.4});
    return{text:r.text,label:r.fellBack?aiByokModelLabel(e.conn.p,r.model):e.label};}
  if(e.p==='anthropic')return{text:await askCoach(e.key,e.model,system,msgs,{maxTokens:3000,effort:'low'}),label:e.label};
  const r=await askGeminiFallback(e.model,system,msgs,{maxTokens:2000,temperature:0.4});
  return{text:r.text,label:asGeminiLabel(r.model)};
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
    const p=asAsk(ai,system,facts).then(r=>{
      const v={text:String((r&&r.text)||'').trim(),sig,at:Date.now(),model:r&&r.label};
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
let _asState={pref:null,enabled:false,open:false,tab:'chat',evalDate:null,uid:null};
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
  if(k==='plug')return<svg {...P}><path d="M9 7V3M15 7V3"/><path d="M6 7h12v4a6 6 0 0 1-12 0z"/><path d="M12 17v4"/></svg>;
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
        strokeDasharray={c} strokeDashoffset={c*(1-v/100)} transform={`rotate(-90 ${sz/2} ${sz/2})`} strokeLinecap="butt"/>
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
/* Seans satırı. Maçın ve testin süresi/yükü gösterilmez: maç rakibiyle, test testleriyle. */
function AsSessionRow({s}){
  const col=(SESSION_COLORS[s.kind==='match'?'match':s.type]||SESSION_COLORS.practice).c;
  const meta=s.kind==='match'?(s.line||L('Maç','Match'))
    :s.kind==='test'?((s.tests&&s.tests.length)?s.tests.join(' · '):L('test seçilmemiş','no tests picked'))
    :`${s.duration?L(`${s.duration} dk`,`${s.duration} min`):'—'}${s.au?` · ~${Math.round(s.au)} AU`:''}`;
  return(<div className={`as-ses${s.kind==='test'?' as-ses-test':''}`}>
    <i style={{background:col}}/>
    <span className="as-ses-n">{s.name}</span>
    <span className="as-ses-m" title={meta}>{meta}</span>
  </div>);
}
/* Bulgunun sporcu sporcu ayrıntısı: kim, hangi bölge, programındaki hangi hareket. */
function AsCheckExtra({c,athletes}){
  const nm=id=>{const a=(athletes||[]).find(x=>x&&x.id===id);return a?String(a.name||'—'):'—';};
  if(c.items&&c.items.length)return(<ul className="as-sub">{c.items.map(x=><li key={x.id}>
    <b>{nm(x.id)}</b><span className="as-sub-r">{x.where||asRegionName(x.region)}</span>
    <span className="as-sub-h">{x.hits.join(', ')}</span>
    {x.individual&&<em>{L('bireysel program','individual program')}</em>}</li>)}</ul>);
  if(c.groups)return(<div className="as-grp">
    <div><span>{L('Çok süre','High minutes')}</span><AsAthleteChips ids={c.groups.high} athletes={athletes}/></div>
    <div><span>{L('Az süre','Low minutes')}</span><AsAthleteChips ids={c.groups.low} athletes={athletes}/></div></div>);
  return<AsAthleteChips ids={c.athletes} athletes={athletes}/>;
}
/* Yapay zekâ yorumu kartı: yükleniyor / hata / metin / "veri değişti". `noCta`: kart boşken
   hiçbir şey çizmez (düğmeyi çağıran kendisi koyar — haftanın "Değerlendir"i gibi). */
function AsAiCard({ai,restore,title,emptyCta,auto,noCta,clean}){
  const txt=ai.text?(clean?clean(restore(ai.text)):restore(ai.text)):'';
  const idle=!ai.busy&&!ai.err&&!txt;
  if(idle&&!auto&&noCta)return null;
  return(<div className={`as-ai${ai.busy?' busy':''}`} aria-live="polite">
    <div className="as-ai-h"><span className="as-ai-mark"><AsIcon k="spark" size={12}/></span>
      <b>{title}</b>
      {ai.text&&!ai.busy&&<button type="button" className="as-ib as-ib-sm" onClick={()=>ai.run()} title={L('Yeniden yaz','Rewrite')} aria-label={L('Yeniden yaz','Rewrite')}><AsIcon k="refresh" size={13}/></button>}
    </div>
    {ai.busy&&<div className="as-ai-load" role="status"><span/><span/><span/><em>{L('Asistan inceliyor…','The assistant is reviewing…')}</em></div>}
    {ai.busy&&<div className="as-skel" aria-hidden="true"><i/><i/><i/></div>}
    {!ai.busy&&ai.err&&<div className="as-ai-err" role="alert">{ai.err}
      <button type="button" className="btn sec sm" onClick={()=>ai.run()}>{L('Tekrar dene','Try again')}</button></div>}
    {!ai.busy&&!ai.err&&txt&&<>
      {ai.stale&&<button type="button" className="as-stale" onClick={()=>ai.run()}><AsIcon k="refresh" size={12}/> {L('Program değişti — yeniden değerlendir','The program changed — review again')}</button>}
      <div className="as-ai-txt" dangerouslySetInnerHTML={{__html:recMd(txt)}}/>
      <div className="as-ai-f">{L('Sayılar CoachOS\'tan; yorum yapay zekâdan','Numbers from CoachOS; commentary by AI')}{ai.model?` · ${ai.model}`:''}{ai.at?` · ${new Date(ai.at).toLocaleTimeString(REPORT_LANG==='tr'?'tr-TR':'en-GB',{hour:'2-digit',minute:'2-digit'})}`:''}</div>
    </>}
    {idle&&!auto&&<button type="button" className="btn as-cta" onClick={()=>ai.run()}><AsIcon k="spark" size={14}/> {emptyCta}</button>}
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
  const facts=useMemo(()=>asDailyFacts(r,cb,team),[r,cb,team]);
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
      <h4>{L('Öncelikler','Priorities')}</h4>
      <ul className="as-checks">{r.items.map((it,i)=><li key={it.id+i} className={`as-check as-t-${it.level}`}>
        <span className="as-lv">{LV[it.level]}</span>
        <div className="as-check-b">
          <div className="as-check-t">{it.text}</div>
          <AsCheckExtra c={it} athletes={athletes}/>
          {it.goEval&&<button type="button" className="as-link" onClick={()=>goEval(it.goEval)}>{L('Programı değerlendir','Check the program')} →</button>}
        </div>
      </li>)}</ul>
    </section>

    <AsAiCard ai={comment} restore={cb.restore} title={L('Asistanın yorumu','The assistant\'s take')} auto/>

    <section className="as-sec">
      <h4>{L('Bugün','Today')}{r.fit.status==='ok'&&<button type="button" className={`as-pill as-t-${r.fit.verdict.tone}`} onClick={()=>goEval(todayKey)}>{L('Uygunluk','Fit')} {r.fit.score}</button>}</h4>
      {r.today.length?r.today.map((s,i)=><AsSessionRow key={i} s={s}/>):<div className="as-empty">{L('Takvimde seans yok.','No sessions on the calendar.')}</div>}
      <h4 className="as-h-sub">{L('Yarın','Tomorrow')}{r.fitTomorrow.status==='ok'&&<button type="button" className={`as-pill as-t-${r.fitTomorrow.verdict.tone}`} onClick={()=>goEval(asShift(todayKey,1))}>{L('Uygunluk','Fit')} {r.fitTomorrow.score}</button>}</h4>
      {r.tomorrow.length?r.tomorrow.map((s,i)=><AsSessionRow key={i} s={s}/>):<div className="as-empty">{L('Takvimde seans yok.','No sessions on the calendar.')}</div>}
      <button type="button" className="as-link" onClick={()=>goEval(todayKey)}>{L('Haftanın programını değerlendir','Evaluate the week\'s program')} →</button>
    </section>

  </div>);
}

const AS_MN_S={tr:['Oca','Şub','Mar','Nis','May','Haz','Tem','Ağu','Eyl','Eki','Kas','Ara'],en:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']};
function asRange(a,b){
  const M=AS_MN_S[REPORT_LANG==='tr'?'tr':'en'];const x=parseD(a),y=parseD(b);
  return x.getMonth()===y.getMonth()?`${x.getDate()}–${y.getDate()} ${M[y.getMonth()]} ${y.getFullYear()}`
    :`${x.getDate()} ${M[x.getMonth()]} – ${y.getDate()} ${M[y.getMonth()]} ${y.getFullYear()}`;
}
const asTone=s=>s==null?'info':s>=80?'good':s>=60?'watch':'high';

/* Haftanın yedi günü: gün, tarih, maça göre yer, yük çubuğu ve günün uygunluk puanı. */
/* Haftanın yedi günü: gün, tarih, maça göre yer, yoğunluğa göre renkli çubuk ve günün uygunluk
   puanı. Çubuğun rengi günün en zor işinin yoğunluğu (düşük / orta / yüksek; maç ve maksimal
   test yüksek), boyu yük; yükü girilmemiş maç ve testte boyu yoğunluktan. */
function AsWeekStrip({wk,sel,todayKey,onPick}){
  const max=Math.max(1,...wk.days.map(x=>x.load));
  const LVL={low:L('Düşük','Low'),mod:L('Orta','Moderate'),high:L('Yüksek','High'),none:L('Dinlenme','Rest')};
  return(<><div className="as-week" role="group" aria-label={L('Haftanın günleri','Days of the week')}>
    {wk.days.map(d=>{const s=d.date===sel;
      const h=d.load>0?Math.max(10,Math.round(d.load/max*100)):d.hard>0?Math.round(d.hard*10):0;
      return<button type="button" key={d.date} className={`as-wd${s?' sel':''}${d.match?' match':''}${d.date===todayKey?' today':''}${d.timing==='past'?' past':''}`}
        onClick={()=>onPick(d.date)} aria-pressed={s}
        title={`${fdL(d.date)} · ${L('yoğunluk','intensity')}: ${LVL[d.level]}${d.load>0?` · ${Math.round(d.load)} AU`:''}${d.score!=null?' · '+L('uygunluk','fit')+' '+d.score:''}`}>
        <span className="as-wd-n">{dnL(d.wd)}</span>
        <span className="as-wd-d">{parseD(d.date).getDate()}</span>
        <span className="as-wd-bar"><i className={`lv-${d.level}`} style={{height:`${h}%`}}/></span>
        <span className={`as-wd-md${d.mdN===0?' as-t-high':''}`}>{d.match?L('MAÇ','MATCH'):(d.md||'·')}</span>
        <span className={`as-wd-s as-t-${d.score==null?'none':asTone(d.score)}`}>{d.score==null?(d.sessions.length?'—':''):d.score}</span>
      </button>;})}
  </div>
  <div className="as-legend" aria-hidden="true"><span><i className="lv-low"/>{LVL.low}</span><span><i className="lv-mod"/>{LVL.mod}</span><span><i className="lv-high"/>{LVL.high}</span>
    <span className="as-legend-n">{L('Rakam: günün uygunluğu','Number: day fit')}</span></div></>);
}

/* Haftanın büyük "Değerlendir" düğmesi: yorum yokken birincil, varken yeniden değerlendir. */
function AsEvalButton({ai,label,hint}){
  const has=!!ai.text;
  return(<button type="button" className={`as-go${has?' done':''}${ai.stale?' stale':''}`} onClick={()=>ai.run()} disabled={ai.busy}>
    <span className="as-go-i">{ai.busy?<span className="as-spin" aria-hidden="true"/>:<AsIcon k={has?'refresh':'spark'} size={18}/>}</span>
    <span className="as-go-t"><b>{ai.busy?L('Değerlendiriliyor…','Reviewing…'):has?(ai.stale?L('Program değişti — yeniden değerlendir','Program changed — review again'):L('Yeniden değerlendir','Review again')):label}</b>
      <em>{hint}</em></span>
  </button>);
}

function AsCheckList({checks,athletes,onDate}){
  const LV=AS_LV_LABEL();
  return(<ul className="as-checks">{checks.map((c,i)=><li key={c.id+i} className={`as-check as-t-${c.level}`}>
    <span className="as-lv">{LV[c.level]}</span>
    <div className="as-check-b"><div className="as-check-t">{c.title}</div>{c.detail&&<div className="as-check-d">{c.detail}</div>}
      <AsCheckExtra c={c} athletes={athletes}/>
      {onDate&&c.dates&&c.dates.length>0&&<div className="as-chips">{c.dates.map(k=><button type="button" key={k} className="as-chip as-chip-b" onClick={()=>onDate(k)}>{dnL((parseD(k).getDay()+6)%7)} {parseD(k).getDate()}</button>)}</div>}
    </div>
  </li>)}</ul>);
}

function AsEval({team,user,ai,dateKey,setDate,openDay,todayKey}){
  const wk=useMemo(()=>asEvaluateWeek(team,dateKey,{todayKey}),[team,dateKey,todayKey]);
  const ev=wk.days.find(d=>d.date===dateKey)||null;
  const dayEv=useMemo(()=>asEvaluateDay(team,dateKey,{todayKey}),[team,dateKey,todayKey]);
  const athletes=team.athletes||[];
  const cb=useMemo(()=>asCodebook(athletes),[athletes]);
  const wFacts=useMemo(()=>wk.status==='ok'?asWeekFacts(wk,team,cb,todayKey):null,[wk,team,cb,todayKey]);
  const isPastDay=dateKey<todayKey;
  /* Geçmiş güne yapay zekâ önerisi istenmez: o günün yorumu haftalık değerlendirmede. */
  const dFacts=useMemo(()=>dayEv.status==='ok'&&!isPastDay?asEvalFacts(dayEv,team,cb,todayKey):null,[dayEv,team,cb,todayKey,isPastDay]);
  const pastDates=useMemo(()=>wk.days.filter(d=>d.date<todayKey).map(d=>d.date),[wk,todayKey]);
  const cleanWeek=useCallback(t=>asDropPastAdvice(t,pastDates),[pastDates]);
  const weekAi=useAsAi({cacheKey:`week|${user.uid}|${team.id}|${wk.weekStart}|${REPORT_LANG}`,facts:wFacts,system:asSystemWeek(),ai,auto:false});
  const dayAi=useAsAi({cacheKey:`eval|${user.uid}|${team.id}|${dateKey}|${REPORT_LANG}`,facts:dFacts,system:asSystemEval(),ai,auto:false});
  const thisWeek=wk.weekStart===fmt(sow(parseD(todayKey)));
  const st=wk.stats;
  return(<div className="as-body">
    <div className="as-dnav">
      <button type="button" className="as-ib" onClick={()=>setDate(asShift(dateKey,-7))} aria-label={L('Önceki hafta','Previous week')}><AsIcon k="left"/></button>
      <div className="as-dnav-d"><span>{thisWeek?L('Bu hafta','This week'):L('Hafta','Week')}</span><b>{asRange(wk.weekStart,wk.weekEnd)}</b></div>
      <button type="button" className="as-ib" onClick={()=>setDate(asShift(dateKey,7))} aria-label={L('Sonraki hafta','Next week')}><AsIcon k="right"/></button>
    </div>
    {(wk.phase.name||st.matches>0||(wk.phase.week&&wk.phase.week.taper))&&<div className="as-tags as-tags-c">
      {wk.phase.name&&<span className="as-tag">{wk.phase.name}</span>}
      {wk.phase.week&&wk.phase.week.taper&&<span className="as-tag as-t-info">Taper</span>}
      {st.matches>0&&<span className="as-tag as-t-high">{L(`${st.matches} maç`,`${st.matches} match${st.matches>1?'es':''}`)}</span>}
      {!st.matches&&wk.nextMatch&&<span className="as-tag">{L('Sonraki maç','Next match')} · {fdL(wk.nextMatch.date)}</span>}
    </div>}
    <AsWeekStrip wk={wk} sel={dateKey} todayKey={todayKey} onPick={setDate}/>

    {wk.status==='empty'?<div className="as-blank">
      <AsIcon k="cal" size={28}/>
      <b>{L('Bu hafta için program yok','No program this week')}</b>
      <span>{L('Takvime antrenman yaz; asistan haftanın akışını maça, yüke ve dinlenmeye göre değerlendirir.',
        'Write sessions on the calendar; the assistant reviews the week against the match, the load and rest.')}</span>
      {openDay&&<button type="button" className="btn sec sm" onClick={()=>openDay(dateKey)}>{L('Bu günü takvimde aç','Open this day in the planner')}</button>}
    </div>:<>
      <section className="as-sec">
        <h4>{L('Haftalık uygunluk','Weekly fit')}</h4>
        <div className={`as-score as-t-${wk.verdict.tone}`}>
          <AsRing score={wk.score} tone={wk.verdict.tone}/>
          <div className="as-score-b">
            <div className="as-score-v">{wk.verdict.label}</div>
            <div className="as-score-s">{L(`Günlerin ortalaması ${st.avgFit==null?'—':st.avgFit}`,`Day average ${st.avgFit==null?'—':st.avgFit}`)}{wk.checks.some(c=>!c.noPen&&(c.level==='high'||c.level==='watch'))?L(' · hafta bulguları düşüldü',' · weekly findings deducted'):''}</div>
          </div>
        </div>
        <div className="as-stats as-stats-4">
          <div className="as-stat"><span>{L('Haftalık yük','Week load')}</span><b>{Math.round(st.total)}<small>AU</small></b>
            <em className={st.change!=null&&st.change>0.3?'as-c-watch':''}>{st.prevWeek>0?`${L('geçen hf.','vs last')} ${asPct(st.change)}`:L('geçen hafta yok','no last week')}</em></div>
          <div className="as-stat"><span>{L('Antrenman','Training')}</span><b>{st.trainDays}<small>/7</small></b>
            <em className={st.rest===0?'as-c-watch':''}>{L(`${st.rest} dinlenme`,`${st.rest} rest`)}</em></div>
          <div className={`as-stat${st.maxRun>=3||st.hard>=4?' as-t-watch':''}`}><span>{L('Zor gün','Hard days')}</span><b>{st.hard}</b>
            <em>{L(`${st.strength} kuvvet seansı`,`${st.strength} strength`)}</em></div>
          <div className={`as-stat as-t-${asAcwrTone(wk.loads.acwr)}`}><span>ACWR</span><b>{wk.loads.acwr==null?'—':asR2(wk.loads.acwr).toFixed(2)}</b>
            <em>{wk.loads.mono!=null?L(`plan. monotoni ${monoF2(wk.loads.mono)}`,`planned monotony ${monoF2(wk.loads.mono)}`):L('hafta sonu','end of week')}</em></div>
        </div>
      </section>

      <AsEvalButton ai={weekAi} label={L('Değerlendir','Evaluate')}
        hint={L('Yapay zekâ haftayı bütün olarak inceler: geçen günlerin özeti, bugün ve sonrası için öneri','AI reviews the week as a whole: how the past days went, and suggestions for today and the days ahead')}/>
      <AsAiCard ai={weekAi} restore={cb.restore} title={L('Haftalık değerlendirme','Weekly review')} noCta clean={cleanWeek}/>

      {wk.checks.length>0&&<section className="as-sec">
        <h4>{L('Haftanın bulguları','Weekly findings')}</h4>
        <AsCheckList checks={wk.checks} athletes={athletes} onDate={setDate}/>
      </section>}

      <section className="as-sec as-day">
        <h4>{L('Seçili gün','Selected day')}<span className="as-h-note">{dnL((parseD(dateKey).getDay()+6)%7)} {fdL(dateKey)}{ev&&ev.md?` · ${ev.md}`:''}{dateKey===todayKey?' · '+L('bugün','today'):dateKey<todayKey?' · '+L('geçmiş','past'):''}</span></h4>
        {isPastDay&&dayEv.status==='ok'&&<div className="as-past">{L('Geçmiş bir gün: bulgular yalnızca kayıt için, bu güne öneri verilmez. Haftanın bütünü ve bugünden sonrası için öneriler yukarıdaki haftalık değerlendirmede.',
          'A past day: the findings are only a record and this day gets no suggestions. The whole week, and suggestions for today onwards, are in the weekly review above.')}</div>}
        {dayEv.status==='empty'?<div className="as-empty as-empty-row">
          <span>{ev&&ev.match?L('Maç günü — değerlendirilecek S&C programı yok.','Match day — no S&C program to check.'):L('Bu gün için S&C programı yok.','No S&C program on this day.')}</span>
          {openDay&&<button type="button" className="as-link" onClick={()=>openDay(dateKey)}>{L('Takvimde aç','Open in planner')} →</button>}
        </div>:<>
          <div className={`as-dayhead as-t-${dayEv.verdict.tone}`}>
            <AsRing score={dayEv.score} tone={dayEv.verdict.tone} size={48}/>
            <div className="as-score-b">
              <div className="as-score-v as-score-v-sm">{dayEv.verdict.label}</div>
              <div className="as-score-n" title={dayEv.target&&dayEv.target.names}>{dayEv.target&&dayEv.target.names}</div>
              <div className="as-score-s">{dayEv.target&&[dayEv.target.sc&&L(`${Math.round(dayEv.target.load)} AU · ${dayEv.target.duration} dk`,`${Math.round(dayEv.target.load)} AU · ${dayEv.target.duration} min`),
                dayEv.target.tests.length&&L(`Testler: ${dayEv.target.tests.join(', ')}`,`Tests: ${dayEv.target.tests.join(', ')}`)].filter(Boolean).join(' · ')}</div>
            </div>
          </div>
          <AsCheckList checks={dayEv.checks} athletes={athletes}/>
          <div className="as-row-act">
            {openDay&&<button type="button" className="as-link" onClick={()=>openDay(dateKey)}>{L('Programı takvimde düzenle','Edit the program in the planner')} →</button>}
          </div>
          {!isPastDay&&<AsAiCard ai={dayAi} restore={cb.restore} title={L('Günün değerlendirmesi','Day review')}
            emptyCta={L('Bu günü değerlendir','Evaluate this day')}/>}
        </>}
      </section>
    </>}
  </div>);
}

/* Paneli açan düğme (panel kapalıyken köşede). Öncelikli uyarı varsa üstünde sayı. */
function AsLauncher({count,onOpen}){
  return <button type="button" className="ag-launch" onClick={onOpen} aria-label={L('Asistan koçu aç','Open assistant coach')} title={L('Asistan koç','Assistant coach')}>
    <AgentMark/>{count>0?<b>{count}</b>:<i><AgentIcon k="chat" size={15}/></i>}
  </button>;
}

function AsPanel({team,user,ai,ctxDate,openDay,onClose,chat}){
  const st=useAsStore();
  const todayKey=fmt(new Date());
  const evalDate=st.evalDate||ctxDate||todayKey;
  const ref=useRef(null);
  const [closing,setClosing]=useState(false);
  const close=()=>setClosing(true);
  useEffect(()=>{
    if(!closing)return;
    const timer=setTimeout(onClose,window.matchMedia('(prefers-reduced-motion: reduce)').matches?0:180);
    return()=>clearTimeout(timer);
  },[closing]);
  useEffect(()=>{
    const esc=e=>{if(e.key==='Escape'&&!document.querySelector('.modal-bg'))close();};
    window.addEventListener('keydown',esc);
    ref.current?.focus();
    return()=>window.removeEventListener('keydown',esc);
  },[]);
  return(<aside className={'as-panel ag-panel'+(closing?' ag-out':'')} role="dialog" aria-modal="false" aria-label={L('Asistan koç','Assistant coach')} tabIndex={-1} ref={ref}>
    <div className="ag-head">
      <AgentMark/>
      <div><b>{L('Asistan Koç','Assistant Coach')}</b><small>{team.setup.teamName||'CoachOS'}</small></div>
      {chat.messages.length>0&&<button onClick={()=>{chat.reset();asSet({tab:'chat'});}} className="as-ib" title={L('Yeni sohbet','New chat')} aria-label={L('Yeni sohbet','New chat')}><AgentIcon k="plus"/></button>}
      <button type="button" className="as-ib" onClick={close} title={L('Küçült','Minimize')} aria-label={L('Küçült','Minimize')}><AgentIcon k="minus"/></button>
    </div>
    <div className="ag-tabs">
      {[[ 'chat','chat',L('Sohbet','Chat') ],['daily','sun',L('Günlük rapor','Daily report')],['eval','check',L('Plan kontrolü','Plan review')]].map(([id,icon,title])=>
        <button key={id} type="button" aria-pressed={st.tab===id} onClick={()=>asSet({tab:id})}><AgentIcon k={icon} size={16}/>{title}</button>)}
    </div>
    {st.tab==='chat'?<AgentChat team={team} todayKey={todayKey} chat={chat}/>:
    <div className="as-scroll">
      {st.tab==='daily'
        ?<AsDaily team={team} user={user} ai={ai} todayKey={todayKey} goEval={d=>asSet({tab:'eval',evalDate:d})}/>
        :<AsEval team={team} user={user} ai={ai} todayKey={todayKey} dateKey={evalDate} setDate={d=>asSet({evalDate:d})} openDay={openDay}/>}
    </div>}
  </aside>);
}

function AgentDock(props){
  const st=useAsStore(),chat=useAgentChat(props);
  return st.open?<AsPanel {...props} chat={chat} onClose={()=>{asSet({open:false});requestAnimationFrame(()=>document.querySelector('.ag-launch')?.focus());}}/>
    :<AsLauncher count={props.count} onOpen={()=>asOpen('chat')}/>;
}

/* App'in altına bir kez. Ayar kapalıysa hiçbir şey çizmez (yalnızca ayarı dinler).
   Açıksa: siteye her girişte (tarayıcı sekmesi başına bir kez) günlük raporla açılır —
   koç "girişte otomatik aç"ı kapatmadıysa. Panel kapalıyken köşede düğme durur. */
function AssistantRoot({sync,data,team,view,dayKey,calDate,openDay,edit,visit}){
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
  return <AgentDock key={JSON.stringify([uid,sync.v2?.ws,team.id,team.activeSeasonId])} team={team} user={user} ai={data.ai} customTests={data.customTests}
    ctxDate={ctxDate} openDay={goDay} count={flags} edit={edit} visit={visit}/>;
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
/* ---- Ayarlar → S&C Asistanı → Model bağlantısı (665) ----------------------------------
   Koç kendi Gemini / Claude / ChatGPT / OpenRouter anahtarını bağlar. "Bağlan" anahtarı
   sağlayıcının model listesini isteyerek doğrular; geçerliyse bu cihaza kaydedilir ve
   asistan o modelle konuşur. Anahtar senkronlanmaz, sunucuya gitmez. */
function AsModelConnect({user}){
  const uid=user.uid;
  const conn=useAiByok(uid);
  const[pick,setPick]=useState(null);
  const[key,setKey]=useState('');
  const[busy,setBusy]=useState('');
  const[err,setErr]=useState('');
  const[models,setModels]=useState(null);
  const[test,setTest]=useState('');
  const ctrl=useRef(null);
  useEffect(()=>()=>{if(ctrl.current)ctrl.current.abort();},[]);
  const run=async(what,fn)=>{
    if(ctrl.current)ctrl.current.abort();
    const c=new AbortController();ctrl.current=c;
    setErr('');setBusy(what);
    try{await fn(c.signal);}
    catch(e){if(!c.signal.aborted)setErr(String((e&&e.message)||e));}
    finally{if(ctrl.current===c){ctrl.current=null;setBusy('');}}
  };
  const connect=e=>{e.preventDefault();const p=pick,k=key.trim();if(!p||!k)return;
    run('connect',async signal=>{
      const list=await aiByokModels(p,k,signal);
      const P=AI_BYOK_PROVIDERS[p];
      const m=P.models.find(x=>list.some(y=>y.id===x.id))||list[0]||P.models[0];
      const hit=list.find(y=>y.id===m.id);
      aiByokSave(uid,{p,key:k,model:m.id,label:(hit&&hit.label)||m.label||''});
      setModels({p,list});setPick(null);setKey('');setTest('');
    });};
  const loadModels=()=>{if(!conn||busy||(models&&models.p===conn.p))return;
    run('models',async signal=>{setModels({p:conn.p,list:await aiByokModels(conn.p,conn.key,signal)});});};
  const choose=id=>{if(!conn)return;const all=[...((models&&models.p===conn.p&&models.list)||[]),...AI_BYOK_PROVIDERS[conn.p].models];
    const m=all.find(x=>x.id===id);setErr('');setTest('');
    try{aiByokSave(uid,{...conn,model:id,label:(m&&m.label)||''});}catch(e){setErr(String(e.message||e));}};
  const tryIt=()=>{if(!conn)return;setTest('');
    run('test',async signal=>{const r=await aiByokAskFallback(conn,'You are a strength & conditioning assistant. Answer in one short sentence.',
      [{role:'user',content:L('Merhaba! Bağlantı çalışıyor mu? Türkçe tek cümleyle yanıtla.','Hello! Is the connection working? Reply in one short sentence.')}],{maxTokens:1024,signal});
      setTest(r.fellBack?{text:r.text.slice(0,300),why:r.fellBack.message,model:r.model}:{text:r.text.slice(0,300)});});};
  const cut=()=>{if(ctrl.current)ctrl.current.abort();try{aiByokSave(uid,null);}catch(e){}setModels(null);setTest('');setErr('');};
  const P=conn&&AI_BYOK_PROVIDERS[conn.p];
  const opts=conn?(()=>{const live=models&&models.p===conn.p?models.list:null;const base=live&&live.length?live:P.models;
    return base.some(m=>m.id===conn.model)?base:[{id:conn.model,label:aiByokLabel(conn)},...base];})():[];
  const F=pick&&AI_BYOK_PROVIDERS[pick];
  return(<div className="as-conn">
    <div className="as-conn-h">
      <span className="as-conn-ic"><AsIcon k="plug" size={15}/></span>
      <div><b>{L('Model bağlantısı','Model connection')}</b>
        <span>{conn?L(`Asistan senin ${P.vendor} hesabınla konuşuyor. Anahtar yalnızca bu cihazda saklanır.`,`The assistant talks through your ${P.vendor} account. The key stays on this device only.`)
          :L(`Şu an CoachOS sunucusundaki ${asGeminiLabel(GEMINI_SEED_MODELS[0].id)} kullanılıyor. Kendi API anahtarını bağlarsan asistan koç seçtiğin modelle konuşur.`,
             `The assistant uses ${asGeminiLabel(GEMINI_SEED_MODELS[0].id)} on the CoachOS server. Connect your own API key to talk through the model you choose.`)}</span></div>
    </div>
    {conn?<div className="as-conn-on">
      <div className="as-conn-id"><span className={`as-conn-logo as-p-${conn.p}`}>{P.label.slice(0,1)}</span>
        <div><b>{P.label}</b><span>{L('Anahtar','Key')} <code>{aiByokMask(conn.key)}</code></span></div></div>
      <label className="as-conn-model"><span>{L('Model','Model')}</span>
        <select value={conn.model} onFocus={loadModels} onMouseDown={loadModels} onChange={e=>choose(e.target.value)} disabled={busy==='connect'}>
          {opts.map(m=><option key={m.id} value={m.id}>{m.label&&m.label!==m.id?`${m.label} · ${m.id}`:m.id}</option>)}
        </select>
        {busy==='models'&&<small>{L('Modeller yükleniyor…','Loading models…')}</small>}
      </label>
      <div className="as-conn-act">
        <button type="button" className="btn sec sm" onClick={tryIt} disabled={!!busy}>{busy==='test'?L('Deneniyor…','Testing…'):L('Bağlantıyı dene','Test connection')}</button>
        <button type="button" className="btn sec sm" onClick={cut}>{L('Bağlantıyı kes','Disconnect')}</button>
      </div>
    </div>
    :<div className="as-conn-grid" role="group" aria-label={L('Sağlayıcı seç','Choose a provider')}>
      {AI_BYOK_IDS.map(id=>{const X=AI_BYOK_PROVIDERS[id];return(
        <button key={id} type="button" className={`as-conn-p ${pick===id?'on':''}`} aria-pressed={pick===id}
          onClick={()=>{setPick(pick===id?null:id);setKey('');setErr('');}}>
          <span className={`as-conn-logo as-p-${id}`}>{X.label.slice(0,1)}</span>
          <span><b>{X.label}</b><small>{X.vendor===X.label?L(X.note[0],X.note[1]):X.vendor}</small></span>
          <em>{pick===id?L('Seçildi','Selected'):L('Bağla','Connect')}</em>
        </button>);})}
    </div>}
    {F&&!conn&&<form className="as-conn-form" onSubmit={connect}>
      <label htmlFor="as-conn-key">{L(`${F.label} API anahtarı`,`${F.label} API key`)}</label>
      <div className="as-conn-row">
        <input id="as-conn-key" type="password" value={key} onChange={e=>setKey(e.target.value)} placeholder={F.placeholder}
          autoComplete="off" spellCheck={false} autoFocus disabled={busy==='connect'}/>
        <button type="submit" className="btn" disabled={!key.trim()||busy==='connect'}>{busy==='connect'?L('Doğrulanıyor…','Verifying…'):L('Bağlan','Connect')}</button>
        <button type="button" className="btn sec" onClick={()=>{if(ctrl.current)ctrl.current.abort();setPick(null);setKey('');setErr('');}}>{L('Vazgeç','Cancel')}</button>
      </div>
      <p className="as-conn-hint">{L('Anahtarı al:','Get a key:')} <a href={F.keyUrl} target="_blank" rel="noopener noreferrer">{F.keyWhere}</a> · {L(F.note[0],F.note[1])}
        {' '}{L('Anahtar bu cihazda, bu hesaba özel saklanır; ekip arkadaşlarınla paylaşılmaz.','The key is stored on this device for this account only; it is not shared with your staff.')}</p>
    </form>}
    {test&&test.why&&<div className="as-conn-warn" role="status">
      <span>{test.why} {L(`Asistan bu durumda aynı anahtarla otomatik olarak ${aiByokModelLabel(conn.p,test.model)} modeline geçiyor.`,
        `In that case the assistant switches to ${aiByokModelLabel(conn.p,test.model)} automatically with the same key.`)}</span>
      <button type="button" className="btn sec sm" onClick={()=>{choose(test.model);}}>{L(`${aiByokModelLabel(conn.p,test.model)} modelini seç`,`Use ${aiByokModelLabel(conn.p,test.model)}`)}</button></div>}
    {test&&<div className="as-conn-ok" role="status"><AsIcon k="check" size={14}/> <span>{test.text}</span></div>}
    {err&&<div className="as-err" role="alert">{err}</div>}
  </div>);
}
function AssistantSettingsCard({sync}){
  const st=useAsStore();
  const user=sync&&sync.user;
  const own=useAiByok(user&&user.uid);
  const[modal,setModal]=useState(false);
  const[busy,setBusy]=useState(false);
  const[err,setErr]=useState('');
  if(!user)return null;
  const on=!!(st.pref&&st.pref.on&&st.uid===user.uid);
  const autoOpen=!st.pref||st.pref.autoOpen!==false;
  const save=async p=>{setErr('');setBusy(true);try{await asSavePref(user.uid,p);}catch(e){setErr(String((e&&e.message)||e));}finally{setBusy(false);}};
  const eng=asAiEngine(null);
  /* Durum (anahtar + hesap) ve otomatik açma seçeneği başlığın sağında. Anahtarın kendisi
     açıp kapatır: açıkken tıklayınca kapanır, kapalıyken hesap doğrulama penceresini açar. */
  const toggle=()=>{if(busy)return;if(on)save({on:false});else setModal(true);};
  return(<div className="panel su-panel as-set">
    <div className="as-set-top">
      <div className="as-set-intro">
        <h2><span className="as-mark as-mark-sm"><AsIcon k="spark" size={12}/></span> {L('S&C Asistanı','S&C Assistant')}</h2>
        <p className="su-lead">{L('Koç simgesinden sohbeti aç. Takımını analiz et, sporcu takvimine seans ekle veya sakatlık bildir.',
          'Open the coach icon to review your team, add individual sessions or log an injury.')}</p>
      </div>
      <div className="as-set-side">
        <div className="as-set-row">
          <div className="as-set-st">
            <button type="button" role="switch" aria-checked={on} className={`as-sw ${on?'on':''}`} onClick={toggle} disabled={busy}
              aria-label={on?L('Asistanı kapat','Turn the assistant off'):L('Asistanı aç','Turn the assistant on')}
              title={on?L('Kapatmak için tıkla','Click to turn off'):L('Açmak için tıkla','Click to turn on')}><i/></button>
            <div><b>{on?L('Açık','On'):L('Kapalı','Off')}</b><span>{on?L(`${user.email||''} hesabına bağlı`,`Tied to ${user.email||''}`):L('Açmak için hesabınla doğrulaman gerekir','Verify with your account to turn it on')}</span></div></div>
        </div>
        {on&&<label className="as-chk"><input type="checkbox" checked={autoOpen} disabled={busy} onChange={e=>save({autoOpen:e.target.checked})}/>
          {L('Siteye girdiğimde günlük raporu otomatik aç','Open the daily report automatically when I open the site')}</label>}
      </div>
    </div>
    <div className="as-feat">
      <div><AsIcon k="sun"/><b>{L('Günlük rapor','Daily report')}</b><span>{L('Maça kalan gün, yük, ACWR, check-in\'ler, sakat ve ağrılı sporcular, bugünün öncelikleri.','Days to the match, load, ACWR, check-ins, injured and sore athletes, today\'s priorities.')}</span></div>
      <div><AsIcon k="check"/><b>{L('Program uygunluğu','Program fit')}</b><span>{L('Programı takvime göre 0–100 puanlar: maça yakınlık, günün yükü, üst üste zor günler, taper.','Scores the program 0–100 against the calendar: match proximity, day load, hard days in a row, taper.')}</span></div>
      <div><AsIcon k="shield"/><b>{L('Gizlilik ve maliyet','Privacy and cost')}</b><span>{L(`Komutlar cihazda işlenir. AI yorumu için mesajın ve seçili verilerin özeti ${eng.label} modeline gider${own?` (${AI_BYOK_PROVIDERS[own.p].vendor} hesabın, ücret senin hesabından)`:''}. Kadro adları kodlanır. Kimlik bilgisi yazma.`,`Commands run locally. AI commentary sends your message and selected summaries to ${eng.label}${own?` (your ${AI_BYOK_PROVIDERS[own.p].vendor} account, billed to you)`:''} with roster names coded. Avoid identifying details.`)}</span></div>
    </div>
    <AsModelConnect user={user}/>
    {err&&<div className="as-err" role="alert">{err}</div>}
    {modal&&<AsEnableModal user={user} onClose={()=>setModal(false)} onDone={()=>{setModal(false);asOpen('chat');}}/>}
  </div>);
}
