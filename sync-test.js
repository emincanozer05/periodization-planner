/* ═══════════════════════════════════════════════════════════════════════════
   SENKRON DENETİMİ — bulut senkronunun kilitlenmediğini kanıtlar

   "Gösterge sarıda kalıyor" bu depoda defalarca geri geldi ve her seferinde
   sebebi başkaydı: bir keresinde dinleyici uyanmıyordu, bir keresinde yazım
   kilidi hiç açılmıyordu, bir keresinde taşıma katmanı o ağda geçmiyordu.
   Ortak yanları şu: HEPSİ ancak GERÇEK bir cihazda, gerçek bir ağın bozulduğu
   anda ortaya çıkıyor — yani kimsenin elinde tutup deneyemediği bir yerde.

   Bu betik o anı masaya getiriyor. index.html içindeki senkron modülünü OLDUĞU
   GİBİ (kopyalamadan, tek satırını değiştirmeden) alıp sahte bir Firestore'a
   bağlıyor, sonra bağlantıyı bilerek bozuyor: onay hiç gelmiyor, dinleyici
   ölüyor, sunucuya hiç ulaşılamıyor. Her senaryoda sorulan soru tek:
   CİHAZ KENDİNİ KURTARIYOR MU?

   Kurulum gerekmiyor — ne React ne başka bir paket. Modülün kullandığı üç hook
   (useState/useEffect/useRef) aşağıda birkaç satırda karşılanıyor; senkronun
   kendi kodu hiç taklit edilmiyor, asıl sınanan o.

   Çalıştırma:  node sync-test.js
   Başka bir sürümü sınamak için:  SYNCTEST_ROOT=/bir/klasör node sync-test.js
   (o klasördeki index.html okunur — bir düzeltmenin gerçekten bir şeyi
    değiştirdiğini, eski sürümü aynı senaryolardan geçirerek görmek için.)
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');

/* ─── minik hook çalıştırıcısı ────────────────────────────────────────────
   Senkron modülü yalnızca useState, useEffect ve useRef kullanıyor. React'in
   tamamını depoya indirmektense üçünü burada karşılıyoruz. Davranış React'le
   aynı: state değişince bileşen yeniden çalışır, efektler bağımlılıkları
   değiştiğinde (önce temizlik, sonra yenisi) yeniden kurulur. */
function mountHook(render) {
  const hooks = [];
  let i = 0, mounted = true, queued = false;
  const pass = () => {
    i = 0;
    const out = render();
    // Efektler render'dan SONRA koşar — React'teki sıra bu.
    for (const h of hooks) {
      if (h.kind !== 'effect' || !h.dirty) continue;
      h.dirty = false;
      if (h.cleanup) { try { h.cleanup(); } catch (e) {} h.cleanup = null; }
      const c = h.fn();
      h.cleanup = typeof c === 'function' ? c : null;
    }
    return out;
  };
  const schedule = () => {
    if (queued || !mounted) return;
    queued = true;
    setTimeout(() => { queued = false; if (mounted) pass(); }, 0);
  };
  const same = (a, b) => a && b && a.length === b.length && a.every((v, k) => Object.is(v, b[k]));
  globalThis.useState = init => {
    const h = hooks[i++] || (hooks[i - 1] = { kind: 'state', v: typeof init === 'function' ? init() : init });
    const set = nv => {
      const next = typeof nv === 'function' ? nv(h.v) : nv;
      if (Object.is(next, h.v)) return;
      h.v = next; schedule();
    };
    return [h.v, set];
  };
  globalThis.useRef = init => hooks[i++] || (hooks[i - 1] = { kind: 'ref', current: init });
  globalThis.useEffect = (fn, deps) => {
    const h = hooks[i++] || (hooks[i - 1] = { kind: 'effect', deps: null, cleanup: null, first: true });
    if (h.first || !deps || !same(deps, h.deps)) { h.dirty = true; h.fn = fn; h.deps = deps; }
    h.first = false;
  };
  pass();
  return { rerender: pass, unmount() { mounted = false; for (const h of hooks) if (h.cleanup) { try { h.cleanup(); } catch (e) {} } } };
}

/* ─── sahte Firestore ─────────────────────────────────────────────────────
   Gerçeğinin bu senaryolar için önemli olan üç huyunu taşır:
     • yazım ÖNCE yerel kopyaya işlenir, sunucu onayı AYRI gelir (kalıcı önbellek),
     • her anlık görüntü kaynağını söyler (önbellek mi sunucu mu, bekleyen yazım var mı),
     • onay hiç gelmeyebilir — commit'in sözü sonsuza kadar sonuçlanmayabilir. */
function fakeFirestore() {
  const docs = new Map();
  const subs = [];
  const held = [];      // onayı bekletilen commit'ler
  const api = {
    ack: true,          // commit sunucu onayı veriyor mu
    serverSnaps: true,  // anlık görüntüler sunucudan mı geliyor (false → hep önbellek)
    holdSnap: false,    // ilk anlık görüntüyü tut (cihaz henüz "hazır" olamasın)
    rules: false,       // firestore.rules'taki manifest kuralı: `base` buluttaki rev'i tutmalı
    /* TAKILI BAĞLANTI. Ağ sağlam, ama SDK'nın sunucuyla açtığı bağlantı ölü: tablet uykudan
       döndüğünde, Wi-Fi el değiştirdiğinde olan bu. Hiçbir yazım onaylanmaz, sunucudan
       okuma dönmez, yeniden abone olmak da yalnızca önbelleği getirir — çünkü yeni dinleyici
       AYNI ölü bağlantıyı kullanır. Bunu yalnızca bağlantının kendisini kapatıp açmak
       (disableNetwork → enableNetwork) düzeltir; sayfayı yenilemek de düzeltir, ama o koçun
       elindeki işi siler.
       Takılıyken iki ayrı gerçek var: CİHAZIN gördüğü (docs: kendi kuyruğundaki yazımlar
       işlenmiş) ve SUNUCUNUN tuttuğu (server: başka cihazların yazımları buraya düşer).
       Bağlantı açılınca cihaz sunucunun gerçeğine döner ve kuyruğu SIRAYLA gönderir; her
       yazım o anki sunucu hâline göre kurala takılabilir — gerçeğinde olduğu gibi. */
    wedged: false,
    server: null,
    queue: [],
    kicks: 0,
    rejected: 0,
    commits: 0, listens: 0, hung: 0,
    now: () => ({ toMillis: () => Date.now() }),
    /* Ağ geri geldi. Gerçeğinde de olan bu: bekleyen yazımlar kuyruktan çıkıp onaylanır —
       cihaz yeni bir tur açmayı beklemek zorunda kalmaz. */
    recover() { api.ack = true; held.splice(0).forEach(r => r()); api.emit({}); },
    /* Sunucuya başka bir cihazdan yazım. Bağlantı takılıyken bu cihaza ulaşmaz: sunucuda
       bekler, bağlantı yeniden açılınca gelir. */
    serverSet(id, v) { (api.wedged ? api.server : docs).set(id, v); },
    wedge(kicksToHeal) { api.wedged = true; api.server = new Map(docs); api.kicksToHeal = kicksToHeal || 1; },
  };
  const never = () => new Promise(() => {});
  /* SUNUCU OKUMASI DÜŞÜYOR. Bağlantı uykudan sonra ölü ya da ağ gidip geliyorken
     `get({source:'server'})` beklemez, Firestore'un çevrimdışı hatasıyla hemen reddedilir
     ("Failed to get documents from server", kod: unavailable). */
  api.readFail = false;
  const unavailable = () => Object.assign(new Error('Failed to get documents from server.'), { code: 'unavailable' });
  /* firestore.rules → syncHeadOk: manifest, buluttakinin rev'ini `base` olarak taşımıyorsa
     reddedilir. Batch atomiktir: hiçbir işlem uygulanmaz. */
  const ruleBlocks = (ops, store) => api.rules && ops.some(([kind, id, v]) => kind === 'set' && id === 'coach1' && v && v.base !== undefined
    && store.has(id) && store.get(id).rev !== undefined && store.get(id).rev !== v.base);
  const denied = () => Object.assign(new Error('Missing or insufficient permissions.'), { code: 'permission-denied' });
  const fromServerOpt = o => !!(o && o.source === 'server');
  const snapshotOf = (uid, opts) => {
    const rows = [...docs.entries()].filter(([, v]) => v.userId === uid);
    const changes = rows.map(([id, v]) => ({ type: 'added', doc: { id, data: () => v } }));
    return {
      metadata: { fromCache: !api.serverSnaps || api.wedged, hasPendingWrites: !!(opts && opts.pending) || api.queue.length > 0 || !!api.pendingId },
      size: rows.length,
      forEach: cb => rows.forEach(([id, v]) => cb({ id, data: () => v,
        metadata: { fromCache: !api.serverSnaps || api.wedged, hasPendingWrites: id === api.pendingId || !!(opts && opts.pending) || api.queue.length > 0 } })),
      docChanges: () => changes,
    };
  };
  const emit = opts => subs.forEach(s => { try { s.next(snapshotOf(s.uid, opts)); } catch (e) { console.log('  (snapshot threw) ' + e.message); } });
  const stamp = v => {
    const out = {};
    for (const k of Object.keys(v)) out[k] = (v[k] && v[k].__server) ? api.now() : v[k];
    return out;
  };
  /* users/<uid>/snapshots ve snapshot_parts (günlük yedek). */
  api.users = new Map(); api.txDeletes = 0;
  const usersCol = { doc: uid => ({ collection: c => {
    const pre = uid + '/' + c + '/', ref = id => ({ __id: '@' + pre + id, get: async () => ({ exists: api.users.has(pre + id), data: () => api.users.get(pre + id) }), set: async v => { if (api.usersFail) throw denied(); api.users.set(pre + id, v); } });
    return { doc: ref, get: async () => { const l = [...api.users].filter(([k]) => k.startsWith(pre)); return { forEach: f => l.forEach(([k, v]) => f({ id: k.slice(pre.length), data: () => v })) }; } };
  } }) };
  const db = {
    /* Bağlantıyı kapatıp aç. Takılı bağlantıyı yalnızca bu düzeltir: sunucuda bekleyen
       yazımlar gelir, kuyruktaki yazımlar onaylanır. Gerçek bir kesintide (ack=false) işe yaramaz. */
    disableNetwork: async () => {},
    enableNetwork: async () => {
      api.kicks++;
      if (!api.wedged) return;
      if (--api.kicksToHeal > 0) return;   // ağ hâlâ kötü: bu deneme de tutmadı
      api.wedged = false;
      docs.clear(); api.server.forEach((v, id) => docs.set(id, v)); api.server = null;
      for (const q of api.queue.splice(0)) {
        if (ruleBlocks(q.ops, docs)) { api.rejected++; q.rej(denied()); continue; }
        q.ops.forEach(([kind, id, v]) => kind === 'del' ? docs.delete(id) : docs.set(id, v));
        q.res();
      }
      emit({});
    },
    /* Yalnızca bağlantı varken çalışır (gerçeğinde de öyle): kuyruğa girmez. */
    runTransaction: async fn => {
      if (api.wedged || !api.ack || api.readFail) throw unavailable();
      const dels = [];
      await fn({ get: async ref => ({ exists: docs.has(ref.__id), data: () => docs.get(ref.__id) }), delete: ref => dels.push(ref.__id) });
      dels.forEach(id => docs.delete(id)); api.txDeletes += dels.length;
      if (dels.length) emit({});
    },
    collection: name => name === 'users' ? usersCol : ({
      doc: id => ({ __id: id,
        get: async o => { if (api.readFail && fromServerOpt(o)) throw unavailable(); if (api.wedged && fromServerOpt(o)) return never(); if (fromServerOpt(o) && id !== 'coach1' && !docs.has(id)) throw denied(); return { exists: docs.has(id), data: () => docs.get(id) }; },
        set: async v => { docs.set(id, stamp(v)); emit({}); } }),
      where: (f, op, uid) => ({
        get: async o => { if (api.readFail && fromServerOpt(o)) throw unavailable(); if (api.wedged && fromServerOpt(o)) return never(); return snapshotOf(uid, {}); },
        onSnapshot: (o, next, err) => {
          api.listens++;
          const s = { uid, next, err };
          subs.push(s);
          const first = () => { if (!subs.includes(s)) return; if (api.holdSnap) return setTimeout(first, 50); next(snapshotOf(uid, {})); };
          setTimeout(first, 0);
          return () => { const k = subs.indexOf(s); if (k >= 0) subs.splice(k, 1); };
        },
      }),
    }),
    batch: () => {
      const ops = [];
      return {
        set: (ref, v) => ops.push(['set', ref.__id, v]),
        delete: ref => ops.push(['del', ref.__id]),
        commit: () => {
          /* users/<uid>/… (yedek, kurtarma kopyası) senkron koleksiyonunun parçası değildir: ayrı durur. */
          if (ops.length && ops.every(([, id]) => id[0] === '@')) {
            if (api.usersFail) return Promise.reject(denied());
            ops.forEach(([kind, id, v]) => kind === 'del' ? api.users.delete(id.slice(1)) : api.users.set(id.slice(1), stamp(v)));
            return Promise.resolve();
          }
          api.commits++;
          if (api.wedged) {
            // Cihazın kendi görüşüne işlenir, sunucuya gitmez: kuyrukta bekler.
            const st = ops.map(([kind, id, v]) => [kind, id, kind === 'del' ? v : stamp(v)]);
            st.forEach(([kind, id, v]) => kind === 'del' ? docs.delete(id) : docs.set(id, v));
            api.hung++;
            emit({ pending: true });
            return new Promise((res, rej) => api.queue.push({ ops: st, res, rej }));
          }
          if (ruleBlocks(ops, docs)) { api.rejected++; return Promise.reject(denied()); }
          // Yerel kopyaya HER HÂLDE işlenir — gerçeğinde de yazım önce diske gider.
          ops.forEach(([kind, id, v]) => kind === 'del' ? docs.delete(id) : docs.set(id, stamp(v)));
          if (api.ack) { emit({}); return Promise.resolve(); }
          api.hung++;
          emit({ pending: true });                       // bekleyen yazım: bulutta değil, cihazda
          return new Promise(res => held.push(res));     // onay ağ dönene kadar gelmiyor
        },
      };
    },
  };
  api.db = db; api.docs = docs; api.subs = subs; api.emit = emit;
  api.killListener = code => subs.slice().forEach(s => s.err && s.err({ code }));
  return api;
}

