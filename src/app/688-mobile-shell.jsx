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
  const online=useOnline();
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
      {!online&&<div className="m-off" role="status">{L('İnternet yok. Değişikliklerin bu cihazda saklanıyor, bağlantı gelince kendiliğinden gönderilir.','No internet. Your changes are kept on this device and are sent when the connection returns.')}</div>}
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
