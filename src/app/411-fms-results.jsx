/* ═══ FMS SONUÇLARI — Atletik Profil sekmesinde, Sprint Analizi'nin altında ═══
   Sporcunun her FMS kaydı bir düğme; ekranda yalnız seçilen kaydın puanları, hareket başına üç görsel
   alanı ve ölçümlerin önceki testle karşılaştırması durur (açılışta en yenisi). Eski kayıtlara
   yüklenmiş sonuç PDF'inin sayfaları (`fms.pdf.pages`) da burada görünür. Resmî puan buradan
   değişmez, Test ve Değerlendirme ekranından girilir. */

/* FMS'i olan kayıtlar, yeniden eskiye. Kayıttan çıkarılmış hareketin puanı sayılmaz (testTook), bu
   yüzden toplam da yalnız kayıttaki hareketlerden kurulur. Görseller puandan bağımsızdır. */
function fmsRecords(ath){
  return(ath.tests||[]).filter(t=>t&&t.date&&t.fms).map((t,i)=>{
    const f=t.fms,took=FMS_ITEMS.filter(it=>testTook(t,'fms_'+it.id)).map(it=>it.id);
    const items=fmsCalc(f).items.filter(it=>took.includes(it.id)&&TI_HAS['fms_'+it.id](t));
    const scored=items.filter(it=>it.filled);
    const pages=(took.length&&f.pdf&&Array.isArray(f.pdf.pages)?f.pdf.pages:[]).map((src,n)=>({src,label:`${L('Sonuç kâğıdı','Result sheet')} · ${L('Sayfa','Page')} ${n+1}`}));
    return{id:t.id||t.date+'_'+i,date:t.date,test:t,f,items,n:scored.length,total:scored.length?scored.reduce((a,it)=>a+it.score,0):null,
      images:FmsMeasure.shots(f).length,shots:pages.filter(s=>hasMedia(s.src)),lost:pages.filter(s=>!hasMedia(s.src)).length};
  }).filter(r=>r.items.length||r.images||r.shots.length||r.lost).sort((a,b)=>b.date.localeCompare(a.date));
}
/* Tek görsel: tıklayınca büyür. Drive bağlantısı video da olabilir; çizilemezse adı yazar,
   büyütünce Drive'ın kendi görüntüleyicisi açılır. */
