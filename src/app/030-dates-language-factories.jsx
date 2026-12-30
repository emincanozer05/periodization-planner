/* =========================================================
   DATE HELPERS
   Storage: YYYY-MM-DD (ISO). Display: DD/MM/YYYY (fd()).
   ========================================================= */
const pad=n=>String(n).padStart(2,'0');
const fmt=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const fd=s=>{if(!s)return'';const[y,m,d]=s.split('-');return`${d}/${m}/${y}`;};
/* fd() in reverse: DD/MM/YYYY typed by a coach → the ISO string we store.
   Returns '' for anything that isn't a real calendar date, so a half-typed value
   never overwrites a good one. */
const pdmy=t=>{const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((t||'').trim());if(!m)return'';
  const d=+m[1],mo=+m[2],y=+m[3];if(mo<1||mo>12||d<1||d>31)return'';
  const dt=new Date(y,mo-1,d);
  return(dt.getFullYear()===y&&dt.getMonth()===mo-1&&dt.getDate()===d)?fmt(dt):'';};
const fdLong=s=>{if(!s)return'';const d=parseD(s);return`${DN[(d.getDay()+6)%7]}, ${d.getDate()} ${MN[d.getMonth()]} ${d.getFullYear()}`;};
const parseD=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const addD=(d,n)=>{const x=new Date(d);x.setDate(x.getDate()+n);return x};
const diffD=(a,b)=>Math.round((parseD(b)-parseD(a))/86400000);
const sow=d=>{const x=new Date(d);const day=(x.getDay()+6)%7;x.setDate(x.getDate()-day);return x};
const wk=d=>fmt(sow(d));
const today=new Date();
/* `today` was fixed when the page loaded, so a tab or installed app left open past
   midnight kept working on the day before: a sheet opened on Friday read Saturday as
   Friday — the day after Thursday's game, MD+1, when it was already MD+2. The object is
   kept (the whole app holds a reference to it) and moved forward in place once the
   calendar day has changed. */
function rollToday(){const n=new Date();if(fmt(n)===fmt(today))return false;today.setTime(n.getTime());return true;}
/* A date picker that opened on today keeps following today: when the day turns over
   while the page is open (or the tab comes back the next morning), a picker still
   sitting on the old day moves with it. A day the coach picked by hand is left alone. */
function useFollowToday(setDate){
  const seen=useRef(fmt(today));
  useEffect(()=>{
    const tick=()=>{rollToday();const now=fmt(today),prev=seen.current;if(now===prev)return;
      seen.current=now;setDate(d=>d===prev?now:d);};
    const onVis=()=>{if(document.visibilityState==='visible')tick();};
    const id=setInterval(tick,60000);
    document.addEventListener('visibilitychange',onVis);window.addEventListener('focus',tick);
    return()=>{clearInterval(id);document.removeEventListener('visibilitychange',onVis);window.removeEventListener('focus',tick);};
  },[]);
}
/* Kayıt kimliği: zaman (sıralama ve okunurluk için, eskisiyle aynı önek) + 10 rastgele karakter.
   Birden çok kişi aynı takıma aynı anda kayıt eklediğinde iki kimliğin çakışması iki kaydı tek belgede
   birleştirirdi (senkron analizi K10): rastgele kısım kriptografik kaynaktan, 36^10 ≈ 3,7·10^15 seçenek.
   Eski kimlikler aynen kalır; biçim yalnızca uzadı (Firestore belge adı sınırının çok altında). */
const _uidRand=n=>{
  let r='';
  try{const a=new Uint8Array(n);crypto.getRandomValues(a);for(let i=0;i<n;i++)r+=(a[i]%36).toString(36);}
  catch(e){while(r.length<n)r+=Math.random().toString(36).slice(2);r=r.slice(0,n);}
  return r;
};
const uid=()=>Date.now().toString(36)+_uidRand(10);

/* ===== App language (global TR/EN switch — drives the whole UI and every print
   output). Persisted to localStorage and reactive: any component that calls
   useAppLang() re-renders the instant it changes, so switching language updates
   the page immediately with no reload. ===== */
const LANG_KEY='coachos_lang';
/* Kayıtlı bir tercih yoksa tarayıcının dili: Türkçe bir tarayıcıda giriş sayfası Türkçe açılır.
   Kayıtlı tercihi olan herkes için hiçbir şey değişmez. */
