/* ═════════════════════════════════════════════════════════════════════
   AĞIRLIK SALONU MODU / WEIGHT ROOM MODE — tek tablet, bütün takım (weightroom.html)

   Kuvvet antrenmanında salonda tek bir tablet durur. Sporcu setini bitirince tablete gelir,
   kendi kartına dokunur, o günkü programında yazan egzersizlerin altına set set kaldırdığı
   kiloyu girer. Antrenman bitince koç "Antrenmanı sonlandır"a basar: her sporcunun girdiği
   setler tek bir günlük kaydı olarak gönderilir ve kaldırılan toplam yük (toplam dış yük ×
   toplam tekrar) Sporcu Yük Panosu'nda görünür. Tek taraflı ("8 e/s") ve çift aletli
   ("14-18 kg DBs") egzersizlerde sporcu taraf başına tekrarı ve dambıl başına kiloyu görür
   ve girer; çarpanlar hesapta uygulanır (675 → liftMult).

     1) YAYIN    Takvim'deki "Ağırlık Salonu Modu" düğmesi o günün (2 gün öncesinden 6 gün sonrasına)
                 programını TEK bir dokümana yazar: `lift_plans/<token>__wr_<tarih>`.
                 İçinde kadro (ad, forma no, mevki, küçük fotoğraf) ve her sporcunun kendi
                 takviminden YALNIZCA kuvvet (S&C) bloklarındaki egzersizler: ad, set, tekrar,
                 hedef kilo, koçun notu, görsel, fazı (bloğun Hazırlık / Ana / Soğuma ya da koçun
                 adlandırdığı bölümü: tablette sporcu önce fazları görür). Takım antrenmanı / maç / test seansları ve top
                 blokları gelmez (liftPlanForDay ile aynı süzgeç). Görseller ayrı bir `imgs`
                 haritasında, aynı görsel bir kez.
                 Doküman mevcut lift_plans kuralına uyar (ad token ile başlar, `items` ≤ 40):
                 güvenlik kuralına ve sunucuya dokunulmadı.
     2) TABLET   weightroom.html#k=<token> — check-in linkleriyle AYNI takım token'ı. Sayfa
                 dokümanı dinler: koç takvimi değiştirirse tablet kendiliğinden güncellenir.
                 Girilen kilolar tabletin kendisinde saklanır (ekran kapansa da kaybolmaz).
     3) KAYIT    "Antrenmanı sonlandır": her sporcu için bir `lift_logs` dokümanı, antrenman
                 günlüğüyle (lift.html) aynı biçimde. Sunucu (ya da açık koç uygulaması,
                 LiftInbox) bunu sporcunun `liftLog` kaydına işler; aynı gün + aynı plan için
                 ikinci gönderim birincinin ÜZERİNE yazar, yeni satır açmaz.
     4) PANO     AthleteLoadBoard (080) "Kaldırılan yük" sütunu: tahtadaki 7 günde
                 liftLog'daki setlerin hacim yükü (wrLifted → liftEntryStats; tek taraf ve
                 çift alet çarpanlarıyla).

   Otomatik yayın (WeightRoomSync) yalnızca koç düğmeye bir kez bastıktan sonra açılır
   (`team.checkin.wr`); değişmeyen doküman yeniden yazılmaz (içerik damgası).
   ═════════════════════════════════════════════════════════════════════ */
const WR_WIN_BACK=2, WR_WIN_FWD=6;               // yayın penceresi: 2 gün önce … +6 gün (tabletteki gün seçici)
const WR_MAX_BYTES=900000;                        // Firestore dokümanı en çok 1 MB
const WR_IMG_PX=420;                              // egzersiz görselinin uzun kenarı (gömülü kopya)

const wrDocId=(token,date)=>`${token}__wr_${date}`;
function weightRoomUrl(token){
  return `${shareBase()}weightroom.html#k=${encodeURIComponent(token)}`;
}
function wrWindow(){
  const out=[];
  for(let i=-WR_WIN_BACK;i<=WR_WIN_FWD;i++)out.push(fmt(addD(today,i)));
  return out;
}

/* Egzersiz görselinin tablete gidecek hali. Paylaşılabilir adresi olan görsel (Storage,
   Drive, videonun küçük resmi) adresiyle gider; yalnızca bu cihazda duran ya da veriye
   gömülü görsel küçültülmüş bir JPEG kopyası olarak (uzun kenar 420 px). Çizilemiyorsa ''. */
