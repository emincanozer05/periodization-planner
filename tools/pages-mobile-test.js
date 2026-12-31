#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════════
   AYRI SAYFALARIN TELEFON DENETİMİ — sporcunun ve ekibin telefonda açtığı sayfalar

   rpe, wellness, lift, alerts ve weightroom sayfalarını dört cihaz boyunda gezer, her ekranı
   mobile-test.js ile aynı ölçülerle denetler (taşma, kesik içerik, 16px'ten küçük giriş alanı, sayfa hatası).

   Veri uydurulmuyor: önce uygulama dolu bir takımla açılır, linkleri uygulamanın KENDİ yayın işlevleri
   (publishCheckinLink, publishStaffLink, publishAlertRoster, publishLiftPlans, publishWeightRoom) bellekteki
   sahte bir Firestore'a yazar; sayfalar aynı belgeleri okur. Ağa hiçbir istek çıkmaz.

   Kullanım (önce `node build.js`):
     node tools/pages-mobile-test.js [--device iphone,small] [--only rpe,lift] [--shots klasör] [--verbose]
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { ROUTES, FAKE_AUTH, libFile, playwright } = require('./smoke-test.js');
const { DEVICES, AUDIT, seed } = require('./mobile-test.js');

const argv = process.argv.slice(2);
const opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const DIST = path.join(__dirname, '..', 'dist');
const SHOTS = opt('--shots'), ONLY = (opt('--only') || '').split(',').filter(Boolean), VERBOSE = argv.includes('--verbose');
const TOKEN = 'telefonTaramaLinki0001';

/* Sayfaların kullandığı kadar Firestore: belge oku/yaz/dinle, eşitlik ve "in" süzmesi. */
const FAKE_FS = `
;(function(){var S=window.__DOCS=window.__DOCS||{},subs=[];
var clone=function(o){return JSON.parse(JSON.stringify(o===undefined?null:o));};
var fire=function(){subs.slice().forEach(function(f){f();});};
var snapD=function(p){var v=S[p];return{id:p.split('/').pop(),exists:!!v,ref:doc(p),metadata:{fromCache:false,hasPendingWrites:false},data:function(){return v?clone(v):undefined;},get:function(k){return v&&v[k];}};};
var listen=function(get){return function(){var a=[].slice.call(arguments);if(typeof a[0]!=='function')a.shift();var cb=typeof a[0]==='function'?a[0]:a[0].next;var f=function(){cb(get());};subs.push(f);setTimeout(f,30);return function(){subs=subs.filter(function(x){return x!==f;});};};};
function doc(p){return{id:p.split('/').pop(),path:p,get:function(){return Promise.resolve(snapD(p));},
  set:function(v,o){S[p]=o&&o.merge?Object.assign({},S[p],clone(v)):clone(v);fire();return Promise.resolve();},
  update:function(v){S[p]=Object.assign({},S[p],clone(v));fire();return Promise.resolve();},
  delete:function(){delete S[p];fire();return Promise.resolve();},onSnapshot:listen(function(){return snapD(p);}),
  collection:function(c){return query(p+'/'+c,[]);}};}
function query(c,w){var run=function(){var d=Object.keys(S).filter(function(p){return p.indexOf(c+'/')===0&&p.slice(c.length+1).indexOf('/')<0&&w.every(function(x){var v=S[p][x[0]];return x[1]==='=='?v===x[2]:x[1]==='in'?x[2].indexOf(v)>=0:x[1]==='>='?v>=x[2]:x[1]==='<='?v<=x[2]:true;});}).map(snapD);
    return{docs:d,size:d.length,empty:!d.length,metadata:{fromCache:false,hasPendingWrites:false},forEach:function(f){d.forEach(f);},docChanges:function(){return d.map(function(x){return{type:'added',doc:x};});}};};
  return{doc:function(id){return doc(c+'/'+(id||'o'+Math.random().toString(36).slice(2)));},add:function(v){var r=doc(c+'/o'+Math.random().toString(36).slice(2));return r.set(v).then(function(){return r;});},
    where:function(f,o,v){return query(c,w.concat([[f,o,v]]));},orderBy:function(){return this;},limit:function(){return this;},startAfter:function(){return this;},
    get:function(){return Promise.resolve(run());},onSnapshot:listen(run)};}
var F=firebase.firestore.Firestore.prototype;
F.settings=function(){};F.collection=function(c){return query(c,[]);};F.doc=doc;F.enablePersistence=function(){return Promise.resolve();};
F.batch=function(){var q=[];return{set:function(r,v,o){q.push(function(){return r.set(v,o);});},update:function(r,v){q.push(function(){return r.update(v);});},delete:function(r){q.push(function(){return r.delete();});},commit:function(){return Promise.all(q.map(function(f){return f();}));}};};
})();`;
/* Sayfalar anonim giriş yapıyor. */
const FAKE_ANON = FAKE_AUTH + `
;(function(){var A=firebase.auth.Auth.prototype;A.signInAnonymously=function(){return Promise.resolve({user:this.currentUser});};A.setPersistence=function(){return Promise.resolve();};})();`;

const cache = {};
const body = key => cache[key] || (cache[key] = Buffer.concat([fs.readFileSync(libFile(key)), Buffer.from(key === 'fbauth' ? FAKE_ANON : key === 'fbfs' ? FAKE_FS : '')]));

async function newPage(browser, origin, dev, docs, errs) {
  const ctx = await browser.newContext({ ...DEVICES[dev], isMobile: true, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block', locale: 'tr-TR' });
  await ctx.addInitScript(d => { window.__DOCS = d; try { localStorage.setItem('coachos_lang', 'tr'); } catch (e) {} }, docs);
  const page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message.slice(0, 160)));
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(origin)) return route.continue();
    for (const [re, key] of ROUTES) if (re.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: body(key) });
    return route.abort();
  });
  return page;
}

