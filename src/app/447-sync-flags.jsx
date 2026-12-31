/* =========================================================
   SENKRON BAYRAKLARI VE UZAKTAN KAPATMA ANAHTARI (senkron hız planı R0 → G2, G3, G5)
   =========================================================
   Senkronu hızlandıran her yeni davranış kendi bayrağının arkasında, varsayılan KAPALI gelir
   (docs/senkron-hiz-plani.md). Bayrak kapalıyken davranış bugünküyle birebir aynıdır.
   Sınanıp oturan bayraklar SYNC_DEFAULT_ON'a geçer: Console'da ayar istemeden AÇIK gelir. Hepsi yalnız yeni
   yapıdaki (v2) hesapları etkiler; eski senkron bu bayrakların hiçbirini okumaz.

   Bir bayrak açık sayılır ancak:
     1. adı SYNC_FLAGS'ta tanımlıysa (tanımsız ad her zaman kapalı),
     2. bulut ayarı (config/sync) okunduysa: ayar duyulmadan hiçbir şey açılmaz — kapatma
        anahtarını duyamayan bir cihaz yeni davranışı çalıştırmasın,
     3. ayarda kapatılmamışsa: `off: true` hepsini, `kill: {ad: true}` birini kapatır. Kapatma her
        şeyi yener (cihazdaki açma dahil) ve canlıdır: uygulama yeniden yüklenmeden, saniyeler içinde,
     4. bu oturumda kendiliğinden kapanmamışsa (syncFlagTrip: onarım ağı bir tutarsızlık gördü),
     5. bu cihazda kapatılmamışsa (?syncflag=-ad),
     6. ve ya bulut ayarı herkese açmışsa (`flags: {ad: true}`), ya bu cihazda açılmışsa (?syncflag=ad1,ad2;
        cihaza kaydedilir), ya da varsayılan açık olup ayarda başka bir değer yazmıyorsa (`flags: {ad: false}` kapatır).

   config/sync yalnızca Firebase Console'dan yazılır (kurallar: okuma giriş yapmış herkese, yazma kimseye).
   Örnek: { off: false, kill: { echoSkip: true }, flags: {} }
   Bu parça JSX içermez: sync-test.js 440–460'ı düz JS çalıştırır. */