const _wrThumbs=new Map();
function wrThumb(src){
  return new Promise(res=>{
    const img=new Image();
    img.onload=()=>{
      try{
        const w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
        if(!w||!h){res('');return;}
        const s=Math.min(1,WR_IMG_PX/Math.max(w,h));
        const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w*s));c.height=Math.max(1,Math.round(h*s));
        const ctx=c.getContext('2d');
        // Saydam zeminli çizimler JPEG'de siyaha dönmesin: tabletteki görsel kutusu da açık zeminli.
        ctx.fillStyle='#f4f5f6';ctx.fillRect(0,0,c.width,c.height);
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        ctx.drawImage(img,0,0,c.width,c.height);
        const d=c.toDataURL('image/jpeg',0.74);
        res(d.indexOf('data:image/jpeg')===0&&d.length<160000?d:'');
      }catch(e){res('');}
    };
    img.onerror=()=>res('');
    img.src=src;
  });
}
async function wrExImage(v){
  if(!v||typeof v!=='string'||!hasMedia(v))return '';
  const url=rosterPhotoUrl(v);
  if(url)return url;
  const src=String(mediaSrc(v)||'');
  if(!src||src===LM_BLANK||!/^(data:image|blob:)/.test(src))return '';
  const key=rosterPhotoSig(v);
  if(!_wrThumbs.has(key))_wrThumbs.set(key,wrThumb(src));
  return _wrThumbs.get(key);
}

/* Bir sporcunun o günkü kuvvet programı, görsel adayıyla birlikte. Süzgeç ve alanlar
   antrenman günlüğününkiyle (liftPlanForDay) aynı; üstüne satırın ya da kütüphanenin görseli. */
function wrAthPlan(a,date){
  const plan=liftPlanForDay(a,date);
  const day=((a.days||{})[date])||{};
  return plan.items.map(it=>{
    const[si,bi,ei]=String(it.k).split('.').map(Number);
    const blk=((((day.sessions||[])[si]||{}).blocks)||[])[bi]||{};
    const row=(blk.exercises||[])[ei]||{};
    const hit=exLibHit(it.n);
    const raw=[row.image,hit&&hit.image].find(v=>typeof v==='string'&&hasMedia(v))||'';
    /* Faz: bloğun açık bölümlerinden biri (Hazırlık / Ana / Soğuma ya da koçun adlandırdığı).
       Eski üç bölüm anahtarla gider (tablet kendi dilinde adlandırır), koçunki adıyla. */
    const phs=blkPhases(blk),pk=exPhase(row);
    const ph=pk&&phs.includes(pk)?pk:'';
    const pn=ph&&blk.phaseNames&&String(blk.phaseNames[ph]||'').trim()?String(blk.phaseNames[ph]).trim().slice(0,40):'';
    return{it,raw,ph:ph.slice(0,24),pn};
  });
}

/* Bir günün dokümanı; o gün kimsenin kuvvet programı yoksa null. */
async function wrBuildDoc(uid,team,token,date){
  const roster=(team.athletes||[]).filter(a=>a&&a.id&&(a.name||'').trim());
  const plans=roster.map(a=>({a,ex:wrAthPlan(a,date)}));
  if(!plans.some(p=>p.ex.length))return null;
  /* Kurala göre en çok 40 satır: programı olanlar önce, sonra forma numarası. */
  const numOf=a=>{const n=parseInt(a.number,10);return isNaN(n)?999:n;};
  plans.sort((p,q)=>(q.ex.length?1:0)-(p.ex.length?1:0)||numOf(p.a)-numOf(q.a)||byAthleteName(p.a,q.a));
  const imgs={},imgKey=new Map();
  const items=[];
  for(const{a,ex}of plans.slice(0,40)){
    const rows=[];
    for(const{it,raw,ph,pn}of ex){
      let ik='';
      if(raw){
        if(!imgKey.has(raw)){
          const u=await wrExImage(raw).catch(()=>'');
          const k=u?('i'+imgKey.size):'';
          imgKey.set(raw,k);
          if(k)imgs[k]=u;
        }
        ik=imgKey.get(raw);
      }
      const row={k:it.k,n:it.n,b:it.b,ss:it.ss,s:it.s,r:it.r,l:it.l,kg:it.kg,u:it.u,m:it.m,note:it.note,img:ik};
      if(it.kr)row.kr=it.kr;
      if(ph){row.ph=ph;if(pn)row.pn=pn;}
      rows.push(row);
    }
    const o={id:String(a.id),name:String(a.name).trim().slice(0,60),num:String(a.number==null?'':a.number).slice(0,4),
      pos:String(POS_FULL[a.position]||a.position||'').slice(0,24),ex:rows};
    const ph=await rosterPhoto(a.photo).catch(()=>'');
    if(ph)o.photo=ph;
    items.push(o);
  }
  const titles=[...new Set(plans.map(p=>liftPlanForDay(p.a,date).title).filter(Boolean))];
  const body={coachUid:uid,teamId:team.id,token,kind:'wr',date,
    teamName:String((team.setup&&team.setup.teamName)||'').slice(0,80),
    title:titles.join(' · ').slice(0,120),items,imgs};
  /* 1 MB sınırı: önce gömülü sporcu fotoğrafları, sonra gömülü egzersiz görselleri (en
     büyükten) düşer. Adresle giden görseller birkaç yüz bayt, onlara dokunulmaz. */
  const size=()=>JSON.stringify(body).length;
  if(size()>WR_MAX_BYTES)items.forEach(o=>{if(o.photo&&o.photo.indexOf('data:')===0)delete o.photo;});
  if(size()>WR_MAX_BYTES){
    const big=Object.keys(imgs).filter(k=>imgs[k].indexOf('data:')===0).sort((x,y)=>imgs[y].length-imgs[x].length);
    for(const k of big){if(size()<=WR_MAX_BYTES)break;delete imgs[k];}
  }
  return body;
}

