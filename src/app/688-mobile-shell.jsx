/* =========================================================
   TELEFON KABUĞU (docs/telefon-ve-senkron-plani.md B1)
   =========================================================
   Üst çubuk (≤1024px): logo, takım (birden fazlaysa dokununca değişir), senkron durumu ve uyarıları. Uyarılar eskiden yalnızca
   açık çekmecede görünüyordu; telefonda toplu silme sorusu ya da senkron hatası fark edilmiyordu.
   Alt gezinme (≤760px): koçun telefonda en çok açtığı dört sekme ve Menü (çekmece). Stiller: 19zzzz-akis.css → TELEFON. */
function useOnline(){
  const[on,setOn]=useState(()=>typeof navigator==='undefined'||navigator.onLine!==false);
  useEffect(()=>{const f=()=>setOn(navigator.onLine!==false);
    window.addEventListener('online',f);window.addEventListener('offline',f);
    return()=>{window.removeEventListener('online',f);window.removeEventListener('offline',f);};},[]);
  return on;
}
/* İNTERNETSİZ KULLANIM KAPALI (sahibin kararı, 2026-12-31). Bağlantı yokken ekran kilitlenir: hiçbir şey değiştirilemez, bu
   yüzden buluta sonradan gidecek bir düzenleme birikmez. Ekrandaki iş silinmez; bağlantı gelince kilit kendiliğinden kalkar.
   Karar tarayıcının "çevrimdışı" bilgisine bırakılmaz (Wi-Fi bağlı görünüp internet geçmeyebilir, bazı bilgisayarlar da
   bağlıyken "çevrimdışı" der): sitenin kendisine küçük bir istek atılır. Yoklama yalnızca şüphede yapılır: tarayıcı
   çevrimdışı dediğinde ya da eşitleme uzadığında. HEAD isteğini service worker karşılamaz, cevap gerçekten sunucudandır. */
