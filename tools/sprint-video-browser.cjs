// The full video analysis in a real browser: list, MediaPipe stand-in, check, corrections, result,
// saving, opening again and deleting. Setup as in docs/sprint.md (SPRINT_TEST_DIR, NODE_PATH).
// SPRINT_WIDTH picks the screen: 390 phone, 820 tablet, 1360 desktop. SPRINT_SCREENSHOTS=1 saves pictures.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { readPart } = require('../assemble');
const babel = require('@babel/standalone');
const fixture = require('./sprint-pose-fixture.cjs');
const dir = process.env.SPRINT_TEST_DIR, width = Number(process.env.SPRINT_WIDTH || 390);
const video = path.join(dir, 'video-' + width + '.mp4'), wrong = path.join(dir, 'wrong-' + width + '.mp4');
const ffmpeg = (...args) => execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-y', ...args], { windowsHide: true });
// Every frame shows its own number as a grey level in the corner, on a textured background.
ffmpeg('-f', 'lavfi', '-i', 'testsrc2=size=640x360:rate=240', '-vf',
  "loop=loop=239:size=1:start=0,setpts=N/240/TB,drawbox=w=40:h=40:color=black:t=fill,geq=lum='if(lt(X,40)*lt(Y,40),16+mod(N,200),lum(X,Y))':cb='if(lt(X,40)*lt(Y,40),128,cb(X,Y))':cr='if(lt(X,40)*lt(Y,40),128,cr(X,Y))'",
  '-frames:v', '240', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '10', '-pix_fmt', 'yuv420p', '-g', '60', '-bf', '2', video);
