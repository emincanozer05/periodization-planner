/* =========================================================
   PROGRAMLAR — kenar çubuğundaki "Programlar" sekmesi (eski Interval Zamanlayıcı'nın yeri)
   =========================================================
   Tek kolon, tam genişlik. Açılışta KÜTÜPHANE durur (Programlarım / Şablonlar sekmesi, arama,
   tür süzgeci, kart ızgarası); bir karta tıklanınca içeriği aynı alanda açılır, "← Programlarım /
   Şablonlar" kütüphaneye döner, "Diğer …" menüsü dönmeden başka bir kayda geçer. Üç iş, tek ekranda:
     • PROGRAM YAZ — takvimin kendi seans düzenleyicisiyle (`SessEd`, 260): bloklar, fazlar,
       hareket paterni tablosu, antrenman özellikleri. Program bir tarihe bağlı değildir.
     • ŞABLON OLARAK SAKLA — programın kopyası, antrenman türüyle (Kuvvet, Güç, Kondisyon…)
       etiketlenir; şablon listesi türe göre süzülür. Şablondan tek tıkla yeni program açılır.
     • ATA — "Sporculara Ata" sekme değiştirmeden seçilen sporcuların kişisel takvimine, seçilen
       günlere (isteğe bağlı haftalık tekrarla) birer bağımsız seans olarak yazar. Son atama
       birkaç saniye içinde geri alınabilir.

   VERİ: `data.templates` — çalışma alanının belge-belge senkronlanan koleksiyonu (468,
   SM_WS_COLS). Her kayıt bir belge: {id, kind:'prog'|'tpl', type, name, note, created_at,
   updated_at, asg:[{at,dates,aths}], session:{…takvim seansı, id:'tpl_…', blocks:[…]}}.
   `kind`'ı olmayan eski kayıtlar (eski seans şablonları) şablon sayılır. Seansın kimliği
   `tpl_` ile başlar: SessEd onu şablon kipinde açar (saat, seans türü, sporcu seçici ve
   otomatik profil kaydı yok). Sporcuya atanan kopya `sessionFromClipboard` (060) ile yeni
   kimlikler alır ve `progId` ile programına bağlı kalır.
   ========================================================= */
/* Tür listesi (açılır kutudaki sıra). Kimlikler eski kayıtlarla uyumlu kalır: `speed`,
   `prevention`, `rehab` yalnızca yeniden adlandırıldı; `other` artık seçilemez (`old`),
   eski kayıtlarda etiketi görünmeye devam eder. */
const PG_TYPES=[
  {id:'strength',    tr:'Kuvvet',                        en:'Strength',                 c:'#3aa0e6'},
  {id:'power',       tr:'Güç & Patlayıcılık',            en:'Power',                    c:'#f97316'},
  {id:'hypertrophy', tr:'Hipertrofi',                    en:'Hypertrophy',              c:'#a78bfa'},
  {id:'plyo',        tr:'Pliyometrik',                   en:'Plyometrics',              c:'#fb7185'},
  {id:'speed',       tr:'Çok Yönlü Hız',                 en:'Multidirectional Speed',   c:'#eab308'},
  {id:'conditioning',tr:'Kondisyon',                     en:'Conditioning',             c:'#ef4444'},
  {id:'mobility',    tr:'Mobilite',                      en:'Mobility',                 c:'#14b8a6'},
  {id:'prevention',  tr:'Sakatlık Riskini Azaltma',      en:'Injury Risk Reduction',    c:'#22c55e'},
  {id:'rehab',       tr:'Rehabilitasyon & Sahaya Dönüş', en:'Rehab & Return to Play',   c:'#ec4899'},
  {id:'recovery',    tr:'Toparlanma',                    en:'Recovery',                 c:'#06b6d4'},
  {id:'other',       tr:'Diğer',                         en:'Other',                    c:'#8b93a1',old:true},
];
const PG_TYPE_BY=Object.fromEntries(PG_TYPES.map(t=>[t.id,t]));
const pgTypeLbl=id=>{const t=PG_TYPE_BY[id];return t?L(t.tr,t.en):L('Türsüz','Untyped');};
const pgTypeCol=id=>(PG_TYPE_BY[id]||{c:'#8b93a1'}).c;
const pgIsTpl=p=>!p||p.kind!=='prog';
const pgNow=()=>new Date().toISOString();
const pgJson=o=>o==null?o:JSON.parse(JSON.stringify(o));
const pgName=p=>String((p&&p.name)||(p&&p.session&&p.session.name)||'').trim();

/* Programın seansı, düzenleyicinin okuyacağı biçimde: kimlik `tpl_` ile başlar, blok listesi var. */
function pgSession(p){
  const s=(p&&p.session&&typeof p.session==='object')?p.session:{};
  const id=String(s.id||'').startsWith('tpl_')?s.id:'tpl_'+((p&&p.id)||uid());
  return{...SESS({name:pgName(p)}),...s,id,name:s.name||pgName(p),blocks:Array.isArray(s.blocks)?s.blocks:[]};
}
/* Kart ve özet şeridi için sayılar: blok, adı yazılmış egzersiz, toplam set, süre. */
function pgStats(p){
  const bl=(p&&p.session&&Array.isArray(p.session.blocks))?p.session.blocks:[];
  let ex=0,sets=0;const names=[];
  bl.forEach(b=>(b.exercises||[]).forEach(e=>{
    const n=String(e&&e.name||'').trim();if(!n)return;
    ex++;names.push(n);
    const s=parseFloat(String(e.sets||'').replace(',','.'));if(isFinite(s)&&s>0)sets+=s;
  }));
  return{blocks:bl.length,ex,sets:Math.round(sets),names,dur:Number(p&&p.session&&p.session.duration)||0};
}
function pgNew(kind,type,name){
  const id=uid(),now=pgNow(),nm=String(name||'');
  const s=SESS({name:nm});
  return{id,kind,type:type||'',name:nm,note:'',created_at:now,updated_at:now,asg:[],
    session:{...s,id:'tpl_'+id,name:nm,blocks:[BLK(nm,'sc')]}};
}
/* Bağımsız kopya: yeni kimlikler (program, seans, bloklar), atama geçmişi taşınmaz. */
function pgClone(p,over){
  const id=uid(),now=pgNow();
  const s=pgJson(pgSession(p));
  const c={...pgJson(p),id,created_at:now,updated_at:now,asg:[],...(over||{})};
  return{...c,session:{...s,id:'tpl_'+id,name:c.name||s.name||'',
    blocks:(s.blocks||[]).map(b=>({...b,id:uid(),athletes:[],exercises:(b.exercises||[]).map(e=>({...e}))}))}};
}
/* Haftalık tekrarla açılmış, sıralı ve tekrarsız tarih listesi. */
function pgExpandDates(dates,weeks){
  const out=new Set();
  (dates||[]).forEach(d=>{if(!d)return;for(let w=0;w<Math.max(1,weeks||1);w++)out.add(fmt(addD(parseD(d),7*w)));});
  return[...out].sort();
}
/* Sporcu takvimine yazılacak seanslar, önceden kurulur: güncelleyici iki kez çalışsa da
   aynı kimlikler yazılır (geri alma bu kimliklerle yapılır). */