let REPORT_LANG=(()=>{try{const s=localStorage.getItem(LANG_KEY);if(s==='tr'||s==='en')return s;}catch(e){}
  try{if(/^tr\b/i.test(navigator.language||''))return'tr';}catch(e){}return'en';})();
const _langSubs=new Set();
/* Keep <html lang> on the active language: CSS text-transform:uppercase is
   locale-aware, and without this every uppercased Turkish label loses its dotted
   capital — "işaretli" comes back as "ISARETLI" instead of "İŞARETLİ". */
function _syncDocLang(){try{document.documentElement.lang=REPORT_LANG;}catch(e){}}
_syncDocLang();
function setReportLang(l){
  if(l!=='tr'&&l!=='en')return;
  if(l===REPORT_LANG)return;
  REPORT_LANG=l;
  try{localStorage.setItem(LANG_KEY,l);}catch(e){}
  _syncDocLang();
  _langSubs.forEach(fn=>{try{fn();}catch(e){}});
}
// Subscribe a component to language changes so the whole tree re-renders live.
/* Tema: yalnızca koyu (Studio). Açık tema kaldırıldı; eskiden seçilmiş bir açık tema tercihi
   <head>'deki küçük betikte siliniyor (00-head.html). `useAppTheme` grafiklerin renk seçimi için
   duruyor ve her zaman 'dark' döner. */
