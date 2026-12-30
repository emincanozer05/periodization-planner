/* ---- PROGRAM BANKASI -------------------------------------------------------------
   Bir sporcu için yazılan program, sporcunun profilinde (sporcu detayı → Takvim sekmesi → Antrenman Programları)
   iki kaynaktan okunur:
     • kaydedilenler — `ath.programs[]`: sporcunun takviminde bir seans yazıldıkça kendiliğinden
       (`pbAutoSave`: seans başına tek kayıt, değiştikçe aynı kayıt güncellenir, içeriği birebir aynı
       olan ikinci kayıt açılmaz) ve koç "Profile kaydet" deyince adıyla.
       {id, name, note, created_at, from:{date,session,sessionId,auto}, blocks:[takvim bloğu…]}
     • takvim geçmişi — `ath.days`: sporcunun takvimine yazılmış her seans (elle yazılan,
       Bireyselleştirmeden onaylanan, takımdan gelen). Bunların kopyası tutulmaz; takvimden okunur.
   Programın biçimi takvimin kendi bloğudur, bu yüzden her yazım yerine aynen yapıştırılır:
   takvim çekmecesi ve Hafta/Gün planlayıcısı (yeni seans ya da mevcut seansa blok), ve
   Bireyselleştirme'nin Antrenman tablosu (bloktan tablo satırlarına çevrilir).

   Seçici (`ProgramPicker`) yapıştırılan yerin sporcusu belliyse YALNIZCA o sporcu için KAYDEDİLMİŞ
   programları, kaydedildikleri tarihle gösterir (`pbSavedRows`: `ath.programs` + faz bankası; takvim
   geçmişi ve Programlar sekmesi bu listeye girmez). Sporcu belli değilse (takım takvimi, Hafta/Gün planı) hangi sporcunun programı olduğunu seçtirir. Okunan liste
   `registerProgramBank` ile uygulamanın tepesinden verilir (kütüphane listesiyle aynı yol:
   setLibItems); yazma da aynı yoldan, `_pbWrite` ile, sporcunun güncel hâline uygulanır.
   Sporcunun Takvim sekmesindeki eski panel (Antrenman Programları) kaldırıldı; kayıtlar seçiciden okunur.
   Programlar sekmesinin programları ve şablonları (`data.templates`, 270) da seçicide ayrı bir kaynak olarak
   durur (`registerProgramLib`, `pbLibRows`): sporcuya bağlı olmadıkları için her yazım yerinde sunulurlar. */
let _pbTeams=[];
let _pbWrite=null;
function registerProgramBank(teams,write){_pbTeams=Array.isArray(teams)?teams:[];_pbWrite=write||null;}
/* Programlar sekmesinin kayıtları (`data.templates`, 270): seçici onları da sunar — sporcuya bağlı
   değiller, her yazım yerinde (bir sporcunun takviminde de) görünürler. */
let _pbLib=[];
function registerProgramLib(list){_pbLib=Array.isArray(list)?list:[];}

const pbNamed=e=>!!String(e&&e.name||'').trim();
/* Yapıştırılabilir bir program yalnızca S&C bloklarından oluşur: top antrenmanı bloğu çizim ve
   video taşır (saklamak için ağır) ve bir antrenman programı sayılmaz. */
const pbBlocksOf=session=>((session&&session.blocks)||[]).filter(b=>blkKind(b)!=='ball'&&(b.exercises||[]).some(pbNamed));
/* Bir bloğun bağımsız kopyası: yeni kimlik; katılımcı listesi kaynağın seansına aittir, gelmez. */
function pbCloneBlock(b){
  const c=phClone(b);
  c.id=uid();
  delete c.athletes;
  c.exercises=(c.exercises||[]).map(e=>{const x={...e};delete x.id;return x;});
  return c;
}
const pbFreshBlocks=blocks=>(blocks||[]).map(pbCloneBlock);
/* İçeriğin imzası: aynı program iki kez kaydedilmesin. */
const pbSig=blocks=>JSON.stringify((blocks||[]).map(b=>(b.exercises||[]).filter(pbNamed).map(e=>
  [e.name,e.sets,e.reps,e.duration,e.load,e.rpe,e.tempo,e.rest,e.superset,e.phase])));
/* Kaydedilecek program ya da null (kaydedilecek egzersiz yok). */
function pbMakeProgram(name,blocks,from){
  const clean=(blocks||[]).filter(b=>blkKind(b)!=='ball').map(b=>{
    const c=pbCloneBlock(b);c.exercises=c.exercises.filter(pbNamed);return c;}).filter(b=>b.exercises.length);
  if(!clean.length)return null;
  const nm=String(name||'').trim()||String((clean[0]&&clean[0].name)||'').trim()||L('Program','Programme');
  return{id:uid(),name:nm,note:'',created_at:new Date().toISOString(),from:from||null,blocks:clean};
}
const pbHasSame=(programs,blocks)=>{const s=pbSig(blocks);return(programs||[]).some(p=>p&&pbSig(p.blocks)===s);};
/* Takvimdeki takım senkron kopyası bir programı değil takım seansını taşır; Bireyselleştirme'nin yazdığı
   seans (`indiv`) ise sporcuya özel yazılmıştır, o sayılır. */