function pgPlan(prog,athIds,dates,time){
  const base=pgSession(prog);
  const nm=pgName(prog)||L('Program','Programme');
  const plan={};const ids=[];
  athIds.forEach(aid=>{plan[aid]={};dates.forEach(dk=>{
    const s=sessionFromClipboard(base);
    const ses={...s,name:nm,time:time||base.time||'17:00',progId:prog.id};
    plan[aid][dk]=ses;ids.push(ses.id);
  });});
  return{plan,ids};
}
function pgApplyPlan(athletes,plan){
  return(athletes||[]).map(a=>{
    const mine=plan[a.id];if(!mine)return a;
    const days={...(a.days||{})};
    Object.keys(mine).forEach(dk=>{
      const d=days[dk]||EDAY(dk);
      if((d.sessions||[]).some(s=>s&&s.id===mine[dk].id))return;
      days[dk]={...d,date:dk,sessions:[...(d.sessions||[]),mine[dk]]};
    });
    return{...a,days};
  });
}
function pgUndoPlan(athletes,ids,dates){
  const gone=new Set(ids);
  return(athletes||[]).map(a=>{
    if(!a.days)return a;
    let ch=false;const days={...a.days};
    dates.forEach(dk=>{const d=days[dk];if(!d||!d.sessions)return;
      const ss=d.sessions.filter(s=>!(s&&gone.has(s.id)));
      if(ss.length!==d.sessions.length){days[dk]={...d,sessions:ss};ch=true;}});
    return ch?{...a,days}:a;
  });
}
const pgAgo=iso=>{
  if(!iso)return'';
  const t=Date.parse(iso);if(!isFinite(t))return'';
  const m=Math.round((Date.now()-t)/60000);
  if(m<1)return L('az önce','just now');
  if(m<60)return L(`${m} dk önce`,`${m} min ago`);
  const h=Math.round(m/60);if(h<24)return L(`${h} sa önce`,`${h} h ago`);
  const d=Math.round(h/24);if(d<8)return L(`${d} gün önce`,`${d} d ago`);
  return fd(iso.slice(0,10));
};

/* ---- Simgeler (çizgi, currentColor) ---------------------------------------------- */
const PgIc=({d,size=15})=><svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8"
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const PG_IC={
  plus:<><path d="M12 5v14"/><path d="M5 12h14"/></>,
  send:<><path d="M4 12h12"/><path d="M12 6l6 6-6 6"/><path d="M20 5v14"/></>,
  copy:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M4 16V6a2 2 0 0 1 2-2h10"/></>,
  clip:<><rect x="6" y="4" width="12" height="17" rx="2"/><path d="M9 4h6v3H9z"/><path d="M9 12h6"/><path d="M9 16h4"/></>,
  tpl:<><path d="M5 4h10l4 4v12H5z"/><path d="M15 4v4h4"/><path d="M8 13h8"/><path d="M8 17h5"/></>,
  print:<><path d="M7 9V4h10v5"/><rect x="4" y="9" width="16" height="8" rx="1.5"/><path d="M7 14h10v6H7z"/></>,
  trash:<><path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/></>,
  search:<><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></>,
  cal:<><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16"/><path d="M9 3v4"/><path d="M15 3v4"/></>,
  users:<><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c2.3.2 3.9 1.8 4.5 4.8"/></>,
  check:<><path d="M5 12.5l4.5 4.5L19 7.5"/></>,
  x:<><path d="M6 6l12 12"/><path d="M18 6L6 18"/></>,
  bolt:<><path d="M13 3L5 13.5h6L10 21l8-10.5h-6z"/></>,
  back:<><path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/></>,
};

/* ---- Liste kartı ---------------------------------------------------------------- */
function PgCard({p,active,onOpen,onAssign,onDup}){
  const st=pgStats(p);
  const first=st.names.slice(0,3).join(' · ');
  return(<div className={'pg-card'+(active?' on':'')} style={{'--tc':pgTypeCol(p.type)}}>
    <button type="button" className="pg-card-b" onClick={onOpen} aria-pressed={active}>
      <span className="pg-card-top">
        <span className="pg-tdot" aria-hidden="true"/>
        <span className="pg-card-t">{pgTypeLbl(p.type)}</span>
        <span className="pg-card-ago">{pgAgo(p.updated_at||p.created_at)}</span>
      </span>
      <span className="pg-card-n">{pgName(p)||L('Adsız program','Untitled programme')}</span>
      <span className="pg-card-x">{first||L('Henüz egzersiz yok','No exercises yet')}{st.names.length>3?` +${st.names.length-3}`:''}</span>
      <span className="pg-card-m">
        <span><b>{st.blocks}</b> {L('blok','block'+(st.blocks===1?'':'s'))}</span>
        <span><b>{st.ex}</b> {L('egz.','ex.')}</span>
        {st.sets>0&&<span><b>{st.sets}</b> set</span>}
        {(p.asg||[]).length>0&&<span className="pg-card-asg" title={L('Bu programın yapılan atamaları','Times this programme was assigned')}>
          <PgIc d={PG_IC.send} size={11}/>{(p.asg||[]).length}</span>}
      </span>
    </button>
    <span className="pg-card-acts">
      <button type="button" className="pg-ib" onClick={onDup} title={L('Çoğalt','Duplicate')} aria-label={L('Çoğalt','Duplicate')}><PgIc d={PG_IC.copy} size={14}/></button>
      <button type="button" className="pg-ib pri" onClick={onAssign} title={L('Sporculara ata','Assign to athletes')} aria-label={L('Sporculara ata','Assign to athletes')}><PgIc d={PG_IC.send} size={14}/></button>
    </span>
  </div>);
}

/* ---- Tür seçici (açılır kutu) -----------------------------------------------------
   Renk noktalı düğme; tıklanınca tür listesi altında açılır. Dışarı tıklama ya da Esc kapatır,
   ok tuşları listede gezer. Eski (`old`) türler listede yok, seçiliyse düğmede adıyla durur. */
