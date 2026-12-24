/* ═════════════════════════════════════════════════════════════════════
   PLİOMETRİK YÜK / PLYOMETRIC LOAD — temas sayısı takibi ("Takım Yük")

   Sayılan tek şey ayak teması. Yoğunluk katsayısı, ağırlıklı skor ya da risk eşiği YOKTUR.

     KAYNAK    Yalnızca sporcunun kendi takvimi (`ath.days`): takım seansı oraya zaten kopyalanır
               (090 → syncSessionsToAthletes), bireyselleştirilmiş hali kopyanın yerine geçer. Bu yüzden
               takım + bireysel çift sayılmaz; aynı günde aynı `sourceId` ikinci kez görülürse atlanır.
               Seansa atanmamış sporcunun takviminde kopya yoktur, hesaba girmez.
     HEDEF     set × tekrar × taraf × tekrar başına temas. Taraf: 675 → liftMultFor ("8 e/s", "her taraf"
               düğmesi, kütüphane). Tekrar başına temas: kütüphane kartı (plyoContacts), boşsa 1; iki
               ayakla birlikte iniş tek temastır. Süreyle, "max" ile ya da boş yazılmış satır
               HESAPLANAMAZ (null) — sıfır sayılmaz.
     GERÇEK    Öncelik: 1) antrenörün kaydı (`ath.plyoLog`), 2) sporcunun günlüğü / tablet (`liftLog`):
               Σ tekrar × taraf × tekrar başına temas, 3) yoksa null = "kayıt yok".
     KATILMADI Kayıtta `st:'absent'`: seansın hedefi de gerçekleşeni de toplamlara girmez.
     DAĞILIM   Her temas her parametrede bir kez sayılır (tür / düzlem / yön); parametreler birbirine
               eklenmez. Değeri bilinmeyen "Tanımsız"a düşer, böylece her parametrenin toplamı aynıdır.

   Kayıt: `ath.plyoLog[] = {id:<sourceId||seans id>, date, st:'done'|'absent', ex:[{n,c,t,p,d}], at}`.
   `id` belirlenimlidir: iki cihaz aynı seansı kaydederse tek kayıt kalır. t/p/d yalnızca egzersiz
   sonradan kütüphaneden ya da programdan kalkarsa kullanılan yedektir.
   ═════════════════════════════════════════════════════════════════════ */
/* Dağılım parametreleri. Yeni bir parametre buraya bir satırdır. */
const PLYO_DIMS=[
  {id:'t',lab:['Egzersiz türü','Exercise type'],vals:()=>mvTypes('Plyometric').filter(v=>v!=='Upper Body')},
  {id:'p',lab:['Hareket düzlemi','Plane of motion'],vals:()=>MV_PLYO_PLANES},
  {id:'d',lab:['Hareket yönü','Movement direction'],vals:()=>mvDirs('Plyometric')},
];
const PLYO_RANGES=[['day','Günlük','Daily'],['week','Haftalık','Weekly'],['7','Son 7 gün','Last 7 days'],['14','Son 14 gün','Last 14 days'],
  ['28','Son 28 gün','Last 28 days'],['month','Aylık','Monthly'],['season','Sezonluk','Season'],['custom','Özel aralık','Custom range']];
const PLYO_DONE='#3b82f6',PLYO_PLAN='#8b9099';
const plyoFmt=v=>v==null?'—':Math.round(v).toLocaleString('en-US').replace(/,/g,'.');
const plyoPct=(v,t)=>{const p=t>0?v/t*100:0;const n=String(p>0&&p<10?Math.round(p*10)/10:Math.round(p));return L(`%${n.replace('.',',')}`,`${n}%`);};
const plyoCount=v=>{if(v===''||v==null)return null;const n=Number(v);return isFinite(n)&&n>=0&&n<=5000?Math.round(n):null;};

/* ---- Bir satırın temasları ---- */
/* "3" → 3, "3-4" → 3.5, boş / sayısız → null. */
function plyoSets(v){
  const m=String(v==null?'':v).trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?/);
  if(!m)return null;
  const a=+m[1],b=m[2]?+m[2]:a;
  return a>0?(a+b)/2:null;
}
/* Tekrar yazısı → {per} bir setin (taraf başına) tekrarı, ya da {sum} bütün setlerin toplamı ("8, 6, 4");
   `both`: yazıda iki taraf da var ("8/8"), ikinci kez çarpılmaz. Sayılamıyorsa null. */
