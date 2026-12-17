// Local dist only. No backend writes: fixture state lives in an isolated React root.
const { ROUTES, libFile, FAKE_AUTH, playwright } = require('./smoke-test');
const fs = require('node:fs'),
  assert = require('node:assert/strict');
(async () => {
  const browser = await playwright().chromium.launch({ args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage({ serviceWorkers: 'block', locale: 'tr-TR' });
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => {
      console.error(e);
      errors.push(e.message);
    });
    page.on('console', (e) => {
      if (e.type() === 'error' && !/Failed to load|Firestore|net::ERR/.test(e.text()))
        console.error(e.text().slice(0, 300));
    });
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url === 'http://localhost/') return route.fulfill({ path: 'dist/index.html', contentType: 'text/html' });
      for (const [re, key] of ROUTES)
        if (re.test(url))
          return route.fulfill({
            contentType: 'text/javascript',
            headers: { 'access-control-allow-origin': '*' },
            body: fs.readFileSync(libFile(key), 'utf8') + (key === 'fbauth' ? FAKE_AUTH : ''),
          });
      return route.abort();
    });
    await page.goto('http://localhost/');
    await page.waitForSelector('.nav-item', { timeout: 30000 });
    await page.evaluate(() => {
      const root = document.createElement('main');
      document.body.replaceChildren(root);
      const team = makeDefaultTeam(),
        el = React.createElement;
      const athletes = Array.from({ length: 10 }, (_, i) => ({
        id: 'a' + i,
        name: 'Test ' + i,
        position: 'PG',
        sex: 'F',
        ageCategory: 'U16',
        dateOfBirth: '2010-01-01',
        days: {},
        tests: [1, 2].map((k) => ({
          id: 't' + i + k,
          protocol: 'P',
          protocolVersion: '1',
          device: 'D',
          conditions: 'C',
          date: '2026-01-0' + k,
          cmj: 30 + i + k,
          tTest: 10 + i,
          horizontalJump: 150 + i,
          dropJump: 1 + i / 10,
          battery: ['cmj', 'horizontalJump', 'dropJump', 'tTest'],
        })),
        measurements: [{ id: 'm', date: '2026-01-01', height: 180, weight: 70 }],
        injuries: [{ id: 'i', location: 'knee', status: 'Active', date: '2026-01-01' }],
        devPriorities: 'Önceki',
        constraints: 'Eski gözlem',
      }));
      function Fixture() {
        const [ath, set] = React.useState(athletes[0]);
        window.fixture = ath;
        window.setFixture = set;
        return el(AthleteDetail, {
          teams: [{ ...team, athletes: [ath, ...athletes.slice(1)] }],
          teamId: team.id,
          ath,
          setup: team.setup,
          weeks: [],
          teamDays: {},
          exercises: [],
          customTests: [],
          onBack: () => {},
          updAth: (id, patch) => set((a) => ({ ...a, ...(typeof patch === 'function' ? patch(a) : patch) })),
        });
      }
      ReactDOM.createRoot(root).render(el(Fixture));
    });
    const tabs = page.locator('.ath-tabs2 button');
    await tabs.first().waitFor();
    for (const width of [1440, 768, 375]) {
      await page.setViewportSize({ width, height: 900 });
      for (let i = 0; i < 5; i++) {
        await tabs.nth(i).click();
        await page.waitForTimeout(170);
        assert.equal(await page.locator('.pf2-cols').count(), i === 1 ? 1 : 0);
        if (i === 1) {
          assert.equal(await page.locator('.apd svg').count(), 1);
          if (process.env.AP_SHOTS)
            await page.screenshot({ path: process.env.AP_SHOTS + '/' + width + '.png', fullPage: true });
          assert.match(await page.locator('.apd table').innerText(), /P5\s*· N=10/);
          assert.equal(
            await page.locator('#ath-development-note').inputValue(),
            width === 1440 ? 'Önceki' : 'Yeni'
          );
          await page.locator('#ath-development-note').fill('Yeni');
          await page.locator('.apd tbody tr').first().click();
        }
        if (i === 0) {
          await page.locator('.hc-head').click();
          await page.locator('.hc-head').click();
        }
        if (i === 2) {
          await page.locator('.ath-cal-head .calm-seg button').first().click();
          await page.locator('.calw-grid').waitFor();
          await page.locator('.ath-cal-head .calm-seg button').last().click();
          await page.locator('.calm-month').waitFor();
        }
        if (i === 3) await page.locator('.body-grid').waitFor();
        if (i === 4) {
          await page.locator('.inj-sum').click();
          await page.locator('.inj-body').waitFor();
        }
        console.log(
          width,
          i,
          await page.evaluate(() => [
            document.documentElement.scrollWidth,
            ...[...document.querySelectorAll('.ath-detail *')]
              .filter(
                (x) =>
                  x.clientWidth && x.scrollWidth > x.clientWidth + 3 && getComputedStyle(x).overflowX === 'visible'
              )
              .map((x) => x.className)
              .slice(0, 9),
          ])
        );
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
        assert.equal(await page.evaluate(() => JSON.stringify(fixture.tests).includes('Yeni')), false);
      }
    }
    await tabs.nth(1).click();
    const screen = page.locator('.apd');
    await screen.locator('select').first().selectOption('custom');
    assert.equal(await screen.locator('svg').count(), 0);
    await screen.locator('select').first().selectOption('team');
    await screen.locator('tbody tr').filter({ hasText: 'CMJ' }).first().click();
    const add = screen.locator('summary').filter({ hasText: '+ Hedef ekle' });
    if (!(await add.evaluate((x) => x.parentElement.open))) await add.click();
    const goal = add.locator('..');
    await goal.locator('[name=name]').fill('Deneme');
    await goal.locator('[name=target]').fill('40');
    await goal.locator('[name=end]').fill('2030-12-01');
    await goal.locator('button').click();
    await page.waitForFunction(() => window.fixture.athletic?.goals?.length === 1);
    const suggestion = screen.getByRole('button', { name: 'Ekle', exact: true }).first();
    await suggestion.click();
    assert.equal(await page.evaluate(() => window.fixture.athletic.priorities), undefined);
    await screen.getByRole('button', { name: 'Kararı kaydet' }).first().click();
    await page.waitForFunction(() => window.fixture.athletic?.priorities?.length === 1);
    const initial = await page.evaluate(() => JSON.stringify(fixture.athletic.priorities));
    assert.equal(await page.evaluate(() => apPlanning(fixture, '2031-01-01').priorities.length), 1);
    await page.evaluate(() =>
      setFixture((a) => ({
        ...a,
        tests: [...a.tests, { ...a.tests[1], id: 'last', date: '2026-02-01', cmj: 36 }],
      }))
    );
    await page.waitForFunction(() => document.querySelector('.apd').innerText.includes('50%'));
    assert.equal(await page.evaluate(() => JSON.stringify(fixture.athletic.priorities)), initial);
    await screen.locator('summary').filter({ hasText: 'Değerlendirme geçmişi' }).click();
    await screen.getByRole('button', { name: 'Değerlendirmeyi kaydet' }).click();
    await page.waitForFunction(() => fixture.athletic.reports.length === 1);
    const snapshot = await page.evaluate(() => JSON.stringify(fixture.athletic.reports));
    const checker = await page.evaluate(() => {
      const state = { teams: [{ id: 'testroundtrip', athletes: [fixture] }] };
      const docs = smToDocs(state);
      return { issues: smCheckDocs(docs).issues, same: smCanon(smFromDocs(docs)) === smCanon(state) };
    });
    assert.deepEqual(checker, { issues: [], same: true });
    const approved = screen
      .locator('details')
      .filter({ has: page.locator('summary').filter({ hasText: /Birincil · Aktif/ }) })
      .last();
    await approved.locator('summary').first().click();
    await approved.locator('select[name=status]').selectOption('archive');
    await approved.getByRole('button', { name: 'Kararı kaydet' }).click();
    await page.waitForFunction(() => fixture.athletic.priorities[0].status === 'archive');
    assert.equal(await page.evaluate(() => apPlanning(fixture, '2029-01-01').priorities.length), 0);
    assert.equal(await page.evaluate(() => fixture.athletic.history[0].status), 'active');
    assert.equal(await page.evaluate(() => JSON.stringify(fixture.athletic.reports)), snapshot);
    await page.locator('.notes-add').click();
    assert.equal(await page.evaluate(() => fixture.constraintNotes[0].text), 'Eski gözlem');
    assert.equal(await page.evaluate(() => fixture.constraintNotes.length), 2);
    await page.evaluate(() => setFixture((a) => ({ ...a, tests: [], athletic: {} })));
    await page.waitForFunction(() => document.querySelector('.apd').innerText.includes('henüz ölçüm yok'));
    assert.equal(await screen.locator('svg').count(), 0);
    assert.deepEqual(errors, []);
    console.log('OK • custom cohort, goals, review gate, planner, updates, saved assessment, empty state');
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