const SYNC_FLAGS={
  /* ad: 'ne yapar' — R2 ve sonrasının adımları buraya eklenir. */
  metaSkip:'Hiçbir belgenin değişmediği dinleyici olaylarında (yazım onayı, önbellek→sunucu) ekran yeniden kurulmaz (468 → smController)',
  echoSkip:'Değişen belgelerin hepsi bu cihazın son gönderdiğiyle aynıysa (kendi yazımının yankısı) ekran yeniden kurulmaz (468 → smController)',
  pipeWrite:'Yazımlar bir öncekinin sunucu onayını beklemeden hemen Firestore\'a verilir; reddedilen paket en güncel hâlden yeniden yazılır (468 → smController.send)',
  staleEcho:'Kendi onaylanmamış yazımının ESKİ yankısı (daha yeni sürüm ekranda ve yolda) ekrana konmaz: yazarken geri gidip gelme biter (468 → smController)',
  incMap:'Artımlı eşleme: gönderimde yalnızca değişen kayıtların belgeleri kurulur ve karşılaştırılır (468 → smToDocs memo); boşta tam karşılaştırmayla denetlenir',
  scopeWrite:'Kapsamlı yazım (senkron analizi S2): değişen parça (sporcu, takvim günü, takım, kütüphane) nesne kimliğinden çıkarılır, yalnızca onun belgeleri kurulup karşılaştırılır (468 → smScope / smScopeDocs); boşta tam karşılaştırmayla denetlenir',
  delGuard:'Toplu silme sigortası (senkron analizi K2): üst kaydı duran 10 ya da daha fazla ana kaydı birden silen gönderim tutulur, kişiye sorulur (468 → smDelGuard)',
  normLocal:'Normalleştirme yerelde kalır (senkron analizi S3b): okurken yapılan normalleştirme (migrate) buluta kendiliğinden yazılmaz; bir gönderim yalnızca kişinin değiştirdiği birimlere (sporcu, takvim günü, takım, kütüphane, kök) gider (468 → smController.compute)',
  incRead:'Belge başına okuma (senkron analizi S3): gelen değişiklikte yalnızca değişen dal (sporcu, takvim günü, takım, kütüphane) kurulup normalleştirilir ve ekrana yamanır; onaylanmamış yerel yazım taşıyan belge onay gelene kadar ekrana konmaz (468 → smReader); boşta tam kurulumla denetlenir',
  softDel:'Yumuşak silme (senkron analizi S4): silinen kayıt kaldırılmaz, çöpe atılır (_del, _delBy, _delG); başka cihazın aynı anda yaptığı düzenleme çöpteki kayda işlenir, Ayarlar → Çöp kutusu\'ndan 30 gün içinde geri alınır (468 → smWrite opts.soft). Açmadan önce config/sync.minClient = 2: çöpteki kaydı gizlemeyi bilmeyen eski sürüm onu canlı gösterirdi',
  srvImport:'Sunucu tarafı içe aktarım (senkron analizi S5): sporcunun check-in ve lift gönderimini sporcunun kaydına sunucu yazar (functions/import/logs.js); uygulamanın gelen kutuları (670 / 675) birleştirme yapmaz. YALNIZCA bulut ayarıyla açılır (config/sync.flags.srvImport): sunucu cihazdaki açmayı göremez. Açmadan önce config/sync.minClient = 3',
};
/* Varsayılan açık: N istemcili rastgele senaryo testi (rules-test/test/nclient.test.js) ve uçtan uca test
   (tools/v2-e2e-test.js) hepsi açıkken, kapalıyken ve karışıkken kayıpsız. srvImport burada YOK: sunucunun da görmesi
   gerekir, yalnız bulut ayarıyla açılır (syncFlagCloud). */
const SYNC_DEFAULT_ON=['metaSkip','echoSkip','pipeWrite','staleEcho','incMap','scopeWrite','delGuard','normLocal','incRead','softDel'];
const SYNC_FLAG_LS='coachos_syncflag_';
const syncFlagLocal=name=>{try{const v=localStorage.getItem(SYNC_FLAG_LS+name);return v==='1'?true:v==='0'?false:null;}catch(e){return null;}};
/* Ayarda adı hiç geçmeyen (ya da boş duran) sınanmış bayrak. Yazılmış ama `true` olmayan her değer kapalı sayılır: şüphede kapalı. */
const syncFlagDefault=name=>SYNC_DEFAULT_ON.includes(name)&&_syncCfg.flags[name]==null;
/* SÜRÜM KAPISI (senkron analizi K11, S0). Senkronun buluta yazdığı biçimi ya da çakışma kurallarını değiştiren
   her PR bu sayıyı bir artırır. Console'da config/sync.minClient bu cihazın sayısından büyükse cihaz YAZMAZ
   (ekran salt okunur, eski ve yeni senkron yazıcısı durur) ve "uygulamayı yenile" der; okuma sürer. Service worker
   önbelleğinde kalmış eski bir sürüm böylece yeni biçimdeki veriyi bozamaz. minClient yalnızca gerçek bir sayıysa
   geçerlidir (açma katı); ayar okunamazsa kapı kapanmaz (bugünkü davranış). */
/* 2 (S4): çöpteki belge (`_delG`) okurken yokmuş gibi sayılır; 1 onu canlı gösterir. */
/* 3 (S5): check-in kaydının kimliği srcId (sunucuyla aynı anahtar); eski sürüm aynı gönderime ikinci satır açardı.
   4 (S6): yeni belge birleştirerek yazılır (468 → smWrite); eski sürüm aynı ay kovasını aynı anda ilk kez yazan öbür cihazın
   girdilerini düz yazımla silerdi. */