function FmsShot({s}){
  const[open,setOpen]=useState(false),[err,setErr]=useState(false);
  useEffect(()=>{if(!open)return;const h=e=>{if(e.key==='Escape')setOpen(false);};window.addEventListener('keydown',h);return()=>window.removeEventListener('keydown',h);},[open]);
  const drive=s.src.indexOf('drive:')===0;
  return(<figure>
    <button type="button" onClick={()=>setOpen(true)} aria-label={`${s.label} — ${L('Büyüt','Enlarge')}`}>
      {err?<span>{drive?L('Drive medyası','Drive media'):L('Görsel açılamadı','Image could not be loaded')}</span>
        :<img src={mediaSrc(s.src)} alt={s.label} onError={()=>setErr(true)}/>}</button>
    <figcaption>{s.label}</figcaption>
    {open&&ReactDOM.createPortal(<div className="mk-lb fmr-lb" role="dialog" aria-modal="true" aria-label={s.label} onClick={()=>setOpen(false)}>
      <div className="mk-lb-inner" onClick={e=>e.stopPropagation()}>
        {drive?<iframe className="mk-lb-frame" src={`https://drive.google.com/file/d/${s.src.slice(6)}/preview`} allow="autoplay; fullscreen" allowFullScreen title={s.label}/>
          :<img className="mk-lb-img" src={mediaSrc(s.src)} alt={s.label}/>}
        <button type="button" className="mk-lb-close" autoFocus onClick={()=>setOpen(false)}>{L('Kapat','Close')}</button>
      </div>
    </div>,document.body)}
  </figure>);
}
function FmsResults({ath,updAth}){
  const recs=useMemo(()=>fmsRecords(ath),[ath.tests,REPORT_LANG]);
  const[pick,setPick]=useState(null),[day,setDay]=useState(()=>fmt(new Date()));
  /* Yeni tarih, ilk görsel yüklenene kadar kayda geçmez: `{date}` seçilidir ama test yoktur. */
  const fresh=pick&&pick.date;
  const r=recs.find(x=>fresh?x.date===fresh:x.id===pick)
    ||(fresh?{id:fresh,date:fresh,test:{date:fresh},f:{},items:[],n:0,total:null,images:0,shots:[],lost:0,empty:true}:recs[0]);
  const save=fn=>updAth(ath.id,a=>{
    const all=a.tests||[],id=!r.empty&&r.test.id;
    let i=all.findIndex(t=>id?t.id===id:t.date===r.date&&(r.empty||t.fms));
    const tests=all.slice();
    if(i<0&&!r.empty)return{};   // kayıt bu arada silinmiş
    if(i<0){i=tests.length;tests.push({...makeTest(),date:r.date,year:parseD(r.date).getFullYear(),battery:FMS_PART_IDS});}
    tests[i]={...tests[i],fms:fn(tests[i].fms||{})};
    return{tests};
  });
  const score=x=>x.total==null?(x.images?L(`${x.images} görsel`,`${x.images} image${x.images===1?'':'s'}`):'—'):x.n===FMS_ITEMS.length?`${x.total}/21`:`${x.n}/7 ${L('hareket','movements')}`;
  const tone=v=>v==null?'':v<=1?' low':v===2?' mid':' good';
  return(<section className="fmr">
    <div className="fmr-top"><h3>{L('FMS Sonuçları','FMS Results')}</h3>
      {recs.length>0&&<small>{L(`${recs.length} test · görmek istediğin testi seç`,`${recs.length} test${recs.length===1?'':'s'} · pick the one to view`)}</small>}
      <div className="fmr-new"><input type="date" aria-label={L('Test tarihi','Test date')} value={day} onChange={e=>setDay(e.target.value)}/>
        <button type="button" disabled={!day} onClick={()=>setPick({date:day})}>{L('Bu tarihe görsel ekle','Add images for this date')}</button></div></div>
    {!r?<p className="fmr-none">{L('Kayıtlı FMS testi yok. Görsel analizi için tarih seç, puanlar Test ve Değerlendirme ekranından girilir.','No FMS test on record. Pick a date for the image analysis; scores are entered on the Testing & Assessment screen.')}</p>:<>
      <div className="fmr-pick" role="group" aria-label={L('FMS testi seç','Pick an FMS test')}>{(r.empty?[r,...recs]:recs).map(x=>
        <button key={x.id} type="button" aria-pressed={x===r} onClick={()=>!x.empty&&setPick(x.id)}><b>{fd(x.date)}</b><span>{score(x)}</span></button>)}</div>
      {r.items.length>0&&<div className="fmr-rows">
        {r.items.map(it=>{const found=fmsFindings(r.f,it);return(<div key={it.id} className="fmr-row">
          <span className="n" lang="en">{it.en}</span>
          <span className={'v'+tone(it.score)}>{it.score!=null?it.score:'—'}<small>/3</small></span>
          <span className="s">{it.bi?`${L('Sağ','R')} ${it.right!=null?it.right:'—'} · ${L('Sol','L')} ${it.left!=null?it.left:'—'}`:''}
            {it.asym!=null&&<em>{L('asimetri','asymmetry')} {it.asym}</em>}</span>
          <span className="f">{found.join(' · ')}</span>
        </div>);})}
        <div className="fmr-row tot"><span className="n">{L('Toplam','Total')}</span><span className="v">{r.total!=null?r.total:'—'}<small>/21</small></span>
          <span className="s">{r.n<FMS_ITEMS.length?L(`${r.n}/7 hareket puanlandı`,`${r.n}/7 movements scored`):''}</span></div>
      </div>}
      <FmsImages key={'i'+r.date} fms={r.f} date={r.date} save={save}/>
      <FmsCompare tests={ath.tests} test={r.test}/>
      {r.shots.length>0&&<div className="fmr-shots" key={r.id}>{r.shots.map((s,i)=><FmsShot key={i} s={s}/>)}</div>}
      {r.lost>0&&<p className="fmr-none">{L(`${r.lost} görsel bu cihazda açılamıyor; yüklendiği cihazdan henüz buluta geçmemiş olabilir.`,`${r.lost} image(s) cannot be opened on this device; they may not have reached the cloud from the device they were added on.`)}</p>}
    </>}
  </section>);
}
