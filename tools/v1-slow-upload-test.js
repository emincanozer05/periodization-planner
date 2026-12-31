#!/usr/bin/env node
/* ════════════════════════════════════════════════════════════════════════
   ESKİ SENKRON — YAVAŞ YÜKLEME YARIDA KESİLMEMELİ

   GERÇEK uygulama (dist/), gerçek kurallar, Firestore EMULATOR'ü; cihaz ile sunucu arasında yüklemeyi yavaşlatan bir
   vekil. Büyük bir kayıt yoldayken sayfa yenilenir, kuyruk diskten sürer ("Bekleyen yazım: evet", gösterge sarı).
   Bekçi, ilerleyen yüklemeyi "ölü bağlantı" sanıp bağlantıyı yeniden açarsa istek baştan başlar ve sarı uzar.

     1  yavaş yükleme: bir kerede biter, bağlantı boşuna yeniden açılmaz
     2  donmuş bağlantı, küçük kayıt: bekçi yine de bağlantıyı yeniden açar
     3  donmuş bağlantı, büyük kayıt: süren yükleme sanılıp dakikalarca beklenmez

   Çalıştırma (~1,5 dakika; emulator'ü kendisi açıp kapatır):
     node build.js && cd rules-test && npx firebase emulators:exec --config ../firebase.json \
       --only firestore --project periodization-planner "node ../tools/v1-slow-upload-test.js"
   Başka bir derlemeyi ölçmek için: V1_DIST=/yol/dist · tek bölüm: V1_ONLY=1 · günlük: V1_LOG=1
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const { ROUTES, FAKE_AUTH, libFile, playwright } = require('./smoke-test.js');

const ROOT = path.join(__dirname, '..');
const DIST = process.env.V1_DIST || path.join(ROOT, 'dist');
const ONLY = process.env.V1_ONLY || '';
const [EH, EP] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const RUT = require(path.join(ROOT, 'rules-test', 'node_modules', '@firebase', 'rules-unit-testing'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + n + (d ? '  [' + d + ']' : '')); return !!ok; };
const until = async (fn, ms, step = 200) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) { /* henüz */ } await sleep(step); } return null; };

/* rate: cihazdan sunucuya giden bayt/sn (0 = sınırsız). freeze(true): açık ve yeni açılan bağlantılar hiçbir şey
   geçirmez ama kapanmaz (uykudan dönen cihazın ölü bağlantısı); freeze(false)'tan sonra AÇILANLAR çalışır. */
