#!/usr/bin/env node
/* ═══════════════════════════════════════════════════════════════════════════
   TELEFON DENETİMİ — gerçek uygulamayı telefon ve tablet boyutunda gezer

   dist/ altındaki GERÇEK siteyi Chromium'da dokunmatik telefon/tablet olarak açar (kütüphaneler ve sahte
   oturum tools/smoke-test.js'ten), dolu bir takım yükler ve her ekranı ölçer:
     taşma     sayfanın kendisi yana kayıyor (telefonda en rahatsız edici kusur)
     kesik     ekranın sağından taşan, kaydırılabilir bir kutunun içinde de olmayan içerik
     alan      yazı boyutu 16px'ten küçük giriş alanı (iPhone odaklanınca sayfayı yakınlaştırır)
     dokunma   32px'ten kısa düğme / sekme (parmakla isabet zor)
   Taşma, kesik içerik, küçük alan ya da sayfa hatası varsa kırmızı; küçük dokunma hedefleri yalnız raporlanır.

   Kullanım (önce `node build.js`):
     node tools/mobile-test.js                    bütün cihazlar, bütün ekranlar
       --device iphone|android|small|tablet       yalnız biri
       --only takvim,kadro                        yalnız adı geçen ekranlar
       --shots klasör                             ekran görüntüleri (tam sayfa)
       --verbose                                  bütün bulguları yaz
   Gerekenler smoke-test.js ile aynı (Playwright + Chromium, npm kayıt defteri).
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { ROUTES, FAKE_AUTH, libFile, playwright } = require('./smoke-test.js');
const { makeFixture } = require('./sync-fixture.js');

const argv = process.argv.slice(2);
const opt = n => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : null; };
const ROOT = path.join(__dirname, '..');
const DIST = path.resolve(opt('--dist') || path.join(ROOT, 'dist'));
const SHOTS = opt('--shots');
const ONLY = (opt('--only') || '').split(',').filter(Boolean);
const VERBOSE = argv.includes('--verbose');

const IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const AND = 'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const DEVICES = {
  iphone: { viewport: { width: 390, height: 844 }, userAgent: IOS },
  android: { viewport: { width: 412, height: 915 }, userAgent: AND },
  small: { viewport: { width: 360, height: 640 }, userAgent: AND },
  tablet: { viewport: { width: 820, height: 1180 }, userAgent: IOS.replace('iPhone; CPU iPhone OS', 'iPad; CPU OS') },
};

/* Örnek hesabın tarihleri bugüne kaydırılır ki takvim, yük ve wellness ekranları dolu olsun. */
function seed() {
  const d = makeFixture('small', 7);
  const days = Object.keys(d.teams[0].days).sort(), last = days[days.length - 1];
  const today = new Date(); today.setHours(12, 0, 0, 0);
  const shift = Math.round((today - new Date(last + 'T12:00:00')) / 864e5) + 5;
  const mv = s => { const x = new Date(s + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + shift); return x.toISOString().slice(0, 10); };
  return JSON.parse(JSON.stringify(d).replace(/20(?:25|26|27)-\d\d-\d\d/g, mv));
}

/* Sayfada çalışır: görünen ekranın kusurları. */
const AUDIT = () => {
  const W = document.documentElement.clientWidth, out = { overflow: 0, cut: [], inputs: [], taps: [] };
  const name = e => { const c = (typeof e.className === 'string' ? e.className : '').trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.'); const t = (e.innerText || e.value || e.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 24); return e.tagName.toLowerCase() + (c ? '.' + c : '') + (t ? ' "' + t + '"' : ''); };
  out.overflow = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - W;
  const visible = e => { const r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return null; const s = getComputedStyle(e); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) return null; return r; };
  /* Yatay kaydırılabilir (ya da kırpan süs) bir atanın içindeyse kesik sayılmaz. */
  const inScroller = e => { for (let p = e.parentElement; p && p !== document.body; p = p.parentElement) { const s = getComputedStyle(p); if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && p.scrollWidth > p.clientWidth + 1) return true; if (s.position === 'fixed' && p.classList.contains('sidebar')) return true; } return false; };
  const seen = new Set(), add = (arr, e, extra) => { const n = name(e) + (extra || ''); if (seen.has(n)) return; seen.add(n); arr.push(n); };
  document.querySelectorAll('body *').forEach(e => {
    if (e.closest('.sidebar') || e.closest('svg') && e.tagName.toLowerCase() !== 'svg') return;
    const r = visible(e); if (!r) return;
    if (r.right > W + 1.5 && r.left < W && !inScroller(e)) {
      const p = e.parentElement, pr = p && p.getBoundingClientRect();
      if (!pr || pr.right <= W + 1.5) add(out.cut, e, ' +' + Math.round(r.right - W) + 'px');
    }
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/^(checkbox|radio|range|color|file|hidden|button)$/.test(e.type)) {
      const f = parseFloat(getComputedStyle(e).fontSize); if (f < 16) add(out.inputs, e, ' ' + f + 'px');
    }
    if ((e.tagName === 'BUTTON' || e.getAttribute('role') === 'button' || e.getAttribute('role') === 'tab') && r.height < 32) add(out.taps, e, ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
  });
  return out;
};

