#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════════
   YENİ SENKRON — UÇTAN UCA (senkron Faz 3/4 öncesi)

   GERÇEK uygulama (dist/), GERÇEK tarayıcı (Chromium), Firestore EMULATOR'ü ve gerçek
   firestore.rules ile bir hesabın eski düzenden yeni yapıya taşınmasını ve iki cihazın yeni
   yapıda birlikte çalışmasını sınar:

     1. Cihaz A eski düzende açılır, veri girer; eski senkron buluta yazar.
     2. A'da pilot taşıma (senkron tanı penceresi → "Yeni senkrona geç") çalışır:
        yedek → taşıma → doğrulama → eski yapının kilidi → işaret.
     3. A kendiliğinden yeni yapıya geçer; düzenleme yalnızca kendi belgesini yazar,
        eski yapıya hiçbir şey yazılmaz.
     4. Cihaz B açılır, A'nın düzenlemesini görür; B düzenler, A görür; ikisi AYNI ANDA farklı
        alanları düzenler → iki ekranda da ikisi.
     5. Taşınmış hesapta bütün sekmeler hatasız açılır.
     …
    19. Geri dönüş: "Eski senkrona dön" yeni yapıdaki veriyi eski yapıya yazar; hesap eski senkronla
        sürer ve yeniden taşınabilir.

   Çalıştırma (emulator'ü kendisi açıp kapatır):
     node build.js && cd rules-test && npx firebase emulators:exec --config ../firebase.json \
       --only firestore --project periodization-planner "node ../tools/v2-e2e-test.js"
   İkinci tur, sınanmış bayrakların hepsi ayar belgesi olmadan açıkken: başına E2E_DEFAULTS=1 ekle.
   CI'da çalışmaz (Chromium + npm kütüphaneleri ister); senkronu değiştiren işlerde elle.
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { ROUTES, FAKE_AUTH, libFile, playwright } = require('./smoke-test.js');

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const EMU = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const [EH, EP] = EMU.split(':');
const DEFAULTS = process.env.E2E_DEFAULTS === '1';
const DEFAULT_ON = JSON.parse(/const SYNC_DEFAULT_ON=(\[[^\]]*\])/.exec(fs.readFileSync(path.join(ROOT, 'src/app', fs.readdirSync(path.join(ROOT, 'src/app')).find(f => f.startsWith('447-'))), 'utf8'))[1].replace(/'/g, '"'));
const UID = 'smoke-user';   // smoke-test.js'teki sahte oturumun kimliği
const RUT = require(path.join(ROOT, 'rules-test', 'node_modules', '@firebase', 'rules-unit-testing'));

let pass = 0, fail = 0;
const check = (name, ok, detail) => { if (ok) { pass++; console.log('  ok   ' + name); } else { fail++; console.log('  FAIL ' + name + (detail ? '\n       ' + detail : '')); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function until(fn, ms = 20000, step = 250) {
  const t0 = Date.now(); let last;
  while (Date.now() - t0 < ms) { try { last = await fn(); if (last) return last; } catch (e) { last = e; } await sleep(step); }
  return null;
}

/* Sayfadaki uygulamanın durumuna kanca (sync-loop-test.js ile aynı yöntem). */
const HOOKS = () => {
  const root = document.getElementById('root');
  const k = Object.keys(root).find(k => k.startsWith('__reactContainer'));
  const fr = root[k].stateNode;
  const walk = f => { for (; f; f = f.sibling) { if (f.type && f.type.name === 'App') return f; const r = walk(f.child); if (r) return r; } return null; };
  window.__cur = () => { const app = walk(fr.current.child); for (let h = app && app.memoizedState; h; h = h.next) if (h.memoizedState && h.memoizedState.teams) return h; return null; };
  /* Veri deposu (445, S1) varsa doğrudan o; yoksa (eski sürüm) App'in useState kuyruğu. */
  window.__setData = window.__COACHOS_STORE ? window.__COACHOS_STORE.set : __cur().queue.dispatch;
  window.__data = () => window.__COACHOS_STORE ? window.__COACHOS_STORE.get() : __cur().memoizedState;
};
const SEED = () => {
  const t = makeDefaultTeam(); t.id = 'T1'; t.setup.teamName = 'E2E Takım';
  t.athletes = [0, 1, 2].map(k => ({ id: 'a' + k, name: 'Sporcu ' + k, position: 'PG', tests: [{ id: 't' + k, date: '2026-11-01', cmj: 40 + k }],
    injuries: [], measurements: [], wellness: [{ date: '2026-11-10', sleep: 4 }], srpeLog: [], days: {} }));
  const d = '2026-11-12';
  t.days[d] = { date: d, dailyNotes: '', sessions: [{ id: 's1', name: 'Kuvvet', time: '10:00', duration: 60, athletes: [], blocks: [] }] };
  __setData(prev => migrate({ ...prev, teams: [t], activeTeamId: 'T1', exercises: [{ id: 'e1', name: 'Squat' }] }));
};

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/index.html yok: önce `node build.js`');
  const env = await RUT.initializeTestEnvironment({ projectId: 'periodization-planner',
    firestore: { host: EH, port: Number(EP), rules: fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8') } });
  await env.clearFirestore();
  const admin = async fn => { let r; await env.withSecurityRulesDisabled(async c => { r = await fn(c.firestore()); }); return r; };
  const get = p => admin(db => db.doc(p).get().then(s => s.exists ? s.data() : null));

  const { chromium } = playwright();
  const cache = {};
  const body = (key, uid = UID) => cache[key + uid] || (cache[key + uid] = Buffer.concat([fs.readFileSync(libFile(key)),
    Buffer.from(key === 'fbauth' ? FAKE_AUTH.replace(/smoke-user/g, uid).replace(/smoke@example\.com/g, uid + '@example.com') : '')]));
  const srv = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
    const f = path.join(DIST, u);
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' }[path.extname(f)] || 'application/octet-stream');
    r.end(fs.readFileSync(f));
  });
  await new Promise(r => srv.listen(0, r));
  const origin = 'http://localhost:' + srv.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const errors = [];
  /* İki tur: varsayılan olarak her cihaz YALNIZ adresinde yazan bayraklarla açılır (öbürleri bu cihazda kapalı),
     böylece eski ve yeni davranış aynı hesapta karışık sınanır. E2E_DEFAULTS=1: hiçbir şey kapatılmaz; ayar belgesi
     olmayan yeni bir kurulumdaki gibi sınanmış bayrakların hepsi her cihazda açıktır. */
  const flagsIn = query => {
    if (DEFAULTS) return query;
    const m = /[?&]syncflag=([^&]*)/.exec(query), on = m ? m[1].split(',') : [];
    const all = [...on, ...DEFAULT_ON.filter(n => !on.includes(n)).map(n => '-' + n)].join(',');
    return m ? query.replace(m[1], all) : query + (query ? '&' : '?') + 'syncflag=' + all;
  };
  const open = async (name, uid = UID, query = '?v2pilot=1', port = EP) => {
    query = flagsIn(query);
    const ctx = await browser.newContext({ viewport: { width: 1400, height: 900 }, serviceWorkers: 'block' });
    await ctx.addInitScript(([h, p, u]) => { window.__COACHOS_EMU = { host: h, port: Number(p), mockUserToken: { sub: u, user_id: u } }; }, [EH, port, uid]);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(name + ': ' + e.message.slice(0, 200)));
    page.on('dialog', d => d.accept());
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.includes(EH + ':' + EP) || url.includes('localhost:' + EP)) return route.continue();
      for (const [re, key] of ROUTES) if (re.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: body(key, uid) });
      return route.abort();
    });
    await page.goto(origin + '/index.html' + query, { waitUntil: 'load' });
    await page.waitForSelector('.nav-item', { timeout: 45000 });
    await page.waitForTimeout(800);
    await page.evaluate(HOOKS);
    return page;
  };
  const data = pg => pg.evaluate(() => JSON.parse(JSON.stringify(__data())));
  const ath = (d, id) => d.teams[0].athletes.find(a => a.id === id);
  const logHas = (pg, re) => pg.evaluate(s => new RegExp(s).test(slogText()), re.source);
  const edit = (pg, fnSrc) => pg.evaluate(src => { __setData(prev => { const d = JSON.parse(JSON.stringify(prev)); (new Function('d', src))(d); return d; }); }, fnSrc);

  try {
    console.log('\n== 1. eski düzen: A veri girer, eski senkron yazar');
    const A = await open('A');
    await A.evaluate(`(${SEED.toString()})()`);
    const m0 = await until(async () => { const m = await get('kullanici_verileri/' + UID); return m && m.rev >= 1 && m; }, 30000);
    check('eski manifest yazıldı', !!m0, 'manifest yok');
    check('A eski düzende (yeni yapı etkin değil)', !(await logHas(A, /v2: yeni yapı etkin/)));
    await until(() => A.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);

    console.log('\n== 2. pilot taşıma (tanı penceresi → Yeni senkrona geç)');
    await A.locator('.sync-chip').first().click();
    await A.getByRole('button', { name: /Switch to new sync|Yeni senkrona geç/ }).click();
    const done = await until(() => A.evaluate(() => [...document.querySelectorAll('pre')].map(p => p.innerText).find(t => /DONE|TAMAMLANDI|not completed|tamamlanmadı/.test(t))), 30000);
    check('taşıma tamamlandı', !!done && /DONE|TAMAMLANDI/.test(done), done || 'sonuç yok');
    const ws = await get('workspaces/' + UID);
    check('çalışma alanı: migrated=true, schemaVersion=2, sahip', ws && ws.migrated === true && ws.schemaVersion === 2 && ws.ownerUid === UID, JSON.stringify(ws));
    const m1 = await get('kullanici_verileri/' + UID);
    check('eski manifest kilitli (migratedTo)', m1 && m1.migratedTo === 'workspaces/' + UID, JSON.stringify(m1 && { rev: m1.rev, migratedTo: m1.migratedTo }));
    const onV2 = await until(() => logHas(A, /v2: yeni yapı etkin/), 15000);
    check('A kendiliğinden yeni yapıya geçti', !!onV2);
    await A.keyboard.press('Escape').catch(() => {});
    /* Yeni yapı ilk veriyi alana kadar ekran salt okunur (v2.loading). Test düzenlemeyi salt okunur kapıyı atlayan
       doğrudan yoldan yaptığı için o ana kadar bekler (kullanıcı da bekler). */
    await until(() => A.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);

    console.log('\n== 3. yeni yapıda düzenleme: yalnızca kendi belgesi, eski yapıya yazım yok');
    const revBefore = (await get('kullanici_verileri/' + UID)).rev;
    await edit(A, "d.teams[0].athletes.find(a=>a.id==='a1').position='C';");
    const doc1 = await until(async () => { const x = await get(`workspaces/${UID}/teams/T1/athletes/a1`); return x && x.position === 'C' && x; });
    check('A\'nın düzenlemesi sporcunun belgesine yazıldı', !!doc1);
    check('yazanın kimliği belgede (_by)', doc1 && doc1._by === UID, doc1 && doc1._by);
    await sleep(1500);
    check('eski manifest değişmedi (eski senkron durdu)', (await get('kullanici_verileri/' + UID)).rev === revBefore);

    console.log('\n== 4. iki cihaz');
    const B = await open('B');
    const bSaw = await until(async () => { const d = await data(B); return d.teams && ath(d, 'a1') && ath(d, 'a1').position === 'C'; }, 20000);
    check('B açılınca A\'nın düzenlemesini görüyor', !!bSaw);
    check('B de yeni yapıda', await logHas(B, /v2: yeni yapı etkin/));
    await edit(B, "d.teams[0].athletes.find(a=>a.id==='a2').name='B yazdı';");
    check('B\'nin düzenlemesi A\'ya geldi', !!(await until(async () => ath(await data(A), 'a2').name === 'B yazdı')));
    await Promise.all([
      edit(A, "d.teams[0].athletes.find(a=>a.id==='a0').name='A adı'; d.exercises[0].name='Squat A';"),
      edit(B, "d.teams[0].athletes.find(a=>a.id==='a0').position='SF'; d.teams[0].days['2026-11-12'].sessions[0].duration=90;"),
    ]);
    const both = d => ath(d, 'a0').name === 'A adı' && ath(d, 'a0').position === 'SF' && d.exercises[0].name === 'Squat A' && d.teams[0].days['2026-11-12'].sessions[0].duration === 90;
    check('AYNI ANDA iki cihaz → A\'da ikisi de var', !!(await until(async () => both(await data(A)))));
    check('AYNI ANDA iki cihaz → B\'de ikisi de var', !!(await until(async () => both(await data(B)))));
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      const diff = (x, y, p = '') => { if (canon(x) === canon(y)) return null; if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return p + ': ' + canon(x).slice(0, 120) + ' ≠ ' + canon(y).slice(0, 120);
        for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const r = diff(x[k], y[k], p + '.' + k); if (r) return r; } return p + ' (sıra)'; };
      const da = await data(A), db = await data(B);
      const d1 = diff(da.teams, db.teams);
      check('iki ekran birebir aynı (alan sırasından bağımsız)', !d1, d1);
    }

    console.log('\n== 5. taşınmış hesapta bütün sekmeler');
    // Tanı penceresi A'da açık kaldı; sekmeler B'de gezilir (o da taşınmış hesapta).
    const navs = await B.$$eval('.nav-item', els => els.map(e => e.innerText.trim().split('\n')[0]));
    for (let i = 0; i < navs.length; i++) { await B.locator('.nav-item').nth(i).click(); await B.waitForTimeout(500); }
    check(navs.length + ' sekme gezildi, sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    console.log('\n== 6. ekip daveti (Faz 5b): sahip davet eder, ayrı bir kullanıcı katılır');
    await edit(B, "d.teams.push({id:'T2',setup:{teamName:'U16'},days:{},weekOverrides:{},staff:[],seasons:[{id:'X'}],activeSeasonId:'X',seasonData:{},athletes:[{id:'u1',name:'Genç',tests:[],injuries:[],measurements:[],wellness:[],srpeLog:[],days:{}}]});");
    check('sahip ikinci takımı ekledi', !!(await until(async () => (await get(`workspaces/${UID}/teams/T2`)))));
    const setI = B.locator('.nav-item').filter({ hasText: /Settings|Ayarlar/ }).first();
    await setI.click(); await B.waitForTimeout(600);
    const panel = B.locator('[data-panel="team-access"]');
    check('Ekip ve erişim paneli sahibe görünüyor', await panel.count() === 1);
    await panel.getByRole('button', { name: 'E2E Takım' }).click();   // yalnız T1
    await panel.getByRole('button', { name: /Create invite link|Davet linki oluştur/ }).click();
    const link = await until(() => B.evaluate(() => { const i = document.querySelector('.ta-link input'); return i && i.value; }));
    check('davet linki oluştu', !!link && /\?join=/.test(link), link);
    const q = link ? link.slice(link.indexOf('?')) : '';
    const C = await open('C', 'coach-user', q);
    const joined = await until(() => logHas(C, /kulüp: davetle katıldı/), 20000);
    check('C davetle katıldı', !!joined);
    const mem = await get(`workspaces/${UID}/members/coach-user`);
    check('üyelik: antrenör, yalnız T1', mem && mem.role === 'coach' && JSON.stringify(mem.teams) === '["T1"]', JSON.stringify(mem));
    const inv = link && await get(`workspaces/${UID}/invites/${link.split('.').pop()}`);
    check('davet kullanıldı olarak işaretlendi', inv && inv.usedBy === 'coach-user');
    const cData = await until(async () => { const d = await data(C); return d.teams && d.teams.length === 1 && d.teams[0].id === 'T1' && d; }, 20000);
    check('C yalnızca erişebildiği takımı görüyor (T1)', !!cData, cData ? '' : JSON.stringify((await data(C)).teams && (await data(C)).teams.map(t => t.id)));
    const cNav = await C.$$eval('.nav-item', els => els.map(e => e.innerText));
    check('C\'de check-in menüsü yok (sahibe bağlı özellik)', !cNav.some(t => /Check-in/.test(t)));
    check('C\'de kulüp seçici kulübü gösteriyor', await C.evaluate(u => { const s = document.getElementById('club-sel'); return !!s && s.value === u; }, UID));
    await edit(C, "d.teams[0].athletes.find(a=>a.id==='a1').name='C yazdı';");
    check('C\'nin düzenlemesi sahibe geldi', !!(await until(async () => ath(await data(B), 'a1').name === 'C yazdı')));
    check('sahipte iki takım duruyor', (await data(B)).teams.length === 2);
    // Kişisel v1 hesabı boş. Gözcünün kulüp verisini kişisel düzenleme saymadığını da bekle.
    await C.selectOption('#club-sel', '');
    await sleep(3000);
    check('kişisel ekranda kulüp verisi yok', !(await data(C)).teams.some(t => t.id === 'T1'));
    check('kulüp verisi kişisel hesaba yazılmadı', !(await get('kullanici_verileri/coach-user')));
    await C.selectOption('#club-sel', UID);
    check('kulübe dönünce kendi kadrosu geri geldi', !!(await until(async () => ath(await data(C), 'a1').name === 'C yazdı')));
    check('davet sırasında sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron hız planı R0: taşınmış hesap yeni bir cihazda (önbelleği yok) açılırken v2 bayrağı
       gelmeden eski dinleyici kalkıyordu. Eski yapının donmuş JSON'u (taşımadan önceki hâl) ekrana
       konmamalı, eski senkron hiçbir şey yazmamalı; v2 açılınca günlük bulut yedeği de alınmalı
       (eskiden eski senkronun ortak atasını beklerdi, v2'de o hiç dolmuyor). */
    console.log('\n== 7. taşınmış hesap yeni cihazda: eski veri ekrana gelmez; v2\'de günlük yedek');
    const revD = (await get('kullanici_verileri/' + UID)).rev;
    const D = await open('D');
    check('D yeni yapıda', !!(await until(() => logHas(D, /v2: yeni yapı etkin/), 20000)));
    const dSaw = await until(async () => { const d = await data(D); return d.teams && ath(d, 'a1') && ath(d, 'a1').name === 'C yazdı'; }, 20000);
    check('D yeni yapının verisini gösteriyor', !!dSaw);
    check('D\'de eski yapının donmuş verisi ekrana HİÇ konmadı', !(await logHas(D, /snap: HAZIR \(manifest okundu\)|snap: uzak hâl uygulandı|kurtarma çekimi: deneniyor/)),
      await D.evaluate(() => slogText().split('\n').filter(l => /snap|dinleyici|eski yapı/.test(l)).slice(0, 8).join(' | ')));
    check('eski manifest D yüzünden değişmedi', (await get('kullanici_verileri/' + UID)).rev === revD);
    // Yedekleri sil: D'nin açılıştan 90 sn sonraki ilk yedek turu bugünün yedeğini yeniden almalı.
    // Öbür sayfalar kapatılır: onlar da yeni yapının sahibi, yedeği D'den önce alabilirlerdi.
    for (const pg of [A, B, C]) await pg.context().close();
    await admin(async db => {
      for (const c of ['snapshots', 'snapshot_parts']) { const s = await db.collection(`users/${UID}/${c}`).get(); for (const x of s.docs) await x.ref.delete(); }
    });
    const snapD = await until(() => logHas(D, /günlük yedek alındı/), 120000, 2000);
    check('v2 hesabında günlük bulut yedeği alındı (D)', !!snapD);
    const snaps = await admin(db => db.collection(`users/${UID}/snapshots`).get().then(s => s.docs.map(x => x.data())));
    check('yedek tam (özet + parçalar) ve yeni yapının verisini taşıyor', snaps.length === 1 && snaps[0].n > 0 &&
      (await admin(db => db.doc(`users/${UID}/snapshot_parts/${snaps[0].day}_0`).get().then(s => (s.data() || {}).c || ''))).includes('C yazdı'),
      JSON.stringify(snaps));
    // Senkron bayrakları (447): ayar gerçek kurallarla okunuyor; uzaktan kapatma sayfa yenilenmeden duyuluyor.
    check('senkron ayarı (config/sync) okundu', !!(await until(() => D.evaluate(() => /ayar okundu/.test(syncFlagsReport())), 10000)),
      await D.evaluate(() => syncFlagsReport()));
    await admin(db => db.doc('config/sync').set({ off: true }));
    check('uzaktan kapatma canlı duyuldu (off → hepsi kapalı)', !!(await until(() => D.evaluate(() => /HEPSİ KAPALI/.test(syncFlagsReport())), 10000)),
      await D.evaluate(() => syncFlagsReport()));
    await admin(db => db.doc('config/sync').delete());
    /* Sunucuya hiç ulaşamayan yeni cihaz: Firestore ayar belgesini önbellekten "yok" diye bildirir (~10 sn sonra). Bu, ayarın
       olmadığı anlamına gelmez; kapatma anahtarı duyulmadan hiçbir bayrak açılmamalı. */
    const N = await open('N', 'net-yok', '?v2pilot=1', '1');
    await N.evaluate(() => { window.__cfgRaw = 0; FB().firestore().collection('config').doc('sync').onSnapshot({ includeMetadataChanges: true }, s => { if (!s.exists && s.metadata.fromCache) window.__cfgRaw++; }); });
    check('internetsiz cihaz: Firestore önbellekten "ayar yok" dedi', !!(await until(() => N.evaluate(() => window.__cfgRaw > 0), 25000)));
    check('…ama bayraklar kapalı kaldı', await N.evaluate(() => /ayar bekleniyor/.test(syncFlagsReport()) && !Object.keys(SYNC_FLAGS).some(n => syncFlag(n))), await N.evaluate(() => syncFlagsReport()));
    await N.context().close();
    check('7. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron hız planı R2 — metaSkip: E bu cihazda bayrakla açılır (?syncflag=metaSkip), D kapalı (gölge).
       İki cihaz arka arkaya ve aynı anda düzenler; iki ekran birebir aynı kalmalı, gölge uyuşmazlık görmemeli. */
    console.log('\n== 8. metaSkip: bir cihaz bayrakla, öbürü gölgede');
    const E = await open('E', UID, '?syncflag=metaSkip');
    check('E\'de metaSkip açık', !!(await until(() => E.evaluate(() => syncFlag('metaSkip')), 10000)), await E.evaluate(() => syncFlagsReport()));
    check('D\'de metaSkip ' + (DEFAULTS ? 'ayar belgesi olmadan açık' : 'kapalı'), (await D.evaluate(() => syncFlag('metaSkip'))) === DEFAULTS, await D.evaluate(() => syncFlagsReport()));
    await until(async () => (await data(E)).teams && ath(await data(E), 'a1'), 20000);
    for (let i = 0; i < 5; i++) {
      await edit(E, `d.teams[0].athletes.find(a=>a.id==='a0').tests[0].cmj=${60 + i};`);
      await edit(D, `d.teams[0].athletes.find(a=>a.id==='a2').position='P${i}';`);
      await sleep(150);
    }
    const fin8 = d => ath(d, 'a0').tests[0].cmj === 64 && ath(d, 'a2').position === 'P4';
    check('E ikisini de gösteriyor', !!(await until(async () => fin8(await data(E)))));
    check('D ikisini de gösteriyor', !!(await until(async () => fin8(await data(D)))));
    await sleep(1500);
    const statsOf = pg => pg.evaluate(() => { const t = slogText(); return { miss: /gölge uyuşmazlığı \(metaSkip\)/.test(t), trip: /bayrak kendiliğinden kapandı: metaSkip/.test(t) }; });
    const sE = await statsOf(E), sD = await statsOf(D);
    check('gölge uyuşmazlığı yok, bayrak kapanmadı (E ve D)', !sE.miss && !sE.trip && !sD.miss, JSON.stringify({ sE, sD }));
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      check('E ve D ekranı birebir aynı', canon((await data(E)).teams) === canon((await data(D)).teams));
    }
    check('8. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron hız planı R2 — echoSkip: F iki bayrakla (metaSkip + echoSkip), E yalnız metaSkip, D gölgede. */
    console.log('\n== 9. echoSkip + metaSkip: üç cihaz, üç ayrı bayrak durumu');
    const F = await open('F', UID, '?syncflag=metaSkip,echoSkip');
    check('F\'de echoSkip ve metaSkip açık', !!(await until(() => F.evaluate(() => syncFlag('echoSkip') && syncFlag('metaSkip')), 10000)), await F.evaluate(() => syncFlagsReport()));
    await until(async () => (await data(F)).teams && ath(await data(F), 'a1'), 20000);
    for (let i = 0; i < 5; i++) {
      await edit(F, `const a=d.teams[0].athletes.find(a=>a.id==='a0'); a.tests[0].cmj=${70 + i}; d.exercises[0].name='F${i}';`);
      await edit(E, `d.teams[0].athletes.find(a=>a.id==='a1').position='E${i}';`);
      await edit(D, `d.teams[0].athletes.find(a=>a.id==='a2').position='D${i}';`);
      await sleep(120);
    }
    const fin9 = d => ath(d, 'a0').tests[0].cmj === 74 && d.exercises[0].name === 'F4' && ath(d, 'a1').position === 'E4' && ath(d, 'a2').position === 'D4';
    for (const [n, pg] of [['D', D], ['E', E], ['F', F]]) check(n + ' üç cihazın son düzenlemesini gösteriyor', !!(await until(async () => fin9(await data(pg)))));
    await sleep(1500);
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      const tD = canon((await data(D)).teams);
      check('D, E, F ekranı birebir aynı', tD === canon((await data(E)).teams) && tD === canon((await data(F)).teams));
    }
    const bad9 = await Promise.all([D, E, F].map(pg => pg.evaluate(() => /gölge uyuşmazlığı|bayrak kendiliğinden kapandı/.test(slogText()))));
    check('hiçbir cihazda gölge uyuşmazlığı ya da bayrak kapanması yok', !bad9.some(Boolean), JSON.stringify(bad9));
    check('9. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron hız planı R2 — pipeWrite: G üç bayrakla, beklemeden art arda düzenler; D (gölge), E, F ile birlikte. */
    console.log('\n== 10. pipeWrite: bir cihaz beklemeden art arda yazar');
    const G = await open('G', UID, '?syncflag=metaSkip,echoSkip,pipeWrite');
    check('G\'de pipeWrite açık', !!(await until(() => G.evaluate(() => syncFlag('pipeWrite')), 10000)), await G.evaluate(() => syncFlagsReport()));
    await until(async () => (await data(G)).teams && ath(await data(G), 'a1'), 20000);
    for (let i = 0; i < 8; i++) await edit(G, `d.teams[0].athletes.find(a=>a.id==='a0').tests[0].cmj=${80 + i}; d.exercises[0].name='G${i}';`);
    await edit(D, `d.teams[0].athletes.find(a=>a.id==='a2').position='DD';`);
    const fin10 = d => ath(d, 'a0').tests[0].cmj === 87 && d.exercises[0].name === 'G7' && ath(d, 'a2').position === 'DD';
    for (const [n, pg] of [['D', D], ['E', E], ['F', F], ['G', G]]) check(n + ' son hâli gösteriyor', !!(await until(async () => fin10(await data(pg)))));
    await sleep(1500);
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      const tG = canon((await data(G)).teams);
      check('D, E, F, G ekranı birebir aynı', (await Promise.all([D, E, F].map(async pg => canon((await data(pg)).teams)))).every(t => t === tG));
    }
    const bad10 = await Promise.all([D, E, F, G].map(pg => pg.evaluate(() => /gölge uyuşmazlığı|bayrak kendiliğinden kapandı|v2: hata/.test(slogText()))));
    check('hiçbir cihazda uyuşmazlık, bayrak kapanması ya da senkron hatası yok', !bad10.some(Boolean), JSON.stringify(bad10));
    check('10. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron hız planı R2 — staleEcho: H dört bayrakla, hızlı yazmayı taklit eder (10 düzenleme art arda, aynı turda). */
    console.log('\n== 11. staleEcho: hızlı yazma, dört bayrak');
    const H = await open('H', UID, '?syncflag=metaSkip,echoSkip,pipeWrite,staleEcho');
    check('H\'de dört bayrak açık', !!(await until(() => H.evaluate(() => ['metaSkip', 'echoSkip', 'pipeWrite', 'staleEcho'].every(syncFlag)), 10000)), await H.evaluate(() => syncFlagsReport()));
    await until(async () => (await data(H)).teams && ath(await data(H), 'a1'), 20000);
    await H.evaluate(() => { for (let i = 0; i < 10; i++) __setData(prev => { const d = JSON.parse(JSON.stringify(prev)); d.teams[0].athletes.find(a => a.id === 'a0').tests[0].cmj = 90 + i; return d; }); });
    // Örnekleme: düzenlemelerden sonra H'nin ekranındaki değer 2 sn boyunca hiç eski değere dönmemeli.
    const samples = [];
    for (let k = 0; k < 40; k++) { samples.push(await H.evaluate(() => __data().teams[0].athletes.find(a => a.id === 'a0').tests[0].cmj)); await sleep(50); }
    check('H\'nin ekranı eski değere dönmedi (örnekleme)', samples.every(v => v === 99), samples.join(' '));
    const fin11 = d => ath(d, 'a0').tests[0].cmj === 99;
    for (const [n, pg] of [['D', D], ['G', G], ['H', H]]) check(n + ' son değeri gösteriyor', !!(await until(async () => fin11(await data(pg)))));
    await sleep(1000);
    const bad11 = await Promise.all([D, G, H].map(pg => pg.evaluate(() => /gölge uyuşmazlığı|bayrak kendiliğinden kapandı|v2: hata/.test(slogText()))));
    check('uyuşmazlık, bayrak kapanması ya da senkron hatası yok', !bad11.some(Boolean), JSON.stringify(bad11));
    check('11. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron hız planı R3 — incMap: gerçek uygulamanın ekranları değişmez nesnelerle mi güncelliyor? Gölge (D, G, H:
       bayrak kapalı) gerçek ekran düzenlemelerinde aday ile tam eşlemeyi karşılaştırır; I bayrakla yazar. */
    console.log('\n== 12. incMap: gölgede fark yok, bayrakla yazılanlar doğru');
    const I = await open('I', UID, '?syncflag=metaSkip,echoSkip,pipeWrite,staleEcho,incMap');
    check('I\'de incMap açık', !!(await until(() => I.evaluate(() => syncFlag('incMap')), 10000)), await I.evaluate(() => syncFlagsReport()));
    await until(async () => (await data(I)).teams && ath(await data(I), 'a1'), 20000);
    // Yapısal paylaşımlı düzenlemeler (ekranların yaptığı gibi): yalnızca değişen sporcu yeni nesne.
    const editS = (pg, aid, body) => pg.evaluate(([aid, body]) => { __setData(prev => { const teams = prev.teams.slice(); const t = teams[0] = { ...teams[0] }; t.athletes = t.athletes.map(a => a.id === aid ? (new Function('a', body))(JSON.parse(JSON.stringify(a))) : a); return { ...prev, teams }; }); }, [aid, body]);
    for (let i = 0; i < 6; i++) {
      await editS(I, 'a0', `a.tests[0].cmj=${110 + i}; return a;`);
      await editS(D, 'a1', `a.position='I${i}'; return a;`);
      await sleep(120);
    }
    const fin12 = d => ath(d, 'a0').tests[0].cmj === 115 && ath(d, 'a1').position === 'I5';
    for (const [n, pg] of [['D', D], ['H', H], ['I', I]]) check(n + ' son hâli gösteriyor', !!(await until(async () => fin12(await data(pg)))));
    await sleep(1500);
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      const tI = canon((await data(I)).teams);
      check('D, H, I ekranı birebir aynı', (await Promise.all([D, H].map(async pg => canon((await data(pg)).teams)))).every(t => t === tI));
    }
    const bad12 = await Promise.all([D, H, I].map(pg => pg.evaluate(() => /gölge uyuşmazlığı \(incMap\)|bayrak kendiliğinden kapandı|v2: hata|uzlaşma farkı/.test(slogText()))));
    check('gölgede fark yok (D, H), I\'de uzlaşma farkı ya da kapanma yok', !bad12.some(Boolean), JSON.stringify(bad12));
    check('12. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron analizi K6 / S0 — kişiye ait sezon: bir kişinin sezon değiştirmesi buluta ve başkasının ekranına yazılmaz;
       o sezonda yaptığı düzenleme ise herkese gider. Sezon değişimi uygulamanın kendi fonksiyonuyla (070 → switchTeamSeason). */
    console.log('\n== 13. kişiye ait sezon');
    const teamDoc = () => get(`workspaces/${UID}/teams/T1`);
    const def = (await teamDoc()).activeSeasonId;
    await edit(D, "const t=d.teams[0]; t.seasons=(t.seasons||[]).concat([{id:'S9',name:'Eski'}]); t.seasonData=Object.assign({},t.seasonData,{S9:{setup:Object.assign({},t.setup,{teamName:'Eski sezon'}),days:{'2025-05-01':{date:'2025-05-01',dailyNotes:'',sessions:[{id:'s9',name:'Eski seans',time:'10:00',duration:45,athletes:[],blocks:[]}]}},weekOverrides:{}}});");
    check('D yeni (park edilmiş) sezonu ekledi', !!(await until(() => get(`workspaces/${UID}/teams/T1/seasons/S9`))));
    check('H sezonu görüyor', !!(await until(async () => { const t = (await data(H)).teams[0]; return t.seasonData && t.seasonData.S9; })));
    await H.evaluate(() => switchTeamSeason(__data().teams[0], (id, upd) => __setData(d => ({ ...d, teams: d.teams.map(t => t.id === id ? { ...t, ...(typeof upd === 'function' ? upd(t) : upd) } : t) })), 'S9'));
    check('H\'nin ekranında S9', !!(await until(async () => { const t = (await data(H)).teams[0]; return t.activeSeasonId === 'S9' && t.setup.teamName === 'Eski sezon'; }, 5000)));
    await sleep(2000);
    const td13 = await teamDoc(), s9 = await get(`workspaces/${UID}/teams/T1/seasons/S9`);
    check('bulutta varsayılan sezon değişmedi', td13.activeSeasonId === def && !s9._active, JSON.stringify({ def, now: td13.activeSeasonId, s9: !!s9._active }));
    check('D kendi sezonunda kaldı', (await data(D)).teams[0].activeSeasonId === def);
    check('H\'nin seçimi cihazda', (await H.evaluate(u => localStorage.getItem('coachos_season_' + u + '_' + u + '_T1'), UID)) === 'S9');
    // H, seçili sezondaki seansı düzenler → bulutta o seansın belgesi; D'de park edilmiş sezonda görünür
    await edit(H, "d.teams[0].days['2025-05-01'].sessions[0].duration=50;");
    check('H\'nin seçili sezondaki düzenlemesi buluta yazıldı', !!(await until(async () => { const x = await get(`workspaces/${UID}/teams/T1/sessions/s9`); return x && x.duration === 50; })));
    check('D düzenlemeyi park edilmiş sezonda görüyor, sezonu değişmedi', !!(await until(async () => { const t = (await data(D)).teams[0]; return t.activeSeasonId === def && t.seasonData.S9 && t.seasonData.S9.days['2025-05-01'].sessions[0].duration === 50; })));
    // D varsayılan sezonda düzenler → H görür, S9'da kalır
    await edit(D, "d.teams[0].athletes.find(a=>a.id==='a2').position='S13';");
    check('H, D\'nin düzenlemesini görüyor ve S9\'da kalıyor', !!(await until(async () => { const t = (await data(H)).teams[0]; return t.activeSeasonId === 'S9' && t.athletes.find(a => a.id === 'a2').position === 'S13'; })));
    // H yeniden yüklenir → seçim korunur
    await H.reload({ waitUntil: 'load' }); await H.waitForSelector('.nav-item', { timeout: 45000 }); await H.waitForTimeout(800); await H.evaluate(HOOKS);
    check('yeniden yüklenen H yine S9\'da', !!(await until(async () => { const t = (await data(H)).teams[0]; return t && t.activeSeasonId === 'S9' && t.days['2025-05-01'] && t.days['2025-05-01'].sessions[0].duration === 50; })));
    // H varsayılana döner → seçim silinir, bulut yine aynı
    await until(() => H.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);
    await H.evaluate(d0 => switchTeamSeason(__data().teams[0], (id, upd) => __setData(d => ({ ...d, teams: d.teams.map(t => t.id === id ? { ...t, ...(typeof upd === 'function' ? upd(t) : upd) } : t) })), d0), def);
    await sleep(1500);
    check('H varsayılana döndü, seçim silindi', (await data(H)).teams[0].activeSeasonId === def && (await H.evaluate(u => localStorage.getItem('coachos_season_' + u + '_' + u + '_T1'), UID)) === null);
    check('bulutta varsayılan yine aynı', (await teamDoc()).activeSeasonId === def);
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      const t13 = canon((await data(D)).teams);
      check('aynı sezonda D ve H ekranı birebir aynı', !!(await until(async () => canon((await data(H)).teams) === t13, 8000)));
    }
    const bad13 = await Promise.all([D, H].map(pg => pg.evaluate(() => (slogText().match(/[^\n]*(gölge uyuşmazlığı|bayrak kendiliğinden kapandı|v2: hata)[^\n]*(\n[^\n]*)?/g) || []).join(' ¦ ').slice(0, 400))));
    check('13. bölümde uyuşmazlık ya da senkron hatası yok', !bad13.some(Boolean), JSON.stringify(bad13));
    check('13. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron analizi K11 / S0 — sürüm kapısı: config/sync.minClient bu sürümün üstüne çıkınca cihaz yazmaz, uyarı gösterir. */
    console.log('\n== 14. sürüm kapısı');
    const client = await D.evaluate(() => SYNC_CLIENT);
    await admin(db => db.doc('config/sync').set({ minClient: client + 1 }));
    check('D kendini eski sayıyor', !!(await until(() => D.evaluate(() => syncClientOutdated()), 10000)));
    check('D uyarıyı gösteriyor', !!(await until(() => D.evaluate(() => /yeni sürümü var|new version of the app/.test(document.body.innerText)), 10000)));
    await edit(D, "d.teams[0].athletes.find(a=>a.id==='a0').position='GATE';");
    await sleep(2500);
    check('eski sürüm buluta yazmadı', (await get(`workspaces/${UID}/teams/T1/athletes/a0`)).position !== 'GATE');
    await admin(db => db.doc('config/sync').set({ minClient: client }));
    check('kapı kalkınca D yeniden yazabiliyor', !!(await until(() => D.evaluate(() => !syncClientOutdated()), 10000)));
    await edit(D, "d.teams[0].athletes.find(a=>a.id==='a1').position='OPEN';");
    check('kapı kalkınca bekleyen düzenleme de gönderildi', !!(await until(async () => { const a0 = await get(`workspaces/${UID}/teams/T1/athletes/a0`), a1 = await get(`workspaces/${UID}/teams/T1/athletes/a1`); return a0.position === 'GATE' && a1.position === 'OPEN'; })));
    check('14. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron analizi S2 — kapsamlı yazım (scopeWrite) ve toplu silme sigortası (delGuard): G iki bayrakla, D gölgede.
       Düzenlemeler uygulamanın güncelleyicileri gibi yapısal paylaşımlı (değişmeyen her şey aynı nesne). */
    console.log('\n== 15. kapsamlı yazım ve toplu silme sigortası');
    const J = await open('J', UID, '?syncflag=scopeWrite,delGuard');
    check('J\'de scopeWrite ve delGuard açık', !!(await until(() => J.evaluate(() => syncFlag('scopeWrite') && syncFlag('delGuard')), 10000)), await J.evaluate(() => syncFlagsReport()));
    await until(async () => (await data(J)).teams && ath(await data(J), 'a1'), 20000);
    for (let i = 0; i < 4; i++) {
      await editS(J, 'a0', `a.tests[0].cmj=${120 + i}; return a;`);
      await editS(D, 'a2', `a.position='G${i}'; return a;`);
      await sleep(120);
    }
    const fin15 = d => ath(d, 'a0').tests[0].cmj === 123 && ath(d, 'a2').position === 'G3';
    for (const [n, pg] of [['D', D], ['J', J]]) check(n + ' son hâli gösteriyor', !!(await until(async () => fin15(await data(pg)))));
    check('J\'nin kapsamlı yazımı bulutta', ((await get(`workspaces/${UID}/teams/T1/tests/t0`)) || {}).cmj === 123);
    await J.evaluate(() => __setData(d => ({ ...d, exercises: (d.exercises || []).concat(Array.from({ length: 12 }, (_, i) => ({ id: 'g' + i, name: 'Toplu ' + i }))) })));
    check('12 egzersiz buluta yazıldı', !!(await until(() => get(`workspaces/${UID}/exercises/g11`))));
    const dropG = () => J.evaluate(() => __setData(d => ({ ...d, exercises: d.exercises.filter(e => !/^g\d+$/.test(e.id)) })));
    const heldBox = () => J.evaluate(() => [...document.querySelectorAll('[role=alert]')].some(x => /12 kaydı birden siliyor|deletes 12 records/.test(x.innerText)));
    const answer = re => J.evaluate(src => { const box = [...document.querySelectorAll('[role=alert]')].find(x => /kaydı birden siliyor|records at once/.test(x.innerText));
      const a = box && [...box.querySelectorAll('a')].find(x => new RegExp(src).test(x.innerText.trim())); if (a) a.click(); return !!a; }, re);
    await dropG();
    check('J sigorta uyarısını gösteriyor (12 kayıt)', !!(await until(heldBox, 10000)));
    await sleep(1500);
    check('tutulan silme buluta gitmedi', !!(await get(`workspaces/${UID}/exercises/g0`)));
    check('"Geri al" tıklandı', await answer('^(Geri al|Undo)$'));
    check('geri al: egzersizler J\'nin ekranına döndü, uyarı kalktı', !!(await until(async () => (await data(J)).exercises.some(e => e.id === 'g11') && !(await heldBox()))));
    check('geri al: bulutta egzersizler duruyor', !!(await get(`workspaces/${UID}/exercises/g11`)));
    await dropG();
    check('ikinci silmede yine uyarı', !!(await until(heldBox, 10000)));
    check('"Gönder" tıklandı', await answer('^(Gönder|Send)$'));
    /* Yumuşak silme açıkken (varsayılan turda) belge kalkmaz, çöp işareti alır. */
    const gone = async p => { const x = await get(p); return !x || (DEFAULTS && !!x._del); };
    check('gönder: silme buluta gitti' + (DEFAULTS ? ' (çöpe)' : ''), !!(await until(async () => (await gone(`workspaces/${UID}/exercises/g0`)) && (await gone(`workspaces/${UID}/exercises/g11`)))), JSON.stringify(await get(`workspaces/${UID}/exercises/g0`)));
    check('D silmeyi görüyor', !!(await until(async () => !(await data(D)).exercises.some(e => /^g\d+$/.test(e.id)))));
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      const t15 = canon({ t: (await data(D)).teams, e: (await data(D)).exercises });
      check('J ve D ekranı birebir aynı', !!(await until(async () => canon({ t: (await data(J)).teams, e: (await data(J)).exercises }) === t15, 8000)));
    }
    const bad15 = await Promise.all([D, J].map(pg => pg.evaluate(() => (slogText().match(/[^\n]*(gölge uyuşmazlığı|bayrak kendiliğinden kapandı|v2: hata)[^\n]*(\n[^\n]*)?/g) || []).join(' ¦ ').slice(0, 400))));
    check('15. bölümde uyuşmazlık, kapanma ya da senkron hatası yok (J açık, D gölgede)', !bad15.some(Boolean), JSON.stringify(bad15));
    check('15. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron analizi S3b — normalleştirme yerelde kalır (normLocal). Buluta eski biçim konur (gerçek migrate'in okurken
       düzelttiği şeyler): takım belgesinde notionSync, a2'de phoneCode yok. K üç bayrakla (normLocal, scopeWrite, incRead):
       düzenleme yalnızca değişen birime gider; dokunulmayan birimin eski biçimi bulutta kalır; okuyan cihazlar aynı ekranı kurar. */
    console.log('\n== 16. normalleştirme yerelde kalır');
    const TP = `workspaces/${UID}/teams/T1`, AP = id => `${TP}/athletes/${id}`;
    await admin(async db => {
      const t = (await db.doc(TP).get()).data(); await db.doc(TP).set({ ...t, notionSync: { workerUrl: 'eski' } });
      const a = (await db.doc(AP('a2')).get()).data(); delete a.phoneCode; await db.doc(AP('a2')).set(a);
    });
    const K = await open('K', UID, '?syncflag=normLocal,scopeWrite,incRead');
    check('K\'de normLocal, scopeWrite, incRead açık', !!(await until(() => K.evaluate(() => syncFlag('normLocal') && syncFlag('scopeWrite') && syncFlag('incRead')), 10000)));
    await until(async () => (await data(K)).teams && ath(await data(K), 'a2'), 20000);
    check('K ekranında eski biçim normalleşmiş (a2 phoneCode var, notionSync yok)', !!(await until(async () => { const d = await data(K); return ath(d, 'a2').phoneCode && !('notionSync' in d.teams[0]); }, 10000)));
    await editS(K, 'a0', "a.position='N0'; return a;");
    check('K\'nin düzenlemesi bulutta', !!(await until(async () => ((await get(AP('a0'))) || {}).position === 'N0')));
    await sleep(1500);
    check('dokunulmayan sporcunun eski biçimi bulutta kaldı (a2 phoneCode yok)', !('phoneCode' in (await get(AP('a2')))));
    check('dokunulmayan takım belgesinin eski biçimi bulutta kaldı (notionSync)', !!((await get(TP)).notionSync));
    await editS(K, 'a2', "a.name='Normal'; return a;");
    check('düzenlenen sporcu bütünüyle normalleşmiş yazıldı (a2 phoneCode)', !!(await until(async () => { const a = await get(AP('a2')); return a && a.name === 'Normal' && !!a.phoneCode; })));
    check('takım belgesi hâlâ dokunulmadı', !!((await get(TP)).notionSync));
    await K.evaluate(() => __setData(d => ({ ...d, teams: d.teams.map((t, i) => i ? t : { ...t, setup: { ...t.setup, teamName: 'S3b Takım' } }) })));
    check('takım düzenlenince takım belgesi normalleşti (notionSync gitti)', !!(await until(async () => !('notionSync' in (await get(TP))))));
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      const fin16 = d => ath(d, 'a0').position === 'N0' && ath(d, 'a2').name === 'Normal' && d.teams[0].setup.teamName === 'S3b Takım';
      check('D son hâli gösteriyor', !!(await until(async () => fin16(await data(D)))));
      const kd = await data(K), dd = await data(D);
      check('K ve D ekranı birebir aynı', canon({ t: kd.teams, e: kd.exercises }) === canon({ t: dd.teams, e: dd.exercises }));
    }
    const st16 = await K.evaluate(() => JSON.stringify(slogText().match(/v2: (gölge uyuşmazlığı|uzlaşma)[^\n]*/g) || []));
    const bad16 = await K.evaluate(() => /gölge uyuşmazlığı \((normLocal|scopeWrite|incRead)\)|bayrak kendiliğinden kapandı|v2: hata/.test(slogText()));
    check('16. bölümde K\'de uyuşmazlık, kapanma ya da senkron hatası yok', !bad16, st16);
    check('16. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron analizi S4 — yumuşak silme ve çöp kutusu (softDel). L bayrakla siler: belge çöpte durur, D (bayrak kapalı) gizler.
       L'nin Ayarlar'ındaki çöp kutusundan "Geri al" kaydı iki ekrana da döndürür; "Kalıcı sil" belgeyi kaldırır. */
    console.log('\n== 17. yumuşak silme ve çöp kutusu');
    const L = await open('L', UID, '?syncflag=softDel');
    check('L\'de softDel açık', !!(await until(() => L.evaluate(() => syncFlag('softDel')), 10000)));
    await until(async () => (await data(L)).teams && ath(await data(L), 'a1'), 20000);
    const a1Name = ath(await data(L), 'a1').name;
    await L.evaluate(() => __setData(d => ({ ...d, teams: d.teams.map((t, i) => i ? t : { ...t, athletes: t.athletes.filter(a => a.id !== 'a1') }) })));
    check('silinen sporcu bulutta çöpte (belge duruyor, işaretli)', !!(await until(async () => { const a = await get(AP('a1')); return a && a._delG && a._delBy === UID; })));
    check('D (bayrak kapalı) sporcuyu gizliyor', !!(await until(async () => !ath(await data(D), 'a1'))));
    await L.locator('.nav-item', { hasText: /^(Ayarlar|Settings)/ }).first().click();
    const trashRow = () => L.evaluate(n => { const p = document.querySelector('[data-panel=trash]'); return !!p && [...p.querySelectorAll('.trash-row')].some(r => r.innerText.includes(n)); }, a1Name);
    check('Ayarlar\'da çöp kutusu silinen sporcuyu gösteriyor', !!(await until(trashRow, 10000)));
    check('"Geri al" tıklandı', await L.evaluate(() => { const b = [...document.querySelectorAll('[data-panel=trash] button')].find(x => /^(Geri al|Restore)$/.test(x.innerText.trim())); if (b) b.click(); return !!b; }));
    check('geri al: sporcu D\'nin ekranına döndü', !!(await until(async () => (ath(await data(D), 'a1') || {}).name === a1Name)));
    check('geri al: bulutta işaret kalktı', !(await get(AP('a1')))._delG);
    check('geri al: çöp kutusu boşaldı', !!(await until(async () => !(await trashRow()), 10000)));
    await L.evaluate(() => __setData(d => ({ ...d, exercises: d.exercises.filter(e => e.id !== 'e1') })));
    check('egzersiz çöpte', !!(await until(async () => ((await get(`workspaces/${UID}/exercises/e1`)) || {})._delG)));
    check('"Kalıcı sil" tıklandı', !!(await until(() => L.evaluate(() => { const b = [...document.querySelectorAll('[data-panel=trash] button')].find(x => /^(Kalıcı sil|Delete forever)$/.test(x.innerText.trim())); if (b) b.click(); return !!b; }), 10000)));
    check('kalıcı sil: belge bulutta yok', !!(await until(async () => !(await get(`workspaces/${UID}/exercises/e1`)))));
    {
      const canon = v => Array.isArray(v) ? '[' + v.map(canon).join(',') + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}' : JSON.stringify(v);
      const ld = await data(L);
      check('L ve D ekranı birebir aynı', !!(await until(async () => { const dd = await data(D); return canon({ t: ld.teams, e: ld.exercises }) === canon({ t: dd.teams, e: dd.exercises }); }, 8000)));
    }
    const bad17 = await Promise.all([D, L].map(pg => pg.evaluate(() => (slogText().match(/[^\n]*(gölge uyuşmazlığı|bayrak kendiliğinden kapandı|v2: hata)[^\n]*(\n[^\n]*)?/g) || []).join(' ¦ ').slice(0, 400))));
    check('17. bölümde uyuşmazlık, kapanma ya da senkron hatası yok', !bad17.some(Boolean), JSON.stringify(bad17));
    check('17. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron analizi S5 — sunucu tarafı içe aktarım. Sunucunun işi (functions/import/logs.js) burada aynı modülle,
       kuralsız bağlamda çalıştırılır. Bayrak bulutta açıkken açık cihazların gelen kutusu birleştirme yapmaz: kovayı
       yalnız sunucu yazar. Kapatma anahtarıyla gelen kutusu geri döner. */
    console.log('\n== 18. sunucu tarafı içe aktarım');
    const fcA = require(path.join(ROOT, 'rules-test', 'node_modules', 'firebase', 'compat', 'app'));
    require(path.join(ROOT, 'rules-test', 'node_modules', 'firebase', 'compat', 'firestore'));
    const IMP = require(path.join(ROOT, 'functions', 'import', 'logs.js'));
    const srvImp = (kind, id, sub) => admin(db => IMP.importSubmission({ db, FieldValue: fcA.firestore.FieldValue, FieldPath: fcA.firestore.FieldPath }, kind, id, sub));
    const DAY = new Date().toISOString().slice(0, 10), BK = id => `workspaces/${UID}/teams/T1/logs/${id}_${DAY.slice(0, 7)}`;
    const nameOf = async id => ath(await data(D), id).name;
    const has = (d, id, f, src) => (ath(d, id)[f] || []).filter(e => e.srcId === src).length;
    await admin(db => db.doc('config/sync').set({ flags: { srvImport: true } }));
    const OPEN18 = { D, E, F, G, H, I, J, K, L };   // açık bütün koç cihazları (hepsinin gelen kutusu dinliyor)
    const flagOn = async () => { const r = {}; for (const n in OPEN18) r[n] = await OPEN18[n].evaluate(() => syncFlagCloud('srvImport')); return r; };
    check('açık bütün cihazlar bayrağı bulutta açık görüyor', !!(await until(async () => Object.values(await flagOn()).every(Boolean), 10000)), JSON.stringify(await flagOn()));
    const s1 = { kind: 'srpe', coachUid: UID, teamId: 'T1', athleteId: 'a1', athleteName: await nameOf('a1'), date: DAY, token: 'x', payload: { tpRPE: 6, tpDuration: 70 }, at: fcA.firestore.Timestamp.now() };
    await admin(db => db.doc('checkins/e2e1').set(s1));
    const r1 = await srvImp('checkin', 'e2e1', s1);
    check('sunucu sporcunun kaydına yazdı', (r1 || {}).status === 'written', JSON.stringify(r1) + ' ' + JSON.stringify(await get(BK('a1'))).slice(0, 600));
    const src1 = 'ci-srpe-a1-' + DAY;
    check('kayıt D ve L ekranında bir kez', !!(await until(async () => has(await data(D), 'a1', 'srpeLog', src1) === 1 && has(await data(L), 'a1', 'srpeLog', src1) === 1)));
    await sleep(3000);
    check('kovayı yalnız sunucu yazdı (açık cihazların gelen kutusu birleştirmedi)', ((await get(BK('a1'))) || {})._by === 'srv-import', JSON.stringify(((await get(BK('a1'))) || {})._by));
    check('ikinci işleme hiçbir şey yazmaz', ((await srvImp('checkin', 'e2e1', s1)) || {}).status === 'same');
    await admin(db => db.doc('config/sync').set({ flags: { srvImport: true }, kill: { srvImport: true } }));
    check('kapatma anahtarı: D bayrağı kapalı görüyor', !!(await until(() => D.evaluate(() => !syncFlagCloud('srvImport')), 10000)));
    const s2 = { kind: 'wellness', coachUid: UID, teamId: 'T1', athleteId: 'a2', athleteName: await nameOf('a2'), date: DAY, token: 'x', payload: { sleep: 3, mentalFatigue: 4, physicalFatigue: 4, soreness: 3 }, at: fcA.firestore.Timestamp.now() };
    await admin(db => db.doc('checkins/e2e2').set(s2));
    check('kapalıyken gelen kutusu yine birleştiriyor (D ekranında, bulutta)', !!(await until(async () => has(await data(D), 'a2', 'wellness', 'ci-w-a2-' + DAY) === 1
      && Object.values(((await get(BK('a2'))) || {}).wellness || {}).some(e => e.v && e.v.srcId === 'ci-w-a2-' + DAY))), JSON.stringify((ath(await data(D), 'a2').wellness || []).slice(-2)) + ' ' + JSON.stringify(await get(BK('a2'))).slice(0, 400) + ' ' + JSON.stringify(await get('checkins/e2e2')).slice(0, 300) + ' ' + (await D.evaluate(() => slogText().split('\n').filter(l => /check|gelen|içe/i.test(l)).slice(-6).join(' | '))));
    check('sunucunun yazdığı kayıt ve gelen kutusunun yazdığı L ekranında da', !!(await until(async () => { const d = await data(L); return has(d, 'a1', 'srpeLog', src1) === 1 && has(d, 'a2', 'wellness', 'ci-w-a2-' + DAY) === 1; })));
    await admin(db => db.doc('config/sync').delete());
    const bad18 = await Promise.all([D, L].map(pg => pg.evaluate(() => (slogText().match(/[^\n]*(gölge uyuşmazlığı|bayrak kendiliğinden kapandı|v2: hata)[^\n]*(\n[^\n]*)?/g) || []).join(' ¦ ').slice(0, 400))));
    check('18. bölümde uyuşmazlık, kapanma ya da senkron hatası yok', !bad18.some(Boolean), JSON.stringify(bad18));
    check('18. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));

    /* Senkron S7 — pilot geri dönüşü (geçiş planı §7.5). Ayrı bir hesapta (öbür bölümlerin açık cihazları
       etkilenmesin): taşı → yeni yapıda düzenle → "Eski senkrona dön" → sayfa eski senkronla açılır, düzenleme
       eski yapıda; yeni bir cihaz da onu görür; eski senkron yeniden yazar; hesap yeniden taşınabilir. */
    console.log('\n== 19. geri dönüş: yeni yapıdan eski senkrona');
    const RB = 'rb-user';
    const R1 = await open('R1', RB);
    await R1.evaluate(`(${SEED.toString()})()`);
    check('R1 eski manifesti yazdı', !!(await until(async () => { const m = await get('kullanici_verileri/' + RB); return m && m.rev >= 1; }, 30000)));
    const synced = pg => until(() => pg.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);
    const mgOut = (pg, re) => pg.evaluate(s => [...document.querySelectorAll('pre')].map(p => p.innerText).find(t => new RegExp(s).test(t)) || null, re.source);
    await synced(R1);
    await R1.locator('.sync-chip').first().click();
    await R1.getByRole('button', { name: /Switch to new sync|Yeni senkrona geç/ }).click();
    const mg19 = await until(() => mgOut(R1, /DONE|TAMAMLANDI|not completed|tamamlanmadı/), 30000);
    check('R1 taşındı', !!mg19 && /DONE|TAMAMLANDI/.test(mg19), mg19 || 'sonuç yok');
    check('R1 yeni yapıda', !!(await until(() => logHas(R1, /v2: yeni yapı etkin/), 15000)));
    await R1.keyboard.press('Escape').catch(() => {});
    await synced(R1);
    await edit(R1, "d.teams[0].athletes.find(a=>a.id==='a1').position='RB'; d.exercises[0].name='Squat v2';");
    check('yeni yapıdaki düzenleme yazıldı', !!(await until(async () => ((await get(`workspaces/${RB}/teams/T1/athletes/a1`)) || {}).position === 'RB')));
    await sleep(1000); await synced(R1);
    await R1.locator('.sync-chip').first().click();
    const loaded = R1.waitForEvent('load', { timeout: 40000 });
    await R1.getByRole('button', { name: /Back to old sync|Eski senkrona dön/ }).click();
    const rb19 = await until(() => mgOut(R1, /reopening|sayfa eski senkronla|not completed|tamamlanmadı/), 30000, 100);
    check('geri dönüş tamamlandı', !rb19 || /reopening|sayfa eski senkronla/.test(rb19), rb19);
    const ws19 = await until(async () => { const w = await get('workspaces/' + RB); return w && w.migrated === false && w; }, 20000);
    check('çalışma alanı: migrated=false, rollbackAt yok, rolledBackAt var', !!ws19 && !('rollbackAt' in ws19) && !!ws19.rolledBackAt, JSON.stringify(ws19));
    const mRb = await get('kullanici_verileri/' + RB);
    check('eski manifest açık (migratedTo yok)', mRb && !('migratedTo' in mRb), JSON.stringify(mRb && { rev: mRb.rev, migratedTo: mRb.migratedTo }));
    await loaded; await R1.waitForSelector('.nav-item', { timeout: 45000 }); await R1.waitForTimeout(800); await R1.evaluate(HOOKS);
    const keep = d => ath(d, 'a1').position === 'RB' && d.exercises[0].name === 'Squat v2';
    check('R1 yenilendi, yeni yapıdaki düzenleme ekranda', !!(await until(async () => keep(await data(R1)))));
    const R2 = await open('R2', RB);
    check('yeni cihaz (R2) eski senkronla düzenlemeyi görüyor', !!(await until(async () => keep(await data(R2)))));
    check('R2 yeni yapıda DEĞİL', !(await logHas(R2, /v2: yeni yapı etkin/)));
    await synced(R2);
    const rev19 = (await get('kullanici_verileri/' + RB)).rev;
    await edit(R2, "d.teams[0].athletes.find(a=>a.id==='a2').name='R2 eski senkron';");
    check('eski senkron yeniden yazıyor (manifest rev ilerledi)', !!(await until(async () => (await get('kullanici_verileri/' + RB)).rev > rev19, 20000)));
    check('R1 eski senkronla R2\'nin düzenlemesini aldı', !!(await until(async () => ath(await data(R1), 'a2').name === 'R2 eski senkron')));
    await edit(R1, "d.teams[0].athletes.find(a=>a.id==='a0').name='R1 eski senkron';");
    check('R2 eski senkronla R1\'in düzenlemesini aldı', !!(await until(async () => ath(await data(R2), 'a0').name === 'R1 eski senkron')));
    await synced(R1); await synced(R2); await sleep(1500);
    await R1.locator('.sync-chip').first().click();
    await R1.getByRole('button', { name: /Switch to new sync|Yeni senkrona geç/ }).click();
    const mg19b = await until(() => mgOut(R1, /DONE|TAMAMLANDI|not completed|tamamlanmadı/), 30000);
    check('hesap yeniden taşındı', !!mg19b && /DONE|TAMAMLANDI/.test(mg19b), mg19b || 'sonuç yok');
    const ws19b = await get('workspaces/' + RB);
    check('çalışma alanı yeniden etkin', ws19b && ws19b.migrated === true && !('rollbackAt' in ws19b), JSON.stringify(ws19b));
    check('eski senkronda yapılan düzenlemeler yeni yapıda', !!(await until(async () => ((await get(`workspaces/${RB}/teams/T1/athletes/a2`)) || {}).name === 'R2 eski senkron'
      && ((await get(`workspaces/${RB}/teams/T1/athletes/a0`)) || {}).name === 'R1 eski senkron')));
    check('R2 de kendiliğinden yeni yapıya geçti', !!(await until(() => logHas(R2, /v2: yeni yapı etkin/), 20000)));
    check('19. bölümde sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) {
    fail++; console.log('  FAIL beklenmeyen hata: ' + (e && e.stack || e));
  } finally {
    await browser.close(); srv.close(); await env.cleanup();
  }
  console.log('\n' + '─'.repeat(64) + '\n  ' + pass + ' geçti, ' + fail + ' kaldı');
  process.exit(fail ? 1 : 0);
})();