const pbOwn=s=>!!s&&(!s.sourceId||!!s.indiv);
/* Elle kayıt: 'ok' | 'dup' | 'empty'. Aynı seans zaten kendiliğinden kaydedilmişse o kayıt adlandırılır. */
function pbSave(athId,name,blocks,from){
  const prog=pbMakeProgram(name,blocks,from);
  if(!prog)return'empty';
  const sid=from&&from.sessionId;
  let dup=false;
  _pbTeams.forEach(t=>(t.athletes||[]).forEach(a=>{
    if(a.id!==athId)return;
    if(sid&&(a.programs||[]).some(p=>p&&p.from&&p.from.sessionId===sid))return;
    if(pbHasSame(a.programs,prog.blocks))dup=true;
  }));
  if(dup)return'dup';
  if(!_pbWrite)return'empty';
  _pbWrite(athId,a=>{
    const list=a.programs||[];
    const i=sid?list.findIndex(p=>p&&p.from&&p.from.sessionId===sid):-1;
    if(i>=0)return{programs:list.map((p,j)=>j===i?{...p,name:prog.name,blocks:prog.blocks,from:{...prog.from}}:p)};
    return pbHasSame(list,prog.blocks)?{}:{programs:[prog,...list]};
  });
  return'ok';
}
/* Otomatik kayıt: sporcunun takviminde yazılan seans, profilinde kayıtlı program olarak durur. Seans
   başına tek kayıt (`from.sessionId`): seans değiştikçe aynı kayıt güncellenir, adı korunur. Egzersizleri
   sonradan silinse bile kayıt kalır. Başka bir kayıtla içeriği birebir aynıysa yenisi açılmaz. */
function pbAutoSave(athId,session,date){
  if(!_pbWrite||!athId||!pbOwn(session))return;
  const blocks=pbBlocksOf(session);
  if(!blocks.length)return;
  _pbWrite(athId,a=>{
    const list=a.programs||[];
    const i=list.findIndex(p=>p&&p.from&&p.from.sessionId===session.id);
    const from={date:date||'',session:session.name||'',sessionId:session.id,auto:i>=0?!!(list[i].from&&list[i].from.auto):true};
    const prog=pbMakeProgram(i>=0?list[i].name:(session.name||''),blocks,from);
    if(!prog)return{};
    if(i>=0){
      if(pbSig(list[i].blocks)===pbSig(prog.blocks))return{};
      return{programs:list.map((p,j)=>j===i?{...p,blocks:prog.blocks,from}:p)};
    }
    return pbHasSame(list,prog.blocks)?{}:{programs:[prog,...list]};
  });
}

/* Seçicinin ve profilin okuduğu satırlar: bir sporcunun kayıtlı programları, sonra takvimi. */
function pbRowsOf(ath,teamName){
  const out=[];
  const row=(base,blocks)=>{
    const names=[];blocks.forEach(b=>(b.exercises||[]).forEach(e=>{if(pbNamed(e))names.push(e.name);}));
    out.push({...base,athId:ath.id,athName:ath.name||L('(adsız)','(unnamed)'),teamName:teamName||'',blocks,exNames:names,exCount:names.length,
      text:phNorm([base.name,ath.name,base.date||'',base.note||'',...blocks.map(b=>b.name),...names].join(' '))});
  };
  (ath.programs||[]).forEach(p=>{
    if(!p||!Array.isArray(p.blocks))return;
    const blocks=p.blocks.filter(b=>(b.exercises||[]).some(pbNamed));
    if(!blocks.length)return;
    row({key:`saved:${ath.id}:${p.id}`,kind:'saved',id:p.id,name:p.name||'',date:(p.from&&p.from.date)||'',at:p.created_at||'',note:p.note||'',auto:!!(p.from&&p.from.auto)},blocks);
  });
  const days=ath.days||{};
  Object.keys(days).forEach(dk=>{
    const d=days[dk];
    ((d&&d.sessions)||[]).forEach(s=>{
      if(!pbOwn(s))return;
      const blocks=pbBlocksOf(s);
      if(!blocks.length)return;
      row({key:`day:${ath.id}:${dk}:${s.id}`,kind:'day',id:s.id,name:s.name||'',date:dk,at:dk},blocks);
    });
  });
  return out.sort((a,b)=>(a.kind===b.kind?0:a.kind==='saved'?-1:1)||String(b.at).localeCompare(String(a.at)));
}
/* Bir sporcu için kaydedilmiş antrenmanlar, en son kaydedilen başta: adıyla ya da takvimden kaydedilen
   programlar ve Bireyselleştirme tablosunda faz faz "Kaydet" denenler. Aynı günün aynı seansında
   kaydedilen fazlar (Hazırlık + Ana + Soğuma) tek satırda, tek antrenman olarak durur. */
