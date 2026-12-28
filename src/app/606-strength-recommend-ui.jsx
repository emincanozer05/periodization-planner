/* ---- Önerilen Egzersizler: ekran (605'in kodlarının yazısı ve pencere listesi) --------------
   "Ekle" ve "Geri al" yalnız antrenman tablosunu değiştirir (630 → recAct); takvime koçun onayı yazar. */
const srDirName=(slotId,dirId)=>{const s=SR_SLOTS.find(x=>x.id===slotId),d=s&&s.dirs.find(x=>x.id===dirId);return d?L(d.label[0],d.label[1]):'';};
const srRegion=t=>ctLabelIn(t,REPORT_LANG==='tr');
const srConName=id=>{const d=atpConDef(id);return d?atpT(d.en):id;};
/* Bir kodun cümlesi. `slotId` yön adını hangi paternin sözlüğünden okuyacağını söyler. */
function srSay(w,slotId){
  if(!w)return'';
  const day=w.date?ldDay(w.date):'',dir=w.dir?srDirName(slotId,w.dir).toLocaleLowerCase(REPORT_LANG==='tr'?'tr':'en'):'';
  switch(w.code){
    /* yön */
    case'last':return w.evidence==='unknown'
      ?L(`Son kuvvet seansında (${day}) ${dir} yazılıydı; yapıldığına dair kayıt yok`,`The last strength session (${day}) had ${dir} written; there is no record it was done`)
      :L(`Son kuvvet seansında (${day}) ${dir} yapıldı`,`The last strength session (${day}) was ${dir}`);
    case'longest':return L(`En uzun süredir yapılmayan: son ${day}`,`Longest since it was trained: ${day}`);
    case'never':return L(`Kaydı yok; ${dir} en son ${day}`,`No record of it; ${dir} was last done ${day}`);
    case'gap':return L(`Haftalık hedefte ${w.gap} set açık (${w.target} set)`,`${w.gap} of ${w.target} weekly target sets open`);
    case'only':return L('Bugün açık olan tek yön','The only direction open today');
    case'order':return L('İki yön eşit; sabit sıra','Both directions are level; fixed order');
    case'no_history':return L('Geçmiş kaydı yok; sabit sıra','No history; fixed order');
    case'draft_dir':return L('Yönü tabloda siz seçtiniz','You picked the direction in the table');
    /* egzersiz */
    case'pri_uni':return L('Tek taraflı çalışma tercihi kayıtlı','A preference for unilateral work is on record');
    case'continue':return L(`Bu yöndeki son hareket, 28 günde ${w.times} kez`,`The last exercise in this direction, ${w.times}× in 28 days`);
    case'known':return L(`Daha önce yaptı, en son ${day}`,`Done before, last ${day}`);
    case'new':return L('Sporcuda kaydı yok','No record for this athlete');
    /* kapı */
    case'chest':return L(`Göğüs ağrısı bildirimi var (${day}). Sağlık değerlendirmesi yapılmadan öneri verilmez.`,`Chest pain was reported (${day}). No suggestions until it has been medically assessed.`);
    case'chest_unclear':return L(`Gövde ağrısı bildirimi var (${day}), bölgesi yazmıyor; göğüs olabilir. Sağlık değerlendirmesi yapılmadan öneri verilmez.`,`Trunk pain was reported (${day}) without its region; it may be the chest. No suggestions until it has been medically assessed.`);
    case'injury_unknown':return L('Aktif sakatlık kaydında bölge ve kısıt yazmıyor. Doldurulmadan öneri verilmez.','An active injury record has neither region nor restriction. No suggestions until it is filled in.');
    case'chest_muscular':return L('Göğüs ağrısı kas kaynaklı olarak değerlendirildi; itiş kapalı','Chest pain assessed as muscular; pushing is closed');
    case'standing':return L(`${srRegion(w.region)}: kalıcı kısıt etiketi`,`${srRegion(w.region)}: standing restriction`);
    case'pain':return L(`${srRegion(w.region)} ağrısı: ${painSevWord(w.grade).toLocaleLowerCase('tr')}`,`${srRegion(w.region)} pain: ${painSevWord(w.grade).toLowerCase()}`);
    case'pain_ungraded':return L(`${srRegion(w.region)} ağrısı bildirildi, şiddeti yazmıyor`,`${srRegion(w.region)} pain reported without a grade`);
    case'pain_mild':return L(`${srRegion(w.region)} ağrısı: hafif`,`${srRegion(w.region)} pain: mild`);
    case'injury':return L(`Aktif sakatlık: ${w.where}, kısıtı yazılmamış`,`Active injury: ${w.where}, no restriction written`);
    case'injury_text':return L(`Sakatlık kaydındaki kısıt: ${w.text}`,`Restriction on the injury record: ${w.text}`);
    case'contra':return L(`Kartta kontrendike: ${srRegion(w.region)}`,`Contraindicated on the card: ${srRegion(w.region)}`);
    case'con':return L(`Profil kısıtı: ${srConName(w.id)}`,`Profile constraint: ${srConName(w.id)}`);
    case'no_mark':return w.id==='no_overhead'?L('baş üstü olup olmadığı kartta yazmıyor','the card does not say whether it is overhead')
      :w.id==='no_unilateral_load'||w.id==='no_bilateral_load'?L('tek mi çift taraflı mı kartta yazmıyor','the card does not say whether it is one- or two-sided')
      :L('ekipmanı kartta yazmıyor','the card does not name its equipment');
    case'kit':return L(`Salonda yok: ${exLabel(w.eq)}`,`Not in the gym: ${w.eq}`);
    case'level':return L(`Zorluk ${w.level}, sporcunun kademesi ${w.tier}`,`Difficulty ${w.level}, athlete's tier ${w.tier}`);
    case'moved':return L('Liste değişti, eklenmedi. Güncel listeden seçin.','The list has changed; nothing was added. Pick from the current list.');
    case'in_draft':return L('Zaten tabloda','Already in the table');
    case'no_card':return L('Kütüphanede bu türde etiketli kart yok','No library card is tagged with this type');
    case'only_review':return L(`${w.n} kartın bilgisi eksik`,`${w.n} cards lack the information`);
    case'target_full':return L(`Haftalık hedef dolu (${w.sets}/${w.of} set)`,`Weekly target is full (${w.sets}/${w.of} sets)`);
    case'max_full':return L(`Haftalık üst sınır dolu (${w.sets}/${w.of} set)`,`Weekly limit is reached (${w.sets}/${w.of} sets)`);
    case'target_zero':return L('Haftalık hedefi 0 set','Weekly target is 0 sets');
    case'gap_unknown':return L(`Bu hafta ${w.n} setin yapıldığına dair kayıt yok; haftalık hedef bu sırada kullanılmadı`,`${w.n} sets this week have no record of being done; the weekly target was not used for this order`);
    /* doz ve satır notları */
    case'over_tier':return L(`${w.sets} set, kademe sınırı ${w.cap}: set boş eklenir`,`${w.sets} sets, tier limit ${w.cap}: added with sets blank`);
    case'over_max':return L(`${w.sets} set haftalık üst sınırı (${w.max}) aşar${w.missing?`, kaydı olmayan ${w.missing} set yapılmış sayıldı`:''}: set boş eklenir`,
      `${w.sets} sets exceed the weekly limit (${w.max})${w.missing?`, counting ${w.missing} unrecorded sets as done`:''}: added with sets blank`);
    case'heavy':return L('Bu doz ağır yüklenme yasağına uymuyor: doz boş eklenir','This dose breaks the no-heavy-loading rule: added without a dose');
    case'pain_after':return L(`Önceki uygulamanın ertesi günü ${srRegion(w.region)} ağrısı yazılmış (${day})`,`${srRegion(w.region)} pain was logged the day after it was last done (${day})`);
    case'no_equipment':return L('Kartta ekipman yazmıyor','No equipment on the card');
    case'no_level':return L('Kartta zorluk yazmıyor','No difficulty on the card');
    case'kit_unlisted':return L(`${exLabel(w.eq)} salon envanterinde yazmıyor`,`${w.eq} is not on the gym's list`);
    /* liste notları */
    case'no_survey':return L('Bugünün anketi gelmedi','Today\'s survey has not arrived');
    case'no_tier':return L('Kademesi ölçülmemiş: zorluk ve set sınırı uygulanmadı','No tier measured: difficulty and set limits were not applied');
    case'no_targets':return L('Haftalık hedef tanımlı değil: sıra yalnız geçmişe göre','No weekly targets: the order follows history only');
    case'injury_unmapped':return L(`Aktif sakatlık (${w.where}) bir paternle eşleşmedi; siz kontrol edin`,`Active injury (${w.where}) matched no pattern; check it yourself`);
    case'injury_words':return L(`Sakatlık kısıtı yalnız sözcük eşleşmesiyle tarandı: ${w.text}`,`The injury restriction was only matched by words: ${w.text}`);
    case'manual':return L(`Uygulanamayan kısıt, siz kontrol edin: ${atpT(atpConLabel(w.con))}${w.text?` (${w.text})`:''}`,`Not enforced, check it yourself: ${atpConLabel(w.con)}${w.text?` (${w.text})`:''}`);
    case'untagged':return L(`Son 28 günde kategorisiz ${w.n} satır sayılmadı`,`${w.n} rows without a category in the last 28 days were not counted`);
    default:return'';
  }
}
/* "3×8 · 12 kg" — yük dağılımı tablosunun doz yazımı (190). */
const srDoseTxt=d=>d&&d.src!=='none'?ldDose(d):'';
const srDoseSrc=d=>!d||d.src==='none'?L('Doz girin: bu hareketin geçmiş dozu yok','Enter a dose: this exercise has no past dose')
  :d.src==='own'?L(`Kendi son dozu, ${ldDay(d.date)}`,`Own last dose, ${ldDay(d.date)}`)
  :L(`Takımın dozu, ${ldDay(d.date)}; kiloyu siz girin`,`Team dose, ${ldDay(d.date)}; enter the load yourself`);

