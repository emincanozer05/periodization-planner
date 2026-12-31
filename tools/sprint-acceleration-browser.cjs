// Real WebCodecs, B-frames, MP4Box and React. See docs/sprint.md for setup.
const { chromium } = require('playwright');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { readPart } = require('../assemble');
const babel = require('@babel/standalone');
const dir = process.env.SPRINT_TEST_DIR;
const video = path.join(dir, 'frames.mp4');
const hevc = path.join(dir, 'h265.mp4');
const highSpeed = path.join(dir, 'high-speed.mp4');
const rgb = Buffer.concat(Array.from({ length: 240 }, (_, n) => Buffer.alloc(160 * 90 * 3, n)));
execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24',
  '-s', '160x90', '-r', '30', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '60', '-bf', '3', video],
  { input: rgb, windowsHide: true });
execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-y', '-i', video,
  '-frames:v', '6', '-c:v', 'libx265', '-x265-params', 'pools=2:log-level=error', '-tag:v', 'hvc1', hevc],
  { windowsHide: true });
// A larger file with a trailing moov exercises skipping mdat, not just tiny fixtures.
execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-y', '-f', 'lavfi',
  '-i', 'testsrc2=size=640x360:rate=240', '-frames:v', '240', '-c:v', 'libx264', '-threads', '2',
  '-preset', 'ultrafast', '-crf', '12', '-g', '120', highSpeed], { windowsHide: true });