function pbSavedRows(ath){
  if(!ath)return[];
  const out=pbRowsOf(ath,'').filter(r=>r.kind==='saved');
  const groups=new Map();
  PHB_KINDS.forEach(kind=>phbList(ath.phaseBank,kind).forEach(e=>{
    const k=e.date?`${e.date}|${e.src||''}`:`${kind}|${e.id}`;
    if(!groups.has(k))groups.set(k,{});
    const g=groups.get(k);
    if(!g[kind])g[kind]=e;else groups.set(k+'|'+e.id,{[kind]:e});   // aynı yuvada iki kayıt olmaz; eski veride varsa ayrı satır
  }));
  groups.forEach((g,k)=>{
    const kinds=PHB_KINDS.filter(x=>g[x]);
    const exercises=kinds.flatMap(x=>g[x].rows.filter(phbNamed).map(p=>phbRowToEx(p,PHB_BLK[x])));
    const lbl=x=>{const pr=DI_PHASE_PRESETS.find(q=>q.id===x);return pr?L(pr.label[0],pr.label[1]):'';};
    const names=exercises.map(e=>e.name).filter(Boolean);
    const e0=g[kinds[0]];
    out.push({key:`phase:${ath.id}:${k}`,kind:'phase',ids:kinds.map(x=>[x,g[x].id]),athId:ath.id,athName:ath.name||'',teamName:'',
      name:kinds.map(lbl).join(' + '),date:e0.date||'',at:kinds.map(x=>String(g[x].at||'')).sort().pop()||e0.date||'',note:'',
      blocks:[{...BLK('','sc'),phases:kinds.map(x=>PHB_BLK[x]),exercises}],exNames:names,exCount:names.length,
      text:phNorm([kinds.map(lbl).join(' '),e0.date||'',...names].join(' '))});
  });
  return out.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
}
function pbForget(row){
  if(!_pbWrite||!row||!row.athId)return;
  _pbWrite(row.athId,a=>{
    if(row.kind==='saved')return{programs:(a.programs||[]).filter(p=>!p||p.id!==row.id)};
    if(row.kind!=='phase')return{};
    const bank={...(a.phaseBank||{})};
    row.ids.forEach(([k,id])=>{bank[k]=(Array.isArray(bank[k])?bank[k]:[]).filter(e=>!e||e.id!==id);});
    return{phaseBank:bank};
  });
}
/* Bireyselleştirme tablosunun tamamı, saklanabilir tek bir blok olarak (`pbToPatterns`'ın tersi):
   hazır fazlar takvimin fazlarına, koçun adlandırdıkları kendi adlarıyla çevrilir. */
function pbTableBlocks(instr){
  const phases=diMovePhases(instr&&instr.phases),ids={},names={};
  phases.forEach(p=>{const id=PHB_BLK[p.preset]||newPhaseId();ids[p.id]=id;if(p.name)names[id]=p.name;});
  const exercises=diMovePatterns(instr&&instr.patterns).filter(p=>String(p.exercise||'').trim())
    .map(p=>phbRowToEx({...p,image:/^data:/.test(p.image||'')?'':p.image},ids[p.phase]||''));
  return exercises.length?[{...BLK('','sc'),phases:phases.map(p=>ids[p.id]),...(Object.keys(names).length?{phaseNames:names}:{}),exercises}]:[];
}
/* Programlar sekmesinin satırları: sporcusuz, türüyle (`athName` yerine türün adı yazılır). */
function pbLibRows(){
  const out=[];
  _pbLib.forEach(p=>{
    if(!p||!p.id||!p.session)return;
    const blocks=pbBlocksOf(p.session);
    if(!blocks.length)return;
    const names=[];blocks.forEach(b=>(b.exercises||[]).forEach(e=>{if(pbNamed(e))names.push(e.name);}));
    const name=String(p.name||p.session.name||'').trim();
    const tpl=p.kind!=='prog';
    const type=pgTypeLbl(p.type);
    out.push({key:`lib:${p.id}`,kind:'lib',tpl,id:p.id,name,date:'',at:p.updated_at||p.created_at||'',note:p.note||'',
      athId:'',athName:type,teamName:'',blocks,exNames:names,exCount:names.length,
      text:phNorm([name,type,p.note||'',...blocks.map(b=>b.name),...names].join(' '))});
  });
  return out.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
}
const PB_KIND_RANK={saved:0,lib:1,day:2};
function pbAllRows(){
  const out=[];
  _pbTeams.forEach(t=>(t.athletes||[]).forEach(a=>pbRowsOf(a,(t.setup&&t.setup.teamName)||'').forEach(r=>out.push(r))));
  pbLibRows().forEach(r=>out.push(r));
  return out.sort((a,b)=>(PB_KIND_RANK[a.kind]-PB_KIND_RANK[b.kind])||String(b.at).localeCompare(String(a.at)));
}
function pbFilter(rows,f){
  const terms=phNorm(f.q).split(/\s+/).filter(Boolean);
  return rows.filter(r=>{
    if(f.ath&&r.athId!==f.ath)return false;
    if(f.src&&r.kind!==f.src)return false;
    return !terms.length||terms.every(t=>r.text.includes(t));
  });
}