/* Öneriden gelen tablo satırının işareti: artık önerilmezdi (nedeni) ya da ankete bakılmadan eklendi. */
const srMark=m=>!m?'':m.why?L(`Tekrar bakın: ${srWhyShort(m.why)}`,`Look again: ${srWhyShort(m.why)}`):m.survey?L('Öneriden eklendi, anket bekliyor','Added from a suggestion, survey pending'):'';
function srWhyShort(w){
  if(w.code==='chest'||w.code==='chest_unclear')return L(`göğüs ağrısı bildirimi, ${ldDay(w.date)}`,`chest pain reported, ${ldDay(w.date)}`);
  if(w.code==='injury_unknown')return L('aktif sakatlık, bölgesi ve kısıtı yazmıyor','active injury without region or restriction');
  return srSay(w);
}
/* Onaydan önceki soru; sorulacak bir şey yoksa ''. */
function srApproveAsk(patterns,marks){
  const rows=srAdded(patterns).map(r=>({...r,m:marks[r.id]})).filter(r=>r.m);
  const again=rows.filter(r=>r.m.why),blind=rows.filter(r=>r.m.survey);
  if(!again.length&&!blind.length)return'';
  return[
    again.length?L('Öneriden eklenen şu satırlara tekrar bakın:','Look again at these rows added from suggestions:')+'\n'+again.map(r=>`• ${r.name}: ${srWhyShort(r.m.why)}`).join('\n'):'',
    blind.length?L(`Bugünün anketi gelmedi. Öneriden eklenen ${blind.length} hareket ankete bakılmadan seçildi.`,
      `Today's survey has not arrived. ${blind.length} exercise${blind.length>1?'s were':' was'} chosen without it.`):'',
    L('Yine de takvime yazılsın mı?','Write it to the calendar anyway?')].filter(Boolean).join('\n\n');
}

