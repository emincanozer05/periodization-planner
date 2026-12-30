/* ═══════════════════════════════════════════════════════════════════════════
   Atletron — arka plan bildirimleri (service worker)

   Sekme kapalıyken gelen wellness uyarısını telefonun bildirim alanına düşüren
   parça; ayrıca koç uygulamasının (index.html) ve uyarı sayfasının (alerts.html)
   ağ yokken de açılmasını sağlıyor.

   Önbellekleme "ÖNCE AĞ" çalışıyor: sayfa ve kendi dosyaları her zaman sunucudan
   isteniyor, kopya yalnızca ağ yokken (ya da ağ 5 saniyede yanıt vermeyince)
   veriliyor. Yani koç hiçbir zaman günlerce eski bir sürümde kalmıyor; kopya bir
   emniyet kemeri. Verinin kendisi (takvim, sporcular) zaten Firestore'un IndexedDB
   kalıcılığıyla çevrimdışı çalışıyor — bu worker yalnızca uygulamanın KABUĞUNU
   (sayfa + kütüphaneler + yazı tipleri) ağsız açılır kılıyor.

   Uyarı sayfasının ana ekrana kurulabilmesi için de tarayıcı, kapsamda `fetch`
   dinleyen bir worker arıyor; o da aşağıdaki dinleyicide.

   Dosyanın KÖK dizinde durması zorunlu: bir service worker yalnızca kendi
   dizininin ve altının kapsamını alabiliyor, bildirimin ise sitenin tamamına
   ulaşması gerekiyor. Adı da sabit — Firebase SDK, kendisine bir worker
   verilmediğinde tam olarak `/firebase-messaging-sw.js` adresini arıyor.

   Bildirimin GÖSTERİLMESİ ve tıklanınca AÇILMASI için burada elle kod yok: mesaj
   bir `notification` gövdesiyle geldiği için FCM'in kendi worker'ı ikisini de
   yapıyor, tıklanınca da mesajdaki `fcm_options.link` adresini açıyor. Buraya bir
   `onBackgroundMessage` yazmak aynı uyarıyı İKİ kez gösterirdi.
   ═══════════════════════════════════════════════════════════════════════════ */

/* Her importScripts AYRI AYRI korunuyor, ve bu önemli.

   Bir service worker betiği en üst seviyede hata atarsa worker 'redundant' olup
   HİÇ ETKİNLEŞMİYOR. Tarayıcı bunu sayfaya yalnızca dolaylı söylüyor:

     Failed to execute 'subscribe' on 'PushManager':
     Subscription failed - no active Service Worker

   Yani yayına çıkmamış tek bir dosya (ya da bir anlık ağ hatası), teşhisi
   imkânsıza yakın bir mesaja dönüşüyor. Korumalarla worker her hâlükârda
   etkinleşiyor; eksik olan varsa bunu getToken aşamasında adıyla öğreniyoruz. */
function load(src) {
  try { importScripts(src); return true; }
  catch (e) { return false; }
}

const SDK_OK =
  load('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js') &&
  load('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');
// Kendi yanındaki dosya — kökten değil göreli, çünkü uygulama bir alt dizinde de
// yayınlanabiliyor ve worker o durumda da kendi klasöründe duruyor.
const CFG_OK = load('push-config.js');

try {
  if (SDK_OK && CFG_OK && self.COACHOS_FCM) {
    firebase.initializeApp(self.COACHOS_FCM.firebase);
    // Çağrının kendisi worker'ı FCM'e bağlıyor; dönen nesneye burada ihtiyaç yok.
    firebase.messaging();
  }
} catch (e) {
  // Yapılandırma okunamadıysa worker sessizce boş kalır: bildirim gelmez ama
  // uygulamanın geri kalanı bundan hiç etkilenmez.
}

