/* getData (isteğe bağlı): verinin deposundan en güncel hâli veren işlev (445 → createDataStore, 690). Verilirse
   senkronun okuduğu hâl (dataRef.current) çizimi beklemeden her zaman deponun son hâlidir: bir bulut olayı, ekranın
   henüz çizilmemiş düzenlemesini eski hâlle birleştirip silemez. Verilmezse eskisi gibi son çizimin verisi. */
function useCloudSync(data,setData,getData){
  const[user,setUser]=useState(null);
  const[authLoading,setAuthLoading]=useState(true);
  const[status,setStatus]=useState('offline');   // offline | syncing | synced | error
  const[syncErr,setSyncErr]=useState('');
  const[syncNote,setSyncNote]=useState('');   // hata değil ama kullanıcının bilmesi gereken kurtarma notu
  const[subTick,setSubTick]=useState(0);     // artırılınca dinleyici yeniden kurulur (gözcü kullanır)
  const[authErr,setAuthErr]=useState('');
  const dataRefBox=useRef(null);
  if(!dataRefBox.current)dataRefBox.current=getData?{get current(){return getData();},set current(v){/* depo setData ile güncellenir */}}:{current:data};
  const dataRef=dataRefBox.current;
  if(!getData)dataRef.current=data;
  const userRef=useRef(null); userRef.current=user;
  const prevUid=useRef(null);           // hesap değişimini saptamak için (bellek-içi)
  const ready=useRef(false);            // ilk bulut yanıtı alındı mı
  const lastSynced=useRef(null);        // bulutla eşit son içerik (JSON) — gereksiz yazım/yankı önler
  /* BİRLEŞTİRME TABANI: iki cihazın da ortak atası olduğu BİLİNEN son hâl. Kendi yazımımız
     bunu ilerletmez — ancak bulut o yazımı geri gösterdiğinde ilerler. Aksi hâlde şu yarış
     veriyi yutuyordu: iki cihaz da aynı tabandan yazar, geç kalan yazım kazanır, erken yazan
     cihaz kendi değişikliğini "bulutla eşitim" sanıp gelen hâli olduğu gibi kabul ederdi. */
  const ancestor=useRef(null);
  /* Son anlık görüntü SUNUCUDAN mı geldi? Bağlantı varken başka cihazın yazımı milisaniyeler
     içinde buraya düşer, dolayısıyla ekrandaki hâl daima güncel bir tabandan türer. Bağlantı
     kesikken böyle bir güvence yok: dönüşte yazımımız, aradaki yazımları hiç görmeden buluta
     gidip onları silebilir. O yüzden bağlantısız geçen bir aradan sonraki İLK yazımdan önce
     sunucu bir kez okunur ve gerekiyorsa birleştirilir. */
  const fromServer=useRef(false);
  // Ön-okuma için kullanılan fromServer sekme gizlenince de sıfırlanır.
  // Göstergeyi yalnızca sunucu cevabı veya onaylanmış yazım yeşile çevirebilir.
  const confirmed=useRef(false);
  const showConfirmed=()=>{
    if(currentScope()&&!offRef.current)setStatus(confirmed.current&&writeAcked.current&&!fromPending.current?'synced':'syncing');
  };
  const prevN=useRef(0);                // önceki parça sayısı (fazlalıkları silmek için)
  const timer=useRef(null);
  const lastRev=useRef(0);              // yazdığımız son rev (rev'in geri gitmemesi için)
  const chunkIds=useRef([]);            // canlı anlık görüntüdeki parça dokümanları [{id,rev}] — bedelsiz temizlik için
  const docCache=useRef(new Map());     // docId → veri; dinleyicide yalnızca DEĞİŞEN dokümanlar çözülsün diye
  const idsJson=useRef([]);             // son iki {key,json}: manifest id listesi → karşılığı olan dizgi
  const myRevs=useRef(new Set());       // bu cihazın yazdığı rev'ler — kendi çöpümüzü bekletmeden toplamak için
  const settle=useRef(null);            // tutarsız ara durumu bekleme sayacı (hemen hata basma)
  const healing=useRef(false);          // kurtarma turu uçuşta mı
  const dirty=useRef(false);            // yerelde buluta yazılmamış değişiklik var mı → yeşil ancak bu false iken yanar
  const lastApplied=useRef(null);       // buluttan gelip ekrana uygulanan son durum nesnesi (boşuna yazım turu açmasın)
  const writing=useRef(false);          // writeNow uçuşta mı (eşzamanlı yazımların birbirini ezmesini önler)
  const writeStarted=useRef(0);         // uçuştaki yazım ne zaman başladı (takılanı bırakabilmek için)
  const writeGen=useRef(0);             // yazım turu sıra no: bırakılan bir tur geri dönerse hiçbir şeye dokunamaz
  const preRead=useRef(false);          // yazım öncesi sunucu okuması sürüyor (kapanışta bırakılabilir)
  const sawServer=useRef(false);        // bu oturumda SUNUCUDAN hiç anlık görüntü geldi mi (teşhisin ana ayracı)
  const snapCount=useRef(0);            // dinleyici kaç kez uyandı (bir kez = kilitlenmiş demektir)
  const lastDocs=useRef(0);             // son görüntüdeki doküman sayısı
  const pendSince=useRef(0);            // güncel veriyi etkileyen yazım ne zamandır bekliyor
  const pendTimer=useRef(null);         // o hâlden çıkış denemesi (dinleyici bir daha uyanmayabilir)
  const fromPending=useRef(false);      // bu tur bekleyen yazım taşıyan bir görüntüden açıldı → yeşil yakma
  const queued=useRef(false);           // uçuş sırasında yeni yazım istendi mi
  const writeAcked=useRef(true);        // son yazımı sunucu ONAYLADI mı (yoksa yerel kuyrukta yolda)
  const lastServerAt=useRef(0);         // sunucudan en son ne zaman yanıt geldi (taşıma sağlığı)
  const startedAt=useRef(0);            // dinleyici ne zaman kuruldu (ilk bağlanma penceresi)
  const resub=useRef(null);             // yeniden abone olma isteği (supervisor okur)
  const subFresh=useRef(null);          // dinleyici en son hangi uid için SIFIRDAN kuruldu
  const lastEditAt=useRef(0);           // bu cihazda en son ne zaman düzenleme yapıldı (yerel saat)
  const skew=useRef(null);              // sunucu saati − cihaz saati (ms); ölçülene kadar null
  /* HANGİ BULUT HÂLİNİN ÜSTÜNE YAZIYORUZ? Ekrandaki hâlin dayandığı manifestin rev'i. Her yazım
     bunu manifeste `base` olarak koyar. İki şeye yarar:
       • Firestore kuralı, `base`'i buluttaki rev'i tutmayan manifest yazımını REDDEDER: başka
         bir cihazın arada yazdığı hâli görmeden üstüne yazmak artık mümkün değil. Reddedilen
         cihaz buluttakini okur, kendi düzenlemesiyle birleştirir ve öyle yazar.
       • Kural henüz yayınlanmamışsa (ya da eski bir sürüm yazdıysa) alan tarafta yakalanır:
         gelen manifestin `base`'i bu cihazın bildiği hâlden ESKİYSE o yazım bu cihazdaki son
         değişiklikleri görmemiştir (bkz. applyRemote, "kör yazım"). */
  const curRev=useRef(null);
  /* rev → JSON: son görülen bulut hâlleri. Kör bir yazım geldiğinde doğru üç yönlü birleştirme
     için ORTAK ATA lazım: yazanın dayandığı hâl. O hâl burada duruyorsa birleştirme kesin olur. */
  const hist=useRef(new Map());
  const HIST_CHARS=12*1024*1024, HIST_MAX=16;
  /* rev → o manifestin parça listesi (hash, sırayla); hepsinin bulutta DURDUĞU biliniyor. Yeni yazım yalnızca bunları "zaten bulutta" sayar:
     üstüne kurulduğu manifestin parçaları silinemez (kural + gcOldChunks). Kimsenin göstermediği bir parça ise bulutta
     görünse bile o an başka bir cihaz tarafından toplanıyor olabilir; içeriği yeniden gönderilir. */
  const refIds=useRef(new Map());
  const refPut=(rev,ids)=>{
    if(typeof rev!=='number'||!Array.isArray(ids))return;
    const m=refIds.current;m.delete(rev);m.set(rev,ids);
    while(m.size>4)m.delete(m.keys().next().value);
  };
  /* Bu oturumda buluttan silindiği görülen parçaların içeriği (hash → c). Güncel manifest birini hâlâ gösteriyorsa
     aynısı buradan geri konur (bkz. dinleyici, healGaps). */
  const gone=useRef(new Map());
  const gonePut=v=>{
    if(!v||typeof v.c!=='string'||typeof v.h!=='string')return;
    const m=gone.current;m.delete(v.h);m.set(v.h,v.c);
    while(m.size>120)m.delete(m.keys().next().value);
  };
  const oldQueue=useRef(0);            // önceki oturumdan kuyrukta kalmış KENDİ kaydımızın rev'i (sunucu henüz kabul etmedi)
  const missing=useRef(null);          // {n,of}: okunamayan manifestin eksik parça sayısı (teşhis)
  const healTried=useRef({key:'',at:0});   // yedeklerle de tamamlanamayan kayıt: aynı yedekler her denemede yeniden indirilmesin
  const[healNeed,setHealNeed]=useState(false);   // bulut kendiliğinden onarılamadı: koç bir yedek seçmeli
  const[healInfo,setHealInfo]=useState(null);    // seçim ekranı için: {missing,of,best:{label,loss,...},local:{...}}
  const healBest=useRef(null);                   // buluttaki sağlam parçalar + en yakın yedek (kayıp büyük olduğu için kendiliğinden yazılmadı)
  const healSv=useRef(null);                     // okunamayan kaydın son okunan hâli (kurtarma dosyası)
  const healClear=()=>{setHealNeed(false);setHealInfo(null);healBest.current=null;healSv.current=null;};
  const histPut=(rev,json)=>{
    if(typeof rev!=='number'||typeof json!=='string')return;
    const h=hist.current;h.delete(rev);h.set(rev,json);
    let total=0;h.forEach(v=>{total+=v.length;});
    for(const k of Array.from(h.keys())){
      if(h.size<=2||(h.size<=HIST_MAX&&total<=HIST_CHARS))break;
      total-=h.get(k).length;h.delete(k);
    }
  };
  /* ═══════════════════════════════════════════════════════════════════════
     KENDİLİĞİNDEN YAZIM SİGORTASI — bir döngü sekmeyi çökertmesin.

     Kimi özellikler veriyi koç dokunmadan da günceller (faz bankası, takvime yazılan
     bireysel program, sRPE, maç listesi…). Bunlardan biri bir gün kendi yazdığına ya da öbür
     cihazın yazdığına karşılık yeniden yazarsa durum hiç durmadan değişir; her değişiklik
     bütün durumu serileştirip buluta gönderir ve sekme sonunda "Out of Memory" ile çöker
     (bkz. faz bankası, #701). Hangi özelliğin bunu yapacağını önceden bilemeyiz; bilebileceğimiz
     şey belirtisi: koç hiçbir şeye dokunmadığı hâlde dakikada onlarca kayıt.

     O belirti görülünce yazımlar AUTO_GAP_MS'de bire iner. Veri kaybolmaz — giden her yazım
     o anki son hâldir — yalnızca bulut daha seyrek güncellenir. Koçun kendi düzenlemesi
     (dokunuştan sonraki AUTO_QUIET_MS içinde) her zaman beklemeden gider. Hangi yolun
     değiştiği günlüğe yazılır, göstergenin altında bir uyarı çıkar. Değişiklikler kesilince
     sigorta kendiliğinden kapanır. */
  const AUTO_QUIET_MS=3000, AUTO_WIN_MS=60000, AUTO_MAX=12, AUTO_GAP_MS=30000;
  const userActAt=useRef(0);            // koçun son dokunuşu / tuşu
  const prevSeen=useRef(null);          // yazım efektinin bir önceki turda gördüğü hâl
  const autoRun=useRef({t:[],trip:0,lastWrite:0,logged:0});
  const[syncWarn,setSyncWarn]=useState('');
  /* Kayıt bazlı senkron (455-store-v2.jsx). Hesap yeni yapıya taşınmışsa veri oradan dinlenir ve
     yazılır; aşağıdaki eski dinleyici, yazıcı, boşaltma ve gözcü durur. Taşınmamış hesapta v2On false. */
  const outdated=useSyncConfig(user);   // senkron bayrakları + uzaktan kapatma anahtarı + sürüm kapısı (447)
  const outdatedRef=useRef(false);outdatedRef.current=outdated;
  useEffect(()=>{if(outdated)slog('sürüm kapısı: bu sürüm eski, yazım durdu','istemci='+SYNC_CLIENT);},[outdated]);
  /* Yeni yapının bağlantı bekçisine (455, 468 → smGuard) verilen araçlar; aşağıda, tanımlandıkları yerde doldurulur. */
  const v2Net=useRef({});
  const v2=useStoreV2({user,data,dataRef,setData,setStatus,setSyncErr,setSyncNote,ready,outdated,net:v2Net});
  const v2On=v2.active;
  const v2Ref=useRef(false);v2Ref.current=v2On;
  /* ESKİ YAPI TAŞINMIŞSA ESKİ SENKRON DEVREDER (senkron hız planı R0).
     v2 bayrağı (workspaces/{uid}) sunucudan gelene kadar eski dinleyici kalkıyor ve taşınmış bir
     hesapta eski yapının DONMUŞ JSON'unu (taşımadan önceki hâli) ekrana koyuyordu: yeni bir cihazda
     birkaç saniye eski veri görünüyor, o arada yapılan düzenleme kurallarca reddediliyor, sonra v2
     ekranı eziyordu. Artık eski dinleyici manifestte `migratedTo` görünce hiçbir şey uygulamaz,
     yazmaz ve durur (legacyLock); yeni yapı açılınca o devralır. Tek istisna: sunucu çalışma alanının
     taşınMAdığını söylüyorsa (taşıma kilitten sonra yarıda kalmış) eski veri bugünkü gibi gösterilir —
     yazımları kurallar zaten reddeder. Bu bekleme süresince ekran salt okunurdur (v2.hold, 690). */
  const[legacyLock,setLegacyLock]=useState(false);
  const legacyLockRef=useRef(false);
  const ownSrvRef=useRef(null);ownSrvRef.current=v2.ownSrv;
  const legacyHold=legacyLock&&v2.ownSrv!==false;
  /* Geri dönüş sürüyor (rollbackV2): yeni yapı kapandığı an eski senkron uyanıp kilitli eski yapının donmuş hâlini
     ekrana koyar, belki yazardı; geri dönüş kendi yazımını yapıp sayfayı yenileyene kadar eski senkron da durur. */
  const[rolling,setRolling]=useState(false);
  const legacyOff=!!v2.ws||legacyHold||rolling;     // eski dinleyici, yazıcı, boşaltma ve gözcü bu true iken durur
  const offRef=useRef(false);offRef.current=legacyOff;
  const v2OwnerRef=useRef(false);v2OwnerRef.current=v2On&&v2.role==='owner';
  const lockUid=user&&user.uid;
  /* v1 ve v2 aynı ekranı kullanıyor. Kulüp seçildiğinde kişisel hâli ayrı tut,
     dönüşte v1 dinleyicisini başlatmadan önce geri koy. Aynı manifestin yeniden
     gelmesi ekrana veri koymaz. Gözcü kulüp kadrosunu kişisel düzenleme sanmamalı. */
  const personal=useRef(null);
  const workspace=useRef(null);
  const scopeRef=useRef(null);
  if(!scopeRef.current||scopeRef.current.key!==v2.scope)scopeRef.current={key:v2.scope};
  const scope=scopeRef.current;
  const currentScope=()=>workspace.current===scope;
  useEffect(()=>{
    workspace.current=scope;
    if(personal.current&&personal.current.uid!==lockUid)personal.current=null;
    if(!lockUid){
      dirty.current=false;lastApplied.current=null;writeAcked.current=true;
      return;
    }
    if(v2.ws){
      if(!personal.current)personal.current={uid:lockUid,data:dataRef.current};
      const empty=makeDefault();
      dataRef.current=empty;setData(empty);
      setStatus('syncing');setSyncErr('');
    }else if(personal.current){
      const restored=personal.current.data;personal.current=null;
      dataRef.current=restored;setData(restored);
      prevSeen.current=restored;
      setSyncErr('');
    }
    return()=>{
      workspace.current=null;
      writeGen.current++;writing.current=false;queued.current=false;preRead.current=false;
      if(timer.current){clearTimeout(timer.current);timer.current=null;}
    };
  },[scope]);
  useEffect(()=>{legacyLockRef.current=false;setLegacyLock(false);},[lockUid]);   // kilit hesaba ait
  useEffect(()=>{
    if(typeof window==='undefined'||!window.addEventListener)return;
    const act=()=>{userActAt.current=Date.now();};
    const evs=['pointerdown','keydown','input','paste','drop'];
    evs.forEach(e=>window.addEventListener(e,act,true));
    return()=>evs.forEach(e=>window.removeEventListener(e,act,true));
  },[]);
  const autoUntrip=why=>{
    const A=autoRun.current;if(!A.trip)return;
    A.trip=0;A.t=[];A.logged=0;
    slog('sigorta: kapandı',why);setSyncWarn('');
  };
  const healBase=useRef(null);          // onarım yazımı: bilerek üstüne yazılan bozuk manifestin rev'i
  const conflicts=useRef({n:0,at:0});   // art arda reddedilen manifest yazımı (sonsuz döngü olmasın)
  const repairing=useRef(false);        // eksik parça onarımı uçuşta mı
  const netKick=useRef({at:0,n:0,off:0,total:0});   // bağlantı yeniden açma: son ne zaman, art arda kaç kez, sürüyor mu
  const unackedSince=useRef(0);         // son yazım ne zamandan beri onay bekliyor (0 = beklemiyor)
  const COL='kullanici_verileri';

  /* ═══════════════════════════════════════════════════════════════════════
     BAĞLANTIYI YENİDEN AÇ — "sarıda kalıyor"un kökteki ilacı.

     Aşağıdaki bütün önlemler (onay süresi, takılan yazımı bırakma, dinleyiciyi yeniden
     kurma, sunucudan elle çekme) uygulamanın KİLİTLENMESİNİ önlüyordu, ama hiçbiri
     Firestore'un sunucuyla açtığı BAĞLANTIYI yenilemiyordu. Tablet uykudan döndüğünde,
     Wi-Fi el değiştirdiğinde ya da bir ara sunucu bağlantıyı tutup bıraktığında o bağlantı
     "açık" görünüp hiçbir şey geçirmeyebiliyor ve SDK bunu kendi başına çoğu zaman uzun
     süre (iPad'de bazen hiç) fark etmiyor. O hâlde:
       • yazımlar kuyrukta bekliyor, hiçbiri onaylanmıyor → gösterge sarı;
       • yeniden kurulan dinleyici AYNI ölü bağlantıyı kullanıyor → yine bir şey gelmiyor;
       • sunucudan okuma da aynı bağlantıdan gidiyor → zaman aşımı.
     Tek çıkış sayfayı yenilemekti; "bir süre düzgün çalışıyor, sonra yine sarıda kalıyor"
     döngüsünün sebebi bu: her yeni yamada kilit başka bir yerden açılıyordu ama ölü
     bağlantı yerinde duruyordu.
     Firestore'un kendi ilacı disableNetwork → enableNetwork: bağlantıyı kapatır ve SIFIRDAN
     açar. Kuyruktaki yazımlar yeni bağlantıdan gönderilir, dinleyiciler kaldıkları yerden
     (resume token) devam eder. Sayfa yenilenmez, koçun açık formu, sekmesi yerinde kalır.
     Ne zaman: bir yazım süresinde onaylanmadığında, sunucu okuması dönmediğinde, dinleyicinin
     kaçırdığı bir hâl bulutta göründüğünde, hazır olunamadığında. Art arda gerekirse aralık
     açılır (bkz. KICK_MIN_MS), sağlıklı bir yanıt gelince sıfırlanır. Ağ gerçekten yoksa
     (navigator.onLine=false) ya da sekme arka plandaysa yapılmaz.
     Dönüş: yeniden açılış bitince sonuçlanan bir söz, ya da false (yapılmadı). */
  const kickNetwork=why=>{
    const fb=FB();if(!fb)return false;
    let fs=null;try{fs=fb.firestore();}catch(e){return false;}
    if(!fs||typeof fs.disableNetwork!=='function'||typeof fs.enableNetwork!=='function')return false;
    if(isHidden()||(typeof navigator!=='undefined'&&navigator.onLine===false))return false;
    const k=netKick.current,now=Date.now();
    if(k.off)return false;   // bir yeniden açılış zaten sürüyor
    if(k.at&&now-k.at<Math.min(KICK_MAX_MS,KICK_MIN_MS*Math.pow(2,Math.max(0,Math.min(k.n,5)-1))))return false;
    k.at=now;k.n++;k.total++;k.off=now;
    fromServer.current=false;   // yeni bağlantıda ilk yazımdan önce bulut bir kez sorulsun
    slog('bağlantı yeniden açılıyor',why);
    /* enableNetwork HER HÂLDE çağrılır: kapatılıp açılmayan bir bağlantı cihazı tamamen
       çevrimdışı bırakırdı. Kapatma takılırsa da beklenmez; açma başarısız olursa gözcü
       yeniden dener (bkz. ensureNetwork). */
    const on=()=>Promise.resolve().then(()=>fs.enableNetwork()).then(
      ()=>{k.off=0;slog('bağlantı yeniden açıldı');},
      e=>{slog('bağlantı açılamadı, tekrar denenecek',(e&&e.code)||(e&&e.message)||'?');});
    return withTimeout(Promise.resolve().then(()=>fs.disableNetwork()),3000).then(on,on);
  };
  // Yeniden açılış yarıda kaldıysa (açma başarısız ya da dönmedi) bağlantıyı açık hâle getir.
  const ensureNetwork=()=>{
    const k=netKick.current;
    if(!k.off||Date.now()-k.off<10000)return;
    k.off=Date.now();
    const fb=FB();
    try{Promise.resolve(fb&&fb.firestore().enableNetwork()).then(()=>{k.off=0;slog('bağlantı yeniden açıldı (ikinci deneme)');},()=>{});}catch(e){}
  };
  /* Yeni yapının bekçisi aynı kapatıp açmayı kullanır. seen: tanı penceresinin "sunucudan son yanıt"ı ve bu cihazda çalışan
     taşımanın saklanması. editing: kişi yazıyor ya da az önce dokundu; sayfa o sırada yenilenmez. */
  v2Net.current.kick=kickNetwork;v2Net.current.ensure=ensureNetwork;v2Net.current.ok=()=>{netKick.current.n=0;};
  v2Net.current.seen=()=>{
    sawServer.current=true;lastServerAt.current=Date.now();
    try{if(window.__fsTransportWorks)window.__fsTransportWorks();}catch(e){}
  };
  v2Net.current.editing=()=>{
    const a=typeof document!=='undefined'&&document.activeElement;
    return !!(a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.tagName==='SELECT'||a.isContentEditable))||Date.now()-userActAt.current<15000;
  };
  v2Net.current.switchTransport=()=>{
    if(typeof window==='undefined'||typeof window.__fsSwitchTransport!=='function'||!window.__fsSwitchTransport())return false;
    slog('v2: sunucuya hiç ulaşılamadı → taşıma değiştirilip sayfa yenileniyor');
    try{sessionStorage.setItem('coachos_reload_why','taşıma değişti (sunucuya hiç ulaşılamadı)');}catch(e){}
    setTimeout(()=>{try{location.reload();}catch(e){}},400);
    return true;
  };
  // Firestore istemcisi ya da cihaz deposu çöktüyse: en çok on dakikada bir yenile.
  v2Net.current.reload=why=>{
    const K='coachos_v2_reload_at';
    try{const l=+localStorage.getItem(K)||0,t=Date.now();if(l<=t&&t-l<10*60*1000)return false;localStorage.setItem(K,String(t));
      sessionStorage.setItem('coachos_reload_why',why);}catch(e){return false;}
    slog('v2: sayfa yenileniyor',why);
    setTimeout(()=>{try{location.reload();}catch(e){}},400);
    return true;
  };
  const GC_GRACE_MS=5*60*1000;   // bu kadar yeni bir parça, kimse göstermiyor görünse bile silinmez

  // Eski {url} pointer'ından (Storage) veriyi kurtarmayı dene — sadece fetch, SDK gerekmez
  const tryDownload=async url=>{const r=await fetch(url);if(!r.ok)throw new Error('download '+r.status);return await r.text();};

  // manifest+parça DIŞINDAki eski dokümanları sil (per-entity / {icerik} / {url})
  const cleanupLegacy=async(fb,uid)=>{
    try{
      const col=fb.firestore().collection(COL);
      const snap=await col.where('userId','==',uid).get();
      const dels=[];
      snap.forEach(d=>{const v=d.data();if(!v)return;
        const isManifest=(d.id===uid&&(Array.isArray(v.ids)||typeof v.n==='number'));
        const isChunk=(typeof v.c==='string');   // yeni düzen: {c,h}; eski düzen: {i,c,rev}
        if(!isManifest&&!isChunk)dels.push(d.id);});
      for(let i=0;i<dels.length;i+=450){const b=fb.firestore().batch();dels.slice(i,i+450).forEach(id=>b.delete(col.doc(id)));await b.commit();}
    }catch(e){console.warn('cleanup',e);}
  };

  /* Geçici sunucu hatalarında commit'i yeniden dene. Batch nesnesi commit'ten sonra
     tekrar kullanılamadığı için her denemede yeniden kurulur.

     ONAYI SONSUZA KADAR BEKLEMEK YOK. Kalıcı önbellek açıkken `commit()`'in döndürdüğü
     söz, yazım cihazın IndexedDB'sine İŞLENDİĞİNDE değil, SUNUCU ONAYLADIĞINDA sonuçlanır.
     Ağ "açık görünüp" veri geçirmediğinde o onay hiç gelmez ve söz hiç sonuçlanmaz — eskiden
     yazım kilidi de o sözü beklediği için tek bir takılı commit cihazı kalıcı olarak sarıda
     bırakıyordu: sonraki her düzenleme yalnızca sıraya giriyor, hiçbiri yola çıkamıyordu.
     Oysa beklemenin bir karşılığı yok: yazım o an zaten diske işlenmiştir ve Firestore onu
     kuyruğunda SIRAYLA, gerekirse sayfa yenilendikten sonra bile kendisi gönderir. Sıra
     korunduğu için "önce parçalar, sonra manifest" güvencesi de bozulmaz.
     Bu yüzden onay bir süreye bağlanır: gelmezse kilit bırakılır (yazım yolda kalır, gösterge
     dürüstçe sarıda kalır) ve cihaz yazmaya devam edebilir. Dönüş: onaylandı mı? */
  const SOFT_ERR=['unavailable','deadline-exceeded','aborted','internal','cancelled'];
  const RETRY_MS=[1000,3000];
  const commitOps=async(fb,col,ops)=>{
    for(let a=0;;a++){
      const b=fb.firestore().batch();
      ops.forEach(o=>o.del?b.delete(col.doc(o.id)):b.set(col.doc(o.id),o.data));
      const p=b.commit();
      p.catch(()=>{});   // süre dolduktan sonra gelen ret, yakalanmamış söz uyarısı üretmesin
      try{await withTimeout(p,COMMIT_MS);return true;}
      catch(e){
        // Zaman aşımı bir HATA DEĞİL: yazım yerel kuyrukta duruyor, sırası gelince gidecek.
        // Yeniden denemek yalnızca kuyruğu şişirirdi.
        /* Onayın gecikmesi çoğu zaman bağlantının ölü olduğunu söyler: kuyruktaki yazımın
           gidebilmesi için bağlantı yeniden açılır (bkz. kickNetwork). */
        if(e&&e.code==='timeout'){slog('write: onay gecikti, kuyrukta','op='+ops.length);kickNetwork('yazım onayı '+Math.round(COMMIT_MS/1000)+' sn içinde gelmedi');return false;}
        if(SOFT_ERR.indexOf(e&&e.code)<0||a>=RETRY_MS.length)throw e;
        await new Promise(r=>setTimeout(r,RETRY_MS[a]));
      }
    }
  };

  // Manifest yeni rev'e geçtikten SONRA, artık hiçbir manifestin göstermediği parçaları sil.
  // Sıra kritik: önce silinseydi yarıda kalan bir kayıt, okunabilir tek seti yok ederdi.
  // keep: yeni manifestin gösterdiği doküman adları — İÇERİĞİ AYNI KALDIĞI İÇİN yeniden
  // yazılmamış (dolayısıyla rev'i eski) parçalar da buradadır ve asla silinmez.
  // Başka bir cihazın DAHA YENİ yazımına (rev >= keepRev) de asla dokunmaz.
  const gcOldChunks=async(fb,uid,keepRev,keep,known)=>{
    try{
      const col=fb.firestore().collection(COL);
      let dels=[];
      /* GÜVENLİK PAYI: yeni yazılmış hiçbir parçaya dokunma. Başka bir cihaz şu anda
         yazıyor olabilir — parçaları bulutta, manifesti henüz yolda. rev'i bizimkinden
         küçük diye onları silmek, o cihazın manifestini boşa düşürüp "buluttaki veri
         parçaları tutarsız" hatasına yol açıyordu (cihaz saatleri birebir aynı olmadığı
         için rev karşılaştırması tek başına yetmez). Payın dışında kalan çöp bir sonraki
         yazımda zaten toplanır.
         AMA PAY YALNIZCA BAŞKASININ PARÇALARI İÇİNDİR. Kendi yazdığımız bir rev'i taşıyan
         parçayı oraya biz koyduk ve yeni manifestimiz artık onu göstermiyor; bizden yana
         onu bekletecek bir şey yok. (Başka bir cihaz aynı içeriği yazmış olsaydı doküman
         ONUN rev'ini taşırdı, bizimkini değil — yani bu ayrım kesin.) Beş dakika boyunca
         kendi çöpümüzü tutmak, koç çalışırken koleksiyonu yüzlerce ölü parçayla
         dolduruyordu; dinleyici onların hepsini taşıdığı için senkron "önce hızlı, bir
         süre sonra yavaş" hâline gelmesinin asıl sebebi buydu. */
      const cutoff=Date.now()-GC_GRACE_MS;
      const mine=myRevs.current;
      const collectable=r=>r<cutoff||mine.has(r);
      // Canlı dinleyici zaten TÜM dokümanları görüyor; silinecekleri oradan bil → ekstra okuma yok.
      known.forEach(c=>{if(c.rev<keepRev&&collectable(c.rev)&&!keep.has(c.id))dels.push(c.id);});
      if(!known.length){
        // Dinleyici henüz konuşmadıysa (ör. ilk kayıt) sunucuyu bir kez tara.
        const snap=await col.where('userId','==',uid).get();
        snap.forEach(d=>{const v=d.data();if(!v||d.id===uid)return;                  // manifest hariç
          if(typeof v.c!=='string')return;                                            // parça değil → cleanupLegacy'nin işi
          if(keep.has(d.id))return;                                                   // yeni set bunu gösteriyor
          const r=(typeof v.rev==='number')?v.rev:0;
          if(r<keepRev&&collectable(r))dels.push(d.id);});
      }
      dels=dels.filter((id,i)=>dels.indexOf(id)===i);
      /* SİLME ASLA KUYRUĞA GİRMEZ. Sıradan bir silme internet yokken cihazın kuyruğunda bekler ve saatler sonra
         gidebilir; o arada başka bir cihaz aynı parçayı yeniden kullanmışsa güncel kayıt eksik kalır ve hesabı hiçbir
         cihaz açamaz (yaşandı). İşlem (transaction) çevrimdışıyken hiç çalışmaz; çevrimiçiyken manifesti sunucudan
         okur, onun gösterdiği parçaya dokunmaz ve manifest arada değişirse baştan bakar. */
      for(let i=0;i<dels.length;i+=BATCH_OPS){
        const part=dels.slice(i,i+BATCH_OPS);
        await fb.firestore().runTransaction(async tx=>{
          const md=await tx.get(col.doc(uid));const m=md.exists?md.data():null;
          if(!m||!Array.isArray(m.ids))return;
          const live=new Set(m.ids.map(h=>chunkDocId(uid,h)));
          part.forEach(id=>{if(!live.has(id))tx.delete(col.doc(id));});
        });
      }
    }catch(e){console.warn('gc',e);}
  };

  /* Buluttaki hâli SUNUCUDAN oku ve ekrandakiyle birleştir (yazmadan önce ya da yazımımız
     reddedildiğinde). Buluttaki hâl bizim kendi yazımımızsa ya da içeriği zaten elimizdeyse
     birleştirilecek bir şey yoktur: yalnızca hangi rev'in üstüne yazdığımız güncellenir. */
  const pullMerge=async(fb,uid)=>{
    if(!currentScope()||offRef.current)return;
    const sv=await readLatest(fb,uid);
    if(!currentScope()||offRef.current||legacyHandOff(sv.migratedTo))return;
    if(sv.json==null){if(sv.found)waitThenHeal(fb,uid);return;}
    lastRev.current=Math.max(lastRev.current,sv.rev||0);prevN.current=sv.n;
    if(sv.json===lastSynced.current||sv.json===ancestor.current||myRevs.current.has(sv.rev)){
      curRev.current=sv.rev;histPut(sv.rev,sv.json);refPut(sv.rev,sv.ids);return;
    }
    let sp=null;try{sp=migrate(JSON.parse(sv.json));}catch(e){}
    if(sp)applyRemote(sv.json,sp,sv.at||0,sv);
  };

  /* EKSİK PARÇA ONARIMI. Manifest, içeriği bu cihazda duran bir hâli gösteriyor ama
     parçalarından biri bulutta yok (ör. başka bir cihazın çöp toplayıcısı, bu manifest
     yolda iken onu "artık kimse göstermiyor" diye sildi). Öteki cihazlar böyle bir manifesti
     okuyamaz ve bir süre sonra kendi hâllerini üstüne yazarlar — bu cihazın değişiklikleri
     de öyle giderdi. İçerik elimizde olduğu için eksik parçaları geri yüklemek yeter. */
  const sendChunks=async(fb,uid,parts)=>{   // parts: [{h,c,b?}]
    slog('onarım: manifestin eksik parçaları yeniden yükleniyor','adet='+parts.length);
    const col=fb.firestore().collection(COL),rev=Date.now();
    let cur=[],bytes=0,ok=true;
    const send=async()=>{ok=await commitOps(fb,col,cur)&&ok;cur=[];bytes=0;};
    for(const p of parts){
      const o={id:chunkDocId(uid,p.h),data:{userId:uid,c:p.c,h:p.h,rev}},n=(p.b||p.c.length*3)+CHUNK_OVERHEAD;
      if(cur.length&&(cur.length>=BATCH_OPS||bytes+n>BATCH_BYTES))await send();
      cur.push(o);bytes+=n;
    }
    if(cur.length)await send();
    return ok;
  };
  const repairChunks=async(fb,uid,json,miss)=>{
    if(repairing.current)return;
    repairing.current=true;
    try{
      const want=new Set(miss);
      const parts=(await splitChunksAsync(json)).filter(p=>want.delete(p.h));
      if(parts.length)await sendChunks(fb,uid,parts);
    }catch(e){slog('onarım: parçalar yüklenemedi',(e&&e.code)||(e&&e.message)||'?');}
    finally{repairing.current=false;}
  };

  // YAZIM: JSON'u parçalara böl → SADECE bulutta olmayan parçalar + manifest + artık gösterilmeyenleri temizle
  const writeNow=async(urgent)=>{
    if(!currentScope()||offRef.current)return;   // yeni yapı (455-store-v2) ya da taşınmış eski yapı: eski manifest salt okunur
    if(outdatedRef.current){slog('write: atlandı (sürüm kapısı: uygulamayı yenile)');return;}
    if(timer.current){clearTimeout(timer.current);timer.current=null;}
    const fb=FB();const u=userRef.current;
    if(!fb||!u||!ready.current){slog('write: atlandı','ready='+(ready.current?1:0)+' user='+(u?1:0));return;}
    if(writing.current){queued.current=true;slog('write: kilitli, sıraya alındı');return;}   // uçuştaki yazım bitince tekrar denenir → eski yazım yeniyi ezemez
    const gen=++writeGen.current;      // bu turun kimliği: bırakılmış bir tur dönerse artık hiçbir şeye dokunmaz
    const stale=()=>gen!==writeGen.current||!currentScope();
    preRead.current=false;             // bırakılmış bir turdan kalan bayrak bu turu kapanışta bıraktırmasın
    const hb=healBase.current;healBase.current=null;   // onarım turu mu (bozuk manifestin üstüne bilerek yazılır)
    /* Bağlantısız geçen bir aradan sonraki ilk yazım: önce sunucudaki hâli oku. Arada başka
       bir cihaz yazdıysa körlemesine üzerine yazmak yerine birleştir — böylece "tablet
       çevrimdışıyken çalıştı, dönünce laptopta yapılanları sildi" durumu olmaz.
       Sekme GİZLİYKEN bu okuma atlanır. Telefon cebe girerken yapılan son yazım tam da
       burada takılıyordu: bağlantı kopmak üzereyken açılan okuma hiç sonuçlanmıyor, kilit
       hiç açılmıyor ve o cihaz bir daha yazamıyordu. Kaçırılan bir şey de olmuyor —
       dinleyici geri dönüşte uzak hâli zaten getirip birleştiriyor.
       Sayfa KAPANIRKEN (urgent) de atlanır: okumanın dönmesini beklemek, düzenlemenin
       kuyruğa hiç giremeden sekmeyle birlikte gitmesi demekti. Arada başka bir cihaz
       yazdıysa manifest kuralı (base) bu yazımı reddeder; açılışta birleştirilir. */
    if(!urgent&&!fromServer.current&&ready.current&&!isHidden()){
      writing.current=true;writeStarted.current=Date.now();preRead.current=hb==null;
      try{
        // Önce yalnızca manifest okunur (tek doküman): ekrandaki hâlin dayandığı rev'se arada
        // kimse yazmamış demektir, parçaları çekmeye hiç gerek kalmaz.
        // "Daha BÜYÜK rev" değil "BAŞKA rev" sorulur: rev'ler cihaz saatinden üretildiği için
        // saati geride olan bir cihazın yazımı daha küçük bir rev taşıyabilir — eskiden o yazım
        // "yeni değil" sayılıp okunmadan üstüne yazılıyordu.
        const md=await withTimeout(fb.firestore().collection(COL).doc(u.uid).get({source:'server'}),SERVER_READ_MS);
        if(stale())return;
        const mv=md.exists?md.data():null;
        if(mv&&typeof mv.rev==='number'&&mv.rev!==(curRev.current||0)&&!myRevs.current.has(mv.rev))await pullMerge(fb,u.uid);
        fromServer.current=true;   // sunucuyu şimdi okuduk; sıradaki yazımlar tekrar okumaz
      }catch(e){/* okunamadı ya da zamanında gelmedi → yazımı yine de dene, dinleyici dönüşte birleştirir */
        slog('write: ön-okuma başarısız',(e&&e.code)||(e&&e.message)||'?');
        if(e&&e.code==='timeout')kickNetwork('ön-okuma dönmedi');}
      // Sıra önemli: bu tur bırakıldıysa kilit ARTIK BİZİM DEĞİL — yerine geçen tur onu
      // tutuyor olabilir, dokunmadan çekiliyoruz.
      if(stale())return;
      writing.current=false;preRead.current=false;
    }
    const json=ser(dataRef.current);
    const base=hb!=null?hb:(curRev.current||0);   // bu hâl buluttaki hangi rev'in üstüne kuruldu
    if(json===lastSynced.current){dirty.current=false;showConfirmed();return;}
    /* Boş/varsayılan veri buluttaki dolu veriyi SİLMESİN. Karşılaştırma yalnızca EKRAN
       boş göründüğünde yapılır: eskiden en son yazılan JSON her yazımda baştan sona
       parse ediliyordu (birkaç MB'lık bir durumda tek başına onlarca ms), oysa dolu bir
       durumu dolu bir durumun üstüne yazarken sorulacak bir şey yok. */
    if(!hasRealData(dataRef.current)){
      let prev=null;try{prev=lastSynced.current&&JSON.parse(lastSynced.current);}catch(e){}
      if(hasRealData(prev)&&!isLastRecordRemoval(prev,dataRef.current)){
        dirty.current=false;
        setStatus('error');setSyncErr('empty-overwrite-blocked');return;
      }
    }
    setStatus('syncing');
    writing.current=true;writeStarted.current=Date.now();
    const wT0=Date.now();   // bu turun toplam süresi: bölme + parça commit'leri + manifest
    slog('write: başladı','boyut='+json.length);
    try{
      const col=fb.firestore().collection(COL);
      const parts=await splitChunksAsync(json);const n=parts.length;
      if(stale())return;   // bu tur bırakıldı (bkz. takılan yazım gözcüsü) → yerini alan tur yazsın
      slog('write: bölündü','parça='+n);
      let rev=Date.now();if(rev<=lastRev.current)rev=lastRev.current+1;   // rev daima artar (saat geri gitse bile)
      const ids=parts.map(p=>p.h);
      /* Bu hâlin kimliğini ŞİMDİ kaydet, commit'lerden SONRA değil. Parça adları içeriğin
         hash'i olduğu için "şu id listesi şu dizgiye açılır" bir içerik gerçeğidir; buluta
         gidip gitmemesinden bağımsızdır. Sonraya bırakılınca dinleyici, manifestin yankısını
         kayıt tamamlanmadan önce görebiliyor ve durumu boşuna yeniden birleştiriyordu.
         Aynı sebeple rev de burada işaretleniyor: yazım yarıda kalsa bile bulutta kalan
         parçalar bizim olduğundan bir sonraki turda beklemeden toplanabilsin. */
      idsJson.current=[{key:ids.join('|'),json},idsJson.current[0]].filter(Boolean);
      myRevs.current.add(rev);
      if(myRevs.current.size>64){const it=myRevs.current.values();for(let k=0;k<32;k++)myRevs.current.delete(it.next().value);}
      const keep=new Set(ids.map(h=>chunkDocId(u.uid,h)));
      const known=chunkIds.current;                     // silme adayları: yazımdan ÖNCEKİ bulut hâli
      const was=hb==null?refIds.current.get(base):null;   // üstüne kurulduğumuz kaydın parça listesi
      const have=new Set(was?was.map(h=>chunkDocId(u.uid,h)):known.map(c=>c.id));
      /* SADECE YENİ OLAN PARÇALAR YAZILIR. Aynı içerik zaten bulutta duruyorsa (adı içeriğinin
         hash'i olduğu için bunu okumadan biliyoruz) o dokümana hiç dokunulmaz — küçük bir
         düzenlemede tek bir parça gider, birkaç MB değil. Aynı parça durumda iki kez geçiyorsa
         (tekrar eden içerik) bir kez yazılır. */
      const seen=new Set();const news=[];
      parts.forEach(p=>{
        const id=chunkDocId(u.uid,p.h);
        if(seen.has(id)||have.has(id))return;
        seen.add(id);
        news.push({id,data:{userId:u.uid,c:p.c,h:p.h,rev},bytes:p.b+CHUNK_OVERHEAD});
      });
      // Batch hem işlem sayısı hem de bayt bütçesi dolunca kapanır: tek bir commit asla
      // Firestore'un 10 MiB istek sınırına dayanmaz.
      const groups=[];let cur=[],bytes=0;
      news.forEach(o=>{
        if(cur.length&&(cur.length>=BATCH_OPS||bytes+o.bytes>BATCH_BYTES)){groups.push(cur);cur=[];bytes=0;}
        cur.push(o);bytes+=o.bytes;
      });
      if(cur.length)groups.push(cur);
      slog('write: yeni parça gönderiliyor','adet='+news.length+' grup='+groups.length);
      /* Bu hâl birazdan cihazın kalıcı kuyruğunda: sıradaki yazım onun ÜSTÜNE kurulur
         (base=rev). Onay gelmezse gösterge sarı kalır (writeAcked); reddedilirse aşağıda geri
         alınır. Commit'lerden ÖNCE yazılır: commit sırasında dinleyiciye başka bir cihazın
         hâli düşerse onun birleştirmesi (applyRemote) bu kayıtları SONRA günceller ve ezilmez. */
      lastRev.current=rev;prevN.current=n;lastSynced.current=json;lsSave(u.uid,json);
      curRev.current=rev;histPut(rev,json);refPut(rev,ids);
      writeAcked.current=false;
      /* Kendi yazımımızın yankısı dinleyicide elenir (hasPendingWrites), o yüzden bulutta
         nelerin durduğunu burada kendimiz güncelleriz — yoksa bir sonraki yazım her şeyi
         yeniden yazardı. Başka bir cihazın daha yeni parçaları da korunur. */
      chunkIds.current=ids.map(h=>({id:chunkDocId(u.uid,h),rev}))
        .concat(known.filter(c=>c.rev>=rev&&!keep.has(c.id)));
      /* HEPSİ ART ARDA KUYRUĞA, ONAY ARKADAN. Eskiden her parça grubunun SUNUCU ONAYI
         (en çok COMMIT_MS) beklenmeden manifest kuyruğa hiç girmiyordu. Yavaş bir ağda bu,
         "Senkronize ediliyor…" yazısının saniyelerce sürmesi demekti — ve asıl tehlike o
         arada: sekme kapanır ya da sayfa yenilenirse parçalar cihazın kuyruğunda, manifest
         HİÇBİR YERDE olurdu; düzenleme kaybolurdu. Oysa Firestore commit'leri kalıcı kuyruğa
         (IndexedDB) çağrı sırasıyla işler ve sunucuya da o sırayla gönderir: "önce parçalar,
         sonra manifest" güvencesi için onayı beklemek gerekmiyor. commitOps ilk commit'i
         ilk `await`'ten önce başlattığı için aşağıdaki çağrılar kuyruğa tam bu sırayla girer.
         Sonuç: düzenleme bölünür bölünmez diske işlenir (kapanışta da kaybolmaz) ve bulut
         tek bir gidiş-dönüşte oturur. */
      const pend=groups.map(g=>commitOps(fb,col,g));
      /* Manifeste SUNUCU SAATİ de yazılır. Kimin düzenlemesinin daha yeni olduğu ancak ortak
         bir saatle söylenebilir; cihaz saatleri birbirini tutmaz. Bkz. applyRemote. */
      const mdata={userId:u.uid,v:2,n,rev,ids,base,st:srvStamp()};
      if(hb!=null)mdata.heal=1;
      if(was)mdata.bd=idsDelta(was,ids);
      pend.push(commitOps(fb,col,[{id:u.uid,data:mdata}]));   // sonuncusu manifest: durumu çeviren tek atomik adım
      pend.forEach(p=>p.catch(()=>{}));   // sonuçlar aşağıda toplu okunur; yakalanmamış söz uyarısı olmasın
      slog('write: parçalar ve manifest kuyrukta','grup='+groups.length);
      /* KİLİT ONAYI BEKLEMEZ. Onay beklenirken yapılan düzenleme eskiden yalnızca "sıraya
         alınıyordu": kuyruğa girmiyor, sekme o arada kapanırsa kayboluyordu. Kuyruk sıralı
         olduğu için yeni tur hemen arkasından yazabilir; bu tur da (stale) onun işine
         karışmadan çekilir. */
      writing.current=false;
      if(queued.current||ser(dataRef.current)!==json){queued.current=false;writeNow();}
      else dirty.current=false;   // yazılacak başka bir şey yok: bu hâl kuyrukta, yolda

      const rs=await Promise.allSettled(pend);
      /* Bu tur bırakılmışsa (yerine yenisi başladı) sonucu yeni tur belirler: onun manifesti
         bu turunkinin üstüne kurulu, bu tur reddedildiyse o da reddedilir ve birleştirmeyi
         o yapar. */
      if(stale())return;
      const mr=rs[rs.length-1];
      if(mr.status==='rejected'&&mr.reason&&mr.reason.code==='permission-denied'){
        /* REDDEDİLDİ: Firestore kuralı, `base`'i buluttaki rev'i tutmayan manifesti kabul
           etmiyor — biz yazmaya hazırlanırken başka bir cihaz yazmış. Eskiden bu yazım o
           cihazın hâlini sessizce eziyordu. Şimdi buluttakini okuyup birleştiriyor ve
           birleşmiş hâli yeniden yazıyoruz. Art arda birkaç kez olursa (birleştirme okuması
           gelmiyor) hata gösterilir; dakikada bir yeniden denenir. */
        const c=conflicts.current;
        if(Date.now()-c.at>60000)c.n=0;
        if(c.n>=3)throw mr.reason;
        c.n++;c.at=Date.now();
        // Bu hâl bulutta DEĞİL: "bulutla eşitim" sanılıp yeniden yazımı atlanmasın.
        lastSynced.current=null;
        writing.current=true;writeStarted.current=Date.now();   // birleştirme bitene kadar yeni tur beklesin
        slog('write: bulutta bu cihazın görmediği bir hâl var → önce birleştiriliyor','tur='+c.n);
        try{await pullMerge(fb,u.uid);}
        catch(e2){slog('write: birleştirme okuması başarısız',(e2&&e2.code)||(e2&&e2.message)||'?');}
        if(stale())return;
        writing.current=false;queued.current=false;
        dirty.current=true;writeNow();
        return;
      }
      const bad=rs.find(r=>r.status==='rejected');
      if(bad)throw bad.reason;
      const acked=rs.every(r=>r.value);
      conflicts.current.n=0;writeAcked.current=acked;
      if(acked)confirmed.current=true;
      /* The cloud has this state now, so any device file it no longer points at is safe to
         let go — checked against the state on screen too, since the coach may have edited
         while the write was in flight. This is the ONLY place device media is deleted. */
      if(_lmCache.size)lmSweep(json,ser(dataRef.current));
      // Artık gösterilmeyenleri arkada temizle (başarısız olsa da veri sağlam). Onay gelmediyse hiç denenmez: sonraki kayıtta toplanır.
      if(acked)gcOldChunks(fb,u.uid,rev,keep,known);
    }catch(e){
      if(stale())return;   // bırakılmış turun hatası yeni turun durumunu bozmasın
      console.warn('write',e);slog('write: HATA',(e&&e.code)||(e&&e.message)||'?');
      setStatus('error');setSyncErr(e.code||e.message||'unknown');
      if(lastSynced.current===json)lastSynced.current=null;   // bulutta değil: gözcü yeniden denesin
      writing.current=false;
      const rerun=queued.current;queued.current=false;if(rerun)writeNow();   // yeni değişiklik beklemesin
      return;
    }
    // Onay beklenirken yeni değişiklik geldiyse yeşil YAKMA: onu yazacak tur (zamanlayıcı) yolda.
    if(queued.current||ser(dataRef.current)!==json){
      queued.current=false;
      if(!timer.current&&!writing.current){dirty.current=true;writeNow();}
      return;
    }
    if(!writeAcked.current){
      /* Onay zamanında gelmedi. Düzenleme kaybolmadı — diske işlendi ve Firestore onu
         kendisi gönderecek — ama daha BULUTTA DEĞİL, o yüzden yeşil yakmıyoruz. Yeşili,
         yazım oturduğunda dinleyicinin getireceği yankı yakar. */
      setStatus('syncing');slog('write: yola çıktı, onay bekleniyor → SARI',(Date.now()-wT0)+'ms');return;
    }
    showConfirmed();setSyncErr('');   // yeşil = bulut, ekrandaki halin birebir aynısı
    // Bu süre, uzak cihazın beklemeye BAŞLAYACAĞI andır: düzenleme buradan sonra buluttadır.
    slog('write: bitti → YEŞİL',(Date.now()-wT0)+'ms');
  };

  /* BULUTTAN GELEN HÂLİ UYGULA — ama asla körlemesine üzerine yazma.
     Bu cihazda henüz buluta gitmemiş bir düzenleme varsa (dirty / uçuşan yazım), gelen hâl
     üç yönlü birleştirilir: base = bu cihazın bulutla son mutabık olduğu JSON, local =
     ekrandaki, remote = yeni gelen. Sonuç buluttakinden farklıysa geri yazılır; böylece iki
     cihaz aynı anda çalışırken hiçbir düzenleme kaybolmaz, ikisi de aynı hâle yakınsar.
     Geri yazımı `data` değişiminin tetiklediği debounce turu üstlenir — bunun için birleşmiş
     hâl lastApplied'a YAZILMAZ (yazılsaydı "buluttan geldi, geri yazma" sanılırdı).
     true döner: geri yazılacak bir şey var (yeşil yakma). */
  /* Eski manifestte `migratedTo` görüldü: eski senkron hiçbir şey uygulamadan ve yazmadan durur
     (bkz. legacyLock). Ekranda eski yapıdan gösterilmiş bir hâlin üstüne yazılmamış düzenleme
     varsa (önbellekteki eski manifest, sunucunun cevabından önce ekrana konmuşsa) koça söylenir:
     o düzenleme eski yapıya yazılamaz (kurallar reddeder) ve yeni yapı açılınca ekran onun
     verisiyle değişir. true döner: devredildi, çağıran hiçbir şeye dokunmadan çekilmeli. */
  const legacyHandOff=to=>{
    if(!to||ownSrvRef.current===false)return false;   // sunucu "çalışma alanı taşınmamış" dedi → eski düzen sürer
    offRef.current=true;
    if(legacyLockRef.current)return true;
    legacyLockRef.current=true;
    const edited=ready.current&&(dirty.current||writing.current||queued.current);
    slog('eski yapı taşınmış → eski veri gösterilmiyor, eski senkron durdu; yeni yapı bekleniyor',
      String(to)+(edited?' · yazılmamış düzenleme vardı':''));
    if(edited)setSyncNote('Bu hesap yeni senkron yapısına taşınmış. Açılışta eski kayıttan gösterilen ekranda yaptığın son değişiklik kaydedilemedi; ekran yeni yapının verisiyle yenilenince kontrol et.');
    ready.current=false;dirty.current=false;queued.current=false;
    if(timer.current){clearTimeout(timer.current);timer.current=null;}
    if(pendTimer.current){clearTimeout(pendTimer.current);pendTimer.current=null;}
    clearSettle();
    setStatus('syncing');
    setLegacyLock(true);
    return true;
  };
  /* Bir kaydın dayandığı önceki kaydı parçalardan kur ve geçmişe koy (bkz. idsDelta). Parçalar dinleyicinin elindedir ya
     da bu oturumda silindiği görülmüştür; biri bile yoksa bir şey yapılmaz (eskisi gibi atasız birleştirilir). */
  const learnBase=m=>{
    if(!m||typeof m.base!=='number'||hist.current.has(m.base))return;
    const ids=idsBefore(m);if(!ids)return;
    const by={};docCache.current.forEach(v=>{if(v&&typeof v.c==='string'&&typeof v.h==='string')by[v.h]=v.c;});
    const parts=[];
    for(const h of ids){const c=by[h]!=null?by[h]:gone.current.get(h);if(c==null)return;parts.push(c);}
    histPut(m.base,parts.join(''));
    slog('ortak kayıt parçalardan kuruldu','rev='+m.base);
  };
  const applyRemote=(json,parsed,remoteAt,meta)=>{
    const m=meta||{};
    // Son savunma hattı: devredilmiş eski yapıdan gelen hiçbir hâl ekrana konmaz.
    if(!currentScope()||offRef.current||legacyHandOff(m.migratedTo)){slog('eski yapı durdu: gelen eski hâl uygulanmadı');return false;}
    if(healSv.current)healClear();   // kayıt yeniden okunabiliyor (başka bir cihaz onarmış olabilir): seçim ekranı kapanır
    let base=ancestor.current;
    /* AYNI UZAK HÂL İKİNCİ KEZ. Bu rev'i zaten aldık, birleştirdik ve ortak ata yaptık; üstüne
       yapılan yerel düzenleme kuyrukta ya da yolda. Dinleyici aynı manifesti yeniden teslim
       edebilir (bekleyen yazımımızın her commit'inde görüntü yeniden gelir). Getirdiği yeni
       bir şey yok — ama aşağıdaki yol "uzak = ata" görünce ekrandakini onunla DEĞİŞTİRİR ve
       yerel düzenleme silinirdi. Hiçbir şeye dokunmadan geçilir; yeşil de yakılmaz. */
    if(json===base&&typeof m.rev==='number'&&hist.current.get(m.rev)===json
       &&(dirty.current||writing.current||queued.current||(lastSynced.current!=null&&lastSynced.current!==base))){
      slog('snap: aynı uzak hâl yeniden geldi, zaten birleştirilmiş → yerel düzenleme korunuyor','rev='+m.rev);
      return true;
    }
    /* KÖR YAZIM. Gelen manifestin `base`'i bu cihazın bildiği hâlden ESKİYSE, onu yazan cihaz
       bu cihazdaki son değişiklikleri hiç görmemiştir: çevrimdışıyken kuyruğa giren yazım ağ
       dönünce gitti, ya da iki cihaz aynı anda yazdı ve geç kalan önce yazanı ezdi. (rev'ler
       bir zincir boyunca hep artar; bizim hâlimizden türeyen bir yazımın `base`'i bizimkinden
       küçük olamaz.) Eskiden bu cihaz, kendi tarafında yazılmamış bir şey yoksa gelen hâli
       OLDUĞU GİBİ alıyordu: önceki kaydı yapan cihazın değişiklikleri böylece bütün cihazlardan
       siliniyordu. Artık birleştirilir — yazanın dayandığı hâl elimizdeyse onunla (kesin üç
       yönlü birleştirme), değilse tabansız (hiçbir şey silinmez, çakışmada bu cihaz kazanır;
       gelen hâl eski bir tabandan geldiği için çakışan değeri büyük ihtimalle eskidir).
       Bozuk bir manifestin üstüne yazılan onarım kaydı (`heal`) da, o manifesti okuyabilmiş
       cihazda böyle karşılanır: üstüne yazılan şey bu cihazın hâliydi. */
    const cr=curRev.current;
    let blind=false;
    if(typeof m.rev==='number'&&cr!=null&&m.rev!==cr&&!myRevs.current.has(m.rev)&&!hist.current.has(m.rev)
       &&typeof m.base==='number'&&(m.base<cr||(m.heal&&m.base===cr))){
      blind=true;
      if(!m.heal)learnBase(m);
      base=(!m.heal&&hist.current.has(m.base))?hist.current.get(m.base):null;
      slog('kör yazım: gelen hâl bu cihazın son hâlini görmeden yazılmış → birleştiriliyor',
        (base!=null?'ortak ata bulundu':'ortak ata yok')+' rev='+m.rev);
    }
    const mine=lastSynced.current;   // buluta en son yazdığımız hâl (henüz atası olmadıysa yazımımız uçuşta demektir)
    lastSynced.current=json;ancestor.current=json;
    if(typeof m.rev==='number'){curRev.current=m.rev;histPut(m.rev,json);if(!refIds.current.has(m.rev))refPut(m.rev,m.ids);}
    // Bulutta artık başka bir hâl var: onay bekleyen yazımımızın bekleyeni kalmadı. Ekrandaki
    // hâl bundan farklıysa bunu zaten dirty söyler ve yeni bir tur yazar.
    writeAcked.current=true;
    /* GELEN HÂL BİZİMKİNDEN DAHA MI YENİ? Yalnızca gerçek bir çakışmada — iki cihazın aynı
       alanı farklı bir değere çevirdiği durumda — sorulur; başka her şey zaten kayıpsız
       birleşiyor. Kıyas sunucu saatinde yapılır: uzak yazımın sunucu damgası, bu cihazdaki
       son düzenlemenin ölçülen saat farkıyla sunucu saatine çevrilmiş hâliyle karşılaştırılır.
       Ölçüm yoksa (henüz kendi yazımımızın yankısını görmedik) karar verilemez ve eski
       davranış sürer: ekrandaki kalır. */
    const myAt=(skew.current!=null&&lastEditAt.current)?lastEditAt.current+skew.current:0;
    const preferRemote=!!(remoteAt&&myAt&&remoteAt>myAt)&&!(blind&&base==null);
    /* Yazılmamış düzenleme YOKKEN bile birleştirmek gerekebilir: kendi yazımımız buluta
       gitmiş ama ortak ata olarak dönmemişse, gelen hâl bizimkiyle aynı tabandan yazılmış
       rakip bir yazım olabilir. */
    /* ÇİZİLMEMİŞ DÜZENLEME (senkron analizi S1). dirty, veri değişince çizimden SONRA çalışan efektte dolar. Veri
       deposuyla (getData) senkron en güncel hâli okur: depoda efektin henüz görmediği ve senkronun koymadığı bir hâl
       varsa bu, kullanıcının az önce yaptığı ve henüz işaretlenmemiş bir düzenlemedir → birleştirilir, ezilmez.
       Depo yoksa dataRef son çizimin verisidir, efekt de onu görmüştür: koşul hiç tutmaz (davranış aynı). */
    const unseen=!!getData&&dataRef.current!==prevSeen.current&&dataRef.current!==lastApplied.current;
    if(unseen)slog('snap: ekranda henüz işaretlenmemiş düzenleme var → birleştiriliyor');
    const pending=blind||unseen||dirty.current||writing.current||queued.current||(mine!=null&&mine!==base);
    /* ATA YOKKEN DE BİRLEŞTİR. Ortak ata yalnızca dinleyici yeniden kurulduğunda ya da
       kurtarma turundan sonra boş kalır; tam o anda buluttan gelen hâli ekrandakinin üstüne
       YAZMAK, o sırada yapılmış ama henüz gönderilmemiş düzenlemeyi sessizce siliyordu.
       Atasız birleştirme hiçbir şeyi silmez, iki tarafı da korur (bkz. mergeCloud).
       Ekranda gerçek veri yokken (açılıştaki örnek takım) bu yola hiç girilmez: örnek takımı
       koçun bulutuna karıştırmanın âlemi yok. */
    /* SEANS KORUMASI (bkz. guardSessions): gelen hâl ekrandaki seanslardan birçoğunu birden
       düşürüyorsa — başka bir cihaz bulutu eski kopyasıyla ezdiyse — düşenler geri konur ve
       sonuç geri yazılır. Yalnızca bu oturumda bulutla en az bir kez mutabık kalınmışsa (base
       varsa) sorulur: açılışta ekranda duran eski bir yerel kopya, o arada gerçekten silinmiş
       seansları geri getirmesin. */
    const guard=st=>{
      if(base==null)return{state:st,n:0};
      const g=guardSessions(dataRef.current,st);
      if(g.n){
        slog('seans koruması: gelen hâlde '+g.n+' seans eksikti → geri kondu');
        setSyncNote(`Başka bir cihazdan gelen kayıtta ${g.n} seans eksikti (eski bir kopya buluta yazılmış olabilir). Seanslar silinmedi, yerlerinde korundu.`);
      }
      return g;
    };
    if(pending&&base!==json&&(base!=null||hasRealData(dataRef.current))){
      const merged=mergeCloud(base,dataRef.current,parsed,preferRemote);
      const g=guard(merged.state);
      const state=g.state,stats=merged.stats,changed=merged.changed||g.n>0;
      if(changed){
        dataRef.current=state;setData(state);
        dirty.current=true;
        if(blind&&!g.n)setSyncNote('Başka bir cihaz bu cihazdaki son değişiklikleri görmeden kaydetmişti (çevrimdışıyken ya da aynı anda). İki cihazın değişiklikleri birleştirildi, hiçbiri silinmedi.');
        /* Aynı alanın iki cihazda değişmesi olağan bir birleştirmedir (daha sonra yapılan
           geçerli olur); koçu uyarmaya gerek yok, yalnızca günlüğe düşülür. */
        else if(stats.conflicts&&!g.n)slog('çakışma: '+stats.conflicts+' alan iki cihazda değişmişti → '+(preferRemote?'diğer cihazdaki':'bu cihazdaki')+' geçerli');
        return true;
      }
      // Birleşme buluttakiyle aynı çıktı → yerel düzenleme zaten uzakta var.
      if(!deq(state,dataRef.current)){dataRef.current=state;lastApplied.current=state;setData(state);}
      dirty.current=false;return false;
    }
    /* Gelen hâl ekrandakinin aynısı mı? Bu soru eskiden İKİ tam serileştirmeyle
       yanıtlanıyordu: uzak durum baştan sona JSON'a çevriliyor, ekrandaki de öyle, sonra
       dizgiler karşılaştırılıyordu. Birkaç MB'lık bir durumda tek bir uzak görüntü için
       telefonun ana iş parçacığında yüzlerce ms — hem de yanıtı çoğu zaman ilk alanda
       belli olan bir soru için. `deq` ilk farkta duruyor ve hiçbir şey ayırmıyor. */
    const g=guard(parsed);
    if(g.n){
      // lastApplied'a YAZILMAZ: bu hâl buluttakinden farklı, debounce turu onu geri yazacak.
      dataRef.current=g.state;setData(g.state);dirty.current=true;return true;
    }
    if(!deq(parsed,dataRef.current)){dataRef.current=parsed;lastApplied.current=parsed;setData(parsed);}
    dirty.current=false;return false;
  };

  /* Parçalar rev'e göre gruplanır: byRev[rev][i] = parça. Aynı i'nin birden çok rev'i
     bir arada bulunabildiği için (yeni kayıt eskiyi silmeden yazar) yalnızca indekse göre
     anahtarlamak setleri birbirinin üstüne düşürürdü. */
  const groupChunks=docs=>{
    const byRev={};
    docs.forEach(v=>{if(!v||typeof v.i!=='number'||typeof v.c!=='string')return;
      const r=(typeof v.rev==='number')?v.rev:0;(byRev[r]=byRev[r]||{})[v.i]=v;});
    return byRev;
  };

  // manifest.rev ile eşleşen n parçayı birleştir; eksikse null (tutarsız ara durum → bekle)
  const assemble=(manifest,byRev)=>{
    const g=byRev[manifest.rev];if(!g)return null;
    const parts=[];
    for(let i=0;i<manifest.n;i++){const ch=g[i];if(!ch)return null;parts.push(ch.c);}
    return parts.join('');
  };

  /* İçerik adresli parçalar: hash → içerik. Manifest'in ids listesi bu haritadan SIRAYLA
     birleştirilir; biri eksikse null döner (yarıda kalmış yazım ya da henüz inmemiş parça
     → tutarsız ara durum, beklenir). */
  const indexByHash=docs=>{const m={};
    docs.forEach(v=>{if(v&&typeof v.c==='string'&&typeof v.h==='string')m[v.h]=v.c;});return m;};
  const assembleIds=(manifest,byHash)=>{
    const ids=manifest.ids;if(!Array.isArray(ids))return null;
    const parts=[];
    for(let i=0;i<ids.length;i++){const c=byHash[ids[i]];if(c==null)return null;parts.push(c);}
    return parts.join('');
  };
  // Manifest hangi düzendeyse ondan birleştir: ids varsa içerik adresli (yeni), yoksa rev+indeks (eski).
  const assembleFrom=(manifest,byHash,byRev)=>
    Array.isArray(manifest.ids)?assembleIds(manifest,byHash):assemble(manifest,byRev);

  // KURTARMA: manifest parçalarla tutuşmuyorsa (yarıda kalmış eski bir yazım), parçaların kendi
  // rev'lerinden en yeni tutarlı seti bul: 0'dan itibaren ardışık parçaları birleştir, JSON.parse
  // doğrularsa geçerli say. Böylece "sync sarıda takılı, veri boş" kilidi kendiliğinden açılır.
  const assembleAny=byRev=>{
    const revs=Object.keys(byRev).map(Number).sort((a,b)=>b-a);   // en yeni rev önce
    for(const rev of revs){
      const g=byRev[rev];const parts=[];
      for(let i=0;g[i];i++)parts.push(g[i].c);
      if(!parts.length)continue;
      const json=parts.join('');
      try{JSON.parse(json);return{json,n:parts.length,rev};}catch(e){/* eksik/kesik set → sonraki rev */}
    }
    return null;
  };

  /* SON ÇARE (yalnızca eski, üzerine-yazan şemadan kalan bozuk bulutlar için):
     bir rev'in eksik parçalarını aynı indeksin başka rev'lerdeki kopyasıyla doldur.
     Sonuç yalnızca geçerli JSON ise kabul edilir; yine de karışık bir kayıttan gelmiş
     olabileceği için kullanıcıya haber verilir ve yedek alması istenir. */
  const spliceRecover=byRev=>{
    const revs=Object.keys(byRev).map(Number).sort((a,b)=>b-a);
    for(const rev of revs){
      const g=byRev[rev];const idx=Object.keys(g).map(Number).sort((a,b)=>a-b);
      if(!idx.length)continue;
      const max=idx[idx.length-1];const parts=[];let ok=true;
      for(let i=0;i<=max;i++){
        let ch=g[i];
        if(!ch)for(const r of revs){if(r!==rev&&byRev[r][i]){ch=byRev[r][i];break;}}   // en yeni başka rev'den ödünç
        if(!ch){ok=false;break;}
        parts.push(ch.c);
      }
      if(!ok)continue;
      const json=parts.join('');
      try{const d=JSON.parse(json);if(hasRealData(migrate(d)))return{json,n:max+1,rev};}catch(e){}
    }
    return null;
  };

  /* Bir yazım BİRDEN ÇOK batch'e bölündüğünde (durum büyükse) commit'ler tek tek gider:
     ilk batch geçtikten sonra, manifest'i taşıyan son batch gelmeden önce sunucudaki hâl
     KISA SÜRELİĞİNE tutarsızdır (parçaların bir kısmı yeni rev'de, manifest hâlâ eski).
     Dinleyici bu ara durumu kalıcı bozulma sanıp kırmızı "Buluttaki veri parçaları tutarsız"
     uyarısını basıyordu — oysa saniyesinde kendiliğinden düzeliyor. Artık: ara durumda sarıda
     bekle, kısa bir süre sonra sunucuya bak; hâlâ tutarsızsa ve elimizde gerçek veri varsa
     durumu buluta yeniden yazarak bulutu ONAR. Hata ancak bunların hepsi başarısız olursa. */
  const SETTLE_MS=8000;
  const INCONSISTENT_MSG='Buluttaki kaydın bir bölümü eksik ve kendiliğinden tamamlanamadı. Sağlam bölümler saklandı; nasıl tamamlanacağını açılan ekrandan seç.';
  const clearSettle=()=>{if(settle.current){clearTimeout(settle.current);settle.current=null;}};

  // Sunucudan taze oku: {json,n} ya da null (hâlâ tutarsız). Kurtarılan set için manifesti de tazeler.
  const readServer=async(fb,uid)=>{
    const snap=await fb.firestore().collection(COL).where('userId','==',uid).get({source:'server'});
    let manifest=null;const docs=[];
    snap.forEach(d=>{const v=d.data();if(!v)return;
      if(d.id===uid&&(Array.isArray(v.ids)||typeof v.n==='number'))manifest=v;else docs.push(v);});
    const byRev=groupChunks(docs);
    const byHash=indexByHash(docs);
    const found=docs.some(v=>v&&typeof v.c==='string');
    if(manifest){
      const json=assembleFrom(manifest,byHash,byRev);
      if(json!=null)return{json,n:manifest.n,rev:manifest.rev,base:manifest.base,heal:manifest.heal,migratedTo:manifest.migratedTo,at:stampMs(manifest.st),found,byRev,ids:manifest.ids,bd:manifest.bd};
    }
    /* Parça listesi olan bir kaydın eksiği varsa eski düzenden kalmış bir set onun yerine GEÇMEZ (yıllar önceki hâl olabilir). */
    const rec=manifest&&Array.isArray(manifest.ids)?null:assembleAny(byRev);
    if(rec){
      try{await fb.firestore().collection(COL).doc(uid).set({userId:uid,n:rec.n,rev:rec.rev,st:srvStamp()});}catch(e){console.warn('manifest heal',e);}
      return{json:rec.json,n:rec.n,rev:rec.rev,at:0,found,byRev};
    }
    return{json:null,n:0,rev:0,at:manifest?stampMs(manifest.st):0,found,byRev,byHash,own:Object.keys(byHash),head:manifest,migratedTo:manifest?manifest.migratedTo:undefined,
      mrev:(manifest&&typeof manifest.rev==='number')?manifest.rev:0};   // okunamayan manifestin rev'i (onarım onun üstüne yazar)
  };
  /* HIZLI ÇEKİM. readServer koleksiyonun TAMAMINI sunucudan ister: birkaç MB'lık bir durumda
     yüzlerce doküman. Bunu birleştirme için beklemek (başka cihazın yazımı yüzünden reddedilen
     kayıttan sonra, dönüş sınavında, elle çekimde) tablette sık sık süreyi aşıyordu; aşınca
     birleştirme yapılamıyor, kayıt aynı eski tabanla yeniden reddediliyor ve gösterge sarı ile
     kırmızı arasında gidip geliyordu.
     Parça adları içeriğin hash'i olduğu için gereken tek şey manifesttir: elde (dinleyicinin
     önbelleğinde) olan parçalar zaten doğrudur, yalnızca olmayanlar adlarıyla tek tek istenir —
     çoğu zaman bir iki doküman. Manifest eski düzendeyse ya da bir parça bulunamazsa null döner
     ve çağıran tam okumaya geçer. */
  const readServerFast=async(fb,uid)=>{
    const col=fb.firestore().collection(COL);
    const md=await col.doc(uid).get({source:'server'});
    const m=md.exists?md.data():null;
    if(!m||!Array.isArray(m.ids))return null;
    const meta={n:m.n,rev:m.rev,base:m.base,heal:m.heal,migratedTo:m.migratedTo,at:stampMs(m.st),found:true,ids:m.ids,bd:m.bd};
    const key=m.ids.join('|');
    const hit=idsJson.current.find(e=>e.key===key);
    if(hit)return{json:hit.json,...meta};
    const byHash={};
    docCache.current.forEach(v=>{if(v&&typeof v.c==='string'&&typeof v.h==='string')byHash[v.h]=v.c;});
    const miss=m.ids.filter((h,i)=>byHash[h]==null&&m.ids.indexOf(h)===i);
    if(miss.length>FAST_READ_MAX)return null;
    /* OLMAYAN PARÇA "İZİN YOK" DİYE DÖNER: okuma kuralı dokümanın içine bakar, doküman yoksa sunucu reddeder. Bu bir
       izin sorunu değil, eksik parçadır → tam okuma ve onarım. Eskiden hata sanılıyordu: cihaz kırmızıda kalıyor,
       bekleyen onarım turu da iptal edildiği için hiçbir zaman kendini toparlayamıyordu (yaşandı). */
    const got=await Promise.all(miss.map(h=>col.doc(chunkDocId(uid,h)).get({source:'server'})
      .catch(e=>{if(e&&e.code==='permission-denied')return null;throw e;})));
    for(let i=0;i<miss.length;i++){
      const v=got[i]&&got[i].exists?got[i].data():null;
      if(!v||typeof v.c!=='string')return null;
      byHash[miss[i]]=v.c;
    }
    const json=assembleIds(m,byHash);
    return json==null?null:{json,...meta};
  };
  // Bulutun son hâli: önce hızlı yol; o yol kullanılamıyorsa (null) tam okuma. Zaman aşımı hata olarak döner.
  const readLatest=async(fb,uid)=>{
    const f=await withTimeout(readServerFast(fb,uid),FAST_READ_MS);
    if(f)return f;
    return await withTimeout(readServer(fb,uid),FULL_READ_MS);
  };
  /* Bulut tutarsız ve elde bulutla mutabık bir hâl yokken eski kopyayı yazmadan önce kaç tur
     daha beklendiği. Manifest son birkaç dakikada yazılmışsa başka bir cihaz büyük bir kaydı
     hâlâ gönderiyor olabilir: 8 saniye sonra onun üstüne eski kopyayı yazmak, o cihazın bütün
     yeni seanslarını siliyordu. */
  const healWaits=useRef(0);
  const HEAL_FRESH_MS=3*60*1000, HEAL_MAX_WAITS=20;

  /* ONARIM OKUMASI DÜŞTÜYSE VERİ DEĞİL BAĞLANTI SORUNLUDUR (iPad). Onarımın ilk adımı buluta tam
     okuma. Tablet uykudan yeni döndüyse ya da ağ gidip geliyorsa o okuma Firestore'un çevrimdışı
     hatasıyla (unavailable) hemen düşer ya da hiç dönmez. Eskiden her hata kırmızı "Buluttaki veri
     parçaları tutarsız" olarak gösteriliyordu ve onarım bir daha denenmiyordu: koç verisinin
     bozulduğunu sanıyordu, oysa bağlantı gelince onarım kendiliğinden biterdi. Artık bu hatalarda
     gösterge sarıda kalır, bağlantı yeniden açılır (bkz. kickNetwork) ve onarım HEAL_RETRY_MS sonra
     tekrarlanır. Tutarlı bir hâl gelirse bekleyen deneme iptal olur (clearSettle). */
  const HEAL_RETRY_MS=30000;
  const HEAL_NET_ERR=['timeout','unavailable','deadline-exceeded','cancelled','aborted'];
  const healNetErr=e=>HEAL_NET_ERR.indexOf(e&&e.code)>=0||(typeof navigator!=='undefined'&&navigator.onLine===false);
  const healLater=(fb,uid)=>{
    setStatus('syncing');setSyncErr('');
    if(settle.current)return;
    settle.current=setTimeout(()=>{settle.current=null;healInconsistent(fb,uid);},HEAL_RETRY_MS);
  };

  /* EKSİK PARÇAYI BUL. Buluttaki manifest sağlam ama bazı parçaları yok. Üstüne bir kopya yazmak o kopyadan sonraki her
     düzenlemeyi silerdi; oysa eksik olan çoğu zaman bir iki parçadır ve parça adı içeriğin hash'i olduğu için AYNISI başka
     bir yerde tanınır. Sırayla bakılır: bu oturumda silindiği görülenler, eldeki hâller, tarayıcıdaki emniyet kopyası,
     günlük bulut yedekleri.
       • hepsi bulunursa yalnızca o parçalar geri konur: kayıp yok;
       • bulunmayan kalırsa yalnızca o bölüm en yakın kopyadan tamamlanır (patchGaps), gerisi güncel kalır ve koça
         söylenir. Kayıp büyükse (GAP_MAX) dokunulmaz, aşağıdaki eski adımlar sürer.
     true: iş bitti. */
  const HEAL_BACKUPS=10,HEAL_SRCS=5,GAP_MAX=0.1,HEAL_AGAIN_MS=10*60*1000,RESCUE_MS=120000;
  /* Okunamayan kaydın üstüne yazmadan önce sağlam parçaların kopyası alınır (440 → cloudRescueSave). Alınamazsa hata
     yukarı çıkar ve YAZILMAZ. */
  const saveRescue=async(fb,uid,sv)=>{
    if(!sv.head||!Array.isArray(sv.head.ids))return;
    const r=await withTimeout(cloudRescueSave(fb,uid,sv),RESCUE_MS);
    slog('kurtarma kopyası '+r,'parça='+(sv.own||[]).length+' rev='+sv.head.rev);
  };
  const healGaps=async(fb,uid,sv)=>{
    const m=sv.head,ids=m&&m.ids,byHash=sv.byHash;
    if(!Array.isArray(ids)||!ids.length)return false;
    const need=ids.filter((h,i)=>byHash[h]==null&&ids.indexOf(h)===i),want=new Set(need),srcs=[];
    missing.current={n:need.length,of:ids.length};
    slog('onarım: bulutta eksik parça var','eksik='+need.length+'/'+ids.length+' rev='+m.rev);
    gone.current.forEach((c,h)=>{if(want.delete(h))byHash[h]=c;});
    const scan=async(json,label,keep)=>{
      let k=0;
      (await splitChunksAsync(json)).forEach(p=>{if(want.delete(p.h)){byHash[p.h]=p.c;k++;}});
      if(keep&&srcs.length<HEAL_SRCS)srcs.push({json,label});
      slog('onarım: '+label+' tarandı','bulunan='+k+' kalan='+want.size);
    };
    const seen=new Set();let first=true;
    for(const j of [ancestor.current,lastSynced.current,...Array.from(hist.current.values()).reverse(),...idsJson.current.map(e=>e.json),lsLoad(uid)]){
      if(!want.size)break;
      if(typeof j!=='string'||seen.has(j))continue;
      seen.add(j);await scan(j,'bu cihazdaki kopya',first);first=false;
    }
    // Manifest yeniyse eksik parça hâlâ yolda olabilir: yedekleri indirmeden önce beklenir (aşağıdaki HEAL_FRESH_MS turu).
    const fresh=!!sv.at&&Date.now()-sv.at<HEAL_FRESH_MS&&healWaits.current<HEAL_MAX_WAITS;
    const key=m.rev+'|'+need.length;
    if(want.size&&!fresh&&healTried.current.key===key&&Date.now()-healTried.current.at<HEAL_AGAIN_MS){slog('onarım: yedeklere az önce bakıldı');return false;}
    if(want.size&&!fresh){
      let list=[];
      try{list=(await withTimeout(cloudSnapshotList(fb,uid),FULL_READ_MS)).slice(0,HEAL_BACKUPS);}
      catch(e){if(healNetErr(e))throw e;slog('onarım: yedek listesi okunamadı',(e&&e.code)||(e&&e.message)||'?');}
      for(const b of list){
        if(!want.size)break;
        try{await scan(await withTimeout(cloudSnapshotLoad(fb,uid,b),6*FULL_READ_MS),b.day+' yedeği',true);}
        catch(e){if(healNetErr(e))throw e;slog('onarım: yedek okunamadı',b.day+' '+((e&&e.code)||(e&&e.message)||'?'));}
      }
    }
    if(!currentScope()||offRef.current)return true;
    if(writing.current||queued.current)return false;
    if(!want.size){
      const json=ids.map(h=>byHash[h]).join('');
      let parsed=null;try{parsed=migrate(JSON.parse(json));}catch(e){}
      if(!parsed)return false;
      await sendChunks(fb,uid,need.map(h=>({h,c:byHash[h]})));
      if(!currentScope()||offRef.current)return true;
      slog('onarım: eksik parçaların hepsi aynen geri kondu','adet='+need.length);
      missing.current=null;healWaits.current=0;healClear();
      prevN.current=m.n;lastRev.current=Math.max(lastRev.current,m.rev||0);ready.current=true;
      const back=applyRemote(json,parsed,sv.at||0,m);
      lsSave(uid,json);setSyncErr('');
      if(!back)showConfirmed();
      return true;
    }
    if(ancestor.current==null&&fresh)return false;
    let best=null;
    for(const x of srcs){
      const r=patchGaps(ids,byHash,x.json);
      if(best&&r.dropped>=best.dropped)continue;
      let p=null;try{p=migrate(JSON.parse(r.json));}catch(e){}
      if(p&&hasRealData(p))best={dropped:r.dropped,state:p,label:x.label};
    }
    const loss=best?best.dropped+want.size:0;
    if(!best||loss>Math.max(3,ids.length*GAP_MAX)){slog('onarım: eksik bölüm tamamlanamadı','kalan='+want.size+(best?' bırakılacak='+best.dropped:''));healTried.current={key,at:Date.now()};
      healBest.current=best?{state:best.state,label:best.label,loss,of:ids.length}:null;return false;}
    await saveRescue(fb,uid,sv);
    if(!currentScope()||offRef.current)return true;
    slog('onarım: eksik bölüm kopyadan tamamlandı',best.label+' · '+loss+'/'+ids.length+' parça');
    let st=best.state;
    if(ancestor.current!=null&&hasRealData(dataRef.current))st=mergeCloud(ancestor.current,dataRef.current,st,false).state;
    missing.current=null;healWaits.current=0;healClear();
    dataRef.current=st;lastApplied.current=st;setData(st);
    ready.current=true;lastSynced.current=null;
    healBase.current=m.rev||0;await writeNow();
    if(lastSynced.current!=null)setSyncNote(`Buluttaki kaydın küçük bir bölümü (${loss}/${ids.length} parça) eksikti. O bölüm eldeki en yakın kopyadan (${best.label}) tamamlandı, gerisi güncel hâliyle duruyor. Son değişikliklerini gözden geçir.`);
    return true;
  };
  /* Bulut hiçbir yoldan kurulamadı ve koç bir kopya seçti (688 → HealGate, 430): okunamayan kaydın üstüne o yazılır. */
  const healFrom=async st=>{
    const fb=FB(),u=userRef.current;if(!fb||!u||offRef.current)return'no';
    /* Aynı anda dönen bir onarım turu seçim ekranını yeniden açabilir: bitmesi beklenir, bu iş sürerken yenisi başlamaz. */
    for(let i=0;healing.current&&i<240;i++)await new Promise(r=>setTimeout(r,250));
    if(healing.current||!currentScope()||offRef.current)return'no';
    healing.current=true;
    try{return await healWrite(fb,u,st);}finally{healing.current=false;}
  };
  const healWrite=async(fb,u,st)=>{
    const sv=await withTimeout(readServer(fb,u.uid),FULL_READ_MS);
    if(!currentScope()||offRef.current)return'no';
    if(sv.json!=null){slog('onarım: kayıt bu arada tamamlanmış, seçilen yedek kullanılmadı');await forcePull();return'fixed';}   // başka cihaz onarmış
    await saveRescue(fb,u.uid,sv);
    if(!currentScope()||offRef.current)return'no';
    dataRef.current=st;lastApplied.current=st;setData(st);
    ready.current=true;lastSynced.current=null;healClear();setSyncErr('');missing.current=null;
    slog('onarım: koçun seçtiği yedek buluta yazılıyor');
    healBase.current=sv.mrev;await writeNow();
    return'ok';
  };
  const healUse=async kind=>{
    const st=kind==='best'?healBest.current&&healBest.current.state:(()=>{try{return migrate(JSON.parse(lsLoad(userRef.current.uid)));}catch(e){return null;}})();
    return st?await healFrom(st):'no';
  };
  const healFile=()=>healSv.current?rescueJson(healSv.current):null;
  const healSum=st=>({athletes:st.teams.reduce((n,t)=>n+((t.athletes||[]).length),0),sessions:sesCount(st)});

  // Tutarsız ara durum: sunucuya tekrar bak → düzeldiyse uygula, düzelmediyse yerelden geri yaz.
  const healInconsistent=async(fb,uid)=>{
    if(healing.current||offRef.current)return;
    if(writing.current||queued.current){waitThenHeal(fb,uid);return;}   // yazımımız sürüyor → ara durum bizim, tekrar bekle
    healing.current=true;
    let retry=false;
    try{
      /* Süre sınırı: ölü bağlantıda okuma hiç dönmezse `healing` sonsuza kadar açık kalır ve
         bundan sonraki hiçbir onarım turu başlayamazdı. */
      const sv=await withTimeout(readServer(fb,uid),FULL_READ_MS);
      if(!currentScope()||offRef.current||legacyHandOff(sv.migratedTo))return;   // (finally: healing bırakılır)
      confirmed.current=true;
      const{json,n,rev,at,byRev,mrev}=sv;
      if(json!=null){
        let parsed=null;try{parsed=migrate(JSON.parse(json));}catch(e){}
        if(parsed){
          prevN.current=n;lastRev.current=Math.max(lastRev.current,rev||0);
          ready.current=true;
          const back=applyRemote(json,parsed,at||0,sv);   // onarım turu da yereldeki düzenlemeyi ezmez
          lsSave(uid,json);
          setSyncErr('');missing.current=null;healClear();
          if(!back){showConfirmed();setSyncNote('');}
          return;
        }
      }
      if(await healGaps(fb,uid,sv))return;
      /* Buradan sonrası, ESKİ (üzerine-yazan) şemadan kalmış bozuk bulutlar içindir: hiçbir
         rev'den eksiksiz set çıkmıyor. Bulutu ne olursa olsun ezmeden önce sırayla dene.
         Ne bulunduğunu konsola da yaz — sorun sürerse tanı koymayı kolaylaştırır.
         Aşağıdaki her yazım okunamayan manifestin ÜSTÜNE bilerek yazar: `base` onun rev'idir
         (kural bunu kabul eder) ve kayıt `heal` diye işaretlenir — o manifesti okuyabilmiş
         cihaz (genelde onu yazan) gelen hâli kendi hâliyle birleştirir, olduğu gibi almaz. */
      const revs=Object.keys(byRev||{});
      console.warn('cloud inconsistent · rev sayısı:',revs.length,
        revs.map(r=>r+': '+Object.keys(byRev[r]).length+' parça').join(' | '));

      /* 1) Bu oturumda bulutla mutabık kalınmışsa EKRANDAKİ hâl. Emniyet kopyası ondan
         eskidir (ekrandaki hâl o kopyanın üstüne yapılmış düzenlemeleri de taşır); eskiden
         kopya öne alınıyor ve buluta körlemesine yazılıyordu — o kopyadan sonra yazılan
         seanslar böylece bütün cihazlardan siliniyordu. */
      if(ancestor.current!=null&&hasRealData(dataRef.current)){
        await saveRescue(fb,uid,sv);
        if(!currentScope()||offRef.current)return;
        slog('onarım: ekrandaki hâl buluta yeniden yazılıyor');
        healWaits.current=0;
        ready.current=true;lastSynced.current=null;
        healBase.current=mrev;await writeNow();
        return;
      }
      // Bulutta taze bir yazım yarıda → eski bir kopyayla üstüne yazma, biraz daha bekle.
      if(at&&Date.now()-at<HEAL_FRESH_MS&&healWaits.current<HEAL_MAX_WAITS){
        healWaits.current++;
        slog('onarım: bulut tutarsız ama manifest yeni → başka cihazın yazımı bekleniyor','tur='+healWaits.current);
        healing.current=false;waitThenHeal(fb,uid);return;
      }
      healWaits.current=0;
      /* Parça listesi olan (güncel düzendeki) kayıtta BURADAN SONRASI KENDİLİĞİNDEN YAPILMAZ. Aşağıdaki adımlar eldeki
         kopyayı buluta yazar; o kopya haftalar öncesinden kalmış ya da boş ekrana eklenmiş tek bir sporcu olabilir ve
         buluttaki sağlam parçaların yerine geçerdi. Sağlam parçaların kopyası alınır, seçimi koç yapar (688 → HealGate). */
      if(sv.head&&Array.isArray(sv.head.ids)){
        await saveRescue(fb,uid,sv);
        if(!currentScope()||offRef.current)return;
        let lp=null;try{lp=migrate(JSON.parse(lsLoad(uid)));}catch(e){}
        const b=healBest.current,m=missing.current||{};
        healSv.current=sv;
        setHealInfo({missing:m.n||0,of:m.of||sv.head.ids.length,
          best:b?{label:b.label,loss:b.loss,of:b.of,...healSum(b.state)}:null,
          local:lp&&hasRealData(lp)?healSum(lp):null});
        slog('onarım: seçim koça bırakıldı','eksik='+m.n+'/'+m.of+(b?' en iyi='+b.label+' '+b.loss:''));
        setHealNeed(true);
        setStatus('error');setSyncErr(INCONSISTENT_MSG);
        return;
      }
      // 2) Bu tarayıcıdaki son TUTARLI kopya (ekranda bulutla mutabık bir hâl yoksa).
      const local=lsLoad(uid);
      if(local){
        let lp=null;try{lp=migrate(JSON.parse(local));}catch(e){}
        if(lp&&hasRealData(lp)){
          dataRef.current=lp;lastApplied.current=lp;setData(lp);
          ready.current=true;lastSynced.current=null;
          healBase.current=mrev;await writeNow();                                   // bulutu bu kopyadan yeniden kur
          if(lastSynced.current!=null)setSyncNote('Buluttaki kayıt yarıda kalmıştı; bu cihazdaki son kopyadan geri yüklendi. Son değişikliklerini gözden geçir.');
          return;
        }
      }

      // 3) Ekranda hâlâ gerçek veri duruyorsa onu yaz.
      if(hasRealData(dataRef.current)){
        ready.current=true;lastSynced.current=null;
        healBase.current=mrev;await writeNow();
        return;                                               // hata olduysa writeNow yazdı
      }

      // 4) Son çare: parçaları rev'ler arası birleştirip geçerli JSON çıkarmayı dene.
      const spliced=byRev?spliceRecover(byRev):null;
      if(spliced){
        const sp=migrate(JSON.parse(spliced.json));
        dataRef.current=sp;lastApplied.current=sp;setData(sp);
        ready.current=true;lastSynced.current=null;
        healBase.current=mrev;await writeNow();
        if(lastSynced.current!=null)setSyncNote('Buluttaki kayıt yarıda kalmıştı; veri parçalardan kurtarıldı. En son yaptığın birkaç değişiklik eksik olabilir — kontrol edip Backup al.');
        return;
      }

      slog('onarım: BAŞARISIZ, bulut hiçbir yoldan kurulamadı');
      setStatus('error');setSyncErr(INCONSISTENT_MSG);
    }catch(e){
      console.warn('heal',e);
      const code=(e&&e.code)||(e&&e.message)||'?';
      if(healNetErr(e)){
        slog('onarım: buluta ulaşılamadı → bağlantı yeniden açılıyor, '+Math.round(HEAL_RETRY_MS/1000)+' sn sonra tekrar',code);
        kickNetwork('onarım okuması düştü');
        retry=true;
      }else{slog('onarım: HATA',code);setStatus('error');setSyncErr(INCONSISTENT_MSG);}
    }
    finally{healing.current=false;}
    if(retry)healLater(fb,uid);
  };

  // Ara durumu hemen hata sayma: sarıda bekle, SETTLE_MS sonra sunucuya bak.
  const waitThenHeal=(fb,uid)=>{
    if(settle.current)return;
    setStatus('syncing');setSyncErr('');
    settle.current=setTimeout(()=>{settle.current=null;healInconsistent(fb,uid);},SETTLE_MS);
  };

  // Sunucudan elle çek
  const forcePull=async()=>{
    const fb=FB();const u=userRef.current;if(!fb||!u||offRef.current)return;
    clearSettle();
    setStatus('syncing');
    let pulled=false;
    try{
      const sv=await readLatest(fb,u.uid);   // hızlı yol; olmazsa tam okuma (manifest bozuksa parçalardan kurtarır)
      if(!currentScope()||offRef.current||legacyHandOff(sv.migratedTo))return;
      confirmed.current=true;
      const{json,n,rev,at,found}=sv;
      if(json==null){
        // Parçalar duruyor ama hiçbir tutarlı set çıkmıyor → onarım turu (asla üzerine yazma).
        if(found){await healInconsistent(fb,u.uid);return;}
        // Bulutta gerçekten parça yok; yerel durum korunur.
      }else{
        prevN.current=n;lastRev.current=Math.max(lastRev.current,rev||0);
        ready.current=true;
        const parsed=migrate(JSON.parse(json));
        pulled=applyRemote(json,parsed,at||0,sv);   // elle çekmek de yazılmamış düzenlemeyi silmez, birleştirir
        lsSave(u.uid,json);
      }
      ready.current=true;setSyncErr('');
      if(!pulled)showConfirmed();
    }catch(e){console.warn('forcePull',e);slog('kurtarma çekimi: HATA',(e&&e.code)||(e&&e.message)||'?');
      /* Sunucu yanıt vermedi: hata değil, bağlantı sorunu. Kırmızı yakmak yerine bağlantı
         yeniden açılır; çekim gözcünün bir sonraki turunda tekrarlanır. */
      if(e&&(e.code==='timeout'||e.code==='unavailable')){kickNetwork('sunucudan çekim dönmedi');setStatus('syncing');return;}
      setStatus('error');setSyncErr(e.code||e.message||'unknown');}
  };

  // Auth durumu
  useEffect(()=>{
    const fb=FB();
    if(!fb){setAuthLoading(false);return;}
    fb.auth().getRedirectResult().catch(e=>{
      const m={'auth/unauthorized-domain':'Bu domain Firebase\'de yetkili değil. Authentication → Settings → Authorized domains listesine bu sitenin adresini ekle.',
        'auth/operation-not-allowed':'Google girişi Firebase Console\'da etkin değil.',
        'auth/account-exists-with-different-credential':'Bu e-posta başka bir yöntemle kayıtlı.',
        'auth/network-request-failed':'İnternet bağlantısı hatası.'}[e.code]||(e.code?e.code+': '+e.message:e.message);
      setAuthErr(m);
    });
    return fb.auth().onAuthStateChanged(u=>{
      setAuthLoading(false);
      /* Anonim oturum bu uygulamanın hesabı DEĞİL: burada giriş yalnızca e-posta ya da
         Google ile yapılıyor, anonim girişi kullanan tek yer sporcunun check-in formu.
         Form artık kendi Firebase uygulaması altında çalıştığı için koçun oturumunun
         üstüne yazamıyor; ama bu düzeltmeden ÖNCE formu açmış bir tarayıcıda o anonim
         oturum hâlâ duruyor olabilir. Onu hesap sanıp boş bir kadroyla açılmak yerine
         atıyoruz — kullanıcı giriş ekranını görür, bir kere girer ve slot temizlenir. */
      if(u&&u.isAnonymous){fb.auth().signOut().catch(()=>{});return;}
      if(!u){
        ready.current=false;lastSynced.current=null;ancestor.current=null;prevUid.current=null;prevN.current=0;lastRev.current=0;chunkIds.current=[];curRev.current=null;hist.current.clear();refIds.current.clear();gone.current.clear();oldQueue.current=0;healClear();
        if(timer.current){clearTimeout(timer.current);timer.current=null;}
        clearSettle();
        setData(makeDefault());setStatus('offline');setSyncErr('');setUser(null);
        return;
      }
      if(prevUid.current&&prevUid.current!==u.uid){ready.current=false;lastSynced.current=null;ancestor.current=null;prevN.current=0;lastRev.current=0;chunkIds.current=[];curRev.current=null;hist.current.clear();refIds.current.clear();gone.current.clear();oldQueue.current=0;healClear();setData(makeDefault());}
      prevUid.current=u.uid;
      setUser(u);
    });
  },[]);

  // CANLI DİNLEYİCİ: manifest + parçalar (+ eski formatlardan tek seferlik geçiş)
  useEffect(()=>{
    const fb=FB();if(!fb||!user||legacyOff)return;   // yeni yapıda dinleyici 455-store-v2'de
    /* Dinleyici İKİ sebeple kurulur: hesap değişti (sıfırdan) ya da eskisi ölüp yenisi
       geliyor (yeniden). İkisi aynı şey değil. Yeniden kurarken lastSynced/ancestor'ı
       silmek, o anda gönderilmemiş bir düzenleme varsa onu birleştirilecek tabansız
       bırakıyordu — kurtarma turunun veri kaybettirmesi tam olarak böyle olurdu. Bu yüzden
       hafıza yalnızca hesap gerçekten değiştiğinde temizlenir. */
    const fresh=subFresh.current!==user.uid;
    subFresh.current=user.uid;
    slog('dinleyici: kuruluyor',(fresh?'yeni':'yeniden')+' uid='+user.uid.slice(0,6));
    setStatus('syncing');ready.current=false;confirmed.current=false;
    if(fresh){lastSynced.current=null;ancestor.current=null;prevN.current=0;lastRev.current=0;chunkIds.current=[];idsJson.current=[];skew.current=null;curRev.current=null;hist.current.clear();refIds.current.clear();gone.current.clear();oldQueue.current=0;healClear();}
    docCache.current=new Map();   // yeni dinleyici tüm dokümanları 'eklendi' olarak getirir
    if(timer.current){clearTimeout(timer.current);timer.current=null;}
    clearSettle();
    /* ÜST VERİ DEĞİŞİMLERİNİ DE İSTE. Varsayılan dinleyici yalnızca BELGE içeriği
       değiştiğinde uyanır; "önbellekten geldi → sunucudan geldi" ve "bekleyen yazım var →
       yazım oturdu" geçişleri ise yalnızca ÜST VERİ değişimidir. Bu yüzden istenmedikçe
       haber verilmez — ve cihazın kilitlenmesinin sebebi tam olarak buydu:
       bir anlık görüntü "bekleyen yazım var" diye atlanıyor, o yazımlar sonra oturuyor
       ama içerik aynı kaldığı için dinleyici BİR DAHA HİÇ uyanmıyordu. ready hiçbir
       zaman true olmuyor, ready false olduğu için writeNow ilk satırında dönüyor, hiçbir
       şey yazılamıyor ve gösterge sonsuza kadar sarıda kalıyordu. Firestore'un bekleyen
       yazım kuyruğu IndexedDB'de saklandığı için de sayfayı yenilemek kurtarmıyordu:
       yenilenen sekme aynı kuyrukla açılıp aynı yere düşüyordu. */
    /* KAÇIŞ TURU. Yukarıdaki açılma kontrolü yalnızca YENİ bir anlık görüntü geldiğinde
       çalışır; dinleyicinin bir daha hiç uyanmadığı durum ise tam olarak kurtarmak
       istediğimiz durumdur. O yüzden zamanlayıcıya bağlı: hâlâ hazır değilsek sunucudan
       doğrudan çekmeyi dener. Başarırsa cihaz açılır ve yeşile döner; başaramazsa hata
       kodunu gösterir — ikisi de sessiz sarıdan iyidir. Hazır olana kadar seyrekleşerek
       tekrar dener. */
    const armPendEscape=()=>{
      if(pendTimer.current||ready.current)return;
      const again=()=>{
        pendTimer.current=null;
        if(ready.current)return;
        slog('kurtarma çekimi: deneniyor');
        Promise.resolve(forcePull()).catch(()=>{}).then(()=>{
          if(!ready.current&&!pendTimer.current)pendTimer.current=setTimeout(again,30000);
        });
      };
      pendTimer.current=setTimeout(again,PEND_STUCK_MS+500);
    };
    startedAt.current=Date.now();
    const unsub=fb.firestore().collection(COL).where('userId','==',user.uid)
      .onSnapshot({includeMetadataChanges:true},async snap=>{
        if(!currentScope()||offRef.current)return;
        try{
          const t0=Date.now();   // bu görüntünün İŞLENMESİ ne kadar sürdü (aşağıdaki ölçüm için)
          // Sunucuyla temas var mı? (yazım öncesi güvenlik okumasının gerekip gerekmediğini bu söyler)
          const _cache=!!(snap.metadata&&snap.metadata.fromCache);
          const queryPending=!!(snap.metadata&&snap.metadata.hasPendingWrites);
          /* Bu satır teşhisin kilit taşı: kaynak SUNUCU mu ÖNBELLEK mi? Her anlık görüntü
             sürekli önbellekten geliyorsa cihaz Firestore'a hiç bağlanamıyor demektir ve
             sarıda kalmasının sebebi kodun mantığı değil, taşıma katmanıdır. */
          if(!_cache){sawServer.current=true;lastServerAt.current=Date.now();
            // Bu taşıma gerçekten sunucuya ulaşıyor → bu cihazın seçimi olarak saklansın.
            if(typeof window.__fsTransportWorks==='function')window.__fsTransportWorks();}
          snapCount.current++;lastDocs.current=snap.size;
          /* SADECE DEĞİŞEN DOKÜMAN AÇILIR. Anlık görüntü sorguya uyan TÜM dokümanları taşır
             ve her birinde d.data() çağırmak, dokümanı baştan çözmek demektir: birkaç MB'lık
             bir durum ~200 parçadır, üstüne bir de henüz toplanmamış eskiler biner ve bu iş
             HER yazımın yankısında yeniden yapılırdı. Dinleyicinin zamanla ağırlaşmasının —
             "önce hızlı, bir süre sonra yavaş" — asıl sebebi buydu. Artık yalnızca değişen
             dokümanlar çözülüp elde tutulan haritaya işleniyor; boyutlar tutmazsa (olmaması
             gerekir) harita anlık görüntüden bir kez baştan kuruluyor. */
          const cache=docCache.current;
          snap.docChanges().forEach(ch=>{
            if(ch.type==='removed'){gonePut(cache.get(ch.doc.id));cache.delete(ch.doc.id);}
            else cache.set(ch.doc.id,ch.doc.data());
          });
          if(cache.size!==snap.size){cache.clear();snap.forEach(d=>cache.set(d.id,d.data()));}
          /* Sorgunun bekleyen yazımı artık kullanılmayan bir parçaya ait olabilir.
             Yalnızca sunucu görüntüsünde, manifest VE işaret ettiği bütün parçalar
             tek tek onaylıysa bu beklemeyi yok say. Belge içeriğini tekrar çözme.
             Kendi yazımımızın ara görüntüsünde eski manifest hâlâ durabilir. */
          let _pend=queryPending;
          if(queryPending&&!_cache){
            const mf=cache.get(user.uid);
            if(mf&&Array.isArray(mf.ids)&&mf.ids.length&&(writeAcked.current||mf.rev===curRev.current)){
              const need=new Set(mf.ids.map(h=>chunkDocId(user.uid,h)));
              need.add(user.uid);
              snap.forEach(d=>{
                if(d.metadata&&d.metadata.hasPendingWrites===false&&d.metadata.fromCache===false)need.delete(d.id);
              });
              _pend=need.size>0;
            }
          }
          slog('snap',(_cache?'ÖNBELLEK':'SUNUCU')+' dok='+snap.size+(_pend?' bekleyen-yazım':queryPending?' yalnızca eski parça bekliyor':''));
          fromServer.current=!_cache;
          confirmed.current=!_cache&&!_pend;
          if(confirmed.current&&writeAcked.current)netKick.current.n=0;
          if(!confirmed.current)setStatus(s=>s==='synced'?'syncing':s);
          /* Kendi yazımımızın yankısı atlanır — ama sonsuza kadar değil. Yukarıdaki
             üst veri aboneliği normalde yazım oturur oturmaz bizi uyandırır. Uyandırmıyorsa
             (kuyrukta oturmayan bir kayıt kalmışsa) cihazı ölü bırakmaktansa, bir süre sonra
             bu görüntüden AÇILIR: veriyi okur, ready olur, uygulama yeniden yazabilir hâle
             gelir. Yeşil yakılmaz — bu hâl henüz bulutta değil, ekranda.

             AMA "BEKLEYEN YAZIM VAR" GÖRÜNTÜNÜN TAMAMI İÇİN SÖYLENİR, MANİFEST İÇİN DEĞİL.
             `snap.metadata.hasPendingWrites`, sorguya uyan dokümanlardan HERHANGİ BİRİNDE
             oturmamış bir yerel yazım varsa doğrudur: yarıda kalmış bir turun parçası, çöp
             toplayıcının sildiği bir doküman, cebe girerken kesilen bir commit… Oysa durumu
             çeviren tek şey manifesttir. Eskiden bu ayrım yoktu: bu cihazın tek bir oturmamış
             yazımı varken gelen HER görüntü — içinde masaüstünün yepyeni manifesti dursa
             bile — "kendi yankımız" sayılıp atlanıyordu. Telefonun, bilgisayarda yazılan
             antrenmanı ekranda hiç göstermemesinin sebebi buydu; üstelik görüntüler gelmeye
             devam ettiği için gözcünün "sunucudan ses yok" dalı da hiç açılmıyordu, yani
             cihazı bu körlükten çıkaracak kimse yoktu.
             Ayrım manifestin KİMİN olduğuna bakılarak yapılır: rev'i bu cihazın yazdığı
             rev'lerden biriyse görüntü gerçekten kendi yankımızdır ve eskisi gibi atlanır;
             değilse bulutta BAŞKA bir cihazın hâli duruyor demektir ve okunmalıdır. Yeşil
             yine yakılmaz (fromPending) — kendi yazımımız hâlâ yolda. */
          if(_pend){
            if(!pendSince.current)pendSince.current=Date.now();
            const mf=cache.get(user.uid);
            const mfMine=!mf||typeof mf.rev!=='number'||myRevs.current.has(mf.rev);
            if(mfMine){
              if(ready.current){slog('snap: atlandı (kendi yankımız)');return;}
              if(Date.now()-pendSince.current<PEND_STUCK_MS){
                slog('snap: atlandı (kendi yankımız, henüz hazır değiliz)');
                armPendEscape();
                return;
              }
              slog('snap: bekleyen yazım oturmuyor → yine de okunuyor');
            }else{
              slog('snap: bekleyen yazımımız var, ama manifest başka cihazın → okunuyor','rev='+mf.rev);
              if(pendTimer.current){clearTimeout(pendTimer.current);pendTimer.current=null;}
            }
            fromPending.current=true;   // bu turda yeşil yakma, lastSynced'i buradan kurma
          }else{pendSince.current=0;fromPending.current=false;
            if(pendTimer.current){clearTimeout(pendTimer.current);pendTimer.current=null;}}
          let manifest=null,url=null,icerik=null;const chunkDocs=[];const ids=[];const oldDocs=[];
          cache.forEach((v,docId)=>{if(!v)return;
            if(docId===user.uid&&(Array.isArray(v.ids)||typeof v.n==='number'))manifest=v;   // manifest
            else if(typeof v.c==='string'){chunkDocs.push(v);              // parça (yeni: h, eski: i+rev)
              ids.push({id:docId,rev:(typeof v.rev==='number')?v.rev:0});}
            else if(typeof v.url==='string')url=v.url;                     // eski: Storage pointer
            else if(typeof v.icerik==='string')icerik=v.icerik;           // eski: tek-doküman
            else oldDocs.push(v);});                                       // eski: per-entity
          chunkIds.current=ids;                      // artık gösterilmeyenleri sonra bedelsiz silebilmek için
          const chunks=groupChunks(chunkDocs);       // eski düzen: rev → {i: parça}
          const byHash=indexByHash(chunkDocs);       // yeni düzen: hash → içerik
          if(manifest){
            /* Taşınmış eski yapı: hiçbir şey birleştirilmez, uygulanmaz, yazılmaz (bkz. legacyLock).
               Sunucu çalışma alanının taşınmadığını söylemişse (yarım kalmış taşıma) eski veri
               bugünkü gibi gösterilir; yazımları kurallar reddeder. */
            if(legacyHandOff(manifest.migratedTo))return;
            if(manifest.migratedTo)slog('eski yapı taşınmış ama çalışma alanı taşınmamış görünüyor → eski veri gösteriliyor (yazılamaz)');
            /* AYNI MANİFEST → AYNI DİZGİ. Parça adları içeriğin hash'i olduğundan bir
               manifestin id listesi, birleşecek dizginin birebir kimliğidir: liste aynıysa
               birleşecek şey de aynıdır. Bu bir tahmin değil, içerik adreslemenin kendisi —
               aynı listeyle farklı bir durum birleşemez.
               Son iki hâl saklanır, çünkü bir yazım birden çok commit'tir: önce parçalar,
               sonra manifest. Arada bulut BİZİM ürettiğimiz bir ara hâli gösterir (parçalar
               yeni, manifest hâlâ eski) ve dinleyici onu da, ardından gelen asıl yankıyı da
               görür. Eskiden ikisi için de birkaç MB'lık dizgi baştan birleştirilip baştan
               karşılaştırılıyordu; düzenleme başına ödenen en büyük kalemlerden biriydi.
               İkisi de artık hatırlanan dizgiye düşüyor — hiç birleştirme yok — ve aşağıdaki
               `json===lastSynced` karşılaştırması aynı dizgi NESNESİ üzerinden yapıldığı için
               bedelsiz. Uzak bir cihazın yazdığı yeni bir hâl listede olmadığından her zaman
               normal yoldan birleştirilir: hiçbir uzak değişiklik bu yüzden atlanmaz. */
            const idsKey=Array.isArray(manifest.ids)?manifest.ids.join('|'):null;
            const hit=idsKey!=null?idsJson.current.find(e=>e.key===idsKey):null;
            /* Sunucuda eksik parçalar. Silindiğini bu oturumda gördüysek içeriği elimizde: hemen tamamlanır. */
            const miss=idsKey!=null?manifest.ids.filter(h=>byHash[h]==null):[];
            miss.forEach(h=>{if(gone.current.has(h))byHash[h]=gone.current.get(h);});
            let json=hit?hit.json:assembleFrom(manifest,byHash,chunks);
            if(json!=null){missing.current=null;
              if(!miss.length)refPut(manifest.rev,manifest.ids);
            }
            if(!hit&&idsKey!=null&&json!=null)idsJson.current=[{key:idsKey,json},idsJson.current[0]].filter(Boolean);
            /* Bu manifestin içeriği elimizde, ama sunucunun gösterdiği parçalardan biri eksik:
               öteki cihazlar onu okuyamıyor. Eksikleri geri yükle (bkz. repairChunks). Yalnızca
               sunucudan gelen, bekleyen yazımı olmayan bir görüntüde sorulur — önbellekteki ya da
               yarıda kalmış bir görüntüde parça henüz gelmemiş olabilir. */
            if(miss.length&&json!=null&&!_cache&&!_pend&&!writing.current&&!queued.current)repairChunks(fb,user.uid,json,miss);
            let healed=null;
            if(json==null){
              // Manifest ile parçalar tutuşmuyor (yarıda kalmış eski yazım) → parçalardan kurtar.
              // Sunucu henüz tüm parçaları göndermediyse (fromCache) kurtarmaya kalkma, bekle.
              if(snap.metadata&&snap.metadata.fromCache){slog('snap: manifest/parça tutmuyor, önbellek → bekleniyor');armPendEscape();return;}
              // Kendi çok-batch'li yazımımız hâlâ uçuşta → bu ara durumu biz üretiyoruz, bekle.
              if(writing.current||queued.current){slog('snap: ara durum, kendi yazımımız uçuşta → bekleniyor');armPendEscape();return;}
              slog('snap: manifest/parça tutmuyor → onarılıyor');
              healed=assembleAny(chunks);
              if(!healed){waitThenHeal(fb,user.uid);return;}   // ara durum olabilir → sarıda bekle, sonra onar
              json=healed.json;
              try{await fb.firestore().collection(COL).doc(user.uid).set({userId:user.uid,n:healed.n,rev:healed.rev,st:srvStamp()});}catch(e){console.warn('manifest heal',e);}
            }
            if(!currentScope()||offRef.current)return;
            clearSettle();   // tutarlı hâl geldi → bekleyen onarım turuna gerek yok
            if(!ready.current)slog('snap: HAZIR (manifest okundu)');
            /* SAAT FARKINI KENDİ YAZIMIMIZIN YANKISINDAN ÖLÇ. Manifestteki rev, onu yazan
               cihazın kendi Date.now()'ıdır; st ise aynı yazımın SUNUCUDAKİ saatidir. İkisi
               yalnızca yazan cihaz BİZSEK kıyaslanabilir — o zaman fark, bu cihazın saatinin
               sunucudan ne kadar sapmış olduğunu verir. Başka bir cihazın rev'i bize bir şey
               söylemez, bu yüzden ölçüm yalnızca kendi rev'lerimizden yapılır. */
            const mAt=stampMs(manifest.st);
            if(mAt&&typeof manifest.rev==='number'&&myRevs.current.has(manifest.rev))
              skew.current=mAt-manifest.rev;
            ready.current=true;prevN.current=healed?healed.n:manifest.n;
            const mrev=healed?healed.rev:manifest.rev;
            const meta=healed?{rev:mrev}:manifest;
            lastRev.current=Math.max(lastRev.current,mrev||0);
            /* KENDİ ESKİ YAZIMIMIZIN YANKISI. Takılan bir tur bırakılıp yerine yenisi yazdığında
               eski turun manifesti sonradan gelebilir. Onun içeriği ekrandaki hâlin bir ÖNCEKİ
               adımıdır; "uzak hâl" diye birleştirilirse aynı alanın eski ve yeni değeri çakışır
               ve yazılan son harfler geri alınabilirdi. Ekrandaki hâl ondan türediği için yalnızca
               hangi rev'in üstünde durduğumuz güncellenir.
               Yeni yazımımız hiç oturmadıysa (bekleyen yazım kalmadı, onay da gelmedi → kural
               reddetti) bulutta duran bu eski hâldir: gözcü ekrandakini onun üstüne yeniden yazsın. */
            if(typeof mrev==='number'&&myRevs.current.has(mrev)&&mrev<lastRev.current&&json!==lastSynced.current){
              if(!_pend&&!writeAcked.current&&!writing.current){
                slog('snap: son yazımımız buluta oturmadı → bulutta kendi eski hâlimiz var, yeniden yazılacak','rev='+mrev);
                lastSynced.current=json;ancestor.current=json;curRev.current=mrev;histPut(mrev,json);
                writeAcked.current=true;dirty.current=true;
              }else slog('snap: kendi eski yazımımızın yankısı → atlandı','rev='+mrev);
              return;
            }
            if(json===lastSynced.current){
              if(typeof mrev==='number'){curRev.current=mrev;histPut(mrev,json);}
              if(!_pend)oldQueue.current=0;
              // Kendi yazımımızın yankısı: bulut onu gösterdiğine göre artık ortak atadır
              // ve onay beklemesi de bitmiştir — bulutta duran şey bu.
              ancestor.current=json;writeAcked.current=true;
              // Yerelde henüz yazılmamış değişiklik varken YEŞİL YAKMA
              if(!dirty.current&&!writing.current&&!fromPending.current){showConfirmed();setSyncErr('');}
              return;
            }
            let parsed;try{parsed=migrate(JSON.parse(json));}catch(e){return;}  // tutarsız → bekle
            lsSave(user.uid,json);   // cihazda emniyet kopyası: bulut bir daha okunamazsa buradan dönülür
            /* ÖNCEKİ OTURUMDAN BEKLEYEN KENDİ KAYDIMIZ. Sayfa internetsizken düzenlenip kapatılmış; ekrana gelen bu kayıt
               BULUTTA DEĞİL, cihazın kuyruğunda. "Bulutla mutabık hâl" sayılırsa sunucu onu reddettiğinde (arada başka
               cihaz yazmış) görünen eski hâl ya da öteki cihazın kaydı düzenlemenin yerine geçerdi. Ortak ata, onun
               dayandığı kayıttır; kendisi de henüz onaylanmamış yazımımızdır. */
            let mineQueued=false;
            if(_pend&&!healed&&!oldQueue.current&&!dirty.current&&!writing.current&&typeof mrev==='number')
              snap.forEach(d=>{if(d.id===user.uid&&d.metadata&&d.metadata.hasPendingWrites===true)mineQueued=true;});
            if(mineQueued)learnBase(manifest);
            else if(oldQueue.current&&mrev!==oldQueue.current&&!_pend){
              slog('önceki oturumun bekleyen kaydı buluta girmemiş → düzenleme birleştirilip yeniden yazılacak');
              oldQueue.current=0;writeAcked.current=true;dirty.current=true;
            }
            const back=applyRemote(json,parsed,mAt,meta);   // yerel düzenleme varsa birleştirir, ezmez
            if(mineQueued&&!back){
              const b=hist.current.get(manifest.base);
              if(b!=null){oldQueue.current=mrev;myRevs.current.add(mrev);ancestor.current=b;writeAcked.current=false;}
            }
            setSyncErr('');
            /* ZİNCİRİN NEREDE GEÇTİĞİNİ ÖLÇ. "Telefonda geç görünüyor" tek bir belirti ama
               arkasında iki ayrı süre var ve bunlar birbirinden ayrılmadan hiçbir düzeltme
               doğrulanamaz:
                 ağ     = uzak yazım SUNUCUYA işlendiği andan bu cihazın onu eline aldığı ana
                          kadar geçen süre (taşıma/dinleyici katmanı),
                 işleme = görüntüyü çözüp birleştirip ekrana koymak (bu cihazın CPU'su).
               Ağ ölçümü ortak bir saat ister: uzak manifestin sunucu damgası, bu cihazın
               saatiyle ancak ölçülmüş fark (skew) üzerinden kıyaslanabilir. Fark yalnızca
               kendi yazımımızın yankısından öğrenilir, o yüzden hiç yazmamış bir cihazda ağ
               süresi bilinmez ve basılmaz — uydurulmuş bir sayı basmaktansa boş bırakılır. */
            const netMs=(mAt&&skew.current!=null)?Math.round(Date.now()+skew.current-mAt):-1;
            slog('snap: uzak hâl uygulandı',
              (netMs>=0?'ağ='+netMs+'ms ':'')+'işleme='+(Date.now()-t0)+'ms '+
              (back?'geri yazılacak var':(fromPending.current?'(bekleyen yazım var, sarı kalıyor)':_cache?'sunucu bekleniyor':'→ YEŞİL')));
            if(!back&&!fromPending.current)showConfirmed();   // geri yazılacak varsa yeşili yazım turu yakar
            if(url||icerik||oldDocs.length)cleanupLegacy(fb,user.uid);
          }else if(chunkDocs.length){
            // Parçalar var ama manifest yok (ilk yazım yarıda kalmış ya da manifest silinmiş).
            // "Bulut boş" sanıp üzerine yazmak veriyi uçururdu → parçalardan kurtar, manifesti tazele.
            if(snap.metadata&&snap.metadata.fromCache){slog('snap: manifest yok, önbellek → bekleniyor');armPendEscape();return;}
            if(writing.current||queued.current){slog('snap: manifest yok, kendi yazımımız uçuşta → bekleniyor');armPendEscape();return;}
            slog('snap: manifest yok → parçalardan kurtarılıyor');
            const rec=assembleAny(chunks);
            if(!rec){waitThenHeal(fb,user.uid);return;}
            clearSettle();ready.current=true;prevN.current=rec.n;lastRev.current=Math.max(lastRev.current,rec.rev||0);
            try{await fb.firestore().collection(COL).doc(user.uid).set({userId:user.uid,n:rec.n,rev:rec.rev,st:srvStamp()});}catch(e){console.warn('manifest heal',e);}
            if(!currentScope()||offRef.current)return;
            let back=false;
            if(rec.json!==lastSynced.current){
              let parsed;try{parsed=migrate(JSON.parse(rec.json));}catch(e){return;}
              back=applyRemote(rec.json,parsed,0,{rev:rec.rev});
            }else{curRev.current=rec.rev;histPut(rec.rev,rec.json);}
            setSyncErr('');
            // Yerelde yazılmamış değişiklik varken yeşil yakma
            if(!back&&!dirty.current&&!writing.current&&!fromPending.current)showConfirmed();
          }else if(oldDocs.length){
            // GEÇİŞ: eski per-entity → parçalı
            ready.current=true;const state=stateFromOldDocs(oldDocs);dataRef.current=state;lastApplied.current=state;setData(state);
            if(hasRealData(state)){lastSynced.current=null;await writeNow();if(lastSynced.current!=null)await cleanupLegacy(fb,user.uid);}
            else lastSynced.current=ser(state);
            showConfirmed();
          }else if(icerik!=null){
            // GEÇİŞ: ara {icerik} → parçalı
            ready.current=true;let parsed;try{parsed=migrate(JSON.parse(icerik));}catch(e){parsed=makeDefault();}
            dataRef.current=parsed;lastApplied.current=parsed;setData(parsed);
            if(hasRealData(parsed)){lastSynced.current=null;await writeNow();if(lastSynced.current!=null)await cleanupLegacy(fb,user.uid);}
            else lastSynced.current=ser(parsed);
            showConfirmed();
          }else if(url){
            // GEÇİŞ: eski Storage pointer → veriyi indirip parçalıya taşımayı DENE
            ready.current=true;
            try{
              const json=await tryDownload(url);
              if(!currentScope()||offRef.current)return;
              lastSynced.current=null;const parsed=migrate(JSON.parse(json));dataRef.current=parsed;lastApplied.current=parsed;setData(parsed);
              await writeNow();if(lastSynced.current!=null)await cleanupLegacy(fb,user.uid);
              showConfirmed();
            }catch(e){
              // Storage'dan indirilemedi (403 vb.) → default'u YAZMA (pointer'ı ezme); kullanıcı backup import etsin
              lastSynced.current=ser(dataRef.current);
              setStatus('error');
              setSyncErr('Eski verin önceki sürümde Firebase Storage\'a kaydedilmiş ve oradan indirilemiyor. Kurtarmak için: Firebase Console → Storage → Files → users/'+user.uid+'/state.json dosyasını indir, sonra bu uygulamada Backup → "Load Backup" ile o dosyayı içe aktar. İçe aktarınca veri otomatik olarak yeni (parçalı) sisteme kaydedilir.');
            }
          }else{
            // Bulutta hiç veri yok
            if(snap.metadata&&snap.metadata.fromCache){slog('snap: bulut boş görünüyor, önbellek → sunucu bekleniyor');armPendEscape();return;}
            slog('snap: bulutta veri yok');
            ready.current=true;
            if(hasRealData(dataRef.current)){lastSynced.current=null;await writeNow();}
            else{lastSynced.current=ser(dataRef.current);showConfirmed();}
          }
        }catch(e){console.warn('sync',e);slog('snap: HATA',(e&&e.code)||(e&&e.message)||'?');
          setStatus('error');setSyncErr(e.code||e.message||'unknown');}
      },err=>{console.warn('sync sub',err);slog('dinleyici: HATA',(err&&err.code)||(err&&err.message)||'?');
        /* DİNLEYİCİ ÖLDÜ. Eskiden burada yalnızca kırmızı yakılıyordu ve abonelik bir daha
           hiç kurulmuyordu: cihaz, sayfa yenilenene kadar ne uzak değişikliği görüyor ne de
           yazabiliyordu. İzin hatası gerçekten kalıcıdır (kural sorunu, tekrar denemek
           faydasız); gerisi geçicidir ve gözcü kısa süre sonra yeniden abone eder. */
        const c=(err&&err.code)||'';
        setSyncErr(err.code||err.message||'unknown');
        if(c==='permission-denied'){setStatus('error');return;}
        setStatus('syncing');resub.current=Date.now();});
    return ()=>{clearSettle();if(pendTimer.current){clearTimeout(pendTimer.current);pendTimer.current=null;}
      pendSince.current=0;fromPending.current=false;unsub();};
  },[user,subTick,legacyOff]);

  /* Bekleyen görselleri buluta taşı — senkronlanan JSON küçük kalsın.
     Storage kapalıyken çekilen fotoğraf cihazda `local:` tutamağıyla duruyor; bulut
     açılınca (kurallar yayınlanınca / ağ dönünce) burada Storage'a yükleniyor ve
     durumdaki tutamak gerçek URL ile değişiyor, böylece diğer cihazlarda da görünüyor.
     Eski sürümlerden kalan gömülü base64 de aynı geçişte dışarı alınıyor. */
  const lifting=useRef(false);
  /* Kurtarma: cihazda dosyası olan her `local:` tutamağı, buluta hiç dokunmadan durumun
     içine geri yazılır. Yükleme turunu beklemez — fotoğraf, veri gelir gelmez görünür.
     Tur her düzenlemeden sonra yeniden koşar (buluttan yeni bir tutamak inmiş olabilir),
     ama artık bir bedeli yok: `restoredLocalMedia` geri yazacak bir şey bulmazsa durumun
     KENDİSİNİ döndürür — kopya yok, tarama dışında iş yok. Eskiden burada her seferinde
     durumun tamamı JSON'dan geçirilip klonlanıyor, klon dolaşılıyor, görselleri sayılıp
     konsola basılıyordu; başka bir cihazda çekilmiş tek bir fotoğraf bile bunu kalıcı
     hâle getiriyordu (o tutamak hiçbir zaman çözülmez), yani her düzenlemeden yarım
     saniye sonra ekran bir kez donuyordu.
     Tarayıcının boş anına bırakılır: kurtarılacak bir şey varsa bir kare sonra da orada.
     Cihazın deposunda tek bir dosya bile yoksa tarama hiç başlamaz: geri konacak bir şey
     olmadığı zaten biliniyor, dolayısıyla durumun tamamını dolaşmanın karşılığı yok. Depo
     ilk render'dan ÖNCE belleğe alınıyor (lmPreload) ve sonradan eklenen her fotoğraf oraya
     da yazılıyor, yani boş olması "henüz okunmadı" değil, "yok" demektir. Fotoğraf çekmemiş
     bir telefonda her düzenleme ve her uzak görüntü başına bir tam ağaç gezintisi eksilir. */
  useEffect(()=>{
    if(!user)return;
    const HAS_IDLE=typeof requestIdleCallback==='function'&&typeof cancelIdleCallback==='function';
    let idle=0;
    const run=()=>{
      if(!_lmCache.size)return;               // this device holds no file → nothing to put back
      const cur=dataRef.current;
      const out={restored:0,missing:0};
      const next=restoredLocalMedia(cur,out);
      if(next===cur)return;                   // nothing this device can put back → no copy, no render
      dataRef.current=next;setData(next);     // restored handles are gone → this cannot loop
      console.log('media:',out.restored+' restored from this device,',out.missing+' still pointing at a file this device does not have',mediaReport(next));
    };
    const t=setTimeout(()=>{
      idle=HAS_IDLE?requestIdleCallback(run,{timeout:2000}):setTimeout(run,0);
    },500);
    return()=>{clearTimeout(t);if(!idle)return;
      if(HAS_IDLE)cancelIdleCallback(idle);else clearTimeout(idle);};
  },[user,data]);
  useEffect(()=>{
    const fb=FB();if(!fb||!user)return;
    const run=async()=>{
      if(lifting.current||!ready.current||writing.current||liftPaused())return;
      const before=dataRef.current;
      if(!hasPendingMedia(before))return;
      lifting.current=true;
      try{
        /* Taşınan dosyaların adresleri, tur sürerken yapılan düzenlemeler ezilmeden EN SON hâle
           işlenir (bkz. liftLocalMedia / swapStrings). */
        const swaps=await liftLocalMedia(before,fb,user.uid);
        if(currentScope()&&swaps&&swaps.size){
          slog('medya: buluta taşındı','adet='+swaps.size);
          setData(prev=>swapStrings(prev,swaps));
        }
      }catch(e){console.warn('media lift',e);}
      lifting.current=false;
    };
    const first=setTimeout(run,4000);          // ilk bulut yüklemesi otursun
    const iv=setInterval(run,5*60*1000);       // kalan varsa arada bir yeniden dene
    return()=>{clearTimeout(first);clearInterval(iv);};
  },[user,scope]);

  // Sekme gizlenince/kapatılınca bekleyen yazmayı gönder
  useEffect(()=>{
    const fb=FB();if(!fb||!user||legacyOff)return;   // yeni yapıda bekleyen yazım yok: her değişiklik anında gider
    const flush=()=>{
      if(timer.current){clearTimeout(timer.current);timer.current=null;}
      /* Sayfa kapanıyor/gizleniyor ve yazım hâlâ sunucu okumasını bekliyor: düzenleme henüz
         kuyrukta değil. O okuma bırakılır (geç dönerse stale) ve hâl doğrudan kuyruğa yazılır. */
      if(preRead.current&&writing.current){
        preRead.current=false;writeGen.current++;writing.current=false;queued.current=false;
        slog('write: sayfa kapanıyor → ön-okuma bırakıldı, doğrudan kuyruğa');
      }
      writeNow(true);lsFlush();};
    /* Sekme gizliyken (telefon cebe girdiğinde) dinleyici uykuya alınabilir; ağ da kopmuş
       olabilir. İkisinde de "sunucuyla temasım var" güvencesi düşer: dönüşteki ilk yazım,
       arada başka cihaz yazmış mı diye önce sunucuya bakar.

       AMA HER SEKME DEĞİŞİMİ BİR ARA DEĞİLDİR. Bu güvence eskiden sekme her gizlendiğinde
       düşüyordu; masaüstünde başka bir pencereye bakıp dönmek bile buna giriyordu ve
       dönüşteki İLK yazım, iki sunucu okumasını beklemeden yola çıkamıyordu. Koçun
       masaüstünde tarif ettiği "bir şey yazınca uzun uzun sarıda kalıyor" tam olarak buydu:
       gecikme ağdan değil, her alt+tab'ın açtığı bu okumalardan geliyordu.
       Kısa bir gizlenmede dinleyici zaten ayaktadır ve arada bir yazım olsaydı görürdük;
       o yüzden güvence yalnızca GERÇEK bir aradan sonra düşer. */
    const HIDE_GAP_MS=20000;
    let hidAt=0;                       // sekme ne zaman gizlendi (0 = görünür)
    const offline=()=>{fromServer.current=false;confirmed.current=false;setStatus(s=>s==='synced'?'syncing':s);};
    /* TAKILAN YAZIMI BIRAK. Bir yazım, ağ "açık görünüp" veri geçirmediğinde sonuçlanmadan
       asılı kalabilir. Kilit (writing) o yazım bitene kadar başka yazıma izin vermediği için
       tek bir asılı tur, cihazı kalıcı olarak sarıda bırakıyordu: yeni düzenlemeler yalnızca
       sıraya giriyor, hiçbiri buluta çıkmıyordu. Belli bir süreden sonra o tur bırakılır —
       sıra numarası ilerletildiği için geç de olsa dönerse hiçbir şeye dokunamaz — ve
       yerine yenisi başlatılır. Bulut için bir riski yok: parça adları içerik hash'i,
       manifest rev'i de daima artıyor, yani en son yazan tur kazanır. */
    const unstick=()=>{
      if(!writing.current)return false;
      if(Date.now()-writeStarted.current<WRITE_STUCK_MS)return false;
      console.warn('sync: write stuck, retrying');slog('gözcü: takılan yazım bırakıldı');
      writeGen.current++;writing.current=false;queued.current=false;
      return true;
    };
    /* DÖNÜŞ SINAVI — "masaüstünde değiştirdim, telefonda geç göründü"ün asıl sebebi.
       Yukarıdaki dönüş turu yalnızca BU cihazın gönderemediği yazımı kurtarıyordu; bu
       cihazın ALAMADIĞI değişiklik için hiçbir şey yapmıyordu. Oysa telefon cepteyken
       olan tam olarak şu: tarayıcı sekmeyi dondurur, Firestore'un akışı sessizce ölür ve
       geri dönüldüğünde cihaz "hazır ve temiz" görünür — ready true, yazılacak bir şey yok.
       Gözcünün dinleyiciyi tazeleyen dalı ise yalnızca BEKLERKEN (hazır değil / yazılmamış
       değişiklik var / onay bekleniyor) çalışır; temiz ve senkron görünen bir cihaz o dalın
       hiçbir şartını sağlamaz. Yani ölü akışı fark edecek kimse kalmıyordu: telefon, koç
       kendisi bir şey yazana kadar masaüstündeki değişikliği HİÇ görmüyor, ekranda eski
       hâli tutuyordu. Gecikmenin kaynağı ağ değil, sorulmayan soruydu.
       Dönüşte tek bir doküman — manifest — doğrudan sunucudan okunur. Cevap üç şeyi birden
       söyler: taşıma ayakta mı, bulutta bizden yeni bir hâl var mı, yok mu.
         • rev bizimkinden yeniyse → dinleyici geride kalmış, hemen çekilir;
         • rev aynıysa → gerçekten günceliz, hiçbir şey yapılmaz (boş yazım/okuma yok);
         • okuma hiç dönmezse → akış ölü, dinleyici tazelenir.
       Bedeli, yirmi saniyeden uzun bir aradan sonra TEK doküman okuması. Veri güvenliği
       açısından da yeni bir yol açmaz: çekim, her zamanki gibi applyRemote üzerinden
       birleştirir — yereldeki yazılmamış düzenlemeyi ezmez. */
    let checking=false;
    const checkLive=async()=>{
      const fb2=FB(),u=userRef.current;
      if(checking||!ready.current||!fb2||!u||netKick.current.off)return;
      if(typeof navigator!=='undefined'&&navigator.onLine===false)return;
      checking=true;
      try{
        const d=await withTimeout(fb2.firestore().collection(COL).doc(u.uid).get({source:'server'}),SERVER_READ_MS);
        sawServer.current=true;lastServerAt.current=Date.now();
        const v=d.exists?d.data():null;
        const rev=(v&&typeof v.rev==='number')?v.rev:0;
        // "Daha büyük" değil "başka" rev: saati geride olan bir cihazın yazımı küçük rev taşır.
        if(rev&&rev!==(curRev.current||0)&&!myRevs.current.has(rev)){
          slog('dönüş sınavı: bulutta başka bir hâl → çekiliyor','rev='+rev);
          await forcePull();
          /* Dinleyici bu hâli getirmemişti: akışı ölü. Yeniden abone olmak aynı ölü bağlantıyı
             kullanırdı; bağlantının kendisi yeniden açılır ki sonraki değişiklikler de gelsin. */
          kickNetwork('dinleyici bulutun son hâlini getirmemiş');
        }
        else{
          if(currentScope()&&rev===(curRev.current||0)&&!(d.metadata&&d.metadata.hasPendingWrites)){
            confirmed.current=true;
            if(statusRef.current==='syncing'&&!dirty.current&&!writing.current&&!queued.current)showConfirmed();
          }
          slog('dönüş sınavı: güncel','rev='+rev);
        }
      }catch(e){
        /* Sunucu yanıt vermedi: bağlantı ölü ya da taşıma bu ağda geçmiyor. Önce bağlantının
           kendisi yeniden açılır (bkz. kickNetwork); dinleyiciyi de tazelemek hafızayı silmez
           (hesap değişmediği için "yeniden" kurulum), yani gönderilmemiş bir düzenleme tabansız kalmaz. */
        slog('dönüş sınavı: sunucuya ULAŞILAMADI → bağlantı yeniden açılıyor',(e&&e.code)||(e&&e.message)||'?');
        const k=kickNetwork('dönüş sınavı sunucuya ulaşamadı');
        if(k)k.then(()=>setSubTick(n=>n+1));else setSubTick(n=>n+1);
      }
      checking=false;
    };
    /* Telefon geri açıldığında: cepteyken bağlantı kopmuş, dinleyici uyutulmuş, bekleyen
       yazım askıda kalmış olabilir. Eskiden dönüş için hiçbir şey yapılmıyordu — koç
       uygulamayı açıyor, gösterge sarıda kalıyor ve ancak sayfayı yenileyince düzeliyordu.
       Artık dönüşte takılan tur bırakılıp bekleyen değişiklik yeniden gönderiliyor. */
    const resume=e=>{
      const gap=hidAt?Date.now()-hidAt:0;
      hidAt=0;
      slog('uygulamaya dönüldü',gap?('ara='+Math.round(gap/1000)+'sn'):'');
      // Uzun bir aradan sonra: dönüşteki ilk yazım, arada başka cihaz yazmış mı diye baksın.
      if(gap>=HIDE_GAP_MS||typeof navigator!=='undefined'&&navigator.onLine===false)fromServer.current=false;
      const freed=unstick();
      /* Uzun bir aradan dönüşte bekleyen iş varsa (onaylanmamış yazım, yazılmamış düzenleme,
         hazır olamamış dinleyici) bağlantı sınanmadan yeniden açılır: uykudan dönen tabletin
         bağlantısının ölü olma ihtimali en yüksek olan an budur ve bekleyen yazım ancak canlı
         bir bağlantıdan gidebilir. Yazım, yeni bağlantı açıldıktan sonra başlatılır. */
      const busy=!writeAcked.current||dirty.current||!ready.current||freed;
      const k=(gap>=HIDE_GAP_MS&&busy)?kickNetwork('uygulamaya dönüldü, bekleyen iş var'):false;
      const go=()=>{if(freed||dirty.current)writeNow();};
      if(k)k.then(go);else go();
      lsFlush();
      /* Ağ geri geldiğinde ve sayfa geri gösterildiğinde ara ölçülemez (sekme hiç
         gizlenmemiş olabilir), ama akışın ölmüş olma ihtimali en yüksek olan an tam
         olarak orasıdır — o yüzden sınav ara şartına bakılmadan yapılır. */
      const forced=!!(e&&(e.type==='online'||e.type==='pageshow'));
      if(gap>=HIDE_GAP_MS||forced)checkLive();
    };
    const onHide=()=>{hidAt=Date.now();flush();};
    const onVis=()=>{if(document.visibilityState==='hidden'){slog('arka plana alındı');onHide();}else resume();};
    /* SESSİZLİK SINAVI — açık duran bir cihazın akışı ölünce onu fark edecek kimse yoktu.
       Yukarıdaki dönüş sınavı yalnızca uygulamaya DÖNÜLDÜĞÜNDE soruyor; gözcünün dinleyiciyi
       tazeleyen dalı ise yalnızca cihaz bir şey BEKLERKEN (hazır değil / yazılmamış değişiklik
       var / onay bekleniyor) çalışıyor. Telefon ekranda açık durup hiçbir şey yazmıyorsa
       ikisi de olmaz: akış sessizce ölmüştür, cihaz "hazır ve temiz" görünür ve masaüstünde
       yazılan antrenman oraya HİÇ düşmez. Koç telefonu kapatıp açana kadar eski hâle bakar —
       "pc ile telefon senkron değil"in kendisi budur.
       Sağlam bir akışta sessizlik normaldir (dinleyici yalnızca bir şey değişince uyanır),
       bu yüzden sınav ucuz tutuldu: yarım dakikadır sunucudan tek bir yanıt gelmemişse ve
       sekme GÖRÜNÜRSE, TEK bir doküman — manifest — okunur. Cevap üç şeyi birden söyler:
       taşıma ayakta mı, bulutta bizden yeni bir hâl var mı, yok mu. Yoksa hiçbir şey yapılmaz
       (boş yazım da çekim de yok); varsa hemen çekilir; okuma hiç dönmezse dinleyici tazelenir.
       Arka plandaki sekme hiç yoklanmaz — orada zaten okunacak bir ekran yok. */
    const LISTEN_SILENT_MS=30000;
    const watchdog=setInterval(()=>{
      if(unstick())writeNow();
      if(isHidden()||!sawServer.current||!lastServerAt.current)return;
      if(Date.now()-lastServerAt.current<LISTEN_SILENT_MS)return;
      slog('sessizlik sınavı: dinleyiciden ses yok → buluta soruluyor',
        Math.round((Date.now()-lastServerAt.current)/1000)+'sn');
      checkLive();
    },15000);
    // Sayfa kapatılır/yenilenirken bekleyen yazımı gönder ve yerel kopyayı diske yaz.
    // Tarayıcının "Site yeniden yüklensin mi?" onayı GÖSTERİLMEZ: flush() yazımı hemen
    // başlattığı için senkron olsa bile uyarı çıkıyordu. Başlatılan yazım Firestore'un
    // kalıcı (IndexedDB) kuyruğuna düşer ve yeniden açılışta buluta gönderilir.
    const onBeforeUnload=()=>{flush();};
    document.addEventListener('visibilitychange',onVis);
    window.addEventListener('offline',offline);
    window.addEventListener('online',resume);
    window.addEventListener('pageshow',resume);
    window.addEventListener('pagehide',onHide);
    window.addEventListener('beforeunload',onBeforeUnload);
    return()=>{clearInterval(watchdog);document.removeEventListener('visibilitychange',onVis);window.removeEventListener('offline',offline);
      window.removeEventListener('online',resume);window.removeEventListener('pageshow',resume);
      window.removeEventListener('pagehide',onHide);window.removeEventListener('beforeunload',onBeforeUnload);};
  },[user,legacyOff]);

  /* ═══════════════════════════════════════════════════════════════════════
     GÖZCÜ — göstergenin sarıda ÇAKILI KALMASININ panzehiri.

     Senkronun kendisi olay güdümlü: dinleyici uyanır, yazım turu açılır, gösterge döner.
     Bu, her şey çalışırken kusursuz; bozulduğunda ise sessizce duruyor, çünkü onu ileri
     itecek olan olay tam da gelmeyen şey. Cihazın kilitlendiği her hâl aynı kalıba
     oturuyordu: BEKLENEN OLAY HİÇ GELMEDİ ve bekleyecek başka kimse yoktu —
       • dinleyici bir hata alıp öldü, yerine yenisi kurulmadı;
       • anlık görüntüler hep ÖNBELLEKTEN geldi, ready hiçbir zaman true olmadı, dolayısıyla
         yazım da hiç açılamadı;
       • seçilen taşıma katmanı bu ağda hiç geçmedi (bkz. sayfa başındaki transport seçimi);
       • debounce turu ready olmadan çalıştı, düzenleme sessizce düştü ve onu bir daha
         hatırlatacak bir şey olmadı;
       • yazım turu bitti ama gösterge sarıda unutuldu.
     Hepsinin ortak çaresi tek bir şey: DÜZENLİ ARALIKLA GERÇEĞE BAK. Aşağıdaki tur iki
     saniyede bir cihazın kendi durumunu okur ve tıkanan neyse onu iter. Hiçbir şeyi
     yeniden icat etmez — var olan yolları (forcePull, writeNow, yeniden abonelik) çağırır,
     yalnızca onları çağıracak bir olay kalmadığında.
     ═══════════════════════════════════════════════════════════════════════ */
  /* GÜNLÜK BULUT YEDEĞİ (bkz. cloudSnapshotDaily): günde bir kez, bulutla eşitken (yazılmamış
     değişiklik yokken) durumun tamamı ayrıca saklanır. Açılıştan bir süre sonra başlar —
     açılışın ilk dakikası senkronun kendisine kalsın.
     Yeni yapıda (455) eski senkronun ortak atası hiç dolmuyor; eskiden yedek bu yüzden v2'de
     alınmıyordu (yalnızca eski dinleyici açılışta yarışı kazanırsa alınıyordu). v2'de koşul:
     kendi çalışma alanının sahibi ve senkron yeşil (gönderilmemiş/onaylanmamış yazım yok). Başka
     bir kulübü açan üye kendi hesabına kulübün yedeğini almaz; o kulübün yedeğini sahibi alır. */
  useEffect(()=>{
    if(!user)return;
    const run=()=>{
      const fb=FB();
      if(!fb||!ready.current)return;
      if(v2Ref.current){if(!v2OwnerRef.current||statusRef.current!=='synced')return;}
      else if(offRef.current||!confirmed.current||!writeAcked.current||dirty.current||writing.current||ancestor.current==null)return;
      cloudSnapshotDaily(fb,user.uid,dataRef.current);
    };
    const first=setTimeout(run,90000);
    const iv=setInterval(run,10*60*1000);
    return()=>{clearTimeout(first);clearInterval(iv);};
  },[user]);
  const statusRef=useRef(status);statusRef.current=status;
  const lastPull=useRef(0);
  const lastResub=useRef(0);
  useEffect(()=>{
    const fb=FB();if(!fb||!user||legacyOff)return;   // gözcü eski dinleyicinin; yeni yapıda Firestore'un kendi bağlantısı
    let reloading=false;
    const RESUB_MS=20000;
    /* Koç bir alana yazıyor ya da az önce dokundu mu? Taşıma değişikliği sayfayı yeniler ve
       yenileme açık testi, açık sekmeyi, kaydırma konumunu — koçun bulunduğu yeri — siler.
       Yazımlar IndexedDB'de kalıcı olduğu için veri gitmez ama bir form doldururken bunun
       olması "sayfa kendi kendine yenilendi" diye yaşanıyor; o yüzden yenileme, koç elini
       çekene kadar bekler (gözcü iki saniyede bir döner, bekleme ucuzdur). */
    const lastAct={t:0};
    const touch=()=>{lastAct.t=Date.now();};
    window.addEventListener('pointerdown',touch,true);window.addEventListener('keydown',touch,true);
    const editing=()=>{
      const a=typeof document!=='undefined'&&document.activeElement;
      return !!(a&&(a.tagName==='INPUT'||a.tagName==='TEXTAREA'||a.tagName==='SELECT'||a.isContentEditable))||Date.now()-lastAct.t<15000;
    };
    const tick=()=>{
      if(reloading)return;
      const now=Date.now();
      const st=statusRef.current;
      ensureNetwork();
      { const A=autoRun.current;
        if(A.trip&&now-(A.t[A.t.length-1]||0)>AUTO_WIN_MS)autoUntrip(Math.round(AUTO_WIN_MS/1000)+' sn boyunca kendiliğinden değişiklik yok'); }

      /* 0) Bir yazım uzun süredir onay bekliyor: bağlantı ölü olabilir. Bunu yalnızca
            bağlantıyı yeniden açmak çözer (bkz. kickNetwork); aralık art arda açılır.
            Sunucudan başka yanıtlar geliyor olsa bile sorulur — yazım ve okuma ayrı
            akışlardan gider, biri ölüyken öteki çalışabilir. */
      if(writeAcked.current)unackedSince.current=0;
      else if(!unackedSince.current)unackedSince.current=now;
      if(unackedSince.current&&now-unackedSince.current>COMMIT_MS)
        kickNetwork('yazım '+Math.round((now-unackedSince.current)/1000)+' sn\'dir onay bekliyor');
      // Önceki oturumun kuyruğu için bu oturumda commit sözü yok. Okumalar
      // sürse de yazım kanalı takılabilir. Mevcut geri çekilme aralıklarını koru.
      if(ready.current&&writeAcked.current&&pendSince.current&&now-pendSince.current>PEND_STUCK_MS
         &&!writing.current&&!queued.current&&!dirty.current&&st==='syncing')
        kickNetwork('güncel verinin bekleyen yazımı oturmadı');

      // 1) Dinleyici bir hata alıp öldü → yerine yenisini kur (art arda tekrarlarsa seyrelterek).
      if(resub.current&&now-lastResub.current>RESUB_MS){
        resub.current=0;lastResub.current=now;
        slog('gözcü: ölen dinleyici yeniden kuruluyor');
        setSubTick(n=>n+1);return;
      }

      /* 2) Seçilen taşıma bu ağda hiç açılmadı: ağ ayakta, giriş yapılmış, ama Firestore'dan
            tek bir sunucu yanıtı gelmedi. Bu, mantıkla çözülecek bir şey değil — öteki taşımaya
            geçilip sayfa bir kez yenilenir. Bağlantıyı yeniden açmak (kickNetwork) bundan önce,
            hazır olunamadığı anda denenmiş olur; bu basamak ona da yanıt vermeyen ağ içindir.
            En çok on dakikada bir (bkz. __fsSwitchTransport), yani bir ileri bir geri dönemez —
            ama eskisi gibi "oturum başına bir kez" de değil: tablette uygulama günlerce açık kalır
            ve tek hakkı yanlış yöne harcanan oturum, kapatılana kadar sarıda kalıyordu. Yenilemenin bedeli yok: yazımlar zaten IndexedDB'de
            kalıcı, ekrandaki hâl de yerel kopyaya yazılıyor. */
      if(!sawServer.current&&startedAt.current&&now-startedAt.current>STALL_MS
         &&(typeof navigator==='undefined'||navigator.onLine!==false)
         &&typeof window!=='undefined'&&typeof window.__fsSwitchTransport==='function'
         &&!editing()           // __fsSwitchTransport() hakkı bir kez harcar: koç çekilmeden çağrılmaz
         &&window.__fsSwitchTransport()){
        reloading=true;
        slog('gözcü: sunucuya hiç ulaşılamadı → taşıma değiştirilip sayfa yenileniyor');
        try{sessionStorage.setItem('coachos_reload_why','taşıma değişti (sunucuya hiç ulaşılamadı)');}catch(e){}
        try{lsFlush();}catch(e){}
        setTimeout(()=>{try{location.reload();}catch(e){}},400);
        return;
      }

      /* 3) Bulutu BEKLERKEN bir süredir tek bir yanıt yok → bağlantı sessizce kopmuş olabilir,
            dinleyiciyi tazele. "Bekliyor" şartı önemli: her şey senkronken sessizlik normaldir
            (dinleyici yalnızca bir şey değişince uyanır), onu tazelemek boş yere iş çıkarırdı. */
      const waiting=!ready.current||dirty.current||writing.current||queued.current||!writeAcked.current;
      if(waiting&&sawServer.current&&lastServerAt.current&&!isHidden()
         &&now-lastServerAt.current>STALL_MS*2&&now-lastResub.current>RESUB_MS){
        lastResub.current=now;lastServerAt.current=now;
        slog('gözcü: sunucudan ses yok → bağlantı yeniden açılıyor, dinleyici tazeleniyor');
        kickNetwork('sunucudan '+Math.round(STALL_MS*2/1000)+' sn\'dir ses yok');
        setSubTick(n=>n+1);return;
      }

      /* 4) Hâlâ hazır değiliz. Dinleyicinin bir daha uyanmadığı durum, kurtarmak istediğimiz
            durumun ta kendisi; o yüzden sunucudan doğrudan çekmeyi deneriz. Başarırsa cihaz
            açılır, başaramazsa hata kodunu gösterir — ikisi de sessiz sarıdan iyidir. */
      if(!ready.current){
        if(!isHidden()&&startedAt.current&&now-startedAt.current>PEND_STUCK_MS&&now-lastPull.current>15000){
          lastPull.current=now;
          slog('gözcü: hâlâ hazır değil → sunucudan çekiliyor');
          // Çekim de dönmezse bağlantıyı forcePull kendisi yeniden açar (aynı anda kapatmak çekimi boşa düşürürdü).
          Promise.resolve(forcePull()).catch(()=>{});
        }
        return;
      }

      // 5) Yazım uçuşta ya da zamanlayıcı kurulu: kendi yolunda, karışma.
      if(writing.current||queued.current||timer.current)return;

      /* 5b) Gelen veride eski uzun program parmak izleri özete çevrildi (migrate → indivSigCompact):
            ekrandaki hâl buluttakinden küçük ama "buluttan geldi" sayıldığı için kendiliğinden
            yazılmazdı. Bir kez yaz: bulut kopyası da küçülsün. */
      if(typeof _sigCompactPending!=='undefined'&&_sigCompactPending>0){
        slog('veri: '+_sigCompactPending+' eski program parmak izi özete çevrildi → buluta yazılıyor');
        _sigCompactPending=0;dirty.current=true;writeNow();return;
      }

      /* 6) Ekrandaki hâl bulutta olandan farklı ama ne yazım var ne zamanlayıcı: düzenleme
            hazır değilken yapıldığı (ya da bir tur yarıda bırakıldığı) için düşmüş. Yaz. */
      const cur=ser(dataRef.current);
      /* Buluttan gelip ekrana uygulanmış hâl burada YAZIM SAYILMAZ — debounce turunun
         `data===lastApplied` kontrolüyle aynı kural. Olmasaydı, birleştirme sonrası dizgi
         buluttakiyle bayt bayt aynı çıkmadığında iki cihaz birbirine aynı durumu durmadan
         geri yazardı. */
      if(cur!==lastSynced.current&&dataRef.current!==lastApplied.current){
        if(!dirty.current)slog('gözcü: düşmüş düzenleme bulundu → yazılıyor');
        dirty.current=true;writeNow();return;
      }

      /* 7) Yazılacak hiçbir şey kalmadı. Gösterge hâlâ sarıysa bu artık bir gerçek değil,
            unutulmuş bir bayrak — düzelt. Onay bekleyen bir yazım varsa sarı DOĞRUDUR ve
            öyle kalır: o hâl gerçekten henüz bulutta değil. */
      dirty.current=false;
      if(st==='syncing'&&writeAcked.current){showConfirmed();setSyncErr('');}
    };
    const iv=setInterval(tick,2000);
    return()=>{clearInterval(iv);window.removeEventListener('pointerdown',touch,true);window.removeEventListener('keydown',touch,true);};
  },[user,legacyOff]);

  /* Düzenlemeleri debounce ile yaz. Bekleme süresi durumun büyüklüğüne göre ayarlanır:
     her yazım, durumun tamamını seri hâle getirip parçalamayı gerektirir (birkaç MB'lık bir
     durumda bu iş görmezden gelinecek kadar ucuz değildir), 120 ms'lik sabit bekleme ise
     bunu neredeyse her tuş vuruşunda tetikliyordu. Küçük durumlar hâlâ anında gider.
     Karşılaştırma da artık burada yapılmıyor: eskiden her render'da durumun TAMAMI
     JSON'a çevrilip lastSynced ile karşılaştırılıyordu — yazacak bir şey olmasa bile.
     Değişiklik olup olmadığına writeNow zaten (önbellekli seri hâlle) karar veriyor. */
  const writeDelay=()=>{
    const len=lastSynced.current?lastSynced.current.length:0;
    /* Bekleme, "diğer cihazda ne kadar geç görünür" demektir; artık düzenlemeyi yazıma
       çevirecek kadar kısa, her tuş vuruşunda tam bir serileştirme açmayacak kadar uzun.
       Parça adları içerik hash'i olduğu için sık yazım fazladan bant genişliği getirmez:
       yalnızca gerçekten değişen 1-2 parça gider.
       Tavan düşürüldü: bir yazımın ana iş parçacığına maliyeti artık serileştirmeden ibaret
       (parçalama Worker'da, görsel süpürmesi tek geçişte, yankıda birleştirme yok), yani
       sezon doldukça beklemeyi 400 ms'e kadar uzatmanın bir karşılığı yok — uzatmak, koçun
       "kullandıkça yavaşlıyor" diye tarif ettiği kaymanın kendisiydi. Kayıt zaten yazımın
       ilk anında diske işleniyor (kalıcı önbellek); buradaki bekleme yalnızca bulutun ve
       öteki cihazın ne kadar geç göreceğini belirler. */
    return Math.min(220,Math.max(60,Math.round(len/40000)));    // ~2.4MB → 60ms, 4MB → 100ms, 9MB+ → 220ms
  };
  useEffect(()=>{
    const prevData=prevSeen.current;prevSeen.current=data;
    const fb=FB();if(!fb||!user||legacyOff||!currentScope())return;
    if(!ready.current){
      // İlk yanıt gecikirse çizilmiş düzenleme de applyRemote tarafından
      // birleştirilmeli. Bu noktada prevSeen artık onu "yeni" saymayacak.
      if(prevData&&data!==prevData&&data===dataRef.current&&data!==lastApplied.current&&hasRealData(data)){
        dirty.current=true;lastEditAt.current=Date.now();
      }
      return;
    }
    if(timer.current){clearTimeout(timer.current);timer.current=null;}
    if(data===lastApplied.current)return;   // buluttan gelen durumu uyguladık → geri yazacak bir şey yok
    dirty.current=true;lastEditAt.current=Date.now();setStatus('syncing');
    /* Sigorta (bkz. AUTO_*): koçun dokunuşu olmadan gelen değişiklikler sayılır. */
    const now=Date.now(),A=autoRun.current;
    let wait=writeDelay();
    if(now-userActAt.current>AUTO_QUIET_MS){
      A.t.push(now);while(A.t.length&&now-A.t[0]>AUTO_WIN_MS)A.t.shift();
      if(!A.trip&&A.t.length>=AUTO_MAX){
        A.trip=now;A.logged=0;
        slog('sigorta: koç dokunmadan '+A.t.length+' değişiklik / '+Math.round(AUTO_WIN_MS/1000)+' sn → yazım '+Math.round(AUTO_GAP_MS/1000)+' sn\'de bire indirildi');
        setSyncWarn('Bir özellik veriyi sen dokunmadan durmadan güncelliyor. Sekmenin yorulmaması için bulut kaydı yavaşlatıldı; veri kaybolmuyor, senin düzenlemelerin beklemeden kaydediliyor.');
      }
      if(A.trip){
        if(A.logged<6){A.logged++;slog('sigorta: kendiliğinden değişen',syncChangedPaths(prevData,data).join(', ')||'?');}
        wait=Math.max(wait,A.lastWrite+AUTO_GAP_MS-now);
      }
    }
    /* Bekleme dolduğunda yazımı hemen değil, tarayıcının ilk boş anında başlat. Yazım
       durumun tamamını seri hâle getirip parçalara böler; kaydırmanın ortasına denk
       geldiğinde kare düşüren iş budur. Boş an gelmezse zaman aşımı yine de yazdırır. */
    timer.current=setTimeout(()=>{
      autoRun.current.lastWrite=Date.now();
      // Boş an beklenir ama uzun beklenmez: 2.5 sn'lik zaman aşımı, diğer cihazın değişikliği
      // görmesini tek başına saniyelerce geciktirebiliyordu.
      if(typeof requestIdleCallback==='function')requestIdleCallback(()=>writeNow(),{timeout:120});
      else writeNow();
    },wait);
  },[data,user,legacyOff]);

  /* Panelin okuduğu canlı iç durum. Ref'ler render sırasında okunuyor — teşhis için
     doğru olan da bu: gösterilen şey o anın gerçeği olsun, React'in bir tur gerisi değil. */
  const diag=()=>({
    sawServer:sawServer.current,ready:ready.current,dirty:dirty.current,writing:writing.current,
    queued:queued.current,fromServer:fromServer.current,lastRev:lastRev.current,chunks:chunkIds.current.length,missing:missing.current,
    size:lastSynced.current?lastSynced.current.length:0,
    pending:!!pendSince.current,snaps:snapCount.current,docs:lastDocs.current,
    inflight:writing.current?Math.round((Date.now()-writeStarted.current)/1000):0,
    acked:writeAcked.current,
    transport:(typeof window!=='undefined'&&window.__fsTransport)||'?',
    serverAgo:lastServerAt.current?Math.round((Date.now()-lastServerAt.current)/1000):-1,
    skew:skew.current,
    kicks:netKick.current.total,
    auto:autoRun.current.t.length,autoTrip:!!autoRun.current.trip,
    v2:v2On,v2stats:v2On&&v2.stats?v2.stats():null,flags:syncFlagsReport(),
  });
  /* Tek atışlık bağlantı sınavı: manifest dokümanını doğrudan SUNUCUDAN iste. Sonuç üç
     şeyden birini söyler — okundu (taşıma sağlam, sorun mantıkta), zaman aşımı (cihaz
     Firestore'a ulaşamıyor), ya da bir hata kodu (ör. izin). Sarının sebebini ayıran soru
     tam olarak budur ve başka hiçbir yerden okunamıyor. */
  const probe=async()=>{
    const fb=FB(),u=userRef.current;
    if(!fb||!u)return'giriş yok';
    const t0=Date.now();
    try{
      const d=await withTimeout(fb.firestore().collection(COL).doc(u.uid).get({source:'server'}),SERVER_READ_MS);
      const ms=Date.now()-t0;
      const r=(d.exists?('manifest var, rev='+(d.data()||{}).rev):'manifest yok')+' ('+ms+'ms)';
      slog('sınav: SUNUCU OKUNDU',r);return'sunucu okundu — '+r;
    }catch(e){
      const c=(e&&e.code)||(e&&e.message)||'?';const ms=Date.now()-t0;
      slog('sınav: BAŞARISIZ',c+' ('+ms+'ms)');
      return(c==='timeout'?'sunucuya ULAŞILAMIYOR (zaman aşımı)':'hata: '+c)+' ('+ms+'ms)';
    }
  };
  // Geçiş çiziminde veri henüz önceki kulübün. Kadro yayımlayıcıları bu hâli kullanmasın.
  return{user,status:user&&!currentScope()?'syncing':status,authLoading,scope,currentScope,syncErr,syncNote,clearSyncNote:()=>setSyncNote(''),syncWarn,
    /* Faz 5: açık kulüp ve bu kişinin oradaki rolü (yeni yapı etkin değilse ws/role null). */
    v2:{active:v2On,ws:v2.ws,role:v2.role,teams:v2.teams,clubs:v2.clubs,select:v2.select,hold:legacyHold&&!v2On,loading:!!v2.loading,
      held:v2On?v2.held:null,release:v2.release,   // toplu silme sigortası (455 → held/release)
      trash:v2.trash,trashV:v2.trashV,restore:v2.restore,purge:v2.purge},   // çöp kutusu (455; S4)
    outdated,   // sürüm kapısı (447): bu sürüm buluttaki en düşük sürümün altında → ekran salt okunur, yazım yok
    sizeReport:()=>syncSizeReport(dataRef.current),
    /* Kayıt bazlı senkron ön kontrolü (468-store-map.jsx): hiçbir şey yazmaz. */
    preflight:()=>smPreflightReport(dataRef.current),
    /* Senkron Faz 3 — bu hesabı yeni yapıya taşı (468 → smMigrate). Yalnızca eski düzen boştayken:
       ekrandaki veri, senkronun bildiği son sürüme (curRev) karşılık geliyorsa. Kilit o sürüme karşı
       iyimser: arada başka cihaz yazdıysa tutmaz, hesap taşınmamış kalır. Önce iki yedek alınır. */
    dataNow:()=>dataRef.current,
    migrateV2:async(log)=>{
      const fb=FB();const u=fb&&fb.auth().currentUser;
      if(!u)return{ok:false,step:'auth'};
      if(v2Ref.current)return{ok:true,step:'done',already:true};
      if(!ready.current||dirty.current||writing.current||curRev.current==null)return{ok:false,step:'busy'};
      const rev=curRev.current,state=dataRef.current;
      try{await cloudSnapshotDaily(fb,u.uid,state);}catch(e){/* buluttaki günlük yedek en iyi çaba */}
      const r=await smMigrate({
        fs:fb.firestore(),uid:u.uid,data:stripDeviceOnly(state),log,
        K:{FieldPath:firebase.firestore.FieldPath,FieldValue:firebase.firestore.FieldValue,uid:u.uid},
        lockLegacy:()=>fb.firestore().collection('kullanici_verileri').doc(u.uid).update({migratedTo:'workspaces/'+u.uid,base:rev}),
      });
      slog('taşıma: '+(r.ok?'tamamlandı':'tamamlanmadı'),'adım='+r.step);
      return r;
    },
    /* Senkron S7 — geri dönüş (geçiş planı §7.5; 468 → smRollback): yeni yapıdaki güncel veri eski yapıya yazılır,
       hesap eski senkrona döner. Yalnızca kendi çalışma alanının sahibi, yeni yapı boştayken (gönderilmemiş ya da
       onaylanmamış yazım yok). Önce buluttaki günlük yedek alınır (cihaza inen yedek: 460). Başarılıysa çağıran
       sayfayı yeniler (yeni yapı kapandığı an uyanan eski senkron o ana kadar durur); düşerse yeni yapı açık kalır,
       yeniden denenebilir. Ekran arada değiştiyse (başka cihazdan gelen düzenleme) son adım yapılmaz. */
    rollbackV2:async(log)=>{
      const fb=FB();const u=fb&&fb.auth().currentUser;
      if(!u)return{ok:false,step:'auth'};
      if(!v2Ref.current||v2.ws!==u.uid||v2.role!=='owner')return{ok:false,step:'not-v2'};
      if(status!=='synced'||v2.held||v2.loading)return{ok:false,step:'busy'};
      const state=dataRef.current,json=ser(state);
      try{await cloudSnapshotDaily(fb,u.uid,state);}catch(e){/* buluttaki günlük yedek en iyi çaba */}
      offRef.current=true;setRolling(true);
      const fs=fb.firestore();
      let r;
      try{
        r=await smRollback({fs,uid:u.uid,json,log,
          K:{FieldPath:firebase.firestore.FieldPath,FieldValue:firebase.firestore.FieldValue,uid:u.uid},
          readLegacy:()=>legacyReadBack(fs,u.uid),writeLegacy:(j,b)=>legacyWriteAll(fs,u.uid,j,b),
          still:()=>dataRef.current===state});
      }catch(e){r={ok:false,step:'error',error:String((e&&(e.code||e.message))||e)};}
      if(r.ok)lsSave(u.uid,json);else setRolling(false);   // düştüyse yeni yapı açık: eski senkron yine onun ardında durur
      slog('geri dönüş: '+(r.ok?'tamamlandı':'tamamlanmadı'),'adım='+r.step);
      return r;
    },authErr,clearAuthErr:()=>setAuthErr(''),forcePull,healNeed,healInfo,healFrom,healUse,healFile,diag,probe,
    signIn:(e,p)=>FB().auth().signInWithEmailAndPassword(String(e||'').trim(),String(p||'')),
    signUp:(e,p)=>FB().auth().createUserWithEmailAndPassword(String(e||'').trim(),String(p||'')),
    methodsFor:(e)=>FB().auth().fetchSignInMethodsForEmail(String(e||'').trim()).catch(()=>[]),
    /* Şifre sıfırlama bağlantısı. E-posta uygulamanın diliyle gidiyor. Firebase, e-posta numaralandırma
       koruması açıksa kayıtlı olmayan adres için de hata vermiyor: mesaj bilerek "kayıtlıysa" diyor. */
    resetPassword:(e)=>{const a=FB().auth();try{a.languageCode=REPORT_LANG;}catch(x){}return a.sendPasswordResetEmail(String(e||'').trim());},
    signOut:async()=>{
      // Çıkıştan önce bekleyen yazımın gerçekten bitmesini bekle (en fazla ~6 sn)
      if(!v2Ref.current)try{await writeNow();let k=0;while((writing.current||dirty.current)&&k++<40)await new Promise(r=>setTimeout(r,150));}catch(e){}
      /* Yeni yapı: yazımlar kendi kuyruğunda gider; sunucu onaylayana kadar beklenir. Gitmediyse (ağ yok) düzenleme silinmez,
         ama yalnızca BU cihazda ve bu hesaba yeniden girilince gider: başka cihaza geçecek kişi bunu bilmeli. */
      if(v2Ref.current&&v2.pending()){
        for(let k=0;k<40&&v2.pending();k++)await new Promise(r=>setTimeout(r,150));
        if(v2.pending()&&typeof confirm==='function'&&!confirm(L('Son değişikliklerin bir kısmı henüz buluta gitmedi. Şimdi çıkarsan bu değişiklikler yalnızca bu cihazda kalır ve buradan yeniden giriş yapınca gönderilir. Yine de çıkılsın mı?',
          'Some of your latest changes have not reached the cloud yet. If you sign out now they stay on this device only and are sent the next time you sign in here. Sign out anyway?')))return;
      }
      /* Service worker'ın sakladığı sporcu fotoğrafları bu cihazda kalmasın. En iyi çaba:
         worker yoksa ya da mesaj gitmezse çıkış yine de tamamlanır. */
      try{const sw=navigator.serviceWorker&&navigator.serviceWorker.controller;if(sw)sw.postMessage({coachos:'clear-media'});}catch(e){}
      return FB().auth().signOut();
    },
    signInWithGoogle:async()=>{
      const p=new firebase.auth.GoogleAuthProvider();
      p.setCustomParameters({prompt:'select_account'});
      try{return await FB().auth().signInWithPopup(p);}
      catch(e){
        const toRedirect=['auth/popup-closed-by-user','auth/cancelled-popup-request','auth/popup-blocked',
          'auth/web-storage-unsupported','auth/operation-not-supported-in-this-environment','auth/internal-error'];
        if(toRedirect.includes(e.code)){await FB().auth().signInWithRedirect(p);return;}
        throw e;
      }
    }};
}