/* `e.detail>1`: çift tıklamanın ikinci basışı. İlk basışla kutular yer değiştirdiği için o basış
   başka bir düğmeye denk gelebilir; sayılmaz. */
function SrPick({p,alt,onAdd,focusRef}){
  const dose=srDoseTxt(p.dose);
  return(<div className={'srx-pick'+(alt?' alt':'')+(onAdd?' act':'')}>
    <div className="srx-ex"><b>{p.name}</b><span>{srSay(p.why)}</span></div>
    <div className="srx-dose">{dose&&<b>{dose}</b>}<span>{srDoseSrc(p.dose)}</span></div>
    {onAdd&&<button type="button" className="srx-add" ref={focusRef} onClick={e=>{if(e.detail<2)onAdd(p.id);}}
      aria-label={L(`${p.name}: tabloya ekle`,`${p.name}: add to the table`)}>{L('Ekle','Add')}</button>}
    {[...(p.dose.issues||[]),...p.notes.filter(n=>n.code==='pain_mild'||n.code==='pain_after'||n.code==='kit_unlisted')].map((n,i)=>
      <p key={i} className="srx-warn">{srSay(n)}</p>)}
  </div>);
}
/* Eklenmiş satır: tablodaki güncel dozuyla. */
function SrAddedRow({r,mark,onUndo,focusRef}){
  const dose=ldDose(r.row);
  return(<div className="srx-pick act on">
    <div className="srx-ex"><b>{r.name}</b><span>{L('Tabloya eklendi','Added to the table')}</span></div>
    <div className="srx-dose">{dose?<b>{dose}</b>:<span>{L('Dozunu tabloda girin','Enter its dose in the table')}</span>}</div>
    {onUndo&&<button type="button" className="srx-undo" ref={focusRef} onClick={e=>{if(e.detail<2)onUndo();}}
      aria-label={L(`${r.name}: geri al`,`${r.name}: undo`)}>{L('Geri al','Undo')}</button>}
    {mark&&<p className="srx-warn">{mark}</p>}
  </div>);
}
/* Kapalı yönler; aynı nedenle kapanmış yönler tek satırda. */
const srSkipped=s=>s.skipped.reduce((out,x)=>{
  const say=srSay(x.why,s.id),same=out.find(o=>o.say===say),nm=srDirName(s.id,x.dir);
  if(same)same.dirs.push(nm);else out.push({say,dirs:[nm]});
  return out;},[]);