function PgTypePick({value,onChange}){
  const[open,setOpen]=useState(false);
  const[hi,setHi]=useState(-1);
  const ref=useRef(null);
  const list=PG_TYPES.filter(t=>!t.old);
  const cur=PG_TYPE_BY[value]||null;
  useEffect(()=>{
    if(!open)return;
    const out=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};
    document.addEventListener('mousedown',out);document.addEventListener('touchstart',out);
    return()=>{document.removeEventListener('mousedown',out);document.removeEventListener('touchstart',out);};
  },[open]);
  const pick=id=>{setOpen(false);if(id!==value)onChange(id);};
  const key=e=>{
    if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();
      if(!open){setOpen(true);setHi(Math.max(0,list.findIndex(t=>t.id===value)));return;}
      setHi(h=>{const n=list.length;return((h<0?0:h)+(e.key==='ArrowDown'?1:-1)+n)%n;});return;}
    if((e.key==='Enter'||e.key===' ')&&open&&hi>=0){e.preventDefault();pick(list[hi].id);}
  };
  return(<div className={'pg-tdd'+(open?' open':'')} ref={ref} style={{'--tc':cur?cur.c:'#8b93a1'}} onKeyDown={key}>
    <button type="button" className={'pg-tdd-b'+(cur?'':' empty')} aria-haspopup="listbox" aria-expanded={open}
      aria-label={L('Antrenman türü','Training type')}
      onClick={()=>{setOpen(o=>!o);setHi(list.findIndex(t=>t.id===value));}}>
      {cur&&<i aria-hidden="true"/>}
      <span>{cur?L(cur.tr,cur.en):L('Antrenman türü seç','Choose a training type')}</span>
      <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
    {open&&<div className="pg-tdd-m" role="listbox" aria-label={L('Antrenman türü','Training type')}>
      {list.map((t,i)=><button key={t.id} type="button" role="option" aria-selected={value===t.id}
        className={'pg-tdd-o'+(value===t.id?' on':'')+(i===hi?' hi':'')} style={{'--tc':t.c}}
        onMouseEnter={()=>setHi(i)} onClick={()=>pick(t.id)}>
        <i aria-hidden="true"/><span>{L(t.tr,t.en)}</span>
        {value===t.id&&<PgIc d={PG_IC.check} size={13}/>}</button>)}
    </div>}
  </div>);
}

/* ---- Şablon olarak kaydet penceresi -------------------------------------------------- */
/* `linked`: programın bağlı olduğu şablon (şablondan açıldıysa ya da daha önce şablon olarak
   kaydedildiyse). Varsa kaydetmek o şablonu GÜNCELLER; yeni şablon yalnızca istenirse açılır. */
function PgSaveTpl({prog,linked,onClose,onSave}){
  const[name,setName]=useState(linked?pgName(linked)||pgName(prog):pgName(prog));
  const[type,setType]=useState(prog.type||(linked&&linked.type)||'');
  useEffect(()=>{const k=e=>{if(e.key==='Escape')onClose();};document.addEventListener('keydown',k);return()=>document.removeEventListener('keydown',k);},[]);
  const ok=String(name).trim()&&type;
  return ReactDOM.createPortal(<div className="pg-scrim" onClick={onClose}>
    <div className="pg-dlg" role="dialog" aria-modal="true" aria-label={L('Şablon olarak kaydet','Save as template')} onClick={e=>e.stopPropagation()}>
      <div className="pg-dlg-h">
        <span className="pg-dlg-ic"><PgIc d={PG_IC.tpl} size={18}/></span>
        <div><b>{L('Şablon olarak kaydet','Save as template')}</b>
          <em>{linked?L(`Bu program "${pgName(linked)}" şablonuna bağlı: kaydedince o şablon güncellenir, yeni şablon açılmaz.`,`This programme is linked to "${pgName(linked)}": saving updates that template instead of adding a new one.`)
            :L('Programın bir kopyası şablon kütüphanesine, seçtiğin türün altına girer.','A copy of the programme goes into the template library, under the type you pick.')}</em></div>
        <button type="button" className="pg-ib" onClick={onClose} aria-label={L('Kapat','Close')}><PgIc d={PG_IC.x}/></button>
      </div>
      <label className="pg-fl"><span>{L('Şablon adı','Template name')}</span>
        <input autoFocus value={name} onChange={e=>setName(e.target.value)} placeholder={L('Örn. Alt vücut kuvvet A','e.g. Lower body strength A')}
          onKeyDown={e=>{if(e.key==='Enter'&&ok)onSave(String(name).trim(),type,!!linked);}}/></label>
      <div className="pg-fl"><span>{L('Antrenman türü','Training type')}</span>
        <PgTypePick value={type} onChange={setType}/></div>
      <div className="pg-dlg-f">
        <button type="button" className="btn sec sm" onClick={onClose}>{L('Vazgeç','Cancel')}</button>
        {linked&&<button type="button" className="btn sec sm" disabled={!ok} onClick={()=>onSave(String(name).trim(),type,false)}>{L('Yeni şablon olarak kaydet','Save as a new template')}</button>}
        <button type="button" className="btn sm" disabled={!ok} onClick={()=>onSave(String(name).trim(),type,!!linked)}>{linked?L('Şablonu güncelle','Update template'):L('Şablonu kaydet','Save template')}</button>
      </div>
    </div>
  </div>,document.body);
}

/* ---- Sporculara ata paneli ----------------------------------------------------------
   Sekmeden çıkmadan: iki haftalık gün şeridi (+ başka tarih), haftalık tekrar, saat, sporcu
   ızgarası (arama, pozisyona göre toplu seçim, o günlerde zaten seansı olanlar işaretli). */