/* ─── sahne kurulumu ──────────────────────────────────────────────────── */
const USER = { uid: 'coach1', email: 'a@b.c', isAnonymous: false };

function makeWorld() {
  const fake = fakeFirestore();
  const store = {};
  const evts = {};
  const on = (t, f) => (evts[t] = evts[t] || []).push(f);
  const win = {
    addEventListener: on, removeEventListener: () => {},
    __fsTransport: 'auto', worked: 0, switched: 0, reloaded: 0,
    __fsTransportWorks() { win.worked++; },
    __fsSwitchTransport() { win.switched++; return true; },
  };
  return {
    fake, win, evts,
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    sessionStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    document: { visibilityState: 'visible', addEventListener: on, removeEventListener: () => {} },
    navigator: { onLine: true },
    location: { reload() { win.reloaded++; } },
    firebase: {
      apps: [{}],
      firestore: Object.assign(() => fake.db, { FieldValue: { serverTimestamp: () => ({ __server: 1 }) } }),
      auth: () => ({ getRedirectResult: () => Promise.resolve({}), onAuthStateChanged: cb => { setTimeout(() => cb(USER), 0); return () => {}; }, signOut: () => Promise.resolve() }),
    },
  };
}

/* Senkron modülünü index.html'den OLDUĞU GİBİ al. Kopyalamak, sınanan şeyin
   yayına giden şey olmaktan çıkması demek olurdu.

   Tarayıcı yüzeyi (firebase, window, document…) küresel değişken olarak DEĞİL, bu
   fonksiyonun parametresi olarak veriliyor: her senaryo kendi dünyasına kilitleniyor.
   Aksi hâlde bir senaryodan artakalan zamanlayıcı — mesela 15 saniye sonra dönen takılı
   bir commit — bir sonraki senaryonun bulutuna yazıyor ve ortada olmayan bir hata
   görünüyordu. */
function loadSyncModule(world, sm = globalThis) {
  const html = fs.readFileSync((process.env.SYNCTEST_ROOT||__dirname) + '/index.html', 'utf8');
  const a = html.indexOf('const FB=()=>(typeof firebase');
  const b = html.indexOf('function LoadingScreen(){');
  if (a < 0 || b < 0) throw new Error('senkron modülü index.html içinde bulunamadı');
  const src = html.slice(a, b);
  const stub = `
    const {smController, smGuard, smFromDocs, smSeasonOf, smSeasonView, smSeasonShared}=sm, MIGRATE_PARTS=null;
    let _n=0; const uid=()=>'id'+(++_n);
    /* Gerçek migrate'in parmak izi çevirisinin taklidi: uzun iz (__longSig) taşıyan hâl küçültülür
       ve bekleyen yazım sayılır (bkz. scenarioSigCompactWritten). */
    const migrate=x=>{if(x&&x.__longSig){delete x.__longSig;_sigCompactPending++;}return x;};
    const makeDefault=()=>({activeTeamId:'t0',teams:[{id:'t0',setup:{teamName:'Örnek'},days:{},athletes:[]}],templates:[]});
    const stripDeviceOnly=o=>{if(!o||typeof o!=='object')return o;const{activeTeamId,...r}=o;return r;};
    const restoredLocalMedia=c=>c; const hasPendingMedia=()=>false;
    const liftLocalMedia=async()=>false; const liftPaused=()=>true;
    const _lmCache=new Map(); const lmSweep=()=>{}; const mediaReport=()=>'';
    let _sigCompactPending=0;
  `;
  const args = ['bag', 'firebase', 'window', 'document', 'navigator', 'location', 'localStorage', 'sessionStorage',
    'Worker', 'Blob', 'requestIdleCallback', 'cancelIdleCallback'];
  const bag = {};
  new Function('sm', ...args, stub + src + '\n;bag.useCloudSync=useCloudSync;bag.slogText=slogText;bag.slogPrevText=slogPrevText;bag.slog=slog;bag.slogSave=slogSave;bag.lsSave=lsSave;bag.splitChunks=splitChunks;bag.idsDelta=idsDelta;bag.lsFlush=lsFlush;bag.sigCompacted=n=>{_sigCompactPending=n;};bag.SYNC_FLAGS=SYNC_FLAGS;bag.SYNC_DEFAULT_ON=SYNC_DEFAULT_ON;bag.syncFlag=syncFlag;bag.syncCfgSet=syncCfgSet;bag.syncCfgSnap=syncCfgSnap;bag.syncFlagTrip=syncFlagTrip;bag.syncFlagsFromUrl=syncFlagsFromUrl;bag.syncFlagsReport=syncFlagsReport;bag.createDataStore=createDataStore;')(
    sm, bag, world.firebase, world.win, world.document, world.navigator, world.location,
    world.localStorage, world.sessionStorage,
    undefined, undefined, undefined, undefined);   // Worker/Blob yok → parçalama ana iş parçacığında
  return bag;
}

const sleep = ms => new Promise(r => setTimeout(r, ms));

function mountApp() {
  const out = { sync: null, data: null, setData: null };
  const h = mountHook(() => {
    const [data, setData] = useState(makeDefaultState());
    out.data = data; out.setData = setData;
    out.sync = BAG.useCloudSync(data, setData);
    return null;
  });
  return { out, h };
}
/* Uygulamanın bugünkü kurulumu (690): veri depoda (445 → createDataStore), senkron en güncel hâli depodan okur.
   Ekran depoya abonedir; değişince yeniden çizilir (useSyncExternalStore'un karşılığı). */
function mountAppStore() {
  const out = { sync: null, data: null, setData: null };
  const store = BAG.createDataStore(makeDefaultState());
  const h = mountHook(() => {
    const [, force] = useState(0);
    useEffect(() => store.subscribe(() => force(x => x + 1)), []);
    const data = store.get();
    out.data = data; out.setData = store.set;
    out.sync = BAG.useCloudSync(data, store.set, store.get);
    return null;
  });
  return { out, h, store };
}
const makeDefaultState = () => ({ activeTeamId: 't0', teams: [{ id: 't0', setup: { teamName: 'Örnek' }, days: {}, athletes: [] }], templates: [] });
const realState = n => ({ activeTeamId: 't0', teams: [{ id: 't0', setup: { teamName: 'Takım' }, days: {}, athletes: [{ id: 'a1', name: 'Ali', note: 'n' + n }] }], templates: [] });
/* Masaüstünün yazdığı hâl: BAŞKA bir sporcu ekliyor ve Ali'ye dokunmuyor. Böylece
   birleştirmenin iki tarafı da sınanıyor — uzak ekleme geliyor mu, buradaki düzenleme
   duruyor mu — ve sonuç bir çakışma kuralına değil, gerçekten kayıpsız birleşmeye bağlı. */
const withSecond = (n, m) => ({ activeTeamId: 't0', teams: [{ id: 't0', setup: { teamName: 'Takım' }, days: {}, athletes: [{ id: 'a1', name: 'Ali', note: 'n' + n }, { id: 'a2', name: 'Veli', note: 'm' + m }] }], templates: [] });

/* BAŞKA BİR CİHAZIN YAZIMI. İkinci bir uygulama örneği kurmak yerine buluta doğrudan
   yazıyoruz: sınanan şey "iki cihaz aynı anda ne yapar" değil, BU cihazın bulutta olan
   bitenden haberdar olup olmadığı. Parçalar içerik adresli olduğu için birleştirme
   dokümanın ADINA değil içindeki `h` alanına bakar; tek parçalık bir set bu yüzden elle
   kurulabiliyor. emit YOK — bu, uyuyan/ölmüş bir dinleyicinin teslim etmediği yazım. */
function remoteWrite(w, state, rev, base) {
  const h = 'uzak' + rev;
  w.fake.serverSet('coach1_' + h, { userId: 'coach1', c: JSON.stringify(state), h, rev });
  const m = { userId: 'coach1', v: 2, n: 1, rev, ids: [h], st: w.fake.now() };
  if (base !== undefined) m.base = base;   // yazan cihazın dayandığı hâl (yeni sürüm bunu her yazımda koyar)
  w.fake.serverSet('coach1', m);
}
const cloudRev = w => (w.fake.docs.get('coach1') || {}).rev;

let BAG = null;
let pass = 0, fail = 0, failedHere = 0;
const check = (name, ok, detail) => {
  ok ? pass++ : (fail++, failedHere++);
  console.log((ok ? '  ok   ' : '  FAIL ') + name + (ok || !detail ? '' : '\n         ' + detail));
};
/* Bir senaryo düştüğünde cihazın o an ne yaşadığını görmek gerekiyor — sarının
   sebebini ayıran şey tam olarak bu günlük. Geçen senaryoda basmıyoruz. */
const scene = name => { console.log('\n== ' + name + ''); failedHere = 0; };
const endScene = () => { if (failedHere || process.env.SYNCTEST_LOG) console.log('  --- senkron günlüğü ---\n' + BAG.slogText().replace(/^/gm, '  ')); };

/* ─── senaryolar ──────────────────────────────────────────────────────── */

async function scenarioHappyPath() {
  scene('bağlantı sağlamken: düzenleme buluta gider, gösterge yeşile döner');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  check('manifest bulutta', w.fake.docs.has('coach1'), 'dokümanlar: ' + [...w.fake.docs.keys()].length);
  check('parçalar bulutta', [...w.fake.docs.keys()].some(k => k !== 'coach1'));
  endScene(); h.unmount();
}

