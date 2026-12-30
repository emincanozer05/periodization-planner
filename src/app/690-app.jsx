function App(){
  useAppLang();   // re-render the whole tree the instant the language changes
  /* Veri React durumunda değil, depoda (445 → createDataStore): setData değişikliği o anda uygular, senkron her
     zaman en güncel hâli okur (sıradaki düzenleme gelen bulut verisiyle silinemez). Veri buluttan yüklenir. */
  const storeRef=useRef(null);
  if(!storeRef.current){storeRef.current=createDataStore(makeDefault());window.__COACHOS_STORE=storeRef.current;}   // araçlar (tools/*-test.js) bununla okur/yazar
  const store=storeRef.current;
  const data=useSyncExternalStore(store.subscribe,store.get);
  const setDataRaw=store.set;
  // Senkron buluttan geleni HER ZAMAN yazar; abonelik kapısı yalnızca ekrandan gelen düzenlemelerde.
  const sync=useCloudSync(data,setDataRaw,store.get);
  const bill=useBilling(sync.user,sync.v2&&sync.v2.ws);
  usePrivacyAck(sync.user);   // aydınlatma metninin hangi sürümü gösterildi (467-account.jsx)
  useJoinInvite(sync);        // ?join=<kulüp>.<davet> (469-team-access.jsx)
  /* Başka birinin kulübünü açan üye: sahibe bağlı özellikler gizlenir (469 → CLUB_MEMBER). */
  const clubMember=!!(sync.v2&&sync.v2.ws&&sync.user&&sync.v2.ws!==sync.user.uid);
  CLUB_MEMBER=clubMember;
  /* Abonelik yoksa (ve config/billing.enforced açıksa) uygulama salt okunur: ekranların
     setData / updateTeam çağrıları hiçbir şey yazmaz. Bayrak kapalıyken access.full hep true. */
  /* İzleyici rolü (Faz 5) de salt okunur: kurallar zaten reddeder, ekran da düzenlemeye izin vermez. */
  /* Taşınmış hesabın eski senkronu devretti, yeni yapı henüz açılmadı (450 → legacyLock): ekranda
     ya varsayılan ya da eski yapıdan kalmış bir hâl var; düzenleme ikisine de yazılamaz. */
  /* Yeni yapı ilk veriyi alana kadar da (v2.loading): o arada yapılan düzenleme gönderilemez ve ilk veriyle silinirdi. */
  /* Sürüm kapısı (447 → sync.outdated): bu sürüm buluttaki en düşük sürümün altında; yenilenene kadar yazmaz. */
  const readOnly=!bill.access.full||!!sync.outdated||(sync.v2&&(sync.v2.role==='viewer'||sync.v2.hold||sync.v2.loading));
  const setData=useCallback(u=>{if(readOnly||!sync.currentScope())return;setDataRaw(u);},[readOnly,sync.scope]);
  const[view,setView]=useState('season');
  const[menuOpen,setMenuOpen]=useState(false);
  /* Bir wellness uyarısına tıklandığında açılacak sporcu. Kadro ekranı bunu görüp
     o sporcuyu doğrudan açıyor; damga (at) aynı sporcuya ikinci kez tıklandığında
     da ekranın yeniden açılmasını sağlıyor. */
  const[athFocus,setAthFocus]=useState(null);
  const[wvFocus,setWvFocus]=useState(null);
  const[selected,setSelected]=useState({year:today.getFullYear(),month:today.getMonth()+1,date:fmt(today)});
  const[dayKey,setDayKey]=useState(fmt(today));
  const team=useMemo(()=>rosterByName(data.teams.find(t=>t.id===data.activeTeamId)||data.teams[0]),[data]);
  registerMonoCfg(team.setup);   // etkin takımın veri tamlığı eşiği (085)
  const periods=useMemo(()=>getPeriods(team.setup),[team.setup]);
  const weeks=useMemo(()=>buildWeeks(team.setup,periods,team.weekOverrides),[team.setup,periods,team.weekOverrides]);
  // Let the program editor auto-add newly-typed exercise names to the shared library.
  useEffect(()=>{registerLibAdd(nm=>setData(prev=>{
    const exs=prev.exercises||[];
    if(exs.some(e=>(e.name||'').trim().toLowerCase()===nm.toLowerCase()))return prev;   // already in library
    return{...prev,exercises:[{id:uid(),name:nm,type:'',subType:'',pattern:'',movePattern:'',contra:[],difficulty:'',muscle:[],videoUrl:'',videoData:'',thumb:'',purpose:''},...exs]};
  }));
  // Editing/clearing a name box: drop the old auto-added stub, add the new value.
  // Only bare stubs (no metadata) are removed, so real library entries are never lost.
  /* A stub is a card that carries NOTHING but its name. The old test listed the fields it knew
     and missed the ones added since — a picture pasted on a program row (`image` / `planImage`),
     the row's tags (`exPattern`) — so renaming or re-picking the exercise on one calendar row
     deleted an uncategorised card together with its picture, and every program showing that
     picture off the library lost it. */
  registerLibReplace((oldNm,newNm)=>setData(prev=>{
    const exs=prev.exercises||[];
    const isStub=e=>Object.keys(e).every(k=>k==='id'||k==='name'||e[k]==null||e[k]===''||e[k]===false||(Array.isArray(e[k])&&!e[k].length));
    const lo=(oldNm||'').trim().toLowerCase();
    const nn=(newNm||'').trim();
    let next=lo?exs.filter(e=>!((e.name||'').trim().toLowerCase()===lo&&isStub(e))):exs;
    if(nn&&!next.some(e=>(e.name||'').trim().toLowerCase()===nn.toLowerCase()))
      next=[{id:uid(),name:nn,type:'',subType:'',pattern:'',movePattern:'',contra:[],difficulty:'',muscle:[],videoUrl:'',videoData:'',thumb:'',purpose:''},...next];
    return next===exs?prev:{...prev,exercises:next};
  }));
  /* Tagging an exercise's pattern / execution on any program writes the pair onto the
     library entry, so writing that exercise into the next program fills both in. A name
     the library has never seen is added carrying the tags, exactly as typing it would. */
  registerLibTags((nm,pattern,plane,dir,force)=>setData(prev=>{
    const exs=prev.exercises||[];
    const lo=nm.trim().toLowerCase();
    const i=exs.findIndex(e=>(e.name||'').trim().toLowerCase()===lo);
    /* A card not yet on a shelf of the movement taxonomy is filed where the row put it — the
       library's Kategori · Tür · Yön are the same boxes. A filed card keeps its shelf when a
       name is merely written under some category; when the coach SETS the category or the type
       on a row (`force`), the card is moved there: that is the exercise's filing from now on,
       and it is what every program writing this exercise takes. */
    const file=cur=>(force||!cur||!MV_KEYS.includes(cur.type))&&MV_KEYS.includes(pattern)
      ?{type:pattern,subType:mvTypes(pattern).includes(plane)?plane:'',dir:mvDirs(pattern).includes(dir)?dir:''}:{};
    if(i<0)return{...prev,exercises:[{id:uid(),name:nm.trim(),type:'',subType:'',pattern:'',movePattern:'',contra:[],difficulty:'',muscle:[],videoUrl:'',videoData:'',thumb:'',purpose:'',exPattern:pattern,exPlane:plane,...file(null)},...exs]};
    const cur=exs[i];
    const f=file(cur);
    const same=f.type?cur.type===f.type&&(cur.subType||'')===f.subType&&(cur.dir||'')===f.dir:true;
    if((cur.exPattern||'')===pattern&&(cur.exPlane||'')===plane&&same)return prev;
    const next=[...exs];next[i]={...cur,exPattern:pattern,exPlane:plane,...f};
    return{...prev,exercises:next};
  }));
  /* Putting a picture on a program row writes it onto the library entry as its picture (the
     one its window shows and the next program that names this exercise fills in by itself). A
     name the library has never seen is added carrying the picture, exactly as typing it would. */
  registerLibImage((nm,url)=>setData(prev=>{
    const exs=prev.exercises||[];
    const lo=nm.trim().toLowerCase();
    const i=exs.findIndex(e=>(e.name||'').trim().toLowerCase()===lo);
    if(i<0){
      if(!url)return prev;
      return{...prev,exercises:[{id:uid(),name:nm.trim(),type:'',subType:'',pattern:'',movePattern:'',contra:[],difficulty:'',muscle:[],videoUrl:'',videoData:'',thumb:'',purpose:'',image:url,planImage:url},...exs]};
    }
    const cur=exs[i];
    if((cur.image||'')===url&&(cur.planImage||'')===url)return prev;
    const next=[...exs];next[i]={...cur,image:url,planImage:url};
    return{...prev,exercises:next};
  }));
  /* A link written on a program row is filed as the exercise's video link when the library
     has none for it; a name the library has never seen is added carrying the link. */
  registerLibLink((nm,url)=>setData(prev=>{
    const exs=prev.exercises||[];
    const lo=nm.trim().toLowerCase();
    const i=exs.findIndex(e=>(e.name||'').trim().toLowerCase()===lo);
    if(i<0)return{...prev,exercises:[{id:uid(),name:nm.trim(),type:'',subType:'',pattern:'',movePattern:'',contra:[],difficulty:'',muscle:[],videoUrl:url,videoData:'',thumb:'',purpose:''},...exs]};
    const cur=exs[i];
    if(cur.videoUrl||cur.videoData)return prev;
    const next=[...exs];next[i]={...cur,videoUrl:url};
    return{...prev,exercises:next};
  }));
  return()=>{registerLibAdd(null);registerLibReplace(null);registerLibTags(null);registerLibImage(null);registerLibLink(null);};},[setData]);
  // The AI connection the description translator uses (see descTranslate).
  DESC_AI_CFG=(data&&data.ai)||null;
  // Keep the exercise editor's picker in sync with the library (names + categories), and
  // carry each entry's program image and video link along: picking the exercise while
  // writing a program copies both onto the row, so the coach never hunts for the image
  // again. An entry that carries no picture of its own still hands one over — the video's
  // auto-derived YouTube/Vimeo thumbnail stands in.
  useEffect(()=>{
    const seen=new Set();const items=[];
    for(const e of (data.exercises||[])){
      if(exLib(e)==='ball')continue;   // court drills have their own picker, below
      const nm=(e.name||'').trim();if(!nm)continue;
      const k=nm.toLowerCase();if(seen.has(k))continue;seen.add(k);
      /* `subType` rides along on its own as well as inside `sub`: the picker shows
         `sub` as a caption, while the load distribution reads the type/sub-type pair
         to work out what an untagged session row trains and how. */
      items.push({name:nm,type:e.type||'',subType:e.subType||'',action:e.action||'',sub:[e.subType,e.action,e.pattern].filter(Boolean),
        /* The picture the library card carries (the one set in the exercise's own window, or
           the one put on a program row — both are written to it) first; the video's
           auto-thumbnail stands in when the exercise has never carried one. */
        image:exPicture(e)||videoThumb(e.videoData||e.videoUrl)||'',   // the picture on the library card (exPicture) → video's own thumbnail
        pic:exPicture(e),   // the card's own picture only — '' when `image` above is the video's thumbnail
        link:safeURL(e.videoUrl),
        /* The pattern / execution pair the entry was last tagged with, on either program
           screen or on the library card itself — picking the exercise carries it over. */
        exPattern:e.exPattern||'',exPlane:e.exPlane||'',dir:e.dir||'',
        /* Kaldırılan yükün çarpanları (675 → liftMultFor): '' = programdaki yazıdan. */
        liftSide:e.liftSide||'',liftImpl:e.liftImpl||'',
        /* Pliometrik temas hesabı (677): hareket düzlemi ve tekrar başına iniş teması. */
        mPlane:e.mPlane||'',plyoContacts:e.plyoContacts||'',
        desc:(e.purpose||'').trim()});
    }
    setLibItems(items);
  },[data.exercises]);
  /* The ball-practice half of the library, mirrored the same way — a drill written on a
     session pulls its diagram, its clip and its coaching notes back off the shelf by
     name, exactly as an exercise pulls its picture and its tags. */
  useEffect(()=>{
    const seen=new Set();const items=[];
    for(const e of (data.exercises||[])){
      if(exLib(e)!=='ball')continue;
      const nm=(e.name||'').trim();if(!nm)continue;
      const k=nm.toLowerCase();if(seen.has(k))continue;seen.add(k);
      items.push({name:nm,type:e.type||'',subType:e.subType||'',court:e.court||null,
        videoUrl:e.videoUrl||'',videoData:e.videoData||'',players:e.players||'',
        purpose:(e.purpose||'').trim()});
    }
    setBallLibItems(items);
  },[data.exercises]);
  /* Filing a drill from a session: the diagram and the clip go onto the shelf under the
     drill's name. A drill already on the shelf is UPDATED rather than duplicated — a coach
     redrawing a drill mid-session means the drill has changed, not that there are now two
     of it — but only with what the session actually carries, so a redraw with no clip
     attached never wipes the clip the library already had. */
  useEffect(()=>{registerBallSave(d=>setData(prev=>{
    const exs=prev.exercises||[];
    const lo=(d.name||'').trim().toLowerCase();
    const i=exs.findIndex(e=>exLib(e)==='ball'&&(e.name||'').trim().toLowerCase()===lo);
    if(i<0)return{...prev,exercises:[{id:uid(),name:d.name,lib:'ball',type:'',subType:'',movePattern:'',contra:[],muscle:[],
      thumb:'',court:d.court||null,videoUrl:d.videoUrl||'',videoData:d.videoData||'',players:d.players||'',purpose:d.purpose||''},...exs]};
    const cur=exs[i],next=[...exs];
    next[i]={...cur,
      court:sceneIsEmpty(d.court)?cur.court:d.court,
      videoUrl:d.videoUrl||cur.videoUrl||'',videoData:d.videoData||cur.videoData||'',
      players:d.players||cur.players||'',purpose:d.purpose||cur.purpose||''};
    return{...prev,exercises:next};
  }));
  return()=>registerBallSave(null);},[setData]);
  /* The program bank reads every team's athletes (a programme written for one can be pasted for
     another) and writes through the latest state, like updateTeam does. */
  /* A write that changes nothing (an empty patch) hands the state back as it was: a new state
     object would set the cloud sync writing — serialising the whole state — for nothing. */
  /* The Programs tab's programmes and templates are offered by the same picker, beside each
     athlete's own saved programmes. */
  useEffect(()=>{registerProgramLib(data.templates);},[data.templates]);
  useEffect(()=>{registerProgramBank(data.teams,(athId,fn)=>setData(prev=>{
    let hit=false;
    const teams=prev.teams.map(t=>{
      if(!(t.athletes||[]).some(a=>a.id===athId))return t;
      let own=false;
      const athletes=t.athletes.map(a=>{if(a.id!==athId)return a;
        const p=fn(a);if(!p||!Object.keys(p).length)return a;own=hit=true;return{...a,...p};});
      return own?{...t,athletes}:t;
    });
    return hit?{...prev,teams}:prev;
  }));},[data.teams,setData]);
  // Brand every printout / shared PDF with the active team's logo.
  useEffect(()=>{registerTeamLogo((team&&team.setup&&team.setup.logo)||'');
    registerClubName((team&&team.setup&&(team.setup.clubName||team.setup.teamName))||'');},[team]);
  /* Müsabaka penceresinin önerileri (lig, salon, rakip): bütün takımların fikstüründen (235). */
  useEffect(()=>{registerMatchMemory(data.teams);},[data.teams]);
  /* Competition Dates, written from the calendar. This sits at the top of the app rather
     than on the Season screen so a match ticked on Tuesday is already in the season's
     fixture list on Wednesday — without the coach having opened Season at all. It writes
     only when the list actually changes, so it cannot loop. */
  useEffect(()=>{
    if(!team||!team.setup)return;
    const cur=team.setup.competitions||[];
    /* Both directions in one pass: what the fixture knows fills the match window's blanks
       first, then the fixture follows the calendar. */
    const days=backfillMatchesFromComps(team.days,cur);
    const next=syncCompetitions(cur,days,team.setup.compHidden);
    const compSame=JSON.stringify(next)===JSON.stringify(cur);
    if(compSame&&days===team.days)return;
    setData(prev=>({...prev,teams:(prev.teams||[]).map(t=>t.id!==team.id?t
      :{...t,...(days!==team.days?{days}:{}),setup:{...t.setup,competitions:next}})}));
  },[team&&team.id,team&&team.days,team&&team.setup&&team.setup.competitions,team&&team.setup&&team.setup.compHidden]);
  /* The completions offered on every ball-practice row. Built once per library change
     rather than on every render: it was being filtered and rebuilt on each edit, and the
     shelf holds hundreds of drills. */
  const ballNameOptions=useMemo(()=>(data.exercises||[])
    .filter(e=>exLib(e)==='ball'&&(e.name||'').trim())
    .map(e=><option key={e.id} value={e.name}/>),[data.exercises]);
  /* Uyarı → Wellness ekranında o sporcunun ayrıntısı. Uyarı başka bir takımınsa önce o takıma
     geçiliyor: bildirime tıklayan koç hangi kadroya baktığını düşünmek zorunda
     kalmasın. */
  const openAlert=a=>{
    if(!a||!a.athleteId)return;
    if(a.teamId&&a.teamId!==data.activeTeamId&&data.teams.some(t=>t.id===a.teamId))
      setData(prev=>withTeam(prev,a.teamId));
    setWvFocus({athleteId:a.athleteId,at:Date.now()});
    setView('wellness');
  };
  /* Bildirime tıklanınca gelinen adres: index.html#alert=<id>.
     Bir kez çalışıyor ve adres çubuğunu temizliyor — yoksa sayfa her
     yenilendiğinde koç aynı sporcunun ekranına geri düşerdi. Bulut yüklemesi
     bitmeden çalışmıyor, çünkü takım listesi o ana kadar boş.

     BU HOOK'LAR AŞAĞIDAKİ KOŞULLU RETURN'LERDEN ÖNCE DURMAK ZORUNDA. Aşağıda
     dururken uygulama hiç açılmıyordu: ilk çizimde oturum daha yükleniyor,
     App erken dönüyor ve bu iki hook hiç çağrılmıyor; oturum gelince ikinci
     çizimde çağrılıyorlar ve React "önceki çizimden daha fazla hook" (#310)
     deyip ağacı komple düşürüyor — ekran bembeyaz kalıyor. */
  const alertRouted=useRef(false);
  useEffect(()=>{
    if(alertRouted.current||sync.status!=='synced'||!sync.user)return;
    const m=/[#&]alert=([^&]*)/.exec(location.hash||'');
    if(!m)return;
    alertRouted.current=true;
    const id=decodeURIComponent(m[1]||'');
    try{history.replaceState(null,'',location.pathname+location.search);}catch(e){}
    const fb=FB();
    if(!fb||!id)return;
    fb.firestore().collection(ALERTS_COL).doc(id).get()
      .then(d=>{if(d.exists)openAlert(d.data());})
      .catch(e=>console.warn('alert deep link',e));
  },[sync.status,sync.user]);
  // All hooks must be called before any conditional return
  if(sync.authLoading)return<LoadingScreen/>;
  if(!sync.user)return<LoginPage sync={sync}/>;
  /* Applied to the LATEST state, not to the `data` this render closed over: a press that
     updates two parts of the team in one tick (the review, then the athletes' calendars)
     used to lose the first update to the second. */
  /* `upd` may be a function of the team as it is at the moment the change is applied. An
     edit that lands late — a photo once its upload finishes, a PDF once it has been read —
     must be built from THAT team, not the one on screen when it started: built from the
     old one, it put back whatever had changed in between, which is how one photo wiped
     out the one uploaded just before it. */
  const updateTeam=(id,upd)=>setData(d=>({...d,teams:d.teams.map(t=>t.id===id?{...t,...(typeof upd==='function'?upd(t):upd)}:t)}));
  /* Bir seans başka güne taşınınca Bireyselleştirme kaydı da onunla gider (090, moveIndivStore). */
  const saveIndiv=fn=>updateTeam(team.id,t=>{const indiv=fn(t.indiv);return indiv===t.indiv?{}:{indiv};});
  const goDayView=k=>{setDayKey(k);setView('program');};

  const exCount=(data.exercises||[]).length;
  const NAV_GROUPS=[
    {label:L('Çalışma Alanı','Workspace'),items:[
      {id:'season',label:L('Sezon','Season'),icon:NAV_ICONS.season},
      {id:'calendar',label:L('Takvim','Calendar'),icon:NAV_ICONS.calendar},
      {id:'athletes',label:L('Kadro','Roster'),icon:NAV_ICONS.athletes,count:(team.athletes||[]).length},
      {id:'evaluation',label:L('Test ve Değerlendirme','Testing & Assessment'),icon:NAV_ICONS.evaluation},
      {id:'reports',label:L('Yük Takibi','Load Monitoring'),icon:NAV_ICONS.reports},
      {id:'wellness',label:'Wellness',icon:NAV_ICONS.wellness},
      {id:'exercises',label:L('Egzersiz Kütüphanesi','Exercise Library'),icon:NAV_ICONS.exercises,count:exCount||null},
      {id:'individual',label:L('Bireyselleştirme','Individualization'),icon:NAV_ICONS.individual},
      {id:'programs',label:L('Programlar','Programs'),icon:NAV_ICONS.programs,count:(data.templates||[]).length||null},
      ...(clubMember?[]:[{id:'checkin',label:L('Check-in Formları','Check-in Forms'),icon:NAV_ICONS.checkin}]),
    ]},
    /* Tryouts is deliberately its own group rather than another Workspace row: every
       other tab on this sidebar is a view of the team in the picker above, and this one
       is not — it holds every candidate the club has ever looked at, of any age, whoever
       is selected. Its own heading is what says so without a sentence of explanation. */
    {label:L('Kulüp','Club'),items:[
      {id:'allcal',label:L('Ortak Takvim','Shared Calendar'),icon:NAV_ICONS.allcal,count:(data.teams||[]).length>1?(data.teams||[]).length:null},
      {id:'tryouts',label:L('Seçmeler','Tryouts'),icon:NAV_ICONS.tryouts,count:(data.tryouts||[]).length||null},
    ]},
    {label:L('Hesap','Account'),items:[
      {id:'setup',label:L('Ayarlar','Settings'),icon:NAV_ICONS.setup},
      {id:'backup',label:L('Yedekleme','Backup'),icon:NAV_ICONS.backup},
    ]},
  ];

  /* The team picker, drawn twice: in the desktop top bar and in the phone drawer. Only one
     of the two is ever visible (CSS switches them at 1024px). */
  const teamSel=(<div className="bt-row team-sel">
          <span className="bt-label">{L('Takım','Team')}</span>
          {/* The crest, immediately left of the name it belongs to. A native select cannot
              carry a picture, so it rides beside the box — which is enough: a coach working
              across two squads recognises the badge before they have read the word. */}
          {hasMedia(team.setup&&team.setup.logo)&&
            <img className="bt-teamlogo" src={mediaSrc(team.setup.logo)} alt=""/>}
          {/* Seçili takım cihaza ait (buluta gitmez): salt okunur modda da değiştirilebilir. */}
          <select value={data.activeTeamId} onChange={e=>setDataRaw(withTeam(data,e.target.value))}
            aria-label={L('Takım','Team')}>
            {data.teams.map(t=><option key={t.id} value={t.id}>{t.setup.teamName}</option>)}
          </select>
        </div>);
  const clubName=String(team.setup.clubName||'').trim();

  return(<div className={"app"+(menuOpen?' menu-open':'')}>
    {/* Desktop top bar: brand, the squad being looked at, sync state, language, account.
        On phones the same things live in the drawer instead (see .brand-team below). */}
    <div className="topbar">
      <img className="tb-logo" src="logo-wordmark.png" alt="Atletron"/>
      <div className="tb-team brand-team">
        {clubName&&<span className="tb-club">{clubName}</span>}
        {teamSel}
      </div>
      <div className="tb-right">
        <div className="tb-sync brand-team"><CloudBar sync={sync} onOpen={()=>{}}/></div>
        <LanguageSelector inline/>
      </div>
    </div>
    <div className="mscrim" onClick={()=>setMenuOpen(false)}/>
    <aside className="sidebar">
      <button className="mclose" onClick={()=>setMenuOpen(false)} aria-label={L('Kapat','Close')}>✕</button>
      <div className="brand"><img className="brand-logo" src="logo.png" alt="Atletron"/></div>
      <div className="brand-team">
        {/* The club the squad below belongs to. Only drawn when the Setup tab has been
            given one — a club that has not named itself should not push the team picker
            down the sidebar for an empty line. */}
        {clubName&&<div className="bt-club">{clubName}</div>}
        {teamSel}
        <div className="bt-row" style={{width:'100%'}}><CloudBar sync={sync} onOpen={()=>{}}/></div>
      </div>
      <LanguageSelector inline/>
      <nav>
        {NAV_GROUPS.map(g=><div key={g.label} className="nav-group">
          <div className="nav-glabel">{g.label}</div>
          {g.items.map(it=><button key={it.id} className={`nav-item${view===it.id?' active':''}`} onClick={()=>{setView(it.id);setMenuOpen(false);}}>
            <span className="ni-ic">{it.icon}</span>
            <span className="ni-lbl">{it.label}</span>
            {it.count!=null&&<span className="ni-count">{it.count}</span>}
          </button>)}
        </div>)}
      </nav>
      {/* The signed-in account, pinned to the foot of the menu: who is working here and
          the one way out. */}
      <ClubSwitcher sync={sync}/>
      {sync.user&&(()=>{const u=sync.user,nm=String(u.displayName||'').trim(),em=String(u.email||'').trim();
        const label=nm||em.split('@')[0]||L('Hesap','Account');
        return<div className="sb-account">
          <span className="sba-av" aria-hidden="true">{label.slice(0,1).toUpperCase()}</span>
          <div className="sba-id"><div className="sba-n" title={label}>{label}</div>{em&&<div className="sba-e" title={em}>{em}</div>}</div>
          <button className="sba-out" onClick={()=>sync.signOut()} title={L('Çıkış Yap','Sign Out')}>
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5"/><path d="M21 12H9"/></svg>
            <span>{L('Çıkış','Sign out')}</span></button>
        </div>;})()}
    </aside>
    <div className="content">
    <div className="mtopbar">
      <button className="mham" onClick={()=>setMenuOpen(true)} aria-label={L('Menü','Menu')}>☰</button>
      <img className="mtb-logo" src="logo-wordmark.png" alt="Atletron"/>
      <span className="mtb-team">{team.setup.teamName}</span>
    </div>
    {/* The remount key carries the team so a tab redraws when the squad changes — except
        Tryouts, which is not a view of any squad and would only lose its selected
        candidate and filters to a team switch it has nothing to do with. */}
    <main key={view+(view==='tryouts'||view==='allcal'?'':team.id)}>
      <BillingBanner bill={bill}/>
      {view==='setup'&&<Setup team={team} updateTeam={updateTeam} data={data} setData={setData} sync={sync}/>}
      {view==='season'&&<SeasonPlan team={team} updateTeam={updateTeam} periods={periods} weeks={weeks}/>}
      {view==='calendar'&&<><PageHero title={L('Takvim','Calendar')}
        sub={L(`Sezonun günleri · ${team.setup.teamName}`,`The season, day by day · ${team.setup.teamName}`)}
        stats={[{v:Object.values(team.days||{}).filter(d=>(d&&d.sessions||[]).length).length,l:L('Planlanan gün','Days planned')},
                {v:Object.values(team.days||{}).reduce((n,d)=>n+((d&&d.sessions||[]).length),0),l:L('Seans','Sessions')},
                {v:(team.athletes||[]).length,l:L('Sporcu','Athletes')}]}/>
        <CalendarView days={team.days} selected={selected} setSelected={setSelected} goDayView={goDayView} weeks={weeks}
        setup={team.setup} labelOwner={team.setup.teamName} athletes={team.athletes||[]} staff={team.staff||[]} exercises={data.exercises||[]}
        saveDays={d=>setData(prev=>({...prev,teams:prev.teams.map(t=>t.id===team.id?{...t,days:d}:t)}))}
        saveAthletes={a=>setData(prev=>({...prev,teams:prev.teams.map(t=>t.id===team.id?{...t,athletes:a}:t)}))}
        saveIndiv={saveIndiv}
        headLeft={!clubMember?<WeightRoomButton team={team} sync={sync} setData={setData}/>:null}/>
        <TeamInsights days={team.days} athletes={team.athletes||[]} refDate={selected.date} setup={team.setup}/></>}
      {view==='program'&&<Planner days={team.days} setup={team.setup} dateKey={dayKey} setDateKey={setDayKey} labelOwner={team.setup.teamName}
        athletes={team.athletes||[]} asTeam={team}
        saveDays={d=>setData(prev=>({...prev,teams:prev.teams.map(t=>t.id===team.id?{...t,days:d}:t)}))}
        saveAthletes={a=>setData(prev=>({...prev,teams:prev.teams.map(t=>t.id===team.id?{...t,athletes:a}:t)}))}
        saveIndiv={saveIndiv}/>}
      {view==='athletes'&&<Athletes sprintWs={sync.v2?.ws||sync.user?.uid} team={team} updateTeam={updateTeam} weeks={weeks} ai={data.ai} exercises={data.exercises||[]} customTests={data.customTests||[]} focus={athFocus}/>}
      {view==='evaluation'&&<EvaluationView team={team} updateTeam={updateTeam} data={data} setData={setData}/>}
      {view==='exercises'&&<ExercisesView data={data} setData={setData}/>}
      {view==='individual'&&<IndividualizationView data={data} team={team} updateTeam={updateTeam} weeks={weeks}/>}
      {view==='programs'&&<ProgramsView data={data} setData={setData} team={team} updateTeam={updateTeam}/>}
      {/* Sakatlık Sürveyansı Yük Takibi'nden kalktı; sporcunun kendi sayfasında duruyor. */}
      {view==='reports'&&<TeamReports team={team} weeks={weeks} selected={selected} setSelected={setSelected} updateTeam={readOnly?null:updateTeam}/>}
      {view==='wellness'&&<WellnessView key={team.id} team={team} updateTeam={updateTeam} focus={wvFocus}/>}
      {view==='checkin'&&<CheckinPanel key={team.id} data={data} setData={setData} team={team} sync={sync}/>}
      {/* No `team` prop and no `key` off the team: the pool is the same list whichever
          squad is selected, so switching teams must not remount or refilter it. */}
      {view==='allcal'&&<AllTeamsCalendar teams={data.teams} activeTeamId={data.activeTeamId}
        openDay={(tid,k)=>{if(tid!==data.activeTeamId)setData(prev=>withTeam(prev,tid));setDayKey(k);setView('program');}}/>}
      {view==='tryouts'&&<TryoutsView data={data} setData={setData} teams={data.teams} activeTeamId={data.activeTeamId}/>}
      {view==='backup'&&<Backup data={data} setData={setData} sync={sync}/>}
    </main>
    </div>
    {/* Every drill the coach has filed, offered as completions on any ball-practice row.
        One list for the whole app, so no two blocks can claim the same id. */}
    <datalist id="bp-lib-names">{ballNameOptions}</datalist>
    {/* S&C Asistanı (685): kapalıysa yalnızca hesabın ayarını dinler, hiçbir şey çizmez. */}
    <AssistantRoot sync={sync} data={data} team={team} view={view} dayKey={dayKey} calDate={selected.date} openDay={goDayView}
      edit={readOnly?null:updateTeam} visit={(athleteId,tab,date)=>{setAthFocus({athleteId,tab,date,at:Date.now()});setView('athletes');asSet({open:false});}}/>
    {/* Aynı sebeple burada: sporcuların check-in gönderimleri, koç hangi ekranda olursa
        olsun dinlenir ve günlüğe işlenir. */}
    {!clubMember&&<CheckinInbox sync={sync} setData={setData}/>}
    {/* Antrenman günlüğü (lift.html): sporcunun kg/tekrar girişleri dinlenir; açıksa takvimdeki
        programlar sporcuya otomatik yayımlanır. */}
    {!clubMember&&<LiftInbox sync={sync} setData={setData}/>}
    {!clubMember&&<LiftSync team={team} sync={sync}/>}
    {/* Ağırlık Salonu Modu (676): koç modu bir kez açtıysa tabletteki program takvimle güncel kalır. */}
    {!clubMember&&<WeightRoomSync team={team} sync={sync}/>}
    {/* Aynı sebeple burada: sunucunun uyarıyı kime göndereceğini bildiği kadro
        özeti, koç hangi ekranda olursa olsun — ve HANGİ TAKIMA bakıyor olursa
        olsun — güncel tutulur. */}
    {!clubMember&&<AlertRosterSync teams={data.teams} sync={sync}/>}
    {/* Cihaz kaydının tazeliği, uygulama açıkken gelen bildirim ve bildirime
        tıklayınca açılacak ekran — üçü de ekrandan bağımsız. */}
    {!clubMember&&<PushBridge sync={sync} openAlert={openAlert}/>}
  </div>);
}