function PgAssign({prog,athletes,onClose,onAssign}){
  const todayK=fmt(new Date());
  const[dates,setDates]=useState([todayK]);
  const[weeks,setWeeks]=useState(1);
  const[time,setTime]=useState((prog.session&&prog.session.time)||'17:00');
  const[sel,setSel]=useState([]);
  const[q,setQ]=useState('');
  const[other,setOther]=useState('');
  useEffect(()=>{const k=e=>{if(e.key==='Escape')onClose();};document.addEventListener('keydown',k);return()=>document.removeEventListener('keydown',k);},[]);
  /* Bu haftanın pazartesisinden başlayan 14 gün. */
  const strip=useMemo(()=>{const n=new Date();const mon=addD(n,-((n.getDay()+6)%7));
    return Array.from({length:14},(_,i)=>{const d=addD(mon,i);return{k:fmt(d),dn:(d.getDay()+6)%7,n:d.getDate(),m:d.getMonth()};});},[]);
  const togDate=k=>setDates(ds=>ds.includes(k)?ds.filter(x=>x!==k):[...ds,k].sort());
  const allDates=useMemo(()=>pgExpandDates(dates,weeks),[dates,weeks]);
  const extra=dates.filter(k=>!strip.some(s=>s.k===k));
  const list=athletes||[];
  const qn=phNorm(q);
  const shown=list.filter(a=>!qn||phNorm([a.name,a.position,a.number].join(' ')).includes(qn));
  const selSet=new Set(sel);
  const positions=useMemo(()=>{const m=new Map();list.forEach(a=>{const p=String(a.position||'').trim();if(p)m.set(p,(m.get(p)||[]).concat(a.id));});
    return[...m.entries()].sort((a,b)=>a[0].localeCompare(b[0],'tr'));},[list]);
  const busy=a=>allDates.reduce((n,dk)=>n+(((a.days||{})[dk]||{}).sessions||[]).length,0);
  const tog=id=>setSel(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id]);
  const addMany=ids=>setSel(s=>{const allOn=ids.every(i=>s.includes(i));return allOn?s.filter(x=>!ids.includes(x)):[...new Set([...s,...ids])];});
  const total=sel.length*allDates.length;
  const st=pgStats(prog);
  const MN_S=L('Oca Şub Mar Nis May Haz Tem Ağu Eyl Eki Kas Ara','Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec').split(' ');
  return ReactDOM.createPortal(<div className="pg-scrim pg-scrim-r" onClick={onClose}>
    <aside className="pg-asg" role="dialog" aria-modal="true" aria-label={L('Sporculara ata','Assign to athletes')} onClick={e=>e.stopPropagation()}
      style={{'--tc':pgTypeCol(prog.type)}}>
      <div className="pg-asg-h">
        <div className="pg-asg-ht">
          <span className="pg-asg-k">{L('Takvime ata','Assign to calendar')}</span>
          <b>{pgName(prog)||L('Adsız program','Untitled programme')}</b>
          <em><span className="pg-tdot" aria-hidden="true"/>{pgTypeLbl(prog.type)} · {st.blocks} {L('blok','block(s)')} · {st.ex} {L('egzersiz','exercise(s)')}</em>
        </div>
        <button type="button" className="pg-ib" onClick={onClose} aria-label={L('Kapat','Close')}><PgIc d={PG_IC.x}/></button>
      </div>
      <div className="pg-asg-b">
        <section className="pg-step">
          <div className="pg-step-h"><span className="pg-step-n">1</span><b>{L('Günler','Days')}</b>
            <em>{L('Birden fazla gün seçebilirsin','Pick as many days as you like')}</em></div>
          <div className="pg-strip">
            {strip.map((d,i)=>{const on=dates.includes(d.k);
              return<button key={d.k} type="button" aria-pressed={on}
                className={'pg-day'+(on?' on':'')+(d.k===todayK?' today':'')+(d.k<todayK?' past':'')+(i===7?' wk2':'')}
                onClick={()=>togDate(d.k)} title={fdLong(d.k)}>
                <span className="pg-day-dn">{dnL(d.dn)}</span><span className="pg-day-n">{d.n}</span>
                <span className="pg-day-m">{MN_S[d.m]}</span></button>;})}
          </div>
          <div className="pg-dates-x">
            {extra.map(k=><span key={k} className="pg-chip">{fd(k)}<button type="button" onClick={()=>togDate(k)} aria-label={L('Kaldır','Remove')}>×</button></span>)}
            <span className="pg-other">
              <DateDMY value={other} onChange={v=>{setOther(v);if(v&&!dates.includes(v))setDates(ds=>[...ds,v].sort());}} title={L('Başka bir tarih ekle','Add another date')}/>
            </span>
          </div>
          <div className="pg-row2">
            <label className="pg-fl sm"><span>{L('Haftalık tekrar','Repeat weekly')}</span>
              <select value={weeks} onChange={e=>setWeeks(Number(e.target.value)||1)}>
                {[1,2,3,4,5,6,8,10,12].map(n=><option key={n} value={n}>{n===1?L('Tekrar yok','No repeat'):L(`${n} hafta`,`${n} weeks`)}</option>)}
              </select></label>
            <label className="pg-fl sm"><span>{L('Saat','Time')}</span>
              <input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label>
          </div>
          {allDates.length>0&&<div className="pg-sumdates">
            <PgIc d={PG_IC.cal} size={13}/>
            <span>{allDates.length>6
              ?L(`${allDates.length} gün · ${fd(allDates[0])} → ${fd(allDates[allDates.length-1])}`,`${allDates.length} days · ${fd(allDates[0])} → ${fd(allDates[allDates.length-1])}`)
              :allDates.map(fd).join(' · ')}</span></div>}
        </section>
        <section className="pg-step">
          <div className="pg-step-h"><span className="pg-step-n">2</span><b>{L('Sporcular','Athletes')}</b>
            <em>{sel.length} / {list.length}</em>
            <span className="pg-step-acts">
              <button type="button" className="btn xs sec" onClick={()=>setSel(list.map(a=>a.id))}>{L('Tümü','All')}</button>
              <button type="button" className="btn xs sec" onClick={()=>setSel([])} disabled={!sel.length}>{L('Temizle','Clear')}</button>
            </span></div>
          {list.length===0?<div className="empty-st">{L('Kadroda sporcu yok — Kadro sekmesinden ekle.','No athletes on the roster — add them in the Roster tab.')}</div>:<>
            <div className="pg-search sm"><PgIc d={PG_IC.search} size={14}/>
              <input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder={L('Sporcu ara…','Search athletes…')} aria-label={L('Sporcu ara','Search athletes')}/></div>
            {positions.length>1&&<div className="pg-pos">
              {positions.map(([p,ids])=>{const on=ids.every(i=>selSet.has(i));
                return<button key={p} type="button" className={'pg-posb'+(on?' on':'')} onClick={()=>addMany(ids)}
                  title={L(`${p} pozisyonundakilerin hepsini seç / bırak`,`Select / clear everyone playing ${p}`)}>{p}<i>{ids.length}</i></button>;})}
            </div>}
            <div className="pg-aths">
              {shown.map(a=>{const on=selSet.has(a.id);const b=busy(a);
                return<button key={a.id} type="button" className={'pg-ath'+(on?' on':'')} aria-pressed={on} onClick={()=>tog(a.id)}>
                  <span className="pg-ath-av">{hasMedia(a.photo)?<img src={mediaSrc(a.photo)} alt="" loading="lazy"/>:skInit(a.name)}</span>
                  <span className="pg-ath-t"><span className="pg-ath-n">{a.name||L('(adsız)','(unnamed)')}</span>
                    <span className="pg-ath-s">{[a.number?`#${a.number}`:'',a.position||''].filter(Boolean).join(' · ')||' '}</span></span>
                  {b>0&&<span className="pg-ath-busy" title={L('Seçili günlerde takviminde zaten bu kadar seans var; yeni seans yanına eklenir','Sessions already on their calendar on the chosen days; the new one is added alongside')}>{b}</span>}
                  <span className="pg-ath-ck" aria-hidden="true"><PgIc d={PG_IC.check} size={12}/></span>
                </button>;})}
              {shown.length===0&&<div className="pg-none">{L('Aramaya uyan sporcu yok.','No athlete matches.')}</div>}
            </div>
          </>}
        </section>
      </div>
      <div className="pg-asg-f">
        <div className="pg-asg-tot">
          <b>{total}</b>
          <span>{total?L(`seans · ${sel.length} sporcu × ${allDates.length} gün`,`session${total===1?'':'s'} · ${sel.length} athlete${sel.length===1?'':'s'} × ${allDates.length} day${allDates.length===1?'':'s'}`)
            :L('Gün ve sporcu seç','Pick days and athletes')}</span>
        </div>
        <button type="button" className="btn sec sm" onClick={onClose}>{L('Vazgeç','Cancel')}</button>
        <button type="button" className="btn pg-go" disabled={!total} onClick={()=>onAssign(sel,allDates,time)}>
          <PgIc d={PG_IC.send}/>{L('Takvimlere yaz','Write to calendars')}</button>
      </div>
    </aside>
  </div>,document.body);
}

/* ---- Kütüphane (ana ekran: seçili kayıt yokken) ---------------------------------------
   Tam genişlik: üstte Programlarım / Şablonlar sekmesi, arama ve tür süzgeci; altında kartlar.
   Programlar son güncellenene göre düz ızgara (her kartta Ata / Çoğalt); şablonlar süzgeç yokken
   türe göre gruplu (her kartta "Kullan" → şablondan yeni program). Arama/süzgeç/sekme durumu
   üst bileşende tutulur: bir kayıttan geri dönünce aynı görünüm korunur. */