function getTheme(){return 'dark';}
function useAppTheme(){return 'dark';}
function useAppLang(){
  const[,force]=useState(0);
  useEffect(()=>{const fn=()=>force(x=>x+1);_langSubs.add(fn);return()=>_langSubs.delete(fn);},[]);
  return REPORT_LANG;
}
const MN_EN=['January','February','March','April','May','June','July','August','September','October','November','December'];
const MN_TR=['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];
const DN_EN=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const DN_TR=['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
// Long date in the active report language: "7 June 2026" / "7 Haziran 2026"
function fdL(ds){if(!ds)return'';const d=parseD(ds);const M=REPORT_LANG==='tr'?MN_TR:MN_EN;return `${d.getDate()} ${M[d.getMonth()]} ${d.getFullYear()}`;}
function dnL(i){return (REPORT_LANG==='tr'?DN_TR:DN_EN)[i];}
// Pick a value by language: tr(...) helper returns the right string of a {tr,en} pair
function L(tr,en){return REPORT_LANG==='tr'?tr:en;}
/* Runs fn with every L() reading English, whatever the page is showing — for output
   that is always English (the individualization JSON handed to an outside model).
   Synchronous only: the language is restored before anything else can run. */
function diInEnglish(fn){
  const prev=REPORT_LANG;REPORT_LANG='en';
  try{return fn();}finally{REPORT_LANG=prev;}
}

/* =========================================================
   FACTORIES
   ========================================================= */
const EX=()=>({name:'',sets:'',reps:'',duration:'',tempo:'',rpe:'',load:'',rest:'',description:'',notes:'',superset:'',phase:'',pattern:'',plane:'',image:'',link:''});
/* Only http(s) links are ever stored/rendered — keeps `javascript:` and friends out of the
   printed document's href, and quotes out of the attribute. Returns '' for anything else. */
const safeURL=u=>{const s=String(u==null?'':u).trim();
  return/^https?:\/\//i.test(s)?s.replace(/"/g,'%22').replace(/'/g,'%27').replace(/</g,'%3C').replace(/>/g,'%3E'):'';};
// "https://www.youtube.com/watch?v=x" → "youtube.com", for a compact link label on the sheet.
const linkLabel=u=>{try{return new URL(u).hostname.replace(/^www\./,'');}catch(_){return'link';}};
/* Library auto-add bridge — the App registers a setter so the program editor can push a
   newly-typed exercise name into the shared library (data.exercises) without prop-threading. */
let _libAdd=null;
function registerLibAdd(fn){_libAdd=fn;}
function addExerciseToLibrary(name){const nm=(name||'').trim();if(nm&&_libAdd)_libAdd(nm);}
/* Atletron wordmark, inlined as a data URI. Every printout and PDF is written into a fresh
   about:blank window: a relative "logo.png" has no base URL to resolve against there, and a
   network fetch would race window.print(). A quantized 640px PNG (~4 KB) keeps it cheap. */
const ATLETRON_LOGO='data:image/png;base64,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';
/* Active team's logo (data URL, uploaded in the Teams tab), mirrored here so the print and
   PDF builders can brand their header. Same reason as the bridge above: a printout is fired
   from several places (day view, session editor, templates) and none of them should have to
   carry the team down as a prop. Empty string when the team has no logo — the header then
   renders exactly as before. */
let _teamLogo='';
let _clubName='';
function registerTeamLogo(src){_teamLogo=typeof src==='string'?src:'';}
function teamLogo(){return _teamLogo;}
/* The club the crest belongs to, so a printed or shared sheet can sign itself the way
   the sidebar does rather than with a picture and no name. */
function registerClubName(n){_clubName=typeof n==='string'?n.trim():'';}
function clubNameNow(){return _clubName;}
/* Shared library entries (name + type + movement pattern + cover image + video link),
   mirrored here so the deeply-nested exercise editor can drive its picker without
   prop-threading: the left pane lists exercises, the right pane the categories they belong
   to, and picking a row copies the library's cover/link onto the program's exercise. */
let _libItems=[];
/* The library's version, and the tables listening to it: a program table re-reads what the
   library says about its exercises (Kategori · Tür · Yön) the moment the library changes. */
let _libVer=0;
const _libSubs=new Set();
function setLibItems(a){_libItems=Array.isArray(a)?a:[];_libVer++;_libSubs.forEach(f=>{try{f(_libVer);}catch(e){}});}
function getLibItems(){return _libItems;}
function useLibVersion(){
  const[v,setV]=useState(_libVer);
  useEffect(()=>{_libSubs.add(setV);setV(_libVer);return()=>{_libSubs.delete(setV);};},[]);
  return v;
}
/* Replace a previously auto-added exercise name with the box's latest value, so
   editing/clearing a field doesn't leave the old (or partial) name in the library. */
let _libReplace=null;
function registerLibReplace(fn){_libReplace=fn;}
function replaceExerciseInLibrary(oldName,newName){if(_libReplace)_libReplace(oldName,newName);}
/* Movement pattern + execution, remembered against the exercise ITSELF rather than
   against the row it was typed on. The pair is tagged once on any program — the
   calendar's session editor or an athlete's individualization sheet — stored on the
   library entry, and handed back the next time that exercise is written anywhere, so
   the same exercise is never re-tagged sheet after sheet.

   Only a real pattern is written back: clearing the pair on one program leaves the
   library alone, because a row emptied on one sheet is not a statement about the
   exercise everywhere else. The library card is where the pair is cleared for good. */
let _libTags=null;
function registerLibTags(fn){_libTags=fn;}
function rememberExerciseTags(name,pattern,plane,dir){
  const nm=(name||'').trim();
  if(nm&&String(pattern||'').trim()&&_libTags)_libTags(nm,pattern,plane||'',dir||'');
}
/* The coach set an exercise's Kategori · Tür on a program row: that IS the exercise's filing
   now, so the library card takes it — even a card already on a shelf — and every program
   table showing the exercise follows it (they align to the library). The picker's copy is
   patched at once as well, so a table re-reading the library before the App has rebuilt it
   does not put the old filing back for a moment. */
function setExerciseTags(name,pattern,plane,dir){
  const nm=(name||'').trim(),pat=String(pattern||'').trim();
  if(!nm||!pat)return;
  const lo=nm.toLowerCase();
  const tag={type:pat,subType:plane||'',dir:dir||'',exPattern:pat,exPlane:plane||''};
  const i=_libItems.findIndex(it=>(it.name||'').trim().toLowerCase()===lo);
  setLibItems(i<0?[..._libItems,{name:nm,sub:[],image:'',pic:'',link:'',desc:'',action:'',...tag}]
    :_libItems.map((it,j)=>j===i?{...it,...tag}:it));
  if(_libTags)_libTags(nm,pat,plane||'',dir||'',true);
}
/* The picture the coach puts on a program row, remembered against the exercise ITSELF
   the same way its pattern / execution are — write the exercise into the next program
   and the picture comes back, instead of being pasted again sheet after sheet.

   It rides along as `planImage`, beside the `thumb` the library page sets from its own
   Program Image control: both are this same picture, `planImage` is the one a program row
   wrote, and the picker reads it first. Neither is a cover — the library card is left to
   the exercise's video.

   Clearing the picture on a row clears the remembered one too — unlike a cleared tag,
   removing a picture is a statement about the picture, not about one sheet's copy. */
let _libImage=null;
function registerLibImage(fn){_libImage=fn;}
function rememberExerciseImage(name,url){
  const nm=(name||'').trim();
  if(nm&&_libImage)_libImage(nm,typeof url==='string'?url:'');
}
/* The link the coach puts on a program row, remembered against the exercise ITSELF as its
   video link (the library's own), so the next program that names this exercise fills it in.
   Only an exercise with no link yet takes one: a link already on the library card is the
   card's, and a row's own different link stays on that row. A name the library has never
   seen is added carrying the link, exactly as typing it would. */
let _libLink=null;
function registerLibLink(fn){_libLink=fn;}
function rememberExerciseLink(name,url){
  const nm=(name||'').trim(),u=safeURL(url);
  if(nm&&u&&_libLink)_libLink(nm,u);
}
/* The link the library holds for an exercise, '' when it has none. */
function libLinkOf(name){
  const lo=String(name||'').trim().toLowerCase();
  if(!lo)return'';
  const hit=getLibItems().find(it=>(it.name||'').trim().toLowerCase()===lo);
  return(hit&&hit.link)||'';
}
/* A block is either strength & conditioning work (`kind:'sc'` — the exercise grid this app
   has always had) or ball practice (`kind:'ball'` — the same grid, but each row is a court
   drill carrying a diagram and a clip instead of a barbell prescription). Both keep their
   rows in `exercises`, so everything that already walks a session — the printout, the day
   drawer, the volume stats, the library's usage counts, the template saver — reads a ball
   block without knowing it is one. A block saved before ball practice existed has no
   `kind` at all and is S&C, which is what it was. */
const BLK=(n,kind)=>({id:uid(),name:n,kind:kind==='ball'?'ball':'sc',exercises:[kind==='ball'?BALL_EX():EX()]});
const blkKind=b=>(b&&b.kind==='ball')?'ball':'sc';
/* ---- The phases of a session, inside one block ----------------------------
   A practice is written in phases — the warm-up that prepares it, the work it exists
   for, and the cool-down that closes it. Saying so used to cost three separate blocks,
   each repeating the whole session's details and each assigned on its own. A block
   carries the phases itself now: `block.phases` lists the sections open on it, and
   every exercise says which one it belongs to (`ex.phase`).

   A block with no section open is the flat list it has always been, so every session
   written before this reads and prints exactly as it did. Closing a section never
   deletes work either: its exercises stay in the block and go back to being unplaced. */
/* The three sections older sessions were written in. They are still read — a block
   that carries them keeps its names — but a new phase is the coach's own: "+ Faz Ekle"
   opens a section with a name of the coach's choosing, and a programme loaded from JSON
   opens one per block it brings. */
const BLK_PHASES=['hazirlik','ana','soguma'];
const BLK_PHASE_LBL={hazirlik:['Hazırlık Bölümü','Preparation'],ana:['Ana Bölüm','Main Phase'],soguma:['Soğuma','Cool Down']};
const BLK_PHASE_NOTE={hazirlik:['ısınma · aktivasyon · hareketlilik','warm-up · activation · mobility'],
  ana:['seansın asıl işi','the work the session exists for'],
  soguma:['toparlanma · esneme · nefes','recovery · stretching · breathing']};
/* A phase id as stored: the three legacy keys in their canonical spelling, anything
   else (a phase the coach opened) as written. */
const phKey=v=>{const t=String(v==null?'':v).trim();if(!t)return'';const lo=t.toLowerCase();return BLK_PHASES.includes(lo)?lo:t;};
/* A phase's name: the one the coach gave it on this block, else the legacy section's. */
const blkPhaseLbl=(p,b)=>{const n=b&&b.phaseNames&&b.phaseNames[p];
  if(n&&String(n).trim())return String(n).trim();
  return BLK_PHASE_LBL[p]?L(BLK_PHASE_LBL[p][0],BLK_PHASE_LBL[p][1]):'';};
const blkPhaseNote=(p,b)=>{if(b&&b.phaseNames&&String(b.phaseNames[p]||'').trim())return'';
  return BLK_PHASE_NOTE[p]?L(BLK_PHASE_NOTE[p][0],BLK_PHASE_NOTE[p][1]):'';};
/* The sections open on a block, in the order the coach opened them (the running order). */
const blkPhases=b=>{const a=Array.isArray(b&&b.phases)?b.phases:[];const out=[];
  a.forEach(p=>{const k=phKey(p);if(k&&!out.includes(k))out.push(k);});return out;};
/* The section an exercise sits in; '' for one that has not been placed in any. */
const exPhase=e=>phKey(e&&e.phase);
/* A section's colour follows its place in the block — first, second, third… — so any
   number of named phases each read apart from their neighbours. */
const PH_COLORS=6;
const phCls=(p,list)=>{const i=(list||[]).indexOf(p);return i<0?'p-loose':'pc'+(i%PH_COLORS);};
const newPhaseId=()=>'ph_'+Math.random().toString(36).slice(2,9);
/* The rows of a block, ordered by the section they belong to. Stable — two rows of the
   same section keep the order the coach put them in, so typing never moves a row — and
   anything unplaced collects at the end, where it reads as work still to be placed.
   The ARRAY is kept in this order rather than only the screen: the printed sheet, the
   athlete's copy, the volume figures and everything else read a block as it comes, so
   the running order has to live in the data and not in the editor. */
function sortExsByPhase(exs,phases){
  const rank=p=>{const i=phases.indexOf(p);return i<0?phases.length:i;};
  return exs.map((e,i)=>({e,i}))
    .sort((a,b)=>(rank(exPhase(a.e))-rank(exPhase(b.e)))||(a.i-b.i))
    .map(x=>x.e);
}
/* A ball-practice row. It is an exercise — same name / sets / reps / duration / rpe /
   rest / description fields, so the sheet and the drawer print it unchanged — plus the
   three things a court drill needs and a lift does not: the diagram the coach draws
   (`court`, a scene object — see the court editor below), the clip that shows it
   (`videoUrl` / `videoData`, the same pair the exercise library stores), and how many
   players it is run with. */
const BALL_EX=()=>({...EX(),ball:true,court:null,videoUrl:'',videoData:'',players:'',intensity:''});
const isBallEx=e=>!!(e&&(e.ball||e.court));
const SESS=(p={})=>{const bl=(p.bl||[]).map(n=>BLK(n));
  return{id:uid(),name:p.name||'New Workout',time:p.time||'17:00',loadType:p.loadType||'Mechanical load',
    purpose:p.purpose||'',focus:Array.isArray(p.focus)?p.focus:(p.purpose?sesFocus({purpose:p.purpose}):[]),
    sub:Array.isArray(p.sub)?p.sub:[],
    methods:Array.isArray(p.methods)?p.methods:[],region:p.region||'',duration:p.duration||60,sRPE:'',au:'',color:'',blocks:bl,notes:'',planNote:'',athletes:[],sourceId:null,
    ...(p.kind?{kind:p.kind}:{}),...(p.rpeCat?{rpeCat:p.rpeCat}:{})};};
const EDAY=date=>({date,sessions:[],dailyNotes:''});
/* Tahmini bacak uzunluğu = boy − oturma yüksekliği (cm). Test ve ölçüm kayıtlarında ekran,
   çıktı ve karşılaştırmalar bunu okur; elle girilmiş eski `legLength` artık gösterilmez.
   Boy ya da oturma yüksekliği yoksa değer yoktur. */
const estLegLen=o=>{
  if(!o||o.height===''||o.height==null||o.sittingHeight===''||o.sittingHeight==null)return null;
  const h=Number(o.height),s=Number(o.sittingHeight);
  return(isFinite(h)&&isFinite(s)&&s>0&&h>s)?+(h-s).toFixed(1):null;
};
const makeTest=(period='pre')=>({
  id:uid(),date:fmt(today),period,year:today.getFullYear(),
  // Anthropometrics — sittingHeight = seated stature (cm); leg length is estLegLen (height − sitting height)
  height:'',weight:'',wingspan:'',bodyFat:'',legLength:'',sittingHeight:'',
  // Circumferences (cm) — bilateral for thigh & calf
  circ:{shoulder:'',waist:'',hip:'',thighRight:'',thighLeft:'',calfRight:'',calfLeft:''},
  // Static posture
  posture:{frontPhoto:null,sidePhoto:null,backPhoto:null,observations:''},
  // Mobility & Movement
  aslr:{right:'',left:''},        // FMS 0-3
  ankleDF:{right:'',left:''},     // degrees
  ohs:{score:'',frontPhoto:null,sidePhoto:null,backPhoto:null,observations:'',problems:['','','','','']},
  /* FMS — Functional Movement Screen. Seven movements, each scored 0-3; the
     bilateral ones are scored per side and the lower side is the one that
     counts. Clearing tests are 'pos' (pain) / 'neg' (no pain) and a positive one
     drops its movement to 0: shoulder (per side), ankle pain (per side, belongs to
     the inline lunge), spinal extension and spinal flexion. Ankle mobility is a
     red / yellow / green call per side and does not score. Total is out of 21.
     `comments` is one line per row of the sheet; `tibia` / `hand` are the two
     measurements in the sheet's header (cm). */
  fms:{deepSquat:'',
    hurdleStep:{right:'',left:''},
    inlineLunge:{right:'',left:''},anklePain:{right:'',left:''},ankleMob:{right:'',left:''},
    shoulderMobility:{right:'',left:''},shoulderClear:{right:'',left:''},
    aslr:{right:'',left:''},
    trunkPushup:'',pushupClear:'',
    rotary:{right:'',left:''},rotaryClear:'',
    tibia:null,hand:null,comments:{},problems:{},   // null = not typed on this screen yet → carried from the last one
    /* A sheet scanned before the live one existed is still attached here:
       {name,size,at,pages:[dataURL],data} — `pages` are the rasterised pages the
       report prints, `data` the original file. */
    pdf:null,
    observations:''},
  // Y Balance Test — leg length (ASIS–medial malleolus, cm) + 3 reach directions per foot (cm)
  yBalance:{limbLength:'',right:{ant:'',pm:'',pl:''},left:{ant:'',pm:'',pl:''}},
  // Sprint — side-view of 3 first steps + front-view of right/left foot
  sprint20m:{time:'',
    sideStep1:null,sideStep2:null,sideStep3:null,
    frontRightFoot:null,frontLeftFoot:null},
  // Power
  verticalJump:'',cmj:'',squatJump:'',dropJump:'',horizontalJump:'',
  // F-V profili (335): yüklü squat jump satırları [{load kg,h cm}], itiş mesafesi hpo (cm); sprint ara zamanları
  sjLoaded:[],sjHpo:'',sprintSplits:{t5:'',t10:''},
  // Lateral CMJ — sideways counter-movement jump distance per side (cm)
  lateralCmj:{right:'',left:''},
  // Agility / Conditioning
  tTest:'',fiveZeroFive:'',shuttleRun:'',
  // Lane Agility: konili parkurun tamamlanma süresi (s)
  laneAgility:'',
  /* 505 per turning side (s). `fiveZeroFive` keeps the better of the two, so every report
     that reads the single number goes on reading it. */
  cod505:{right:'',left:''},
  /* Curved Run (s): yay şeklindeki ~18 m parkurun sağdan ve soldan başlanarak alınan süreleri.
     Sağ-sol yüzde farkı otomatik hesaplanır (curvedRunCalc, 040). */
  curvedRun:{right:'',left:''},
  // Hareket taraması: aktif kalça IR/ER (sırtüstü, °), Modified Thomas Test (taraf başına: uyluk °, diz °, abdüksiyon var/yok), T-spine rotasyonu (°)
  hipRot:{irR:'',irL:'',erR:'',erL:''},
  thomas:{right:{},left:{}},
  tSpine:{right:'',left:''},
  // Kuvvet: yük (kg) × tekrar → e1RM; Pull-Up tekrar (+ ek yük); plank süreleri taraf başına (s)
  benchPress:{load:'',reps:''},trapBarDL:{load:'',reps:''},backSquat:{load:'',reps:''},
  pullUp:{reps:'',load:''},copenhagen:{right:'',left:''},sidePlank:{right:'',left:''},
  // Dayanıklılık: 30-15 IFT son tamamlanan kademe hızı (km/sa)
  ift3015:{vift:''},
  // Coach-defined custom tests: { [customTestId]: value }
  custom:{},
  notes:'',
});

/* Test battery catalog — individual tests the coach can pick & choose freely
   for ANY athlete (no age gating). Each id maps to a field/section the
   TestEditor renders; `battery` on a test record holds the selected ids. */
const TEST_CATALOG=[
  {id:'anthro',        name:'Anthropometric Measurement', short:'Anthro'},
  {id:'circ',          name:'Body Circumference',         short:'Circumf.'},
  {id:'posture',       name:'Static Posture',             short:'Posture'},
  /* The FMS is picked movement by movement: each of the seven is its own test, but all of
     them write into the one `fms` record, so the score sheet, its total and every report
     that reads `fmsCalc` stay as they were. */
  {id:'fms_deepSquat',       name:'FMS Deep Squat',               short:'FMS DS'},
  {id:'fms_hurdleStep',      name:'FMS Hurdle Step',              short:'FMS HS'},
  {id:'fms_inlineLunge',     name:'FMS In-Line Lunge',            short:'FMS ILL'},
  {id:'fms_shoulderMobility',name:'FMS Shoulder Mobility',        short:'FMS SM'},
  {id:'fms_aslr',            name:'FMS Active Straight-Leg Raise',short:'FMS ASLR'},
  {id:'fms_trunkPushup',     name:'FMS Trunk Stability Push-Up',  short:'FMS TSPU'},
  {id:'fms_rotary',          name:'FMS Rotary Stability',         short:'FMS RS'},
  /* The whole sheet as one test. No longer offered — new batteries pick the seven movements —
     but a record screened with it still opens as the full score sheet. */
  {id:'fms',           name:'FMS — Functional Movement Screen',short:'FMS',retired:true},
  /* Retired from the picker: the FMS Deep Squat covers the same pattern. A record that was
     screened with it still reads, prints and charts as before. */
  {id:'ohs',           name:'Overhead Squat Test',        short:'OHS',retired:true},
  {id:'ankleDF',       name:'Ankle Dorsiflexion Degree',  short:'Ankle DF'},
  /* Retired from the picker: the FMS Active Straight-Leg Raise replaces it. Kept here so a
     record that was screened with it still reads, prints and charts as before. */
  {id:'aslr',          name:'Active Straight Leg Raise',  short:'ASLR',retired:true},
  {id:'hipRot',        name:'Active Hip IR/ER (Supine)',  short:'Hip IR/ER'},
  {id:'thomas',        name:'Modified Thomas Test',                short:'Thomas'},
  {id:'tSpine',        name:'Active T-Spine Rotation',    short:'T-Spine'},
  {id:'yBalance',      name:'Y Balance Test',             short:'YBT'},
  {id:'verticalJump',  name:'Vertical Jump',              short:'VJ'},
  {id:'cmj',           name:'Counter-Movement Jump',      short:'CMJ'},
  {id:'lateralCmj',    name:'Lateral CMJ',                short:'Lat. CMJ'},
  {id:'squatJump',     name:'Squat Jump',                 short:'SJ'},
  {id:'horizontalJump',name:'Horizontal Jump',            short:'HJ'},
  {id:'dropJump',      name:'Drop Jump (RSI)',            short:'DJ'},
  {id:'sprint',        name:'20m Sprint',                 short:'20m'},
  {id:'accel',         name:'5-10m Acceleration',         short:'5-10m'},
  {id:'tTest',         name:'T-Agility',                  short:'T-Test'},
  {id:'fiveZeroFive',  name:'505 COD',                    short:'505'},
  {id:'laneAgility',   name:'Lane Agility',               short:'Lane'},
  {id:'curvedRun',     name:'Curved Run',                 short:'Curved'},
  {id:'benchPress',    name:'Bench Press',                short:'BP'},
  {id:'trapBarDL',     name:'Trap Bar Deadlift',          short:'TBDL'},
  {id:'pullUp',        name:'Pull-Up',                    short:'Pull-Up'},
  {id:'copenhagen',    name:'Short Lever Copenhagen Plank',short:'Copenhagen'},
  {id:'sidePlank',     name:'Side Plank',                 short:'Side Plank'},
  {id:'backSquat',     name:'Barbell Squat',              short:'Squat'},
  {id:'ift3015',       name:'30-15 IFT',                  short:'30-15 IFT'},
  {id:'shuttleRun',    name:'Shuttle Run',                short:'Shuttle'},
];
const TEST_CAT_LABEL=id=>{const c=TEST_CATALOG.find(x=>x.id===id);return c?c.name:id;};