/* Takvime: yeni bir seans olarak ya da mevcut seansın sonuna bloklar olarak. */
function pbToSession(row){
  const s=SESS({name:row.name||(row.blocks[0]&&row.blocks[0].name)||L('Program','Programme')});
  return{...s,blocks:pbFreshBlocks(row.blocks)};
}
const pbBlankBlock=b=>!String(b.name||'').trim()&&!(b.exercises||[]).some(e=>pbNamed(e)||String(e.sets||e.reps||e.duration||'').trim())&&!((b.athletes||[]).length);
/* Seansın boş, ilk açılan bloğu yapıştırılan programın yerini alır; dolu bloklar yerinde kalır. */
const pbAppendBlocks=(blocks,row)=>[...(blocks||[]).filter(b=>!pbBlankBlock(b)),...pbFreshBlocks(row.blocks)];

/* Bireyselleştirme'nin Antrenman tablosuna: bloklar satırlara çevrilir. Kategorisi olan egzersiz kendi
   kategorisinin satırına, olmayan "Kategorisiz"e düşer; bölümler (Hazırlık / Ana / Soğuma ve koçun
   adlandırdıkları) tablonun fazlarına eşlenir. Var olan satırlar korunur, yenileri sona eklenir. */
function pbToPatterns(blocks,instr){
  const phases=[...diMovePhases(instr&&instr.phases)];
  const before=diMovePatterns(instr&&instr.patterns);
  const preMap={hazirlik:'prep',ana:'main',soguma:'cool'};
  const addPhase=np=>{
    if(np.preset==='prep')phases.unshift(np);
    else if(np.preset==='main'&&phases.some(x=>x.preset==='cool'))phases.splice(phases.findIndex(x=>x.preset==='cool'),0,np);
    else phases.push(np);
  };
  const phaseOf=(b,pid)=>{
    if(!pid)return'';
    const pre=preMap[pid];
    let hit=pre?phases.find(p=>p.preset===pre):phases.find(p=>!p.preset&&p.name&&p.name===String((b.phaseNames||{})[pid]||''));
    if(!hit){
      if(phases.length>=6)return'';
      hit={id:'ph_'+Math.random().toString(36).slice(2,7),name:pre?'':String((b.phaseNames||{})[pid]||'').slice(0,40)||L(`Faz ${phases.length+1}`,`Phase ${phases.length+1}`),preset:pre||''};
      addPhase(hit);
    }
    return hit.id;
  };
  const rows=[];
  (blocks||[]).forEach(b=>{
    const open=blkPhases(b);
    (b.exercises||[]).filter(pbNamed).forEach(ex=>{
      const cat=(!ex.noPat&&MV_KEYS.includes(ex.pattern))?mvCat(ex.pattern):null;
      const al=(ex.alt&&typeof ex.alt==='object')?ex.alt:{};
      const ph=exPhase(ex);
      rows.push({id:cat?cat.id:'',phase:open.includes(ph)?phaseOf(b,ph):'',exercise:ex.name,
        type:cat&&ex.plane?[ex.plane]:[],direction:cat&&ex.dir?[ex.dir]:[],
        sets:ex.sets||'',reps:ex.reps||'',duration:ex.duration||'',tempo:ex.tempo||'',rpe:ex.rpe||'',load:ex.load||'',rest:ex.rest||'',
        link:ex.link||'',superset:ex.superset||'',note:exDesc(ex)||'',
        alt:{name:al.name||'',sets:al.sets||'',reps:al.reps||'',duration:al.duration||'',tempo:al.tempo||'',rpe:al.rpe||'',load:al.load||'',rest:al.rest||'',link:al.link||''}});
    });
  });
  const patterns=diMovePatterns([...before,...rows]);
  return{patterns,phases:diMovePhases(phases),added:patterns.length-before.length,total:rows.length};
}

/* ---- Görünüm -------------------------------------------------------------------- */
const pbLine=x=>{
  const sr=x.sets&&x.reps?`${x.sets}×${x.reps}`:(x.sets?`${x.sets} ${L('set','sets')}`:(x.reps||''));
  return[sr,x.duration||'',x.load||'',x.rpe?`RPE ${x.rpe}`:'',x.tempo||'',x.rest?`${L('din.','rest')} ${x.rest}`:''].filter(Boolean).join(' · ');
};
function PbBlocks({blocks}){
  return(<div className="ph-prog">
    {(blocks||[]).map((b,bi)=><div key={bi} className="ph-blk">
      {b.name&&<div className="ph-blk-h">{b.name}</div>}
      {(b.exercises||[]).filter(pbNamed).map((x,i)=><div key={i} className="ph-ex">
        <span className="ph-ex-n">{x.superset?x.superset+' ':''}{x.name}</span>
        <span className="ph-ex-p">{MV_KEYS.includes(x.pattern)?mvCatLabel(x.pattern):''}</span>
        <span className="ph-ex-d">{pbLine(x)}</span>
      </div>)}
    </div>)}
  </div>);
}
/* Bir program satırı: özet çubuğu (açılır) + istenen düğmeler. */
function PbRow({r,open,onToggle,showAth,children}){
  const first=r.exNames.slice(0,3).join(', ')+(r.exNames.length>3?'…':'');
  return(<div className={'panel pbk-row'+(open?' open':'')}>
    <div className="pbk-top">
      <button type="button" className="pbk-sum" aria-expanded={open} onClick={onToggle}>
        <span className={'inj-pill pbk-kind'+(r.kind==='saved'?' ok':'')+(r.kind==='lib'?' lib':'')}>{r.kind==='saved'?L('KAYITLI','SAVED')
          :r.kind==='lib'?(r.tpl?L('ŞABLON','TEMPLATE'):L('PROGRAM','PROGRAMME')):L('TAKVİM','CALENDAR')}</span>
        <span className="pbk-name">{r.name||first||'—'}</span>
        <span className="pbk-meta">{(showAth||r.kind==='lib')?`${r.athName} · `:''}{r.date?fd(r.date)+' · ':''}{r.exCount} {L('egz.','ex.')}{r.auto?' · '+L('otomatik','auto'):''}</span>
        <span className="pbk-first">{first}</span>
        <span className="inj-car" aria-hidden="true">▾</span>
      </button>
      {children&&<div className="pbk-acts">{children}</div>}
    </div>
    {open&&<div className="pbk-body"><PbBlocks blocks={r.blocks}/>{r.note&&<div className="help" style={{marginTop:8}}>{r.note}</div>}</div>}
  </div>);
}