/* ── Sayfanın gösterdiği bildirime tıklanması ──────────────────────────────
   Uygulama AÇIKKEN gelen bildirimi FCM'in worker'ı göstermiyor (görünür bir sekme
   varsa payload'ı sayfaya yollayıp çıkıyor), o yüzden o bildirimi sayfa kendisi
   gösteriyor. Sayfanın gösterdiği bildirim FCM'in kendi verisini taşımadığı için
   SDK'nın tıklama dinleyicisi ona hiç dokunmuyor — tıklanınca hiçbir şey olmuyordu.
   Karşılığı bu dinleyici.

   SDK'nın kendi bildirimlerine burada asla karışılmıyor: onun dinleyicisi bu
   dosyadan ÖNCE kuruluyor ve kendi bildirimlerinde stopImmediatePropagation()
   çağırıyor, yani buraya yalnızca bizim gösterdiklerimiz geliyor. Ayrıca aşağıdaki
   ilk satır da işareti olmayan her bildirimi elemesi için duruyor.

   GİDİLECEK YER, AÇIK OLAN SEKME DEĞİL, ADRESİN KENDİSİ.

   Burada eskiden aynı SUNUCUDAKİ ilk pencere öne alınıyordu, hangi sayfa olduğuna
   bakılmadan. Koçun telefonunda çoğu zaman check-in (anket) formu da açık
   duruyor ve uyarıya bastığında karşısına o çıkıyordu — "bildirime basınca beni
   ankete atıyor". Artık yalnızca bildirimin AÇMASI GEREKEN sayfa öne alınıyor;
   başka bir sayfa açıksa ona hiç dokunulmuyor (öylece gezinmek koçun uygulamada
   yaptığı işi de silerdi), bildirim kendi penceresinde açılıyor. */
self.addEventListener('notificationclick', event => {
  const data = (event.notification && event.notification.data) || {};
  const mark = data.coachosAlert;
  if (!mark) return;                       // FCM'in kendi bildirimi — onu SDK açıyor
  event.notification.close();
  /* Adres gelmediyse (kadro dokümanında uygulama adresi yoksa sunucu linksiz
     gönderiyor) bildirimin gitmesi gereken yer yine belli: worker'ın kendi
     dizinindeki uyarı sayfası. Tıklayınca hiçbir şey olmaması, buraya düşmekten
     kötü. */
  let target;
  try { target = new URL(String(data.link || '') || 'alerts.html', self.location.href); }
  catch (e) { target = new URL('alerts.html', self.location.href); }
  /* Ekip üyesinin sayfası birden fazla takımı gösterebiliyor (başlıktaki takım
     seçici). Yeni açılan pencere bildirimin takımıyla açılsın: #t=takım. Token
     adreste yok; sayfa onu cihazdan okuyor. */
  if (/\/alerts\.html$/.test(target.pathname) && !target.hash && mark.teamId) {
    target.hash = 't=' + encodeURIComponent(String(mark.teamId));
  }
  event.waitUntil((async () => {
    /* O sayfa zaten açıksa ikinci bir kopyası açılmıyor: sekme öne alınıp uyarının
       kimliği ona yollanıyor, gerisini sayfa kendisi yapıyor. Eşleşme YOL üzerinden
       (#alert=… gibi parçalar ve sorgu dizesi dışarıda): aynı sayfanın farklı bir
       uyarı için açılmış hâli de o sayfadır. */
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of list) {
      let u;
      try { u = new URL(c.url, self.location.href); } catch (e) { continue; }
      if (u.origin !== target.origin || u.pathname !== target.pathname) continue;
      try { await c.focus(); } catch (e) { /* odaklanamadıysa mesaj yine gidiyor */ }
      c.postMessage(Object.assign({ coachos: 'alert-click' }, mark));
      return;
    }
    await self.clients.openWindow(target.href);
  })());
});

