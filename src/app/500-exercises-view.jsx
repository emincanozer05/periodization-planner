/* Movement pictograms in a shared 100-unit frame. Separate body and
   equipment strokes keep the figures readable at small tile sizes. */
function ExMovementMark({id}){
  const pose=(x,y,body,limbs,gear)=> <>
    <circle cx={x} cy={y} r="7" fill="currentColor"/>
    <path d={body} strokeWidth="14"/>
    <path d={limbs} strokeWidth="8"/>
    {gear&&<path d={gear} strokeWidth="4"/>}
  </>;
  const marks={
    knee_dominant:()=>pose(54,19,'M47 34L34 56','M34 56L64 58L55 83H66M48 34L63 43L82 42','M24 89H80'),
    hip_dominant:()=>pose(78,39,'M36 45L63 37','M36 45L48 60L43 83H54M62 39L66 71','M56 71H82M59 65V77M79 65V77'),
    upper_push:()=>pose(79,39,'M66 48L38 60','M39 60L12 73V80M67 49L67 78H76','M9 85H88'),
    upper_pull:()=>pose(50,28,'M50 42V62','M50 43L24 34L29 14M50 43L76 34L71 14M50 62L39 76L55 89','M12 12H88'),
    core:()=>pose(78,43,'M65 52L38 60','M38 60L12 68V76M65 53L61 74H82','M8 81H88'),
    carry:()=>pose(46,14,'M46 29L46 54','M46 54L62 65L68 85H77M46 54L35 74L18 79M42 30L31 43L31 55M50 30L61 48','M21 60H41V72H21ZM27 60V56H35V60'),
    olympic:()=>pose(50,28,'M50 42V60','M50 43L25 15M50 43L75 15M50 60L29 66L21 87M50 60L71 66L79 87','M7 14H93M14 6V22M86 6V22M8 9V19M92 9V19'),
    plyometric:()=>pose(60,13,'M52 27L36 46','M38 46L66 42L59 61H69M51 28L72 27L86 13','M49 89V70H90V89M14 65L22 55M21 76L30 65'),
    mds:()=>pose(71,17,'M59 29L40 50','M40 50L67 48L76 68H86M40 50L28 71L10 82M59 30L70 39L88 30M55 30L32 29L18 46','M7 56H22M9 65H15'),
    med_ball:()=>pose(38,24,'M38 39L43 60','M43 60L22 84M43 60L65 65L72 85M38 40L57 46L68 33','M83 22A10 10 0 1 1 63 22A10 10 0 1 1 83 22M66 15Q76 19 79 30'),
    full_body:()=>pose(50,19,'M50 34V57','M50 35L29 31L15 14M50 35L71 31L85 14M50 57L26 85M50 57L74 85'),
    accessory:()=><path strokeWidth="8" d="M32 68L68 32M15 52L48 85M52 15L85 48M9 65L35 91M65 9L91 35"/>,
    fms:()=>pose(50,23,'M50 37V55','M50 37L26 10M50 37L74 10M50 55L29 62L34 83M50 55L71 62L66 83','M11 9H89M17 90H83'),
    mobility:()=>pose(44,17,'M44 32L40 57','M40 57L72 57L72 82H83M40 57L27 82H9M44 33L23 23L13 8M44 33L64 48'),
    motor_control:()=>pose(74,39,'M40 48L60 42','M40 48L46 65L45 85H55M40 48L9 40M60 42L75 25L91 18','M27 92H65'),
  };
  return <svg className="ex-mark" viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round">
    {marks[id]?marks[id]():<path strokeWidth="6" d="M12 29V20H42L51 30H87V78H12V29ZM12 39H87"/>}
  </svg>;
}