assert.ok(fs.statSync(highSpeed).size > 1024 * 1024);

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    page.setDefaultTimeout(7000);
    await page.route('**/*', route => {
      const req = route.request(), u = new URL(req.url());
      if (req.method() === 'GET') {
        if (u.href === 'http://localhost/') return route.fulfill({ contentType:'text/html', body:'<div id="app"></div>' });
        if (u.origin === 'http://localhost' && /^\/fonts\/[\w.-]+$/.test(u.pathname))
          return route.fulfill({ path:'.' + u.pathname });
        if (u.origin === 'http://localhost' && u.pathname === '/sprint-frames.js')
          return route.fulfill({ contentType:'text/javascript', body:
            // Also test unavailable HEVC on machines with the system extension installed.
            `const supported = VideoDecoder.isConfigSupported.bind(VideoDecoder);
             VideoDecoder.isConfigSupported = config => config.codec.startsWith('hvc1')
               ? Promise.resolve({supported:false}) : supported(config);\n` +
            fs.readFileSync('sprint-frames.js','utf8') });
        if (u.href === 'https://cdn.jsdelivr.net/npm/mp4box@2.3.0/dist/mp4box.all.js')
          return route.fulfill({ path: require.resolve('mp4box').replace(/\.cjs$/, '.js'),
            headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      errors.push(req.method() + ' ' + u.href);
      return route.abort();
    });
    await page.goto('http://localhost/');
    for (const name of ['react', 'react-dom'])
      await page.addScriptTag({ path: path.join(path.dirname(require.resolve(name)), 'umd', name + '.production.min.js') });
    await page.addStyleTag({ content: require('../src/manifest.json')
      .filter(p => p.endsWith('.css')).map(readPart).join('\n') });
    const parts = require('../src/manifest.json').filter(p => p.startsWith('app/409-sprint'));
    const code = [
      'const {useState,useRef,useEffect,useMemo,useCallback,useLayoutEffect}=React;',
      'const fmt=()=>"2026-01-01",makeTest=()=>({id:"d"}),parseD=x=>new Date(x);',
      ...parts.map(readPart),
      `function Root(){
         const [a,set]=useState({id:"a",name:"Test Sporcusu",videoConsent:"yes"});
         window.ath=a; window.refuse=()=>set(x=>({...x,videoConsent:"no"}));
         return <SprintWorkspace ath={a} updAth={(id,f)=>set(x=>({...x,...f(x)}))}/>;
       }
       ReactDOM.createRoot(document.getElementById("app")).render(<Root/>);`,
    ].join('\n');
    await page.addScriptTag({ content: babel.transform(code, { presets:['react'] }).code });
    const button = name => page.getByRole('button', { name, exact:true });
    assert.equal(await button('Yeni deneme').count(), 1, 'the acceleration entry must be available');
    await button('Yeni deneme').click();
    const choose = page.locator('input[type=file]');
    await choose.setInputFiles(video);
    const current = n => page.waitForFunction(i => document.querySelector('canvas')?.dataset.frame === String(i), n);
    const frame = async i => {
      await page.locator('input[type=range]').evaluate((el, n) => {
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, n);
        el.dispatchEvent(new Event('input', {bubbles:true}));
      }, i);
      await current(i);
      const shade = await page.locator('canvas').evaluate(c => c.getContext('2d').getImageData(5,5,1,1).data[0]);
      assert.ok(Math.abs(shade - i) <= 2, 'wrong decoded frame: ' + shade + ' vs ' + i);
    };
    await current(0);
    assert.equal(await choose.evaluate(el => el.files[0]?.name), 'frames.mp4');
    await page.getByText(/120 fps altında/).waitFor();
    const pixels = await page.locator('canvas').boundingBox();
    const bar = await page.getByLabel('Kare seç').boundingBox();
    assert.ok(pixels.y >= (await choose.boundingBox()).y && pixels.y + pixels.height <= bar.y,
      'video must stay between input fields and controls');
    assert.equal(await page.getByLabel('Çekim hızı (fps)').inputValue(), '30');
    await page.getByLabel('Çekim hızı (fps)').fill('240');
    await page.getByLabel('Çekim hızını onaylıyorum').check();
    await page.getByLabel('Bacak boyu (cm)').fill('91,5');
    await page.getByLabel('0–10 m (s)').fill('1,97');
    await button('Sol').click();
    const save = button('Denemeyi kaydet');
    assert.ok(await save.isDisabled());
    await frame(85);
    await page.locator('canvas').press('ArrowLeft');
    await current(84);
    await page.locator('canvas').press('ArrowRight');
    await current(85);
    for (const [n, i] of [0,48,60,96,120,156,180,210].entries()) {
      await frame(i);
      await button((1 + Math.floor(n/2)) + (n%2 ? '. kalkışı işaretle' : '. basışı işaretle')).click();
    }
    await page.getByText('156,3', {exact:true}).waitFor();
    assert.ok(await save.isDisabled());
    await page.getByLabel('Kareleri kontrol ettim').check();
    assert.ok(await save.isEnabled());
    await frame(234);
    await button('5. basışı işaretle').click();
    assert.ok(await save.isDisabled());
    await button('5. basış karesine git').click();
    await button('Temizle').click();
    await page.getByLabel('Çekim hızı (fps)').fill('120');
    assert.ok(await save.isDisabled());
    assert.equal(await page.getByLabel('Çekim hızını onaylıyorum').isChecked(), false);
    await page.getByLabel('Çekim hızını onaylıyorum').check();
    await page.getByText('312,5', {exact:true}).waitFor();
    await page.getByLabel('Kareleri kontrol ettim').check();
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
    if (process.env.SPRINT_SCREENSHOTS) {
      for (const width of [390, 960]) {
        await page.setViewportSize({ width, height: 844 });
        await page.screenshot({path: path.join(dir, 'review-' + width + '.png'), fullPage:true});
      }
    }
    await save.click();
    const saved = await page.evaluate(() => window.ath.tests[0].sprintAccel.trials[1]);
    assert.equal(saved.legCm, 91.5);
    assert.deepEqual(saved.marks, [0,48,60,96,120,156,180,210,null]);
    assert.equal(saved.steps[3].flight, null);
    assert.equal(saved.mean.hz, 2);
    await button('Yeni deneme').click();
    await choose.setInputFiles(highSpeed);
    await current(0);
    assert.equal(await page.getByLabel('Çekim hızı (fps)').inputValue(), '240');
    await page.getByLabel('Kare seç').press('End');
    await current(239);
    await choose.setInputFiles(hevc);
    await page.getByRole('alert').filter({hasText:/HEVC.*H\.264 MP4/}).waitFor();
    await choose.setInputFiles({ name:'broken.mov', mimeType:'video/quicktime', buffer:Buffer.from('not a video') });
    await page.getByRole('alert').filter({hasText:/MP4/}).waitFor();
    await page.evaluate(() => window.refuse());
    assert.equal(await choose.count(), 0);
    assert.deepEqual(errors, []);
    console.log('Acceleration browser: frame order, arrows, fps, consent, HEVC, privacy and save OK');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode=1; });