const NET_PING_MS=6000,NET_DOUBT_MS=12000,NET_RETRY_MS=4000;
const netPing=async()=>{
  const c=typeof AbortController==='function'?new AbortController():null,t=setTimeout(()=>{if(c)c.abort();},NET_PING_MS);
  try{await fetch('logo-wordmark.png?net='+Date.now(),{method:'HEAD',cache:'no-store',signal:c?c.signal:undefined});return true;}
  catch(e){return false;}
  finally{clearTimeout(t);}
};
function OfflineGate({sync}){
  const online=useOnline();
  const[off,setOff]=useState(false);
  const[busy,setBusy]=useState(false);
  const box=useRef(null);
  const local=typeof location!=='undefined'&&location.protocol==='file:';
  const doubt=!online||sync.status==='syncing';
  useEffect(()=>{
    if(local||(!doubt&&!off))return;
    let live=true,t=0,miss=0;
    const run=async()=>{
      if(document.visibilityState==='hidden'){t=setTimeout(run,NET_RETRY_MS);return;}
      const ok=await netPing();
      if(!live)return;
      miss=ok?0:miss+1;
      if(ok)setOff(false);
      else if(miss>=(navigator.onLine===false?1:2)){if(!off)slog('internet yok → ekran kilitlendi');setOff(true);}
      t=setTimeout(run,ok?NET_DOUBT_MS:off||miss>1?NET_RETRY_MS:1500);
    };
    t=setTimeout(run,off?(online?300:NET_RETRY_MS):!online?1200:NET_DOUBT_MS);
    const now=()=>{clearTimeout(t);t=setTimeout(run,300);};
    if(off)window.addEventListener('online',now);
    return()=>{live=false;clearTimeout(t);window.removeEventListener('online',now);};
  },[doubt,online,off,local]);
  /* Kilitliyken arkadaki hiçbir şeye klavyeyle de ulaşılamaz. */
  useEffect(()=>{
    if(!off)return;
    const was=document.activeElement,els=[...document.body.children].filter(e=>e!==box.current&&!e.inert);
    els.forEach(e=>{e.inert=true;});
    const b=box.current&&box.current.querySelector('button');if(b)b.focus();
    return()=>{els.forEach(e=>{e.inert=false;});try{if(was&&was.focus)was.focus({preventScroll:true});}catch(e){}};
  },[off]);
  if(!off)return null;
  const retry=async()=>{setBusy(true);const ok=await netPing();setBusy(false);if(ok)setOff(false);};
  return ReactDOM.createPortal(<div className="net-lock" ref={box} role="alertdialog" aria-modal="true" aria-labelledby="net-lock-t">
    <div className="net-card">
      <h2 id="net-lock-t">{L('İnternet bağlantısı yok','No internet connection')}</h2>
      <p>{L('Atletron internetsiz çalışmaz. Ekrandaki işin duruyor; bağlantı gelince kaldığın yerden devam edersin.','Atletron does not work without internet. What is on screen is kept; you continue where you left off once the connection is back.')}</p>
      <button type="button" className="btn" disabled={busy} onClick={retry}>{busy?L('Deneniyor…','Trying…'):L('Yeniden dene','Try again')}</button>
    </div>
  </div>,document.body);
}
/* Kısa süren eşitleme (her düzenlemede yarım saniye) göstergede yazıyı oynatmasın: sarı yazı ancak bu kadar sürerse çıkar. */
const MSYNC_CALM_MS=1200;
function MobileSync({sync}){
  const online=useOnline();
  const[open,setOpen]=useState(false);
  const[slow,setSlow]=useState(false);
  const st=sync.status==='error'?'error':!online?'offline':sync.status;
  useEffect(()=>{if(st!=='syncing'){setSlow(false);return;}
    const t=setTimeout(()=>setSlow(true),MSYNC_CALM_MS);return()=>clearTimeout(t);},[st]);
  if(!FB()||!sync.user)return null;
  const show=st==='syncing'&&!slow?'synced':st;
  const label={synced:L('Senkronize','Synced'),syncing:L('Eşitleniyor','Syncing'),offline:L('Çevrimdışı','Offline'),error:L('Senkron hatası','Sync error')}[show];
  return(<>
    <button type="button" className={'mtb-sync '+show} onClick={()=>setOpen(true)} aria-label={L('Senkron durumu','Sync status')+': '+label}>
      <i aria-hidden="true"/><span>{label}</span></button>
    {open&&<SyncDiag sync={sync} onClose={()=>setOpen(false)}/>}
  </>);
}
function MobileTopBar({team,teams,onTeam,onMenu,sync}){
  const[diag,setDiag]=useState(false);
  const name=team.setup.teamName;
  return(<>
    <div className="mtopbar">
      <button className="mham" onClick={onMenu} aria-label={L('Menü','Menu')}>☰</button>
      <img className="mtb-logo" src="logo-wordmark.png" alt="Atletron"/>
      {(teams||[]).length>1
        ?<label className="mtb-team pick"><span>{name}</span>
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
          <select value={team.id} onChange={e=>onTeam(e.target.value)} aria-label={L('Takım','Team')}>
            {teams.map(t=><option key={t.id} value={t.id}>{t.setup.teamName}</option>)}
          </select></label>
        :<span className="mtb-team"><span>{name}</span></span>}
      <MobileSync sync={sync}/>
    </div>
    <div className="m-alerts">
      <SyncAlerts sync={sync} openDiag={()=>setDiag(true)}/>
      {diag&&<SyncDiag sync={sync} onClose={()=>setDiag(false)}/>}
    </div>
  </>);
}
const MNAV=['calendar','athletes','wellness','reports'];
function MobileNav({view,go,onMenu,menuOpen}){
  const items=[
    {id:'calendar',label:L('Takvim','Calendar')},{id:'athletes',label:L('Kadro','Roster')},
    {id:'wellness',label:'Wellness'},{id:'reports',label:L('Yük','Load')}];
  const at=MNAV.indexOf(view==='program'?'calendar':view),on=menuOpen||at<0?4:at;
  return(<div role="navigation" className="mnav" aria-label={L('Alt gezinme','Bottom navigation')} style={{'--mn-i':on}}>
    <i className="mnav-on" aria-hidden="true"/>
    {items.map((it,i)=><button key={it.id} type="button" className={on===i?'on':''} aria-current={at===i?'page':undefined} onClick={()=>go(it.id)}>
      {NAV_ICONS[it.id]}<span>{it.label}</span></button>)}
    <button type="button" className={on===4?'on':''} aria-expanded={!!menuOpen} onClick={onMenu}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/></svg>
      <span>{L('Menü','Menu')}</span></button>
  </div>);
}