function ExercisesView({data,setData}){
  /* The library is the S&C shelf only. Ball-practice drills (lib:'ball') stay stored —
     the ball-practice blocks still name them — but are no longer a library section. */
  const libTab='sc';
  const allEx=data.exercises||[];
  const exercises=useMemo(()=>allEx.filter(e=>exLib(e)===libTab),[allEx,libTab]);
  // Writes go back into the ONE list the app stores: the shelf is a view of it, never a
  // second copy, so nothing on the other shelf can be dropped by a write to this one.
  const setExercises=arr=>setData({...data,exercises:[...arr,...allEx.filter(e=>exLib(e)!==libTab)]});
  const[activeType,setActiveType]=useState(null);  // null => category grid; type name => exercises within
  const[q,setQ]=useState('');
  /* The category's filters, one value per field ({subType:'Vertical', equipment:'Band'});
     a field with no value is not filtered on. */
  const[filt,setFilt]=useState({});
  const[openId,setOpenId]=useState(null);
  const[mdBusy,setMdBusy]=useState(false);
  const openCard=useCallback(id=>setOpenId(id),[]);   // stable, so the memoised cards hold
  const TYPES=EX_TYPES;
  const SUBS=SUB_TYPES;

  const patch=(id,p)=>setData(prev=>({...prev,exercises:(prev.exercises||[]).map(e=>e.id===id?{...e,...p}:e)}));
  /* Muscles the coach typed that the fixed list does not carry, kept on the account so
     they are offered on every exercise from then on. */
  const muscleProps={
    customMuscles:Array.isArray(data.customMuscles)?data.customMuscles:[],
    onRememberMuscle:m=>setData(prev=>{const cur=Array.isArray(prev.customMuscles)?prev.customMuscles:[];
      const v=String(m||'').trim();
      if(!v||cur.some(x=>x.toLowerCase()===v.toLowerCase())||EX_MUSCLES.some(x=>x.toLowerCase()===v.toLowerCase()))return prev;
      return{...prev,customMuscles:[...cur,v]};}),
    onForgetMuscle:m=>setData(prev=>({...prev,customMuscles:(Array.isArray(prev.customMuscles)?prev.customMuscles:[]).filter(x=>x!==m)})),
  };
  const remove=id=>{if(window.confirm(L('Bu egzersiz silinsin mi?','Delete this exercise?'))){setExercises(exercises.filter(e=>e.id!==id));setOpenId(null);}};
  const addExercise=type=>{const t=type||activeType||'';
    const e={id:uid(),name:'',lib:libTab,type:t==='__uncat__'?'':t,subType:'',movePattern:'',contra:[],muscle:[],videoUrl:'',videoData:'',thumb:'',purpose:''};
    setExercises([e,...exercises]);setOpenId(e.id);};
  const typeCounts=useMemo(()=>{const m={};TYPES.forEach(t=>m[t]=0);exercises.forEach(e=>{if(TYPES.includes(e.type))m[e.type]=(m[e.type]||0)+1;});return m;},[exercises,TYPES]);
  const open=exercises.find(e=>e.id===openId);
  const goBack=()=>{setActiveType(null);setFilt({});setQ('');};
  // Exercises with no/unknown category (e.g. auto-added from the program editor) live here
  // so the coach can find and categorise them later.
  const uncatCount=exercises.filter(e=>!TYPES.includes(e.type)).length;
  /* The open shelf as a designed PDF in the app's language — every exercise as a card,
     its picture on the left in a frame of one fixed size and its details on the right.
     The descriptions are translated and the pictures read first, which takes a moment, so
     the button says it is working. */
  const downloadLibPdf=async()=>{
    if(mdBusy)return;
    setMdBusy(true);
    try{await downloadExLibraryPDF(exercises,{ball:false,libTab});}
    catch(e){console.warn('library PDF failed',e);
      alert(L('PDF oluşturulamadı — bağlantını kontrol edip tekrar dene.','The PDF could not be created — check your connection and try again.'));}
    finally{setMdBusy(false);}};
  /* The same shelf as a .txt — the file an AI project is loaded with as reference. */
  const downloadLibTxt=async()=>{
    if(mdBusy)return;
    setMdBusy(true);
    try{await downloadExLibraryText(exercises,{ball:false,libTab});}
    catch(e){console.warn('library text failed',e);
      alert(L('Metin dosyası oluşturulamadı — tekrar dene.','The text file could not be created — try again.'));}
    finally{setMdBusy(false);}};
  const mdBtn=<LibDownloadMenu compact={!activeType} disabled={exercises.length===0} busy={mdBusy} items={[
    {id:'pdf',label:'PDF',run:downloadLibPdf,
      hint:L('Uygulamanın diliyle, egzersiz görselleriyle','In the app language, with the exercise images')},
    {id:'txt',label:L('Metin (.txt)','Text (.txt)'),run:downloadLibTxt,
      hint:L('AI projesine referans dosyası olarak yüklenir','The reference file an AI project is loaded with')},
  ]}/>;
  // Top-right category dropdown (label → the active shelf's own category values).
  const CAT_OPTIONS=EX_TYPES.map(t=>[mvCatLabel(t),t]);
  if(uncatCount)CAT_OPTIONS.push([L('Kategorisiz','Uncategorized'),'__uncat__']);
  const countFor=val=>val==='__uncat__'?uncatCount:typeCounts[val];
  const selectCategory=v=>{setActiveType(v||null);setFilt({});setQ('');};
  const catDropdown=(
    <select className="ex-cat-dd" aria-label={L('Kategori','Category')} value={activeType||''} onChange={e=>selectCategory(e.target.value)}>
      <option value="">{L('Tüm kategoriler','All categories')}</option>
      {CAT_OPTIONS.map(([lbl,val])=><option key={val} value={val}>{lbl} ({countFor(val)})</option>)}
    </select>);

  // Search across the whole shelf only when a query is present.
  if(!activeType){
    const query=q.trim().toLowerCase();
    const results=query?exercises.filter(e=>(e.name||'').toLowerCase().includes(query)):null;
    return(<div className="ex-wrap ex-library">
      <datalist id="ex-types">{EX_TYPES.map(t=><option key={t} value={t}/>)}</datalist>
      <datalist id="ex-muscles">{EX_MUSCLES.map(t=><option key={t} value={t}/>)}</datalist>
      <div className="ex-lib-head">
        <div><h1>{L('Egzersiz Kütüphanesi','Exercise Library')}</h1>
          <div className="ex-lib-meta">{L('Kuvvet ve kondisyon','Strength & conditioning')} · <b>{exercises.length}</b> {L('egzersiz','exercises')}</div>
        </div>
        <div className="ex-lib-actions">
          {mdBtn}
          <button type="button" className="btn ex-create" onClick={()=>addExercise()}>＋ {L('Egzersiz Ekle','Add Exercise')}</button>
        </div>
      </div>
      <div className="ex-toolbar">
        <div className="ex-search">
          <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
          <input type="search" aria-label={L('Egzersiz ara','Search exercises')} value={q} onChange={e=>setQ(e.target.value)}
            placeholder={L('Tüm kategorilerde egzersiz ara…','Search all exercises…')}/>
        </div>
        {catDropdown}
      </div>
      {results&&<div className="ex-result-count" role="status">{L(`${results.length} sonuç`,`${results.length} results`)}</div>}
      {!results?<div className="ex-categories">
        {CAT_OPTIONS.map(([label,val])=>{
          const cat=mvCat(val),n=countFor(val);
          return <button type="button" key={val} className="ex-category"
            style={{'--cat':cat?.color||'var(--tile-lbl)'}} onClick={()=>selectCategory(val)}>
            <ExMovementMark id={cat?.id}/>
            <b>{label}</b>
            <svg className="ex-open" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"/></svg>
            <span><strong>{n}</strong> {L('egzersiz',n===1?'exercise':'exercises')}</span>
          </button>;
        })}
      </div>:results.length
        ?<div className="ex-grid">{results.map(e=><ExerciseCard key={e.id} ex={e} onOpen={openCard}/>)}</div>
        :<div className="ex-empty">{L('Aramanla eşleşen sonuç yok.','Nothing matches your search.')}</div>}
      {open && <ExerciseModal ex={open} onChange={p=>patch(open.id,p)} onDelete={()=>remove(open.id)} onClose={()=>setOpenId(null)} {...muscleProps}/>}
    </div>);
  }

  // ----- Inside a category -----
  const isUncat=activeType==='__uncat__';
  const sub=isUncat?null:(SUBS[activeType]||null);
  /* Every filter this category carries, in the order they are read: the sub-type first,
     then Hip / Knee Dominant's Action and Movement Pattern, then the category's own
     extras (EX_EXTRA_FILTERS). Each one filters on the entry field named by `key`. */
  const lift=!isUncat;
  const dims=[
    sub&&{key:'subType',label:sub.label,values:sub.values},
    lift&&ACTIONS_FOR[activeType]&&{key:'action',label:'Action',values:ACTIONS_FOR[activeType]},
    lift&&PATTERNS_FOR[activeType]&&{key:'pattern',label:'Movement Pattern',values:PATTERNS_FOR[activeType]},
    ...(lift?(EX_EXTRA_FILTERS[activeType]||[]):[]),
  ].filter(Boolean);
  const filtered=dims.some(d=>filt[d.key])||!!filt.difficulty;
  const ql=q.toLowerCase();
  const list=exercises.filter(e=>{
    if(isUncat){if(TYPES.includes(e.type))return false;}
    else if(e.type!==activeType)return false;
    if(q&&!(e.name||'').toLowerCase().includes(ql))return false;
    if(filt.difficulty&&e.difficulty!==filt.difficulty)return false;
    return dims.every(d=>!filt[d.key]||(d.multi?exMulti(e[d.key]).includes(filt[d.key]):e[d.key]===filt[d.key]));
  });

  return(<div className="ex-wrap">
    <datalist id="ex-types">{EX_TYPES.map(t=><option key={t} value={t}/>)}</datalist>
    <datalist id="ex-muscles">{EX_MUSCLES.map(t=><option key={t} value={t}/>)}</datalist>
    <div className="ex-top">
      <div>
        <button className="btn sec sm" onClick={goBack} style={{marginBottom:8}}>← {L('Kategoriler','Categories')}</button>
        <h1 className="ex-h1">{activeType==='FMS'&&<img className="ex-h1-logo" src={FMS_LOGO_SQ} alt=""/>}{isUncat?L('Kategorisiz','Uncategorized'):mvCatLabel(activeType)}</h1>
        {isUncat&&<div className="sub">{L('Programdan otomatik eklenen / kategorisi atanmamış egzersizler. Kart\'a tıklayıp kategori ata.','Exercises added automatically from the program / not yet assigned a category. Click a card to assign one.')}</div>}
        {dims.length>0&&<div className="sub">{L('Filtre:','Filter:')} <b>{dims.map(d=>exLabel(d.label)).join(' · ')}</b></div>}
      </div>
    </div>
    <div className="ex-toolbar">
      {catDropdown}
      <div className="ex-search"><span aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.4-3.4"/></svg></span><input value={q} onChange={e=>setQ(e.target.value)} placeholder={L(`${mvCatLabel(activeType)} ara…`,`Search ${mvCatLabel(activeType)}…`)}/></div>
      <button className="btn sm white" onClick={()=>addExercise()}>＋ {L('Egzersiz Ekle','Add Exercise')}</button>
        {mdBtn}
    </div>
    <div className="exf-bar">
      {dims.map(d=><FilterDD key={activeType+':'+d.key} label={exLabel(d.label)} values={d.values} lab={v=>mvTermOr(activeType,v)}
        value={filt[d.key]||''} onChange={v=>setFilt(f=>({...f,[d.key]:v}))}/>)}
      {filtered&&<button type="button" className="exf-clear" onClick={()=>setFilt({})}>✕ {L('Temizle','Clear')}</button>}
      <LevelSeg value={filt.difficulty||''} onChange={v=>setFilt(f=>({...f,difficulty:v}))}/>
    </div>
    {list.length===0&&<div className="ex-empty">{(filtered||q)
      ?L('Bu kategoride filtrelerine uyan sonuç yok. ','Nothing in this category matches your filters. ')
      :L('Bu kategoride egzersiz yok. ','No exercises in this category. ')}
      {L('Eklemek için','Add one with')} <b>＋ {L('Egzersiz Ekle','Add Exercise')}</b>{L('\'yı kullan.','.')}</div>}
    <div className="ex-grid">{list.map(e=><ExerciseCard key={e.id} ex={e} onOpen={openCard}/>)}</div>
    {open && <ExerciseModal ex={open} onChange={p=>patch(open.id,p)} onDelete={()=>remove(open.id)} onClose={()=>setOpenId(null)} {...muscleProps}/>}
  </div>);
}