const WR_REV_KEY=teamId=>'coachos.wr.rev.'+teamId;
function wrReadCache(teamId){try{return JSON.parse(localStorage.getItem(WR_REV_KEY(teamId))||'{}')||{};}catch(e){return{};}}
function wrWriteCache(teamId,c){try{localStorage.setItem(WR_REV_KEY(teamId),JSON.stringify(c));}catch(e){}}

/* Yayımla: değişen günleri yaz, programı kalkan günü sil. {written,deleted,total,today}. */
async function publishWeightRoom(uid,team,token,opts){
  const fb=FB();
  if(!fb||!uid||!token)throw new Error(L('Önce giriş yap.','Sign in first.'));
  const dates=(opts&&opts.dates)||wrWindow();
  const cache=(opts&&opts.force)?{}:wrReadCache(team.id);
  const col=fb.firestore().collection(LIFT_PLANS);
  let written=0,deleted=0,total=0;
  const next={...wrReadCache(team.id)};
  for(const d of dates){
    const id=wrDocId(token,d);
    const body=await wrBuildDoc(uid,team,token,d);
    if(!body){
      if(cache[id]){await col.doc(id).delete().catch(()=>{});deleted++;}
      delete next[id];
      continue;
    }
    total++;
    const rev=liftHash(body);
    if(cache[id]!==rev){
      await col.doc(id).set({...body,rev,updatedAt:new Date().toISOString()});
      written++;
    }
    next[id]=rev;
  }
  /* Geçmiş günlerin damgası önbellekten düşer; dokümanları kalır (tablet o günü kapatabilsin). */
  const keep=fmt(addD(today,-WR_WIN_BACK));
  Object.keys(next).forEach(id=>{const m=id.match(/__wr_(\d{4}-\d{2}-\d{2})$/);if(m&&m[1]<keep)delete next[id];});
  wrWriteCache(team.id,next);
  return{written,deleted,total,today:dates.includes(fmt(today))&&!!next[wrDocId(token,fmt(today))]};
}

/* ---- Pano: kaldırılan yük ---- */
/* [from, to] aralığında liftLog'daki setlerin hacim yükü (toplam dış yük × toplam tekrar), seans sayısı ve son seans. */
function wrLifted(a,from,to){
  let kg=0,n=0,last=null;
  (a&&a.liftLog||[]).forEach(e=>{
    if(!e||!e.date||e.date<from||e.date>to)return;
    const v=liftEntryStats(e).vol;
    kg+=v;n++;
    if(!last||e.date>=last.date)last={date:e.date,kg:v};
  });
  return{kg:Math.round(kg),n,last};
}

/* Panodaki "Kaldırılan yük"ün dökümü: gün gün, egzersiz egzersiz, set set; çarpanlar açık.
   Rakam şaşırttığında koç tahmin yürütmesin, hesabın kendisini görsün. Sayılar wrLifted'la
   aynı yerden (liftExStats) gelir: dökümün toplamı panodaki rakamla birebir aynıdır. */