const pgMatch=(p,ft,qn)=>(!ft||(p.type||'')===(ft==='_none'?'':ft))&&
  (!qn.length||(()=>{const t=phNorm([pgName(p),pgTypeLbl(p.type),p.note||'',...pgStats(p).names].join(' '));return qn.every(x=>t.includes(x));})());
function PgLibrary({tab,setTab,q,setQ,ft,setFt,progs,tpls,onOpen,onUse,onBlank,onAssign,onDup}){
  const list=tab==='prog'?progs:tpls;
  const count=useMemo(()=>{const m={};list.forEach(p=>{const k=p.type||'';m[k]=(m[k]||0)+1;});return m;},[list]);
  const qn=phNorm(q).split(/\s+/).filter(Boolean);
  const shown=list.filter(p=>pgMatch(p,ft,qn));
  const searchRef=useRef(null);
  /* "/" arama kutusuna atlar (bir alana yazılmıyorsa). */
  useEffect(()=>{
    const k=e=>{if(e.key!=='/'||e.ctrlKey||e.metaKey||e.altKey)return;
      const t=e.target,tg=t&&t.tagName;if(tg==='INPUT'||tg==='TEXTAREA'||tg==='SELECT'||(t&&t.isContentEditable))return;
      if(searchRef.current){e.preventDefault();searchRef.current.focus();}};
    document.addEventListener('keydown',k);return()=>document.removeEventListener('keydown',k);
  },[]);
  /* Süzgeç yokken şablonlar türe göre bölümler (PG_TYPES sırası, türsüzler sonda). */
  const groups=tab==='prog'||ft?[{id:ft==='_none'?'':ft,items:shown,flat:true}]
    :[...PG_TYPES.map(t=>t.id),''].map(id=>({id,items:shown.filter(p=>(PG_TYPE_BY[p.type]?p.type:'')===id)})).filter(g=>g.items.length);
  const tplCard=t=>{const s=pgStats(t);const first=s.names.slice(0,3).join(' · ');
    return<div key={t.id} className="pg-tplc" style={{'--tc':pgTypeCol(t.type)}}>
      <button type="button" className="pg-tplc-b" onClick={()=>onOpen(t.id)} title={L('Şablonu aç','Open template')}>
        <span className="pg-card-top"><span className="pg-tdot" aria-hidden="true"/><span className="pg-card-t">{pgTypeLbl(t.type)}</span>
          <span className="pg-card-ago">{pgAgo(t.updated_at||t.created_at)}</span></span>
        <b>{pgName(t)||L('Adsız şablon','Untitled template')}</b>
        <span className="pg-tplc-x">{first||L('Henüz egzersiz yok','No exercises yet')}{s.names.length>3?` +${s.names.length-3}`:''}</span>
        <em>{s.ex} {L('egzersiz',s.ex===1?'exercise':'exercises')} · {s.blocks} {L('blok',s.blocks===1?'block':'blocks')}{s.dur?` · ${s.dur} ${L('dk','min')}`:''}</em>
      </button>
      <button type="button" className="pg-tplc-go" onClick={()=>onUse(t)} title={L('Bu şablondan yeni program aç','New programme from this template')}>
        <PgIc d={PG_IC.bolt} size={12}/>{L('Kullan','Use')}</button>
    </div>;};
  const progCard=p=><PgCard key={p.id} p={p} onOpen={()=>onOpen(p.id)} onAssign={()=>onAssign(p.id)} onDup={()=>onDup(p)}/>;
  const blank=<button key="_blank" type="button" className="pg-blank" onClick={onBlank}>
    <span className="pg-blank-ic"><PgIc d={PG_IC.plus} size={22}/></span>
    <b>{L('Boş program','Blank programme')}</b>
    <em>{tab==='prog'?L('Sıfırdan yaz ya da bir şablonu "Kullan"','Start from scratch, or "Use" a template')
      :L('Henüz şablon yok — bir programı "Şablon olarak kaydet" ile buraya ekle.','No templates yet — add one with "Save as template" on a programme.')}</em></button>;
  const showBlank=tab==='prog'?!ft&&!qn.length:list.length===0;
  return(<div className="pg-start">
    <div className="pg-start-h">
      <div className="pg-seg" role="tablist" aria-label={L('Kütüphane','Library')}>
        <button type="button" role="tab" aria-selected={tab==='prog'} className={tab==='prog'?'on':''} onClick={()=>{setTab('prog');setFt('');}}>
          <PgIc d={PG_IC.clip} size={14}/>{L('Programlarım','My Programmes')}<i>{progs.length}</i></button>
        <button type="button" role="tab" aria-selected={tab==='tpl'} className={tab==='tpl'?'on':''} onClick={()=>{setTab('tpl');setFt('');}}>
          <PgIc d={PG_IC.tpl} size={14}/>{L('Şablonlar','Templates')}<i>{tpls.length}</i></button>
      </div>
      {list.length>0&&<div className="pg-search"><PgIc d={PG_IC.search} size={14}/>
        <input ref={searchRef} type="search" value={q} onChange={e=>setQ(e.target.value)} aria-label={L('Ara','Search')}
          onKeyDown={e=>{if(e.key==='Escape'&&q){e.stopPropagation();setQ('');}}}
          placeholder={tab==='prog'?L('Program ya da egzersiz ara…','Search programmes or exercises…'):L('Şablon ya da egzersiz ara…','Search templates or exercises…')}/>
        <kbd aria-hidden="true">/</kbd></div>}
      <span className="pg-head-sp"/>
      <span className="pg-start-hint">{tab==='prog'
        ?L('Karta tıkla, burada açılsın. Sporculara tek tıkla ata.','Click a card to open it here. Assign to athletes in one click.')
        :L('Karta tıkla, şablon açılsın. "Kullan" ondan yeni program oluşturur.','Click to open a template. "Use" makes a new programme from it.')}</span>
    </div>
    {list.length>0&&<div className="pg-filt">
      <button type="button" className={'pg-fc'+(!ft?' on':'')} onClick={()=>setFt('')}>{L('Tümü','All')}<i>{list.length}</i></button>
      {PG_TYPES.filter(t=>count[t.id]).map(t=><button key={t.id} type="button" className={'pg-fc'+(ft===t.id?' on':'')}
        style={{'--tc':t.c}} onClick={()=>setFt(ft===t.id?'':t.id)}><span className="pg-tdot" aria-hidden="true"/>{L(t.tr,t.en)}<i>{count[t.id]}</i></button>)}
      {count['']>0&&<button type="button" className={'pg-fc'+(ft==='_none'?' on':'')} onClick={()=>setFt(ft==='_none'?'':'_none')}>{L('Türsüz','Untyped')}<i>{count['']}</i></button>}
    </div>}
    {list.length===0&&tab==='prog'&&<div className="pg-lib-empty">
      <PgIc d={PG_IC.clip} size={22}/>
      <b>{L('Henüz program yok','No programmes yet')}</b>
      <span>{L('Boş bir programla başla ya da Şablonlar sekmesinden birini "Kullan".','Start with a blank programme, or "Use" one from the Templates tab.')}</span>
    </div>}
    {groups.map((g,gi)=>(g.items.length>0||(gi===0&&showBlank))&&<section key={(g.id||'_none')+(g.flat?'f':'')} className="pg-gal-sec" style={{'--tc':pgTypeCol(g.id)}}>
      {!g.flat&&<h3 className="pg-gal-h"><span className="pg-tdot" aria-hidden="true"/>{pgTypeLbl(g.id)}<i>{g.items.length}</i></h3>}
      <div className={'pg-start-g'+(tab==='prog'?' prog':'')}>
        {gi===0&&showBlank&&tab==='prog'&&blank}
        {g.items.map(tab==='prog'?progCard:tplCard)}</div>
    </section>)}
    {list.length===0&&tab==='tpl'&&<div className="pg-start-g">{blank}</div>}
    {list.length>0&&shown.length===0&&<div className="pg-none">{L('Bu süzgece uyan kayıt yok.','Nothing matches this filter.')}
      {' '}<button type="button" className="pg-link" onClick={()=>{setQ('');setFt('');}}>{L('Süzgeci temizle','Clear filter')}</button></div>}
  </div>);
}

