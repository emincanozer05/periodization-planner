/* Static photographs keep empty categories visible. On hover or keyboard focus
   a saved photo from the category can fade in over the cover. */
const EX_COVERS={
  knee_dominant:'category-photos/1552106.jpg',
  hip_dominant:'category-photos/1517836357463-d25dfeac3438.jpg',
  upper_push:'category-photos/4162487.jpg',
  upper_pull:'category-photos/4162489.jpg',
  core:'category-photos/1571019613454-1cb2f99b2d8b.jpg',
  carry:'category-photos/4162479.jpg',
  olympic:'category-photos/2261485.jpg',
  plyometric:'tests/broad-jump.jpg',
  mds:'tests/lateral-cmj.jpg',
  med_ball:'category-photos/4162491.jpg',
  full_body:'category-photos/1599058917212-d750089bc07e.jpg',
  accessory:'category-photos/1581009146145-b5ef050c2e1e.jpg',
  fms:'fms/deep-squat.jpg',
  mobility:'tests/t-spine-rotation.jpg',
  motor_control:'fms/rotary-stability.jpg',
  other:'category-photos/1534438327276-14e5300c3a48.jpg',
};
function ExCategoryCover({id,photo,preview}){
  const [loaded,setLoaded]=useState('');
  const [failed,setFailed]=useState('');
  return <div aria-hidden="true" className="ex-cover" data-movement={id}>
    <img className="ex-cover-base" src={EX_COVERS[id]||EX_COVERS.other} alt="" decoding="async"/>
    {photo&&failed!==photo&&(preview||loaded===photo)&&<img className={'ex-cover-preview'+(loaded===photo?' ready':'')}
      src={photo} alt="" onLoad={()=>setLoaded(photo)} onError={()=>setFailed(photo)}/>}
  </div>;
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
  const [preview,setPreview]=useState(null);
  const categories=useMemo(()=>{
    const map=new Map([...TYPES,'__uncat__'].map(t=>[t,{count:0,photo:''}]));
    exercises.forEach(e=>{
      const entry=map.get(e.type)||map.get('__uncat__');
      entry.count++;
      const image=exPicture(e);
      if(!entry.photo&&hasMedia(image))entry.photo=mediaSrc(image);
    });
    return map;
  },[exercises,TYPES]);
  const open=exercises.find(e=>e.id===openId);
  const goBack=()=>{setActiveType(null);setFilt({});setQ('');};
  // Exercises with no/unknown category (e.g. auto-added from the program editor) live here
  // so the coach can find and categorise them later.
  const uncatCount=categories.get('__uncat__').count;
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
  const countFor=val=>categories.get(val).count;
  const selectCategory=v=>{setPreview(null);setActiveType(v||null);setFilt({});setQ('');};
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
            style={{'--cat':cat?.color||'var(--tile-lbl)'}} onClick={()=>selectCategory(val)}
            onMouseEnter={()=>setPreview(val)} onMouseLeave={()=>setPreview(null)}
            onFocus={()=>setPreview(val)} onBlur={()=>setPreview(null)}>
            <ExCategoryCover id={cat?.id} photo={categories.get(val).photo} preview={preview===val}/>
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

