#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════════
   YENİ SENKRON — DONMUŞ BAĞLANTI (docs/telefon-ve-senkron-plani.md A1)

   GERÇEK uygulama (dist/), telefon boyunda Chromium, Firestore EMULATOR'ü. Her telefonun bağlantısı kendi ara
   sunucusundan geçer; "dondur" o an açık olan bağlantıları sessizce öldürür (veri geçmez, hata da gelmez), yeni
   bağlantılar çalışır. Telefon cepten çıkınca ya da ağ değiştirince olan budur.

     P1  ekran açık, bağlantı ölür            → masaüstünün düzenlemesi kendiliğinden gelir
     P2  telefon cepte, bağlantı ölür, açılır → masaüstünün düzenlemesi birkaç saniyede gelir
     P3  bağlantı ölür, telefonda düzenlenir  → masaüstü düzenlemeyi görür
     P4  çevrimdışı düzenlenir, ağ döner      → iki yönde de gelir; çevrimdışı çıkışta kişiye sorulur

   Çalıştırma (~1 dakika):
     node build.js && cd rules-test && npx firebase emulators:exec --config ../firebase.json \
       --only firestore --project periodization-planner "node ../tools/v2-wake-test.js"
   Başka bir derlemeyi ölçmek için: WAKE_DIST=/yol/dist
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const { ROUTES, FAKE_AUTH, libFile, playwright } = require('./smoke-test.js');

const ROOT = path.join(__dirname, '..');
const DIST = process.env.WAKE_DIST || path.join(ROOT, 'dist');
const [EH, EP] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const UID = 'smoke-user', LIMIT = 75000;
const RUT = require(path.join(ROOT, 'rules-test', 'node_modules', '@firebase', 'rules-unit-testing'));
const FLAGS = ['metaSkip', 'echoSkip', 'pipeWrite', 'staleEcho', 'incMap', 'scopeWrite', 'delGuard', 'normLocal', 'incRead', 'softDel'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + n + (d ? '  [' + d + ']' : '')); };
const until = async (fn, ms, step = 150) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { if (await fn()) return Date.now() - t0; } catch (e) { /* henüz */ } await sleep(step); } return -1; };