async function scenarioWedgedNetwork() {
  scene('ağ "açık görünüp" veri geçirmiyorken: cihaz donmuyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(800);
  const firstCommits = w.fake.commits;
  check('ilk yazım geçti', firstCommits > 0, 'commit=' + firstCommits);

  w.fake.ack = false;                       // onay bundan sonra gelmeyecek
  out.setData(realState(2));
  await sleep(1000);
  check('takılan yazım için sarı yanıyor', out.sync.status === 'syncing', 'status=' + out.sync.status);
  check('düzenleme yine de yola çıktı', w.fake.hung > 0, 'bekleyen commit=' + w.fake.hung);

  /* ASIL SORU. Eskiden yazım kilidi commit'in sözünü beklerdi; o söz hiç sonuçlanmayınca
     kilit bir daha açılmaz ve cihaz BİR DAHA HİÇ yazamazdı — "sarıda kalıyor" buydu.
     Onay artık süreye bağlı olduğuna göre sonraki düzenleme yine de yola çıkmalı. */
  const before = w.fake.commits;
  out.setData(realState(3));
  await sleep(COMMIT_WAIT);
  check('takılı commit sonraki düzenlemeyi kilitlemiyor', w.fake.commits > before,
    'commit ' + before + ' → ' + w.fake.commits);

  w.fake.recover();                         // ağ geri geldi, bekleyenler onaylandı
  await sleep(3000);
  check('ağ dönünce yeşile geçiyor', out.sync.status === 'synced', 'status=' + out.sync.status);
  check('son düzenleme bulutta', JSON.stringify([...w.fake.docs.values()]).includes('n3'));
  endScene(); h.unmount();
}

async function scenarioListenerDies() {
  scene('dinleyici ölünce: kendi kendine yeniden abone oluyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  const listensBefore = w.fake.listens;
  w.fake.killListener('unavailable');
  await sleep(300);
  check('geçici hata kırmızı yakmıyor', out.sync.status !== 'error', 'status=' + out.sync.status);
  await sleep(3000);
  check('yeni dinleyici kuruldu', w.fake.listens > listensBefore, 'abone ' + listensBefore + ' → ' + w.fake.listens);

  // İzin hatası gerçekten kalıcıdır: onu tekrar denemek yanlış olurdu.
  w.fake.killListener('permission-denied');
  await sleep(300);
  check('izin hatası kırmızı yakıyor', out.sync.status === 'error', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

async function scenarioNeverReachesServer() {
  scene('sunucuya hiç ulaşılamıyorken: taşıma değiştirilip bir kez yenileniyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  w.fake.serverSnaps = false;               // her anlık görüntü ÖNBELLEKTEN
  const { out, h } = mountApp();
  await sleep(1000);
  check('sunucuya ulaşılamadığı görülüyor', out.sync.diag().sawServer === false);
  await sleep(28000);                       // STALL_MS + gözcü turu
  check('taşıma bir kez değiştirildi', w.win.switched === 1, 'switched=' + w.win.switched);
  check('sayfa bir kez yenilendi', w.win.reloaded === 1, 'reloaded=' + w.win.reloaded);
  endScene(); h.unmount();
}

async function scenarioDroppedEdit() {
  scene('hazır olmadan yapılan düzenleme: gözcü onu buluyor ve yazıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  w.fake.holdSnap = true;                   // dinleyici daha konuşmuyor → ready hiç olmuyor
  const { out, h } = mountApp();
  await sleep(300);
  out.setData(realState(9));                // debounce turu ready olmadığı için bu düzenlemeyi DÜŞÜRÜR
  await sleep(800);
  check('hazır değilken düzenleme buluta gitmiyor', !w.fake.docs.has('coach1'));
  check('gösterge sarıda', out.sync.status === 'syncing', 'status=' + out.sync.status);
  w.fake.holdSnap = false;                  // dinleyici konuştu, ama düşen düzenlemeyi kimse hatırlatmıyor
  await sleep(5000);                        // gözcü iki saniyede bir bakıyor
  check('gözcü düşmüş düzenlemeyi yazdı', w.fake.docs.has('coach1'), 'dok=' + [...w.fake.docs.keys()].length);
  check('gösterge yeşile döndü', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

async function scenarioNoWriteStorm() {
  scene('her şey senkronken: gözcü boş yere yazmıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  const settled = w.fake.commits;
  await sleep(7000);                        // üç-dört gözcü turu
  check('yeni commit açılmadı', w.fake.commits === settled, 'commit ' + settled + ' → ' + w.fake.commits);
  check('gösterge yeşil kaldı', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

/* "Masaüstünde değiştirdim, telefonda geç göründü"ün senaryosu.
   Telefon cebe girer, tarayıcı sekmeyi dondurur ve Firestore'un akışı sessizce ölür.
   Masaüstü bu sırada yazar. Telefon geri açıldığında ÖNEMLİ OLAN ŞU: dinleyici hâlâ ölü,
   yani ekrandaki hâli düzeltecek bir anlık görüntü GELMİYOR. Cihaz kendi başına sormazsa
   koç eski hâle bakmaya devam eder — ve gözcü de sormaz, çünkü cihaz "hazır ve temiz"
   görünür. Bu yüzden burada abonelik dönüşte geri konuluyor ama hiçbir şey teslim
   etmiyor: sınanan tam olarak cihazın KENDİ sorusu. */
async function scenarioPhoneWakesUp() {
  scene('telefon cebe girip geri açılınca: masaüstünün değişikliğini görüyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  check('telefon senkron', out.sync.status === 'synced', 'status=' + out.sync.status);

  w.document.visibilityState = 'hidden';                  // telefon cebe girdi
  (w.evts.visibilitychange || []).forEach(f => f());
  const sleeping = w.fake.subs.splice(0);                 // akış öldü: artık hiçbir şey teslim edilmiyor
  remoteWrite(w, realState(7), Date.now() + 5000);        // masaüstü yazdı
  await sleep(21000);                                     // HIDE_GAP_MS'ten uzun bir ara
  check('uyurken değişiklik gelmiyor (beklenen)', !JSON.stringify(out.data).includes('n7'));

  w.fake.subs.push(...sleeping);                          // abonelik geri kondu — ama ölü, teslim etmiyor
  w.document.visibilityState = 'visible';
  (w.evts.visibilitychange || []).forEach(f => f());
  await sleep(3000);
  check('dönüşte masaüstünün değişikliği ekrana geldi', JSON.stringify(out.data).includes('n7'),
    'ekrandaki: ' + JSON.stringify(out.data).slice(0, 140));
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

/* Dönüş sınavı BOŞ YERE iş çıkarmamalı: bulutta yeni bir şey yoksa ne çekim olur ne yazım.
   Aksi hâlde her cebe girip çıkışta koleksiyonun tamamı yeniden okunurdu. */
async function scenarioWakeUpCostsNothing() {
  scene('dönüşte bulut aynıysa: fazladan çekim de yazım da yok');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  const settled = w.fake.commits;
  w.document.visibilityState = 'hidden';
  (w.evts.visibilitychange || []).forEach(f => f());
  await sleep(21000);
  w.document.visibilityState = 'visible';
  (w.evts.visibilitychange || []).forEach(f => f());
  await sleep(2500);
  check('yeni commit açılmadı', w.fake.commits === settled, 'commit ' + settled + ' → ' + w.fake.commits);
  check('gösterge yeşil kaldı', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

/* "PC ile telefon senkron değil"in birinci hâli: telefonun KENDİ yazımı oturmamış.
   Firestore'un "bekleyen yazım var" damgası GÖRÜNTÜNÜN TAMAMI için konur — tek bir
   oturmamış doküman, içinde masaüstünün yepyeni manifesti duran görüntüyü de damgalar.
   Cihaz o damgayı "kendi yankım" diye okuyup görüntüyü atarsa, cebe girerken yarıda kalan
   tek bir yazım onu uzak değişikliklere sağır bırakır: masaüstünde yazılan antrenman
   telefonda HİÇ görünmez ve görüntüler gelmeye devam ettiği için kimse durumu fark etmez. */
async function scenarioPendingWriteBlindness() {
  scene('kendi yazımı oturmamışken: masaüstünün değişikliğini yine de görüyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  check('telefon senkron', out.sync.status === 'synced', 'status=' + out.sync.status);

  w.fake.ack = false;                                  // bundan sonra hiçbir onay gelmiyor
  out.setData(realState(2));                           // yazım kuyrukta kalıyor → bekleyen yazım
  await sleep(1200);
  check('telefonun yazımı yolda', out.sync.status === 'syncing', 'status=' + out.sync.status);

  remoteWrite(w, withSecond(1, 5), Date.now() + 5000); // masaüstü yazdı
  w.fake.emit({ pending: true });                      // dinleyici teslim etti — içinde bizim bekleyenimiz de var
  await sleep(1500);
  check('masaüstünün eklediği sporcu ekrana geldi', JSON.stringify(out.data).includes('m5'),
    'ekrandaki: ' + JSON.stringify(out.data).slice(0, 160));
  check('telefonun kendi düzenlemesi duruyor', JSON.stringify(out.data).includes('n2'),
    'ekrandaki: ' + JSON.stringify(out.data).slice(0, 160));
  check('gösterge sarı — yazımımız hâlâ yolda', out.sync.status === 'syncing', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

/* "PC ile telefon senkron değil"in ikinci hâli: telefon EKRANDA AÇIK duruyor ve akışı
   sessizce ölüyor. Dönüş sınavı yalnızca uygulamaya dönüldüğünde sorar; gözcünün dinleyiciyi
   tazeleyen dalı yalnızca cihaz bir şey beklerken çalışır. Açık, temiz ve "hazır" görünen
   bir telefon ikisine de girmez — masaüstündeki antrenman oraya hiç düşmez. */
async function scenarioSilentStream() {
  scene('telefon açıkken akış ölürse: sessizlik sınavı bulutu soruyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  check('telefon senkron', out.sync.status === 'synced', 'status=' + out.sync.status);

  w.fake.subs.splice(0);                                // akış öldü: artık hiçbir görüntü teslim edilmiyor
  remoteWrite(w, withSecond(1, 8), Date.now() + 5000);  // masaüstü yazdı
  await sleep(12000);
  check('ölü akış tek başına bir şey getirmiyor (beklenen)', !JSON.stringify(out.data).includes('m8'));
  await sleep(45000);                                   // sessizlik eşiği (30sn) + gözcü turu
  check('sessizlik sınavı uzak hâli getirdi', JSON.stringify(out.data).includes('m8'),
    'ekrandaki: ' + JSON.stringify(out.data).slice(0, 160));
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

/* Sessizlik sınavının bedeli sınırlı kalmalı: bulutta yeni bir şey yoksa ne yazım açılır
   ne de ekrandaki hâl değişir. Aksi hâlde açık duran her cihaz boşuna tur atardı. */
async function scenarioSilenceCostsNothing() {
  scene('akış sağlamken sessizlik: fazladan yazım yok');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  const settled = w.fake.commits;
  await sleep(45000);                                   // sessizlik eşiğinin ötesi
  check('yeni commit açılmadı', w.fake.commits === settled, 'commit ' + settled + ' → ' + w.fake.commits);
  check('gösterge yeşil kaldı', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

/* Haftanın takım seansları böyle kayboldu: başka bir cihaz bulutu kendi ESKİ kopyasıyla
   onardı, bu cihaz o sırada düzenleme yapmıyordu ve gelen hâli olduğu gibi kabul etti —
   kayıp bütün cihazlara yayıldı. Gelen hâl birçok seansı birden düşürüyorsa bu bir silme
   değildir: seanslar ekranda kalmalı ve buluta geri yazılmalı. */
const withSessions = ids => ({ activeTeamId: 't0', teams: [{ id: 't0', setup: { teamName: 'Takım' },
  days: Object.fromEntries(ids.map((id, i) => ['2026-10-1' + (2 + i), { date: '2026-10-1' + (2 + i), sessions: [{ id, name: 'Antrenman ' + id }], dailyNotes: '' }])),
  athletes: [{ id: 'a1', name: 'Ali' }] }], templates: [] });
const cloudState = w => {
  const m = w.fake.docs.get('coach1');
  return m ? m.ids.map(h => (w.fake.docs.get('coach1_' + h) || {}).c || '').join('') : '';
};
async function scenarioStaleOverwrite() {
  scene('başka cihaz bulutu eski kopyayla ezerse: seanslar silinmiyor, buluta geri yazılıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(withSessions(['s1', 's2', 's3', 's4', 's5']));
  await sleep(1500);
  check('cihaz senkron', out.sync.status === 'synced', 'status=' + out.sync.status);

  remoteWrite(w, withSessions([]), Date.now() + 5000);   // eski kopya: bu haftanın seansları yok
  w.fake.emit({});
  await sleep(3000);
  const scr = JSON.stringify(out.data);
  check('seanslar ekranda duruyor', ['s1', 's2', 's3', 's4', 's5'].every(id => scr.includes('"' + id + '"')), 'ekrandaki: ' + scr.slice(0, 200));
  const cl = cloudState(w);
  check('seanslar buluta geri yazıldı', ['s1', 's2', 's3', 's4', 's5'].every(id => cl.includes('"' + id + '"')), 'buluttaki: ' + cl.slice(0, 200));
  check('kullanıcıya not düşüldü', /seans eksikti/.test(out.sync.syncNote || ''), 'not=' + out.sync.syncNote);
  endScene(); h.unmount();
}
/* Koruma koçun kendi silmesini engellememeli: başka cihazda TEK bir seans silmek eskisi
   gibi her yere geçer. */
async function scenarioSingleDeleteSyncs() {
  scene('başka cihazda tek seans silinince: silme buraya da geçiyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(withSessions(['s1', 's2', 's3']));
  await sleep(1500);
  remoteWrite(w, withSessions(['s1', 's2']), Date.now() + 5000);
  w.fake.emit({});
  await sleep(2500);
  const scr = JSON.stringify(out.data);
  check('silinen seans gitti', !scr.includes('"s3"'), 'ekrandaki: ' + scr.slice(0, 200));
  check('diğerleri duruyor', scr.includes('"s1"') && scr.includes('"s2"'));
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

/* ÇEVRİMDIŞI TABLETİN DÖNÜŞÜ. Bu cihaz önce n1'i yazdı (rev r0), sonra notu n2 yaptı ve onu da
   yazdı. Tablet r0'ı görmüş, sonra çevrimdışı kalmış ve kendi düzenlemesini (Veli'yi ekledi)
   kuyruğa yazmış; ağ dönünce o kayıt buluta gitti — bu cihazın n2'sini HİÇ görmeden. Eskiden bu
   cihaz, kendi tarafında yazılmamış bir şey olmadığı için gelen hâli olduğu gibi alıyordu: n2
   her yerden siliniyordu. Gelen manifest dayandığı hâli (`base`) söylüyor; o hâl bu cihazdan
   eski olduğuna göre birleştirilmeli. */
async function scenarioBlindWriteMerged() {
  scene('başka cihaz son hâli görmeden yazarsa: iki tarafın değişikliği de kalıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  const r0 = cloudRev(w);
  out.setData(realState(2));
  await sleep(1500);
  check('cihaz senkron', out.sync.status === 'synced' && cloudState(w).includes('n2'), 'status=' + out.sync.status);

  remoteWrite(w, withSecond(1, 5), Date.now() + 5000, r0);   // tablet: r0'ın üstüne, n2'yi görmeden
  w.fake.emit({});
  await sleep(3000);
  const scr = JSON.stringify(out.data), cl = cloudState(w);
  check('bu cihazın düzenlemesi (n2) ekranda duruyor', scr.includes('"n2"'), 'ekrandaki: ' + scr.slice(0, 200));
  check('tabletin eklediği sporcu ekranda', scr.includes('"m5"'), 'ekrandaki: ' + scr.slice(0, 200));
  check('ikisi de buluta yazıldı', cl.includes('"n2"') && cl.includes('"m5"'), 'buluttaki: ' + cl.slice(0, 200));
  check('kullanıcıya not düşüldü', /birleştirildi/.test(out.sync.syncNote || ''), 'not=' + out.sync.syncNote);
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}
/* EKRANIN ÇİZİLMEMİŞ DÜZENLEMESİ (senkron analizi K4, S1). Kullanıcı bir değişiklik yapar ve AYNI ANDA başka bir
   cihazın yazımı gelir: ekran henüz yeniden çizilmeden senkron gelen hâli birleştirir. Senkron son ÇİZİLEN hâli
   okursa düzenleme birleştirmeye hiç girmez ve gelen hâl onun üstüne yazılır. Veri deposuyla (690'daki kurulum)
   senkron her zaman deponun son hâlini okur. `mount` hangi kurulumun sınandığını seçer. */
async function runUnrenderedEdit(mount, label) {
  scene('çizilmemiş düzenleme + aynı anda başka cihazın yazımı (' + label + '): ikisi de kalıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mount();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  const r0 = cloudRev(w);
  check('cihaz senkron', out.sync.status === 'synced' && cloudState(w).includes('n1'), 'status=' + out.sync.status);
  remoteWrite(w, withSecond(1, 5), Date.now() + 5000, r0);   // tablet: r0'ın üstüne Veli'yi ekledi
  out.setData(d => ({ ...d, teams: d.teams.map(t => ({ ...t, athletes: t.athletes.map(a => a.id === 'a1' ? { ...a, note: 'n7' } : a) })) }));
  w.fake.emit({});                                            // aynı tur: ekran henüz yeniden çizilmedi
  await sleep(3000);
  const scr = JSON.stringify(out.data), cl = cloudState(w);
  check('bu cihazın düzenlemesi (n7) ekranda', scr.includes('"n7"'), 'ekrandaki: ' + scr.slice(0, 200));
  check('tabletin eklediği sporcu ekranda', scr.includes('"m5"'), 'ekrandaki: ' + scr.slice(0, 200));
  check('ikisi de bulutta', cl.includes('"n7"') && cl.includes('"m5"'), 'buluttaki: ' + cl.slice(0, 200));
  endScene(); h.unmount();
}
const scenarioUnrenderedEditStore = () => runUnrenderedEdit(mountAppStore, 'veri deposu');

/* Aynısı, ama tablet ÇOK eski bir hâlden yazmış: dayandığı hâl bu cihazda artık yok. Kesin
   birleştirme yapılamıyor; yine de hiçbir şey silinmemeli. */
async function scenarioBlindWriteNoAncestor() {
  scene('çok eski bir hâlden körlemesine yazılırsa: hiçbir şey silinmiyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(2));
  await sleep(1500);
  remoteWrite(w, withSecond(1, 6), Date.now() + 5000, 1);
  w.fake.emit({});
  await sleep(3000);
  const scr = JSON.stringify(out.data), cl = cloudState(w);
  check('bu cihazın düzenlemesi duruyor', scr.includes('"n2"'), 'ekrandaki: ' + scr.slice(0, 200));
  check('tabletin eklediği sporcu geldi', scr.includes('"m6"'), 'ekrandaki: ' + scr.slice(0, 200));
  check('ikisi de bulutta', cl.includes('"n2"') && cl.includes('"m6"'), 'buluttaki: ' + cl.slice(0, 200));
  endScene(); h.unmount();
}
/* AYNI ANDA YAZAN İKİ CİHAZ (kural yayında). Masaüstü yazdı; bu cihazın dinleyicisi onu henüz
   teslim etmedi ve bu cihaz da tam o sırada yazdı. Eskiden geç kalan yazım öncekini eziyordu.
   Kural `base`'i tutmayan manifesti reddediyor; cihaz buluttakini okuyup birleştirmeli. */
async function scenarioConcurrentWriteRejected() {
  scene('aynı anda iki cihaz yazınca: kural geç kalanı durduruyor, o da birleştirip yazıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  w.fake.rules = true;
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  remoteWrite(w, withSecond(1, 7), Date.now() + 5000, cloudRev(w));   // masaüstü: emit YOK, henüz gelmedi
  out.setData(realState(3));
  await sleep(3000);
  const scr = JSON.stringify(out.data), cl = cloudState(w);
  check('bayat yazım reddedildi', w.fake.rejected > 0, 'reddedilen=' + w.fake.rejected);
  check('masaüstünün sporcusu bulutta kaldı', cl.includes('"m7"'), 'buluttaki: ' + cl.slice(0, 200));
  check('bu cihazın düzenlemesi de bulutta', cl.includes('"n3"'), 'buluttaki: ' + cl.slice(0, 200));
  check('ekranda ikisi de var', scr.includes('"m7"') && scr.includes('"n3"'), 'ekrandaki: ' + scr.slice(0, 200));
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}
/* Manifestin gösterdiği bir parça buluttan silinmiş (başka bir cihazın çöp toplayıcısı). Öteki
   cihazlar bu manifesti okuyamaz ve bir süre sonra kendi hâllerini üstüne yazarlar. İçeriği
   elinde tutan cihaz eksik parçayı geri yüklemeli. */
async function scenarioMissingChunkRepaired() {
  scene('manifestin bir parçası silinmişse: içeriği bilen cihaz onu geri yüklüyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(4));
  await sleep(1500);
  const ids = w.fake.docs.get('coach1').ids;
  w.fake.docs.delete('coach1_' + ids[0]);
  w.fake.emit({});
  await sleep(1500);
  check('eksik parça geri yüklendi', ids.every(x => w.fake.docs.has('coach1_' + x)), 'eksik: ' + ids.filter(x => !w.fake.docs.has('coach1_' + x)).join(','));
  check('bulut yeniden okunabiliyor', cloudState(w).includes('"n4"'));
  endScene(); h.unmount();
}

/* ─── EKSİK PARÇA: YENİ AÇILAN CİHAZ (telefonda yaşanan) ───────────────────────────
   Bulutta güncel manifestin bir parçası yok, içeriğini bilen açık bir cihaz da yok. Yeni açılan cihazın elinde yalnızca
   günlük yedekler var. Birkaç parçalık gerçek bir hâl, senkronun kendi bölücüsüyle kurulur. */
const bigNote = (k, w) => { let s = k * 7919 + 13, o = w + ' '; while (o.length < 30000) { s = (Math.imul(s ^ (s >>> 13), 0x5bd1e995) + 0x6D2B79F5) >>> 0; o += s.toString(36) + ' '; } return o; };
const bigState = words => ({ activeTeamId: 't0', teams: [{ id: 't0', setup: { teamName: 'Takım' }, days: {}, athletes: words.map((w, k) => ({ id: 'a' + k, name: 'S' + k, note: bigNote(k, w) })) }], templates: [] });
const seedCloud = (w, st, at) => {
  const parts = BAG.splitChunks(JSON.stringify(st));
  parts.forEach(p => w.fake.docs.set('coach1_' + p.h, { userId: 'coach1', c: p.c, h: p.h, rev: 5 }));
  w.fake.docs.set('coach1', { userId: 'coach1', v: 2, n: parts.length, rev: 1000, base: 900, ids: parts.map(p => p.h), st: { toMillis: () => at } });
  return parts;
};
const seedBackup = (w, day, st) => { const j = JSON.stringify(st); w.fake.users.set('coach1/snapshots/' + day, { day, n: 1, size: j.length }); w.fake.users.set('coach1/snapshot_parts/' + day + '_0', { c: j }); };
const words = out => out.data.teams[0].athletes.map(a => (a.note || '').split(' ')[0]).join(',');
const OLD = ['e0', 'e1', 'e2', 'e3', 'e4', 'e5', 'e6', 'e7'];

async function scenarioMissingChunkFromBackup() {
  scene('parça eksik, elde yalnız günlük yedek var: AYNISI bulunup geri konuyor, kayıp yok');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const now = OLD.slice(); now[6] = 'yeni6';
  const parts = seedCloud(w, bigState(now), Date.now() - 3600e3);
  seedBackup(w, '2026-12-30', bigState(OLD));
  const lost = parts.find(p => p.c.includes('"e2 ')).h;
  w.fake.docs.delete('coach1_' + lost);
  const { out, h } = mountApp();
  await sleep(10500);
  check('eksik parça geri kondu', w.fake.docs.has('coach1_' + lost));
  check('buluttaki kaydın üstüne yazılmadı', cloudRev(w) === 1000, 'rev=' + cloudRev(w));
  check('yedekten sonraki düzenleme de duruyor', words(out) === now.join(','), words(out));
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status + ' ' + out.sync.syncErr);
  endScene(); h.unmount();
}
/* Sunucu, var olmayan parçanın okunmasına "izin yok" der. Bu yanıt gerçek hata sanılıyor, çekim kırmızıda bitiyor ve
   bekleyen onarımı da iptal ediyordu: telefon hiçbir zaman toparlanamıyordu. */
async function scenarioMissingChunkPull() {
  scene('parça eksikken "sunucudan çek": izin hatası sanılmıyor, onarıma geçiliyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const parts = seedCloud(w, bigState(OLD), Date.now() - 3600e3);
  seedBackup(w, '2026-12-30', bigState(OLD));
  w.fake.docs.delete('coach1_' + parts[2].h);
  const { out, h } = mountApp();
  await sleep(600);
  await out.sync.forcePull();
  await sleep(600);
  check('kırmızı yanmadı, gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status + ' ' + out.sync.syncErr);
  check('parça geri kondu', w.fake.docs.has('coach1_' + parts[2].h));
  check('veri ekranda', words(out) === OLD.join(','), words(out));
  endScene(); h.unmount();
}
async function scenarioMissingChunkPatched() {
  scene('eksik parçanın aynısı hiçbir yerde yok: yalnız o bölüm yedekten, gerisi güncel');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const now = OLD.slice(); now[2] = 'yeni2'; now[6] = 'yeni6';
  const parts = seedCloud(w, bigState(now), Date.now() - 3600e3);
  seedBackup(w, '2026-12-29', bigState(OLD.map((x, i) => i === 4 ? 'eski4' : x)));
  seedBackup(w, '2026-12-30', bigState(OLD));
  w.fake.docs.delete('coach1_' + parts.find(p => p.c.includes('"yeni2 ')).h);
  const { out, h } = mountApp();
  await sleep(10500);
  const want = OLD.slice(); want[6] = 'yeni6';
  check('yalnızca eksik bölüm yedekten geldi', words(out) === want.join(','), words(out));
  check('bulut yeniden okunabiliyor ve aynı hâlde', JSON.stringify(JSON.parse(cloudState(w)).teams) === JSON.stringify(out.data.teams));
  check('kayıt "onarım" diye işaretli ve bozuk kaydın üstünde', w.fake.docs.get('coach1').heal === 1 && w.fake.docs.get('coach1').base === 1000);
  check('koça söylendi', /tamamlandı/.test(out.sync.syncNote || ''), out.sync.syncNote);
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}
async function scenarioMissingChunkChoice() {
  scene('kaydın çoğu eksik: sessizce ezilmiyor, koç yedeği seçince düzeliyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const parts = seedCloud(w, bigState(OLD.map(x => 'y' + x)), Date.now() - 3600e3);
  parts.slice(0, -1).forEach(p => w.fake.docs.delete('coach1_' + p.h));
  const { out, h } = mountApp();
  await sleep(10500);
  check('buluta dokunulmadı', cloudRev(w) === 1000, 'rev=' + cloudRev(w));
  check('koçtan seçim isteniyor', out.sync.healNeed === true && out.sync.status === 'error', out.sync.status + ' ' + out.sync.syncErr);
  await out.sync.healFrom(bigState(OLD));
  await sleep(600);
  check('seçilen yedek buluta yazıldı', cloudState(w).includes('"e5 ') && out.sync.healNeed === false, 'healNeed=' + out.sync.healNeed);
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}
/* İnternet yokken yapılan kayıt, eski parçaların silinmesini KUYRUĞA KOYMAMALI: kuyruk saatler sonra gider ve o arada
   başka bir cihazın yeniden kullandığı parçayı da siler (hatanın asıl sebebi). */
/* ─── KURTARMA: SAĞLAM PARÇALAR ASLA KAYBOLMAZ ─────────────────────────────────────
   Kaydın %10'undan fazlası eksik. Hiçbir cihaz kendiliğinden üstüne yazamaz; önce sağlam parçaların kopyası alınır. */
const breakMany = (w, parts, lost) => { const gone = parts.filter(p => lost.some(x => p.c.includes('"' + x + ' '))); gone.forEach(p => w.fake.docs.delete('coach1_' + p.h)); return parts.filter(p => !gone.includes(p)); };
const rescued = w => {
  const m = [...w.fake.users].filter(([k]) => k.startsWith('coach1/rescue/')); if (m.length !== 1) return null;
  const [k, v] = m[0], id = k.split('/')[2];
  return JSON.parse(Array.from({ length: v.n }, (_, i) => w.fake.users.get('coach1/rescue_parts/' + id + '_' + i).c).join(''));
};
const intact = (w, left) => { const r = rescued(w), by = r && new Map(r.parts); return !!r && r.head.rev === 1000 && left.every(p => by.get(p.h) === p.c); };
const NOW = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7'];

async function scenarioRescueStale() {
  scene('kaydın çoğu eksik, tarayıcıda ESKİ bir kopya var ve boş ekrana sporcu eklenmiş: hiçbiri buluta kendiliğinden yazılmıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const left = breakMany(w, seedCloud(w, bigState(NOW), Date.now() - 3600e3), ['n1', 'n3', 'n4', 'n6']);
  w.localStorage.setItem('coachos_last_state_coach1', JSON.stringify(bigState(OLD)));
  const { out, h } = mountApp();
  await sleep(300);
  out.setData(realState(1));
  await sleep(10500);
  check('buluta dokunulmadı', cloudRev(w) === 1000 && left.every(p => w.fake.docs.has('coach1_' + p.h)), 'rev=' + cloudRev(w));
  check('seçim koça bırakıldı', out.sync.healNeed === true && out.sync.status === 'error', out.sync.status);
  check('sağlam parçaların kopyası eksiksiz alındı', intact(w, left));
  check('cihazdaki kopya seçenek olarak gösteriliyor', !!out.sync.healInfo.local && out.sync.healInfo.local.athletes === 8, JSON.stringify(out.sync.healInfo));
  endScene(); h.unmount();
}
async function scenarioRescueCombine() {
  scene('kaydın çoğu eksik, günlük yedek var: koç "birleştir" deyince sağlam bölümler güncel, eksikler yedekten');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const now = OLD.slice(); [0, 2, 3, 4, 5, 7].forEach(i => { now[i] = 'n' + i; });
  const left = breakMany(w, seedCloud(w, bigState(now), Date.now() - 3600e3), ['n2', 'n3', 'n4', 'n5']);
  seedBackup(w, '2026-12-30', bigState(OLD));
  const { out, h } = mountApp();
  await sleep(10500);
  check('kendiliğinden yazılmadı, seçenek hazır', cloudRev(w) === 1000 && !!(out.sync.healInfo && out.sync.healInfo.best), JSON.stringify(out.sync.healInfo));
  const r = await out.sync.healUse('best');
  await sleep(600);
  const want = OLD.slice(); want[0] = 'n0'; want[7] = 'n7';
  check('sağlam bölümler güncel, yalnız eksikler yedekten', r === 'ok' && words(out) === want.join(','), words(out));
  check('bulutta da öyle', JSON.stringify(JSON.parse(cloudState(w)).teams) === JSON.stringify(out.data.teams));
  check('yazdıktan sonra da sağlam parçaların kopyası duruyor', intact(w, left));
  check('gösterge yeşil, ekran kapandı', out.sync.status === 'synced' && out.sync.healNeed === false, out.sync.status);
  endScene(); h.unmount();
}
async function scenarioRescueCopyFails() {
  scene('sağlam parçaların kopyası alınamıyorsa seçilen yedek de YAZILMIYOR');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const left = breakMany(w, seedCloud(w, bigState(NOW), Date.now() - 3600e3), ['n1', 'n3', 'n4', 'n6']);
  w.fake.usersFail = true;
  const { out, h } = mountApp();
  await sleep(10500);
  let err = ''; try { await out.sync.healFrom(bigState(OLD)); } catch (e) { err = e.code || e.message; }
  await sleep(600);
  check('hata söylendi, buluta dokunulmadı', !!err && cloudRev(w) === 1000 && left.every(p => w.fake.docs.has('coach1_' + p.h)), err + ' rev=' + cloudRev(w));
  endScene(); h.unmount();
}
async function scenarioRescueFixedElsewhere() {
  scene('seçim ekranı açıkken kayıt başka bir cihazdan tamamlanıyor: ekran kapanıyor, güncel veri geliyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const parts = seedCloud(w, bigState(NOW), Date.now() - 3600e3); breakMany(w, parts, ['n1', 'n3', 'n4', 'n6']);
  const { out, h } = mountApp();
  await sleep(10500);
  check('seçim ekranı açık', out.sync.healNeed === true);
  parts.forEach(p => w.fake.docs.set('coach1_' + p.h, { userId: 'coach1', c: p.c, h: p.h, rev: 5 })); w.fake.emit({});
  await sleep(1500);
  check('ekran kapandı, veri güncel, gösterge yeşil', out.sync.healNeed === false && words(out) === NOW.join(',') && out.sync.status === 'synced', out.sync.status + ' ' + words(out));
  check('kaydın üstüne yazılmadı', cloudRev(w) === 1000);
  endScene(); h.unmount();
}
async function scenarioOldQueue() {
  /* c0 ortak kayıt; telefon üstüne L yazmış (kuyrukta, sayfa kapanmış), bilgisayar R yazmış. */
  const L = OLD.slice(); L[0] = 'tel'; const Rr = OLD.slice(); Rr[7] = 'pc'; const both = L.slice(); both[7] = 'pc';
  for (const [name, showBase, accepted] of [['önce eski hâl görünür, sonra bilgisayarınki', true, false], ['doğrudan bilgisayarınki gelir', false, false], ['kayıt kabul edilir', false, true]]) {
    scene('önceki oturumdan bekleyen internetsiz düzenleme — ' + name);
    const w = makeWorld(); BAG = loadSyncModule(w);
    const put = (st, rev) => { const p = BAG.splitChunks(JSON.stringify(st)); p.forEach(x => w.fake.docs.has('coach1_' + x.h) || w.fake.docs.set('coach1_' + x.h, { userId: 'coach1', c: x.c, h: x.h, rev })); return p.map(x => x.h); };
    const man = (ids, rev, base, was) => ({ userId: 'coach1', v: 2, n: ids.length, rev, base, ids, st: w.fake.now(), ...(was ? { bd: BAG.idsDelta(was, ids) } : {}) });
    const i0 = put(bigState(OLD), 100), iL = put(bigState(L), 200), iR = put(bigState(Rr), 150);
    w.fake.docs.set('coach1', man(iL, 200, 100, i0));
    w.fake.pendingId = 'coach1'; w.fake.serverSnaps = false;
    const { out, h } = mountApp();
    await sleep(600);
    check('açılışta telefonun düzenlemesi ekranda', words(out) === L.join(','), words(out));
    w.fake.pendingId = null; w.fake.serverSnaps = true;
    if (accepted) w.fake.emit({});
    else {
      if (showBase) { w.fake.docs.set('coach1', man(i0, 100, 50)); w.fake.serverSnaps = false; w.fake.emit({}); await sleep(30); w.fake.serverSnaps = true; }
      w.fake.docs.set('coach1', man(iR, 150, 100, i0)); w.fake.emit({});
    }
    await sleep(2500);
    const want = (accepted ? L : both).join(',');
    check('hiçbir düzenleme kaybolmadı', words(out) === want, words(out));
    check('bulutta da öyle', JSON.parse(cloudState(w)).teams[0].athletes.map(a => a.note.split(' ')[0]).join(',') === want);
    check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
    endScene(); h.unmount();
  }
}
async function scenarioNoQueuedDeletes() {
  scene('internet yokken yapılan kayıt parça silmeyi kuyruğa koymuyor; bağlantı varken çöp yine toplanıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1)); await sleep(1500);
  const first = w.fake.docs.get('coach1').ids.map(x => 'coach1_' + x);
  w.fake.ack = false;
  out.setData(realState(2)); await sleep(17500);
  check('eski parça yerinde', first.every(id => w.fake.docs.has(id)));
  w.fake.recover(); await sleep(500);
  out.setData(realState(3)); await sleep(2000);
  const live = new Set(w.fake.docs.get('coach1').ids.map(x => 'coach1_' + x));
  const junk = [...w.fake.docs.keys()].filter(k => k !== 'coach1' && !live.has(k));
  check('bağlantı gelince çöp toplandı', junk.length === 0 && w.fake.txDeletes > 0, 'çöp=' + junk.length + ' silinen=' + w.fake.txDeletes);
  check('bulut okunabiliyor', cloudState(w).includes('"n3"'));
  endScene(); h.unmount();
}

/* "BULUTTAKİ VERİ PARÇALARI TUTARSIZ" — AMA SORUN VERİ DEĞİL, BAĞLANTI (iPad).
   Dinleyici buluttaki manifesti birleştiremedi (başka cihazın yazımı yarıda ya da bir parça eksik)
   ve onarım turu buluta tam okuma için gitti. Tablet uykudan yeni dönmüşse o okuma Firestore'un
   çevrimdışı hatasıyla (unavailable) düşer. Onarım bu hatayı "veri bozuk" sanıp kırmızı
   "Buluttaki veri parçaları tutarsız" yakıyor ve bir daha denemiyordu: koç verisinin bozulduğunu
   düşünüyor, oysa bağlantı geri gelince onarım saniyesinde biterdi.
   Beklenen: okuma düşerken gösterge sarıda kalır (bağlantı yeniden açılır), ağ dönünce onarım
   kendiliğinden tekrarlanır ve bulut okunabilir hâle gelir. */
async function scenarioHealReadFails() {
  scene('onarım okuması bağlantı yüzünden düşerse: kırmızı "tutarsız" yok, bağlantı gelince onarılıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(5));
  await sleep(1500);
  check('cihaz senkron', out.sync.status === 'synced', 'status=' + out.sync.status);
  const m = w.fake.docs.get('coach1');
  w.fake.readFail = true;                                       // tablet uykudan döndü: sunucu okuması düşüyor
  w.fake.docs.set('coach1', { ...m, rev: m.rev + 1, ids: ['yok1'] });   // bulutta okunamayan bir manifest
  w.fake.emit({});
  await sleep(10000);                                           // onarım turu (SETTLE_MS) koştu
  check('"tutarsız" diye kırmızı yanmadı', out.sync.status !== 'error', 'status=' + out.sync.status + ' err=' + out.sync.syncErr);
  check('bağlantı yeniden açılmaya çalışıldı', w.fake.kicks > 0, 'kicks=' + w.fake.kicks);
  w.fake.readFail = false;                                      // bağlantı geri geldi
  await sleep(40000);
  check('bulut yeniden okunabiliyor', cloudState(w).includes('"n5"'), 'buluttaki: ' + cloudState(w).slice(0, 160));
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status + ' err=' + out.sync.syncErr);
  endScene(); h.unmount();
}

/* "TABLETTE SARIDA KALIYOR" — TAKILI BAĞLANTI.
   Tablet bir süre kullanılmadı (ekran kapandı, Wi-Fi el değiştirdi). Ağ ayakta, ama Firestore'un
   sunucuyla açtığı bağlantı ölü: koç tablette bir şey yazıyor, yazım hiç onaylanmıyor. Önceki
   bütün önlemler (onay süresi, kilidi bırakma, yeniden abone olma) uygulamayı kilitlenmekten
   kurtarıyordu ama BAĞLANTIYI kurtarmıyordu — yeni dinleyici de aynı ölü bağlantıyı kullanıyor.
   Gösterge, sayfa yenilenene kadar sarıda kalıyordu. Bu arada masaüstü de yazmış olsun: cihaz
   kendine geldiğinde iki tarafın değişikliği de kalmalı. */
async function scenarioWedgedConnectionEdit() {
  scene('bağlantı takılınca (tablet): cihaz bağlantıyı kendisi yeniden açıyor, sayfa yenilenmeden yeşile dönüyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  w.fake.rules = true;
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  check('tablet senkron', out.sync.status === 'synced', 'status=' + out.sync.status);
  const r1 = cloudRev(w);

  w.fake.wedge();                                          // bağlantı öldü
  out.setData(realState(2));                               // tablette düzenleme
  await sleep(1500);
  check('takılı bağlantıda sarı', out.sync.status === 'syncing', 'status=' + out.sync.status);
  remoteWrite(w, withSecond(1, 4), Date.now() + 5000, r1); // masaüstü yazdı: tabletin n2'sini görmeden

  await sleep(30000);
  const scr = JSON.stringify(out.data), cl = cloudState(w);
  check('bağlantı yeniden açıldı', w.fake.kicks > 0, 'kicks=' + w.fake.kicks);
  check('sayfa yenilenmedi', w.win.reloaded === 0, 'reloaded=' + w.win.reloaded);
  check('tabletin düzenlemesi (n2) ekranda ve bulutta', scr.includes('"n2"') && cl.includes('"n2"'), 'ekrandaki: ' + scr.slice(0, 160) + '\n         buluttaki: ' + cl.slice(0, 160));
  check('masaüstünün sporcusu ekranda ve bulutta', scr.includes('"m4"') && cl.includes('"m4"'), 'ekrandaki: ' + scr.slice(0, 160) + '\n         buluttaki: ' + cl.slice(0, 160));
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}
/* Aynısı, tablet boşta: koç tableti açıyor, hiçbir şey yazmıyor, sadece bakıyor. Bağlantı ölü
   olduğu için masaüstünün değişikliği hiç gelmiyor; dönüş sınavının sunucu okuması da dönmüyor.
   Eskiden bunun karşılığı yeniden abone olmaktı — aynı ölü bağlantıya. */
async function scenarioWedgedOnWake() {
  scene('tablet uykudan dönünce bağlantı ölüyse: masaüstünün değişikliği yenilemeden geliyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  w.fake.rules = true;
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  check('tablet senkron', out.sync.status === 'synced', 'status=' + out.sync.status);

  w.document.visibilityState = 'hidden';                   // ekran kapandı
  (w.evts.visibilitychange || []).forEach(f => f());
  w.fake.wedge();
  remoteWrite(w, withSecond(1, 6), Date.now() + 5000, cloudRev(w));
  await sleep(21000);
  w.document.visibilityState = 'visible';                  // koç tableti açtı
  (w.evts.visibilitychange || []).forEach(f => f());
  await sleep(15000);
  const scr = JSON.stringify(out.data);
  check('bağlantı yeniden açıldı', w.fake.kicks > 0, 'kicks=' + w.fake.kicks);
  check('masaüstünün değişikliği geldi', scr.includes('"m6"'), 'ekrandaki: ' + scr.slice(0, 160));
  check('sayfa yenilenmedi', w.win.reloaded === 0, 'reloaded=' + w.win.reloaded);
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}
/* Aynısı, ama ağ bir süre daha kötü: ilk yeniden açma tutmuyor. Tabletin kuyruktaki kaydı
   (manifest) onay süresini çoktan aşmışken sunucuya varıyor ve — arada masaüstü yazdığı için —
   kurala takılıyor. Bu ret artık kimsenin beklemediği bir anda geliyor; cihaz yine de iki tarafın
   değişikliğini birleştirip yazmalı ve yeşile dönmeli. */
async function scenarioWedgedLong() {
  scene('bağlantı uzun süre takılırsa: geç gelen ret de birleştiriliyor, hiçbir şey kaybolmuyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  w.fake.rules = true;
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  const r1 = cloudRev(w);
  w.fake.wedge(3);                                         // ancak üçüncü yeniden açma tutuyor
  out.setData(realState(2));
  await sleep(1500);
  remoteWrite(w, withSecond(1, 9), Date.now() + 5000, r1);
  await sleep(90000);
  const scr = JSON.stringify(out.data), cl = cloudState(w);
  check('bağlantı birkaç kez yeniden açıldı', w.fake.kicks >= 3, 'kicks=' + w.fake.kicks);
  check('sayfa yenilenmedi', w.win.reloaded === 0, 'reloaded=' + w.win.reloaded);
  check('iki tarafın değişikliği de ekranda', scr.includes('"n2"') && scr.includes('"m9"'), 'ekrandaki: ' + scr.slice(0, 160));
  check('iki tarafın değişikliği de bulutta', cl.includes('"n2"') && cl.includes('"m9"'), 'buluttaki: ' + cl.slice(0, 160));
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}
/* Bağlantı sağlamken bağlantıyı yenilemek boşa iştir: hiçbir senaryoda kendiliğinden olmamalı. */
async function scenarioNoNeedlessKick() {
  scene('her şey yolundayken: bağlantı boşuna yeniden açılmıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  out.setData(realState(2));
  await sleep(1500);
  w.document.visibilityState = 'hidden';
  (w.evts.visibilitychange || []).forEach(f => f());
  await sleep(21000);
  w.document.visibilityState = 'visible';
  (w.evts.visibilitychange || []).forEach(f => f());
  await sleep(40000);                                      // sessizlik sınavının da ötesi
  check('bağlantı yenilenmedi', w.fake.kicks === 0, 'kicks=' + w.fake.kicks);
  check('gösterge yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  endScene(); h.unmount();
}

/* "Senkronize ediliyor… çok uzun sürüyor, veri kaybolur mu?" Ağ yavaşken sunucunun onayı
   saniyeler sürer. Koç bu arada sekmeyi kapatırsa elde yalnızca cihazın kalıcı kuyruğu
   (IndexedDB) kalır; yeniden açılışta Firestore oradakini gönderir. Yani düzenlemenin
   kaybolmaması için onay değil, PARÇALARIN VE MANİFESTİN kuyruğa GİRMİŞ olması gerekir.
   Eskiden manifest, parçaların onayı (en çok 15 sn) gelene kadar hiç kuyruğa girmiyordu;
   o arada kapanan sekmede parçalar bulutta sahipsiz kalıyor, düzenleme kayboluyordu.
   Onay beklenirken yapılan ikinci düzenleme de yalnızca "sıraya alınıyor", kuyruğa
   girmiyordu. Sahte Firestore, onaysız commit'i de yerel kopyaya işler: burada okunan
   hâl, kapanışta cihazda kalacak olanın ta kendisi. */
async function scenarioSlowAckNoLoss() {
  scene('onay yavaşken: düzenleme hemen cihazın kalıcı kuyruğuna giriyor (sekme kapansa da kaybolmaz)');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  check('başlangıçta senkron', out.sync.status === 'synced', 'status=' + out.sync.status);

  w.fake.ack = false;                       // onay gelmiyor (yavaş ağ)
  out.setData(realState(2));
  await sleep(1000);
  check('onay gelmeden manifest de kuyrukta (n2)', cloudState(w).includes('"n2"'), 'kuyruktaki: ' + cloudState(w).slice(0, 160));
  out.setData(realState(3));                // ilk yazım onay beklerken ikinci düzenleme
  await sleep(1000);
  check('onay beklenirken yapılan düzenleme de kuyrukta (n3)', cloudState(w).includes('"n3"'), 'kuyruktaki: ' + cloudState(w).slice(0, 160));
  check('onay gelene kadar sarı', out.sync.status === 'syncing', 'status=' + out.sync.status);

  w.fake.recover();
  await sleep(3000);
  check('ağ dönünce yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  check('son düzenleme bulutta', cloudState(w).includes('"n3"'), 'buluttaki: ' + cloudState(w).slice(0, 160));
  endScene(); h.unmount();
}

/* Uzun bir aradan sonraki ilk yazım önce sunucuyu okur (en çok 4 sn). Ağ kötüyse o okuma
   dönmez; koç tam o sırada sayfayı kapatırsa düzenleme kuyruğa hiç girmeden giderdi. */
async function scenarioCloseDuringPreRead() {
  scene('ön-okuma beklenirken sayfa kapanırsa: düzenleme yine de kuyruğa giriyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  (w.evts.offline || []).forEach(f => f());   // bağlantı koptu: sıradaki yazım önce sunucuya bakacak
  w.fake.wedge(99);                           // ... ama sunucu okuması dönmüyor
  out.setData(realState(2));
  await sleep(600);
  check('yazım ön-okumada bekliyor', !cloudState(w).includes('"n2"'), 'kuyruktaki: ' + cloudState(w).slice(0, 160));
  (w.evts.beforeunload || []).forEach(f => f());   // koç sekmeyi kapattı
  await sleep(300);
  check('kapanışta düzenleme kuyrukta (n2)', cloudState(w).includes('"n2"'), 'kuyruktaki: ' + cloudState(w).slice(0, 160));
  endScene(); h.unmount();
}

/* KENDİLİĞİNDEN YAZIM DÖNGÜSÜ (#701'in genel sigortası). Bir özellik veriyi koç dokunmadan
   durmadan değiştiriyor (faz bankasının iki cihaz arasında gidip gelmesi gibi). Her değişiklik
   bütün durumu buluta yazıyordu ve sekme "Out of Memory" ile çöktü. Sorulan: yazımlar
   seyreliyor mu, koçun kendi düzenlemesi yine de beklemeden gidiyor mu, döngü bitince
   sigorta kapanıyor mu, günlük suçluyu adıyla söylüyor mu. */
async function scenarioAutoWriteLoop() {
  scene('koç dokunmadan durmadan değişen veri: yazım seyreliyor, koçun düzenlemesi beklemiyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  const revs = new Set();
  const watch = setInterval(() => { const r = cloudRev(w); if (r != null) revs.add(r); }, 20);
  const loopState = n => ({ activeTeamId: 't0', teams: [{ id: 't0', setup: { teamName: 'Takım' }, days: {},
    athletes: [{ id: 'a1', name: 'Ali', phaseBank: { prep: [{ id: 'k1', rows: ['tur' + n] }] } }] }], templates: [] });
  let n = 0;
  const loop = setInterval(() => out.setData(loopState(++n)), 250);   // dakikada ~240 değişiklik
  await sleep(12000);
  const during = revs.size;
  check('döngü sürerken yazım seyreldi (' + during + ' yazım / ' + n + ' değişiklik)', during <= 16, 'yazım=' + during + ' (değişiklik=' + n + ')');
  check('uyarı gösterildi', !!out.sync.syncWarn, 'syncWarn boş');
  const log = BAG.slogText();
  check('günlük suçluyu adıyla söylüyor', /sigorta: kendiliğinden değişen.*athletes\[a1\]\.phaseBank/.test(log), log.split('\n').filter(l => /sigorta/.test(l)).join(' | '));

  // Koç bir şeye dokunuyor: onun düzenlemesi 30 sn beklemeden gider.
  (w.evts.pointerdown || []).forEach(f => f());
  const before = revs.size;
  out.setData(loopState(++n));
  await sleep(1200);
  check('koçun düzenlemesi beklemeden yazıldı', revs.size > before, 'yazım ' + before + ' → ' + revs.size);

  clearInterval(loop);
  endScene(); clearInterval(watch); h.unmount();
}

/* ÇÖKMEDEN SONRA GÜNLÜK. Sekme "Out of Memory" ile çöktüğünde bellekteki günlük de giderdi;
   artık son kayıtlar cihaza yazılıyor. Sorulan: bir önceki oturumun kayıtları açılışta okunuyor
   mu, oturum ekrandayken düzgün kapanmadıysa (pagehide gelmediyse) bu söyleniyor mu, düzgün
   kapandıysa yanlış alarm verilmiyor mu, yeni olaylar cihaza yazılıyor mu. */
async function scenarioLogSurvivesCrash() {
  scene('çökmeden sonra: önceki oturumun günlüğü okunuyor, düzgün kapanmadığı söyleniyor');
  const prevLog = (clean) => JSON.stringify({ at: Date.now() - 60000, clean, log: [{ t: Date.now() - 61000, msg: 'sigorta: kendiliğinden değişen', extra: 'teams[t0].athletes[a1].phaseBank' }] });
  let w = makeWorld(); w.localStorage.setItem('coachos_synclog', prevLog(false)); BAG = loadSyncModule(w);
  let log = BAG.slogText(), prev = BAG.slogPrevText();
  check('önceki oturumun kaydı okundu', /athletes\[a1\]\.phaseBank/.test(prev), 'önceki: ' + prev);
  check('düzgün kapanmadığı söylendi', /önceki oturum düzgün kapanmadı/.test(log), log);
  (w.evts.pagehide || []).forEach(f => f());
  const saved = JSON.parse(w.localStorage.getItem('coachos_synclog') || 'null');
  check('kapanışta günlük cihaza yazıldı, düzgün işaretli', saved && saved.clean === true && saved.log.length > 0, JSON.stringify(saved).slice(0, 200));

  w = makeWorld(); w.localStorage.setItem('coachos_synclog', prevLog(true)); BAG = loadSyncModule(w);
  check('düzgün kapanmış oturumda yanlış alarm yok', !/düzgün kapanmadı/.test(BAG.slogText()) && /phaseBank/.test(BAG.slogPrevText()), BAG.slogText());

  // Boyut sınırı: uzun açıklamalı 80 olay bile depoda küçük bir yer tutar.
  for (let i = 0; i < 90; i++) BAG.slog('olay ' + i, 'x'.repeat(2000));
  BAG.slogSave();
  const len = (w.localStorage.getItem('coachos_synclog') || '').length;
  check('günlük depoda en çok 16 KB tutuyor (' + len + ')', len > 0 && len <= 16000, 'uzunluk=' + len);

  // Kota: depo doluyken verinin emniyet kopyası günlükten önce gelir.
  w = makeWorld();
  const st = {}; const QUOTA = 40000;
  w.localStorage = { getItem: k => (k in st ? st[k] : null), removeItem: k => { delete st[k]; },
    setItem: (k, v) => { const used = Object.keys(st).filter(x => x !== k).reduce((n, x) => n + st[x].length, 0);
      if (used + String(v).length > QUOTA) { const e = new Error('QuotaExceededError'); e.name = 'QuotaExceededError'; throw e; } st[k] = String(v); } };
  BAG = loadSyncModule(w);
  for (let i = 0; i < 80; i++) BAG.slog('olay ' + i, 'y'.repeat(150));
  BAG.slogSave();
  const hadLog = 'coachos_synclog' in st;
  BAG.lsSave('coach1', JSON.stringify({ teams: [{ id: 't0', note: 'z'.repeat(QUOTA - 3000) }] }));
  BAG.lsFlush();
  check('depo doluyken emniyet kopyası yine yazıldı (günlük ona yer açtı)', hadLog && 'coachos_last_state_coach1' in st && !('coachos_synclog' in st),
    'günlük vardı=' + hadLog + ' kopya=' + ('coachos_last_state_coach1' in st) + ' günlük kaldı=' + ('coachos_synclog' in st));
  endScene();
}

/* Program parmak izlerinin özete çevrilmesi (migrate) ekrandaki hâli buluttakinden küçültür,
   ama bu hâl "buluttan geldi" sayıldığı için kendiliğinden yazılmazdı: bulut kopyası koçun
   ilk düzenlemesine kadar 34 MB kalırdı. Sorulan: gözcü bunu görüp bir kez yazıyor mu. */
async function scenarioSigCompactWritten() {
  scene('eski parmak izleri özete çevrilince bulut kopyası da bir kez yazılıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  // Başka bir cihaz (eski sürüm) uzun izli bir hâl yazdı; bu cihaz onu okurken küçültüyor.
  const before = w.fake.commits;
  remoteWrite(w, { ...realState(2), __longSig: 'x'.repeat(5000) }, Date.now() + 1000, cloudRev(w));
  w.fake.emit({});
  await sleep(3500);   // bir gözcü turu
  // Buluttaki GÜNCEL hâl: manifestin gösterdiği parçalar (henüz silinmemiş eski parçalar sayılmaz).
  const mf = w.fake.docs.get('coach1') || {};
  const cloud = (mf.ids || []).map(hh => (w.fake.docs.get('coach1_' + hh) || {}).c || '').join('');
  check('çeviri sonrası buluta yazıldı, buluttaki kopya artık küçük', w.fake.commits > before && !/__longSig/.test(cloud),
    'commit ' + before + ' → ' + w.fake.commits + ' bulutta uzun iz=' + /__longSig/.test(cloud));
  const after = w.fake.commits;
  await sleep(4500);
  check('yalnızca bir kez (tekrar tekrar yazmıyor)', w.fake.commits === after, 'commit ' + after + ' → ' + w.fake.commits);
  check('günlükte söylendi', /parmak izi özete çevrildi/.test(BAG.slogText()));
  endScene(); h.unmount();
}

/* Senkron hız planı R0: hesap yeni yapıya (v2) taşınmışsa eski manifestte `migratedTo` durur.
   Eski senkron bunu görünce eski yapının donmuş verisini ekrana KOYMAMALI, hiçbir şey YAZMAMALI ve
   kendi kurtarma yollarıyla (kurtarma çekimi, onarım) da geri dönmemeli; yeni yapı devralır.
   (Bu sahte ortamda v2 hiç açılmıyor: eski senkronun tek başına ne yaptığı sınanıyor.) */
function migratedManifest(w, state, rev) {
  const h = 'eski' + rev;
  w.fake.serverSet('coach1_' + h, { userId: 'coach1', c: JSON.stringify(state), h, rev });
  w.fake.serverSet('coach1', { userId: 'coach1', v: 2, n: 1, rev, ids: [h], st: w.fake.now(), base: rev, migratedTo: 'workspaces/coach1' });
}
async function scenarioMigratedLegacyHandsOff() {
  scene('taşınmış hesap: eski senkron eski veriyi ekrana koymuyor, yazmıyor, devrediyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  migratedManifest(w, realState(7), 1000);
  const { out, h } = mountApp();
  await sleep(1500);
  check('eski yapının verisi ekrana konmadı', !out.data.teams[0].athletes.length, JSON.stringify(out.data.teams[0].athletes));
  check('günlükte devir yazıldı', /eski yapı taşınmış/.test(BAG.slogText()));
  check('ekran salt okunur bekliyor (v2.hold)', out.sync.v2 && out.sync.v2.hold === true);
  const c0 = w.fake.commits;
  out.setData(realState(9));   // salt okunur kapıyı (690) atlayan bir düzenleme bile
  await sleep(2500);
  check('eski yapıya hiçbir şey yazılmadı', w.fake.commits === c0 && w.fake.docs.get('coach1').rev === 1000,
    'commit ' + c0 + ' → ' + w.fake.commits);
  await sleep(14000);   // kurtarma çekimi ve gözcü süreleri (PEND_STUCK_MS) geçsin
  check('kurtarma yolları da eski veriyi geri getirmedi', out.data.teams[0].athletes[0].note === 'n9', JSON.stringify(out.data.teams[0].athletes));
  check('hâlâ hiçbir şey yazılmadı', w.fake.commits === c0, 'commit ' + c0 + ' → ' + w.fake.commits);
  endScene(); h.unmount();
}
async function scenarioMigratedWhileOpen() {
  scene('açıkken başka cihaz hesabı taşıdı: eski senkron durur, yazılmamış düzenleme için not düşer');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const { out, h } = mountApp();
  await sleep(400);
  out.setData(realState(1));
  await sleep(1500);
  check('önce eski düzende yeşil', out.sync.status === 'synced', 'status=' + out.sync.status);
  w.fake.ack = false;                   // bu cihazın sıradaki yazımı onaylanmasın (yolda kalsın)
  out.setData(realState(2));
  await sleep(600);
  migratedManifest(w, realState(1), Date.now() + 5000);
  w.fake.ack = true; w.fake.emit({});
  await sleep(1500);
  check('günlükte devir yazıldı', /eski yapı taşınmış/.test(BAG.slogText()));
  check('ekrandaki hâl eski yapının verisiyle ezilmedi', out.data.teams[0].athletes[0].note === 'n2', JSON.stringify(out.data.teams[0].athletes));
  const c0 = w.fake.commits;
  out.setData(realState(3));
  await sleep(2500);
  check('devirden sonra yazım yok', w.fake.commits === c0, 'commit ' + c0 + ' → ' + w.fake.commits);
  endScene(); h.unmount();
}

/* Senkron hız planı R0 (G2, G3, G5): bayrak yalnızca tanımlıysa, bulut ayarı okunduysa ve kapatılmamışsa
   açık sayılır. Kapatma (off / kill) cihazdaki açmayı da yener; ayar okunamazsa hepsi kapalı. */
async function scenarioSyncFlags() {
  scene('senkron bayrakları: varsayılanlar, uzaktan kapatma her şeyi yener');
  const w = makeWorld(); BAG = loadSyncModule(w);
  const B = BAG, F = 'testFlag', LS = 'coachos_syncflag_' + F;
  B.SYNC_FLAGS[F] = 'deneme';
  w.localStorage.setItem(LS, '1');
  check('ayar duyulmadan (unknown) cihazda açık olsa da kapalı', B.syncFlag(F) === false);
  B.syncCfgSet(null, 'error');
  check('ayar okunamadıysa kapalı', B.syncFlag(F) === false);
  B.syncCfgSet(null, 'ok');
  check('ayar okundu (belge yok) + bu cihazda açık → açık', B.syncFlag(F) === true);
  check('tanımsız bayrak hep kapalı', B.syncFlag('yokBoyle') === false);
  w.localStorage.removeItem(LS);
  check('cihazda açılmamış, ayar boş → kapalı (varsayılan)', B.syncFlag(F) === false);
  B.syncCfgSet({ flags: { [F]: true } }, 'ok');
  check('ayar herkese açtı → açık', B.syncFlag(F) === true);
  w.localStorage.setItem(LS, '1');
  B.syncCfgSet({ flags: { [F]: true }, kill: { [F]: true } }, 'ok');
  check('kill: cihazda ve ayarda açık olsa da kapalı', B.syncFlag(F) === false);
  B.syncCfgSet({ flags: { [F]: true }, off: true }, 'ok');
  check('off: hepsi kapalı', B.syncFlag(F) === false);
  B.syncCfgSet({ off: 'true' }, 'ok');
  check('elle yazılmış off: "true" de kapatıyor (şüphede kapalı)', B.syncFlag(F) === false);
  B.syncCfgSet({ kill: [F] }, 'ok');
  check('kill dizi olarak da kapatıyor', B.syncFlag(F) === false);
  B.syncCfgSet({ flags: { [F]: 'true' }, off: false, kill: { [F]: false } }, 'ok');
  w.localStorage.removeItem(LS);
  check('açma katı: flags: "true" (metin) açmıyor; off:false / kill:false kapatmıyor', B.syncFlag(F) === false);
  w.localStorage.setItem(LS, '1');
  check('…ve cihazdaki açma o hâlde geçerli', B.syncFlag(F) === true);
  B.syncFlagTrip(F, 'sınama');
  check('kendiliğinden kapanma: kapalı ve cihazdaki açma silindi', B.syncFlag(F) === false && w.localStorage.getItem(LS) === null);
  check('günlükte söylendi', /bayrak kendiliğinden kapandı: testFlag/.test(BAG.slogText()));
  /* Sınanmış bayraklar Console ayarı olmadan açık gelir; her kapatma yolu yine çalışır. */
  const w3 = makeWorld(), B3 = (BAG = loadSyncModule(w3)), D = 'metaSkip', LD = 'coachos_syncflag_' + D;
  check('varsayılan açık: ayar duyulmadan yine kapalı', B3.syncFlag(D) === false);
  B3.syncCfgSet(null, 'error');
  check('varsayılan açık: ayar okunamadıysa kapalı', B3.syncFlag(D) === false);
  B3.syncCfgSet(null, 'ok');
  check('varsayılan açık: ayar belgesi yokken açık, raporda "varsayılan"', B3.syncFlag(D) === true && /metaSkip=AÇIK \(varsayılan\)/.test(B3.syncFlagsReport()), B3.syncFlagsReport());
  check('varsayılan açık: hepsi tanımlı ve açık; srvImport değil', B3.SYNC_DEFAULT_ON.length === 10 && B3.SYNC_DEFAULT_ON.every(n => B3.SYNC_FLAGS[n] && B3.syncFlag(n)) && B3.syncFlag('srvImport') === false);
  B3.syncCfgSet({ minClient: 4 }, 'ok');
  check('varsayılan açık: ayarda yalnız minClient varken de açık', B3.syncFlag(D) === true);
  B3.syncCfgSet({ flags: { [D]: false } }, 'ok');
  check('varsayılan açık: flags: false kapatıyor, öbürleri açık', B3.syncFlag(D) === false && B3.syncFlag('softDel') === true);
  B3.syncCfgSet({ flags: { [D]: 'true' } }, 'ok');
  check('varsayılan açık: anlaşılmayan değer (metin) kapalı sayılıyor', B3.syncFlag(D) === false);
  B3.syncCfgSet({ kill: { [D]: true } }, 'ok');
  check('varsayılan açık: kill kapatıyor', B3.syncFlag(D) === false && B3.syncFlag('softDel') === true);
  B3.syncCfgSet({ off: true }, 'ok');
  check('varsayılan açık: off hepsini kapatıyor', B3.SYNC_DEFAULT_ON.every(n => !B3.syncFlag(n)));
  B3.syncCfgSet(null, 'ok'); B3.syncFlagsFromUrl('?syncflag=-' + D);
  check('varsayılan açık: ?syncflag=-ad bu cihazda kapatıyor', B3.syncFlag(D) === false && w3.localStorage.getItem(LD) === '0' && /metaSkip=kapalı \(bu cihazda kapalı\)/.test(B3.syncFlagsReport()));
  B3.syncFlagsFromUrl('?syncflag=' + D);
  check('…ve ?syncflag=ad yeniden açıyor', B3.syncFlag(D) === true);
  B3.syncFlagTrip(D, 'sınama');
  check('varsayılan açık: onarım ağı bu oturumda kapatıyor', B3.syncFlag(D) === false);
  /* İnternetsiz açılış: önbellekte olmayan ayar "yok" diye gelir; kapatma anahtarı duyulmadan bayrak açılmamalı. */
  const B4 = (BAG = loadSyncModule(makeWorld())), snap = (d, fromCache) => ({ exists: !!d, data: () => d, metadata: { fromCache } });
  check('önbellekten "ayar yok": duyulmuş sayılmaz, hepsi kapalı', B4.syncCfgSnap(snap(null, true)) === false && !B4.syncFlag(D));
  check('sunucudan "ayar yok": varsayılanlar açık', B4.syncCfgSnap(snap(null, false)) === true && B4.syncFlag(D));
  check('sonradan bağlantı koparsa (yine önbellekten) açık kalır', B4.syncCfgSnap(snap(null, true)) === false && B4.syncFlag(D));
  check('önbellekteki kapatma internetsiz de geçerli', B4.syncCfgSnap(snap({ kill: { [D]: true } }, true)) === true && !B4.syncFlag(D) && B4.syncFlag('softDel'));
  const B2 = (BAG = loadSyncModule(makeWorld()));   // yeni oturum
  B2.SYNC_FLAGS.a = 'x'; B2.SYNC_FLAGS.b = 'y'; B2.syncCfgSet(null, 'ok');
  const done = B2.syncFlagsFromUrl('?v2pilot=1&syncflag=a,b,yok');
  check('adres ?syncflag=a,b bu cihazda açıyor, tanımsızı yok sayıyor', B2.syncFlag('a') && B2.syncFlag('b') && done.join() === 'a,b', done.join());
  B2.syncFlagsFromUrl('?syncflag=-a');
  check('adres ?syncflag=-a kapatıyor', !B2.syncFlag('a') && B2.syncFlag('b'));
  check('rapor durumu ve sebebi söylüyor', /a=kapalı \(bu cihazda kapalı\), b=AÇIK \(bu cihazda açık\)/.test(B2.syncFlagsReport()), B2.syncFlagsReport());
  endScene();
}

// v1 ve v2 geçişlerini gerçek kancalar ve gerçek belge eşlemesiyle sına.
function loadStoreIO() {
  const src = fs.readFileSync((process.env.SYNCTEST_ROOT || __dirname) + '/index.html', 'utf8');
  const section = k => src.slice(src.indexOf('/* <' + k + '>'), src.indexOf('/* </' + k + '> */'));
  return new Function(section('store-map') + section('store-io') +
    ';return {smController, smGuard, smMigId, smToDocs, smFromDocs, smSeasonOf, smSeasonView, smSeasonShared}')();
}

async function scenarioWorkspaceIsolation() {
  const sm = loadStoreIO();
  for (const existing of [false, true]) {
    scene('kulüpten ' + (existing ? 'dolu' : 'boş') + ' kişisel hesaba dönüş');
    const w = makeWorld(), db = w.fake.db;
    BAG = loadSyncModule(w, sm);
    w.fake.rules = true;
    if (existing) remoteWrite(w, realState(1), 1000, 0);
    const collection = db.collection, root = 'workspaces/club/';
    const metadata = { fromCache: false, hasPendingWrites: false };
    const listen = snap => ({ onSnapshot(a, b) {
      const timer = setTimeout(() => (typeof a === 'function' ? a : b)(snap), 15);
      return () => clearTimeout(timer);
    } });
    const club = realState(7);
    club.teams[0].athletes[0].name = 'CLUB_MARKER';
    club.teams[0].id = 'club-team';
    const docs = sm.smToDocs(club);
    db.doc = p => {
      const value = p === 'workspaces/club' ? { schemaVersion: 2, migrated: true }
        : p === root + 'members/coach1' ? { role: 'viewer', teams: ['*'] }
        : p === root + 'state/root' ? docs[''] : undefined;
      return listen({ metadata, exists: !!value, data: () => value });
    };
    db.collection = p => {
      if (p === 'users/coach1/memberships') return listen({ docs: [{ id: 'club' }] });
      if (!p.startsWith(root)) return collection(p);
      const col = p.slice(root.length);
      const children = Object.keys(docs).filter(k => k.slice(0, k.lastIndexOf('/')) === col)
        .map(k => ({ id: k.split('/').pop(), metadata, data: () => docs[k] }));
      return listen({ metadata, docs: children, docChanges: () => children.map(doc => ({ type: 'added', doc })) });
    };
    const { out, h, store } = mountAppStore();
    await sleep(300);
    const first = out.sync;
    out.sync.v2.select('club'); await sleep(450);
    const viewer = out.sync;
    check('izleyici kulübü açtı', viewer.v2.role === 'viewer' && JSON.stringify(store.get()).includes('CLUB_MARKER'));
    viewer.v2.select(null); await sleep(2500); // gözcü de çalışsın
    check('eski ekranların gecikmiş işlemleri geçersiz', !first.currentScope() && !viewer.currentScope());
    check('kişisel ekranda kulüp verisi yok', !JSON.stringify(store.get()).includes('CLUB_MARKER'));
    check('kişisel kayıt değişmedi', !w.fake.commits && (existing ? cloudState(w).includes('Ali') : !cloudState(w)));
    endScene(); h.unmount();
  }
}

async function scenarioOpeningAndRemoval() {
  scene('ilk yanıt öncesi düzenleme, son kayıt ve boş veri koruması');
  const w = makeWorld(); BAG = loadSyncModule(w);
  w.fake.holdSnap = true;
  remoteWrite(w, realState(1), 1000, 0);
  const { out, h, store } = mountAppStore();
  await sleep(200);
  store.set(withSecond(1, 2)); await sleep(150);
  w.fake.holdSnap = false; await sleep(900);
  check('erken ekleme kaydedildi', cloudState(w).includes('m2') && out.sync.status === 'synced');
  store.set(makeDefaultState()); await sleep(300);
  check('iki kayıt birden boş hâlle ezilmedi', cloudState(w).includes('m2') && out.sync.status === 'error');
  store.set(realState(1)); await sleep(550);
  check('tek sporcu kaldı', cloudState(w).includes('Ali') && !cloudState(w).includes('m2'));
  store.set(d => ({ ...d, teams: [{ ...d.teams[0], athletes: [] }] })); await sleep(550);
  check('son silme de sunucuya gitti', JSON.parse(cloudState(w)).teams[0].athletes.length === 0 && out.sync.status === 'synced');
  endScene(); h.unmount();
}

async function scenarioPendingDocuments() {
  scene('önbellekten açılışta eski parça bekliyor, sunucu güncel parçaları onaylıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  remoteWrite(w, realState(1), 1000, 0);
  remoteWrite(w, realState(2), 2000, 1000);
  w.fake.pendingId = 'coach1_uzak1000';
  w.fake.serverSnaps = false;
  const { out, h } = mountAppStore();
  await sleep(150);
  check('önbellek tek başına sarı', out.sync.status === 'syncing');
  w.fake.serverSnaps = true; w.fake.emit({}); await sleep(100);
  check('eski parça beklerken güncel veri ilk sunucu yanıtında yeşil', out.sync.status === 'synced' && JSON.stringify(out.data).includes('n2'));
  check('güncel veride bekleyen yok', !out.sync.diag().pending);
  for (const id of ['coach1', 'coach1_uzak2000']) {
    w.fake.pendingId = id; w.fake.emit({}); await sleep(100);
    check('güncel belge beklerken sarı ve teşhiste görünür ' + id, out.sync.status === 'syncing' && out.sync.diag().pending);
    w.fake.pendingId = 'coach1_uzak1000'; w.fake.emit({}); await sleep(100);
    check('güncel belge onaylanınca yeşil ' + id, out.sync.status === 'synced');
  }
  check('fazladan yazım veya bağlantı yenileme yok', !w.fake.commits && !w.fake.kicks);
  endScene(); h.unmount();
}

async function scenarioPreviousSessionQueue() {
  scene('önceki oturumdan kalan yazımın kanalı takıldı, sunucudan okuma çalışıyor');
  const w = makeWorld(); BAG = loadSyncModule(w);
  remoteWrite(w, realState(3), 3000, 0);
  w.fake.pendingId = 'coach1';
  const reopen = w.fake.db.enableNetwork;
  w.fake.db.enableNetwork = async () => {
    await reopen();
    w.fake.pendingId = null; w.fake.emit({});
  };
  const { out, h } = mountAppStore();
  await sleep(2500);
  check('güncel kayıt onaysızken sarı', out.sync.diag().sawServer && out.sync.diag().pending && out.sync.status === 'syncing' && !w.fake.kicks);
  await sleep(13000);
  check('yalnızca bağlantı yeniden açıldı', w.fake.kicks === 1 && !w.win.reloaded && !w.fake.commits);
  check('onay gelince yeşil, veri korundu', out.sync.status === 'synced' && !out.sync.diag().pending && JSON.stringify(out.data).includes('n3'));
  endScene(); h.unmount();
}

async function scenarioCacheConfirmation() {
  scene('tek başına önbellek ve farklı aboneliklerin onayları');
  const w = makeWorld(); BAG = loadSyncModule(w);
  w.fake.serverSnaps = false;
  remoteWrite(w, realState(1), 1000, 0);
  const { out, h } = mountAppStore();
  await sleep(2400);
  check('v1 gözcüsü önbelleği onay saymadı', out.sync.status === 'syncing');
  w.fake.serverSnaps = true; w.fake.emit({}); await sleep(150);
  check('v1 sunucudan sonra yeşil', out.sync.status === 'synced');
  h.unmount();
  const sm = loadStoreIO(), sinks = new Map(), wsPath = 'workspaces/test';
  const listen = p => ({ onSnapshot(opt, next) { sinks.set(p, next); return () => {}; } });
  let data = { teams: [] }, status;
  const ctl = sm.smController({ fs: { doc: listen, collection: listen }, wsPath,
    getData: () => data, apply: d => { data = d; }, fromDocs: sm.smFromDocs, prep: d => d,
    status: s => { status = s; }, error: e => { throw e; } });
  ctl.start();
  const docs = sm.smToDocs(data);
  const snap = (fromCache, hasPendingWrites = false) => ({ metadata: { fromCache, hasPendingWrites },
    exists: true, data: () => docs[''], docChanges: () => [], docs: [] });
  const root = wsPath + '/state/root';
  sinks.forEach(send => send(snap(true))); await Promise.resolve();
  check('v2 önbellek yanıtı sarı', status === 'syncing');
  sinks.forEach((send, path) => { if (path !== root) send(snap(false)); }); await Promise.resolve();
  check('yalnız kök önbellekteyken sarı', status === 'syncing');
  sinks.get(root)(snap(false, true)); await Promise.resolve();
  sinks.get(wsPath + '/teams')(snap(false)); await Promise.resolve();
  check('başka aboneliğin onayı bekleyen kökü temizlemedi', status === 'syncing');
  sinks.get(root)(snap(false)); await Promise.resolve();
  check('hepsi onaylandıktan sonra yeşil', status === 'synced');
  ctl.dispose(); endScene();
}


// Sunucu yazımı onayladı ama yerel yankı henüz gelmedi. Bir başka dinleyicinin
// olayı eski belgeyle gelebilir. Gölge okuyucu ekranın dayandığı belgeleri bilmeli.
async function scenarioReadBaseline() {
  scene('onaydan sonra gecikmiş yankı ve artımlı okumanın karşılaştırma tabanı');
  BAG = loadSyncModule(makeWorld());
  const sm = loadStoreIO(), sinks = new Map(), wsPath = 'workspaces/test';
  const listen = path => ({ onSnapshot(opt, cb) { sinks.set(path, cb); return () => {}; } });
  const fs = { doc: listen, collection: listen, batch: () => ({ update() {}, async commit() {} }) };
  const K = { FieldValue: { serverTimestamp: () => 1 }, FieldPath: class {} };
  let data = realState(1);
  const initial = sm.smToDocs(data);
  const ctl = sm.smController({ fs, wsPath, K, mig: sm.smMigId, view: d => d,
    getData: () => data, apply: d => { data = d; }, fromDocs: sm.smFromDocs, prep: d => d,
    status() {}, error: e => { throw e; } });
  const metadata = { fromCache: false, hasPendingWrites: false };
  const emit = (path, docs, type = 'added') => {
    const children = Object.keys(docs).filter(k => k.slice(0, k.lastIndexOf('/')) === path)
      .map(k => ({ id: k.split('/').pop(), metadata, data: () => docs[k] }));
    sinks.get(wsPath + '/' + path)({ metadata, exists: true, data: () => docs[''],
      docs: children, docChanges: () => children.map(doc => ({ type, doc })) });
  };
  ctl.start();
  for (const path of sinks.keys()) emit(path.slice(wsPath.length + 1), initial);
  await Promise.resolve();
  data = JSON.parse(JSON.stringify(data));
  data.teams[0].athletes[0].note = 'n2';
  const next = sm.smToDocs(data, initial);
  ctl.changed(); await ctl.idle();
  emit('exercises', {});
  await Promise.resolve();
  emit('teams/t0/athletes', next, 'modified');
  await Promise.resolve();
  check('onaylanan değer ekranda', data.teams[0].athletes[0].note === 'n2');
  check('artımlı ve tam okuma aynı', ctl.stats().rdSh >= 2 && ctl.stats().rdMiss === 0, JSON.stringify(ctl.stats()));
  ctl.dispose(); endScene();
}

const COMMIT_WAIT = 17000;   // COMMIT_MS (15sn) + gözcü payı

(async () => {
  const all = [
    scenarioHappyPath, scenarioWedgedNetwork, scenarioListenerDies, scenarioDroppedEdit,
    scenarioNoWriteStorm, scenarioPhoneWakesUp, scenarioWakeUpCostsNothing,
    scenarioPendingWriteBlindness, scenarioSilentStream, scenarioSilenceCostsNothing,
    scenarioNeverReachesServer, scenarioStaleOverwrite, scenarioSingleDeleteSyncs,
    scenarioBlindWriteMerged, scenarioBlindWriteNoAncestor, scenarioConcurrentWriteRejected,
    scenarioMissingChunkRepaired, scenarioMissingChunkFromBackup, scenarioMissingChunkPull, scenarioMissingChunkPatched, scenarioMissingChunkChoice, scenarioNoQueuedDeletes, scenarioOldQueue, scenarioRescueStale, scenarioRescueCombine, scenarioRescueCopyFails, scenarioRescueFixedElsewhere, scenarioHealReadFails, scenarioWedgedConnectionEdit, scenarioWedgedOnWake, scenarioWedgedLong,
    scenarioNoNeedlessKick, scenarioSlowAckNoLoss, scenarioCloseDuringPreRead, scenarioAutoWriteLoop, scenarioLogSurvivesCrash, scenarioSigCompactWritten,
    scenarioMigratedLegacyHandsOff, scenarioMigratedWhileOpen, scenarioSyncFlags, scenarioUnrenderedEditStore,
    scenarioWorkspaceIsolation, scenarioOpeningAndRemoval, scenarioCacheConfirmation, scenarioPendingDocuments,
    scenarioPreviousSessionQueue, scenarioReadBaseline,
  ];
  // Yalnızca bazılarını koşmak için:  SYNCTEST_ONLY=Wedged node sync-test.js
  // Bölerek koşmak için (senaryolar birbirinden bağımsız):  SYNCTEST_SHARD=1/4 node sync-test.js
  const only = process.env.SYNCTEST_ONLY, [k, n] = (process.env.SYNCTEST_SHARD || '1/1').split('/').map(Number);
  for (const [i, s] of all.entries()) if ((!only || s.name.includes(only)) && i % n === k - 1) await s();
  console.log('\n' + pass + ' geçti, ' + fail + ' kaldı');
  process.exit(fail ? 1 : 0);
})();