/* Bir patern: önerisi, öneriden eklenmiş satırları ya da ikisi (`added`). `s` yoksa yalnız eklenenler. */
function SrSlot({k,s,added,act}){
  const[open,setOpen]=useState(false);
  const[msg,setMsg]=useState('');
  /* "Ekle"nin yerine "Geri al" gelir, geri alınca tersi: klavyeyle çalışanın odağı yeni düğmeye geçer.
     `at` ekleme anı: dokunmatikte art arda iki dokunuş ekleneni geri almasın. */
  const at=useRef(0),go=useRef(null);
  const focusOn=what=>el=>{const g=go.current;if(el&&g&&g.what===what&&Date.now()-g.t<1500){go.current=null;el.focus({preventScroll:true});}};
  const can=act&&!act.locked;
  const add=can?id=>{const why=act.add(s.id,id);
    if(why){setMsg(srSay(why));return;}
    setMsg('');setOpen(false);at.current=Date.now();go.current={what:'undo',t:at.current};}:null;
  const undo=r=>{if(Date.now()-at.current<600)return;
    if(r.changed&&!confirm(L(`"${r.name}" satırını eklendikten sonra değiştirdiniz. Yine de silinsin mi?`,`You changed the "${r.name}" row after adding it. Delete it anyway?`)))return;
    setMsg('');go.current={what:'add',t:Date.now()};act.undo(r.id);};
  const pick=s&&s.state==='pick',show=s&&s.state!=='filled',alts=pick?s.picks.slice(1):[];
  const blanks=pick?s.picks[0].notes.filter(n=>n.code==='no_equipment'||n.code==='no_level'):[];
  const more=show&&alts.length+s.review.length+blanks.length+(s.untyped?1:0)>0;
  return(<div className="srx-row" style={{'--c':ML_PIE_COLS[k]}}>
    <div className="srx-slot"><b>{mvCatLabel(k)}</b>{pick&&<span>{srDirName(s.id,s.dir)}</span>}</div>
    <div className="srx-body">
      {added.map(r=><SrAddedRow key={r.id} r={r} mark={srMark(act&&act.marks[r.id])} onUndo={can?()=>undo(r):null} focusRef={focusOn('undo')}/>)}
      {show&&<>
        {s.why&&<p className="srx-why">{srSay(s.why,s.id)}</p>}
        {pick?<SrPick p={s.picks[0]} onAdd={add} focusRef={focusOn('add')}/>:<p className="srx-none">{s.state==='full'?L('Haftalık hedef dolu','Weekly target is full'):L('Uygun hareket yok','No suitable exercise')}</p>}
        {pick&&s.superset&&<p className="srx-skip">{L(`Süperset ${s.superset.letter}: son programdaki gibi `,`Superset ${s.superset.letter}: as in the last programme, with `)}
          {s.superset.with.map(id=>mvCatLabel(SR_SLOTS.find(x=>x.id===id).k)).join(', ')}{L(' ile','')}</p>}
        {s.unsure&&<p className="srx-skip">{srSay(s.unsure)}</p>}
        {srSkipped(s).map(x=><p key={x.say} className="srx-skip"><b>{x.dirs.join(', ')}</b>: {x.say}</p>)}
        {open&&<div className="srx-more">
          {alts.map(p=><SrPick key={p.id} p={p} alt onAdd={add}/>)}
          {blanks.map(n=><p key={n.code} className="srx-skip">{srSay(n)}</p>)}
          {s.review.length>0&&<><p className="srx-skip"><b>{L('İncelemeye ayrıldı','Set aside for review')}</b></p>
            {s.review.slice(0,8).map((r,i)=><p key={i} className="srx-skip">{r.name}: {srSay(r.why)}</p>)}
            {s.review.length>8&&<p className="srx-skip">{L(`ve ${s.review.length-8} kart daha`,`and ${s.review.length-8} more cards`)}</p>}</>}
          {s.untyped>0&&<p className="srx-skip">{L(`Türü boş ${s.untyped} kart aday olamadı`,`${s.untyped} cards without a type could not be considered`)}</p>}
        </div>}
        {more&&<button type="button" className="srx-tog" aria-expanded={open} onClick={()=>setOpen(o=>!o)}>
          {open?L('Kapat','Close'):alts.length?L(`${alts.length} seçenek daha`,`${alts.length} more option${alts.length>1?'s':''}`):L('Ayrıntı','Details')}</button>}
      </>}
      {msg&&<p className="srx-warn" role="status">{msg}</p>}
    </div>
  </div>);
}
/* Penceredeki bölüm. Girdiler `PlanLoadCtx.rec` ile, ekleme ve geri alma `recAct` ile gelir (630);
   takvimden açılan aynı pencerede ikisi de yoktur ve bölüm çizilmez. */