/* Dondurulabilir ara sunucu. */
function proxy() {
  const live = new Set(); let down = false;
  const srv = net.createServer(c => {
    if (down) { c.destroy(); return; }
    const s = net.connect(Number(EP), EH), p = { c, s, frozen: false }; live.add(p);
    c.on('data', d => { if (!p.frozen) s.write(d); }); s.on('data', d => { if (!p.frozen) c.write(d); });
    const end = () => { live.delete(p); if (!p.frozen) { c.destroy(); s.destroy(); } };
    c.on('close', end); s.on('close', end); c.on('error', () => {}); s.on('error', () => {});
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ port: srv.address().port,
    freeze: () => { let n = 0; live.forEach(p => { p.frozen = true; n++; }); return n; },
    setDown: v => { down = v; if (v) live.forEach(p => { p.c.destroy(); p.s.destroy(); }); }, close: () => { live.forEach(p => { p.c.destroy(); p.s.destroy(); }); srv.close(); } })));
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/index.html yok: önce `node build.js`');
  const env = await RUT.initializeTestEnvironment({ projectId: 'periodization-planner',
    firestore: { host: EH, port: Number(EP), rules: fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8') } });
  await env.clearFirestore();
  const admin = fn => env.withSecurityRulesDisabled(c => fn(c.firestore()));
  await admin(db => db.doc('config/sync').set({ off: false, kill: {}, flags: Object.fromEntries(FLAGS.map(f => [f, true])) }));

  const { chromium } = playwright(), cache = {};
  const body = key => cache[key] || (cache[key] = Buffer.concat([fs.readFileSync(libFile(key)), Buffer.from(key === 'fbauth' ? FAKE_AUTH : '')]));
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
  const errors = [], proxies = [];
  const open = async (name, phone) => {
    const px = await proxy(); proxies.push(px);
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } }));
    await ctx.addInitScript(([p, u]) => {
      window.__COACHOS_EMU = { host: '127.0.0.1', port: p, mockUserToken: { sub: u, user_id: u } };
      let vis = 'visible'; Object.defineProperty(document, 'visibilityState', { get: () => vis }); Object.defineProperty(document, 'hidden', { get: () => vis === 'hidden' });
      window.__vis = v => { vis = v; document.dispatchEvent(new Event('visibilitychange')); };
    }, [px.port, UID]);
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(name + ': ' + e.message.slice(0, 200))); page.on('dialog', d => d.accept());
    await page.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.includes('127.0.0.1:' + px.port)) return route.continue();
      for (const [re, key] of ROUTES) if (re.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: body(key) });
      return route.abort();
    });
    await page.goto(origin + '/index.html?v2pilot=1', { waitUntil: 'load' });
    await page.waitForFunction(() => window.__COACHOS_STORE && window.__COACHOS_STORE.get(), null, { timeout: 45000 });
    return { page, px, name, ctx,
      edit: src => page.evaluate(s => window.__COACHOS_STORE.set(prev => { const d = JSON.parse(JSON.stringify(prev)); (new Function('d', s))(d); return d; }), src),
      pos: id => page.evaluate(i => { const t = window.__COACHOS_STORE.get().teams[0], a = t && t.athletes.find(x => x.id === i); return a ? a.position : null; }, id),
      log: () => page.evaluate(() => slogText()), vis: v => page.evaluate(x => window.__vis(x), v) };
  };
  const has = (d, id, v, ms = LIMIT) => until(async () => (await d.pos(id)) === v, ms);
  const sec = ms => ms < 0 ? 'GELMEDİ (' + LIMIT / 1000 + ' sn)' : (ms / 1000).toFixed(1) + ' sn';
  try {
    const A = await open('masaüstü', false);
    await A.page.evaluate(() => { const t = makeDefaultTeam(); t.id = 'T1'; t.setup.teamName = 'Uyku Takımı';
      t.athletes = [0, 1, 2, 3, 4, 5, 6, 7].map(k => ({ id: 'a' + k, name: 'Sporcu ' + k, position: 'PG', tests: [], injuries: [], measurements: [], wellness: [], srpeLog: [], days: {} }));
      window.__COACHOS_STORE.set(prev => migrate({ ...prev, teams: [t], activeTeamId: 'T1', exercises: [{ id: 'e1', name: 'Squat' }] })); });
    await until(() => A.page.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);
    await sleep(500);
    await A.page.locator('.sync-chip').first().click();
    await A.page.getByRole('button', { name: /Switch to new sync|Yeni senkrona geç/ }).click();
    if (await until(async () => /v2: yeni yapı etkin/.test(await A.log()), 25000) < 0) throw new Error('hesap taşınamadı');
    await A.page.keyboard.press('Escape').catch(() => {});
    const P = await Promise.all(['P1', 'P2', 'P3', 'P4'].map(n => open(n, true)));
    for (const p of P) if (await has(p, 'a0', 'PG', 30000) < 0) throw new Error(p.name + ' açılmadı');
    await A.edit("d.teams[0].athletes[0].position='C'");
    const base = await Promise.all(P.map(p => has(p, 'a0', 'C', 15000)));
    check('sağlam bağlantı: düzenleme dört telefona geldi', base.every(x => x >= 0), base.map(sec).join(', '));
    await sleep(1500);
    const [p1, p2, p3, p4] = P;
    await Promise.all([
      (async () => { const n = p1.px.freeze(); await A.edit("d.teams[0].athletes[1].position='SG'");
        const t = await has(p1, 'a1', 'SG'); check('P1 ekran açıkken ölen bağlantı: masaüstünün düzenlemesi geldi', t >= 0 && t < 45000, sec(t) + ', ' + n + ' bağlantı donduruldu'); })(),
      (async () => { await p2.vis('hidden'); p2.px.freeze(); await A.edit("d.teams[0].athletes[2].position='SF'"); await sleep(22000);
        await p2.vis('visible'); const t = await has(p2, 'a2', 'SF'); check('P2 cepten çıkan telefon: düzenleme birkaç saniyede geldi', t >= 0 && t < 8000, sec(t)); })(),
      (async () => { p3.px.freeze(); await p3.edit("d.teams[0].athletes[3].position='PF'");
        const t = await has(A, 'a3', 'PF'); check('P3 ölü bağlantıda yapılan düzenleme masaüstüne ulaştı', t >= 0 && t < 45000, sec(t)); })(),
      (async () => { p4.px.setDown(true); await p4.edit("d.teams[0].athletes[4].position='PF'"); await A.edit("d.teams[0].athletes[5].position='C'"); await sleep(12000);
        p4.px.setDown(false); await p4.page.evaluate(() => window.dispatchEvent(new Event('online')));
        const t = await Promise.all([has(A, 'a4', 'PF'), has(p4, 'a5', 'C')]); check('P4 ağ geri geldi: iki yönde de ulaştı', t.every(x => x >= 0 && x < 15000), t.map(sec).join(' / ')); })(),
    ]);
    const all = await Promise.all([A, ...P].map(d => until(() => d.page.evaluate(() => { const a = window.__COACHOS_STORE.get().teams[0].athletes.map(x => x.position).join(','); return a === 'C,SG,SF,PF,PF,C,PG,PG'; }), 30000)));
    check('sonunda beş cihazda da aynı veri', all.every(x => x >= 0), all.map(sec).join(', '));
    /* Çevrimdışı çıkış: gönderilmemiş düzenleme varken kişiye sorulur; "hayır" denirse oturum açık kalır. */
    let asked = ''; p4.page.removeAllListeners('dialog'); p4.page.on('dialog', d => { asked = d.message(); d.dismiss(); });
    p4.px.setDown(true); await p4.edit("d.teams[0].athletes[6].position='C'"); await sleep(300);
    await p4.page.evaluate(() => { const b = document.querySelector('.sba-out'); if (b) b.click(); });
    await until(() => !!asked, 12000);
    check('çevrimdışı çıkışta sorulur, vazgeçince oturum açık kalır', /buluta gitmedi|not reached the cloud/.test(asked) && await p4.page.evaluate(() => !!document.querySelector('.nav-item')), asked.slice(0, 60));
    p4.px.setDown(false); await p4.page.evaluate(() => window.dispatchEvent(new Event('online')));
    const t6 = await has(A, 'a6', 'C', 30000); check('ağ gelince o düzenleme de gitti', t6 >= 0, sec(t6));
    const logs = await Promise.all([A, ...P].map(d => d.log()));
    check('hiçbir cihazda hata ya da bayrak kapanması yok', !logs.some(l => /v2: hata|bayrak kendiliğinden kapandı|dinleyici öldü/.test(l)));
    check('sayfa hatası yok', !errors.length, errors.join(' | '));
    if (process.env.WAKE_LOG) logs.forEach((l, i) => console.log('\n--- ' + [A, ...P][i].name + '\n' + l.split('\n').slice(-25).join('\n')));
  } catch (e) { check('senaryo tamamlandı', false, e.message.slice(0, 300)); }
  await browser.close(); proxies.forEach(p => p.close()); web.close();
  try { await env.cleanup(); } catch (e) { /* kapanış */ }
  console.log('\n' + pass + ' geçti, ' + fail + ' kaldı');
  process.exit(fail ? 1 : 0);
})();