function plyoReps(v,sets){
  const t=String(v==null?'':v).trim().toLowerCase();
  if(!/^\d/.test(t))return null;
  if(/^\d+(?:[.,]\d+)?\s*(?:[-–]\s*\d+\s*)?(?:["'”’″]|(?:sn|s|sec|secs|saniye|dk|min|dakika|m|mt|metre|meter|meters|yd|yds|cm|ft)(?![a-zçğıöşü\/]))/.test(t))return null;
  if(/^\d+(\s*\+\s*\d+)+/.test(t))return{per:t.match(/^[\d\s+]+/)[0].split('+').reduce((s,x)=>s+(+x),0),both:true};
  let m=t.match(/^(\d+)\s*[x×]\s*(\d+)/);
  if(m)return{per:m[1]*m[2]};
  const list=t.match(/^\d+(?:\s*[,\/–-]\s*\d+)+/);
  if(list){
    const n=list[0].split(/[,\/–-]/).map(Number);
    if(n.length===2&&list[0].includes('/'))return{per:n[0]+n[1],both:true};
    if(n.length===2&&!list[0].includes(',')&&n[1]>=n[0])return{per:(n[0]+n[1])/2};
    return n.length===sets?{sum:n.reduce((a,b)=>a+b,0)}:null;
  }
  m=t.match(/^(\d+)/);
  return{per:+m[1]};
}
const plyoPerRep=name=>{const n=parseInt((exLibHit(name)||{}).plyoContacts,10);return n>=1?Math.min(20,n):1;};
/* Satır pliometrik mi, sınıfı ne? Değilse (ya da üst vücut pliometrisiyse) null. Kütüphane kartı önce gelir. */
function plyoClass(row){
  const nm=String((row&&row.name)||'').trim();
  if(!nm||row.noPat)return null;
  const lib=exLibHit(nm),K='Plyometric',isLib=!!lib&&mvLibCat(lib)===K;
  if(MV_KEYS.includes(row.pattern)?row.pattern!==K:!isLib)return null;
  const own=(v,ok)=>ok.includes(v)?v:'';
  const t=(isLib&&own(lib.subType,mvTypes(K)))||own(row.plane,mvTypes(K))||mvGuessType(K,nm);
  if(t==='Upper Body')return null;
  const d=(isLib&&own(lib.dir,mvDirs(K)))||own(row.dir,mvDirs(K))||mvGuessDir(K,nm,t);
  return{t,p:mvPlyoPlane(isLib?lib.mPlane:'',d),d};
}
function plyoDose(row){
  const sets=plyoSets(row.sets),r=plyoReps(row.reps,sets),cpr=plyoPerRep(row.name);
  const mu=liftMultFor(row.name,row.reps,row.load,row);
  const foot=mu.src.side==='text'&&/(\/|her|her bir|each|per)\s*(ayak|foot)/.test(String(row.reps||'').toLowerCase());
  const side=r&&r.both?1:(foot?2:mu.side);
  const reps=!r?null:r.sum!=null?r.sum:sets==null?null:sets*r.per;
  return{sets,per:r&&r.per!=null?r.per:null,reps,side,cpr,one:reps==null?null:Math.round(reps*cpr),total:reps==null?null:Math.round(reps*side*cpr)};
}
/* Programdaki kartın altındaki satır; pliometrik olmayan egzersizde ''. */
function plyoDoseText(row){
  if(!plyoClass(row))return'';
  const o=plyoDose(row);
  if(o.total==null)return String(row.sets||'').trim()||String(row.reps||'').trim()
    ?L('Temas: hesaplanamıyor (set ve tekrar sayı olmalı)','Contacts: cannot be computed (sets and reps must be numbers)'):'';
  const f=[o.per!=null&&o.sets!=null?`${o.sets} × ${o.per}`:`${o.reps} ${L('tekrar','reps')}`,o.cpr>1?`${o.cpr} ${L('temas','contacts')}`:''].filter(Boolean).join(' × ');
  return o.side>1?L(`Temas: ${f} = taraf başına ${o.one} · toplam ${o.total}`,`Contacts: ${f} = ${o.one} per side · ${o.total} total`)
    :L(`Temas: ${f} = ${o.total}`,`Contacts: ${f} = ${o.total}`);
}

/* ---- Sporcunun seansları ---- */
const plyoSesId=s=>String(s.sourceId||s.id||'');
const _plyoCache=new WeakMap();
/* Sporcunun bütün pliometrik seansları, tarih sırasıyla:
   {id,date,name,src:'record'|'log'|'none',absent,items:[{n,t,p,d,pl,rl,unk}],pl,rl,unk}. */
function plyoSessions(ath){
  if(!ath)return[];
  const lib=getLibItems(),hit=_plyoCache.get(ath);
  if(hit&&hit.lib===lib)return hit.out;
  const days=ath.days||{},log=ath.plyoLog||[],out=[];
  const has=(date,id)=>(((days[date]||{}).sessions)||[]).some(s=>s&&plyoSesId(s)===id);
  /* Kayıttan sonra başka güne taşınan seans: kaydın kendi gününde o seans artık yoksa kayıt onunla gelir. */
  const recOf=(date,id)=>log.find(r=>r&&r.id===id&&r.date===date)||log.find(r=>r&&r.id===id&&!has(r.date,id))||null;
  const dates=new Set(Object.keys(days));
  (ath.liftLog||[]).forEach(e=>{if(e&&e.date)dates.add(e.date);});
  [...dates].filter(d=>/^\d{4}-\d\d-\d\d$/.test(d)).sort().forEach(date=>{
    const pool=[];
    (ath.liftLog||[]).forEach(e=>{if(e&&e.date===date)(e.ex||[]).forEach(x=>pool.push({x,nm:liftNorm(x.n),used:false}));});
    const seen=new Set();let recorded=false;
    (((days[date]||{}).sessions)||[]).forEach((s,si)=>{
      if(!s||sesKind(s))return;
      const id=plyoSesId(s)||`${date}#${si}`;
      if(seen.has(id))return;seen.add(id);
      const items=[];
      (s.blocks||[]).forEach((b,bi)=>{
        if(!b||blkKind(b)==='ball')return;
        (b.exercises||[]).forEach((x,ei)=>{
          const c=x&&plyoClass(x);if(!c)return;
          const pl=plyoDose(x).total;
          items.push({k:`${si}.${bi}.${ei}`,n:String(x.name).trim(),...c,pl,rl:null,unk:pl==null});
        });
      });
      const rec=recOf(date,id);
      if(!items.length&&!rec)return;
      const o={id,date,name:String(s.name||'').trim(),src:'none',absent:false,items};
      /* Kaydı olan günün günlük satırları da eşleştirilir ki fazladan sayılmasın. */
      items.forEach(it=>{
        const nm=liftNorm(it.n);
        const p=pool.find(q=>!q.used&&q.nm===nm&&q.x.k===it.k)||pool.find(q=>!q.used&&q.nm===nm);
        if(!p)return;
        p.used=true;it.lg=plyoLogged(p.x);
      });
      if(rec){
        o.src='record';o.absent=rec.st==='absent';recorded=true;
        const left=(rec.ex||[]).map(r=>({...r}));
        items.forEach(it=>{const i=left.findIndex(r=>liftNorm(r.n)===liftNorm(it.n));
          if(i>=0)it.rl=plyoCount(left.splice(i,1)[0].c);});
        left.forEach(r=>{const c=plyoClass({name:r.n,pattern:'Plyometric',plane:r.t,dir:r.d})||{t:r.t||'',p:r.p||'',d:r.d||''};
          items.push({k:'',n:String(r.n||''),t:c.t,p:c.p||r.p||'',d:c.d,pl:null,rl:plyoCount(r.c),unk:false,extra:true});});
      }else items.forEach(it=>{if(it.lg!=null){it.rl=it.lg;o.src='log';}});
      out.push(plyoTotals(o));
    });
    /* Programda karşılığı olmayan ama sporcunun günlüğe girdiği pliometrik egzersiz: hedefsiz, gerçekleşen. */
    const rest=recorded?[]:pool.filter(q=>!q.used).map(q=>({q,c:plyoClass({name:q.x.n})})).filter(o=>o.c);
    if(rest.length)out.push(plyoTotals({id:'log:'+date,date,name:L('Antrenman günlüğü','Training log'),src:'log',absent:false,logOnly:true,
      items:rest.map(({q,c})=>({k:'',n:String(q.x.n),...c,pl:null,rl:plyoLogged(q.x),unk:false,extra:true}))}));
  });
  _plyoCache.set(ath,{lib,out});
  return out;
}
/* Günlükteki setler (tekrar taraf başına girilir) → temas; set yoksa null. */
function plyoLogged(x){
  const reps=(x.s||[]).reduce((t,s)=>t+(s&&s[1]>0?s[1]:0),0);
  return reps>0?Math.round(reps*liftExMult(x).side*plyoPerRep(x.n)):null;
}
const plyoAdd=(a,b)=>b==null?a:(a||0)+b;
function plyoTotals(o){
  o.pl=null;o.rl=null;o.unk=0;
  o.items.forEach(it=>{o.pl=plyoAdd(o.pl,it.pl);o.rl=plyoAdd(o.rl,it.rl);if(it.unk)o.unk++;});
  return o;
}
const plyoIn=(ath,from,to)=>plyoSessions(ath).filter(s=>s.date>=from&&s.date<=to);
/* Seans listesinin toplamı. pl / rl hiç veri yoksa null (sıfır değil). `due`: günü gelmiş, katılınan seans;
   `cPl`,`cRl`: hedefi de gerçekleşeni de bilinen egzersizler (yüzde yalnız bunlardan). */
function plyoSum(list,now){
  const t0=now||fmt(today);
  const o={pl:null,rl:null,cPl:0,cRl:0,ses:0,due:0,rec:0,absent:0,unk:0,dims:Object.fromEntries(PLYO_DIMS.map(d=>[d.id,{}]))};
  (list||[]).forEach(s=>{
    if(s.absent){o.absent++;return;}
    o.ses++;if(s.date<=t0||s.rl!=null)o.due++;if(s.rl!=null)o.rec++;
    o.unk+=s.unk;o.pl=plyoAdd(o.pl,s.pl);o.rl=plyoAdd(o.rl,s.rl);
    s.items.forEach(it=>{
      if(it.pl!=null&&it.rl!=null){o.cPl+=it.pl;o.cRl+=it.rl;}
      PLYO_DIMS.forEach(d=>{const m=o.dims[d.id],k=it[d.id]||'';const c=m[k]||(m[k]={pl:0,rl:0});c.pl+=it.pl||0;c.rl+=it.rl||0;});
    });
  });
  return o;
}

/* ---- Tarih aralıkları ---- */
const plyoShift=(d,n)=>fmt(addD(parseD(d),n));
/* Takımın tarihleri belli sezonları, eskiden yeniye. */
function plyoSeasons(team,setup){
  const win=st=>{const w=st&&st.seasonStart?macroWindow(st):null;
    return w||(st&&st.seasonStart&&st.seasonEnd?{from:st.seasonStart,to:st.seasonEnd}:null);};
  const cur=win(setup||(team&&team.setup));
  const all=((team&&team.seasons)||[]).filter(s=>s&&s.id!==team.activeSeasonId)
    .map(s=>{const w=win(((team.seasonData||{})[s.id]||{}).setup);return w&&{...w,name:seasonName(team,s)};}).filter(Boolean);
  if(cur)all.push({...cur,name:seasonYears(setup||team.setup),cur:true});
  return all.sort((a,b)=>a.from.localeCompare(b.from));
}
function plyoRange(mode,at,custom,seasons){
  if(mode==='day')return{from:at,to:at};
  if(mode==='week'){const a=fmt(sow(parseD(at)));return{from:a,to:plyoShift(a,6)};}
  if(mode==='month'){const d=parseD(at);return{from:fmt(new Date(d.getFullYear(),d.getMonth(),1)),to:fmt(new Date(d.getFullYear(),d.getMonth()+1,0))};}
  if(mode==='season'){const s=(seasons||[]).find(x=>x.cur);return s?{from:s.from,to:s.to}:null;}
  if(mode==='custom')return custom&&custom.from&&custom.to?(custom.from<=custom.to?{from:custom.from,to:custom.to}:{from:custom.to,to:custom.from}):null;
  const n=Number(mode);return{from:plyoShift(at,1-n),to:at};
}
/* Bir önceki eş dönem; sezonda bir önceki sezon (tarihi yoksa null). */
function plyoPrev(mode,r,seasons){
  if(!r)return null;
  if(mode==='month')return plyoRange('month',plyoShift(r.from,-1));
  if(mode==='season'){const p=(seasons||[]).filter(s=>s.from<r.from);const s=p[p.length-1];return s?{from:s.from,to:s.to}:null;}
  const n=diffD(r.from,r.to)+1;
  return{from:plyoShift(r.from,-n),to:plyoShift(r.to,-n)};
}
/* Süren dönem, öncekinin aynı sayıda gününe karşı okunur: yarım hafta tam haftayla karşılaştırılmaz. */
function plyoPrevCut(r,p,now){
  if(!r||!p||now<r.from||now>=r.to)return p;
  const to=plyoShift(p.from,diffD(r.from,now));
  return{from:p.from,to:to<p.to?to:p.to};
}
/* Grafik dilimleri: 31 güne kadar gün, bir yıla kadar hafta, ötesi ay. */
function plyoBins(from,to,unit){
  const n=diffD(from,to)+1,u=unit||(n<=31?'day':n<=371?'week':'month'),out=[];
  let a=from;
  while(a<=to){
    let b=a;
    if(u==='week')b=plyoShift(fmt(sow(parseD(a))),6);
    if(u==='month'){const d=parseD(a);b=fmt(new Date(d.getFullYear(),d.getMonth()+1,0));}
    if(b>to)b=to;
    out.push({from:a,to:b,unit:u});a=plyoShift(b,1);
  }
  return out;
}
const plyoRangeText=r=>!r?'':r.from===r.to?fd(r.from):`${fd(r.from)} – ${fd(r.to)}`;

/* ---- Kayıt ---- */
/* Taslaktan kayıt. vals: egzersiz sırasıyla yazılar. Boş kutu bilinmiyor demektir ve yazılmaz; hepsi boşsa kayıt yoktur (null). */
function plyoMakeRec(s,absent,vals,at){
  if(absent)return{id:s.id,date:s.date,st:'absent',ex:[],at};
  const ex=s.items.map((it,i)=>({n:it.n,c:plyoCount(vals[i]),t:it.t||'',p:it.p||'',d:it.d||''})).filter(x=>x.c!=null);
  return ex.length?{id:s.id,date:s.date,st:'done',ex,at}:null;
}
/* Seansın kaydını listeye koyar / çıkarır; öbür kayıtlara dokunmaz. */
function plyoPutRec(log,s,rec){
  const old=(log||[]).find(r=>r&&r.id===s.id&&r.date===s.date)||(log||[]).find(r=>r&&r.id===s.id);
  const rest=(log||[]).filter(r=>r!==old);
  return rec?[...rest,rec]:rest;
}

/* ---- Görünüm ---- */
const PLYO_FONT={size:11,family:"'Archivo','IBM Plex Mono',monospace"};
function plyoChartOpts(o){
  const still=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches;
  const x={...CHART_DARK.scales.x,grid:{display:false},ticks:{autoSkip:true,maxRotation:0,font:PLYO_FONT}};
  const y={...CHART_DARK.scales.y,beginAtZero:true,ticks:{precision:0,maxTicksLimit:6,font:PLYO_FONT}};
  const horiz=o&&o.horiz;
  if(horiz){x.grid=CHART_DARK.scales.y.grid;x.beginAtZero=true;x.ticks={...x.ticks,precision:0,maxTicksLimit:6};y.grid={display:false};y.ticks={autoSkip:false,font:PLYO_FONT};}
  return{responsive:true,maintainAspectRatio:false,...(still?{animation:false}:{animation:CHART_DARK.animation}),...(horiz?{indexAxis:'y'}:{}),
    interaction:{mode:'index',axis:horiz?'y':'x',intersect:false},scales:{x,y},
    plugins:{legend:{display:true,position:'top',align:'end',labels:{color:'#cdd3dc',font:PLYO_FONT,usePointStyle:true,pointStyle:'rect',boxWidth:8,padding:14}},
      tooltip:{callbacks:{label:i=>`${i.dataset.label}: ${i.raw==null?L('kayıt yok','no record'):plyoFmt(i.raw)}`}}}};
}
const plyoSeries=(done,plan,line)=>[[L('Gerçekleşen','Completed'),done,PLYO_DONE],[L('Hedeflenen','Target'),plan,PLYO_PLAN]].map(([label,data,c],i)=>
  line?{label,data,borderColor:c,backgroundColor:c,borderWidth:2,...(i?{borderDash:[5,4]}:{}),pointRadius:3,pointHoverRadius:5,pointStyle:'rect',tension:0,spanGaps:false}
    :{label,data,backgroundColor:c,borderRadius:0,maxBarThickness:26,categoryPercentage:.7,barPercentage:.92});

function PlyoDist({dim,sum,by}){
  const m=sum.dims[dim.id],vals=dim.vals(),tot=Object.values(m).reduce((t,c)=>t+c[by],0);
  const rows=[...vals.map(v=>[v,mvTermOr('Plyometric',v)]),...(m['']&&m[''][by]>0?[['',L('Tanımsız','Not set')]]:[])];
  const max=Math.max(1,...rows.map(([k])=>(m[k]||{})[by]||0));
  return(<div className="plyo-dist"><div className="plyo-dh"><b>{L(dim.lab[0],dim.lab[1])}</b><span>{tot>0?plyoFmt(tot):'—'}</span></div>
    {rows.map(([k,lb])=>{const v=(m[k]||{})[by]||0;return<div key={k||'-'} className={'plyo-dr'+(v?'':' z')}
      title={`${lb}: ${plyoFmt(v)} ${L('temas','contacts')} · ${plyoPct(v,tot)}`}>
      <span>{lb}</span><i><u className={by} style={{width:`${v/max*100}%`}}/></i><b>{tot>0?plyoFmt(v):'—'}</b><em>{tot>0?plyoPct(v,tot):''}</em></div>;})}
  </div>);
}

/* Bir seansın temas kaydı: sporcu × egzersiz. rows: [{a,s}], onSave(sporcuId, seans, kayıt|null). */
function PlyoRecordModal({rows:given,onSave,onClose}){
  const[rows]=useState(given);   // açıkken eşitleme kadroyu değiştirse de taslak kaymasın
  const str=v=>v==null?'':String(v);
  const[dr,setDr]=useState(()=>Object.fromEntries(rows.map(({a,s})=>[a.id,{absent:s.absent,v:s.items.map(it=>str(it.rl)),dirty:false}])));
  const s0=rows[0].s;
  const dirty=rows.some(({a})=>dr[a.id].dirty);
  const bad=rows.some(({a})=>dr[a.id].v.some(v=>v!==''&&plyoCount(v)==null));
  const set=(id,p)=>setDr(d=>({...d,[id]:{...d[id],...(typeof p==='function'?p(d[id]):p),dirty:true}}));
  const fill=({a,s})=>set(a.id,d=>({v:d.v.map((v,i)=>v===''?str(s.items[i].pl):v)}));
  const close=()=>{if(!dirty||confirm(L('Kaydedilmemiş değişiklikler var. Çıkılsın mı?','There are unsaved changes. Leave?')))onClose();};
  const closeRef=useRef(close);closeRef.current=close;
  useEffect(()=>{const k=e=>{if(e.key==='Escape')closeRef.current();};
    window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[]);
  const save=()=>{if(bad||!dirty)return;const at=new Date().toISOString();
    rows.forEach(({a,s})=>{const d=dr[a.id];if(d.dirty)onSave(a.id,s,plyoMakeRec(s,d.absent,d.v,at));});onClose();};
  return ReactDOM.createPortal(<div className="modal-bg" onClick={close}>
    <div className="modal plyo-modal" role="dialog" aria-modal="true" aria-labelledby="plyo-mt" onClick={e=>e.stopPropagation()}>
      <div className="modal-head"><div style={{minWidth:0}}><h2 id="plyo-mt">{L('Gerçekleşen temaslar','Completed contacts')}</h2>
        <div className="plyo-note">{fd(s0.date)}{s0.name?` · ${s0.name}`:''}</div></div>
        <button type="button" className="x-btn" onClick={close} aria-label={L('Kapat','Close')}>✕</button></div>
      <div className="plyo-mb">
        <div className="plyo-mhint"><span>{L('İki tarafın toplam temasını yazın. Boş kutu "bilinmiyor" sayılır, sıfır değil.','Enter total contacts over both sides. A blank box means unknown, not zero.')}</span>
          <button type="button" className="btn sec sm" onClick={()=>rows.forEach(r=>{if(!dr[r.a.id].absent)fill(r);})}>{L('Boşları hedefle doldur','Fill blanks with target')}</button></div>
        {rows.map(({a,s})=>{const d=dr[a.id];return<div key={a.id} className={'plyo-mr'+(d.absent?' off':'')}>
          <div className="plyo-mn"><b>{a.name||'—'}</b>
            <div className="lb-seg">{[[false,L('Katıldı','Attended')],[true,L('Katılmadı','Absent')]].map(([v,t])=>
              <button key={t} type="button" className={d.absent===v?'on':''} aria-pressed={d.absent===v} onClick={()=>set(a.id,{absent:v})}>{t}</button>)}</div></div>
          {!d.absent&&<div className="plyo-mx">{s.items.map((it,i)=><label key={i}><span>{it.n}</span>
            <input type="number" inputMode="numeric" min={0} max={5000} step={1} value={d.v[i]} aria-invalid={d.v[i]!==''&&plyoCount(d.v[i])==null}
              aria-label={`${a.name} · ${it.n}`} onChange={e=>{const v=e.target.value;set(a.id,q=>({v:q.v.map((x,j)=>j===i?v:x)}));}}/>
            <em>{it.pl!=null?`${L('Hedef','Target')} ${plyoFmt(it.pl)}`:it.extra?L('Programda yok','Not in programme'):L('Hedef hesaplanamıyor','Target not computable')}</em></label>)}</div>}
        </div>;})}
      </div>
      <div className="modal-foot"><button type="button" className="btn sec" onClick={close}>{L('Vazgeç','Cancel')}</button>
        <button type="button" className="btn" disabled={bad||!dirty} onClick={save}>{L('Kaydet','Save')}</button></div>
    </div></div>,document.body);
}

/* Pano. `ath` verilirse yalnız o sporcu (sporcu sayfası); verilmezse takım + sporcu seçimi (Yük Takibi).
   updAth(id, a=>yama) yoksa salt okunur. */
function PlyoLoadPanel({athletes,ath,team,setup,updAth}){
  useLibVersion();
  const now=fmt(today);
  const[mode,setMode]=useState('week');
  const[at,setAt]=useState(now);
  const[custom,setCustom]=useState({from:plyoShift(now,-27),to:now});
  const[pick,setPick]=useState('');
  const[by,setBy]=useState('rl');
  const[more,setMore]=useState(false);
  const[edit,setEdit]=useState(null);   // {id,date}
  const roster=(athletes||[]).filter(a=>a&&a.id);
  const one=ath||roster.find(a=>a.id===pick)||null;
  const who=one?[one]:roster;
  const seasons=plyoSeasons(team,setup||(team&&team.setup));
  const r=plyoRange(mode,at,custom,seasons);
  const step=mode==='day'||mode==='week'||mode==='month';
  const go=n=>setAt(a=>mode==='month'?(()=>{const d=parseD(a);return fmt(new Date(d.getFullYear(),d.getMonth()+n,1));})():plyoShift(a,n*(mode==='day'?1:7)));
  const setM=m=>{setMode(m);setAt(now);setMore(false);};
  const of=(from,to)=>plyoSum(who.flatMap(a=>plyoIn(a,from,to)),now);

  const head=<><div className="lb-head">
      <div className="lb-title">{ath?L('Pliometrik Yük','Plyometric Load'):L('Takım Yük','Team Load')}<span className="lb-sub">{L('pliometrik temas sayısı','plyometric contacts')}{r?` · ${plyoRangeText(r)}`:''}</span></div>
      {!ath&&roster.length>0&&<div className="plyo-who">
        <div className="lb-seg"><button type="button" className={one?'':'on'} aria-pressed={!one} onClick={()=>setPick('')}>{L('Takım','Team')}</button>
          <button type="button" className={one?'on':''} aria-pressed={!!one} onClick={()=>{if(!one)setPick(roster[0].id);}}>{L('Bireysel','Individual')}</button></div>
        {one&&<select value={one.id} onChange={e=>setPick(e.target.value)} aria-label={L('Sporcu','Athlete')}>{roster.map(a=><option key={a.id} value={a.id}>{a.name||'—'}</option>)}</select>}
      </div>}
    </div>
    <div className="plyo-range" role="group" aria-label={L('Dönem','Period')}>{PLYO_RANGES.map(([k,tr,en])=>
      <button key={k} type="button" className={mode===k?'on':''} aria-pressed={mode===k} onClick={()=>setM(k)}>{L(tr,en)}</button>)}</div>
    {step&&<div className="plyo-step"><button type="button" onClick={()=>go(-1)} aria-label={L('Önceki dönem','Previous period')}>‹</button>
      <b>{mode==='month'?`${MN[parseD(r.from).getMonth()]} ${r.from.slice(0,4)}`:plyoRangeText(r)}</b>
      <button type="button" onClick={()=>go(1)} aria-label={L('Sonraki dönem','Next period')}>›</button></div>}
    {mode==='custom'&&<div className="plyo-step plyo-cust">{[['from',L('Başlangıç','From')],['to',L('Bitiş','To')]].map(([k,t])=><label key={k}><span>{t}</span>
      <input type="date" value={custom[k]} onChange={e=>{const v=e.target.value;if(v)setCustom(c=>({...c,[k]:v}));}}/></label>)}</div>}</>;
  if(!roster.length&&!ath)return<div className="panel lb-wrap plyo">{head}<div className="empty-st">{L('Kadroda sporcu yok','No athletes on the roster')}</div></div>;
  if(!r)return<div className="panel lb-wrap plyo">{head}<div className="empty-st">{L('Sezonun başlangıç ve bitiş tarihi tanımlı değil.','The season has no start and end date.')}</div></div>;

  const rows=who.map(a=>{const s=plyoIn(a,r.from,r.to);return{a,s,o:plyoSum(s,now)};});
  const sum=plyoSum(rows.flatMap(x=>x.s),now);
  const part=rows.filter(x=>x.o.ses>0),withRl=rows.filter(x=>x.o.rl!=null);
  const prev=plyoPrev(mode,r,seasons),cut=plyoPrevCut(r,prev,now),po=cut?of(cut.from,cut.to):null;
  const inProg=!!prev&&cut!==prev&&cut.to!==prev.to;
  const delta=sum.rl!=null&&po&&po.rl!=null?sum.rl-po.rl:null;
  const bins=plyoBins(r.from,r.to),bv=bins.map(b=>of(b.from,b.to));
  const u=bins[0].unit;
  const blab=b=>u==='month'?`${MN[parseD(b.from).getMonth()].slice(0,3)} ${b.from.slice(2,4)}`:fd(b.from).slice(0,5);
  /* Uzun dönem çizgisi: seçili dönemin bittiği haftada biten en az 12 hafta. */
  const endW=r.to<now||r.from>now?r.to:now,l12=plyoShift(fmt(sow(parseD(endW))),-77);
  const lf=r.from<l12?fmt(sow(parseD(r.from))):l12,lb=plyoBins(lf,plyoShift(fmt(sow(parseD(endW))),6),diffD(lf,endW)>740?'month':'week'),lv=lb.map(b=>of(b.from,b.to));
  /* Hedef – gerçekleşen: takımda sporcu sporcu, bireyselde egzersiz egzersiz. */
  let cmp;
  if(one){const m=new Map();rows[0].s.forEach(s=>{if(!s.absent)s.items.forEach(it=>{const k=liftNorm(it.n),c=m.get(k)||{n:it.n,pl:null,rl:null};
    c.pl=plyoAdd(c.pl,it.pl);c.rl=plyoAdd(c.rl,it.rl);m.set(k,c);});});cmp=[...m.values()];}
  else cmp=part.map(x=>({n:x.a.name||'—',pl:x.o.pl,rl:x.o.rl}));
  cmp.sort((a,b)=>(b.rl||0)-(a.rl||0)||(b.pl||0)-(a.pl||0)||a.n.localeCompare(b.n,'tr'));
  const tbl=[...part].sort((x,y)=>(y.o.rl==null?-1:y.o.rl)-(x.o.rl==null?-1:x.o.rl)||(y.o.pl||0)-(x.o.pl||0)||byAthleteName(x.a,y.a));
  const maxC=Math.max(1,...tbl.map(x=>Math.max(x.o.pl||0,x.o.rl||0)));
  /* Seans kayıtları: aynı takım seansı (aynı id) tek satır. */
  const sm=new Map();rows.forEach(({a,s})=>s.forEach(x=>{const k=x.date+'|'+x.id;if(!sm.has(k))sm.set(k,{k,id:x.id,date:x.date,name:x.name,logOnly:x.logOnly,rows:[]});sm.get(k).rows.push({a,s:x});}));
  const ses=[...sm.values()].sort((a,b)=>b.date.localeCompare(a.date)||a.name.localeCompare(b.name));
  const editing=edit&&ses.find(x=>x.k===edit);
  const put=(id,s,rec)=>updAth(id,a=>({plyoLog:plyoPutRec(a.plyoLog,s,rec)}));
  const asPlan=x=>{const t=new Date().toISOString();x.rows.forEach(({a,s})=>{
    if(s.src!=='none'||s.absent)return;const rec=plyoMakeRec(s,false,s.items.map(it=>it.pl),t);if(rec)put(a.id,s,rec);});};
  const hist=[];if(one){let p=prev;for(let i=0;i<6&&p;i++){hist.push({r:p,o:of(p.from,p.to)});p=plyoPrev(mode,p,seasons);}}
  const comp=sum.cPl>0?plyoPct(sum.cRl,sum.cPl):null;
  const kpi=(t,v,s)=><div className="plyo-kpi"><span>{t}</span><b>{v}</b><small>{s||'\u00a0'}</small></div>;
  const miss=sum.due-sum.rec;

  return(<div className="panel lb-wrap plyo">{head}
    <div className="plyo-kpis">
      {kpi(L('Gerçekleşen toplam','Completed total'),plyoFmt(sum.rl),sum.rl==null?L('kayıt yok','no record'):comp?L(`kayıtlı hedefin ${comp} kadarı`,`${comp} of recorded target`):'')}
      {kpi(L('Hedeflenen toplam','Target total'),plyoFmt(sum.pl),sum.unk?L(`${sum.unk} egzersiz hesaplanamadı`,`${sum.unk} exercises not computable`):r.to>now&&sum.pl!=null?L('dönemin tamamı','whole period'):'')}
      {!one&&kpi(L('Sporcu başına ortalama','Average per athlete'),plyoFmt(withRl.length?sum.rl/withRl.length:null),L(`kaydı olan ${withRl.length} sporcu`,`${withRl.length} athletes with records`))}
      {kpi(L('Önceki döneme göre','Versus previous period'),delta==null?'—':`${delta>0?'+':delta<0?'−':''}${plyoFmt(Math.abs(delta))}`,
        delta==null?L('karşılaştırılacak kayıt yok','no record to compare'):inProg?L(`aynı ${diffD(cut.from,cut.to)+1} gün: ${plyoFmt(po.rl)}`,`same ${diffD(cut.from,cut.to)+1} days: ${plyoFmt(po.rl)}`):L(`önceki: ${plyoFmt(po.rl)}`,`previous: ${plyoFmt(po.rl)}`))}
      {kpi(one?L('Kayıtlı seans','Recorded sessions'):L('Kayıtlı sporcu seansı','Recorded athlete sessions'),`${sum.rec} / ${sum.due}`,sum.absent?L(`${sum.absent} katılmadı, dahil değil`,`${sum.absent} absent, excluded`):'')}
    </div>
    {miss>0&&<div className="plyo-note">{L(`Günü geçmiş ${miss} ${one?'seansın':'sporcu seansının'} gerçekleşen kaydı yok. Bunlar sıfır temas sayılmaz, toplamın dışındadır.`,`${miss} past ${one?'':'athlete '}session${miss>1?'s have':' has'} no completed record. They are left out of the total, not counted as zero.`)}</div>}
    {!sum.ses&&!sum.absent?<div className="empty-st">{L('Bu dönemde pliometrik egzersiz yok.','No plyometric exercises in this period.')}</div>:<>
    <div className="plyo-two">
      <section><h3>{u==='day'?L('Günlük temas','Daily contacts'):u==='week'?L('Haftalık temas','Weekly contacts'):L('Aylık temas','Monthly contacts')}</h3>
        <div className="plyo-ch"><ChartC type="bar" options={plyoChartOpts()} chartData={{labels:bins.map(blab),datasets:plyoSeries(bv.map(o=>o.rl),bv.map(o=>o.pl))}}/></div></section>
      <section><h3>{L('Uzun dönem değişim','Long-term trend')}<small>{lb[0].unit==='week'?L(`son ${lb.length} hafta`,`${lb.length} weeks`):L(`son ${lb.length} ay`,`${lb.length} months`)}</small></h3>
        <div className="plyo-ch"><ChartC type="line" options={plyoChartOpts()} chartData={{labels:lb.map(b=>lb[0].unit==='month'?`${MN[parseD(b.from).getMonth()].slice(0,3)} ${b.from.slice(2,4)}`:fd(b.from).slice(0,5)),datasets:plyoSeries(lv.map(o=>o.rl),lv.map(o=>o.pl),true)}}/></div></section>
    </div>
    <div className="plyo-sh"><h3>{L('Temas dağılımı','Contact distribution')}<small>{L('her temas her parametrede bir kez sayılır','each contact counts once in every parameter')}</small></h3>
      <div className="lb-seg">{[['rl',L('Gerçekleşen','Completed')],['pl',L('Hedeflenen','Target')]].map(([k,t])=><button key={k} type="button" className={by===k?'on':''} aria-pressed={by===k} onClick={()=>setBy(k)}>{t}</button>)}</div></div>
    <div className="plyo-dists">{PLYO_DIMS.map(d=><PlyoDist key={d.id} dim={d} sum={sum} by={by}/>)}</div>
    {cmp.length>0&&<><div className="plyo-sh"><h3>{L('Hedef ve gerçekleşen','Target and completed')}<small>{one?L('egzersize göre','by exercise'):L('sporcuya göre','by athlete')}</small></h3></div>
      <div className="plyo-ch" style={{height:70+cmp.length*34}}><ChartC type="bar" options={plyoChartOpts({horiz:true})} chartData={{labels:cmp.map(c=>c.n.length>26?c.n.slice(0,25)+'…':c.n),datasets:plyoSeries(cmp.map(c=>c.rl),cmp.map(c=>c.pl))}}/></div></>}
    {!one&&tbl.length>0&&<><div className="plyo-sh"><h3>{L('Sporcu karşılaştırması','Athlete comparison')}<small>{L('ayrıntı için sporcuya tıklayın','select an athlete for detail')}</small></h3></div>
      <div style={{overflowX:'auto'}}><table className="lb-tbl plyo-tbl"><thead><tr><th>{L('Sporcu','Athlete')}</th><th>{L('Gerçekleşen','Completed')}</th><th className="r">{L('Hedeflenen','Target')}</th><th className="r">{L('Hedefe göre','Of target')}</th><th className="r">{L('Kayıtlı seans','Recorded')}</th><th className="r">{L('Katılmadı','Absent')}</th></tr></thead>
        <tbody>{tbl.map(({a,o})=><tr key={a.id}><td><button type="button" className="plyo-nm" onClick={()=>setPick(a.id)}>{a.name||'—'}</button></td>
          <td><div className="plyo-v"><b>{plyoFmt(o.rl)}</b><div className="lb-bar"><i style={{width:`${(o.rl||0)/maxC*100}%`}}/></div></div></td>
          <td className="r">{plyoFmt(o.pl)}</td><td className="r">{o.cPl>0?plyoPct(o.cRl,o.cPl):'—'}</td><td className="r">{o.rec} / {o.due}</td><td className="r">{o.absent||'—'}</td></tr>)}</tbody></table></div></>}
    </>}
    {one&&hist.length>0&&<><div className="plyo-sh"><h3>{L('Geçmiş dönemler','Previous periods')}</h3></div>
      <div style={{overflowX:'auto'}}><table className="lb-tbl plyo-tbl"><thead><tr><th>{L('Dönem','Period')}</th><th className="r">{L('Gerçekleşen','Completed')}</th><th className="r">{L('Hedeflenen','Target')}</th><th className="r">{L('Hedefe göre','Of target')}</th><th className="r">{L('Kayıtlı seans','Recorded')}</th></tr></thead>
        <tbody>{[{r,o:sum,cur:true},...hist].map((h,i)=><tr key={i} className={h.cur?'cur':''}><td>{plyoRangeText(h.r)}{h.cur?` · ${L('seçili','selected')}`:''}</td><td className="r"><b>{plyoFmt(h.o.rl)}</b></td><td className="r">{plyoFmt(h.o.pl)}</td><td className="r">{h.o.cPl>0?plyoPct(h.o.cRl,h.o.cPl):'—'}</td><td className="r">{h.o.rec} / {h.o.due}</td></tr>)}</tbody></table></div></>}
    {ses.length>0&&<><div className="plyo-sh"><h3>{L('Seans kayıtları','Session records')}</h3></div>
      <div className="plyo-ses">{(more?ses:ses.slice(0,8)).map(x=>{const o=plyoSum(x.rows.map(q=>q.s),now),open=x.date>now;
        const canPlan=updAth&&!open&&x.rows.some(({s})=>s.src==='none'&&s.pl!=null);
        return<div key={x.k} className="plyo-sr"><div><b>{fd(x.date)}</b><span>{x.name||L('Antrenman','Session')}</span></div>
          <div className="plyo-sv"><span>{L('Gerçekleşen','Completed')} <b>{plyoFmt(o.rl)}</b></span><span>{L('Hedef','Target')} <b>{plyoFmt(o.pl)}</b></span>
            {!one&&<span>{L('Kayıt','Records')} <b>{o.rec} / {o.ses}</b></span>}{o.absent>0&&<span>{L('Katılmadı','Absent')}{one?'':<b> {o.absent}</b>}</span>}</div>
          <div className="plyo-sa">{open?<span className="plyo-note">{L('Henüz yapılmadı','Upcoming')}</span>:x.logOnly?<span className="plyo-note">{L('Sporcu girişi','Athlete entry')}</span>:updAth&&<>
            {canPlan&&<button type="button" className="btn sec sm" onClick={()=>asPlan(x)}>{L('Planlandığı gibi kaydet','Record as planned')}</button>}
            <button type="button" className="btn sec sm" onClick={()=>setEdit(x.k)}>{L('Düzenle','Edit')}</button></>}</div></div>;})}</div>
      {ses.length>8&&<button type="button" className="btn sec sm plyo-more" onClick={()=>setMore(m=>!m)}>{more?L('Daha az göster','Show fewer'):L(`Tümünü göster (${ses.length})`,`Show all (${ses.length})`)}</button>}</>}
    {editing&&updAth&&<PlyoRecordModal key={editing.k} rows={editing.rows} onSave={put} onClose={()=>setEdit(null)}/>}
  </div>);
}