/* Sporcusu belli olmayan yerlerde (takım seansı) yapıştırılacak programı seçtiren pencere. `onPick(row)` çağrılır, pencere kapanır. */
function ProgramPicker(p){return p.athId?<AthProgramPicker {...p}/>:<AnyProgramPicker {...p}/>;}
function AnyProgramPicker({onClose,onPick,title}){
  const rows=useMemo(()=>pbAllRows(),[]);
  const[f,setF]=useState(()=>({q:'',ath:'',
    /* Kayıtlı programlar önde: takvim geçmişi kalabalık olur. Hiç kayıtlı yoksa boş liste açılmasın. */
    src:rows.some(r=>r.kind==='saved')?'saved':rows.some(r=>r.kind==='lib')?'lib':''}));
  const[open,setOpen]=useState(null);
  const[limit,setLimit]=useState(30);
  const set=(k,v)=>{setF(o=>({...o,[k]:v}));setLimit(30);};
  useEffect(()=>{
    const onKey=e=>{if(e.key==='Escape')onClose();};
    document.addEventListener('keydown',onKey);
    return()=>document.removeEventListener('keydown',onKey);
  },[]);
  const aths=useMemo(()=>{const m=new Map();rows.forEach(r=>{if(r.athId&&!m.has(r.athId))m.set(r.athId,r.athName);});return[...m.entries()].sort((a,b)=>a[1].localeCompare(b[1],'tr'));},[rows]);
  const shown=useMemo(()=>pbFilter(rows,f),[rows,f]);
  const nSaved=rows.filter(r=>r.kind==='saved').length;
  const nLib=rows.filter(r=>r.kind==='lib').length;
  return ReactDOM.createPortal(
    <div className="modal-bg" onClick={onClose}>
      <div className="modal pbk-modal" role="dialog" aria-modal="true" aria-label={title||L('Kayıtlı program','Saved programme')} onClick={e=>e.stopPropagation()}>
        <div className="modal-head"><h2 style={{margin:0,fontSize:17,flex:1}}>{title||L('Kayıtlı programdan yapıştır','Paste a saved programme')}</h2>
          <button className="x-btn" onClick={onClose} aria-label={L('Kapat','Close')}>✕</button></div>
        <div className="pbk-filters">
          <input type="search" autoFocus placeholder={L('Ara: egzersiz, program adı, sporcu, tarih…','Search: exercise, programme, athlete, date…')}
            value={f.q} onChange={e=>set('q',e.target.value)} aria-label={L('Ara','Search')}/>
          <select value={f.ath} onChange={e=>set('ath',e.target.value)} aria-label={L('Sporcu','Athlete')}>
            <option value="">{L('Tüm sporcular','All athletes')}</option>
            {aths.map(([id,nm])=><option key={id} value={id}>{nm}</option>)}
          </select>
          <select value={f.src} onChange={e=>set('src',e.target.value)} aria-label={L('Kaynak','Source')}>
            <option value="saved">{L(`Kayıtlı programlar (${nSaved})`,`Saved programmes (${nSaved})`)}</option>
            {nLib>0&&<option value="lib">{L(`Programlar sekmesi (${nLib})`,`Programs tab (${nLib})`)}</option>}
            <option value="">{L('Hepsi (kayıtlı + programlar + takvim)','Everything (saved + programmes + calendar)')}</option>
            <option value="day">{L('Yalnız takvim geçmişi','Calendar history only')}</option>
          </select>
        </div>
        <div className="pbk-list">
          {shown.length===0&&<div className="ex-empty">{rows.length===0
            ?L('Henüz program yok. Bir sporcunun takvimine program yaz.','No programmes yet. Write one on an athlete\'s calendar.')
            :L('Bu aramaya uyan program yok.','No programme matches this search.')}</div>}
          {shown.slice(0,limit).map(r=><PbRow key={r.key} r={r} showAth open={open===r.key} onToggle={()=>setOpen(open===r.key?null:r.key)}>
            <button type="button" className="btn sm" onClick={()=>{onPick(r);onClose();}}>{L('Yapıştır','Paste')}</button>
          </PbRow>)}
          {shown.length===0&&f.src==='saved'&&pbFilter(rows,{...f,src:''}).length>0&&<button type="button" className="btn sm sec"
            onClick={()=>set('src','')}>{L(`Takvim geçmişinde ${pbFilter(rows,{...f,src:''}).length} eşleşme var — göster`,`${pbFilter(rows,{...f,src:''}).length} match(es) in the calendar history — show`)}</button>}
          {shown.length>limit&&<button type="button" className="btn sm sec" onClick={()=>setLimit(n=>n+30)}>{L(`Daha göster (${shown.length-limit})`,`Show more (${shown.length-limit})`)}</button>}
        </div>
      </div>
    </div>,document.body);
}
/* Bir sporcunun kaydedilmiş antrenmanları: yalnızca onunkiler, her satırda kaydedildiği tarih. */
const pbSavedAt=at=>{const d=new Date(at||'');if(isNaN(d))return'';
  const day=d.toLocaleDateString(L('tr-TR','en-GB'),{day:'numeric',month:'long',year:'numeric'});
  return /T/.test(String(at))?`${day}, ${d.toLocaleTimeString(L('tr-TR','en-GB'),{hour:'2-digit',minute:'2-digit'})}`:day;};