/* ── Önbellek: `fetch` dinleyicisi ─────────────────────────────────────────
   Dört sınıf istek karşılanıyor, GERİ KALAN HER ŞEY (Firestore, Auth, API çağrıları,
   check-in formları, POST'lar) için `respondWith` ÇAĞRILMIYOR ve istek tarayıcının
   kendi yoluyla ağa gidiyor — sağlık verisinin geçtiği hiçbir istek önbelleğe girmiyor.

   1) Uyarı sayfası (alerts.html ve süsleri): ÖNCE AĞ, ağ yoksa kopya.
   2) Koç uygulaması (index.html, travel.html, simgeler, yazı tipleri, push-config,
      pain-body): ÖNCE AĞ; kopya varsa ve ağ APP_TIMEOUT_MS (sayfada PAGE_TIMEOUT_MS) içinde yanıt vermezse
      kopya verilir (ağ isteği arkada sürüp kopyayı tazeliyor). Kopya yoksa ağ
      beklenir.
   3) Kütüphaneler (React, Chart.js, Firebase SDK, yazı tipi dosyaları — yalnızca
      LIB_HOSTS listesindeki adresler): kopya VARSA hemen o verilir, arkada tazelenir.
      Her açılışta 15 kütüphaneyi yeniden beklemiyoruz; sürümleri adreste yazılı.
   4) Yüklenen medya (sporcu fotoğrafı, takım arması, egzersiz görseli: yalnızca
      Firebase Storage'ın `alt=media` indirme adresleri): kopya varsa hemen o verilir.
      Bu adresler DEĞİŞMEZ — her yükleme zaman damgalı yeni bir yola ve yeni bir jetona
      yazılıyor — yani kopya hiçbir zaman eskimiş olamaz, arkada tazelemeye gerek yok.
      Çevrimdışıyken görsellerin gelmemesinin sebebi buydu. Kopyalar kişisel veri
      (sporcu fotoğrafları): MEDIA_MAX (150) ile sınırlı ve koç ÇIKIŞ YAPINCA siliniyor
      (aşağıdaki `message` dinleyicisi).
      Opak bir yanıtın durum kodu okunamıyor: kovadan dönen bir 403/404/503 da sağlam bir
      görsel gibi saklanıyordu ve o cihazda görsel KALICI olarak bozuk görünüyordu (her
      açılışta aynı bozuk kopya veriliyordu). Bu yüzden sayfa, çizilemeyen her Storage
      görseli için `drop-media` yolluyor: kopya siliniyor ve görsel bir kez ağdan yeniden
      isteniyor. */
const SHELL = 'coachos-alerts-v2';
const APP = 'coachos-app-v2';
const LIBS = 'coachos-libs-v1';
const MEDIA = 'coachos-media-v1';
const MEDIA_MAX = 150;
const APP_TIMEOUT_MS = 5000;
const PAGE_TIMEOUT_MS = 15000;   // sayfanın kendisi (index.html): eski sürüm göstermektense biraz daha bekle

const SHELL_FILES = ['alerts.html', 'alerts.webmanifest', 'theme.js', 'logo-wordmark.png',
                     'logo-mark.png', 'icon-192.png', 'icon-512.png'];
// Koç uygulamasının kendi dosyaları. check-in / wellness / rpe formları bilerek yok.
const APP_FILES = ['', 'index.html', 'travel.html', 'manifest.webmanifest', 'push-config.js', 'theme.js',
                   'pain-body.js', 'pain-body.bin', 'logo.png', 'logo-wordmark.png',
                   'logo-mark.png', 'fms-logo.png', 'body-model.png', 'joint-model.jpg', 'icon-192.png',
                   'icon-512.png', 'icon-maskable-512.png'];