/* Kuvvet olmayan seansta bölüm kaybolmaz: neden boş olduğunu ve kuvvet seansının yerini söyler. */
function srOtherSay({session,date,next}){
  const nm=(session&&session.name)||'',to=next&&(next.name||L('Kuvvet','Strength'));
  const why=L(`Açık olan seansın odağı Kuvvet değil${nm?`: ${nm}`:''}. Öneri yalnız kuvvet odaklı seansta verilir.`,`The open session is not focused on Strength${nm?`: ${nm}`:''}. Suggestions are given for strength sessions only.`);
  const go=!next?L('Önümüzdeki iki haftada kuvvet seansı yok.','There is no strength session in the next two weeks.')
    :next.date===date?L(`Aynı gün ${to} seansı var: sayfanın başındaki Kaynak program kutusundan onu seçin.`,`${to} is on the same day: pick it in the Source program box at the top of the page.`)
    :L(`Sıradaki kuvvet seansı: ${ldDay(next.date)}, ${to}.`,`Next strength session: ${ldDay(next.date)}, ${to}.`);
  return why+' '+go;
}
function StrengthRecs({rec,act}){
  const libVer=useLibVersion();
  const r=useMemo(()=>strengthRecommend(rec),[rec,libVer]);
  const[goals,setGoals]=useState(false);
  if(r.status==='hidden')return null;
  const added=srAdded(rec.patterns),of=id=>added.filter(a=>a.slot===id);
  /* Liste durduğunda da eklenmiş satırlar görünür kalır: işaretleri okunur, geri alınabilirler. */
  const rows=r.slots.length?r.slots.map(s=>({id:s.id,k:s.k,s,added:of(s.id)})).filter(x=>x.s.state!=='filled'||x.added.length)
    :SR_SLOTS.map(x=>({id:x.id,k:x.k,s:null,added:of(x.id)})).filter(x=>x.added.length);
  const own=r.slots.filter(s=>s.state==='filled'&&!of(s.id).length);
  const wait=r.notes.some(n=>n.code==='no_survey');
  return(<section className="srx" aria-label={L('Önerilen Egzersizler','Suggested Exercises')}>
    <div className="srx-hd"><h3>{[ldDay(rec.date),rec.session&&rec.session.name].filter(Boolean).join(' · ')}</h3>
      {wait&&<span className="srx-wait">{L('anket bekliyor','survey pending')}</span>}
      {act&&act.setTarget&&<button type="button" className="srx-tog" aria-expanded={goals} onClick={()=>setGoals(g=>!g)}>{goals?L('Hedefi kapat','Close targets'):L('Haftalık hedef','Weekly target')}</button>}</div>
    {goals&&<SrTargets rec={rec} act={act}/>}
    {r.status==='other'&&<p className="srx-stop">{srOtherSay(rec)}</p>}
    {r.status==='focus'&&<p className="srx-stop">{L('Önce seans odağını seçin. Öneri yalnız kuvvet seansında verilir.','Pick the session focus first. Suggestions are given for strength sessions only.')}</p>}
    {r.status==='stopped'&&<p className="srx-stop">{srSay(r.stop)}</p>}
    {act&&act.locked&&r.status==='ok'&&<p className="srx-stop">{L('Program takvime yazıldı. Eklemek için önce onayı geri alın.','The programme is on the calendar. Undo the approval to add to it.')}</p>}
    {rows.length>0&&<div className="srx-tbl">{rows.map(x=><SrSlot key={x.id} k={x.k} s={x.s} added={x.added} act={act}/>)}</div>}
    {r.status==='ok'&&!rows.length&&<p className="srx-stop">{L('Bütün paternler tabloda var.','Every pattern is already in the table.')}</p>}
    {rows.length>0&&own.length>0&&<p className="srx-note">{L('Tabloda var: ','In the table: ')}{own.map(s=>mvCatLabel(s.k)).join(', ')}</p>}
    {r.notes.filter(n=>n.code!=='no_survey').map((n,i)=><p key={i} className="srx-note">{srSay(n)}</p>)}
  </section>);
}