const SYNC_CLIENT=4;
let _syncCfg={state:'unknown',off:false,kill:{},flags:{},minClient:0};   // state: 'unknown' | 'ok' | 'error'
const _syncTrip={};                                          // ad → sebep (bu oturumda kendiliğinden kapandı)
const _syncObj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};
/* Kapatma GENİŞ yorumlanır, açma KATI: Console'da elle yazılan `off: "true"` ya da `kill: ["ad"]` de
   kapatır (şüphede kapalı); açmak için yalnızca gerçek `true` geçer. */
const _syncOn=v=>v!==undefined&&v!==null&&v!==false&&v!==0&&v!==''&&v!=='false';
const _syncCfgSubs=new Set();   // ayar değişince haber alacaklar (useSyncFlagCloud)
function syncCfgSet(d,state){
  const x=_syncObj(d),kill={};
  if(Array.isArray(x.kill))x.kill.forEach(n=>{if(typeof n==='string')kill[n]=true;});
  else{const k=_syncObj(x.kill);Object.keys(k).forEach(n=>{if(_syncOn(k[n]))kill[n]=true;});}
  const mc=x.minClient;
  _syncCfg={state,off:_syncOn(x.off),kill,flags:{..._syncObj(x.flags)},minClient:typeof mc==='number'&&isFinite(mc)?mc:0};
  _syncCfgSubs.forEach(f=>{try{f();}catch(e){}});
}
/* Bu cihaz, buluttaki en düşük istemci sürümünün altında mı (yazmamalı). */
function syncClientOutdated(){const c=_syncCfg;return c.state==='ok'&&c.minClient>SYNC_CLIENT;}
/* Bayrak açık VE bulut ayarı onu herkese açmış (cihazdaki açma sayılmaz): sunucunun da gördüğü bayraklar için (srvImport). */
function syncFlagCloud(name){return syncFlag(name)&&_syncCfg.flags[name]===true;}
/* syncFlagCloud'un canlı hâli: bulut ayarı değişince bileşen yeniden çizilir. Bayrak bir modül değişkeninden okunur;
   onu yalnız çizimde okuyan bileşen (gelen kutuları, 670 / 675) bir sonraki çizime kadar eski değerde kalırdı. */
function useSyncFlagCloud(name){
  const[v,setV]=useState(()=>syncFlagCloud(name));
  useEffect(()=>{const f=()=>setV(syncFlagCloud(name));f();_syncCfgSubs.add(f);return()=>{_syncCfgSubs.delete(f);};},[name]);
  return v;
}
function syncFlag(name){
  if(!Object.prototype.hasOwnProperty.call(SYNC_FLAGS,name))return false;
  const c=_syncCfg;
  if(c.state!=='ok'||c.off===true||c.kill[name]===true)return false;
  if(_syncTrip[name])return false;
  const here=syncFlagLocal(name);
  if(here===false)return false;
  return c.flags[name]===true||here===true||syncFlagDefault(name);
}
/* Onarım ağı (G5): yeni yolun sonucu tam hesapla tutmadı → bu oturumda o bayrak kapanır, cihazdaki
   açma silinir (bir dahaki açılışta da kapalı başlasın) ve günlüğe yazılır. Veri tam hesaptan gelir. */
