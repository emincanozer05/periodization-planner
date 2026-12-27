/* =========================================================
   THE PATTERN TABLE — where a session is written
   =========================================================
   One table, two homes: the calendar's block editor and the individualization brief. "Egzersiz
   Ekle" opens a row and its Kategori box files it; every category is a group of the table: the
   exercise (with its superset tag and an alternative under it), how many exercises of that
   pattern, then the prescription — sets, reps, time, tempo, RPE, load, rest — and a note.

   PlanTable draws it and knows nothing about where the rows live. A host (CalPlanGrid below
   for a calendar block, DiPatternPlan in the brief) hands in plain `groups` of `slots` and
   gets every edit back through `handlers`, addressed by the slot's own `key`:
     onCount(gid,n)           the "how many" stepper of a group
     onSlot(key,patch)        fields of one slot changed (name, link, sets, reps, duration,
                              tempo, rpe, load, rest, note, superset; the alternative's own
                              under a_name, a_sets … a_link; {alt:null} deletes it)
     onPick(key,item,isAlt)   an exercise was picked off the library
     onNew(key,name)          a name the library did not have was typed (optional)
     onRemove(key)            one exercise removed
     onRemoveGroup(gid)       the whole pattern removed
     onRowCat(key,id)         an uncategorised row was given a category
     onGroupCat(gid,id)       the group's category box (Kategori) was changed — every row of the
                              group takes it; '' takes the category off (the rows stay, written as
                              uncategorised work that the load distribution does not count)
     onType(key,id)           the row's type box (Tür: Squat, Yatay İtiş, Anti-rotasyon …) was
                              changed; a slot brings its choices in `typeOpts` [[id,label]…] and the
                              current one in `typeVal` (no box when a slot has none)
     onMove(key,dir)          the ↑ / ↓ buttons of a row, dir -1 or +1; a slot says whether it can
                              go either way in `canUp` / `canDown` (optional — no buttons without it)
     onLinkBlur(key,isAlt,v)  a link box was left — the host files it in the library
     renderDetail(key)        what the row's "more" button opens (optional) */
let PT_UID=0;
/* The suggestions behind the dropdown arrows. Any text is still accepted: a rep RANGE, a
   tempo the list does not have and a rest of "90 sn + 30 sn" are all valid answers. */
const ptSuggest=()=>({
  duration:['10 s','20 s','30 s','45 s','60 s','90 s','2 dk'],
  tempo:['2-0-1','3-0-1','3-1-1','2-1-1','4-0-1','1-0-1','X-0-X'],
  rpe:['4','5','6','6.5','7','7.5','8','8.5','9','10'],
  load:[L('Vücut ağırlığı','Bodyweight'),'50% 1RM','60% 1RM','65% 1RM','70% 1RM','75% 1RM','80% 1RM','85% 1RM','90% 1RM'],
  rest:[L('30 sn','30 sec'),L('45 sn','45 sec'),L('60 sn','60 sec'),L('90 sn','90 sec'),L('2 dk','2 min'),
    L('2-3 dk','2-3 min'),L('3 dk','3 min'),L('3-5 dk','3-5 min')],
});

/* Load and rest step in a unit ("5 kg", "60 s"). Whatever is written after the number stays
   (% 1RM, sn, dk) and steps by its own size; text with no number in front starts over. */
const PT_UNIT_STEP={kg:2.5,'%':5,s:15,sn:15,sec:15,dk:.5,min:.5};
const ptBumpUnit=(v,d,unit,start)=>{
  const m=String(v||'').trim().match(/^(\d+(?:[.,]\d+)?)\s*(.*)$/);
  if(!m)return d>0?`${start} ${unit}`:'';
  const suf=m[2]||unit,pct=suf.startsWith('%');
  const st=PT_UNIT_STEP[pct?'%':suf.split(/\s/)[0].toLowerCase()]||1;
  const n=Math.max(0,Math.round((parseFloat(m[1].replace(',','.'))+d*st)*100)/100);
  return pct?`${n}${suf}`:`${n} ${suf}`;
};
/* A number with a small up / down pair beside it. Text, not a number input, so "8-10" is
   a legal rep count; the arrows step a plain number and replace anything else. With a `unit`
   the box is load or rest: the arrows step in that unit, and `listId` still offers suggestions. */
function PtStep({value,onChange,label,min=1,max=99,unit,start,listId}){
  const[v,set]=useLiveValue(String(value==null?'':value),onChange);
  const bump=d=>{
    if(unit){set(ptBumpUnit(v,d,unit,start));return;}
    const n=parseInt(v,10);
    if(isNaN(n)){set(d>0?String(min):'');return;}
    set(String(Math.max(min,Math.min(max,n+d))));
  };
  return(<span className={'pt-step'+(v?' on':'')}>
    <input value={v} inputMode={unit?undefined:'numeric'} list={listId||undefined} aria-label={label} placeholder="—"
      onChange={e=>set(e.target.value.slice(0,unit?40:12))}/>
    <span className="pt-spin">
      <button type="button" tabIndex={-1} aria-label={L('Artır','Increase')} onClick={()=>bump(1)}/>
      <button type="button" tabIndex={-1} aria-label={L('Azalt','Decrease')} onClick={()=>bump(-1)}/>
    </span>
  </span>);
}
/* A box with a dropdown of suggestions (a native datalist) — type anything, or open the
   arrow and pick. */
function PtCombo({value,onChange,listId,label}){
  const[v,set]=useLiveValue(String(value==null?'':value),onChange);
  return(<span className={'pt-combo'+(listId?' dd':'')+(v?' on':'')}>
    <input value={v} list={listId||undefined} aria-label={label} placeholder="—" onChange={e=>set(e.target.value.slice(0,40))}/>
  </span>);
}
/* "A1" — the superset letter and the place in it. Pressing it opens the letter list. */
function PtTag({tag,val,onChange}){
  return(<label className={'pt-tag'+(val?' on':'')}
    title={L('Süperset grubu — aynı harfi paylaşan egzersizler süpersettir','Superset group — exercises that share a letter are a superset')}>
    <span>{tag}</span>
    <select value={val||''} aria-label={L('Süperset grubu','Superset group')} onChange={e=>onChange(e.target.value)}>
      <option value="">—</option>
      {SLOT_SS.map(o=><option key={o} value={o}>{o}</option>)}
    </select>
  </label>);
}
/* The row's type (Tür), as a small box beside its category. Pressing it
   opens the list. */
function PtSel({value,opts,onChange,label,ph}){
  if(!opts||!opts.length)return null;
  const known=opts.some(o=>o[0]===value);
  return(<label className={'pt-type'+(known?' on':'')} title={label}>
    <select value={known?value:''} aria-label={label} onChange={e=>onChange(e.target.value)}>
      <option value="">{ph}</option>
      {opts.map(o=><option key={o[0]} value={o[0]}>{o[1]}</option>)}
    </select>
  </label>);
}
/* The group's category (Kategori). It comes on its own — the exercise picked off the library
   brings its category — and can be changed, or taken off with ✕: a warm-up drill the library
   files under a category should not read as main work in the load distribution. */