function AthProgramPicker({onClose,onPick,athId,title}){
  const[gone,setGone]=useState([]);
  const[q,setQ]=useState('');
  const[open,setOpen]=useState(null);
  const[limit,setLimit]=useState(30);
  const ath=useMemo(()=>{for(const t of _pbTeams)for(const a of(t.athletes||[]))if(a.id===athId)return a;return null;},[]);
  const all=useMemo(()=>pbSavedRows(ath),[ath]);
  const rows=all.filter(r=>!gone.includes(r.key));
  const shown=pbFilter(rows,{q});
  useEffect(()=>{
    const onKey=e=>{if(e.key==='Escape')onClose();};
    document.addEventListener('keydown',onKey);
    return()=>document.removeEventListener('keydown',onKey);
  },[]);
  const del=r=>{if(!confirm(L('Bu kayıt silinsin mi? Takvimdeki seanslar etkilenmez.','Delete this saved training? Sessions on the calendar are not affected.')))return;
    pbForget(r);setGone(g=>[...g,r.key]);};
  return ReactDOM.createPortal(
    <div className="modal-bg" onClick={onClose}>
      <div className="modal pbk-modal" role="dialog" aria-modal="true" aria-label={title||L('Kayıtlı programlar','Saved programmes')} onClick={e=>e.stopPropagation()}>
        <div className="modal-head"><h2 className="pbk-h">{title||L('Kayıtlı programlar','Saved programmes')}{ath&&ath.name&&<small className="pbk-for">{ath.name}</small>}</h2>
          <button className="x-btn" onClick={onClose} aria-label={L('Kapat','Close')}>✕</button></div>
        {rows.length>5&&<div className="pbk-filters solo">
          <input type="search" placeholder={L('Ara: egzersiz, program adı, tarih…','Search: exercise, programme, date…')}
            value={q} onChange={e=>{setQ(e.target.value);setLimit(30);}} aria-label={L('Ara','Search')}/></div>}
        <div className="pbk-list">
          {shown.length===0&&<div className="ex-empty">{rows.length===0
            ?L('Bu sporcu için kaydedilmiş program yok. Tablodaki "Kaydet" düğmesine bastığın antrenmanlar burada, kaydedildiği tarihle görünür.','No saved programme for this athlete yet. Trainings you save with the "Save" button appear here with the date they were saved.')
            :L('Bu aramaya uyan kayıt yok.','No saved programme matches this search.')}</div>}
          {shown.slice(0,limit).map(r=>{const on=open===r.key,first=r.exNames.slice(0,4).join(', ')+(r.exNames.length>4?` +${r.exNames.length-4}`:'');
            return(<div key={r.key} className={'pbs'+(on?' open':'')}>
              <button type="button" className="pbs-sum" aria-expanded={on} onClick={()=>setOpen(on?null:r.key)}>
                <span className="pbs-d">{pbSavedAt(r.at)||'—'}</span>
                <b>{r.name||first||'—'}</b>
                <span className="pbs-x">{L(`${r.exCount} egzersiz`,`${r.exCount} exercise${r.exCount!==1?'s':''}`)} · {first}</span>
              </button>
              <div className="pbs-a">
                <button type="button" className="btn sm" onClick={()=>{onPick(r);onClose();}}>{L('Ekle','Add')}</button>
                <button type="button" className="btn sm sec" onClick={()=>del(r)}>{L('Sil','Delete')}</button>
              </div>
              {on&&<div className="pbk-body"><PbBlocks blocks={r.blocks}/>{r.note&&<div className="help" style={{marginTop:8}}>{r.note}</div>}</div>}
            </div>);})}
          {shown.length>limit&&<button type="button" className="btn sm sec" onClick={()=>setLimit(n=>n+30)}>{L(`Daha göster (${shown.length-limit})`,`Show more (${shown.length-limit})`)}</button>}
        </div>
      </div>
    </div>,document.body);
}
/* Düğme + seçici: hangi sekmede olursa olsun aynı yapıştırma yolu. */
function ProgramPickBtn({onPick,athId,label,title,cls}){
  const[open,setOpen]=useState(false);
  return(<>
    <button type="button" className={cls||'btn xs sec'} onClick={()=>setOpen(true)}
      title={title||L('Önceden yazılmış bir programı bul ve yapıştır','Find a programme written before and paste it')}>{label||L('Kayıtlı program','Saved programme')}</button>
    {open&&<ProgramPicker athId={athId} onClose={()=>setOpen(false)} onPick={onPick}/>}
  </>);
}