async function run(devName, browser, origin, body, SEED) {
  const dev = DEVICES[devName];
  const ctx = await browser.newContext({ ...dev, isMobile: true, hasTouch: true, deviceScaleFactor: 1, serviceWorkers: 'block', locale: 'tr-TR' });
  await ctx.addInitScript(() => { try { localStorage.setItem('coachos_lang', 'tr'); } catch (e) {} });
  const page = await ctx.newPage();
  const rows = []; let cur = 'açılış'; const errs = {};
  page.on('pageerror', e => { (errs[cur] = errs[cur] || []).push(e.message.slice(0, 160)); });
  page.on('dialog', d => d.dismiss().catch(() => {}));
  await page.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(origin)) return route.continue();
    for (const [re, key] of ROUTES) if (re.test(url)) return route.fulfill({ status: 200, contentType: 'text/javascript', headers: { 'access-control-allow-origin': '*' }, body: body(key) });
    return route.abort();
  });
  await page.goto(origin + '/index.html', { waitUntil: 'load' });
  await page.waitForSelector('.nav-item', { state: 'attached', timeout: 45000 });
  await page.evaluate(d => { window.__COACHOS_STORE.set(() => migrate(d)); }, SEED);
  await page.waitForTimeout(400);

  const measure = async label => {
    cur = label;
    await page.waitForTimeout(750);
    const a = await page.evaluate(AUDIT);
    if (SHOTS) { fs.mkdirSync(path.join(SHOTS, devName), { recursive: true }); await page.screenshot({ path: path.join(SHOTS, devName, label.replace(/[^\p{L}\p{N}]+/gu, '-') + '.png'), fullPage: true }).catch(() => {}); }
    rows.push({ label, ...a, errors: errs[label] || [] });
  };
  const want = l => !ONLY.length || ONLY.some(o => l.toLocaleLowerCase('tr').includes(o.toLocaleLowerCase('tr')));
  const go = i => page.evaluate(i => { document.querySelectorAll('.nav-item')[i].click(); scrollTo(0, 0); }, i);
  const navs = await page.$$eval('.nav-item .ni-lbl', els => els.map(e => e.textContent.trim()));
  for (let i = 0; i < navs.length; i++) {
    if (!want(navs[i])) continue;
    cur = navs[i]; await go(i); await measure(navs[i]);
    await (SUB[navs[i]] || (async () => {}))(page, measure, () => go(i));
  }
  await ctx.close();
  return rows;
}

/* Sekmenin içindeki ekranlar: alt sekmeler, ayrıntılar, pencereler. */
const click = async (page, sel) => { const ok = await page.evaluate(s => { const e = document.querySelector(s); if (!e) return false; e.click(); return true; }, sel); await page.waitForTimeout(250); return ok; };
const SUB = {};

module.exports = { DEVICES, AUDIT, seed, SUB, click };
if (require.main === module) (async () => {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error(DIST + '/index.html yok: önce `node build.js`');
  const { chromium } = playwright();
  const cache = {}, body = key => cache[key] || (cache[key] = Buffer.concat([fs.readFileSync(libFile(key)), Buffer.from(key === 'fbauth' ? FAKE_AUTH : '')]));
  const files = {};
  const srv = http.createServer((q, r) => {
    let u = decodeURIComponent(q.url.split('?')[0]); if (u === '/') u = '/index.html';
    const f = path.join(DIST, u);
    if (!f.startsWith(DIST) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
    r.setHeader('content-type', { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' }[path.extname(f)] || 'application/octet-stream');
    r.end(files[f] || (files[f] = fs.readFileSync(f)));
  });
  await new Promise(r => srv.listen(0, r));
  const origin = 'http://localhost:' + srv.address().port;
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  const SEED = seed();
  const names = opt('--device') ? opt('--device').split(',') : Object.keys(DEVICES);
  let bad = 0;
  const all = await Promise.all(names.map(n => run(n, browser, origin, body, SEED).then(rows => [n, rows])));
  for (const [n, rows] of all) {
    console.log('\n══ ' + n + ' (' + DEVICES[n].viewport.width + 'px)');
    for (const r of rows) {
      const fails = [r.overflow > 1 && 'taşma ' + r.overflow + 'px', r.cut.length && 'kesik ' + r.cut.length, r.inputs.length && 'küçük alan ' + r.inputs.length, r.errors.length && 'HATA ' + r.errors.length].filter(Boolean);
      if (fails.length) bad++;
      console.log((fails.length ? '  FAIL ' : '  ok   ') + r.label + (fails.length ? ' — ' + fails.join(' · ') : '') + (r.taps.length ? '  [küçük düğme ' + r.taps.length + ']' : ''));
      const lim = VERBOSE ? 99 : 4;
      if (fails.length) [...r.errors.map(x => 'hata ' + x), ...r.cut.slice(0, lim).map(x => 'kesik ' + x), ...r.inputs.slice(0, lim).map(x => 'alan ' + x)].forEach(x => console.log('         ' + x));
      if (VERBOSE) r.taps.forEach(x => console.log('         düğme ' + x));
    }
  }
  await browser.close(); srv.close();
  console.log(bad ? '\n' + bad + ' ekranda kusur var' : '\nBütün ekranlar temiz');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
