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
// The same run as a phone may hand it over: slow motion at 30 fps with a hole in it, and with the camera's note.
const slowMotion = path.join(dir, 'slow.mp4');
const noted = path.join(dir, 'noted.mp4');
// An ordinary 60 fps phone video (every fourth frame of the run) with uneven frame times.
const phone = path.join(dir, 'phone.mp4');
const heavy = !!process.env.SPRINT_HEAVY;
const blank = path.join(dir, 'empty.mp4');
const fixture = require('./sprint-pose-fixture.cjs');
const pose30 = `()=>{
  const p=Array.from({length:33},()=>[120,90,.98]);
  for(let k=0;k<2;k++){
    const ground=k?[[0,15],[80,112],[180,212]]:[[0,5],[30,62],[130,162],[230,262]];
    const dy=Math.min(...ground.map(([a,b])=>Math.max(a-30,30-b+1,0)));
    const y=330-Math.min(65,dy*4), dx=120+(k?18:-18);
    Object.assign(p,{[11+k]:[120+k*6,125,1],[13+k]:[132+k*6,150,1],[15+k]:[154+k*6,146,1],[23+k]:[120+k*6,205,1],[25+k]:[dx,245,1],[27+k]:[dx,y-15,1],
      [29+k]:[dx-12,y-2,1],[31+k]:[dx+14,y,1]});
  }
  return p;
}`;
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
execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-y', '-i', highSpeed, '-vf',
  "setpts=8*PTS,select='not(between(n,70,72))'", '-fps_mode', 'passthrough', '-video_track_timescale', '15360',
  '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '2', slowMotion], { windowsHide: true });
execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-y', '-itsscale', '8', '-i', highSpeed, '-c', 'copy',
  '-movflags', 'use_metadata_tags', '-metadata', 'com.android.capture.fps=240.', noted], { windowsHide: true });
execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel', 'error', '-y', '-i', highSpeed, '-vf',
  "select='not(mod(n,4))',scale=320:180,setpts='(N+0.5*floor(N/5))/60/TB'", '-fps_mode', 'passthrough',
  '-video_track_timescale', '15360', '-c:v', 'libx264', '-preset', 'ultrafast', '-threads', '2', phone], { windowsHide: true });
{
  // Cameras store the note as a float, ffmpeg as text.
  const bytes = fs.readFileSync(noted), at = bytes.lastIndexOf('240.');
  assert.ok(at > 0 && bytes.toString('latin1', at - 12, at - 8) === 'data');
  bytes.writeUInt32BE(23, at - 8);
  bytes.writeFloatBE(240, at);
  fs.writeFileSync(noted, bytes);
}
if (heavy) execFileSync(process.env.FFMPEG || 'ffmpeg', ['-loglevel','error','-y','-i',highSpeed,
  '-frames:v','32','-c:v','copy',blank], { windowsHide:true });

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args:['--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    const assets = [];
    page.on('console', msg => { if (msg.type()==='error') console.error(msg.text().slice(0,160)); });
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    page.setDefaultTimeout(7000);
    await page.route('**/*', route => {
      const req = route.request(), u = new URL(req.url());
      if (req.method() === 'GET') {
        const vision='https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/';
        const headers={'Access-Control-Allow-Origin':'*'};
        if (u.href.startsWith(vision)) {
          const name=u.href.slice(vision.length);
          assets.push(name);
          if (!heavy && name==='vision_bundle.mjs')
            return route.fulfill({contentType:'text/javascript',body:fixture,headers});
          return route.fulfill({path:path.join(path.dirname(require.resolve('@mediapipe/tasks-vision')),name),headers});
        }
        if (u.href==='https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task') {
          assets.push('heavy.task');
          return route.fulfill({path:path.join(dir,'heavy.task'),headers});
        }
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
      'const fmt=()=>"2026-01-01",fd=x=>x.split("-").reverse().join("."),makeTest=()=>({id:"d"}),parseD=x=>new Date(x);',
      'const FB=()=>null,uid=()=>crypto.randomUUID(),wvDay=()=>null,athPainReports=()=>[],athPainNote=()=>null;',
      ...parts.map(readPart),
      `function Root(){
         const [a,set]=useState({id:"a",name:"Test Sporcusu",videoConsent:"yes"});
         // Joints of frame 30 as the fixture draws them, both feet on the same side of the ground rule.
         window.pose30=(${pose30})();
         window.ath=a;
         window.past=()=>set(x=>({...x,tests:[...x.tests,{id:"old",date:"2025-10-01",
           sprintAccel:{v:1,trials:{1:x.tests[0].sprintAccel.trials[1]}}}]}));
         // Trial 3 as one of an earlier version of the calculation.
         window.older=()=>set(x=>({...x,tests:x.tests.map((t,n)=>n?t:{...t,sprintAccel:{...t.sprintAccel,
           trials:{...t.sprintAccel.trials,3:{...t.sprintAccel.trials[3],algo:0}}}})}));
         window.refuse=()=>set(x=>({...x,videoConsent:"no"}));
         return <SprintWorkspace ath={a} updAth={(id,f)=>set(x=>({...x,...f(x)}))}/>;
       }
       ReactDOM.createRoot(document.getElementById("app")).render(<Root/>);`,
    ].join('\n');
    await page.addScriptTag({ content: babel.transform(code, { presets:['react'] }).code });
    const button = name => page.getByRole('button', { name, exact:true });
    // The first screen only lists analyses. The card of the first four steps is one of the other tools.
    assert.equal(await button('Yeni analiz').count(), 1);
    await page.getByLabel('Diğer araçlar').click();
    await button('İlk dört adım kartı').click();
    assert.equal(await button('Yeni deneme').count(), 1, 'the acceleration entry must be available');
    const screenshot=async name=>{
      if(process.env.SPRINT_SCREENSHOTS)await page.screenshot({path:path.join(dir,name+'.png'),fullPage:true});
    };
    await screenshot('empty');
    assert.ok(!await button('Eşikler').isVisible());
    const menu = async name => {
      await page.getByLabel('Diğer araçlar').click();
      await button(name).click();
    };
    await page.getByLabel('Diğer araçlar').click();
    assert.ok(await button('Eşikler').isVisible());
    assert.equal(await button('PDF / Yazdır').count(), 0, 'nothing to print yet');
    await page.keyboard.press('Escape');
    assert.ok(!await button('Eşikler').isVisible());
    await button('Yeni deneme').click();
    await screenshot('pick-file');
    const choose = page.locator('input[type=file]');
    await choose.setInputFiles(video);
    const calibrate = async (near='3', far='6') => {
      await button('Bantları işaretle').click();
      await page.getByLabel('Orta bant (m)').fill(near);
      await page.getByLabel('Son bant (m)').fill(far);
      const canvas=page.locator('canvas');
      const r=await canvas.boundingBox();
      for (const x of [.065,.5,.935]) await canvas.click({position:{x:r.width*x,y:r.height*.85}});
      await page.getByText('✓ 0 · '+near+' · '+far+' m').waitFor();
    };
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
    // The rate of the file is used. Typing another one is an option.
    const rate = page.locator('.sa-rate b');
    assert.equal(await rate.innerText(), '30 fps');
    assert.equal(await page.getByLabel('Çekim hızı (fps)').count(), 0);
    await page.getByText(/120 fps altında yalnız açılar/).waitFor();
    await button('Çekim hızını değiştir').click();
    assert.equal(await page.locator('.sa-events').count(),0);
    await button('Elle').click();
    assert.equal(await page.locator('.sa-tape').count(),0,'tapes only matter for distances');
    const pixels = await page.locator('canvas').boundingBox();
    const bar = await page.getByLabel('Kare seç').boundingBox();
    assert.ok(pixels.y >= (await choose.boundingBox()).y && pixels.y + pixels.height <= bar.y,
      'video must stay between input fields and controls');
    await page.getByLabel('Çekim hızı (fps)').fill('240');
    await page.getByLabel('Bacak boyu (cm)').fill('91,5');
    assert.equal(await page.locator('.sa-dist [aria-pressed=true]').count(),0,'no distance unless the coach picks one');
    await button('Sol').click();
    const save = button('Kontrol ettim, kaydet'), accept = page.locator('.sa-accept');
    assert.ok(await save.isDisabled());
    await frame(85);
    await page.locator('canvas').press('ArrowLeft');
    await current(84);
    await page.locator('canvas').press('ArrowRight');
    await current(85);
    for (const [n, i] of [0,48,60,96,120,156,180,210].entries()) {
      await frame(i);
      // The selected moment moves on by itself.
      assert.equal(await page.locator('.sa-change b').innerText(), (1 + Math.floor(n/2)) + (n%2 ? '. kalkış' : '. basış'));
      await accept.click();
    }
    await page.getByText('Adım süreleri',{exact:true}).click();
    await page.getByText('156,3', {exact:true}).waitFor();
    assert.ok(await save.isEnabled());
    await frame(234);
    await accept.click();
    await button('5. basış · kare 235').waitFor();
    await button('Kaldır').click();
    await button('5. basış · işaretlenmedi').waitFor();
    await page.getByLabel('Çekim hızı (fps)').fill('');
    await page.getByText(/120 fps altında yalnız açılar/).waitFor();
    assert.ok(await save.isEnabled(), 'empty is the rate of the file');
    // Half a step per second is no sprint. The fitting rate is offered, nothing changes by itself.
    await page.getByText(/Adım frekansı 0,5 Hz çıkıyor/).waitFor();
    await button('240 fps kullan').click();
    await page.getByText('156,3', {exact:true}).waitFor();
    assert.equal(await button('240 fps kullan').count(), 0);
    await page.getByLabel('Çekim hızı (fps)').fill('120');
    await page.getByText('312,5', {exact:true}).waitFor();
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
    assert.deepEqual(saved.gates, []);
    assert.equal(await page.locator('.sa-gates').count(),0);
    assert.deepEqual(saved.marks, [0,48,60,96,120,156,180,210,null]);
    assert.equal(saved.steps[3].flight, null);
    assert.equal(saved.mean.hz, 2);
    await button('Yeni deneme').click();
    await choose.setInputFiles(highSpeed);
    await current(0);
    assert.equal(await rate.innerText(), '240 fps');
    await button('Elle').click();
    await page.getByLabel('Kare seç').press('End');
    await current(239);
    await button('Otomatik').click();
    await current(0);
    assert.equal(await button('Analiz et').count(),1);
    assert.ok(await button('Analiz et').isEnabled(), 'neither a distance nor tapes are required');
    // Any distance, with or without a time. A wrong time is still refused.
    await button('0–20 m').click();
    await button('Başka').click();
    await page.getByLabel('Başka mesafe (m)').fill('7,5');
    await page.getByLabel('Başka mesafe (m)').press('Enter');
    await page.getByLabel('0–7,5 m (s)').fill('3,4');
    assert.ok(await button('Analiz et').isEnabled());
    await page.getByLabel('0–20 m (s)').fill('3,2');
    await page.getByText('Uzun mesafenin süresi daha uzun olmalı.').waitFor();
    assert.ok(await button('Analiz et').isDisabled());
    await screenshot('distances-tablet');
    await button('0–7,5 m').click();
    assert.equal(await page.getByLabel('0–7,5 m (s)').count(),0);
    await button('0–20 m').click();
    assert.ok(await button('Analiz et').isEnabled());
    // Started but unfinished tapes are asked about, leaving them is one tap.
    await button('Bantları işaretle').click();
    assert.ok(await button('Analiz et').isEnabled());
    await page.locator('canvas').click({position:{x:40,y:200}});
    await page.getByText('İlk karede 3 m bandına dokun').waitFor();
    assert.ok(await button('Analiz et').isDisabled());
    await button('Bantsız devam et').click();
    assert.ok(await button('Analiz et').isEnabled());
    await button('0–10 m').click();
    if (heavy) {
      await choose.setInputFiles(blank);
      await current(0);
      await calibrate();
      page.setDefaultTimeout(60000);
      await page.getByLabel('0–10 m (s)').fill('1,92');
      await button('Analiz et').click();
      await page.getByRole('alert').waitFor();
      assert.match(await page.getByRole('alert').innerText(), /kadraj|arka plan|Kamera/);
      assert.ok(assets.includes('heavy.task') && assets.some(x=>x.endsWith('.wasm')));
      assert.equal(await save.count(),0);
      assert.equal(await page.evaluate(async()=> (await (await caches.open('atletron-heavy-v1')).keys()).length),1);
      await button('Analiz et').click();
      await page.getByRole('alert').waitFor();
      assert.equal(assets.filter(x=>x==='heavy.task').length,1);
      console.log('Real Heavy worker loaded and rejected footage without a runner');
    } else {
      // The plain phone video: analysed at once, angles to check and no times.
      await choose.setInputFiles(phone);
      await current(0);
      assert.equal(await rate.innerText(), '60 fps');
      await page.getByText(/120 fps altında yalnız açılar/).waitFor();
      await button('Analiz et').click();
      await page.getByText(/[89] \/ 9 kare bulundu/).waitFor();
      await page.getByText('Sarı karelerin güveni düşük').waitFor();
      // The angles are on screen without opening anything, the chosen frame and all steps.
      assert.match(await page.locator('.sa-change .sa-readings').innerText(),/Gövde\s+-?\d+,\d°\s+Kaval\s+-?\d+,\d°\s+Diz\s+\d/);
      const body=page.getByRole('table',{name:'Vücut açıları'});
      assert.ok(await body.isVisible());
      assert.equal(await body.locator('tbody tr').count(),7);
      assert.match(await body.locator('tbody tr').filter({hasText:'Diz, basışta'}).innerText(),/(\d+,\d°\s*){5}/);
      assert.equal(await page.getByRole('alert').count(), 0);
      assert.equal(await page.locator('.sa-odd').count(), 0);
      await screenshot('phone-60');
      page.once('dialog', d => d.accept());
      await button('İptal').click();
      await button('Yeni deneme').click();
      // The rate typed for it is twice the real one: every time would be halved.
      await choose.setInputFiles(phone);
      await current(0);
      await button('Çekim hızını değiştir').click();
      await page.getByLabel('Çekim hızı (fps)').fill('120');
      await button('Analiz et').click();
      await button('60 fps kullan').click();
      await page.getByText(/[89] \/ 9 kare bulundu/).waitFor();
      assert.equal(await page.locator('.sa-odd').count(), 0);
      page.once('dialog', d => d.accept());
      await button('İptal').click();
      await button('Yeni deneme').click();
      // Slow motion with three frames missing, nothing typed but the leg length of the day.
      await choose.setInputFiles(slowMotion);
      await current(0);
      assert.equal(await rate.innerText(), '30 fps');
      await screenshot('rate-tablet');
      await button('Analiz et').click();
      await page.getByText('Video ağır çekim görünüyor.',{exact:false}).waitFor();
      await screenshot('slow-tablet');
      await button('240 fps kullan').click();
      await page.getByText('9 / 9 kare bulundu').waitFor();
      assert.equal(await page.locator('.sa-odd').count(),0);
      await page.getByText('Adım süreleri',{exact:true}).click();
      // The hole is in the first flight: 18 frames between toe-off and landing, 21 with the missing ones.
      const flights=await page.getByRole('table',{name:'İlk dört adım'}).locator('tbody tr').first().innerText();
      assert.match(flights,/133,3\s+87,5/,flights);
      page.once('dialog', d => d.accept());
      await button('İptal').click();
      await button('Yeni deneme').click();
      await choose.setInputFiles(noted);
      await current(0);
      assert.equal(await rate.innerText(), '240 fps', 'the note of the camera');
      assert.equal(await page.getByText(/Yalnız ağır çekim/).count(),0);
      await button('0–10 m').click();
      await choose.setInputFiles(highSpeed);
      await current(0);
      // Marks set by hand, the model only adds the angles.
      await button('Elle').click();
      await page.getByLabel('0–10 m (s)').fill('1,95');
      await button('Sol').click();
      const add = button('Açıları da hesapla');
      assert.ok(await add.isDisabled(), 'the marks come first');
      const byHand=[31,62,81,112,130,161,180,212];
      for (const i of byHand) {
        await page.locator('input[type=range]').evaluate((el, n) => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, n);
          el.dispatchEvent(new Event('input',{bubbles:true}));
        }, i);
        await current(i);
        await accept.click();
      }
      assert.ok(await save.isEnabled(), 'angles are optional');
      await screenshot('manual-marked');
      await add.click();
      await current(0);
      assert.equal(await save.count(),0);
      assert.ok(await button('Açıları hesapla').isEnabled());
      assert.equal(await accept.count(),0,'no marking by accident while the tapes are offered');
      await button('Açısız devam et').click();
      assert.ok(await save.isEnabled());
      await add.click();
      await current(0);
      await screenshot('manual-tapes');
      await button('Açıları hesapla').click();
      await page.getByText('Açılar eklendi, karelerin aynı').waitFor();
      await current(31);
      assert.match(await page.locator('.sa-change').innerText(),/Gövde\s+-?\d/);
      await button('Noktaları düzelt').click();
      await button('Bitti').click();
      await screenshot('manual-angles');
      assert.deepEqual(await page.locator('.sa-events button').evaluateAll(all=>all.map(b=>b.innerText).filter(x=>x!=='—').map(Number).sort((a,b)=>a-b)),
        byHand.map(i=>i+1));
      page.once('dialog', d => d.accept());
      await button('İptal').click();
      await menu('Model doğrulaması');
      await button('Referans ekle').click();
      await choose.setInputFiles(highSpeed);
      await current(0);
      await button('0–10 m').click();
      await page.getByLabel('0–10 m (s)').fill('1,91');
      await screenshot('prepare-tablet');
      await calibrate();
      await button('Sol').click();
      const analyze = button('Kontrol ettim, analiz et');
      assert.ok(await analyze.isDisabled());
      for (const [n,i] of [31,62,80,112,130,162,180,212,230].entries()) {
        await page.locator('input[type=range]').evaluate((el, n) => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, n);
          el.dispatchEvent(new Event('input',{bubbles:true}));
        }, i);
        await current(i);
        await accept.click();
      }
      await analyze.click();
      await page.getByText(/kare bulundu/).or(page.getByRole('alert')).first().waitFor();
      assert.match(await page.locator('.sp-accel').innerText(),/güveni düşük/);
      assert.ok(await save.isDisabled());
      assert.equal(await page.getByRole('table',{name:'Sprint özeti'}).count(),0);
      await current(31);
      await button('Önceki kare').click();
      await current(30);
      await button('Önceki kare').click();
      await current(29);
      await accept.click();
      assert.equal(await accept.innerText(), 'Doğru, sonraki');
      await accept.click();
      await current(62);
      assert.ok(await save.isDisabled(), 'the uncertain frame has not been looked at');
      await accept.click();
      await current(80);
      assert.ok(await save.isEnabled());
      if(process.env.SPRINT_SCREENSHOTS) await page.screenshot({path:path.join(dir,'review-auto.png'),fullPage:true});
      await save.click();
      const r=await page.evaluate(()=>window.ath.tests[0].sprintAccel.trials[2]);
      assert.deepEqual(r.gates,[{m:10,s:1.91}]);
      assert.deepEqual(r.geometry.tape,[3,6]);
      assert.equal(r.auto.marks[0],30);
      assert.equal(r.marks[0],29);
      assert.equal(r.reference.marks[0],31);
      assert.equal(r.reference.clip.length,4);
      assert.equal(r.reference.marks.length,9);
      assert.ok(r.geometry.mean.length>0 && r.geometry.mean.extension>0);
      assert.ok(r.samples.length>100 && r.samples.every(Number.isFinite));
      assert.notEqual(r.auto.geometry.mean.length,r.geometry.mean.length);
      assert.ok(r.auto.scores[2]<70);
      assert.ok(!JSON.stringify(r).includes('mp4'));
      const summary=page.getByRole('table',{name:'Sprint özeti'});
      assert.equal(await summary.locator('tbody tr').count(),4);
      // All seven angles stand on the card itself, none of them behind a closed section.
      const bodyCard=page.locator('.sa-card').getByRole('table',{name:'Vücut açıları'});
      assert.ok(await bodyCard.isVisible());
      assert.equal(await bodyCard.locator('tbody tr').count(),7);
      const replay=page.getByLabel('İskeletli tekrar');
      await current(29);
      await button('Sonraki an').click();
      await current(62);
      assert.equal(await replay.getAttribute('data-frame'),'62');
      await page.getByText('1. kalkış · Kare 63',{exact:false}).waitFor();
      await button('Yavaş oynat').click();
      await page.waitForFunction(()=>Number(document.querySelector('.sa-replay canvas').dataset.frame)>62);
      await button('Duraklat').click();
      await page.locator('.sa-attach > summary').click();
      await replay.waitFor({state:'detached'});
      await page.locator('.sa-attach > summary').click();
      const again=page.getByLabel('2. deneme videosunu seç');
      await again.setInputFiles(video);
      await page.getByRole('alert').filter({hasText:/eşleşmiyor/}).waitFor();
      await button('Başka video seç').click();
      await again.setInputFiles(highSpeed);
      await current(29);
      await menu('Eşikler');
      await page.getByLabel('Kaval açısı, basışta alt sınır').fill('5');
      await button('Eşikleri kaydet').click();
      await page.getByRole('alert').waitFor();
      await page.getByLabel('Kaval açısı, basışta üst sınır').fill('24');
      await page.getByLabel('En kısa adım / bacak').fill('1,50');
      await page.getByLabel('En düşük frekans (Hz)').fill('2');
      await button('Eşikleri kaydet').click();
      await bodyCard.getByText(/Hedef altı/).waitFor();
      assert.equal(await page.evaluate(()=>window.ath.sprintThresholds.ratioMin),1.5);
      await menu('Model doğrulaması');
      await page.getByText(/1 \/ 15 video/).waitFor();
      await page.locator('summary').filter({hasText:'Test Sporcusu · 2026-01-01 · 2. deneme'}).click();
      await page.getByRole('table',{name:'Referans ve model kareleri'}).waitFor();
      assert.ok((await page.getByRole('table',{name:'Referans ve model kareleri'}).innerText()).includes('-1'));
      // The number file: joints, times and the blind marks, nothing that says who or which file.
      await page.getByText('Sayı dosyası',{exact:true}).click();
      const pick=page.getByLabel('Test Sporcusu · 2026-01-01 · 2. deneme');
      assert.ok(await pick.isChecked());
      for (const width of [390,1360]) {
        await page.setViewportSize({width,height:844});
        assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
        if(process.env.SPRINT_SCREENSHOTS) await page.locator('.sa-numbers').screenshot({path:path.join(dir,'numbers-'+width+'.png')});
      }
      const coming=page.waitForEvent('download');
      await button('Dosyayı indir · 1 video').click();
      const got=await coming, text=fs.readFileSync(await got.path(),'utf8'), numbers=JSON.parse(text);
      assert.equal(got.suggestedFilename(),'sprint-sayi-dosyasi.json');
      assert.deepEqual(numbers.videos.map(v=>[Object.keys(v).sort().join(),v.fps,v.people.length,v.times.length,v.marks]),
        [['fps,h,marks,people,times,w',240,240,240,[{foot:0,frames:[31,62,80,112,130,162,180,212,230]}]]]);
      assert.ok(!/Sporcu|2026-01|mp4|clip/.test(text));
      const field=require('./sprint-field'), app=require('./sprint-output')(), [again2]=field.open(text,app.T);
      assert.deepEqual(app.card(again2).marks,r.auto.marks,'the file gives the events the app found');
      await pick.uncheck();
      assert.ok(await button('Dosyayı indir · 0 video').isDisabled());
      await button('Sprint analizine dön').click();
      await button('Yeni deneme').click();
      await page.setViewportSize({width:390,height:844});
      await choose.setInputFiles(highSpeed);
      await current(0);
      await screenshot('prepare-phone');
      await calibrate('4','8');
      assert.equal(await button('0–10 m').getAttribute('aria-pressed'),'true','the trials of a day share the distance');
      await page.getByLabel('0–10 m (s)').fill('1,93');
      await button('0–20 m').click();
      await screenshot('calibrated-phone');
      for (const width of [960,390]) {
        await page.setViewportSize({width,height:844});
        const edge=async el=>(await el.boundingBox()).y;
        const off=await edge(button('0–10 m'))-await edge(page.getByLabel('Bacak boyu (cm)'));
        assert.ok(Math.abs(off)<2,'distance buttons line up with the field beside them: '+off+' at '+width);
      }
      await button('Analiz et').click();
      await page.getByText(/9 \/ 9 kare bulundu/).waitFor();
      await current(30);
      await page.getByText('Düzeltme araçları',{exact:true}).click();
      await button('Bu kareden sonra bacakları değiştir').click();
      await button('Kare 31 değişimini geri al').click();
      assert.equal(await button('Kare 31 değişimini geri al').count(),0);
      await page.getByText('Düzeltme araçları',{exact:true}).click();
      assert.ok(await save.isDisabled());
      await page.getByText(/2\. basış karesine bak/).waitFor();
      await button('2. basış · kare 81').click();
      await current(80);
      // Joints: the close-up, a drag with a mouse and with a finger, undo, back to the model.
      await button('1. basış · kare 31').click();
      await current(30);
      const allAngles=page.getByRole('table',{name:'Vücut açıları'});
      for (const width of [360,960,390]) {
        await page.setViewportSize({width,height:844});
        assert.ok(await allAngles.evaluate(el=>el.offsetWidth<=el.parentElement.clientWidth),'all five columns fit at '+width);
        if(process.env.SPRINT_SCREENSHOTS) await page.screenshot({path:path.join(dir,'angles-'+width+'.png'),fullPage:true});
      }
      const review=page.locator('.sa-change'), canvas=page.locator('canvas');
      const before=await review.innerText();
      assert.match(before,/Gövde\s+-?\d+,\d°\s+Kaval/);
      await button('Noktaları düzelt').click();
      const reading=name=>page.locator('.sa-readings > div').filter({hasText:name}).locator('b').innerText();
      const degrees=async name=>parseFloat((await reading(name)).replace(',','.'));
      assert.equal(await save.count(),0,'one action at a time');
      assert.ok(await button('Geri al').isDisabled());
      // Screen position of a joint the fixture put at x, y of the 640 × 360 picture.
      const place=async(x,y)=>{
        const r=await canvas.boundingBox();
        const view=await page.evaluate(()=>{
          // All sixteen joints of frame 30, the same box as SprintGeometry.around.
          const body=window.pose30, box=SprintGeometry.around({p:body},640,360);
          return box;
        });
        return [r.x+(x-view.x)/view.w*r.width, r.y+(y-view.y)/view.h*r.height];
      };
      const box=await canvas.boundingBox();
      assert.ok(box.height>300 && box.y>=0 && box.y+box.height<=844,'the close-up is large and on screen: '+JSON.stringify(box));
      await screenshot('joints-phone');
      const shin=await degrees('Kaval'), knee=await degrees('Diz');
      // Frame 30, left side: hip 120/205, knee 102/245, ankle 102/315.
      const [kx,ky]=await place(102,245);
      await page.mouse.move(kx+8,ky+6);
      await page.mouse.down();
      await page.mouse.move(kx+9,ky+6);
      await page.mouse.up();
      assert.ok(await button('Geri al').isDisabled(),'selecting a joint is no correction');
      await page.getByText('Sol diz seçili',{exact:false}).waitFor();
      const [nx]=await place(132,245);
      await page.mouse.down();
      await page.mouse.move(kx+20,ky+6,{steps:3});
      await page.mouse.move(nx+9,ky+6,{steps:4});
      await page.mouse.up();
      // 30 px forward over a 70 px shank: atan(30/70).
      assert.ok(Math.abs(await degrees('Kaval')-shin-23.2)<1,'shin '+shin+' → '+await degrees('Kaval'));
      assert.notEqual(await degrees('Diz'),knee);
      assert.match(await page.locator('.sa-readings').innerText(),/Model/);
      await screenshot('joints-phone-moved');
      await button('Geri al').click();
      assert.equal(await degrees('Kaval'),shin);
      const cdp=await page.context().newCDPSession(page);
      const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});
      const scrolled=await page.evaluate(()=>scrollY);
      await touch('touchStart',kx,ky);
      for(const n of [5,10,20]) await touch('touchMove',kx+n,ky+n);
      await touch('touchEnd');
      assert.ok(await button('Geri al').isEnabled());
      assert.equal(await page.evaluate(()=>scrollY),scrolled,'the page must not scroll under the finger');
      assert.ok(await degrees('Kaval')>shin);
      await button('Modelin noktalarına dön').click();
      assert.equal(await degrees('Kaval'),shin);
      await page.mouse.move(kx,ky);
      await page.mouse.down();
      await page.mouse.move(nx,ky,{steps:4});
      await page.mouse.up();
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      await button('Bitti').click();
      await current(30);
      await page.getByText('Elle düzeltildi',{exact:false}).waitFor();
      assert.notEqual(await review.innerText(),before);
      assert.equal(await canvas.evaluate(c=>c.width),640,'back to the whole picture');
      // A joint the model lost is placed with one tap, on a wide screen.
      await page.setViewportSize({width:960,height:844});
      await button('4. kalkış · kare 213').click();
      await current(212);
      assert.match(await review.innerText(),/Kalça\s+—\s+Diz\s+—/);
      assert.match(await review.innerText(),/model eklemi bulamadı/);
      await button('Noktaları düzelt').click();
      await page.getByText('Bulunamayan',{exact:false}).waitFor();
      assert.equal(await reading('Diz'),'—');
      await screenshot('joints-tablet');
      await button('Sağ diz').click();
      await page.getByText('Sağ diz nerede',{exact:false}).waitFor();
      const wide=await canvas.boundingBox();
      await page.mouse.click(wide.x+wide.width*.55,wide.y+wide.height*.62);
      assert.ok(await degrees('Diz')>0 && await degrees('Kalça')>0 && await degrees('Uyluk açıklığı')>=0);
      assert.equal(await page.getByText('Bulunamayan',{exact:false}).count(),0);
      await screenshot('joints-tablet-placed');
      await button('Geri al').click();
      assert.equal(await reading('Diz'),'—');
      await button('Bitti').click();
      await page.setViewportSize({width:390,height:844});
      await button('2. basış · kare 81').click();
      await current(80);
      assert.equal(await page.getByText('Elle düzeltildi',{exact:false}).count(),0);
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      if(process.env.SPRINT_SCREENSHOTS) await page.screenshot({path:path.join(dir,'review-mobile.png'),fullPage:true});
      await save.click();
      const normal=await page.evaluate(()=>window.ath.tests[0].sprintAccel.trials[3]);
      assert.deepEqual(normal.marks, [30,62,80,112,130,162,180,212,230]);
      assert.equal(normal.reference,undefined);
      assert.deepEqual(normal.gates,[{m:10,s:1.93},{m:20,s:null}]);
      assert.deepEqual(normal.geometry.tape,[4,8]);
      assert.deepEqual(normal.auto.geometry.tape,[4,8]);
      assert.match(await page.locator('.sa-gates').innerText(),/0–10 m\s+1,920 s[\s\S]*0–20 m\s+—\s+Süre girilmedi/);
      assert.equal(normal.auto.mean.contact,normal.mean.contact);
      assert.deepEqual(normal.geometry.fixes.slice(0,2),[30,25]);
      assert.ok(Math.abs(normal.geometry.fixes[2]-132)<1.5 && Math.abs(normal.geometry.fixes[3]-245)<1.5);
      assert.ok(normal.geometry.steps[0].shin-normal.auto.geometry.steps[0].shin>20,'the model keeps its own angle');
      assert.deepEqual(normal.geometry.steps[1],normal.auto.geometry.steps[1]);
      assert.equal(normal.auto.geometry.fixes,undefined);
      await current(30);
      await screenshot('saved-phone');
      if(process.env.SPRINT_SCREENSHOTS) await page.screenshot({path:path.join(dir,'saved-full.png'),fullPage:true});
      await page.getByText('Ayrıntılar',{exact:true}).click();
      await page.getByRole('table',{name:'Ek ölçümler'}).waitFor();
      await page.locator('.sa-detail summary').filter({hasText:'3. deneme'}).click();
      await page.getByText('Noktaları elle düzeltilen anlar: 1. basış.').waitFor();
      // A result of an earlier version stays until the coach asks, and is kept after that.
      assert.equal(await button('Yeniden hesapla').count(),0);
      assert.equal(await page.getByText('Hesap sürümü farklı',{exact:false}).count(),0);
      await page.evaluate(()=>window.older());
      await page.getByText('bu test sürüm 0 ve '+normal.algo+' ile ölçüldü',{exact:false}).waitFor();
      await button('Yeniden hesapla').scrollIntoViewIfNeeded();
      if(process.env.SPRINT_SCREENSHOTS) await page.locator('.sa-card').screenshot({path:path.join(dir,'older-version.png')});
      assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
      await button('Yeniden hesapla').click();
      await page.getByText('Sürüm 0 sonucu',{exact:true}).waitFor();
      assert.equal(await button('Yeniden hesapla').count(),0);
      const renewed=await page.evaluate(()=>window.ath.tests[0].sprintAccel.trials[3]);
      assert.equal(renewed.algo,normal.algo);
      assert.deepEqual(renewed.marks,normal.marks);
      assert.deepEqual(renewed.geometry,normal.geometry);
      assert.deepEqual(renewed.auto,normal.auto);
      assert.deepEqual(renewed.samples,normal.samples);
      assert.deepEqual(renewed.before.map(r=>[r.algo,r.mean,r.geometry]),[[0,normal.mean,normal.geometry]]);
      await page.getByText('Ayrıntılar',{exact:true}).click();
      // Trial 1 was marked by hand, 2 and 3 by the model. An older day marked by hand is another method.
      assert.equal(await page.getByText('Ölçüm yöntemi farklı',{exact:false}).count(),0);
      await page.evaluate(()=>window.past());
      await page.getByText('bu testin kareleri karışık, öncekinin elle işaretlendi',{exact:false}).waitFor();
      for (const width of [360,390,768,960]){
        await page.setViewportSize({width,height:844});
        assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
        for (const el of [summary,bodyCard]) assert.ok(await el.evaluate(x=>x.scrollWidth<=x.clientWidth+1));
        assert.ok(await page.evaluate(()=>document.querySelector('.sa-when').getBoundingClientRect().bottom<=document.querySelector('.sa-gates').getBoundingClientRect().top));
        if(process.env.SPRINT_SCREENSHOTS) await page.locator('.sa-card').screenshot({path:path.join(dir,'card-'+width+'.png')});
      }
      await page.evaluate(()=>{
        const open=window.open.bind(window);
        window.open=(...args)=>{
          const popup=open(...args);
          popup.print=()=>window.printed=popup.document.body.innerHTML;
          return popup;
        };
      });
      const opened=page.waitForEvent('popup');
      await menu('PDF / Yazdır');
      const popup=await opened;
      const copy=await page.evaluate(()=>window.printed);
      assert.ok(copy.includes('Bu haftanın öncelikleri') && copy.includes('Test Sporcusu') && !/canvas|input|mp4/.test(copy));
      if (process.env.SPRINT_SCREENSHOTS) await popup.pdf({path:path.join(dir,'print.pdf'),format:'A4'});
      await popup.close();
      await button('Yeni deneme').click();
    }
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