ffmpeg('-i', video, '-frames:v', '60', '-c:v', 'libx264', '-preset', 'ultrafast', wrong);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: ['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width, height: width < 700 ? 844 : 900 }, deviceScaleFactor: process.env.SPRINT_SCREENSHOTS ? 2 : 1, hasTouch: width < 1000 });
    const errors = [], dialogs = [];
    let answer = true;
    page.on('pageerror', (e) => (errors.push(e.message), console.error(e.message)));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
    page.on('dialog', (d) => (dialogs.push(d.message()), answer ? d.accept() : d.dismiss()));
    page.setDefaultTimeout(8000);
    await page.route('**/*', (route) => {
      const u = new URL(route.request().url()), headers = { 'Access-Control-Allow-Origin': '*' };
      const js = (body) => route.fulfill({ contentType: 'text/javascript', body, headers });
      if (u.href === 'http://localhost/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><meta name="viewport" content="width=device-width"><body style="margin:0"><div id="app"></div>' });
      if (u.pathname === '/sprint-frames.js') return js(fs.readFileSync('sprint-frames.js', 'utf8'));
      if (/^\/fonts\/[\w.-]+$/.test(u.pathname)) return route.fulfill({ path: '.' + u.pathname });
      if (u.pathname.endsWith('vision_bundle.mjs')) return js(fixture);
      if (u.pathname.endsWith('mp4box.all.js')) return route.fulfill({ path: require.resolve('mp4box').replace(/\.cjs$/, '.js'), headers });
      errors.push('unexpected request ' + u.href);
      return route.abort();
    });
    const code = babel.transform([
      'const {useState,useRef,useEffect,useMemo,useCallback,useLayoutEffect}=React;',
      'const fmt=()=>"2026-01-01",fd=x=>x.split("-").reverse().join("."),makeTest=()=>({id:crypto.randomUUID(),fms:{deepSquat:""}}),parseD=x=>new Date(x);',
      'const FB=()=>null,uid=()=>crypto.randomUUID(),wvDay=()=>null,athPainReports=()=>[],athPainNote=()=>null;',
      ...require('../src/manifest.json').filter((p) => p.startsWith('app/409-sprint')).map(readPart),
      `function Root(){
         const [a,set]=useState(()=>JSON.parse(sessionStorage.ath||'null')||{id:"a",name:"Test Sporcusu",videoConsent:"yes",
           tests:[{id:"keep",date:"2026-01-01",battery:["cmj"],cmj:42},{id:"old",date:"2025-10-01",battery:[],fms:{deepSquat:""},
             sprintAccel:{v:1,trials:{2:{fps:240,foot:0,legCm:90,gates:[],marks:[0,1,2,3,4,5,6,7,8],steps:[0,1,2,3].map(()=>({contact:100,flight:100,hz:4})),mean:{contact:100,flight:100,hz:4}}}}}]});
         window.ath=a; sessionStorage.ath=JSON.stringify(a);
         return <SprintWorkspace ath={a} updAth={(id,f)=>set(x=>({...x,...f(x)}))}/>;
       }
       ReactDOM.createRoot(document.getElementById("app")).render(<Root/>);`,
    ].join('\n'), { presets: ['react'] }).code;
    const css = require('../src/manifest.json').filter((p) => p.endsWith('.css')).map(readPart).join('\n');
    // `version` is the one of the calculation, a later one is what a coming release would have.
    const release = /const version = (\d+);/, today = Number(code.match(release)[1]);
    assert.equal(code.split(release).length, 3);
    const load = async (version = today) => {
      await page.goto('http://localhost/');
      for (const name of ['react', 'react-dom'])
        await page.addScriptTag({ path: path.join(path.dirname(require.resolve(name)), 'umd', name + '.production.min.js') });
      await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: code.replace(release, 'const version = ' + version + ';') });
    };
    await load();
    const button = (name) => page.getByRole('button', { name, exact: true });
    const shot = async (name) => process.env.SPRINT_SCREENSHOTS && page.screenshot({ path: path.join(dir, name + '-' + width + '.png'), fullPage: true });
    const fits = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), where + ' must not scroll sideways');
    const canvas = page.locator('canvas');
    const at = (i) => page.waitForFunction((n) => document.querySelector('canvas')?.dataset.frame === String(n), i);
    // The number in the picture itself, so the decoded frame is checked and not only its label.
    const painted = () => canvas.evaluate((c) => c.getContext('2d').getImageData(c.width * 0.02, c.height * 0.03, 1, 1).data[0]);
    const grey = (i) => Math.round(((i % 200) * 255) / 219);
    const seek = async (i) => {
      await page.getByLabel('Kare seç').evaluate((el, n) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, n);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, i);
      await at(i);
    };

    // Plays from the current frame on and notes every picture with its time.
    const roll = () => page.evaluate(async () => {
      const c = document.querySelector('canvas'), seen = [];
      [...document.querySelectorAll('button')].find((b) => b.textContent === 'Oynat').click();
      await new Promise((done) => {
        const t0 = performance.now();
        const look = () => {
          const f = Number(c.dataset.frame);
          if (seen.at(-1)?.f !== f) seen.push({ f, t: performance.now(), g: c.getContext('2d').getImageData(c.width * 0.02, c.height * 0.03, 1, 1).data[0] });
          if (f >= 110 || performance.now() - t0 > 5000) return done();
          requestAnimationFrame(look);
        };
        look();
      });
      [...document.querySelectorAll('button')].find((b) => b.textContent === 'Duraklat')?.click();
      return seen;
    });
    const paceOf = (run) => (1000 * (run.at(-1).f - run[0].f)) / 240 / (run.at(-1).t - run[0].t);

    // 1.1 Only the list: name, date, delete.
    const cards = page.locator('.sv-list li');
    assert.equal(await cards.count(), 1);
    assert.equal(await page.locator('canvas, table, video').count(), 0);
    assert.match(await cards.first().innerText(), /İlk dört adım · 2\. deneme\s+01\.10\.2025\s+Sil/);

    // 1.2 Upload, analyse, and the check comes before any result.
    await button('Yeni analiz').click();
    await page.getByLabel('Analiz adı').fill('Maç öncesi sprint');
    await page.getByLabel('Sprint fazı').selectOption('max');
    await page.getByLabel('Sprint videosu').setInputFiles(video);
    await at(0);
    await shot('1-setup');
    await fits('setup');
    // It opens at the speed of the file. A capture rate four times as high, as in slow motion, is for the
    // measurements and must not make the picture run faster.
    const pressed = (name) => button(name).getAttribute('aria-pressed');
    assert.equal(await pressed('1x'), 'true', 'opens at the speed of the file');
    await page.getByLabel('Çekim hızı (fps)').fill('960');
    await button('0.25x').click();
    const slow = paceOf((await roll()).filter((x) => x.f > 0));
    assert.ok(slow < 0.32 && slow > 0.15, 'slow motion at 0.25x ran at ' + slow.toFixed(2));
    await button('1x').click();
    await page.getByLabel('Çekim hızı (fps)').fill('');
    await seek(0);
    await button('Analiz Et').click();
    await page.getByRole('heading', { name: 'Ölçüm kontrolü' }).waitFor({ timeout: 30000 });
    assert.equal(await page.getByRole('table', { name: 'Spatiotemporal sprint parametreleri' }).count(), 0, 'no result before the check');
    await at(30);
    const land = (side, i, kind = 'basış') => button(side + ' ' + kind + ' · kare ' + (i + 1));
    for (const [side, on, off] of [['Sol', 30, 62], ['Sağ', 80, 112], ['Sol', 130, 162], ['Sağ', 180, 212]]) {
      assert.equal(await land(side, on).count(), 1, side + ' ' + on);
      assert.equal(await land(side, off, 'kalkış').count(), 1, side + ' ' + off);
    }
    await shot('2-review');
    await fits('review');
    // Only the chosen angles are drawn and listed.
    const rows = () => page.locator('.sv-now tbody th').allInnerTexts();
    const angle = (name) => page.getByRole('group', { name: 'Gösterilen açılar' }).getByRole('button', { name, exact: true });
    assert.deepEqual(await rows(), ['Diz', 'Kalça', 'Gövde eğimi']);
    const print = () => canvas.evaluate((c) => c.toDataURL());
    const three = await print();
    await angle('Kalça').click();
    await angle('Gövde eğimi').click();
    assert.deepEqual(await rows(), ['Diz']);
    const one = await print();
    await shot('2-one-angle');
    await angle('Diz').click();
    await page.getByText('görmek istediğin açıları seç', { exact: false }).waitFor();
    const none = await print();
    assert.ok(three !== one && one !== none && none !== three, 'the picture follows the choice');
    await angle('Tümü').click();
    assert.equal((await rows()).length, 7);
    const now = (name) => page.locator('.sv-now tr').filter({ has: page.getByRole('rowheader', { name, exact: true }) }).locator('td').allInnerTexts();
    // Frame 30, left: hip 120/205, knee 102/245, ankle 102/315. Thigh 24,2° from the vertical, shank upright.
    const thigh = (Math.atan(18 / 40) * 180) / Math.PI;
    const tr = (v) => v.toFixed(1).replace('.', ',') + '°';
    assert.equal((await now('Diz'))[0], tr(180 - thigh));
    assert.equal((await now('Tibia eğimi'))[0], tr(0).replace('-', ''));
    assert.equal((await now('Gövde eğimi')).length, 1);
    // Frame steps and the picture belong together.
    assert.ok(Math.abs((await painted()) - grey(30)) <= 3, 'picture 30');
    await button('Sonraki kare').click();
    await at(31);
    assert.ok(Math.abs((await painted()) - grey(31)) <= 3, 'picture 31');
    await button('Önceki kare').click();
    await button('Önceki kare').click();
    await at(29);
    assert.ok(Math.abs((await painted()) - grey(29)) <= 3, 'picture 29');
    // Points and angles can be switched off: the plain picture is left.
    const ink = () => canvas.evaluate((c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h; });
    const full = await ink();
    await button('Açılar').click();
    const bones = await ink();
    await button('Anatomik noktalar').click();
    const bare = await ink();
    assert.ok(full !== bones && bones !== bare, 'overlays are independent');
    await button('Açılar').click();
    await button('Anatomik noktalar').click();
    assert.equal(await ink(), full);

    // Playback: speed and the frame on the picture stay together at every moment.
    for (const speed of [0.25, 0.5, 1]) {
      await seek(20);
      await button(speed + 'x').click();
      const run = await roll();
      const moving = run.filter((x) => x.f > 20);
      assert.ok(moving.length > 8 && moving.every((x, i) => !i || x.f > moving[i - 1].f), 'frames in order at ' + speed);
      assert.ok(moving.every((x) => Math.abs(x.g - grey(x.f)) <= 3), 'overlay and picture drifted at ' + speed);
      const pace = paceOf(moving);
      // A software decoder may be slower than real time, never faster.
      assert.ok(pace < speed * 1.25 && pace > speed * (speed === 1 ? 0.2 : 0.6), speed + 'x ran at ' + pace.toFixed(2));
    }

    // A wrong joint is moved, only its own angles follow.
    await land('Sol', 30).click();
    await at(30);
    const before = { knee: await now('Diz'), trunk: await now('Gövde eğimi') };
    await button('Nokta düzelt').click();
    const spot = async (x, y) => {
      const r = await canvas.boundingBox();
      const view = await page.evaluate(() => {
        const p = Array.from({ length: 33 }, () => [0, 0, 0]);
        for (let k = 0; k < 2; k++) {
          const X = 120, ground = k ? [[0, 15], [80, 112], [180, 212]] : [[0, 5], [30, 62], [130, 162], [230, 262]];
          const dy = Math.min(...ground.map(([a, b]) => Math.max(a - 30, 30 - b + 1, 0))), y = 330 - Math.min(65, dy * 4), dx = X + (k ? 18 : -18);
          Object.assign(p, { [11 + k]: [X + k * 6, 125, 1], [13 + k]: [X + k * 6 + 12, 150, 1], [15 + k]: [X + k * 6 + 34, 146, 1], [23 + k]: [X + k * 6, 205, 1],
            [25 + k]: [dx, 245, 1], [27 + k]: [dx, y - 15, 1], [29 + k]: [dx - 12, y - 2, 1], [31 + k]: [dx + 14, y, 1] });
        }
        return SprintGeometry.around({ p }, 640, 360);
      });
      return [r.x + ((x - view.x) / view.w) * r.width, r.y + ((y - view.y) / view.h) * r.height];
    };
    await canvas.scrollIntoViewIfNeeded();
    const [kx, ky] = await spot(102, 245), [tx] = await spot(132, 245);
    await page.mouse.move(kx, ky);
    await page.mouse.down();
    await page.mouse.move((kx + tx) / 2, ky, { steps: 3 });
    await page.mouse.move(tx, ky, { steps: 3 });
    await page.mouse.up();
    await page.getByText('Sol diz seçili', { exact: false }).waitFor();
    await shot('3-joint');
    // Knee now 132/245: thigh 16,7° forward, shank atan(30/70) forward.
    const knee = 180 - ((Math.atan(12 / 40) + Math.atan(30 / 70)) * 180) / Math.PI;
    const value = async (name, i = 0) => parseFloat((await now(name))[i].replace(',', '.'));
    assert.ok(Math.abs((await value('Diz')) - knee) < 1.2, 'knee ' + (await value('Diz')) + ' ~ ' + knee);
    assert.ok(Math.abs((await value('Tibia eğimi')) - (Math.atan(30 / 70) * 180) / Math.PI) < 1);
    assert.equal((await now('Diz'))[1], before.knee[1]);
    assert.deepEqual(await now('Gövde eğimi'), before.trunk);
    // Not visible: the joint is taken away and nothing takes its place.
    await button('Sol diz görünmüyor, kaldır').click();
    assert.equal((await now('Diz'))[0], '—');
    await page.getByText('Tespit edilemedi: Sol diz').waitFor();
    await button('Geri al').click();
    assert.ok(Math.abs((await value('Diz')) - knee) < 1.2);
    await button('Nokta düzeltmeyi bitir').click();

    // Contacts: move, add, delete.
    await land('Sol', 62, 'kalkış').click();
    await at(62);
    for (let i = 63; i <= 66; i++) { await button('Sonraki kare').click(); await at(i); }
    await button('Ekrandaki kareye taşı').click();
    await land('Sol', 66, 'kalkış').waitFor();
    // A typed frame number opens that frame.
    const number = page.getByLabel('Kare numarası');
    await number.fill('233');
    await number.press('Enter');
    await at(232);
    await button('+ Sağ basış').click();
    await land('Sağ', 232).waitFor();
    // The toe-off of the new step comes next. One that belongs to another step is refused.
    await page.getByText('Sağ kalkış', { exact: true }).waitFor();
    await seek(100);
    await button('Ekrandaki kareyi işaretle').click();
    await page.getByText('Kalkış, aynı basıştan sonra', { exact: false }).waitFor();
    await seek(238);
    await button('Ekrandaki kareyi işaretle').click();
    await land('Sağ', 238, 'kalkış').waitFor();
    await button('Sol ayağa çevir').click();
    await land('Sol', 238, 'kalkış').waitFor();
    await button('Yalnız kalkışı sil').click();
    assert.equal(await land('Sol', 238, 'kalkış').count(), 0);
    await land('Sol', 232).waitFor();
    await button('6. adımı sil').click();
    assert.equal(await land('Sol', 232).count(), 0);
    // Any step goes as a whole, the frequency follows at once and everything can be undone.
    const sum = () => page.getByRole('status', { name: 'Adım özeti' }).innerText();
    assert.equal(await sum(), '5 adım · 4,80 adım/s');
    await button('2. adımı sil').click();
    assert.equal(await land('Sağ', 80).count() + (await land('Sağ', 112, 'kalkış').count()), 0);
    assert.match(await sum(), /^4 adım/);
    await page.getByText('eksik adım').waitFor();
    await button('Bütün adımları sil').click();
    assert.match(dialogs.at(-1), /Bütün basış ve kalkışlar/);
    assert.match(await sum(), /^0 adım/);
    await button('Son değişikliği geri al').click();
    await button('Son değişikliği geri al').click();
    assert.equal(await sum(), '5 adım · 4,80 adım/s');
    await land('Sağ', 80).click();
    await at(80);
    await fits('steps');
    if (width < 700) {
      // The picture stays in sight while the steps are edited.
      await button('Bütün adımları sil').scrollIntoViewIfNeeded();
      await page.evaluate(() => document.querySelector('.sv-add').scrollIntoView({ block: 'end' }));
      const box = await canvas.boundingBox();
      assert.ok(box.y >= 0 && box.y + box.height < 844, 'video on screen at ' + box.y);
      if (process.env.SPRINT_SCREENSHOTS) await page.screenshot({ path: path.join(dir, '4-sticky-' + width + '.png') });
    }
    await shot('4-corrected');

    // Calibration with three known marks.
    await page.getByText('Mesafe kalibrasyonu').click();
    await button('İşaretleri göster').click();
    await canvas.scrollIntoViewIfNeeded();
    const r = await canvas.boundingBox();
    for (const x of [40, 320, 600]) await page.mouse.click(r.x + (x / 640) * r.width, r.y + (330 / 360) * r.height);
    await page.getByText('Mesafe kalibrasyonu · yapıldı').waitFor();

    // 1.3 The result: one video, two tables.
    await button('Sonuçları Getir').click();
    await page.getByRole('heading', { name: 'Maç öncesi sprint' }).waitFor();
    assert.equal(await page.locator('table').count(), 2);
    assert.equal(await canvas.count(), 1);
    const par = page.getByRole('table', { name: 'Spatiotemporal sprint parametreleri' });
    const cells = async (name) => (await par.getByRole('row').filter({ has: page.getByRole('rowheader', { name }) }).first().locator('td').allInnerTexts()).map((s) => s.trim());
    const ms = (n) => String(Math.round((1000 * n) / 240));
    const metre = (n) => ((n / 560) * 6).toFixed(2).replace('.', ',');
    assert.deepEqual(await cells(/^1\. adım/), [ms(36), ms(14), ms(50), '4,80', metre(2 * 50 + 36)]);
    assert.deepEqual(await cells(/^2\. adım/), [ms(32), ms(18), ms(50), '4,80', metre(2 * 50 - 36)]);
    assert.match((await cells('Adım sayısı'))[0], /^5\s+3 sol, 2 sağ$/);
    assert.match((await cells('Sağ-sol asimetri'))[0], /^%\d+,\d/);
    assert.equal(await par.getByText('Adım sıklığı').count(), 0, 'one name for one parameter');
    const body = page.getByRole('table', { name: 'Vücut açıları' });
    for (const name of ['Ayak bileği', 'Diz', 'Kalça', 'Gövde eğimi', 'Tibia eğimi', 'Omuz', 'Dirsek'])
      assert.equal(await body.getByRole('rowheader', { name, exact: true }).count(), 1, name);
    await angle('Omuz').click();
    assert.equal(await body.getByRole('rowheader', { name: 'Omuz', exact: true }).count(), 0);
    await shot('5-result');
    await fits('result');
    // A value opens its own frame.
    await body.getByRole('button', { name: /^Sol Diz, Kalkış, kare 67/ }).click();
    await at(66);
    await button('3 · Sol').click();
    await at(130);
    await body.getByRole('button', { name: /^Sağ Diz, Temas ortası, kare 147/ }).click();
    await at(146);
    await par.getByRole('button', { name: /^4\. adım/ }).click();
    await at(180);

    // Save, leave, open again after a reload, edit, save over it.
    await button('Kaydet').click();
    await page.getByText('Analiz kaydedildi.').waitFor();
    const list = () => page.evaluate(() => window.ath.tests.map((t) => [t.id, (t.sprintVideo?.list || []).length]));
    assert.deepEqual(await list(), [['keep', 1], ['old', 0]], 'goes into the test of that day');
    assert.ok(await page.evaluate(() => window.ath.tests[0].cmj === 42));
    const size = await page.evaluate(() => JSON.stringify(window.ath.tests[0].sprintVideo).length);
    assert.ok(size < 60000, 'record ' + size);
    const first = [await par.innerText(), await body.innerText()];
    await button('Sprint analizine dön').click();
    assert.equal(await cards.count(), 2);
    await shot('6-list');
    await load();
    await page.getByRole('button', { name: /^Maç öncesi sprint/ }).first().click();
    await at(0);
    assert.equal(await angle('Omuz').getAttribute('aria-pressed'), 'false', 'the choice is remembered');
    await button('3 · Sol').click();
    assert.deepEqual([await par.innerText(), await body.innerText()], first, 'the same numbers after opening again');
    await button('Düzenle').click();
    await land('Sol', 66, 'kalkış').click();
    await at(66);
    await button('Önceki kare').click();
    await at(65);
    await button('Ekrandaki kareye taşı').click();
    await button('Sonuçları Getir').click();
    assert.equal((await cells(/^1\. adım/))[0], ms(35));
    await button('Kaydet').click();
    await page.getByText('Analiz kaydedildi.').waitFor();
    assert.deepEqual(await list(), [['keep', 1], ['old', 0]], 'the same record');

    // A later version of the calculation: the saved numbers stay, a new result is an analysis of its own.
    const again = button('Yeniden hesapla'), stale = page.getByText(`Hesap sürümü ${today} ile ölçüldü, güncel sürüm ${today + 1}.`, { exact: false });
    const numbers = [await par.innerText(), await body.innerText()];
    const records = () => page.evaluate(() => window.ath.tests[0].sprintVideo.list.map((r) => JSON.stringify(r)));
    // What is stored on this device for every analysis, the raw joints as one number.
    const device = () => page.evaluate(() => new Promise((ok, no) => {
      const q = indexedDB.open('coachos-sprint', 1);
      q.onerror = no;
      q.onsuccess = () => {
        const parts = q.result.transaction('parts').objectStore('parts'), keys = parts.getAllKeys(), all = parts.getAll();
        all.onsuccess = () => {
          q.result.close();
          ok(keys.result.flatMap((k, i) => {
            if (!k.endsWith('/video.raw')) return [];
            const text = JSON.stringify(all.result[i]);
            return [[k, text.length, [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 0), Object.keys(all.result[i]).sort().join()]];
          }));
        };
      };
    }));
    assert.equal(await again.count() + (await stale.count()), 0, 'nothing to see while the version is the same');
    const [mine] = await records(), [joints, ...more] = await device();
    assert.deepEqual(more, []);
    assert.equal(joints[3], 'clip,h,key,raw,v,w', 'joints and times only, no picture and no name');
    await load(today + 1);
    await page.getByRole('button', { name: /^Maç öncesi sprint/ }).first().click();
    await at(0);
    await stale.waitFor();
    assert.deepEqual([await par.innerText(), await body.innerText()], numbers, 'a new version changes no saved number');
    assert.deepEqual(await records(), [mine]);
    await shot('6-older-version');
    await fits('older version');
    await again.click();
    await page.getByRole('heading', { name: 'Ölçüm kontrolü' }).waitFor();
    assert.equal(await land('Sol', 65, 'kalkış').count(), 1, 'the moved event stays where the coach put it');
    assert.equal(await land('Sol', 62, 'kalkış').count(), 0, 'the automatic one does not come back');
    assert.deepEqual(await records(), [mine], 'nothing is saved by itself');
    await button('Sonuçları Getir').click();
    await page.getByRole('heading', { name: 'Maç öncesi sprint · sürüm ' + (today + 1) }).waitFor();
    assert.equal(await stale.count(), 0);
    assert.equal((await cells(/^1\. adım/))[0], ms(35));
    await button('Kaydet').click();
    await page.getByText('Analiz kaydedildi.').waitFor();
    const both = (await records()).map((r) => JSON.parse(r));
    assert.ok((await records()).includes(mine), 'the earlier result is untouched');
    assert.deepEqual(both.map((r) => r.algo).sort(), [today, today + 1]);
    await page.waitForFunction(() => document.querySelector('.sp-main')?.disabled);
    const copies = await device();
    assert.equal(copies.length, 2);
    assert.ok(copies.every((c) => c[1] === joints[1] && c[2] === joints[2]), 'the raw joints never change');
    await button('Sprint analizine dön').click();
    await page.getByRole('button', { name: RegExp('sürüm ' + (today + 1) + '.*sil$') }).click();
    await page.getByText('Analiz silindi.').waitFor();
    assert.deepEqual(await records(), [mine]);
    await page.getByRole('button', { name: /^Maç öncesi sprint/ }).first().click();

    // Another device: no video here. Tables stay, a wrong file is refused.
    await button('Sprint analizine dön').click();
    await page.evaluate(() => new Promise((ok) => { const q = indexedDB.open('coachos-sprint', 1); q.onsuccess = () => { const t = q.result.transaction(['heads', 'parts'], 'readwrite'); t.objectStore('heads').clear(); t.objectStore('parts').clear(); t.oncomplete = () => { q.result.close(); ok(); }; }; }));
    await page.getByRole('button', { name: /^Maç öncesi sprint/ }).first().click();
    await page.getByText('Analizin videosunu seç', { exact: true }).waitFor();
    assert.equal((await cells(/^1\. adım/))[0], ms(35));
    assert.ok(await button('Düzenle').isDisabled());
    await shot('7-no-video');
    await page.getByText('Ham veri bu cihazda yok, video yeniden analiz edilmeli. Önce analizin videosunu seç.', { exact: false }).waitFor();
    assert.equal(await again.count() + (await button('Videoyu yeniden analiz et').count()), 0);
    await page.getByLabel('Sprint videosu').setInputFiles(wrong);
    await page.getByText('Bu video kayıtla eşleşmiyor', { exact: false }).waitFor();
    await page.getByLabel('Sprint videosu').setInputFiles(video);
    await at(0);
    await button('Videoyu yeniden analiz et').click();
    await page.getByRole('heading', { name: 'Ölçüm kontrolü' }).waitFor({ timeout: 30000 });
    assert.equal(await land('Sol', 65, 'kalkış').count(), 1);
    // Back to its result, and from there out without saving.
    await button('Sprint analizine dön').click();
    await page.getByRole('heading', { name: 'Maç öncesi sprint · sürüm ' + (today + 1) }).waitFor();
    await button('Sprint analizine dön').click();
    assert.match(dialogs.at(-1), /kaydedilmemiş|silinsin|kaydetmeden/i);
    assert.deepEqual(await records(), [mine], 'left without saving');

    // Delete asks first.
    answer = false;
    await page.getByRole('button', { name: /^Maç öncesi sprint.*sil$/ }).click();
    assert.equal(await cards.count(), 2);
    assert.match(dialogs.at(-1), /Maç öncesi sprint.*silinsin mi/);
    answer = true;
    await page.getByRole('button', { name: /^Maç öncesi sprint.*sil$/ }).click();
    await page.getByText('Analiz silindi.').waitFor();
    await page.getByRole('button', { name: /^İlk dört adım.*sil$/ }).click();
    await page.getByText('Henüz analiz yok').waitFor();
    assert.deepEqual(await page.evaluate(() => window.ath.tests.map((t) => t.id)), ['keep'], 'other tests stay');
    assert.deepEqual(errors, []);
    console.log('Sprint video ' + width + ' px: list, check, playback, corrections, result, save and delete OK');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
