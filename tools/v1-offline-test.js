#!/usr/bin/env node
/* ════════════════════════════════════════════════════════════════════════
   ESKİ SENKRON — ÇEVRİMDIŞI DÜZENLEME PARÇA SİLMEMELİ

   GERÇEK uygulama (dist/), gerçek kurallar, Firestore EMULATOR'ü. Telefon internetsizken bir sporcuyu, bilgisayar aynı
   anda başka bir sporcuyu düzenler. Telefon bağlanınca yazımı reddedilir (bulutta görmediği bir hâl var); çevrimdışıyken
   kuyruğa girmiş silmeler, bilgisayarın manifestinin gösterdiği parçayı GÖTÜRMEMELİ. Götürürse hesabı hiçbir cihaz açamaz.

     1  telefonun sayfası açık kalır, ağ döner
     2  telefonun sayfası internetsizken kapanır, sonra internetle yeniden açılır (kuyruk diskten sürer)
     3  bulutta parça eksik: elinde yalnız günlük yedek olan yeni bir cihaz eksiği tamamlar
     4  kaydın çoğu eksik: sessizce ezilmez; koç kurtarma ekranında "Bu yedeğe dön" der, hesap açılır
     5  internet gidince ekran kilitlenir, gelince açılır; ekrandaki iş durur
     6  kaydın çoğu eksik (telefon): sağlam parçaların kopyası alınır, "Birleştirerek kurtar" güncel bölümleri korur

   Çalıştırma (~1,5 dakika; emulator'ü kendisi açıp kapatır):
     node build.js && cd rules-test && npx firebase emulators:exec --config ../firebase.json \
       --only firestore --project periodization-planner "node ../tools/v1-offline-test.js"
   Başka bir derlemeyi ya da kuralı ölçmek için: V1_DIST=/yol/dist V1_RULES=/yol/firestore.rules · tek bölüm: V1_ONLY=1
   ════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const net = require('net');
const { ROUTES, FAKE_AUTH, libFile, playwright } = require('./smoke-test.js');

const ROOT = path.join(__dirname, '..');
const DIST = process.env.V1_DIST || path.join(ROOT, 'dist');
const RULES = process.env.V1_RULES || path.join(ROOT, 'firestore.rules');
const ONLY = process.env.V1_ONLY || '';
const [EH, EP] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const RUT = require(path.join(ROOT, 'rules-test', 'node_modules', '@firebase', 'rules-unit-testing'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
let pass = 0, fail = 0;
const check = (n, ok, d) => { if (ok) pass++; else fail++; console.log((ok ? '  ok   ' : '  FAIL ') + n + (d ? '  [' + d + ']' : '')); return !!ok; };
const until = async (fn, ms, step = 200) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { try { const v = await fn(); if (v) return v; } catch (e) { /* henüz */ } await sleep(step); } return null; };

function proxy() {
  const live = new Set(); let down = false;
  const srv = net.createServer(c => {
    if (down) { c.destroy(); return; }
    const s = net.connect(Number(EP), EH), p = { c, s }; live.add(p);
    c.pipe(s); s.pipe(c);
    const end = () => { live.delete(p); c.destroy(); s.destroy(); };
    c.on('close', end); s.on('close', end); c.on('error', () => {}); s.on('error', () => {});
  });
  return new Promise(r => srv.listen(0, '127.0.0.1', () => r({ port: srv.address().port,
    setDown: v => { down = v; if (v) live.forEach(p => { p.c.destroy(); p.s.destroy(); }); }, close: () => { live.forEach(p => { p.c.destroy(); p.s.destroy(); }); srv.close(); } })));
}

