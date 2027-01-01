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
const heavy = !!process.env.SPRINT_HEAVY;
const blank = path.join(dir, 'empty.mp4');
const fixture = `
  export const FilesetResolver={forVisionTasks:async()=>({})};
  export class PoseLandmarker {
    static async createFromOptions(_,options) {
      if (!options.baseOptions.modelAssetPath.includes('pose_landmarker_heavy')) throw Error();
      return new PoseLandmarker();
    }
    detectForVideo(canvas,ms) {
      const i=Math.round(ms*240/1000), x=60+i*2;
      const pt=(x,y,v=.98)=>({x:x/640,y:y/360,visibility:v});
      const p=Array.from({length:33},()=>pt(x,90));
      for(let k=0;k<2;k++) {
        const ground=k?[[0,15],[80,112],[180,212]]:[[0,5],[30,62],[130,162],[230,262]];
        const dy=Math.min(...ground.map(([a,b])=>Math.max(a-i,i-b+1,0)));
        const y=330-Math.min(65,dy*4), dx=x+(k?18:-18);
        p[11+k]=pt(x+k*6,125); p[23+k]=pt(x+k*6,205);
        p[25+k]=pt(dx,245); p[27+k]=pt(dx,y-15);
        p[29+k]=pt(dx-12,y-2); p[31+k]=pt(dx+14,y,i===80 ? .45 : .98);
      }
      return {landmarks:[p]};
    }
    close(){}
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
      'const fmt=()=>"2026-01-01",makeTest=()=>({id:"d"}),parseD=x=>new Date(x);',
      'const wvDay=()=>null,athPainReports=()=>[],athPainNote=()=>null;',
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
    const screenshot=async name=>{
      if(process.env.SPRINT_SCREENSHOTS)await page.screenshot({path:path.join(dir,name+'.png'),fullPage:true});
    };
    await screenshot('empty');
    assert.ok(!await button('Eşikler').isVisible());
    await button('Yeni deneme').click();
    await screenshot('pick-file');
    const choose = page.locator('input[type=file]');
    await choose.setInputFiles(video);
    const calibrate = async () => {
      const canvas=page.locator('canvas');
      const r=await canvas.boundingBox();
      for (const x of [.065,.5,.935]) await canvas.click({position:{x:r.width*x,y:r.height*.85}});
      await page.getByText('✓ 0 · 3 · 6 m').waitFor();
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
    await page.getByText(/120 fps altında/).waitFor();
    assert.equal(await page.locator('.sa-events').count(),0);
    await button('Elle işaretle').click();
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
    await button('Elle işaretle').click();
    await page.getByLabel('Kare seç').press('End');
    await current(239);
    await button('Otomatik analize dön').click();
    await current(0);
    assert.equal(await button('Analiz et').count(),1);
    assert.ok(await button('Analiz et').isDisabled());
    if (heavy) {
      await choose.setInputFiles(blank);
      await current(0);
      await calibrate();
      page.setDefaultTimeout(60000);
      await page.getByLabel('0–10 m (s)').fill('1,92');
      await page.getByLabel('Çekim hızını onaylıyorum').check();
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
      await page.getByLabel('Çekim hızını onaylıyorum').check();
      await page.getByLabel('0–10 m (s)').fill('1,91');
      await screenshot('prepare-tablet');
      await calibrate();
      await page.getByLabel('Bağımsız doğrulama').check();
      await button('Sol').click();
      assert.ok(await button('Analiz et').isDisabled());
      for (const [n,i] of [31,62,80,112,130,162,180,212,230].entries()) {
        await page.locator('input[type=range]').evaluate((el, n) => {
          Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, n);
          el.dispatchEvent(new Event('input',{bubbles:true}));
        }, i);
        await current(i);
        await button((1+Math.floor(n/2))+(n%2?'. kalkışı işaretle':'. basışı işaretle')).click();
      }
      await page.getByLabel('Kareleri kontrol ettim').check();
      await button('Analiz et').click();
      await page.getByText(/kare bulundu/).or(page.getByRole('alert')).first().waitFor();
      assert.match(await page.locator('.sp-accel').innerText(),/Düşük güven/);
      assert.ok(await save.isDisabled());
      assert.equal(await page.getByRole('table',{name:'Sprint özeti'}).count(),0);
      await button('1. basış karesine git').click();
      await current(31);
      await button('Önceki kare').click();
      await current(30);
      await button('Önceki kare').click();
      await current(29);
      await button('1. basışı işaretle').click();
      await page.getByLabel('Kareleri kontrol ettim').check();
      if(process.env.SPRINT_SCREENSHOTS) await page.screenshot({path:path.join(dir,'review-auto.png'),fullPage:true});
      await save.click();
      const r=await page.evaluate(()=>window.ath.tests[0].sprintAccel.trials[2]);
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
      assert.equal(await summary.locator('tbody tr').count(),7);
      const replay=page.getByLabel('İskeletli tekrar');
      await button('5. TD').click();
      await current(230);
      assert.equal(await replay.getAttribute('data-frame'),'230');
      await button('1. TO').click();
      await current(62);
      await button('Yavaş oynat').click();
      await page.waitForFunction(()=>Number(document.querySelector('.sa-replay canvas').dataset.frame)>62);
      await button('Duraklat').click();
      await button('Tekrarı kapat').click();
      assert.equal(await replay.count(),0);
      await page.locator('.sa-attach > summary').click();
      const again=page.getByLabel('2. deneme videosunu yeniden seç');
      await again.setInputFiles(video);
      await page.getByRole('alert').filter({hasText:/eşleşmiyor/}).waitFor();
      await again.setInputFiles(highSpeed);
      await current(29);
      await page.getByText('Diğer araçlar',{exact:true}).click();
      await button('Eşikler').click();
      await page.getByLabel('Kaval açısı · TD alt sınır').fill('5');
      await button('Eşikleri kaydet').click();
      await page.getByRole('alert').waitFor();
      await page.getByLabel('Kaval açısı · TD üst sınır').fill('24');
      await page.getByLabel('En kısa adım / bacak').fill('1,50');
      await page.getByLabel('En düşük frekans (Hz)').fill('2');
      await button('Eşikleri kaydet').click();
      await summary.getByText(/Hedef altı/).waitFor();
      assert.equal(await page.evaluate(()=>window.ath.sprintThresholds.ratioMin),1.5);
      await page.getByText('Diğer araçlar',{exact:true}).click();
      await button('Doğrulama').click();
      await page.getByText(/1 \/ 15 video/).waitFor();
      await page.getByText('Test Sporcusu · 2026-01-01 · 2. deneme').click();
      await page.getByRole('table',{name:'Referans ve model kareleri'}).waitFor();
      assert.ok((await page.getByRole('table',{name:'Referans ve model kareleri'}).innerText()).includes('-1'));
      await button('Denemelere dön').click();
      await button('Yeni deneme').click();
      await page.setViewportSize({width:390,height:844});
      await choose.setInputFiles(highSpeed);
      await current(0);
      await screenshot('prepare-phone');
      await calibrate();
      await page.getByLabel('0–10 m (s)').fill('1,93');
      await page.getByLabel('Çekim hızını onaylıyorum').check();
      await screenshot('calibrated-phone');
      await button('Analiz et').click();
      await page.getByText(/9 \/ 9 kare bulundu/).waitFor();
      await current(30);
      await button('Bacakları değiştir').click();
      assert.equal(await button('Bacakları değiştir').getAttribute('aria-pressed'),'true');
      await button('Bacakları değiştir').click();
      assert.ok(await save.isDisabled());
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
      if(process.env.SPRINT_SCREENSHOTS) await page.screenshot({path:path.join(dir,'review-mobile.png'),fullPage:true});
      await page.getByLabel('Kareleri kontrol ettim').check();
      await save.click();
      const normal=await page.evaluate(()=>window.ath.tests[0].sprintAccel.trials[3]);
      assert.deepEqual(normal.marks, [30,62,80,112,130,162,180,212,230]);
      assert.equal(normal.reference,undefined);
      assert.equal(normal.auto.mean.contact,normal.mean.contact);
      await current(30);
      await screenshot('saved-phone');
      await page.getByText('Detay',{exact:true}).click();
      await page.getByRole('table',{name:'Ek ölçümler'}).waitFor();
      await page.getByText('Detay',{exact:true}).click();
      for (const width of [360,390,768,960]){
        await page.setViewportSize({width,height:844});
        assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
        assert.ok(await summary.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        assert.ok(await page.evaluate(()=>document.querySelector('.sa-identity').getBoundingClientRect().bottom<=document.querySelector('.sa-gates').getBoundingClientRect().top));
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
      await button('PDF / Yazdır').click();
      const popup=await opened;
      const copy=await page.evaluate(()=>window.printed);
      assert.ok(copy.includes('Bu hafta 2 öncelik') && !/canvas|input|mp4/.test(copy));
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