function syncFlagTrip(name,why){
  if(_syncTrip[name])return;
  _syncTrip[name]=String(why||'?');
  try{localStorage.removeItem(SYNC_FLAG_LS+name);}catch(e){}
  try{slog('bayrak kendiliğinden kapandı: '+name,_syncTrip[name]);}catch(e){}
}
/* Adresle bu cihazda aç/kapat: ?syncflag=a,b  ?syncflag=-a */
function syncFlagsFromUrl(search){
  const m=/[?&]syncflag=([^&#]*)/.exec(search||'');
  if(!m)return[];
  const done=[];
  decodeURIComponent(m[1]).split(',').map(s=>s.trim()).filter(Boolean).forEach(s=>{
    const off=s.charAt(0)==='-',name=off?s.slice(1):s;
    if(!Object.prototype.hasOwnProperty.call(SYNC_FLAGS,name))return;
    try{localStorage.setItem(SYNC_FLAG_LS+name,off?'0':'1');done.push(s);}catch(e){}
  });
  return done;
}
/* Tanı penceresi için: her tanımlı bayrağın durumu ve neden. */
function syncFlagsReport(){
  const c=_syncCfg,names=Object.keys(SYNC_FLAGS);
  const head=(c.state==='ok'?(c.off?'ayar: HEPSİ KAPALI (off)':'ayar okundu'):c.state==='error'?'ayar okunamadı → hepsi kapalı':'ayar bekleniyor → hepsi kapalı')
    +' · istemci '+SYNC_CLIENT+(c.minClient?' (en düşük '+c.minClient+(syncClientOutdated()?', ESKİ: yazım durdu':'')+')':'');
  if(!names.length)return head+' · tanımlı bayrak yok';
  return head+' · '+names.map(n=>{
    const local=syncFlagLocal(n);
    const why=c.kill[n]===true?'uzaktan kapalı':_syncTrip[n]?'kendiliğinden kapandı':local===false?'bu cihazda kapalı':c.flags[n]===true?'herkese açık'
      :local?'bu cihazda açık':syncFlagDefault(n)?'varsayılan':'kapalı';
    return n+'='+(syncFlag(n)?'AÇIK':'kapalı')+' ('+why+')';
  }).join(', ');
}
/* Ayar belgesinin bir anlık görüntüsü → ayar. `false`: henüz duyulmuş sayılmaz. İnternet yokken Firestore, önbellekte
   bulamadığı belgeyi "yok" diye bildirir; bu, "ayar yok, varsayılanlar geçerli" demek DEĞİLDİR: kapatma anahtarı
   duyulmamış olabilir. Önbellekteki gerçek ayar geçerlidir (son bilinen kapatma internetsiz de sürer). */
function syncCfgSnap(s){
  if(!s.exists&&s.metadata&&s.metadata.fromCache)return false;
  syncCfgSet(s.exists?s.data():null,'ok');
  return true;
}
/* config/sync'i canlı dinler. Okunamazsa (yetki, ağ) bütün bayraklar kapalı kalır.
   Döner: bu cihaz eski mi (sürüm kapısı) — React durumu, ayar değişince ekran yeniden çizilir. */
function useSyncConfig(user){
  const uid=user&&user.uid;
  const[outdated,setOutdated]=useState(false);
  useEffect(()=>{
    try{const done=syncFlagsFromUrl(typeof location!=='undefined'?location.search:'');if(done.length)slog('bayrak (adres)',done.join(','));}catch(e){}
  },[]);
  useEffect(()=>{
    syncCfgSet(null,'unknown');setOutdated(false);
    const fb=FB();if(!fb||!uid)return;
    let ref=null;
    try{ref=fb.firestore().collection('config').doc('sync');}catch(e){}
    if(!ref||typeof ref.onSnapshot!=='function')return;   // sahte ortam (sync-test) → ayar yok, hepsi kapalı
    let last='';
    /* includeMetadataChanges: "belge gerçekten yok" bilgisi, önbellekteki "yok"tan yalnız üst veriyle ayrılır. */
    const off=ref.onSnapshot({includeMetadataChanges:true},s=>{
      if(!syncCfgSnap(s))return;
      setOutdated(syncClientOutdated());
      const sum=syncFlagsReport();
      if(sum!==last){last=sum;slog('senkron ayarı',sum);}
    },e=>{syncCfgSet(null,'error');setOutdated(false);slog('senkron ayarı okunamadı → bayraklar kapalı',(e&&e.code)||'?');});
    return()=>{try{off();}catch(e){}syncCfgSet(null,'unknown');};
  },[uid]);
  return outdated;
}