(async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/index.html yok: önce `node build.js`');
  const env = await RUT.initializeTestEnvironment({ projectId: 'periodization-planner', firestore: { host: EH, port: Number(EP), rules: fs.readFileSync(RULES, 'utf8') } });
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

  const device = async (name, uid, phone) => {
    const px = await proxy(); closers.push(px.close);
    const ctx = await browser.newContext(Object.assign({ serviceWorkers: 'block' }, phone ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1400, height: 900 } }));
    await ctx.addInitScript(([p, u]) => { window.__COACHOS_EMU = { host: '127.0.0.1', port: p, persist: true, mockUserToken: { sub: u, user_id: u } }; }, [px.port, uid]);
    await ctx.route('**/*', route => {
      const url = route.request().url();
      if (url.startsWith(origin) || url.includes('127.0.0.1:' + px.port)) return route.continue();
      for (const [re, key] of ROUTES) if (re.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: body(key, uid) });
      return route.abort();
    });
    const d = { name, px, ctx, page: null };
    d.open = async () => {
      d.page = await ctx.newPage();
      if (process.env.V1_LOG) d.page.on('console', m => { if (/persist|write|gc|heal/i.test(m.text())) console.log('    [' + name + '] ' + m.text().slice(0, 200)); });
      d.page.on('pageerror', e => errors.push(name + ': ' + e.message.slice(0, 200))); d.page.on('dialog', x => x.accept());
      await d.page.goto(origin + '/index.html', { waitUntil: 'load' });
      await d.page.waitForFunction(() => window.__COACHOS_STORE && window.__COACHOS_STORE.get(), null, { timeout: 45000 });
    };
    d.edit = src => d.page.evaluate(s => window.__COACHOS_STORE.set(prev => { const x = JSON.parse(JSON.stringify(prev)); (new Function('d', s))(x); return x; }), src);
    d.note = id => d.page.evaluate(i => { const t = window.__COACHOS_STORE.get().teams[0], a = t && t.athletes.find(x => x.id === i); return a ? a.note.slice(0, 12) : null; }, id);
    d.log = () => d.page.evaluate(() => slogText());
    await d.open();
    return d;
  };
  /* Bulut bütün mü: manifestin gösterdiği parçalardan kaçı yok. */
  const cloud = uid => admin(async db => {
    const col = db.collection('kullanici_verileri'), m = await col.doc(uid).get(); if (!m.exists) return null;
    const have = new Set((await col.where('userId', '==', uid).get()).docs.map(x => x.id)), ids = m.data().ids || [];
    return { rev: m.data().rev, n: ids.length, miss: ids.filter(h => !have.has(uid + '_' + h)) };
  });
  const seed = d => d.page.evaluate(() => {
    let s = 7; const r = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };   // tekrar etmeyen metin
    const text = n => { let o = ''; while (o.length < n) o += Math.floor(r() * 1e9).toString(36) + ' '; return o; };
    const t = makeDefaultTeam(); t.id = 'T1'; t.setup.teamName = 'Çevrimdışı Takımı';
    t.athletes = [0, 1, 2, 3, 4, 5, 6, 7].map(k => ({ id: 'a' + k, name: 'Sporcu ' + k, position: 'PG', note: 'ilk ' + text(40000), tests: [], injuries: [], measurements: [], wellness: [], srpeLog: [], days: {} }));
    window.__COACHOS_STORE.set(prev => migrate({ ...prev, teams: [t], activeTeamId: 'T1', exercises: [{ id: 'e1', name: 'Squat' }] }));
  });
  const setNote = (id, w) => `const a=d.teams[0].athletes.find(x=>x.id==='${id}');a.note='${w} '+a.note.slice(4);`;

  const run = async (title, uid, reopen) => {
    console.log('\n== ' + title);
    const [A, B] = await Promise.all([device('telefon', uid, true), device('bilgisayar', uid, false)]);
    await until(() => A.page.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);
    await seed(A);
    check('bilgisayar takımı gördü', await until(async () => (await B.note('a7')) != null, 30000));
    await sleep(2500);
    const c0 = await cloud(uid);
    check('başlangıçta bulut bütün', c0 && c0.miss.length === 0 && c0.n > 8, JSON.stringify(c0 && { n: c0.n, eksik: c0.miss.length }));
    A.px.setDown(true);
    await A.edit(setNote('a0', 'tel'));
    await sleep(1500);
    await B.edit(setNote('a7', 'pc!'));
    check('bilgisayarın düzenlemesi bulutta', await until(async () => (await cloud(uid)).rev !== c0.rev, 20000));
    await sleep(17500);                       // telefonun yazım onayı zaman aşımına uğrar (COMMIT_MS 15 sn)
    if (process.env.V1_LOG) console.log('    depo:', await A.page.evaluate(async () => { const out = []; for (const d of await indexedDB.databases()) { if (!/firestore/.test(d.name)) continue; const db = await new Promise((r, j) => { const q = indexedDB.open(d.name); q.onsuccess = () => r(q.result); q.onerror = j; });
      const n = await new Promise(r => { const q = db.transaction('mutations').objectStore('mutations').getAll(); q.onsuccess = () => r(q.result.map(m => m.userId + ':' + (m.mutations || []).map(x => x.delete ? 'SİL' : 'yaz').join(','))); }); out.push(d.name + ' ' + JSON.stringify(n)); db.close(); } return out.join(' | '); }));
    if (reopen) await A.page.close();
    await B.page.close();                     // eksik parçayı onaracak açık cihaz yok
    let worst = 0; const t0 = Date.now(); A.px.setDown(false);
    if (reopen) await A.open();
    let ok = null;
    while (Date.now() - t0 < 45000) {
      const c = await cloud(uid); worst = Math.max(worst, c.miss.length);
      if (!c.miss.length && (await A.note('a0').catch(() => '') || '').startsWith('tel') && (await A.note('a7').catch(() => '') || '').startsWith('pc!')
        && await A.page.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || ''))) { ok = Date.now() - t0; break; }
      await sleep(250);
    }
    check('bulutta hiçbir an parça eksilmedi', worst === 0, 'en çok eksik=' + worst);
    check('telefon iki düzenlemeyi de gösterip yeşile döndü', ok != null, ok != null ? (ok / 1000).toFixed(1) + ' sn' : 'a0=' + await A.note('a0') + ' a7=' + await A.note('a7'));
    const C = await device('yeni cihaz', uid, false);
    const both = await until(async () => ((await C.note('a0')) || '').startsWith('tel') && ((await C.note('a7')) || '').startsWith('pc!'), 25000);
    check('yeni cihazda iki düzenleme de var', both, 'a0=' + await C.note('a0') + ' a7=' + await C.note('a7'));
    if (process.env.V1_LOG) console.log((await A.log()).split('\n').slice(-40).join('\n'));
    await Promise.all([A, B, C].map(d => d.ctx.close()));
  };
  /* Bulutta parça eksik, içeriğini bilen açık cihaz yok. Yeni cihaz: a2'nin parçası günlük yedekte aynen var; a4'ünki yok. */
  const lost = async () => {
    console.log('\n== 3. bulutta parça eksik, yeni cihazda yalnız günlük yedek var');
    const uid = 'v1off-c', A = await device('bilgisayar', uid, false);
    await until(() => A.page.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);
    await seed(A);
    await until(async () => { const c = await cloud(uid); return c && c.n > 8 && !c.miss.length; }, 20000);
    await A.page.evaluate(u => cloudSnapshotDaily(FB(), u, window.__COACHOS_STORE.get()), uid);
    const r0 = (await cloud(uid)).rev;
    await A.edit(setNote('a4', 'yn4')); await A.edit(setNote('a6', 'yn6'));
    check('düzenlemeler bulutta', await until(async () => { const c = await cloud(uid); return c.rev !== r0 && !c.miss.length; }, 20000));
    await sleep(1500); await A.ctx.close();
    const cut = keys => admin(async db => {
      const col = db.collection('kullanici_verileri'), docs = (await col.where('userId', '==', uid).get()).docs.filter(d => keys.some(k => (d.data().c || '').includes(k)));
      for (const d of docs) await d.ref.delete();
      await col.doc(uid).update({ st: new Date(Date.now() - 3600e3) });      // kayıt bir saat önce yapılmış olsun
      return docs.length;
    });
    const c1 = await cloud(uid);
    check('a2 parçası silindi', await cut(['"Sporcu 2"']) === 1 && (await cloud(uid)).miss.length === 1);
    const B = await device('telefon', uid, true);
    const t1 = Date.now();
    check('aynısı yedekten geri kondu, kayıt değişmedi', await until(async () => { const c = await cloud(uid); return !c.miss.length && c.rev === c1.rev; }, 30000), ((Date.now() - t1) / 1000).toFixed(1) + ' sn');
    check('telefonda hepsi güncel', await until(async () => (await B.note('a4')).startsWith('yn4') && (await B.note('a6')).startsWith('yn6') && (await B.note('a2')).startsWith('ilk'), 8000), 'a4=' + await B.note('a4') + ' a6=' + await B.note('a6'));
    await B.ctx.close();
    check('a4 parçası silindi', await cut(['"note":"yn4 ']) === 1 && (await cloud(uid)).miss.length === 1);
    const C = await device('tablet', uid, true);
    check('yalnız o bölüm yedekten tamamlandı', await until(async () => !(await cloud(uid)).miss.length && (await C.note('a4')).startsWith('ilk') && (await C.note('a6')).startsWith('yn6'), 30000), 'a4=' + await C.note('a4') + ' a6=' + await C.note('a6'));
    if (process.env.V1_LOG) console.log((await C.log()).split('\n').slice(-25).join('\n'));
    await C.ctx.close();
  };
  const choice = async () => {
    console.log('\n== 4. kaydın çoğu eksik → koç yedek seçiyor');
    const uid = 'v1off-d', A = await device('bilgisayar', uid, false);
    await until(() => A.page.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);
    await seed(A);
    await until(async () => { const c = await cloud(uid); return c && c.n > 8 && !c.miss.length; }, 20000);
    await A.page.evaluate(u => cloudSnapshotDaily(FB(), u, window.__COACHOS_STORE.get()), uid);
    const r0 = (await cloud(uid)).rev;
    await A.edit("d.teams[0].athletes.forEach(a=>{a.note='sonra '+a.note.split('').reverse().join('');});");
    await until(async () => { const c = await cloud(uid); return c.rev !== r0 && !c.miss.length; }, 20000);
    await sleep(1500); await A.ctx.close();
    await admin(async db => {
      const col = db.collection('kullanici_verileri'), docs = (await col.where('userId', '==', uid).get()).docs.filter(d => d.id !== uid);
      for (const d of docs.slice(2)) await d.ref.delete();
      await col.doc(uid).update({ st: new Date(Date.now() - 3600e3) });
    });
    const r1 = (await cloud(uid)).rev, D = await device('yeni bilgisayar', uid, false);
    check('kendiliğinden ezilmedi, durum kırmızı', await until(() => D.page.evaluate(() => /onarım: seçim koça bırakıldı/.test(slogText())), 25000) && (await cloud(uid)).rev === r1);
    await sleep(14000);                                                          // gözcünün çekimleri durumu bozmamalı
    await D.page.locator('.heal-more > summary').click();
    const btn = D.page.getByRole('button', { name: /Bu yedeğe dön|Go back/ }).first();
    check('kurtarma ekranında "Bu yedeğe dön" var', await btn.waitFor({ timeout: 10000 }).then(() => true, () => false));
    if (process.env.V1_SHOT) await D.page.screenshot({ path: process.env.V1_SHOT, fullPage: false });
    await btn.click();
    check('seçilen yedek buluta yazıldı, bulut bütün', await until(async () => { const c = await cloud(uid); return c.rev !== r1 && !c.miss.length; }, 15000));
    check('ekranda yedekteki veri, gösterge yeşil', await until(async () => (await D.note('a3')).startsWith('ilk') && await D.page.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 10000), 'a3=' + await D.note('a3'));
    if (process.env.V1_LOG) console.log((await D.log()).split('\n').slice(-30).join('\n'));
    await D.ctx.close();
  };
  const combine = async () => {
    console.log('\n== 6. kaydın çoğu eksik (telefon) → birleştirerek kurtar');
    const uid = 'v1off-f', A = await device('bilgisayar', uid, false);
    await until(() => A.page.evaluate(() => /Synced|Senkronize/.test(document.querySelector('.sync-txt b')?.innerText || '')), 20000);
    await seed(A);
    await until(async () => { const c = await cloud(uid); return c && c.n > 8 && !c.miss.length; }, 20000);
    await A.page.evaluate(u => cloudSnapshotDaily(FB(), u, window.__COACHOS_STORE.get()), uid);
    const r0 = (await cloud(uid)).rev;
    await A.edit("d.teams[0].athletes.forEach((a,k)=>{if(k>1&&k<6)a.note='sonra '+a.note.split('').reverse().join('');});" + setNote('a0', 'yn0').replace('const a=', 'const b=').replace(/a\.note/g, 'b.note') + setNote('a7', 'yn7'));
    await until(async () => { const c = await cloud(uid); return c.rev !== r0 && !c.miss.length; }, 20000);
    await sleep(1500); await A.ctx.close();
    const left = await admin(async db => {
      const col = db.collection('kullanici_verileri'), all = (await col.where('userId', '==', uid).get()).docs, ids = all.find(d => d.id === uid).data().ids;
      const mid = ids.slice(Math.round(ids.length * 0.28), Math.round(ids.length * 0.72));
      for (const h of mid) await col.doc(uid + '_' + h).delete();
      await col.doc(uid).update({ st: new Date(Date.now() - 3600e3) });
      return ids.filter(h => !mid.includes(h)).map(h => ({ h, c: all.find(d => d.id === uid + '_' + h).data().c }));
    });
    const c1 = await cloud(uid), D = await device('telefon', uid, true);
    check('kurtarma ekranı açıldı, buluta dokunulmadı', await until(() => D.page.locator('.heal-lock').count(), 25000) && (await cloud(uid)).rev === c1.rev, 'eksik=' + c1.miss.length + '/' + c1.n);
    const kept = () => admin(async db => {
      const u = db.collection('users').doc(uid), m = (await u.collection('rescue').get()).docs; if (!m.length) return false;
      const v = m[0].data(); let j = ''; for (let i = 0; i < v.n; i++) j += (await u.collection('rescue_parts').doc(m[0].id + '_' + i).get()).data().c;
      const by = new Map(JSON.parse(j).parts); return left.every(x => by.get(x.h) === x.c);
    });
    check('sağlam parçaların hepsi ayrı yerde', await kept(), left.length + ' parça');
    const st = await D.page.evaluate(() => ({ at: [[195, 30], [60, 825], [195, 420]].map(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.heal-lock')), inert: document.getElementById('root').inert, wide: document.documentElement.scrollWidth <= innerWidth }));
    check('arkadaki boş takıma dokunulamıyor, ekran taşmıyor', st.at.every(Boolean) && st.inert && st.wide, JSON.stringify(st));
    if (process.env.V1_SHOT6) { await sleep(400); await D.page.screenshot({ path: process.env.V1_SHOT6 }); }
    const btn = D.page.getByRole('button', { name: /Birleştirerek kurtar|Recover by combining/ });
    check('"Birleştirerek kurtar" var', await btn.count() === 1);
    if (await btn.count()) await btn.click();
    check('bulut yeniden bütün', await until(async () => { const c = await cloud(uid); return c.rev !== c1.rev && !c.miss.length; }, 15000));
    const seen = async () => (await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(k => D.note('a' + k)))).map(x => (x || '').split(' ')[0]).join(',');
    check('sağlam bölümler güncel, eksikler yedekten, ekran kapandı', await until(async () => await seen() === 'yn0,ilk,ilk,ilk,ilk,ilk,ilk,yn7' && !await D.page.locator('.heal-lock').count(), 8000), await seen());
    check('kopya yazdıktan sonra da duruyor', await kept());
    if (process.env.V1_LOG) console.log((await D.log()).split('\n').slice(-25).join('\n'));
    await D.ctx.close();
  };
  const gate = async () => {
    console.log('\n== 5. internet kilidi (telefon)');
    const uid = 'v1off-e', A = await device('telefon', uid, true);
    await until(() => A.page.evaluate(() => window.__COACHOS_STORE.get().teams.length > 0 && !!document.querySelector('.mnav,.mtopbar')), 20000);
    check('internet varken kilit yok', await A.page.locator('.net-lock').count() === 0);
    await seed(A); await sleep(1500);
    await A.ctx.setOffline(true); const t0 = Date.now();
    check('internet gidince ekran kilitlendi', await until(async () => await A.page.locator('.net-lock').count() === 1, 9000), ((Date.now() - t0) / 1000).toFixed(1) + ' sn');
    const st = await A.page.evaluate(() => { const at = [[195, 40], [60, 820], [195, 300]].map(([x, y]) => !!document.elementFromPoint(x, y)?.closest('.net-lock')); return { at, inert: document.getElementById('root').inert, btn: document.activeElement?.closest('.net-lock') != null }; });
    check('arkaya dokunulamıyor, klavyeyle de ulaşılamıyor', st.at.every(Boolean) && st.inert && st.btn, JSON.stringify(st));
    if (process.env.V1_SHOT5) { await sleep(500); await A.page.screenshot({ path: process.env.V1_SHOT5 }); }
    await A.page.getByRole('button', { name: /Yeniden dene|Try again/ }).click(); await sleep(400);
    check('internetsiz "Yeniden dene" kilidi açmıyor', await A.page.locator('.net-lock').count() === 1);
    await A.ctx.setOffline(false); const t1 = Date.now();
    check('internet gelince kilit kalktı', await until(async () => await A.page.locator('.net-lock').count() === 0, 9000), ((Date.now() - t1) / 1000).toFixed(1) + ' sn');
    check('ekrandaki iş duruyor, arka yeniden açık', await A.note('a3') != null && await A.page.evaluate(() => !document.getElementById('root').inert));
    await A.ctx.close();
  };
  try {
    const jobs = [];
    if (!ONLY || ONLY === '5') jobs.push(gate());
    if (!ONLY || ONLY === '4') jobs.push(choice());
    if (!ONLY || ONLY === '6') jobs.push(combine());
    if (!ONLY || ONLY === '3') jobs.push(lost());
    if (!ONLY || ONLY === '1') jobs.push(run('1. telefonun sayfası açık kalır', 'v1off-a', false));
    if (!ONLY || ONLY === '2') jobs.push(run('2. telefonun sayfası internetsizken kapanır', 'v1off-b', true));
    await Promise.all(jobs);
    check('sayfa hatası yok', errors.length === 0, errors.slice(0, 3).join(' | '));
  } catch (e) { check('beklenmeyen hata: ' + (e && e.message || e), false); }
  await browser.close(); closers.forEach(f => f()); web.close(); await env.cleanup();
  console.log('\n' + pass + ' geçti, ' + fail + ' kaldı');
  process.exit(fail ? 1 : 0);
})();