function PtCat({value,color,options,onChange,label}){
  return(<span className={'pt-cat'+(value?' on':'')} style={{'--pat-c':color||'var(--border2)'}}>
    <label className="pt-catsel" title={value?L('Kategori — değiştirmek için seç','Category — pick to change it'):L('Kategori seç','Pick a category')}>
      <i className="pt-dot"/>
      <select value={value||''} aria-label={label} onChange={e=>onChange(e.target.value)}>
        <option value="">{value?L('— Kategorisiz','— No category'):L('Kategori seç…','Pick category…')}</option>
        {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
      </select>
    </label>
    {value&&<button type="button" className="pt-catx" onClick={()=>onChange('')}
      aria-label={L('Kategoriyi kaldır','Remove the category')}
      title={L('Kategoriyi kaldır — egzersiz kalır, yük dağılımına girmez','Remove the category — the exercise stays and is left out of the load distribution')}>✕</button>}
  </span>);
}
/* An exercise of a program row, filed into the library the way the row has it: its name (a
   card is added when the library has none), its Kategori · Tür · Yön, its link (only a card
   with no link takes one) and its picture (only a card with no picture of its own takes it —
   a picture already on the card is the coach's choice and stays). Giving a named row its
   category is what calls this: the exercise is then a real one, filed with what it carries. */
/* `force`: the coach set the category / type on the row, so the card takes them even when it
   is already filed elsewhere (setExerciseTags). */
function ptFileExercise(name,{pattern,plane,dir,image,link,force}={}){
  const nm=String(name||'').trim();
  if(!nm)return;
  const hit=exLibHit(nm);
  if(!hit)addExerciseToLibrary(nm);
  if(MV_KEYS.includes(pattern))(force?setExerciseTags:rememberExerciseTags)(nm,pattern,plane||'',dir||'');
  if(safeURL(link))rememberExerciseLink(nm,link);
  const img=String(image||'').trim();
  if(img&&!(hit&&hit.pic))rememberExerciseImage(nm,img);
}
/* What the library says an exercise is: its Kategori (`k`), and the Tür (`t`) and Yön (`d`) the
   card names outright — never a guess. null when the card has no category (or there is no card). */
const ptLibFiling=name=>mvLibFiling(exLibHit(name));
/* A row's Kategori · Tür · Yön (k, t, d) brought to what the library says about its exercise, so
   the coach never fills them in again: an exercise is filed once, in the library (or by setting
   them on any row, which files them there), and every program row writing it follows. What the
   card leaves blank the row keeps, where it belongs to the same category; a row moved to another
   category reads the rest off the name. null when the row already agrees, or the library has
   no category for the exercise. */
function ptAlignToLib(name,k,t,d){
  const f=ptLibFiling(name);
  if(!f)return null;
  const same=k===f.k;
  const type=f.t||(same?(mvTypes(f.k).includes(t)?t:''):mvGuessType(f.k,name));
  const dir=f.d||(same?(mvDirs(f.k).includes(d)?d:''):mvGuessDir(f.k,name,type));
  if(same&&(t||'')===type&&(d||'')===dir)return null;
  return{k:f.k,t:type||'',d:dir||''};
}
/* The exercise's picture, on the left of its card: the one put on the row itself, else the one
   the library carries for that name (its program image, else the video's thumbnail). The box
   takes a picture too: copy one and paste it in (Ctrl/Cmd+V, or click — the clipboard is read),
   or right-click for a file. `onImage(url)` gets the uploaded picture; '' takes it off. */
function PtImg({name,image,onImage}){
  const hit=exLibHit(name);
  /* The row's own picture first, the library's after it. A picture that does not load (an
     address that has gone stale) falls through to the next one instead of leaving the box
     empty, so a picture the library still holds is never hidden by a dead copy on the row.
     A Storage picture is given a moment first: the page's error handler (160) drops a broken
     copy the service worker kept and loads it again, and that second try must find the <img>
     still there. */
  const pics=[image,hit&&hit.image].filter((v,i,a)=>hasMedia(v)&&a.indexOf(v)===i);
  const[failed,setFailed]=useState([]);
  const pic=pics.find(p=>!failed.includes(p))||'';
  const failT=useRef(null);
  useEffect(()=>()=>clearTimeout(failT.current),[]);
  const onErr=()=>{const p=pic;clearTimeout(failT.current);
    failT.current=setTimeout(()=>setFailed(f=>f.includes(p)?f:[...f,p]),isStorageMediaUrl(mediaSrc(p))?4000:0);};
  const[busy,setBusy]=useState(false);
  const fileRef=useRef(null);
  const done=url=>{setBusy(false);if(url)onImage(url);};
  const save=f=>{if(f&&onImage){setBusy(true);handleImageUpload(f,'exercises',done);}};
  return(<div className={'pt-img'+(pic?' has':'')+(onImage?' paste':'')+(busy?' busy':'')}
    tabIndex={onImage?0:undefined} role={onImage?'button':undefined}
    aria-label={onImage?L('Egzersiz görseli — kopyaladığın görseli yapıştır','Exercise image — paste a copied picture'):undefined}
    title={onImage?L('Görsel yapıştır: bir görseli kopyala, buraya tıkla ya da Ctrl/Cmd+V · Sağ tık: dosya seç',
      'Paste a picture: copy one, click here or press Ctrl/Cmd+V · Right-click: choose a file'):undefined}
    onClick={onImage?(()=>pasteImageFromClipboard('exercises',done)):undefined}
    onPaste={onImage?(e=>{const f=imageFileFromPaste(e);if(f){e.preventDefault();save(f);}}):undefined}
    onContextMenu={onImage?(e=>{e.preventDefault();fileRef.current&&fileRef.current.click();}):undefined}>
    {pic
      ?<img key={pic} src={mediaSrc(pic)} alt={name||''} loading="lazy" onError={onErr} onLoad={()=>clearTimeout(failT.current)}/>
      :<span className="pt-img-ph" aria-hidden="true"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11"/></svg>
        <em>{busy?L('Yükleniyor…','Uploading…'):String(name||'').trim()?L('Görsel yok','No image'):L('Egzersiz seç','Pick an exercise')}</em>
        {onImage&&!busy&&<small>{L('Görsel yapıştır','Paste a picture')}</small>}</span>}
    {onImage&&image&&<button type="button" className="pt-img-x" title={L('Görseli kaldır','Remove the picture')}
      aria-label={L('Görseli kaldır','Remove the picture')} onClick={e=>{e.stopPropagation();onImage('');}}>✕</button>}
    {onImage&&<input ref={fileRef} type="file" accept="image/*" style={{display:'none'}} onClick={e=>e.stopPropagation()}
      onChange={e=>{const f=e.target.files&&e.target.files[0];if(f)save(f);e.target.value='';}}/>}
  </div>);
}
const ptSame=(a,b)=>{
  const ka=Object.keys(a),kb=Object.keys(b);
  /* `typeOpts` is a fresh array on every draw of the host; it counts as the same when it holds the same. */
  return ka.length===kb.length&&ka.every(k=>a[k]===b[k]||(Array.isArray(a[k])&&Array.isArray(b[k])&&JSON.stringify(a[k])===JSON.stringify(b[k])));
};
/* The link and note boxes carry a small line icon at their left. */
const PT_ICON_LINK=()=><svg className="pt-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1.5 1.5"/>
  <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1.5-1.5"/></svg>;
const PT_ICON_NOTE=()=><svg className="pt-ic" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
  strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>
  <path d="M14 3v5h5M9 13h6M9 17h6"/></svg>;
const PT_ALT_KEYS=['sets','reps','duration','tempo','rpe','load','rest','link'];
/* One exercise, beside its picture, in four lines: Kategori · Tür with the count at the end, the
   exercise (superset tag in its own box), its dose (sets, reps, time, tempo, RPE, load, rest —
   the label over each box), then the link, "Alternatif Ekle" and the note. Its alternative —
   written like an exercise with a dose of its own (a swap may be done at other sets, reps and
   load) — takes the same lines under them.
   Memoised on what it draws: a table of twenty rows is two hundred inputs, and a keystroke
   in one of them must not rebuild the other nineteen. */
/* Kaldırılan yükün hesabı için kutunun başlığındaki küçük anahtar: Tekrar'da "her taraf" (8 e/s), Yük'te
   "çift" (iki dambıl / kettlebell). Açık / kapalı, başka bir şey yok: kapalıysa ×1, açıksa ×2. Koç dokunmadıysa
   yazıdan ("8 e/s", "DBs") ya da kütüphaneden çıkan gösterilir; basınca kartın kendi seçimi olur (675 → liftMultFor). */
function PtPill({on,text,tip,onToggle}){
  return <button type="button" className={'pt-pill'+(on?' on':'')} aria-pressed={on} title={tip}
    onClick={e=>{e.preventDefault();e.stopPropagation();onToggle(on?'1':'2');}}>{text}</button>;
}
const PtRow=React.memo(function PtRow({gid,slot,grp,first,cb,ids,hasDetail,detailOpen}){
  const k=slot.key;
  const[altOn,setAltOn]=useState(false);
  const hasAlt=!!(slot.a_name||PT_ALT_KEYS.some(f=>slot['a_'+f]));
  const showAlt=hasAlt||altOn;
  const f=(name,v)=>cb.onSlot(k,{[name]:v});
  const lab=n=>`${grp.label} · ${n}`;
  const alab=n=>`${grp.label} · ${L('Alternatif','Alternative')} · ${n}`;
  const dose=(pre,labf)=><div className="pt-dose">
    <div className="pt-td" role="cell"><span className="pt-cl">{L('Set','Sets')}</span>
      <PtStep value={slot[pre+'sets']} onChange={v=>f(pre+'sets',v)} label={labf(L('Set','Sets'))} max={20}/></div>
    <div className="pt-td" role="cell"><span className="pt-cl">{L('Tekrar','Reps')}
      {pre===''&&slot.mi?<PtPill on={slot.ms===2} text={L('her taraf','each side')} onToggle={v=>f('liftSide',v)}
        tip={L('Her taraf açık: tekrar her bacak / kol için ayrı yapılıyor. Sporcu bir tarafın tekrarını yazar, sistem iki tarafı da sayar. Örnek: 8 e/s → sporcu 8 yazar, 16 tekrar sayılır.','Each side on: the reps are done on each leg / arm. The athlete enters one side\'s reps and both sides are counted. Example: 8 e/s → the athlete enters 8, 16 reps are counted.')}/>:null}</span>
      <PtStep value={slot[pre+'reps']} onChange={v=>f(pre+'reps',v)} label={labf(L('Tekrar','Reps'))} max={100}/></div>
    <div className="pt-td" role="cell"><span className="pt-cl">{L('Süre','Time')}</span>
      <PtCombo value={slot[pre+'duration']} onChange={v=>f(pre+'duration',v)} listId={ids.duration} label={labf(L('Süre (ör. 30s)','Time (e.g. 30s)'))}/></div>
    <div className="pt-td" role="cell"><span className="pt-cl">Tempo</span>
      <PtCombo value={slot[pre+'tempo']} onChange={v=>f(pre+'tempo',v)} listId={ids.tempo} label={labf('Tempo')}/></div>
    <div className="pt-td" role="cell"><span className="pt-cl">RPE</span>
      <PtCombo value={slot[pre+'rpe']} onChange={v=>f(pre+'rpe',v)} listId={ids.rpe} label={labf('RPE')}/></div>
    <div className="pt-td" role="cell"><span className="pt-cl">{L('Yük','Load')}
      {pre===''&&slot.mi?<PtPill on={slot.mi===2} text={L('çift','pair')} onToggle={v=>f('liftImpl',v)}
        tip={L('Çift açık: egzersiz iki dambılla (ya da iki kettlebell\'la) yapılıyor. Sporcu tek dambılın kilosunu yazar, sistem 2 ile çarpar. Örnek: 2 × 16 kg → sporcu 16 yazar, 32 kg sayılır.','Pair on: the exercise is done with two dumbbells (or two kettlebells). The athlete enters the weight of one and it is doubled. Example: 2 × 16 kg → the athlete enters 16, 32 kg is counted.')}/>:null}</span>
      <PtStep value={slot[pre+'load']} onChange={v=>f(pre+'load',v)} listId={ids.load} unit="kg" start={5} label={labf(L('Yük','Load'))}/></div>
    <div className="pt-td" role="cell"><span className="pt-cl">{L('Dinlenme','Rest')}</span>
      <PtStep value={slot[pre+'rest']} onChange={v=>f(pre+'rest',v)} listId={ids.rest} unit="s" start={60} label={labf(L('Dinlenme','Rest'))}/></div>
  </div>;
  const link=(pre,labf)=><span className="pt-field"><PT_ICON_LINK/><LiveInput className="pt-noteinp" value={slot[pre+'link']} maxLength={300}
    onChange={v=>f(pre+'link',v)} onBlur={e=>cb.onLinkBlur&&cb.onLinkBlur(k,pre==='a_',e.target.value)}
    placeholder={L('Link ekle...','Add a link...')} aria-label={labf('Link')}/></span>;
  const style={'--pat-c':grp.color||'var(--border2)'};
  const showCat=first||grp.pick,showType=!!(slot.typeOpts&&slot.typeOpts.length),showCnt=first&&!grp.pick;
  return(<div className={'pt-item'+(first?' first':'')+(cb.hasMove?' mv':'')} style={style}>
    <PtImg name={slot.name} image={slot.image} onImage={url=>{
      f('image',url);
      /* A picture pasted on the row goes into the library with the exercise at once — its name
         and its Kategori · Tür too — and replaces the one its window carries, so the two always
         show the same picture and the next programme (another athlete's too) that names this
         exercise shows the latest one by itself. Even under the brief, which otherwise files
         names only at the approval: pasting a picture on a named exercise is no typo. */
      const nm=String(slot.name||'').trim();
      if(url&&nm){const hit=exLibHit(nm);
        if(!hit)addExerciseToLibrary(nm);
        rememberExerciseTags(nm,slot.tagP,slot.tagS,slot.tagD);
        rememberExerciseImage(nm,url);}
    }}/>
    <div className="pt-body">
    {(showCat||showType||showCnt)&&<div className="pt-pat" role="rowheader">
      {/* A category covers its whole group and is set on its first row; an uncategorised row is
          given one on its own. */}
      {showCat&&<PtCat value={grp.pick?'':grp.pat} color={grp.color} options={grp.options} label={L('Kategori','Category')}
        onChange={v=>grp.pick?cb.onRowCat(k,v):cb.onGroupCat(gid,v)}/>}
      {showType&&<span className="pt-tdr">
        <PtSel value={slot.typeVal} opts={slot.typeOpts} label={lab(L(...mvTypeLab(grp.pat)))} ph={L(mvTypeLab(grp.pat)[0]+'…',mvTypeLab(grp.pat)[1]+'…')} onChange={v=>cb.onType(k,v)}/>
      </span>}
      {showCnt&&<span className="pt-cnt"><span className="pt-cl">{L('Egzersiz Adedi','Exercises')}</span><span className="pt-step cnt on">
        <input type="number" min={1} max={grp.max} value={grp.count} aria-label={lab(L('Egzersiz adedi','Exercises'))}
          onChange={e=>{if(e.target.value!=='')cb.onCount(gid,Number(e.target.value));}}/>
        <span className="pt-spin">
          <button type="button" tabIndex={-1} disabled={grp.count>=grp.max} aria-label={L('Bir egzersiz ekle','One more exercise')}
            onClick={()=>cb.onCount(gid,grp.count+1)}/>
          <button type="button" tabIndex={-1} disabled={grp.count<=1} aria-label={L('Bir egzersiz çıkar','One exercise fewer')}
            onClick={()=>cb.onCount(gid,grp.count-1)}/>
        </span></span></span>}
    </div>}
    <div className="pt-exrow" role="row">
      <div className="pt-td pt-ex" role="cell">
        <div className="pt-exmain">
          <PtTag tag={slot.tag} val={slot.tagVal} onChange={v=>f('superset',v)}/>
          <div className="pt-exname">
            <ExNameField value={slot.name} onChange={v=>f('name',v)} tags={{pattern:slot.tagP,plane:slot.tagS,dir:slot.tagD}}
              onNewName={cb.onNew?(nm=>cb.onNew(k,nm)):undefined}
              onPick={it=>cb.onPick(k,it,false)}/>
          </div>
          {hasDetail&&<button type="button" className={'pt-more'+(detailOpen?' on':'')} aria-expanded={detailOpen}
            onClick={()=>cb.toggleDetail(k)} title={L('Görsel, uygulama ve diğer ayrıntılar','Image, execution and other details')}>⋯</button>}
          <button type="button" className="pt-x" onClick={()=>cb.onRemove(k)}
            aria-label={L('Egzersizi kaldır','Remove exercise')} title={L('Bu egzersizi kaldır','Remove this exercise')}>✕</button>
        </div>
      </div>
    </div>
    {slot.mark?<div className="pt-mark">{slot.mark}</div>:null}
    {dose('',lab)}
    {slot.pc?<div className="pt-plyo">{slot.pc}</div>:null}
    <div className="pt-foot" role="row">
      <div className="pt-td pt-link" role="cell">{link('',lab)}</div>
      {!showAlt&&<button type="button" className="pt-altadd" onClick={()=>setAltOn(true)}
        title={L('Bu egzersiz yapılamazsa yerine ne yapılacağını yaz','Write what is done instead of this exercise')}>
        <i aria-hidden="true"/>{L('Alternatif Ekle','Add Alternative')}</button>}
      <div className="pt-td pt-note" role="cell"><span className="pt-field"><PT_ICON_NOTE/>
        <LiveInput className="pt-noteinp" value={slot.note} maxLength={240} onChange={v=>f('note',v)}
          placeholder={L('Not ekle...','Add a note...')} aria-label={lab(L('Not','Note'))}/></span>
      </div>
    </div>
    {showAlt&&<div className="pt-sec">
      <div className="pt-exrow" role="row">
        <div className="pt-td pt-ex" role="cell">
          <div className="pt-alt">
            <span className="pt-altk" title={L('Bu egzersiz yapılamazsa yerine yapılacak egzersiz','What is done if this exercise cannot be')}>⇄</span>
            <div className="pt-exname alt">
              <ExNameField value={slot.a_name||''} onChange={v=>f('a_name',v)} onPick={it=>cb.onPick(k,it,true)}
                tags={{pattern:slot.tagP}}/>
            </div>
            <button type="button" className="pt-altx" onClick={()=>{setAltOn(false);cb.onSlot(k,{alt:null});}}
              aria-label={L('Alternatifi sil','Delete the alternative')} title={L('Alternatifi sil','Delete the alternative')}>✕</button>
          </div>
        </div>
      </div>
      {dose('a_',alab)}
      <div className="pt-foot alt" role="row">
        <div className="pt-td pt-link" role="cell">{link('a_',alab)}</div>
      </div>
    </div>}
    </div>
    {/* The running order: a slim column at the card's right edge, ↑ at its top and ↓ at its foot. */}
    {cb.hasMove&&<div className="pt-mvcol">
      <button type="button" className="up" disabled={!slot.canUp} onClick={()=>cb.onMove(k,-1)}
        aria-label={L('Yukarı taşı','Move up')} title={L('Yukarı taşı','Move up')}/>
      <button type="button" className="dn" disabled={!slot.canDown} onClick={()=>cb.onMove(k,1)}
        aria-label={L('Aşağı taşı','Move down')} title={L('Aşağı taşı','Move down')}/>
    </div>}
  </div>);
},(a,b)=>a.gid===b.gid&&a.first===b.first&&a.cb===b.cb&&a.ids===b.ids&&a.hasDetail===b.hasDetail&&a.detailOpen===b.detailOpen
  &&ptSame(a.slot,b.slot)&&a.grp.label===b.grp.label&&a.grp.color===b.grp.color&&a.grp.count===b.grp.count
  &&a.grp.max===b.grp.max&&a.grp.pick===b.grp.pick&&a.grp.options===b.grp.options&&a.grp.pat===b.grp.pat);

function PlanTable({groups,handlers,max,detail,hasDetail,empty,onAdd,addLabel,children}){
  const uid=useRef(0);if(!uid.current)uid.current=++PT_UID;
  const ids=useMemo(()=>({duration:`pt-dur-${uid.current}`,tempo:`pt-tempo-${uid.current}`,rpe:`pt-rpe-${uid.current}`,load:`pt-load-${uid.current}`,rest:`pt-rest-${uid.current}`}),[]);
  const sug=ptSuggest();
  const[openDet,setOpenDet]=useState(()=>new Set());
  /* The handlers a row holds on to have to keep their identity, or the memo never holds. */
  const live=useRef(handlers);live.current=handlers;
  const cb=useMemo(()=>({
    onSlot:(k,p)=>live.current.onSlot(k,p),
    onPick:(k,it,alt)=>live.current.onPick(k,it,alt),
    onNew:handlers.onNew?((k,nm)=>live.current.onNew&&live.current.onNew(k,nm)):null,
    onRemove:k=>live.current.onRemove(k),
    onRemoveGroup:g=>live.current.onRemoveGroup(g),
    onCount:(g,n)=>live.current.onCount(g,n),
    onGroupCat:(g,v)=>live.current.onGroupCat&&live.current.onGroupCat(g,v),
    onRowCat:(k,v)=>live.current.onRowCat&&live.current.onRowCat(k,v),
    onLinkBlur:(k,alt,v)=>live.current.onLinkBlur&&live.current.onLinkBlur(k,alt,v),
    onType:(k,v)=>live.current.onType&&live.current.onType(k,v),
    onMove:(k,d)=>live.current.onMove&&live.current.onMove(k,d),
    hasMove:!!handlers.onMove,
    toggleDetail:k=>setOpenDet(s=>{const n=new Set(s);n.has(k)?n.delete(k):n.add(k);return n;}),
  // eslint-disable-next-line
  }),[!!handlers.onNew,!!handlers.onMove]);
  const rows=groups.filter(g=>g.slots.length);
  return(<div className="pt">
    {rows.length>0
      ?<div className="pt-scroll"><div className="pt-grid" role="table" aria-label={L('Antrenman tablosu','Training table')}>
        <datalist id={ids.duration}>{sug.duration.map(o=><option key={o} value={o}/>)}</datalist>
        <datalist id={ids.tempo}>{sug.tempo.map(o=><option key={o} value={o}/>)}</datalist>
        <datalist id={ids.rpe}>{sug.rpe.map(o=><option key={o} value={o}/>)}</datalist>
        <datalist id={ids.load}>{sug.load.map(o=><option key={o} value={o}/>)}</datalist>
        <datalist id={ids.rest}>{sug.rest.map(o=><option key={o} value={o}/>)}</datalist>
        {rows.map(g=><div key={g.id} className="pt-grp" role="rowgroup">
          {g.slots.map((s,ix)=><React.Fragment key={s.key}>
            <PtRow gid={g.id} slot={s} grp={{label:g.label,color:g.color,count:g.slots.length,max:max||6,pick:!!g.pick,options:g.options,pat:g.pat||''}}
              first={ix===0} cb={cb} ids={ids} hasDetail={!!hasDetail} detailOpen={openDet.has(s.key)}/>
            {hasDetail&&openDet.has(s.key)&&<div className="pt-detail" role="row"><div role="cell">{detail(s.key)}</div></div>}
          </React.Fragment>)}
        </div>)}
      </div></div>
      :(onAdd
        ?<button type="button" className="pt-empty pt-emptybtn" onClick={onAdd}>+ {addLabel}</button>
        :<div className="pt-empty">{empty||L('Bir kategori seç ya da egzersiz ekle.','Pick a category or add an exercise.')}</div>)}
    {rows.length>0&&onAdd&&<button type="button" className="iv-addslot pt-add" onClick={onAdd}>+ {addLabel}</button>}
    {children}
  </div>);
}

/* ---- Phases and the load window: one look for both homes ------------------
   The calendar's block editor and the individualization brief cut a session into phases the
   same way, so they draw them with the same three pieces: the bar that adds a phase (only the
   ready-made phases not open yet, then a phase named by hand) with the weekly load
   distribution at its right, the header of each phase (fold, name typed over, how many
   exercises, ✕), and the tray of rows not placed in a phase. */
/* Whose weekly load distribution the bar's button opens: the calendar (team or athlete) and the
   brief provide it; without a provider there is no button. The brief also hands over `rec`, what the
   suggested exercises (605) are computed from, and `recAct`, what adds one to the table and takes it
   back: they open from a button on the window's bar; without them there is no such button. */
const PlanLoadCtx=React.createContext(null);
function LoadDistButton(){
  const ctx=React.useContext(PlanLoadCtx);
  const[open,setOpen]=useState(false);
  useEffect(()=>{
    if(!open)return;
    const esc=e=>{if(e.key==='Escape')setOpen(false);};
    document.addEventListener('keydown',esc);
    return()=>document.removeEventListener('keydown',esc);
  },[open]);
  if(!ctx)return null;
  return(<>
    <button type="button" className={'pp-load'+(open?' on':'')} aria-pressed={open} onClick={()=>setOpen(o=>!o)}
      title={L('Haftalık yük dağılımını bir pencerede göster — kategori ve türe göre','Show the weekly load distribution in a window — by category and type')}>
      <i aria-hidden="true">◔</i><span>{L('Haftalık Yük Dağılımı','Weekly Load Distribution')}</span></button>
    {/* A small window at the side of the screen — no backdrop, the page behind stays usable. */}
    {open&&ReactDOM.createPortal(<aside className="di-loadwin" role="dialog" aria-label={L('Haftalık Yük Dağılımı','Weekly Load Distribution')}>
      <div className="di-loadwin-hd">
        <b>{L('Haftalık Yük Dağılımı','Weekly Load Distribution')}{ctx.name?` — ${ctx.name}`:''}</b>
        <button type="button" className="x-btn" onClick={()=>setOpen(false)} aria-label={L('Kapat','Close')}>✕</button>
      </div>
      <div className="di-loadwin-body">
        <MuscleLoadDistribution days={ctx.days||{}} refDate={ctx.date} title={null} initialMode="4w"
          alt={ctx.rec&&srSession(ctx.rec.session)!=='hidden'?{label:L('Önerilen Egzersizler','Suggested Exercises'),body:<StrengthRecs rec={ctx.rec} act={ctx.recAct}/>}:null}/>
      </div>
    </aside>,document.body)}
  </>);
}
/* The phases saved for this athlete, one ready-made phase at a time: a small list under the
   phase's chip. Picking one adds its exercises to that phase (opening it if it is not open);
   ✕ forgets a saved one. `solo` is the chip of a phase already open — the list alone, with its name. */
/* A saved phase in full, beside the list while the pointer (or focus) is on it: every exercise
   with its tag, category, dose, note and alternative. */
function PhaseBankPeek({it}){
  return(<div className="pp-peek" role="tooltip">
    <div className="pp-peek-hd"><b>{it.title}</b><em>{L(`${it.count} egzersiz`,`${it.count} exercise${it.count!==1?'s':''}`)}</em></div>
    <ol className="pp-peek-list">{(it.detail||[]).map((r,i)=><li key={i} style={{'--pat-c':r.color||'var(--border2)'}}>
      <span className="pp-peek-tag">{r.tag}</span>
      <div className="pp-peek-b">
        <b>{r.name}</b>
        {(r.cat||r.dose)&&<span className="pp-peek-meta">{r.cat&&<i className="pp-peek-cat">{r.cat}</i>}{r.dose}</span>}
        {r.alt&&<span className="pp-peek-alt">⇄ {r.alt}{r.altDose?` · ${r.altDose}`:''}</span>}
        {r.note&&<span className="pp-peek-note">{r.note}</span>}
      </div>
    </li>)}</ol>
  </div>);
}
function PhaseBankMenu({kind,label,items,onPick,onForget,solo}){
  const[open,setOpen]=useState(false);
  const[peek,setPeek]=useState(null);
  const ref=useRef(null);
  useEffect(()=>{
    if(!open)return;
    const out=e=>{if(ref.current&&!ref.current.contains(e.target))setOpen(false);};
    const esc=e=>{if(e.key==='Escape')setOpen(false);};
    document.addEventListener('mousedown',out);document.addEventListener('keydown',esc);
    return()=>{document.removeEventListener('mousedown',out);document.removeEventListener('keydown',esc);};
  },[open]);
  useEffect(()=>{if(!open)setPeek(null);},[open]);
  const shown=peek&&items.find(x=>x.id===peek);
  return(<span className="pp-bank" ref={ref}>
    <button type="button" className={'pp-bank-btn'+(solo?' solo':'')+(open?' on':'')} aria-haspopup="menu" aria-expanded={open}
      onClick={()=>setOpen(o=>!o)}
      title={L(`Bu sporcu için kaydedilmiş ${label} (${items.length}) — seçtiğin tek tuşla eklenir`,
        `${label} saved for this athlete (${items.length}) — the one you pick is added in one click`)}>
      {solo?<>{label} · </>:null}<i aria-hidden="true">↺</i> {items.length}<u aria-hidden="true">▾</u></button>
    {open&&<div className="pp-bank-pop" role="menu" aria-label={L(`Kayıtlı ${label}`,`Saved ${label}`)}>
      <div className="pp-bank-hd"><b>{L(`Kayıtlı ${label}`,`Saved ${label}`)}</b>
        <span>{L('Seçtiğin faz tabloya eklenir','The one you pick is added to the table')}</span></div>
      <div className="pp-bank-list" onMouseLeave={()=>setPeek(null)}>{items.map(it=><div key={it.id} className={'pp-bank-row'+(peek===it.id?' on':'')}
        onMouseEnter={()=>setPeek(it.id)} onFocus={()=>setPeek(it.id)}>
        <button type="button" role="menuitem" className="pp-bank-pick" onClick={()=>{setOpen(false);onPick(kind,it.id);}}>
          <span className="pp-bank-top"><b>{it.title}</b><em>{L(`${it.count} egzersiz`,`${it.count} exercise${it.count!==1?'s':''}`)}</em></span>
          <span className="pp-bank-ex">{it.names}</span>
        </button>
        {onForget&&<button type="button" className="pp-bank-x" onClick={()=>{if(confirm(L('Bu kayıtlı faz silinsin mi?','Delete this saved phase?')))onForget(kind,it.id);}}
          aria-label={L('Kayıtlı fazı sil','Delete the saved phase')} title={L('Kayıtlı fazı sil','Delete the saved phase')}>✕</button>}
      </div>)}</div>
      {shown&&<PhaseBankPeek it={shown}/>}
    </div>}
  </span>);
}
/* `presets` are the ready-made phases not open yet ({id,label}); `onAdd(id)` opens one, '' a
   phase named by hand. `bank` (optional) holds the phases saved for the athlete, per ready-made
   phase: [{id,label,items:[{id,title,count,names}]}]; `onPickSaved(kind,id)` adds one,
   `onForgetSaved(kind,id)` forgets one. */
function PlanPhaseBar({presets,onAdd,bank,onPickSaved,onForgetSaved}){
  const saved=id=>{const b=(bank||[]).find(x=>x.id===id);return b&&b.items.length?b:null;};
  /* The ready-made phases in their own order, whether open or not. */
  const ids=[...new Set([...(bank||[]).map(b=>b.id),...presets.map(p=>p.id)])];
  return(<div className="pp-bar">
    <span className="pp-bar-l">{L('Fazlar','Phases')}</span>
    <div className="pp-bar-add">
      {ids.map(id=>{const p=presets.find(x=>x.id===id),b=saved(id);
        /* A phase already open still offers what was saved for it. */
        if(!p)return b?<PhaseBankMenu key={id} solo kind={id} label={b.label} items={b.items} onPick={onPickSaved} onForget={onForgetSaved}/>:null;
        const add=<button type="button" className="pp-add" onClick={()=>onAdd(id)}
          title={L('Hazır faz — adı yazmana gerek yok','A ready-made phase — no name to type')}>+ {p.label}</button>;
        return b?<span key={id} className="pp-split">{add}
          <PhaseBankMenu kind={id} label={p.label} items={b.items} onPick={onPickSaved} onForget={onForgetSaved}/></span>
          :<React.Fragment key={id}>{add}</React.Fragment>;})}
      <button type="button" className="pp-add custom" onClick={()=>onAdd('')}
        title={L('Adını kendin yazacağın bir faz ekle','Add a phase you name yourself')}>+ {L('Özel Faz','Custom Phase')}</button>
    </div>
    <LoadDistButton/>
  </div>);
}
/* "Kaydet" on a ready-made phase's header: puts the phase into the athlete's phase bank (the
   list beside the phase in the bar above). Nothing is banked on its own. `state` comes from
   phbState: 'empty' (nothing written yet), 'saved' (this exact phase is already in the bank),
   'dirty' (can be saved). */
function PhaseSaveBtn({state,onSave}){
  const saved=state==='saved';
  return(<button type="button" className={'pp-save'+(saved?' done':'')} disabled={state!=='dirty'} onClick={onSave}
    title={saved?L('Bu faz kayıtlı — Fazlar çubuğundaki listesinde','This phase is saved — in its list on the Phases bar')
      :state==='empty'?L('Kaydedilecek egzersiz yok','No exercises to save')
      :L('Bu fazı kaydet — Fazlar çubuğundaki listesine eklenir, sonra tek tıkla geri eklenebilir','Save this phase — it goes into its list on the Phases bar, to add back in one click')}>
    {saved?'✓ '+L('Kayıtlı','Saved'):L('Kaydet','Save')}</button>);
}
/* One phase: `cls` is its colour (pc0…pc5, or 'loose' for the tray), `name` its name with
   `onRename` to type over it (none for the tray), `count` how many exercises it holds.
   `onMove(d)` (none for the tray) moves the phase one place up (-1) or down (+1) in the running
   order; `canUp` / `canDown` say whether there is a place to go. */
function PlanPhase({cls,name,onRename,count,unit,folded,onFold,onClose,onMove,canUp,canDown,acts,note,children}){
  return(<section className={'pp-sec '+cls+(folded?' folded':'')}>
    <header className="pp-h">
      <button type="button" className="pp-ch" aria-expanded={!folded} onClick={onFold}
        title={folded?L('Bu bölümü aç','Expand this section'):L('Bu bölümü daralt','Collapse this section')}>{folded?'▶':'▼'}</button>
      <i className="pp-dot"/>
      {onRename
        ?<PhaseNameInput className="pp-nm" value={name} onChange={onRename} title={L('Faz adı — değiştirmek için yaz','Phase name — type to change it')}/>
        :<span className="pp-nm static">{name}</span>}
      <span className="pp-n">{count} {unit||L('egzersiz','exercises')}</span>
      {note?<span className="pp-note">{note}</span>:null}
      <span className="pp-acts">{acts}
        {onMove&&<span className="pp-ord">
          <button type="button" className="pp-o" disabled={!canUp} onClick={()=>onMove(-1)}
            title={L('Bu fazı bir üste taşı','Move this phase up')} aria-label={L('Fazı yukarı taşı','Move the phase up')}>↑</button>
          <button type="button" className="pp-o" disabled={!canDown} onClick={()=>onMove(1)}
            title={L('Bu fazı bir alta taşı','Move this phase down')} aria-label={L('Fazı aşağı taşı','Move the phase down')}>↓</button>
        </span>}
        {onClose&&<button type="button" className="pp-x" onClick={onClose}
          title={L('Bu fazı kapat — egzersizleri silinmez, fazsıza döner','Close this phase — its exercises are not deleted, they go back to unplaced')}
          aria-label={L('Fazı kapat','Close the phase')}>✕</button>}</span>
    </header>
    {!folded&&<div className="pp-body">{children}</div>}
  </section>);
}

/* ---- The calendar's version ----------------------------------------------
   A block's exercises are an ordered list; the table reads it as it is, in running order,
   and only folds neighbours that share a category into one group — so the sheet, the printout
   and the athlete's copy keep the order the session is run in. A chip adds a category at the
   end of the section; the stepper adds or drops an exercise at the end of its group. Every
   edit is written straight back onto the exercise: its category in `pattern` (with `noPat`
   when the coach took it off), its type in `plane`, its direction in `dir`. */
function CalSlotDetail({ex,onChange}){
  const f=(k,v)=>onChange({...ex,[k]:v});
  const alt=(ex.alt&&typeof ex.alt==='object')?ex.alt:null;
  const exClip=useExerciseClipboard();
  const pasteEx=()=>{if(!exClip)return;onChange(slotFromExClipboard(ex,exClip));
    rememberExerciseTags(exClip.name,exClip.pattern||'',exClip.plane||'');};
  return(<div className="pt-det">
    <label className="pt-dl">{L('Görsel','Image')}
      <ExImgBtn image={ex.image||''} onChange={url=>{f('image',url||'');rememberExerciseImage(ex.name,url||'');}}/></label>
    {(alt&&String(alt.name||'').trim())&&<label className="pt-dl wide">{L('Alternatif neden?','Why this alternative?')}
      <LiveInput value={alt.reason||''} onChange={v=>onChange({...ex,alt:{...alt,reason:v}})}
        placeholder={L('ör. Omuz ağrısı nedeniyle nötr tutuş — aynı örüntü, ağrısız açı.','e.g. Shoulder pain, so a neutral grip — same pattern, pain-free angle.')}/></label>}
    <span className="pt-dacts">
      <button type="button" className="btn xs sec" disabled={!exClip} onClick={pasteEx}
        title={exClip?L(`Yapıştır: ${exClip.name||'egzersiz'}`,`Paste: ${exClip.name||'exercise'}`):L('Panoda egzersiz yok — Ass. Coach kutusundan Copy\'ye bas','Nothing on the clipboard — click Copy in the Assistant Coach box')}>⇩ {L('Yapıştır','Paste')}</button>
    </span>
  </div>);
}
/* The category options of the Kategori box, one list for both homes (`id` is what the host stores). */
const ptCatOpts=(idOf)=>MV_CATS.map(c=>({id:idOf(c),label:L(c.tr,c.en)}));
const ptTypeOpts=k=>{const c=mvCat(k);return c?c.types.map(t=>[t[0],L(t[1],t[2])]):[];};
function CalPlanGrid({rows,labels,fns,phase,loose,onAdd,onRemoveIdx}){
  const byI=useMemo(()=>{const m={};rows.forEach(r=>{m[r.i]=r.ex;});return m;},[rows]);
  const rowsRef=useRef(rows);rowsRef.current=rows;
  const fnsRef=useRef(fns);fnsRef.current=fns;
  /* A row's category as the table reads it: what is written on it, else — unless the coach
     took it off — nothing (the library fills it in when the exercise is picked). */
  const catOf=ex=>ex.noPat?'':(MV_KEYS.includes(ex.pattern)?ex.pattern:'');
  /* Neighbours sharing a category fold into one group; a row with no category yet gathers
     with its uncategorised neighbours and asks for one. */
  const runs=useMemo(()=>{
    const out=[];
    rows.forEach(r=>{
      const p=catOf(r.ex);const last=out[out.length-1];
      if(last&&last.pat===p)last.rows.push(r);else out.push({pat:p,rows:[r]});
    });
    return out;
  },[rows]);
  const patOpts=useMemo(()=>ptCatOpts(c=>c.k),[REPORT_LANG]);
  const posOf=useMemo(()=>{const m={};rows.forEach((r,ix)=>{m[r.i]=ix;});return m;},[rows]);
  const groups=runs.map((run,gi)=>({
    id:`${gi}:${run.pat}`,pat:run.pat,
    label:run.pat?mvCatLabel(run.pat):L('Kategorisiz','No category'),
    color:run.pat?ML_PIE_COLS[run.pat]:'',pick:!run.pat,options:patOpts,
    slots:run.rows.map(r=>{const ex=r.ex;const alt=(ex.alt&&typeof ex.alt==='object')?ex.alt:null;
      const tg=String(labels[r.i]||'');
      const a=alt||{};
      const ty=run.pat?mvNormType(run.pat,ex.plane,ex.name):'';
      return{key:r.i,tag:tg.replace(/\.$/,''),tagVal:String(ex.superset||'').toUpperCase(),
        name:ex.name||'',image:ex.image||'',link:ex.link||'',sets:ex.sets||'',reps:ex.reps||'',duration:ex.duration||'',
        tempo:ex.tempo||'',rpe:ex.rpe||'',load:ex.load||'',rest:ex.rest||'',note:exDesc(ex),
        a_name:a.name||'',a_sets:a.sets||'',a_reps:a.reps||'',a_duration:a.duration||'',a_tempo:a.tempo||'',
        a_rpe:a.rpe||'',a_load:a.load||'',a_rest:a.rest||'',a_link:a.link||'',
        typeOpts:ptTypeOpts(run.pat),typeVal:ty,
        canUp:posOf[r.i]>0,canDown:posOf[r.i]<rows.length-1,
        tagP:run.pat,tagS:ty,tagD:ex.dir||'',
        /* Kaldırılan yükün çarpanları (675 → liftMultFor): kartın Alet / Tekrar düğmeleri. li / ls satırın
           kendi seçimi ('' = otomatik), mi / ms geçerli olan, mis / mss kararın kaynağı. */
        ...(String(ex.name||'').trim()?(()=>{const mu=liftMultFor(ex.name,ex.reps,ex.load,ex);
          return{li:String(ex.liftImpl||''),ls:String(ex.liftSide||''),mi:mu.impl,ms:mu.side,mis:mu.src.impl,mss:mu.src.side,
            pc:plyoDoseText({...ex,pattern:run.pat||ex.pattern})};})():{})};})}));
  const named=ex=>!!(String(ex.name||'').trim()||String(ex.sets||'').trim()||String(ex.reps||'').trim());
  const confirmDrop=list=>!list.some(r=>named(r.ex))||confirm(L(
    `${list.length} egzersiz silinecek. Devam edilsin mi?`,`${list.length} exercise${list.length>1?'s':''} will be deleted. Continue?`));
  const rowsOfGroup=id=>{const run=runs[parseInt(id,10)];return run?run.rows:[];};
  const edit=(k,fn)=>{const f=fnsRef.current[k];if(f)f.update(fn);};
  /* A row given a category keeps the type and direction it has where they are the category's,
     and reads the rest off its name. '' takes the category off: the row stays, uncounted. */
  const setPattern=(ex,v)=>{
    if(!v){const{pattern,plane,dir,...rest}=ex;return{...rest,pattern:'',plane:'',dir:'',noPat:true};}
    /* The type and direction the library card already names for this category come with it. */
    const lib=ptLibFiling(ex.name);const lf=lib&&lib.k===v?lib:null;
    const plane=(lf&&lf.t)||mvNormType(v,ex.pattern===v?ex.plane:'',ex.name);
    const dir=(lf&&lf.d)||mvNormDir(v,ex.pattern===v?ex.dir:'',ex.name,plane,'');
    /* A named exercise given its category goes into the library with it — and with the
       picture and link on its row, so a card the library did not have arrives complete. The
       category set here is the exercise's filing from now on: the card moves to it. */
    ptFileExercise(ex.name,{pattern:v,plane,dir,image:ex.image,link:ex.link,force:true});
    const{noPat,...rest}=ex;
    return{...rest,pattern:v,plane,dir};
  };
  const handlers={
    onCount:(gid,n)=>{
      const rs=rowsOfGroup(gid);if(!rs.length)return;
      const want=Math.max(1,Math.min(12,Math.round(n)||1));
      if(want>rs.length)onAdd(phase,catOf(rs[0].ex),rs[rs.length-1].i,want-rs.length);
      else if(want<rs.length){const drop=rs.slice(want);if(confirmDrop(drop))onRemoveIdx(drop.map(r=>r.i));}
    },
    onSlot:(k,patch)=>edit(k,ex=>{
      const nx={...ex};
      Object.keys(patch).forEach(key=>{
        const v=patch[key];
        if(key==='name'){
          /* Typing a name the library knows brings its picture across, but a picture the
             coach put on THIS row is never replaced. */
          const cur=String(ex.image||'').trim();
          nx.name=v;
          if(!cur){const lo=String(v||'').trim().toLowerCase();
            const hit=lo?getLibItems().find(it=>(it.name||'').trim().toLowerCase()===lo):null;
            if(hit&&hit.image)nx.image=hit.image;}
          /* A name the library knows brings its saved link, unless the row already has one. */
          if(!String(ex.link||'').trim()){const lk=libLinkOf(v);if(lk)nx.link=lk;}
        }
        else if(key==='note')nx.description=v;
        else if(key==='alt'){delete nx.alt;}                       // the alternative, deleted
        else if(key.startsWith('a_')){
          const al={...((ex.alt&&typeof ex.alt==='object')?ex.alt:{}),[key.slice(2)]:v};
          if(key==='a_name'&&!String(al.link||'').trim()){const lk=libLinkOf(v);if(lk)al.link=lk;}
          nx.alt=al;
        }
        else nx[key]=v;
      });
      /* An alternative with nothing left in it is no alternative. */
      if(nx.alt&&!['name','sets','reps','duration','tempo','rpe','load','rest','link','reason'].some(f=>String(nx.alt[f]||'').trim()))delete nx.alt;
      return nx;
    }),
    /* Picking an exercise off the library brings its category, type and direction with it — the
       category comes on its own, and the coach can still take it off. */
    onPick:(k,it,isAlt)=>edit(k,ex=>{
      if(isAlt){const alt=(ex.alt&&typeof ex.alt==='object')?ex.alt:{};
        return{...ex,alt:{...alt,name:it.name,link:it.link||alt.link||'',description:it.desc||alt.description||''}};}
      const t=exTagsFromLib(it,{});
      const nx={...ex,name:it.name,image:it.image||(String(ex.name||'').trim().toLowerCase()===String(it.name||'').trim().toLowerCase()?ex.image:'')||'',link:it.link||ex.link||'',description:it.desc||ex.description||''};
      if(t&&t.pattern){delete nx.noPat;nx.pattern=t.pattern;nx.plane=t.plane||'';nx.dir=t.dir||'';}
      return nx;
    }),
    /* A typed name: a row with no category takes the one the library (or the name) gives it —
       unless the coach took it off — and a categorised row with no type yet takes its type. */
    onNew:(k,nm)=>edit(k,ex=>{
      if(ex.noPat)return ex;
      const hit=exLibHit(nm),lt=hit?exTagsFromLib(hit,ex):null;
      if(!ex.pattern){
        const t=lt||exResolveTags(nm,'','');
        if(!t.pattern)return ex;
        const dir=t.dir||mvGuessDir(t.pattern,nm,t.plane);
        rememberExerciseTags(nm,t.pattern,t.plane,dir);
        return{...ex,name:nm,pattern:t.pattern,plane:t.plane||'',dir};
      }
      if(mvTypes(ex.pattern).includes(ex.plane))return ex;
      const plane=mvNormType(ex.pattern,'',nm);
      return plane?{...ex,plane,dir:ex.dir||mvGuessDir(ex.pattern,nm,plane)}:ex;
    }),
    onRemove:k=>{if(fnsRef.current[k])fnsRef.current[k].onRemove();},
    onGroupCat:(gid,v)=>{const rs=rowsOfGroup(gid);rs.forEach(r=>edit(r.i,ex=>setPattern(ex,v)));},
    onRowCat:(k,v)=>edit(k,ex=>setPattern(ex,v)),
    onType:(k,v)=>{const ex=byI[k];if(!ex)return;
      const dir=ex.dir||mvGuessDir(ex.pattern,ex.name,v);
      setExerciseTags(ex.name,ex.pattern,v,dir);edit(k,x=>({...x,plane:v,dir}));},
    onMove:(k,d)=>{const f=fnsRef.current[k];if(f)f.onMove(d);},
    onLinkBlur:(k,isAlt,v)=>{const ex=byI[k];if(!ex)return;
      rememberExerciseLink(isAlt?(ex.alt&&ex.alt.name):ex.name,v);},
  };
  /* Every row follows what the library says its exercise is — on opening, and the moment the
     library changes (a card re-filed in the library, or on another program). A row the coach
     took the category off (`noPat`) is left alone. */
  const libVer=useLibVersion();
  useEffect(()=>{
    rows.forEach(r=>{const ex=r.ex;
      if(ex.noPat||!String(ex.name||'').trim())return;
      const a=ptAlignToLib(ex.name,catOf(ex),ex.plane||'',ex.dir||'');
      if(a)edit(r.i,x=>x.noPat||x.name!==ex.name?x:{...x,pattern:a.k,plane:a.t,dir:a.d});
    });
  },[libVer,rows]);
  return(<div className="pt-host">
    <PlanTable groups={groups} handlers={handlers}
      max={12} hasDetail detail={k=>{const ex=byI[k];
        return ex?<CalSlotDetail ex={ex} onChange={fns[k].onChange}/>:null;}}
      onAdd={loose?undefined:()=>onAdd(phase,'',null)} addLabel={L('Egzersiz Ekle','Add Exercise')}
      empty={L('Fazsız satır yok.','No unplaced rows.')}/>
  </div>);
}