function relPath(url) {
  // Worker'ın KENDİ dizinine göre yol; dışındaysa null (uygulama alt dizinde de yayınlanabiliyor).
  if (url.origin !== self.location.origin) return null;
  const dir = self.location.pathname.replace(/[^/]*$/, '');
  if (!url.pathname.startsWith(dir)) return null;
  return url.pathname.slice(dir.length);
}
function isShell(url) {
  const r = relPath(url);
  return r !== null && SHELL_FILES.indexOf(r) >= 0;
}
function isApp(url) {
  const r = relPath(url);
  return r !== null && (APP_FILES.indexOf(r) >= 0 || r.startsWith('fonts/') || r.startsWith('fms/') || r.startsWith('tests/'));
}
function isLib(url) {
  if (url.protocol !== 'https:') return false;
  const h = url.hostname, p = url.pathname;
  return h === 'unpkg.com' || h === 'cdn.jsdelivr.net' ||
         h === 'fonts.googleapis.com' || h === 'fonts.gstatic.com' ||
         (h === 'www.gstatic.com' && p.startsWith('/firebasejs/'));
}

function isMedia(url) {
  return url.protocol === 'https:' && url.hostname === 'firebasestorage.googleapis.com' &&
         url.pathname.startsWith('/v0/b/') && url.searchParams.get('alt') === 'media';
}

// Yalnızca tam (200) yanıtlar saklanıyor: hata sayfası ya da kısmi içerik kopya olmasın.
function keep(cache, req, res) {
  if (res && res.status === 200) { cache.put(req, res.clone()).catch(() => {}); }
  return res;
}

/* Sayfanın kendisi (kök adres ya da .html). İki ek kural, ikisi de "site önce eski sürümde
   açılıyor, yenileyince düzeliyor" hatası için:
     - Kopyanın anahtarı adresin SORGUSUZ hâli. Eskiden her `?…` ayrı kopya oluyor ve
       `ignoreSearch` bunların EN ESKİSİNİ bulup veriyordu; o kopya hiç tazelenmiyordu.
     - Ağ isteği `no-cache`: tarayıcı kapanan bir sekmeyi geri açarken sayfayı HTTP
       önbelleğinden sunucuya sormadan veriyor. `no-cache` her seferinde sunucuya
       sordurur (değişmediyse 304, yeniden indirme yok). */
function isPage(url) {
  const r = relPath(url);
  return r !== null && (r === '' || r.endsWith('.html'));
}

async function networkFirst(event, req, cacheName, timeoutMs) {
  const cache = await caches.open(cacheName);
  const url = new URL(req.url), page = isPage(url);
  const key = page ? url.origin + url.pathname : req;
  const net = (page ? fetch(req, { cache: 'no-cache' }) : fetch(req)).then(res => keep(cache, key, res));
  const hit = await cache.match(key, { ignoreSearch: true });
  if (!hit) return net;                          // emniyet kemeri yok: ağın sonucu ne ise o
  if (!timeoutMs) return net.catch(() => hit);
  event.waitUntil(net.catch(() => {}));          // zaman aşımı kazansa da tazeleme bitsin
  return Promise.race([
    net.catch(() => hit),
    new Promise(res => setTimeout(() => res(hit), timeoutMs)),
  ]);
}

async function libFirst(event, req) {
  const cache = await caches.open(LIBS);
  const hit = await cache.match(req.url);
  /* CORS kipinde isteniyor: opak (no-cors) yanıtlar önbellekte kotadan ~7 MB'lık
     yer tutuyor, 15 kütüphane bunu aşırıya götürürdü. CORS yanıtı, no-cors bir
     istek için de (script/stylesheet etiketi) geçerli bir yanıt. */
  const refresh = fetch(new Request(req.url, { mode: 'cors', credentials: 'omit' }))
    .then(res => keep(cache, req.url, res));
  if (hit) { event.waitUntil(refresh.catch(() => {})); return hit; }
  try { return await refresh; }
  catch (e) { return fetch(req); }               // CORS vermeyen sunucu: eskisi gibi, kopyasız
}

