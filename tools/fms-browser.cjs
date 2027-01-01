// FMS pictures in a real browser with the whole app code: upload, tools, dragging, zoom, labels,
// saving, comparison, deleting. Cloud storage is a stand-in that keeps the uploaded bytes.
// NODE_PATH needs react, react-dom and playwright. FMS_WIDTH: 390, 820 or 1360. FMS_SCREENSHOTS=<folder> saves pictures.
const { chromium } = require('playwright');
const path = require('node:path');
const assert = require('node:assert/strict');
const { readPart } = require('../assemble');
const babel = require('@babel/standalone');
const width = Number(process.env.FMS_WIDTH || 390), shots = process.env.FMS_SCREENSHOTS;
const parts = require('../src/manifest.json');

(async () => {
  const code = babel.transform(parts.filter((p) => p.startsWith('app/') && !p.includes('700-boot')).map(readPart).join('\n') + `
    window.__mount = () => {
      REPORT_LANG = 'tr';
      const blank = (id, date) => ({ ...makeTest(), id, date, battery: FMS_PART_IDS });
      const saved = JSON.parse(sessionStorage.ath || 'null');
      const start = saved || { id: 'a1', wellness: [], injuries: [], name: 'Test Sporcusu', tests: [
        { ...blank('t1', '2026-01-10'), fms: { deepSquat: '2', photos: { deepSquat: { front: window.__pic } } } },
        { ...blank('t2', '2026-06-10'), fms: { deepSquat: '2' } }] };
      function Root() {
        const [ath, setAth] = useState(start), [at, setAt] = useState('profile');
        window.ath = ath; window.show = setAt; sessionStorage.ath = JSON.stringify(ath);
        const updAth = (id, f) => setAth((a) => ({ ...a, ...(typeof f === 'function' ? f(a) : f) }));
        const upd = (id, f) => updAth('a1', (a) => ({ tests: a.tests.map((t) => (t.id === id ? { ...t, ...(typeof f === 'function' ? f(t) : f) } : t)) }));
        return at === 'profile' ? <FmsResults ath={ath} updAth={updAth} />
          : <div className="ts-wrap">{FMS_ITEMS.map((it) => <FmsPartCard key={at + it.id} item={it} test={ath.tests.find((t) => t.id === at)} ath={ath} onUpdate={(f) => upd(at, f)} onRemove={() => {}} />)}</div>;
      }
      ReactDOM.createRoot(document.getElementById('app')).render(<Root />);
    };`, { presets: ['react'], compact: true }).code;
  const css = parts.filter((p) => p.endsWith('.css')).map(readPart).join('\n');
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM });
  try {
    const page = await browser.newPage({ viewport: { width, height: width < 700 ? 844 : 900 }, deviceScaleFactor: shots ? 2 : 1, hasTouch: width < 1000, acceptDownloads: false });
    const errors = [], dialogs = [];
    let answer = true;
    page.on('pageerror', (e) => (errors.push(e.message), console.error(e.message)));
    page.on('dialog', (d) => (dialogs.push(d.message()), answer ? d.accept() : d.dismiss()));
    page.setDefaultTimeout(6000);
    await page.route('**/*', (r) => r.request().url() === 'http://localhost/'
      ? r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<!doctype html><html data-theme="dark"><meta name="viewport" content="width=device-width"><body style="margin:0"><div id="app"></div>' }) : r.abort());
    const load = async () => {
      await page.goto('http://localhost/');
      await page.evaluate(() => {
        window.__files = {};
        window.Chart = { register() {}, defaults: { font: {}, plugins: {} } };
        const ref = (path) => ({ child: ref, put: (blob) => { window.__files[path] = blob; return { on: (_, progress, no, ok) => { progress({ bytesTransferred: 1, totalBytes: 1 }); setTimeout(ok); } }; }, getDownloadURL: async () => URL.createObjectURL(window.__files[path]) });
        window.firebase = { apps: [{}], auth: Object.assign(() => ({ currentUser: { uid: 'u1' }, onAuthStateChanged() {} }), {}), firestore: () => ({}), storage: () => ({ ref: () => ref('') }) };
        const c = Object.assign(document.createElement('canvas'), { width: 300, height: 200 });
        c.getContext('2d').fillRect(0, 0, 300, 200);
        window.__pic = c.toDataURL('image/png');
      });
      for (const name of ['react', 'react-dom'])
        await page.addScriptTag({ path: path.join(path.dirname(require.resolve(name)), 'umd', name + '.production.min.js') });
      await page.addStyleTag({ content: css });
      await page.addScriptTag({ content: code });
      await page.evaluate(() => window.__mount());
    };
    await load();
    const button = (name, in_ = page) => in_.getByRole('button', { name, exact: true });
    const shot = async (name, full) => shots && page.screenshot({ path: path.join(shots, 'fms-' + name + '-' + width + '.png'), fullPage: !!full });
    const fits = async (where) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), where + ' must not scroll sideways');
    const fms = (i) => page.evaluate((n) => window.ath.tests[n].fms, i);
    // A portrait picture with lines at known places, larger than any resized copy.
    const picture = Buffer.from(await page.evaluate(() => {
      const c = Object.assign(document.createElement('canvas'), { width: 1200, height: 1600 }), x = c.getContext('2d');
      x.fillStyle = '#54616b'; x.fillRect(0, 0, 1200, 1600);
      x.strokeStyle = '#dfe6ea'; x.lineWidth = 26; x.lineCap = 'round';
      x.beginPath(); x.moveTo(520, 360); x.lineTo(450, 800); x.lineTo(700, 1060); x.lineTo(560, 1420); x.lineTo(760, 1450); x.stroke();
      x.beginPath(); x.arc(545, 260, 70, 0, 7); x.stroke();
      return c.toDataURL('image/png').split(',')[1];
    }), 'base64');

    // Everything is in the FMS section of the athlete's Athletic Profile tab.
    const squat = page.locator('.fmr'), moves = page.getByRole('group', { name: 'FMS hareketi seç' }).getByRole('button');
    const at = (date) => page.getByRole('group', { name: 'FMS testi seç' }).getByRole('button', { name: date }).click();
    await at('10/01/2026');
    assert.equal(await moves.count(), 7);
    for (let i = 6; i >= 0; i--) {
      await moves.nth(i).click();
      assert.equal(await page.locator('.fma-slot').count(), 3, 'three places per movement');
    }
    assert.equal(await squat.locator('.fma-pic img').count(), 1, 'the photo saved earlier is still there');
    assert.deepEqual(await squat.getByLabel('Çekim yönü').evaluateAll((x) => x.map((s) => s.value)), ['front', 'side', 'back']);
    await fits('profile');
    const slot = squat.locator('.fma-slot').nth(1);
    await slot.locator('input[type=file]').setInputFiles({ name: 'bad.png', mimeType: 'image/png', buffer: Buffer.from('x') });
    await slot.getByRole('alert').waitFor();
    await slot.locator('input[type=file]').setInputFiles({ name: 'Yan.png', mimeType: 'image/png', buffer: picture });
    await squat.locator('.fma-pic img').nth(1).waitFor();
    const first = (await fms(0)).shots[0];
    assert.deepEqual([first.move, first.view, first.side, first.w, first.h], ['deepSquat', 'side', '', 1200, 1600]);
    const kept = await page.evaluate(async (src) => [...new Uint8Array(await (await fetch(src)).arrayBuffer())], first.src);
    assert.ok(Buffer.from(kept).equals(picture), 'the original file is stored byte for byte');
    assert.notEqual(first.sm, first.src);
    await shot('1-profile', true);

    // The workspace.
    const open = async () => { await squat.getByRole('button', { name: 'Yan görünüm — Ölçüm yap' }).click(); await page.locator('.fma-canvas svg').waitFor(); };
    await open();
    const canvas = page.locator('.fma-canvas'), stage = page.locator('.fma-stage');
    const tap = async (x, y) => { const r = await canvas.boundingBox(); await page.mouse.click(r.x + (x / 1200) * r.width, r.y + (y / 1600) * r.height); };
    const draw = async (tool, pts) => { await button(tool).click(); await stage.scrollIntoViewIfNeeded(); for (const [x, y] of pts) await tap(x, y); };
    const last = async () => (await fms(0)).measures.at(-1);
    const near = (a, b, e = 0.7) => assert.ok(a != null && Math.abs(a - b) <= e, a + ' instead of ' + b);
    const deg = (x) => (x * 180) / Math.PI;
    const inside = (a, v, b) => { const p = Math.atan2(a[1] - v[1], a[0] - v[0]), q = Math.atan2(b[1] - v[1], b[0] - v[0]); const d = Math.abs(deg(p - q)) % 360; return d > 180 ? 360 - d : d; };
    const hip = [450, 800], knee = [700, 1060], ankle = [560, 1420];
    await draw('Açı', [hip, knee, ankle]);
    near((await last()).value, inside(hip, knee, ankle));
    const form = page.getByRole('region', { name: 'Seçili ölçüm' });
    await form.getByLabel('Anatomik bölge').selectOption('knee');
    await form.getByLabel('Taraf').selectOption('left');
    await form.getByLabel('Ölçüm adı').selectOption('flex');
    await form.getByLabel('Not').fill('Deneme notu');
    await form.getByRole('heading', { name: 'Sol diz — Fleksiyon' }).waitFor();
    await page.waitForFunction(() => window.ath.tests[0].fms.measures[0].note === 'Deneme notu');
    await stage.scrollIntoViewIfNeeded();
    await shot('2-studio');
    await fits('workspace');

    // Drag a point: the value follows while the finger is still down, the record changes once it is up.
    const onPicture = () => page.locator('.fma-m.on text').textContent();
    const before = (await last()).value;
    let r = await canvas.boundingBox();
    const px = (p) => [r.x + (p[0] / 1200) * r.width, r.y + (p[1] / 1600) * r.height];
    const moved = [800, 1360];
    await page.mouse.move(...px(ankle));
    await page.mouse.down();
    await page.mouse.move(...px([700, 1400]), { steps: 3 });
    const halfway = await onPicture();
    await page.mouse.move(...px(moved), { steps: 3 });
    const live = await onPicture();
    assert.notEqual(halfway, live);
    assert.equal((await last()).value, before);
    await page.mouse.up();
    await page.waitForFunction((v) => window.ath.tests[0].fms.measures[0].value !== v, before);
    near((await last()).value, inside(hip, knee, moved));
    assert.equal(live, (await last()).value.toFixed(1).replace('.', ',') + '°');

    // Zoom, pan and another window size leave points and values alone.
    const still = JSON.stringify((await fms(0)).measures);
    const spotOf = () => page.locator('.fma-m circle:last-child').nth(1).evaluate((c) => { const a = c.getBoundingClientRect(), b = document.querySelector('.fma-canvas').getBoundingClientRect(); return [(a.x + a.width / 2 - b.x) / b.width, (a.y + a.height / 2 - b.y) / b.height]; });
    const wanted = await spotOf();
    for (let i = 0; i < 3; i++) await button('Yakınlaştır').click();
    r = await stage.boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + 30);
    await page.mouse.down();
    await page.mouse.move(r.x + r.width / 2 + 60, r.y + 120, { steps: 4 });
    await page.mouse.up();
    await page.mouse.wheel(0, -200);
    for (const [w, h] of [[1100, 700], [420, 800], [width, width < 700 ? 844 : 900]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(60);
      const now = await spotOf();
      near(now[0], wanted[0], 0.002);
      near(now[1], wanted[1], 0.002);
      assert.equal(await onPicture(), live);
    }
    assert.equal(JSON.stringify((await fms(0)).measures), still);
    // Points placed while zoomed in land where they were put.
    await button('Görseli sığdır').click();
    await button('Yakınlaştır').click();
    await draw('Dikey eğim', [[600, 900], [650, 700]]);
    near((await last()).value, deg(Math.atan2(50, 200)));
    near((await last()).pts[0], 0.5, 0.003);
    await button('Görseli sığdır').click();

    await draw('Yatay eğim', [[300, 900], [900, 800]]);
    near((await last()).value, deg(Math.atan2(100, 600)));
    await page.getByText('görselde sağ uç yüksek').first().waitFor();
    await draw('İki çizgi arası', [[520, 360], [450, 800], [700, 1060], [560, 1420]]);
    near((await last()).value, Math.abs(deg(Math.atan2(70, 440)) - deg(Math.atan2(140, 360))));
    await draw('Referans çizgisi', [[600, 200], [600, 1500]]);
    assert.equal((await last()).value, null);
    await draw('Anatomik nokta', [[450, 800]]);
    await form.getByLabel('Anatomik bölge').selectOption('pelvis');
    await form.getByLabel('Özel ad').fill('Trokanter');
    await form.getByRole('heading', { name: 'Pelvis — Trokanter' }).waitFor();
    await draw('Mesafe', [[300, 1000], [300, 1300]]);
    assert.equal((await last()).value, null, 'no distance without a calibration');
    await draw('Kalibrasyon', [[200, 1550], [800, 1550]]);
    await page.getByLabel('Çizginin gerçek uzunluğu (cm)').fill('60');
    await page.waitForFunction(() => window.ath.tests[0].fms.measures.at(-1).value != null);
    near((await last()).value, 30, 0.4);
    assert.equal((await fms(0)).measures.length, 7);
    await stage.scrollIntoViewIfNeeded();
    await shot('3-all');

    // Hide, show, delete.
    const row = (name) => page.locator('.fma-list button').filter({ hasText: name });
    const drawn = () => page.locator('.fma-m').count();
    await row('Referans çizgisi').click();
    await button('Gizle').click();
    await row('Referans çizgisi').click();
    assert.equal(await drawn(), 6);
    await row('Mesafe').click();
    await button('Ölçümü sil').click();
    assert.equal((await fms(0)).measures.length, 6);
    await button('Görselde göster').click();
    assert.equal(await drawn(), 0);
    await button('Görselde göster').click();
    await page.keyboard.press('Escape');
    await page.locator('.fma').waitFor({ state: 'detached' });
    assert.equal((await fms(0)).deepSquat, '2', 'the official score is not touched');

    // Open again from the saved record: the same lines, still editable.
    const saved = JSON.stringify((await fms(0)).measures);
    await at('10/06/2026');
    assert.equal(await squat.locator('.fma-pic img').count(), 0);
    await at('10/01/2026');
    await open();
    await row('Sol diz — Fleksiyon').click();
    assert.equal(await onPicture(), live);
    assert.equal(JSON.stringify((await fms(0)).measures), saved);
    await button('Bitti').click();

    // The next test: same measurement on both sides, compared with the earlier one.
    await at('10/06/2026');
    await squat.locator('.fma-slot').nth(1).locator('input[type=file]').setInputFiles({ name: 'Yan.png', mimeType: 'image/png', buffer: picture });
    await open();
    for (const [side, foot] of [['left', [560, 1420]], ['right', [640, 1420]]]) {
      await draw('Açı', [hip, knee, foot]);
      await form.getByLabel('Anatomik bölge').selectOption('knee');
      await form.getByLabel('Ölçüm adı').selectOption('flex');
      await form.getByLabel('Taraf').selectOption(side);
    }
    await draw('Açı', [hip, knee, ankle]);
    await button('Bitti').click();
    const check = async (where) => {
      const [a, b] = [(await fms(0)).measures[0].value, (await fms(1)).measures];
      const [left, right] = b.map((m) => m.value), tr = (v) => v.toFixed(1).replace('.', ',') + '°', signed = (v) => (v > 0 ? '+' : '−') + tr(Math.abs(Math.round(v * 10) / 10));
      const cells = async (name) => (await where.locator('tr').filter({ hasText: name }).locator('td').allInnerTexts()).map((x) => x.trim());
      assert.deepEqual(await cells('Sol diz — Fleksiyon'), ['10/01/2026', tr(a), '10/06/2026', tr(left), signed(left - a), signed(right - left)]);
      assert.deepEqual((await cells('Sağ diz — Fleksiyon')).slice(0, 4), ['—', '—', '10/06/2026', tr(right)]);
      assert.match(await where.innerText(), /1 ölçümde bölge etiketi yok/);
      assert.doesNotMatch(await where.innerText(), /risk/i);
    };
    await check(page.locator('.fma-cmp'));
    await fits('comparison');
    await shot('4-compare', true);
    await open();
    await row('Sağ diz').click();
    await button('Ölçümü sil').click();
    await button('Bitti').click();
    assert.equal((await fms(1)).measures.length, 2);

    // A picture goes only after a yes, and takes its measurements along.
    await at('10/01/2026');
    answer = false;
    await squat.locator('.fma-slot').nth(1).getByRole('button', { name: 'Sil' }).click();
    assert.equal((await fms(0)).shots.length, 1);
    answer = true;
    await squat.locator('.fma-slot').nth(1).getByRole('button', { name: 'Sil' }).click();
    await page.waitForFunction(() => !window.ath.tests[0].fms.shots.length);
    assert.equal((await fms(0)).measures.length, 0);
    assert.ok((await fms(0)).photos.deepSquat.front, 'the other photo stays');
    // The photo from before this layer can be relabelled and measured.
    await squat.locator('.fma-slot').first().getByLabel('Çekim yönü').selectOption('back');
    await page.waitForFunction(() => window.ath.tests[0].fms.shots[0]?.view === 'back');
    await squat.getByRole('button', { name: 'Arka görünüm — Ölçüm yap' }).click();
    await button('Açı').click();
    await stage.scrollIntoViewIfNeeded();
    r = await canvas.boundingBox();
    for (const [x, y] of [[0.5, 0.2], [0.5, 0.8], [0.9, 0.8]]) await page.mouse.click(r.x + x * r.width, r.y + y * r.height);
    await page.waitForFunction(() => window.ath.tests[0].fms.measures.length === 1);
    near((await fms(0)).measures[0].value, 90);
    assert.deepEqual([(await fms(0)).shots[0].w, (await fms(0)).shots[0].h], [300, 200]);
    await button('Bitti').click();

    // The test screen keeps its two Deep Squat photos, nothing else was added there.
    await page.evaluate(() => window.show('t1'));
    const cards = page.locator('.tcard-fms');
    await cards.nth(6).waitFor();
    assert.equal(await cards.count(), 7);
    assert.equal(await page.locator('.mk-up').count(), 2);
    assert.equal(await page.locator('.fma-slot, .fma-cmp').count(), 0);
    await page.evaluate(() => window.show('profile'));

    // A day without a test: the record is made with the first image, not before.
    await page.getByLabel('Test tarihi').fill('2026-08-20');
    await button('Bu tarihe görsel ekle').click();
    assert.equal(await page.evaluate(() => window.ath.tests.length), 2);
    await moves.nth(1).click();
    const fresh = page.locator('.fma-slot').nth(2);
    await fresh.getByLabel('Taraf').selectOption('right');
    await fresh.locator('input[type=file]').setInputFiles({ name: 'Arka.png', mimeType: 'image/png', buffer: picture });
    await page.waitForFunction(() => window.ath.tests.length === 3);
    const made = await page.evaluate(() => window.ath.tests[2]);
    assert.deepEqual([made.date, made.fms.shots.map((s) => [s.move, s.view, s.side])], ['2026-08-20', [['hurdleStep', 'back', 'right']]]);
    await page.getByRole('button', { name: 'Arka görünüm · Sağ — Ölçüm yap' }).waitFor();
    assert.deepEqual(errors, []);
    console.log('FMS ' + width + ' px: upload, tools, drag, zoom, labels, save, comparison and delete OK');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