/* ---- FAZ BANKASI -------------------------------------------------------------------
   Bireyselleştirme'nin Antrenman tablosunda bir sporcu için yazılan hazır fazlar (Hazırlık Bölümü,
   Ana Bölüm, Soğuma) sporcunun kaydında faz faz ayrı durur: `ath.phaseBank = {prep:[…],main:[…],cool:[…]}`,
   her kayıt {id, date, src, at, rows:[tablo satırı…]}. Kayıt YALNIZCA koç fazın başlığındaki "Kaydet"e
   bastığında olur (`phbSave`); kendiliğinden kayıt yok. Gün, seans ve faz başına tek kayıt: aynı
   seansta faz değiştirilip yeniden kaydedilirse aynı kayıt güncellenir (listenin başına geçer);
   içeriği başka bir kayıtla birebir aynıysa ikincisi tutulmaz, düğme "Kayıtlı" der. Fazdaki satırlar
   sonradan silinse de kayıt kalır; koç faz çubuğundaki listeden ✕ ile siler. Yazma program
   bankasının yolundan (`_pbWrite`). */
const PHB_KINDS=['prep','main','cool'];
const PHB_MAX=30;
const phbNamed=p=>!!(String(p&&p.exercise||'').trim()||String(p&&p.sets||'').trim()||String(p&&p.reps||'').trim());
/* Kaydedilen satırlar: yazılmış olanlar, fazsız; çevrimdışı tutulan görsel (data URL) kayda girmez. */
const phbRows=rows=>diMovePatterns(rows).filter(phbNamed).map(({rec,...p})=>({...p,phase:'',image:/^data:/.test(p.image||'')?'':p.image}));
const phbSig=rows=>JSON.stringify(phbRows(rows).map(p=>[p.id,p.exercise,p.sets,p.reps,p.duration,p.tempo,p.rpe,p.load,p.rest,p.superset,p.note,p.alt&&p.alt.name]));
/* Bir fazın kayıtları, en yenisi başta; bozuk kayıt okunmaz. */
const phbList=(bank,kind)=>((bank&&Array.isArray(bank[kind]))?bank[kind]:[]).filter(e=>e&&e.id&&Array.isArray(e.rows)&&e.rows.some(phbNamed));
/* GÜN + SEANS BAŞINA TEK KAYIT: kayıt seansın anahtarını (`src`) da taşır, böylece aynı günün
   sabah ve akşam seansları birbirinin kaydını ezmez; seanssız eski bir kayıt aynı günün ilk
   kaydeden seansına geçer. */
const phbSlot=(e,date,src)=>!!e&&e.date===date&&(e.src||'')===(src||'');
/* Tablodaki (`{patterns,phases}`) bir hazır fazın kaydedilecek satırları. */
function phbRowsOf(instr,kind){
  const ph=diMovePhases(instr&&instr.phases).find(x=>x.preset===kind);
  return ph?phbRows(diMovePatterns(instr&&instr.patterns).filter(p=>p.phase===ph.id)):[];
}
/* "Kaydet" düğmesinin hâli: 'empty' (kaydedilecek satır yok), 'saved' (birebir aynısı bankada)
   ya da 'dirty' (kaydedilebilir). */
