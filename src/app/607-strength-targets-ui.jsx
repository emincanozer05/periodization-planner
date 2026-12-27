/* ---- Önerilen Egzersizler: haftalık hedef tablosu (605 → srTargets) ------------------------------
   Yön başına haftalık set hedefi ve üst sınırı. Takıma yazılan sayı bütün sporculara uygulanır;
   sporcuya yazılan, o sporcuda takımınkinin yerine geçer. Yanında bu sporcunun haftası durur. */
function SrTargetBox({value,placeholder,label,onChange}){
  const[v,set]=useLiveValue(value==null?'':String(value),onChange);
  return(<input className="srg-in" inputMode="numeric" autoComplete="off" value={v} placeholder={placeholder} aria-label={label}
    onFocus={e=>e.target.select()} onChange={e=>set(e.target.value.replace(/\D/g,'').slice(0,2))}/>);
}
/* "6 yapıldı · 3 tabloda · 2 kaldı": yalnız sıfırdan büyük sayılar yazılır. */
function srWeekTxt(c,st){
  const p=[c.done&&L(`${c.done} yapıldı`,`${c.done} done`),c.missing&&L(`${c.missing} kaydı yok`,`${c.missing} unrecorded`),
    c.draft&&L(`${c.draft} tabloda`,`${c.draft} in the table`),c.later&&L(`${c.later} sonraki günlerde`,`${c.later} on later days`)].filter(Boolean);
  const left=st&&st.target?Math.min(st.target,st.max==null?99:st.max)-st.known:0;
  const end=!st?'':st.full==='zero'?'':st.full==='target'?L('hedef dolu','target full'):st.full==='max'?L('üst sınır dolu','limit reached')
    :left>0?(st.missing?L(`en çok ${left} kaldı`,`at most ${left} left`):L(`${left} kaldı`,`${left} left`)):'';
  return[p.length?p.join(' · '):L('bu hafta set yok','no sets this week'),end];
}
function SrTargets({rec,act}){
  const[mine,setMine]=useState(false),[core,setCore]=useState(false);
  const libVer=useLibVersion();
  const week=useMemo(()=>srWeekCount(rec),[rec,libVer]);
  const T=act.goals.team||{},A=act.goals.ath||{},raw=mine?A:T,all=rec.targets||{};
  const nm=(rec.ath&&rec.ath.name)||L('Sporcu','Athlete');
  const put=(key,field)=>v=>act.setTarget(mine?'ath':'team',key,field,v);
  const row=(s,d)=>{
    const key=s.id+'|'+d.id,own=raw[key]||{},team=T[key]||{},c=week.of(s.id,d.id),st=all[key]?srWeekState(c,all[key]):null;
    const label=`${mvCatLabel(s.k)} ${srDirName(s.id,d.id)}`,[txt,end]=srWeekTxt(c,st);
    /* Sporcunun boş kutusunda takımın sayısı soluk durur; hedefi kendine yazılmışsa üst sınır da onundur. */
    const ghost=f=>mine&&srTargetNum(team[f])!=null&&!(f==='max'&&srTargetNum(own.sets)!=null)?String(team[f]):'–';
    const typed=srTargetNum(own.sets),sets=typed==null&&mine?srTargetNum(team.sets):typed,max=srTargetNum(own.max);
    return(<div key={key} className="srg-dir">
      <div className="srg-nm"><b>{srDirName(s.id,d.id)}</b><span>{txt}{end&&<> · <em>{end}</em></>}</span></div>
      <SrTargetBox key={'s'+mine} value={own.sets} placeholder={ghost('sets')} onChange={put(key,'sets')} label={L(`${label}: haftalık hedef, set`,`${label}: weekly target, sets`)}/>
      <SrTargetBox key={'m'+mine} value={own.max} placeholder={ghost('max')} onChange={put(key,'max')} label={L(`${label}: haftalık üst sınır, set`,`${label}: weekly limit, sets`)}/>
      {max!=null&&sets!=null&&max<sets&&<p className="srx-warn">{L(`Üst sınır hedeften küçük: öneri ${max} sette durur`,`The limit is below the target: suggestions stop at ${max} sets`)}</p>}
    </div>);
  };
  return(<div className="srg">
    <div className="srg-seg" role="group" aria-label={L('Hedef kimin','Whose target')}>
      <button type="button" className={mine?'':'on'} aria-pressed={!mine} onClick={()=>setMine(false)}>{L('Takım','Team')}</button>
      <button type="button" className={mine?'on':''} aria-pressed={mine} onClick={()=>setMine(true)}>{nm}</button>
    </div>
    <p className="srg-say">{mine?L('Yalnız bu sporcuya uygulanır. Boş kutu takımın sayısını kullanır.','For this athlete only. An empty box uses the team\'s number.')
      :L('Takımdaki bütün sporculara uygulanır. Boş kutu hedef yok demektir, 0 o yönü önerilerden çıkarır.','For every athlete on the team. An empty box means no target; 0 takes the direction out of the suggestions.')}</p>
    <div className="srg-cols"><span>{L(`${nm}, ${ldDay(week.monday)} – ${ldDay(week.sunday)}`,`${nm}, ${ldDay(week.monday)} – ${ldDay(week.sunday)}`)}</span>
      <span>{L('Hedef','Target')}</span><span>{L('Üst sınır','Limit')}</span></div>
    <div className="srx-tbl">{SR_SLOTS.map(s=>{
      /* Core'un sekiz türü: hedefi yazılmış olanlar hep görünür, kalanı düğmenin arkasında. */
      const dirs=s.id!=='core'||core?s.dirs:s.dirs.filter(d=>all[s.id+'|'+d.id]||T[s.id+'|'+d.id]);
      return(<div key={s.id} className="srg-pat" style={{'--c':ML_PIE_COLS[s.k]}}>
        <b className="srg-k">{mvCatLabel(s.k)}</b>
        <div className="srg-dirs">{dirs.map(d=>row(s,d))}
          {s.id==='core'&&<button type="button" className="srx-tog" aria-expanded={core} onClick={()=>setCore(o=>!o)}>
            {core?L('Kapat','Close'):L(`Core türleri (${s.dirs.length})`,`Core types (${s.dirs.length})`)}</button>}</div>
      </div>);})}</div>
  </div>);
}
