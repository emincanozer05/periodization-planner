/* ═══ FMS SONUÇLARI — Atletik Profil sekmesinde, Sprint Analizi'nin altında ═══
   Sporcunun her FMS kaydı bir düğme; ekranda yalnız seçilen kaydın puanları ve görselleri
   durur (açılışta en yenisi). Görseller: hareketlerin fotoğrafları (`fms.photos`) ve eski
   kayıtlara yüklenmiş sonuç PDF'inin sayfaları (`fms.pdf.pages`). Yalnızca okur; giriş
   Test ve Değerlendirme ekranında. */

/* FMS'i olan kayıtlar, yeniden eskiye. Kayıttan çıkarılmış hareket sayılmaz (testTook), bu
   yüzden toplam da yalnız kayıttaki hareketlerden kurulur. */
function fmsRecords(ath){
  return(ath.tests||[]).filter(t=>t&&t.date&&t.fms).map((t,i)=>{
    const f=t.fms,took=FMS_ITEMS.filter(it=>testTook(t,'fms_'+it.id)).map(it=>it.id);
    const items=fmsCalc(f).items.filter(it=>took.includes(it.id)&&TI_HAS['fms_'+it.id](t));
    const scored=items.filter(it=>it.filled);
    const shots=[
      ...items.flatMap(it=>{const p=(f.photos||{})[it.id]||{};
        return[['front',L('Önden','Front')],['side',L('Yandan','Side')]].filter(([k])=>p[k]).map(([k,l])=>({src:p[k],label:`${it.en} · ${l}`}));}),
      ...(took.length&&f.pdf&&Array.isArray(f.pdf.pages)?f.pdf.pages:[]).map((src,n)=>({src,label:`${L('Sonuç kâğıdı','Result sheet')} · ${L('Sayfa','Page')} ${n+1}`}))];
    return{id:t.id||t.date+'_'+i,date:t.date,f,items,n:scored.length,total:scored.length?scored.reduce((a,it)=>a+it.score,0):null,
      shots:shots.filter(s=>hasMedia(s.src)),lost:shots.filter(s=>!hasMedia(s.src)).length};
  }).filter(r=>r.items.length||r.shots.length||r.lost).sort((a,b)=>b.date.localeCompare(a.date));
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
function FmsResults({ath}){
  const recs=useMemo(()=>fmsRecords(ath),[ath.tests,REPORT_LANG]);
  const[pick,setPick]=useState(null);
  const r=recs.find(x=>x.id===pick)||recs[0];
  const score=x=>x.total==null?'—':x.n===FMS_ITEMS.length?`${x.total}/21`:`${x.n}/7 ${L('hareket','movements')}`;
  const tone=v=>v==null?'':v<=1?' low':v===2?' mid':' good';
  return(<section className="fmr">
    <div className="fmr-top"><h3>{L('FMS Sonuçları','FMS Results')}</h3>
      {recs.length>0&&<small>{L(`${recs.length} test · görmek istediğin testi seç`,`${recs.length} test${recs.length===1?'':'s'} · pick the one to view`)}</small>}</div>
    {!r?<p className="fmr-none">{L('Kayıtlı FMS testi yok. Testler Test ve Değerlendirme ekranından girilir.','No FMS test on record. Tests are entered on the Testing & Assessment screen.')}</p>:<>
      <div className="fmr-pick" role="group" aria-label={L('FMS testi seç','Pick an FMS test')}>{recs.map(x=>
        <button key={x.id} type="button" aria-pressed={x===r} onClick={()=>setPick(x.id)}><b>{fd(x.date)}</b><span>{score(x)}</span></button>)}</div>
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
      {r.shots.length>0&&<div className="fmr-shots" key={r.id}>{r.shots.map((s,i)=><FmsShot key={i} s={s}/>)}</div>}
      {r.lost>0&&<p className="fmr-none">{L(`${r.lost} görsel bu cihazda açılamıyor; yüklendiği cihazdan henüz buluta geçmemiş olabilir.`,`${r.lost} image(s) cannot be opened on this device; they may not have reached the cloud from the device they were added on.`)}</p>}
      {!r.shots.length&&!r.lost&&<p className="fmr-none">{L('Bu testte görsel yok.','This test has no images.')}</p>}
    </>}
  </section>);
}