function wrLiftDetail(a,from,to){
  return(a&&a.liftLog||[]).filter(e=>e&&e.date&&e.date>=from&&e.date<=to)
    .sort((x,y)=>x.date.localeCompare(y.date))
    .map(e=>{
      const ex=(e.ex||[]).map(x=>{
        const m=liftExMult(x),st=liftExStats(x);
        const raw=(x.s||[]).reduce((t,[k,r])=>t+k*r,0);
        return{n:x.n,pl:x.pl||{},s:x.s||[],side:m.side,impl:m.impl,raw,vol:st.vol};
      });
      return{date:e.date,ex,vol:liftEntryStats(e).vol};
    });
}
function LiftDetailModal({athlete,from,to,onClose}){
  const days=wrLiftDetail(athlete,from,to);
  const total=days.reduce((t,d)=>t+d.vol,0);
  useEffect(()=>{
    const k=e=>{if(e.key==='Escape')onClose();};
    window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);
  },[onClose]);
  const kgs=v=>Math.round(v).toLocaleString('en-US').replace(/,/g,'.');
  const rxOf=pl=>[pl.s&&pl.r?`${pl.s} × ${pl.r}`:(pl.r||pl.s||''),pl.l||''].filter(Boolean).join(' · ');
  return ReactDOM.createPortal(<div className="modal-bg" onClick={onClose}>
    <div className="modal wrd" role="dialog" aria-modal="true" aria-labelledby="wrd-t" onClick={e=>e.stopPropagation()}>
      <div className="modal-head">
        <div style={{minWidth:0}}><h2 id="wrd-t" className="wrd-t">{athlete.name} · {L('Kaldırılan yük','Load lifted')}</h2>
          <div className="wrd-sub">{fd(from)} – {fd(to)} · {L('toplam dış yük × toplam tekrar','total external load × total reps')}</div></div>
        <div className="wrd-tot">{kgs(total)}<small> kg</small></div>
        <button type="button" className="x-btn" onClick={onClose} aria-label={L('Kapat','Close')}>✕</button>
      </div>
      <div className="wrd-b">
        {!days.length&&<div className="wrd-empty">{L('Bu 7 günde girilmiş set yok.','No sets entered in these 7 days.')}</div>}
        {days.map((d,di)=><section key={di} className="wrd-day">
          <div className="wrd-dh"><span>{fd(d.date)}</span><b>{kgs(d.vol)} kg</b></div>
          {d.ex.map((x,xi)=><div key={xi} className="wrd-ex">
            <div className="wrd-n"><span>{x.n}</span>{rxOf(x.pl)&&<em>{rxOf(x.pl)}</em>}</div>
            <div className="wrd-sets">{x.s.map(([k,r],si)=><span key={si}>{k>0?liftFmtKg(k):'BW'}×{r}</span>)}</div>
            <div className="wrd-f">
              {x.raw>0?<>
                <span>Σ kg × {L('tekrar','reps')} = {kgs(x.raw)}</span>
                {x.impl>1&&<span className="m">× 2 {L('alet','implements')}</span>}
                {x.side>1&&<span className="m">× 2 {L('taraf','sides')}</span>}
                <b>= {kgs(x.vol)} kg</b>
              </>:<span>{L('Vücut ağırlığı: hacme girmez','Bodyweight: not counted')}</span>}
            </div>
          </div>)}
        </section>)}
        <p className="wrd-note">{L('Tekrar taraf başına ("8 e/s"), kg alet başına girilir. "× 2 taraf": programda e/s, each, /bacak, her taraf, 8/8 gibi yazımlar. "× 2 alet": DBs, KBs, 2×16, x2, çift dambıl gibi yazımlar. Vücut ağırlığı hacme girmez.',
          'Reps are entered per side ("8 e/s"), kg per implement. "× 2 sides": the programme says e/s, each, /leg, per side, 8/8 and the like. "× 2 implements": DBs, KBs, 2×16, x2 and the like. Bodyweight is not counted.')}</p>
      </div>
    </div>
  </div>,document.body);
}

