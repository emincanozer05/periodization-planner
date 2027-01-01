const { chromium } = require('playwright'),
  fs = require('fs');
// Run from repo root. Dependencies and synthetic clip are described in docs/sprint.md.
const dir = process.env.SPRINT_TEST_DIR;
if (!dir) throw Error('SPRINT_TEST_DIR is required');
(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
    args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
  });
  try {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(45000);
    const local = require(process.cwd() + '/functions/test/sprint-local')(),
      actions = [];
    const assert = require('node:assert/strict');
    p.on('console', (msg) => console.log(msg.text().slice(0, 180)));
    p.on('pageerror', (e) => console.log(e.message));
    await p.route('**/*', async (r) => {
      const u = new URL(r.request().url()),
        name = u.pathname.split('/').at(-1);
      if (u.hostname.endsWith('cloudfunctions.net')) {
        const req = r.request(),
          args = JSON.parse(req.headers()['x-sprint']);
        actions.push(args.action);
        if (
          process.env.TWO_VIEWS &&
          args.slot === 'front' &&
          args.action === 'put' &&
          actions.filter((a) => a === 'put').length === 2
        )
          return r.abort();
        if (args.action === 'finish') {
          const report = req.postDataJSON();
          assert(!JSON.stringify(report).includes('blob:'));
          assert.equal(report.model, 'Pose Landmarker Heavy float16/1');
          for (const view of Object.values(report.views)) assert.equal(view.model, report.model);
          assert(!report.same);
          assert(!report.views.front?.report);
        }
        const data = await local.call(
          args,
          args.action === 'put' ? req.postDataBuffer() : req.postDataJSON(),
        );
        console.log(args.action, data.error || 'ok');
        return r.fulfill({
          status: data.error ? 400 : 200,
          headers: { 'Access-Control-Allow-Origin': '*' },
          ...(Buffer.isBuffer(data) ? { body: data, contentType: 'video/mp4' } : { json: data }),
        });
      }
      if (u.hostname === 'localhost')
        return r.fulfill(
          name === 'sprint-worker.js'
            ? { path: 'sprint-worker.js' }
            : { contentType: 'text/html', body: '<div id="app"></div>' },
        );
      const path =
        name === 'pose_landmarker_heavy.task'
          ? dir + '/heavy.task'
          : name.startsWith('mediabunny')
            ? dir + '/node_modules/mediabunny/dist/bundles/' + name
            : dir +
              '/node_modules/@mediapipe/tasks-vision/' +
              (name.startsWith('vision_bundle') ? '' : 'wasm/') +
              name;
      return r.fulfill({ path, headers: { 'Access-Control-Allow-Origin': '*' } });
    });
    await p.goto('http://localhost/');
    const babel = require(process.cwd() + '/node_modules/@babel/standalone');
    async function mount() {
      await p.addScriptTag({ path: dir + '/node_modules/react/umd/react.production.min.js' });
      await p.addScriptTag({ path: dir + '/node_modules/react-dom/umd/react-dom.production.min.js' });
      for (const css of ['akis', 'sprint']) await p.addStyleTag({ path: 'src/19zzzz-' + css + '.css' });
      const code =
        'const {useRef,useState,useEffect,useMemo}=React,fmt=()=>"2026-01-01",fd=(d)=>d.split("-").reverse().join("."),lmPersist=async()=>{},FB=()=>({auth:()=>({currentUser:{getIdToken:async()=>"u"}})});' +
        ['-config', '-math', '-draft', '-rules', '-decision', '-results', '-validation', '']
          .map((k) => fs.readFileSync('src/app/409-sprint' + k + '.jsx', 'utf8'))
          .join('\n') +
        ';ReactDOM.createRoot(document.getElementById("app")).render(<SprintPanel ws="w" team="t" athlete="a" back={() => {}}/>)';
      await p.addScriptTag({ content: babel.transform(code, { presets: ['react'] }).code });
    }
    await mount();
    const btn = (name) => p.getByRole('button', { name, exact: true }).first().click();
    await btn('Yeni video');
    // Nothing but the file is asked for first.
    assert.equal(await p.getByRole('button', { name: 'Analiz et', exact: true }).count(), 0);
    await p.getByLabel('Yandan video', { exact: true }).first().setInputFiles(dir + '/test.mp4');
    if (process.env.TWO_VIEWS) {
      await p.locator('summary', { hasText: 'Test bilgileri' }).click();
      await p.getByLabel('Önden video', { exact: true }).setInputFiles(dir + '/test.mp4');
    }
    await p.waitForFunction(() => document.querySelector('video').readyState >= 1);
    // Optional known landmarks exercise the player even with a person-free test clip.
    if (process.env.TEST_ANGLES) await p.evaluate(() => {
      window.Worker = class extends Worker {
        constructor(...args) {
          super(...args);
          this.addEventListener('message', ({data}) => {
            for (const frame of data.frames || []) {
              const p = Array.from({length:33}, () => [0,0,0]);
              frame.people = [p];
              for (const k of [0,1]) {
                const x=90+100*k;
                p[11+k]=[x+40,60,1];
                p[23+k]=[x,100,1];
                p[25+k]=[x,140,1];
                p[27+k]=[x,180,1];
              }
            }
          });
        }
      };
      const draw = CanvasRenderingContext2D.prototype.fillText;
      window.labels = [];
      CanvasRenderingContext2D.prototype.fillText = function (value,...args) {
        window.labels.push(value);
        return draw.call(this,value,...args);
      };
    });
    await btn('Analiz et');
    await p
      .locator('summary', { hasText: 'Elle düzelt' })
      .nth(process.env.TWO_VIEWS ? 1 : 0)
      .waitFor();
    assert.deepEqual(actions, ['list']);
    if (process.env.TEST_ANGLES) {
      const grid = p.locator('.sp-angle-grid');
      for (const [name,value] of Object.entries({Gövde:'45,0°', Tibia:'0,0°', Fark:'45,0°', Diz:'180,0°', Kalça:'135,0°'})) {
        const cell = grid.getByRole('button',{name,exact:true});
        assert.deepEqual(await cell.locator('b').allTextContents(),[value,value]);
        await cell.click();
        await p.waitForFunction(([name,value]) => ['Sol','Sağ'].every(side =>
          window.labels.includes(side+' '+name+' '+value)), [name,value]);
      }
      assert(await grid.evaluate(el => el.scrollWidth <= el.clientWidth));
      await p.locator('summary', { hasText: 'Ölçüm ve görünüm' }).click();
      const angles = p.getByLabel('Açılar', { exact: true });
      await angles.uncheck();
      assert.equal(await grid.count(),0);
      await angles.check();
    }
    await p.locator('summary', { hasText: 'Elle düzelt' }).first().click();
    await btn('+ Temas');
    const events = p.locator('.sp-events button'),
      marks = await events.count();
    assert(marks > 0);
    // Editing buttons belong to the chosen moment only.
    await events.first().click();
    await p.getByRole('button', { name: 'Bu kareye taşı', exact: true }).waitFor();
    // The draft outlives the page: no second upload, no second analysis.
    await p.getByLabel('Antrenör Notları').fill('yarım kalan not');
    await btn('Sprint analizine dön');
    await p.getByText('Devam et').waitFor();
    await p.reload();
    await mount();
    await p.getByText('Analiz hazır').click();
    await p.waitForFunction(() => document.querySelector('video')?.readyState >= 1);
    assert.equal(await p.getByLabel('Antrenör Notları').inputValue(), 'yarım kalan not');
    await p.locator('summary', { hasText: 'Elle düzelt' }).first().click();
    assert.equal(await events.count(), marks);
    assert(!actions.includes('put'));
    await btn('Arşive kaydet');
    if (process.env.TWO_VIEWS) {
      await p.getByText(/Arşiv tamamlanmadı/).waitFor();
      await btn('Arşive kaydet');
    }
    await p.getByText(/Analiz kaydedildi/).waitFor();
    // Archiving empties the device store.
    const left = await p.evaluate(() => SprintDrafts.list(JSON.stringify(['', 'w', 't', 'a'])));
    assert.equal(left.length, 0);
    await p.waitForFunction(() => document.querySelector('video')?.readyState >= 1);
    if (process.env.TWO_VIEWS) assert.equal(actions.filter((a) => a === 'put').length, 3);
    console.log(
      'bytes',
      [...local.files.values()][0].length,
      JSON.stringify([...local.store.values()].find((d) => d.sort)).length,
    );
    await p.reload();
    await mount();
    const row = p.locator('.sp-arch button').first();
    await row.waitFor();
    assert.equal(actions.at(-1), 'list');
    await row.click();
    await p.waitForFunction(() => document.querySelector('video')?.readyState >= 1);
    await p.getByText(/Pose Landmarker Heavy/).waitFor();
    console.log('Mobile overflow', await p.evaluate(() => document.body.scrollWidth - innerWidth));
    p.on('dialog', (d) => d.accept());
    const del = p.locator('summary', { hasText: 'Kaydı sil' });
    await del.click();
    await btn('Videoyu sil, ölçümleri koru');
    await p.getByText(/Yalnız ölçümler/).waitFor();
    assert(!local.files.size);
    await row.click();
    await del.click();
    await btn('Tüm analizi sil');
    await p.getByText(/henüz sprint/).waitFor();
    console.log('OK', actions);
  } finally {
    await browser.close();
  }
})();