/* ---- Hızlı geçiş (düzenleyici başlığında) ---------------------------------------------
   Kütüphaneye dönmeden aynı türden (program/şablon) başka bir kayda atlamak için aranabilir
   açılır liste. Ok tuşları gezer, Enter açar, Esc kapatır. */
function PgJump({items,curId,isTpl,onPick}){
  const[open,setOpen]=useState(false);
  const[q,setQ]=useState('');
  const[hi,setHi]=useState(0);
  const ref=useRef(null);
  useEffect(()=>{
    if(!open)return;
    const out=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};
    document.addEventListener('mousedown',out);document.addEventListener('touchstart',out);
    return()=>{document.removeEventListener('mousedown',out);document.removeEventListener('touchstart',out);};
  },[open]);
  const qn=phNorm(q).split(/\s+/).filter(Boolean);
  const shown=items.filter(p=>pgMatch(p,'',qn)).slice(0,60);
  const pick=p=>{setOpen(false);setQ('');if(p&&p.id!==curId)onPick(p.id);};
  const key=e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);return;}
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const n=shown.length;if(!n)return;
      setHi(h=>(h+(e.key==='ArrowDown'?1:-1)+n)%n);return;}
    if(e.key==='Enter'){e.preventDefault();pick(shown[hi]);}
  };
  if(items.length<2)return null;
  return(<div className={'pg-jmp'+(open?' open':'')} ref={ref}>
    <button type="button" className="pg-back" aria-haspopup="listbox" aria-expanded={open}
      onClick={()=>{setOpen(o=>!o);setHi(Math.max(0,items.findIndex(p=>p.id===curId)));setQ('');}}>
      {isTpl?L('Diğer şablonlar','Other templates'):L('Diğer programlar','Other programmes')}<i>{items.length-1}</i>
      <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
    {open&&<div className="pg-jmp-m" onKeyDown={key}>
      <div className="pg-search sm"><PgIc d={PG_IC.search} size={13}/>
        <input autoFocus type="search" value={q} onChange={e=>{setQ(e.target.value);setHi(0);}} aria-label={L('Ara','Search')}
          placeholder={L('Ad ya da egzersiz…','Name or exercise…')}/></div>
      <div className="pg-jmp-l" role="listbox">
        {shown.map((p,i)=>{const s=pgStats(p);return<button key={p.id} type="button" role="option" aria-selected={p.id===curId}
          className={'pg-jmp-o'+(p.id===curId?' on':'')+(i===hi?' hi':'')} style={{'--tc':pgTypeCol(p.type)}}
          onMouseEnter={()=>setHi(i)} onClick={()=>pick(p)}>
          <span className="pg-tdot" aria-hidden="true"/>
          <span className="pg-jmp-n">{pgName(p)||L('Adsız','Untitled')}<em>{pgTypeLbl(p.type)} · {s.ex} {L('egz.','ex.')}</em></span>
          <span className="pg-card-ago">{pgAgo(p.updated_at||p.created_at)}</span></button>;})}
        {shown.length===0&&<div className="pg-none">{L('Eşleşen kayıt yok.','No match.')}</div>}
      </div>
    </div>}
  </div>);
}

/* ---- Sekme ---------------------------------------------------------------------- */
/* ---- Yazdır: küçük seçim menüsü (görselsiz / görsel ile) ---------------------------- */
/* Also used by the Individualization sheet's bar (640): `label` / `title` / `disabled`
   for its own wording, `right` to open the box leftwards from the button's right edge
   where the button sits at the right end of a row. */
function PgPrintBtn({onPrint,label,title,disabled,right}){
  const[open,setOpen]=useState(false);
  const ref=useRef(null);
  useEffect(()=>{
    if(!open)return;
    const out=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};
    const esc=e=>{if(e.key==='Escape')setOpen(false);};
    document.addEventListener('mousedown',out);document.addEventListener('touchstart',out);document.addEventListener('keydown',esc);
    return()=>{document.removeEventListener('mousedown',out);document.removeEventListener('touchstart',out);document.removeEventListener('keydown',esc);};
  },[open]);
  const go=w=>{setOpen(false);onPrint(w);};
  useEffect(()=>{if(disabled)setOpen(false);},[disabled]);
  return(<div className={'pg-pr'+(open?' open':'')} ref={ref}>
    <button type="button" className="btn sec sm" aria-haspopup="menu" aria-expanded={open} disabled={disabled} title={title}
      onClick={()=>setOpen(o=>!o)}>
      <PgIc d={PG_IC.print} size={14}/>{label||L('Yazdır','Print')}</button>
    {open&&<div className={'pg-pr-m'+(right?' right':'')} role="menu">
      <button type="button" role="menuitem" onClick={()=>go(false)}>{L('Görselsiz','Without images')}</button>
      <button type="button" role="menuitem" onClick={()=>go(true)}>{L('Görsel ile','With images')}</button>
    </div>}
  </div>);
}