/* Uygulamayı açıp linkleri kendi işlevlerine yazdırır; belgeleri döndürür. */
async function publish(browser, origin) {
  const page = await newPage(browser, origin, 'iphone', {}, []);
  await page.goto(origin + '/index.html', { waitUntil: 'load' });
  await page.waitForSelector('.nav-item', { state: 'attached', timeout: 45000 });
  await page.evaluate(d => { window.__COACHOS_STORE.set(() => migrate(d)); }, seed());
  await page.waitForTimeout(400);
  const docs = await page.evaluate(async TOKEN => {
    const data = window.__COACHOS_STORE.get(), team = data.teams.find(t => t.id === data.activeTeamId) || data.teams[0], uid = 'smoke-user';
    const staff = (team.staff || [])[0] || { id: 's1', name: 'Antrenör', role: 'head' };
    await publishCheckinLink(uid, team, TOKEN);
    await publishAlertRoster(uid, team);
    await publishStaffLink(uid, team, staff, TOKEN);
    const days = []; for (let i = -7; i <= 7; i++) days.push(fmt(addD(today, i)));
    await publishLiftPlans(uid, team, TOKEN, { force: true, dates: days });
    await publishWeightRoom(uid, team, TOKEN, { force: true, dates: days });
    return window.__DOCS;
  }, TOKEN);
  await page.context().close();
  return docs;
}

/* Hazır takımda bugün program yoksa en yakın günün programı bugüne taşınır; ekip sayfasının okuduğu uyarı ve
   yük kayıtları (bunları sunucu yazar) eklenir. */
function fill(docs) {
  const d = new Date(), day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
  const wr = docs[Object.keys(docs).find(k => k.includes('__wr_'))];
  if (!wr) throw new Error('hazır takımda ağırlık salonu programı yok');
  docs['lift_plans/' + TOKEN + '__wr_' + day] = { ...wr, date: day };
  const link = docs['checkin_links/' + TOKEN], base = { coachUid: link.coachUid, teamId: link.teamId, date: day };
  link.athletes.forEach((a, i) => {
    const ex = (wr.items.find(x => x.id === a.id) || wr.items[0]).ex;
    docs['lift_plans/' + TOKEN + '_' + a.id + '_' + day] = { ...base, token: TOKEN, athleteId: a.id, title: wr.title, items: ex, rev: 'r1' };
    const at = d.toISOString(), who = { ...base, athleteId: a.id, athleteName: a.name, createdAt: at, updatedAt: at, submittedAt: at };
    if (i < 8) docs['wellness_alerts/w' + i] = { ...who, overall: 1.5 + i * .4, scores: { sleep: 1 + i % 5, mentalFatigue: 2, physicalFatigue: 3, RHR: 58 }, painHigh: i ? [] : ['Sağ diz (ön)', 'Bel'], painModerate: i === 1 ? ['Sol ayak bileği'] : [], reasons: i < 2 ? ['low_score', 'pain'] : [], notificationStatus: 'sent', recipients: [{ name: 'Antrenör 0', status: 'sent' }] };
    if (i < 9) docs['rpe_reports/r' + i] = { ...who, maxRpe: 4 + i % 6, totalLoad: 300 + i * 95, sessions: [{ id: 'tp', rpe: 4 + i % 6, duration: 90, load: 360 }, { id: 'sc', rpe: 5, duration: 45, load: 225 }], journal: { good: 'Savunmada iyi konuştum.', hard: 'İkinci çeyrekte yoruldum.', next: 'Şut ritmi.' } };
  });
  return docs;
}
const tap = async (page, sel, i = 0) => { await page.locator(sel).nth(i).tap({ timeout: 6000 }); await page.waitForTimeout(350); };
const PAGES = {
  /* İki form da checkin.html: rpe.html ve wellness.html oraya yönlendirir. */
  rpe: async (page, m) => {
    await m('açılış');
    await page.locator('select').first().selectOption({ index: 1 }); await m('sporcu seçili');
    await tap(page, '.scale button, .opts.rpe button, .blk .opts button', 6); await m('zorluk seçili');
  },
  wellness: async (page, m) => {
    await m('açılış');
    await page.locator('select').first().selectOption({ index: 1 }); await m('sporcu seçili');
  },
  lift: async (page, m) => {
    await m('açılış');
    await page.locator('select').first().selectOption({ index: 1 }); await m('program');
  },
  alerts: async (page, m) => {
    await m('zindelik');
    await tap(page, '.fill .hd'); await m('kim doldurdu');
    await tap(page, '.jr-go'); await m('günlük');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find(b => /RPE/.test(b.textContent)).click()); await m('RPE');
  },
  weightroom: async (page, m) => {
    await m('kadro');
    await tap(page, 'button.ath'); await m('sporcu');
    await tap(page, 'button.ph'); await m('faz');
    await tap(page, '.set input'); await m('sayı tuşları');
  },
};