function proxy() {
  const live = new Set(); let rate = 0, frozen = false; const st = { up: 0 };
  const srv = net.createServer(c => {
    const s = net.connect(Number(EP), EH), p = { c, s, dead: frozen }; live.add(p);
    c.on('data', b => {
      if (p.dead) return;
      st.up += b.length;
      if (!rate) { s.write(b); return; }
      c.pause(); setTimeout(() => { if (!p.dead) { s.write(b); c.resume(); } }, b.length / rate * 1000);
    });
    s.on('data', b => { if (!p.dead) c.write(b); });
    const end = () => { live.delete(p); c.destroy(); s.destroy(); };
    c.on('close', end); s.on('close', () => { if (!p.dead) end(); }); c.on('error', () => {}); s.on('error', () => {});
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ port: srv.address().port, st,
    setRate: v => { rate = v; }, freeze: v => { frozen = v; if (v) live.forEach(p => { p.dead = true; }); },
    close: () => { live.forEach(p => { p.c.destroy(); p.s.destroy(); }); srv.close(); } })));
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/index.html yok: önce `node build.js`');
  const env = await RUT.initializeTestEnvironment({ projectId: 'periodization-planner', firestore: { host: EH, port: Number(EP), rules: fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8') } });
  await env.clearFirestore();
  const admin = async fn => { let r; await env.withSecurityRulesDisabled(async c => { r = await fn(c.firestore()); }); return r; };
  const { chromium } = playwright(), cache = {};
  const body = (key, uid) => { const k = key + '|' + uid; return cache[k] || (cache[k] = Buffer.concat([fs.readFileSync(libFile(key)), Buffer.from(key === 'fbauth' ? FAKE_AUTH.replace(/smoke-user/g, uid) : '')])); };
  const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
  const web = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
    const f = path.join(DIST, u);
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', MIME[path.extname(f)] || 'application/octet-stream'); r.end(fs.readFileSync(f));
  });
  await new Promise(r => web.listen(0, r));
  const origin = 'http://localhost:' + web.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const errors = [], closers = [];

  const device = async uid => {
    const px = await proxy(); closers.push(px.close);
    const ctx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1400, height: 900 } });
    await ctx.addInitScript(([p, u]) => { window.__COACHOS_EMU = { host: '127.0.0.1', port: p, persist: true, mockUserToken: { sub: u, user_id: u } }; }, [px.port, uid]);
    await ctx.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.includes('127.0.0.1:' + px.port)) return route.continue();
      for (const [re, key] of ROUTES) if (re.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: body(key, uid) });
      return route.abort();
    });
    const d = { px, ctx, page: null };
    d.open = async () => {
      d.page = await ctx.newPage();
      d.page.on('pageerror', e => errors.push(uid + ': ' + e.message.slice(0, 200))); d.page.on('dialog', x => x.accept());
      await d.page.goto(origin + '/index.html', { waitUntil: 'load' });
      await d.page.waitForFunction(() => window.__COACHOS_STORE && window.__COACHOS_STORE.get(), null, { timeout: 45000 });
    };
    d.green = ms => until(() => d.page.evaluate(() => /Synced|Senkronize$/.test((document.querySelector('.sync-txt b') || {}).innerText || '')), ms);
    d.log = () => d.page.evaluate(() => slogText());
    await d.open();
    return d;
  };
  const rev = uid => admin(async db => { const m = await db.collection('kullanici_verileri').doc(uid).get(); return m.exists ? m.data().rev : 0; });
  /* Her çağrıda bütün notlar değişir: yaklaşık `kb` KB'lık yeni parça yola çıkar. */
  const fill = (d, seed, kb) => d.page.evaluate(([sd, k]) => {
    let s = sd; const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const text = n => { let o = ''; while (o.length < n) o += Math.floor(r() * 1e9).toString(36) + ' '; return o; };
    const t = makeDefaultTeam(); t.id = 'T1'; t.setup.teamName = 'Yavaş Ağ';
    t.athletes = [0, 1, 2, 3, 4, 5, 6, 7].map(i => ({ id: 'a' + i, name: 'Sporcu ' + i, position: 'PG', note: text(k * 128), tests: [], injuries: [], measurements: [], wellness: [], srpeLog: [], days: {} }));
    window.__COACHOS_STORE.set(prev => migrate({ ...prev, teams: [t], activeTeamId: 'T1', exercises: [{ id: 'e1', name: 'Squat' }] }));
  }, [seed, kb]);
  const tail = async d => { if (process.env.V1_LOG) console.log((await d.log()).split('\n').slice(-40).map(x => '      ' + x).join('\n')); };

  const slow = async () => {
    console.log('\n== 1. yavaş yükleme (1,6 MB, 60 KB/sn), sayfa yenilenir');
    const uid = 'yavas', A = await device(uid);
    await A.green(20000); await fill(A, 7, 50); await A.green(20000);
    const r0 = await rev(uid); check('başlangıç kaydı bulutta', r0 > 0);
    A.px.setRate(60 * 1024);
    await fill(A, 99, 1600); await sleep(2500);
    await A.page.close(); await A.open();
    A.px.st.up = 0; const t0 = Date.now();
    const ok = await until(async () => (await rev(uid)) !== r0, 100000);
    const s = Math.round((Date.now() - t0) / 1000), kicks = ((await A.log()).match(/bağlantı yeniden açılıyor/g) || []).length;
    check('bekleyen kayıt buluta ulaştı', ok, s + ' sn');
    check('yükleme baştan başlamadı', kicks === 0 && A.px.st.up < 2.6 * 1048576, 'yeniden açılış ' + kicks + ', giden ' + (A.px.st.up / 1048576).toFixed(1) + ' MB');
    check('gösterge yeşile döndü', await A.green(15000));
    await tail(A); await A.ctx.close();
  };
  const frozen = async big => {
    console.log('\n== ' + (big ? '3. donmuş bağlantı (1 MB kayıt)' : '2. donmuş bağlantı (küçük kayıt)'));
    const uid = big ? 'donukbuyuk' : 'donuk', A = await device(uid);
    await A.green(20000); await fill(A, 7, 50); await A.green(20000);
    const r0 = await rev(uid); check('başlangıç kaydı bulutta', r0 > 0);
    await sleep(1000); A.px.freeze(true);
    const t0 = Date.now();
    if (big) await fill(A, 55, 1000);
    else await A.page.evaluate(() => window.__COACHOS_STORE.set(p => { const x = JSON.parse(JSON.stringify(p)); x.teams[0].athletes[0].name = 'Yeni Ad'; return x; }));
    await sleep(4000); A.px.freeze(false);
    const ok = await until(async () => (await rev(uid)) !== r0, 60000);
    check('bekçi bağlantıyı yeniden açtı, kayıt gitti', ok, Math.round((Date.now() - t0) / 1000) + ' sn');
    check('gösterge yeşile döndü', await A.green(20000));
    await tail(A); await A.ctx.close();
  };
  try {
    await Promise.all([(!ONLY || ONLY === '1') && slow(), (!ONLY || ONLY === '2') && frozen(false), (!ONLY || ONLY === '3') && frozen(true)].filter(Boolean));
    check('sayfa hatası yok', !errors.length, errors.join(' | '));
  } finally { await browser.close(); closers.forEach(f => f()); web.close(); await env.cleanup(); }
  console.log('\n' + pass + ' geçti, ' + fail + ' kaldı');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