function phbState(bank,kind,rows){
  if(!rows||!rows.length)return'empty';
  const sig=phbSig(rows);
  return phbList(bank,kind).some(e=>phbSig(e.rows)===sig)?'saved':'dirty';
}
function phbSave(athId,kind,rows,date,src){
  if(!_pbWrite||!athId||!PHB_KINDS.includes(kind)||!rows||!rows.length)return;
  const sig=phbSig(rows);
  _pbWrite(athId,a=>{
    const bank={...(a.phaseBank||{})};
    const cur=Array.isArray(bank[kind])?bank[kind]:[];
    if(cur.some(e=>e&&Array.isArray(e.rows)&&phbSig(e.rows)===sig))return{};
    let i=date?cur.findIndex(e=>phbSlot(e,date,src)):-1;
    if(i<0&&date&&src)i=cur.findIndex(e=>phbSlot(e,date,''));
    const e={id:i>=0?cur[i].id:uid(),...(date?{date}:{}),...(src?{src}:{}),at:new Date().toISOString(),rows:phbRows(rows)};
    bank[kind]=[e,...cur.filter((_,j)=>j!==i)].slice(0,PHB_MAX);
    return{phaseBank:bank};
  });
}
/* ---- FAZ BANKASI ↔ TAKVİM -----------------------------------------------------------
   Aynı banka sporcunun kendi takviminde (Kadro → sporcu → Takvim, ve Bireyselleştirme kartındaki
   takvim) seans yazılırken de açık: faz çubuğundaki Hazırlık Bölümü / Ana Bölüm / Soğuma'nın
   yanında kayıtlı fazların listesi; seçilen faz bloğun o bölümüne eklenir. Ters yönde de: takvimde
   bir hazır fazın başlığındaki "Kaydet" onu bankaya aynı kuralla (`phbSave`: gün + seans/blok başına
   tek kayıt, birebir aynısı ikinci kez tutulmaz) yazar — iki yerde yazılan fazlar tek listede durur.
   Takvim bloğunun faz kimlikleri hazirlik / ana / soguma; bankanınki prep / main / cool. */
const PHB_BLK={prep:'hazirlik',main:'ana',cool:'soguma'};
const PHB_OF_BLK={hazirlik:'prep',ana:'main',soguma:'cool'};
/* Bankadaki bir satır → takvim egzersizi (`pbToPatterns`'ın tersi). */
function phbRowToEx(p,phase){
  const t=v=>String(v==null?'':v);
  const cat=p&&!p.noCat&&p.id?mvCatById(p.id):null;
  const a=(p&&p.alt&&typeof p.alt==='object')?p.alt:{};
  const altF=['name','sets','reps','duration','tempo','rpe','load','rest','link'];
  const alt=altF.some(f=>t(a[f]).trim())?altF.reduce((o,f)=>{if(t(a[f]).trim())o[f]=t(a[f]);return o;},{}):null;
  return{...EX(),name:t(p.exercise),sets:t(p.sets),reps:t(p.reps),duration:t(p.duration),tempo:t(p.tempo),
    rpe:t(p.rpe),load:t(p.load),rest:t(p.rest),description:t(p.note),superset:t(p.superset).toUpperCase(),
    image:t(p.image),link:t(p.link),phase:phase||'',
    ...(cat?{pattern:cat.k,plane:t((p.type||[])[0]),dir:t((p.direction||[])[0])}:(p&&p.noCat?{noPat:true}:{})),
    ...(alt?{alt}:{})};
}
/* Faz çubuğunun listesi: hazır faz başına kayıtlar (en yenisi başta), her biri başlık, egzersiz
   sayısı, ilk adlar ve üzerine gelince gösterilen tam döküm. `idOf` fazın çubuktaki kimliği:
   Bireyselleştirme'de bankanınki, takvimde bloğunki (PHB_BLK). */
function phbView(bank,idOf){
  const io=idOf||(k=>k);
  return DI_PHASE_PRESETS.map(pr=>({id:io(pr.id),label:L(pr.label[0],pr.label[1]),
    items:phbList(bank,pr.id).map(e=>{const rows=e.rows.filter(phbNamed);
      const names=rows.map(p=>String(p.exercise||'').trim()).filter(Boolean);
      /* What the hover preview lists: each exercise with its tag (A1, A2 … or 1, 2), category,
         dose and alternative — the way the table and the printout number them. */
      const cnt={};let plain=0;
      const detail=rows.map(p=>{const row=diMoveRow(p.id);const ss=String(p.superset||'').toUpperCase();
        const a=p.alt||{};
        return{tag:ss?`${ss}${cnt[ss]=(cnt[ss]||0)+1}`:String(++plain),name:String(p.exercise||'').trim()||'—',
          cat:row?L(row.label[0],row.label[1]):'',color:row?(ML_PIE_COLS[row.k]||''):'',dose:diAltDose(p),
          note:String(p.note||'').trim(),alt:String(a.name||'').trim(),altDose:String(a.name||'').trim()?diAltDose(a):''};});
      return{id:e.id,title:e.date?fd(e.date):L('Kayıt','Saved'),count:rows.length,detail,
        names:names.slice(0,4).join(', ')+(names.length>4?` +${names.length-4}`:'')};})}));
}
/* Takvim bloğunun bir hazır fazının (hazirlik / ana / soguma) kaydedilecek satırları: blok
   `pbToPatterns` ile Bireyselleştirme tablosunun biçimine çevrilip o faz okunur. */
function phbRowsOfBlock(block,blkPhase){
  const kind=PHB_OF_BLK[blkPhase];
  if(!kind||!block)return[];
  const r=pbToPatterns([block],null);
  return phbRowsOf({patterns:r.patterns,phases:r.phases},kind);
}
function phbForget(athId,kind,id){
  if(!_pbWrite||!athId)return;
  _pbWrite(athId,a=>{
    const cur=(a.phaseBank&&Array.isArray(a.phaseBank[kind]))?a.phaseBank[kind]:[];
    return{phaseBank:{...(a.phaseBank||{}),[kind]:cur.filter(e=>!e||e.id!==id)}};
  });
}