module.exports = { newPage, publish, fill, PAGES, TOKEN };
if (require.main === module) (async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/index.html yok: önce `node build.js`');
  const { chromium } = playwright();
  const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
  const srv = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
    const f = path.join(DIST, u);
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', TYPES[path.extname(f)] || 'application/octet-stream'); fs.createReadStream(f).pipe(r);
  });
  await new Promise(r => srv.listen(0, r));
  const origin = 'http://localhost:' + srv.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const docs = fill(await publish(browser, origin));
  if (opt('--dump')) fs.writeFileSync(opt('--dump'), JSON.stringify(docs));
  const devs = opt('--device') ? opt('--device').split(',') : Object.keys(DEVICES);
  const pages = Object.keys(PAGES).filter(p => !ONLY.length || ONLY.includes(p));
  const out = {}; let bad = 0;
  /* Cihazlar aynı anda gezilir: birbirinden bağımsız oturumlar. */
  await Promise.all(devs.map(async dev => {
    out[dev] = [];
    for (const p of pages) {
      const errs = [], page = await newPage(browser, origin, dev, docs, errs);
      const m = async label => {
        await page.waitForTimeout(900);
        const a = await page.evaluate(AUDIT);
        if (SHOTS) { fs.mkdirSync(path.join(SHOTS, dev), { recursive: true }); await page.screenshot({ path: path.join(SHOTS, dev, (p + '-' + label).replace(/[^\p{L}\p{N}]+/gu, '-') + '.png'), fullPage: true }); }
        out[dev].push({ label: p + ' › ' + label, ...a, errors: errs.splice(0) });
      };
      await page.goto(origin + '/' + p + '.html#k=' + TOKEN, { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      try { await PAGES[p](page, m); } catch (e) { out[dev].push({ label: p + ' › YARIDA KALDI: ' + e.message.split('\n')[0].slice(0, 140), overflow: 0, cut: [], inputs: [], taps: [], errors: ['akış tamamlanamadı'] }); if (SHOTS) await page.screenshot({ path: path.join(SHOTS, dev, p + '-hata.png') }).catch(() => {}); }
      await page.context().close();
    }
  }));
  for (const dev of devs) {
    console.log('\n══ ' + dev + ' (' + DEVICES[dev].viewport.width + 'px)');
    for (const r of out[dev]) {
      const k = r.overflow > 1 || r.cut.length || r.inputs.length || r.errors.length; if (k) bad++;
      console.log('  ' + (k ? 'KUSUR' : 'ok   ') + ' ' + r.label + (r.taps.length ? '  [küçük düğme ' + r.taps.length + ']' : ''));
      if (r.overflow > 1) console.log('        taşma +' + r.overflow + 'px');
      for (const [n, l] of [['kesik', r.cut], ['alan', r.inputs], ['hata', r.errors], ...(VERBOSE ? [['düğme', r.taps]] : [])]) l.slice(0, 12).forEach(x => console.log('        ' + n.padEnd(6) + ' ' + x));
    }
  }
  console.log('\n' + (bad ? bad + ' ekranda kusur' : 'Bütün ekranlar temiz'));
  await browser.close(); srv.close();
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