async function mediaFirst(req) {
  const cache = await caches.open(MEDIA);
  const hit = await cache.match(req.url);
  /* Sayfa kodunun KENDİ CORS isteklerine (fetch(..., {mode:'cors'})) opak bir kopya
     verilemez: yanıt reddedilir. Onlar için kopyaya bakılmıyor ve ağdan gidiliyor. */
  if (req.mode === 'cors') return (hit && hit.type !== 'opaque') ? hit : fetch(req);
  if (hit) return hit;
  /* <img> istekleri: sayfa ne istediyse (CORS'suz) aynen isteniyor ve gelen yanıt saklanıyor.
     Firebase Storage kovasına CORS verilmedikçe bu yanıt OPAK olur (içi okunamaz ama <img>
     için çizilebilir). Eskiden CORS kipinde istenip başarısızlığa düşülüyordu: konsolda
     kırmızı hata, çevrimdışı için de hiç kopya yoktu. Opak yanıtlar kotadan kopya başına
     birkaç MB yer tutuyor (MEDIA_MAX bu yüzden küçük). */
  const res = await fetch(req);
  if (res && (res.type === 'opaque' || res.status === 200)) {
    try {
      await cache.put(req.url, res.clone());
      // En eski kopyalar atılıyor (Cache anahtarları ekleme sırasıyla geliyor).
      const keys = await cache.keys();
      for (let i = 0; i < keys.length - MEDIA_MAX; i++) await cache.delete(keys[i]);
    } catch (e) { /* kota doldu: görsel yine de ekranda, yalnızca kopya yok */ }
  }
  return res;
}

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (isShell(url)) {
    event.respondWith(networkFirst(event, req, SHELL, 0));
  } else if (isApp(url)) {
    event.respondWith(networkFirst(event, req, APP, isPage(url) ? PAGE_TIMEOUT_MS : APP_TIMEOUT_MS));
  } else if (isLib(url)) {
    event.respondWith(libFirst(event, req));
  } else if (isMedia(url)) {
    event.respondWith(mediaFirst(req));
  }                                              // geri kalanı ağa, dokunulmadan
});

/* Koç çıkış yapınca sayfa bu mesajı yolluyor: saklanan sporcu fotoğrafları o cihazda
   kalmasın (ortak kullanılan bir telefon/bilgisayarda bir sonraki kişi görmesin). */
self.addEventListener('message', event => {
  const d = event.data;
  if (d && d.coachos === 'clear-media') event.waitUntil(caches.delete(MEDIA));
  /* Sayfa bir Storage görselini çizemedi: o adresin kopyası (varsa) bozuk bir opak yanıt.
     Silinip silinmediği sayfaya bildiriliyor; yalnızca silindiyse yeniden denemenin anlamı
     var (kopya yoksa hata ağdan geliyor, yeniden istemek aynı hatayı getirir). */
  else if (d && d.coachos === 'drop-media' && typeof d.url === 'string') {
    const port = event.ports && event.ports[0];
    const reply = dropped => { try { if (port) port.postMessage({ dropped }); } catch (e) {} };
    let url = null;
    try { url = new URL(d.url); } catch (e) {}
    if (!url || !isMedia(url)) { reply(false); return; }
    event.waitUntil(caches.open(MEDIA).then(c => c.delete(url.href)).then(reply, () => reply(false)));
  }
});

/* Yeni worker'ın beklemeden devreye girmesi. Bildirim taşıyan bir worker'da
   "eski sürüm açık sekme kapanana kadar beklesin" davranışının bir faydası yok;
   aksine, uyarı biçimi değiştiğinde koçun telefonunda günlerce eski worker
   kalabiliyor. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  // Eski sürümlerden kalan kabuk kopyaları temizleniyor; adları sürümle birlikte
  // değiştiği için bu, "eski bir uyarı sayfası geri geldi" ihtimalini kapatıyor.
  try {
    const names = await caches.keys();
    const current = [SHELL, APP, LIBS, MEDIA];
    await Promise.all(names.filter(n => n.startsWith('coachos-') && current.indexOf(n) < 0)
      .map(n => caches.delete(n)));
  } catch (e) {}
  await self.clients.claim();
})()));