function ProgramsView({data,setData,team,updateTeam}){
  const all=useMemo(()=>(Array.isArray(data.templates)?data.templates:[]).filter(p=>p&&p.id),[data.templates]);
  const progs=useMemo(()=>all.filter(p=>!pgIsTpl(p)).sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||''))),[all]);
  const tpls=useMemo(()=>all.filter(pgIsTpl).sort((a,b)=>String(b.updated_at||b.created_at||'').localeCompare(String(a.updated_at||a.created_at||''))),[all]);
  const[tab,setTab]=useState(()=>progs.length||!tpls.length?'prog':'tpl');
  const[q,setQ]=useState('');
  const[ft,setFt]=useState('');
  /* Açılışta hiçbir kayıt açık değil: ortada şablon galerisi durur, tıklanan kayıt orada açılır. */
  const[selId,setSelId]=useState(null);
  const[asgId,setAsgId]=useState(null);
  const[tplOpen,setTplOpen]=useState(false);
  const[toast,setToast]=useState(null);
  const toastT=useRef(null);
  const say=(msg,undo)=>{clearTimeout(toastT.current);setToast({msg,undo,k:Date.now()});toastT.current=setTimeout(()=>setToast(null),undo?9000:4000);};
  useEffect(()=>()=>clearTimeout(toastT.current),[]);

  const write=fn=>setData(prev=>({...prev,templates:fn(Array.isArray(prev.templates)?prev.templates:[])}));
  const patch=(id,upd)=>write(list=>list.map(p=>p&&p.id===id?{...p,...(typeof upd==='function'?upd(p):upd),updated_at:pgNow()}:p));
  /* Kütüphane ile düzenleyici aynı alanı paylaşır: görünüm değişince alanın başı ekranın
     üstünde kaldıysa ona kaydırılır (aşağıdaki bir kart açılınca düzenleyicinin başı görünsün). */
  const mainRef=useRef(null);
  const jumpRef=useRef(false);
  const open=id=>{setSelId(id);jumpRef.current=true;};
  /* Kütüphane sekmesi açık kaydın türüne uysun (geri dönünce doğru liste); tür değişirse süzgeç sıfırlanır. */
  const syncTab=p=>{const nt=pgIsTpl(p)?'tpl':'prog';if(nt!==tab){setTab(nt);setFt('');}};
  const close=()=>{if(sel)syncTab(sel);setSelId(null);jumpRef.current=true;};
  useEffect(()=>{
    if(!jumpRef.current)return;jumpRef.current=false;
    const el=mainRef.current;
    if(el&&el.getBoundingClientRect().top<0)el.scrollIntoView({behavior:'smooth',block:'start'});
  },[selId]);
  const add=(p,go=true)=>{write(list=>[p,...list]);if(go){open(p.id);syncTab(p);}};

  const sel=all.find(p=>p.id===selId)||null;
  const selSes=useMemo(()=>sel?pgSession(sel):null,[sel&&sel.session,sel&&sel.id]);
  const asgProg=asgId?all.find(p=>p.id===asgId):null;
  const athletes=(team&&team.athletes)||[];

  const newProg=(type)=>add(pgNew('prog',type||'',''));
  const fromTpl=t=>{const c=pgClone(t,{kind:'prog',name:pgName(t),tplId:t.id});add(c);say(L(`"${pgName(t)}" şablonundan yeni program açıldı`,`New programme opened from "${pgName(t)}"`));};
  const dup=p=>{const c=pgClone(p,{name:`${pgName(p)||L('Program','Programme')} ${L('(kopya)','(copy)')}`});add(c);say(L('Program çoğaltıldı','Programme duplicated'));};
  const del=p=>{if(!confirm(L(`"${pgName(p)||'Adsız program'}" silinsin mi? Sporcuların takvimine daha önce yazılan kopyalar kalır.`,`Delete "${pgName(p)||'Untitled programme'}"? Copies already written to athletes' calendars stay.`)))return;
    write(list=>list.filter(x=>x&&x.id!==p.id));if(selId===p.id)setSelId(null);say(L('Silindi','Deleted'));};
  /* Şablon olarak kaydet: program bir şablona bağlıysa (şablondan açıldı / daha önce kaydedildi)
     o şablon yerinde güncellenir; yoksa yeni şablon açılır ve program ona bağlanır — sonraki
     kayıtlar artık aynı şablonu günceller, her seferinde yeni kayıt birikmez. */
  const linkedTpl=p=>{const id=p&&p.tplId;return id?all.find(x=>x&&x.id===id&&pgIsTpl(x))||null:null;};
  const saveAsTpl=(name,type,update)=>{
    const src=sel;const lk=update?linkedTpl(src):null;setTplOpen(false);
    if(lk){
      const ses=pgJson(pgSession(src));
      patch(lk.id,{name,type,note:src.note||lk.note||'',session:{...ses,id:'tpl_'+lk.id,name}});
      say(L(`"${name}" şablonu güncellendi`,`Template "${name}" updated`));return;
    }
    const c=pgClone(src,{kind:'tpl',name,type});delete c.tplId;
    write(list=>[c,...list.map(p=>p&&p.id===src.id?{...p,tplId:c.id}:p)]);
    say(L(`Şablon kaydedildi · ${pgTypeLbl(type)}`,`Template saved · ${pgTypeLbl(type)}`));};
  /* Açık şablonun "Kaydet"i: düzenlemeler zaten bu şablonun üstüne yazılıyor; düğme yeni kayıt
     açmaz, aynı şablonu (adıyla birlikte) kaydedip onaylar. */
  const saveTpl=p=>{patch(p.id,q=>({session:{...pgSession(q),name:pgName(q)}}));
    say(L(`"${pgName(p)||'Şablon'}" güncellendi`,`"${pgName(p)||'Template'}" updated`));};
  /* Çıktının başlığında yalnızca kulübün adı durur ("Antrenman Programı" etiketi ve takımın
     yaş grubu yok): Kurulum'daki kulüp adı, yoksa takım adının parantez öncesi. */
  const clubTitle=()=>{const su=(team&&team.setup)||{};
    return String(su.clubName||'').trim()||String(su.teamName||'').replace(/\s*[(\[].*?[)\]]\s*$/,'').trim();};
  const printIt=(p,withImages)=>printDayA4(clubTitle(),pgName(p),[{...pgSession(p),name:pgName(p)||L('Program','Programme')}],
    {withImages:!!withImages,headLabel:''});
  const doAssign=(athIds,dates,time)=>{
    const prog=asgProg;if(!prog||!team)return;
    const{plan,ids}=pgPlan(prog,athIds,dates,time);
    updateTeam(team.id,t=>({athletes:pgApplyPlan(t.athletes,plan)}));
    const rec={at:pgNow(),dates,aths:athIds};
    write(list=>list.map(p=>p&&p.id===prog.id?{...p,asg:[rec,...(p.asg||[])].slice(0,12)}:p));
    setAsgId(null);
    const n=ids.length;
    say(L(`${n} seans ${athIds.length} sporcunun takvimine yazıldı`,`${n} session${n===1?'':'s'} written to ${athIds.length} athlete${athIds.length===1?'':'s'}' calendars`),
      ()=>{updateTeam(team.id,t=>({athletes:pgUndoPlan(t.athletes,ids,dates)}));
        write(list=>list.map(p=>p&&p.id===prog.id?{...p,asg:(p.asg||[]).filter(r=>r.at!==rec.at)}:p));
        say(L('Atama geri alındı','Assignment undone'));});
  };
  const athName=id=>{const a=athletes.find(x=>x.id===id);return a?a.name:'';};

  const st=sel?pgStats(sel):null;
  const isTpl=sel&&pgIsTpl(sel);
  return(<div className="pg">
    <PageHero title={L('Programlar','Programs')}
      sub={L('Program yaz, türüne göre şablon olarak sakla, sporcuların takvimine tek seferde ata.','Write programmes, keep them as templates by type, assign them to athletes’ calendars in one go.')}
      stats={[{v:progs.length,l:L('Program','Programmes')},{v:tpls.length,l:L('Şablon','Templates')},
        {v:all.reduce((n,p)=>n+(p.asg||[]).reduce((m,r)=>m+(r.aths||[]).length*(r.dates||[]).length,0),0),l:L('Atanan seans','Sessions assigned')}]}>
      <button type="button" className="btn pg-new" onClick={()=>newProg(ft&&ft!=='_none'?ft:'')}><PgIc d={PG_IC.plus}/>{L('Yeni Program','New Programme')}</button>
    </PageHero>
    <div className="pg-wrap">
      {/* ---- Düzenleyici ---- */}
      <section className="pg-main" ref={mainRef}>
        {!sel?<PgLibrary tab={tab} setTab={setTab} q={q} setQ={setQ} ft={ft} setFt={setFt} progs={progs} tpls={tpls}
          onOpen={open} onUse={fromTpl} onBlank={()=>newProg(ft&&ft!=='_none'?ft:'')} onAssign={setAsgId} onDup={dup}/>
        :<div className="pg-ed" style={{'--tc':pgTypeCol(sel.type)}} key={sel.id}>
          <div className="pg-head">
            <div className="pg-head-top">
              <button type="button" className="pg-back" onClick={close} title={L('Kütüphaneye dön','Back to the library')}>
                <PgIc d={PG_IC.back} size={14}/>{isTpl?L('Şablonlar','Templates'):L('Programlarım','My Programmes')}</button>
              <PgJump items={isTpl?tpls:progs} curId={sel.id} isTpl={isTpl} onPick={open}/>
              <span className={'pg-kind'+(isTpl?' tpl':'')}>{isTpl?L('ŞABLON','TEMPLATE'):L('PROGRAM','PROGRAMME')}</span>
              <span className="pg-head-ago">{L('Güncellendi','Updated')} {pgAgo(sel.updated_at||sel.created_at)}</span>
              <span className="pg-head-sp"/>
              <button type="button" className="pg-ib danger" onClick={()=>del(sel)} title={L('Sil','Delete')} aria-label={L('Sil','Delete')}><PgIc d={PG_IC.trash}/></button>
            </div>
            <LiveInput className="pg-name" value={sel.name||''} placeholder={isTpl?L('Şablonun adı','Template name'):L('Programın adı — örn. Alt Vücut Kuvvet A','Programme name — e.g. Lower Body Strength A')}
              onChange={v=>patch(sel.id,p=>({name:v,session:{...pgSession(p),name:String(v||'').trim()}}))} aria-label={L('Ad','Name')}/>
            <PgTypePick value={sel.type||''} onChange={v=>patch(sel.id,{type:v})}/>
            <LiveTextarea className="pg-note" value={sel.note||''} rows={1}
              placeholder={L('Kısa not: hedef, sezon dönemi, kime uygun…','Short note: aim, season phase, who it suits…')}
              onChange={v=>patch(sel.id,{note:v})}/>
            <div className="pg-bar">
              <button type="button" className="btn pg-go" onClick={()=>setAsgId(sel.id)}><PgIc d={PG_IC.users}/>{L('Sporculara Ata','Assign to Athletes')}</button>
              {isTpl
                ?<button type="button" className="btn sec sm" onClick={()=>saveTpl(sel)} title={L('Bu şablonu günceller — yeni program ya da şablon açmaz','Updates this template — opens no new programme or template')}>
                  <PgIc d={PG_IC.check} size={14}/>{L('Kaydet','Save')}</button>
                :<button type="button" className="btn sec sm" onClick={()=>setTplOpen(true)}><PgIc d={PG_IC.tpl} size={14}/>
                  {linkedTpl(sel)?L('Şablonu güncelle','Update template'):L('Şablon olarak kaydet','Save as template')}</button>}
              {isTpl
                ?<button type="button" className="btn sec sm" onClick={()=>fromTpl(sel)} title={L('Bu şablonun kopyasıyla yeni bir program açar','Opens a new programme from a copy of this template')}>
                  <PgIc d={PG_IC.bolt} size={14}/>{L('Programa dönüştür','Make a programme')}</button>
                :<button type="button" className="btn sec sm" onClick={()=>dup(sel)} title={L('Programın kopyasını açar','Opens a copy of this programme')}>
                  <PgIc d={PG_IC.copy} size={14}/>{L('Çoğalt','Duplicate')}</button>}
              <PgPrintBtn onPrint={w=>printIt(sel,w)}/>
            </div>
          </div>
          <div className="pg-stats">
            <div><b>{st.blocks}</b><span>{L('Blok','Blocks')}</span></div>
            <div><b>{st.ex}</b><span>{L('Egzersiz','Exercises')}</span></div>
            <div><b>{st.sets||'—'}</b><span>{L('Toplam set','Total sets')}</span></div>
            <div><b>{st.dur?st.dur:'—'}</b><span>{L('Süre (dk)','Duration (min)')}</span></div>
            <div className="pg-stats-asg">{(sel.asg||[]).length
              ?<><b>{(sel.asg||[]).reduce((m,r)=>m+(r.aths||[]).length*(r.dates||[]).length,0)}</b>
                <span title={(sel.asg||[]).slice(0,6).map(r=>`${fd(String(r.at).slice(0,10))}: ${(r.aths||[]).map(athName).filter(Boolean).join(', ')} → ${(r.dates||[]).map(fd).join(', ')}`).join('\n')}>
                  {L('Atanan seans','Assigned')} · {L('son','last')} {pgAgo(sel.asg[0].at)}</span></>
              :<><b>0</b><span>{L('Henüz atanmadı','Not assigned yet')}</span></>}</div>
          </div>
          <div className="pg-editor">
            <SessEd session={selSes} index={0} total={1}
              onUpdate={ns=>patch(sel.id,{session:ns})}
              onRemove={()=>patch(sel.id,p=>({session:{...pgSession(p),blocks:[]}}))}
              onDuplicate={()=>dup(sel)} onMove={()=>{}}
              printContext={{title:clubTitle(),subtitle:pgName(sel),hideBlockPrint:true}}/>
          </div>
        </div>}
      </section>
    </div>
    {tplOpen&&sel&&<PgSaveTpl prog={sel} linked={linkedTpl(sel)} onClose={()=>setTplOpen(false)} onSave={saveAsTpl}/>}
    {asgProg&&<PgAssign prog={asgProg} athletes={athletes} onClose={()=>setAsgId(null)} onAssign={doAssign}/>}
    {toast&&ReactDOM.createPortal(<div className="pg-toast" key={toast.k} role="status">
      <PgIc d={PG_IC.check}/><span>{toast.msg}</span>
      {toast.undo&&<button type="button" onClick={()=>{const u=toast.undo;setToast(null);u();}}>{L('Geri al','Undo')}</button>}
      <button type="button" className="pg-toast-x" onClick={()=>setToast(null)} aria-label={L('Kapat','Close')}><PgIc d={PG_IC.x} size={13}/></button>
    </div>,document.body)}
  </div>);
}