/* ---- Takvim başlığındaki düğme ---- */
function WeightRoomButton({team,sync,setData}){
  const user=sync&&sync.user,status=sync&&sync.status;
  const cfg=(team&&team.checkin)||{};
  const[busy,setBusy]=useState(false);
  const[msg,setMsg]=useState(null);       // {t:'err'|'info',m,url?}
  useEffect(()=>{if(!msg)return;const t=setTimeout(()=>setMsg(null),msg.t==='err'?9000:6000);return()=>clearTimeout(t);},[msg]);
  const saveCfg=upd=>setData(prev=>({...prev,teams:(prev.teams||[]).map(t=>
    t.id===team.id?{...t,checkin:{...(t.checkin||{}),...upd}}:t)}));
  const go=async()=>{
    if(busy)return;
    setMsg(null);
    /* Sekme TIKLAMA ANINDA açılır: yayım bitince açılan sekmeyi tarayıcı açılır pencere
       sayıp engelliyor. Önce boş açılır, yayım bitince adrese gider. */
    let w=null;
    try{
      w=window.open('','_blank');
      if(w&&w.document){
        w.document.title=L('Ağırlık Salonu','Weight Room');
        w.document.body.style.cssText='margin:0;background:#12171c;color:#8a96a1;font:600 14px system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;letter-spacing:.08em;text-transform:uppercase';
        w.document.body.textContent=L('Hazırlanıyor…','Preparing…');
      }
    }catch(e){}
    setBusy(true);
    try{
      if(!user)throw new Error(L('Önce giriş yap — tablet sayfası koç hesabına bağlanıyor.','Sign in first — the tablet page is tied to the coach account.'));
      if(status!=='synced')throw new Error(L('Veriler buluttan henüz inmedi. Birkaç saniye bekleyip tekrar dene.','Data has not loaded from the cloud yet. Wait a few seconds and try again.'));
      let token=cfg.token||null;
      const upd={wr:true};
      if(!token){
        /* Check-in linki hiç oluşturulmadıysa burada oluşturulur: tabletin kayıtları o
           linkin arkasındaki kayda (koç + takım) göre kabul ediliyor. */
        token=newCheckinToken();
        await publishCheckinLink(user.uid,team,token);
        Object.assign(upd,{token,rev:checkinRev(team),publishedAt:new Date().toISOString()});
      }
      const r=await publishWeightRoom(user.uid,team,token,{dates:[fmt(today)]});
      if(!cfg.wr||upd.token)saveCfg(upd);
      const url=weightRoomUrl(token);
      if(w&&!w.closed)w.location.href=url;
      else if(!window.open(url,'_blank'))setMsg({t:'info',m:L('Tarayıcı yeni sekmeyi engelledi.','The browser blocked the new tab.'),url});
      if(!r.today)setMsg({t:'info',m:L('Bugün takvimde kuvvet (S&C) programı yok — tablet boş kadroyu gösterecek.','There is no strength (S&C) programme on today\'s calendar — the tablet will show an empty board.')});
      /* Pencerenin geri kalanı arkada: tabletteki gün seçicide öteki günler de hazır olsun. */
      publishWeightRoom(user.uid,team,token).catch(e=>console.warn('weight room publish',e));
    }catch(e){
      try{if(w&&!w.closed)w.close();}catch(_){}
      setMsg({t:'err',m:(e&&e.message)||String(e)});
    }finally{setBusy(false);}
  };
  return(<div className="wr-cta">
    <button type="button" className={'wr-btn'+(busy?' busy':'')} onClick={go} disabled={busy}
      title={L('Tek tablet üzerinden set set kilo girişi: o günün kuvvet programı yeni sekmede açılır','Set-by-set load entry on one shared tablet: today\'s strength programme opens in a new tab')}>
      <span className="wr-ic" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 7v10"/><path d="M17.5 7v10"/><path d="M3.5 9.5v5"/><path d="M20.5 9.5v5"/><path d="M6.5 12h11"/></svg>
      </span>
      <span className="wr-tx">{busy?L('Hazırlanıyor…','Preparing…'):L('Ağırlık Salonu Modu','Weight Room Mode')}</span>
      <span className="wr-go" aria-hidden="true">↗</span>
    </button>
    {msg&&<div className={'wr-msg '+msg.t} role="status">{msg.m}
      {msg.url&&<a href={msg.url} target="_blank" rel="noopener">{L('Sekmeyi aç','Open the tab')}</a>}</div>}
  </div>);
}

/* Otomatik yayın: koç modu bir kez açtıysa, takvim (ya da kütüphanedeki görseller)
   değiştikten 5 sn sonra değişen günler yeniden yayımlanır — tablet açıkken de güncellenir. */
function WeightRoomSync({team,sync}){
  const user=sync&&sync.user,status=sync&&sync.status;
  const cfg=(team&&team.checkin)||{};
  const on=!!(cfg.wr&&cfg.token);
  const libV=useLibVersion();
  useEffect(()=>{
    if(!on||!user||status!=='synced')return;
    const t=setTimeout(()=>{publishWeightRoom(user.uid,team,cfg.token).catch(e=>console.warn('weight room publish',e));},5000);
    return()=>clearTimeout(t);
  },[on,user&&user.uid,status,team&&team.id,team&&team.athletes,team&&team.setup,cfg.token,libV]);
  return null;
}
