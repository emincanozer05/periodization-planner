/* Sprint kararları (src/app/409-sprint-rules.jsx): eşikler, etiketler, öncelik kuralları, sağ–sol farkı,
   metin denetimi. Uygulamanın kendi betiği yüklenir (tools/load-app.js). Sporcular uydurmadır. */
const assert = require('node:assert/strict');
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['SprintRules', 'setLang']);
A.setLang('tr');
const R = A.SprintRules;
let n = 0;
const check = (name, fn) => {
  try {
    fn();
    n++;
    console.log('  ok   ' + name);
  } catch (e) {
    console.log('  HATA ' + name + '\n       ' + e.message);
    process.exitCode = 1;
  }
};
const REF = '2030-06-30';
const near = (a, b, tol = 1e-6) => assert(Math.abs(a - b) < tol, a + ' ≠ ' + b);
let ids = 0;
const test = (date, t5, t10, t20, more) => ({
  id: 't' + ++ids, date,
  sprintSplits: { t5: t5 == null ? '' : String(t5), t10: t10 == null ? '' : String(t10) },
  sprint20m: { time: t20 == null ? '' : String(t20) }, ...more,
});
const run = (date, v, more) => ({
  id: 'r' + ++ids, date, trial: 1, protocol: 'Ayakta', front: 0, fps: 240, square: true, c: [200, 180, 160],
  v: { contact: 180, hz: 4.2, trunk1: 45, trunk3: 35, shin1: 50, shin2: 55, ...v }, ...more,
});
const two = (date, v, more) => [run(date, v, more), run(date, v, { ...more, trial: 2 })];
const ath = (o) => ({ id: 'a' + ++ids, name: 'Deneme Sporcu', sex: 'M', dateOfBirth: '2015-03-01',
  measurements: [{ date: '2030-01-05', height: '170' }], ...o });
const go = (a, others = []) => R.evaluate(a, R.team([a, ...others], REF));
const D = ['2030-02-01', '2030-04-01', '2030-06-01'];

check('günün en iyi süresi ve 10–20 m farkı okunur, metin sayılar kabul edilir', () => {
  const s = R.sessions(ath({ tests: [test(D[0], '1.10', '1,92', 3.3), test(D[0], 1.08, 1.95, null)] }));
  assert.equal(s.length, 1);
  assert.deepEqual([s[0].v.t05, s[0].v.t10, s[0].v.t1020], [1.08, 1.92, 1.38]);
});
check('ilk ölçümde hüküm yok', () => {
  const r = go(ath({ tests: [test(D[0], 1.1, 1.9, 3.2)] }));
  assert.equal(r.by.t10.label, 'first');
  assert.equal(r.top.length, 0);
  assert.equal(r.status, null);
  assert.match(r.text, /İlk ölçüm/);
});
check('0,03–0,05 sn fark: değişim yok', () => {
  for (const d of [0.03, 0.05, -0.05]) {
    const r = go(ath({ tests: [test(D[0], 1.1, 1.9, 3.2), test(D[1], 1.1, +(1.9 + d).toFixed(2), 3.2)] }));
    assert.equal(r.by.t10.label, 'same');
    assert.equal(r.top.length, 0);
  }
});
check('eşiği aşan fark: gelişti / geriledi, tek gerileme İZLE', () => {
  const up = go(ath({ tests: [test(D[0], 1.1, 1.95, 3.2), test(D[1], 1.1, 1.83, 3.08)] }));
  assert.equal(up.by.t10.label, 'up');
  assert.equal(up.status, 'ok');
  assert.match(up.text, /gerçekten gelişti \(−0,12 sn, eşik 0,09 sn\)/);
  const down = go(ath({ tests: [test(D[0], 1.1, 1.83, 3.1), test(D[1], 1.1, 1.95, 3.22)] }));
  assert.equal(down.by.t10.status, 'watch');
  assert.equal(down.top[0].code, 'find');
});
check('iki test üst üste gerileme ÖNCELİK, yeniden test 4–6 hafta', () => {
  const r = go(ath({ tests: [test(D[0], 1.1, 1.8, 3.1), test(D[1], 1.1, 1.92, 3.22), test(D[2], 1.1, 2.04, 3.34)] }));
  assert.equal(r.by.t10.status, 'first');
  assert.deepEqual([...r.weeks], [4, 6]);
  assert.deepEqual([...r.retest], ['2030-06-29', '2030-07-13']);
});
check('iki testte biriken düşüş izlenir', () => {
  const r = go(ath({ tests: [test(D[0], 1.1, 1.8, 3.1), test(D[1], 1.1, 1.86, 3.16), test(D[2], 1.1, 1.92, 3.22)] }));
  assert.equal(r.by.t10.label, 'same');
  assert.equal(r.by.t10.status, 'watch');
});
check('ağrı ya da düşük hazırlık varken gerileme hükme dönüşmez, gelişme etkilenmez', () => {
  const tests = [test(D[0], 1.1, 1.8, 3.1), test(D[1], 1.1, 1.95, 3.25)];
  for (const w of [{ pain: { knee: 2 }, readiness: 4 }, { readiness: 2 }]) {
    const r = go(ath({ tests, wellness: [{ date: D[1], ...w }] }));
    assert.equal(r.by.t10.label, 'unsure');
    assert(r.by.t10.context);
    assert.equal(r.top.length, 0);
    assert(!/ağrı|yorgun/.test(r.parent));
  }
  const up = go(ath({ tests: tests.map((t, i) => ({ ...tests[1 - i], date: t.date })), wellness: [{ date: D[1], readiness: 2 }] }));
  assert.equal(up.by.t10.label, 'up');
});
check('video: tek deneme, eğik kamera, düşük fps ve farklı duruş belirsizdir', () => {
  const label = (runs, k = 'trunk') => go(ath({ sprintRuns: runs })).by[k].label;
  assert.equal(label([run(D[0])]), 'unsure');
  assert.equal(label(two(D[0], {}, { square: false })), 'unsure');
  assert.equal(label(two(D[0], {}, { fps: 60 }), 'contact'), 'unsure');
  assert.equal(label(two(D[0], {}, { fps: 60 })), 'first');
  assert.equal(label([...two(D[0]), ...two(D[1], {}, { protocol: 'Üç nokta' })]), 'unsure');
  assert.equal(label([...two(D[0]), ...two(D[1])]), 'same');
});
check('video: süresi girilmişse en iyi iki deneme kullanılır', () => {
  const runs = [run(D[0], { contact: 300 }, { t10: 2.2 }), run(D[0], { contact: 180 }, { t10: 1.9 }), run(D[0], { contact: 190 }, { t10: 1.95 })];
  near(R.sessions(ath({ sprintRuns: runs }))[0].v.contact, 185);
});
check('açılarda 5°, temasta %19,6 eşik', () => {
  const r = go(ath({ sprintRuns: [...two(D[0]), ...two(D[1], { trunk1: 39, trunk3: 29, shin1: 54, shin2: 59, contact: 210 })] }));
  assert.equal(r.by.trunk.label, 'down');
  assert.equal(r.by.shin.label, 'same');
  near(r.by.contact.thr, 180 * 0.196, 0.01);
  assert.equal(r.by.contact.label, 'same');
});
check('uzayan temas: kızak; CMJ iyi ve frekans düşükse pliometri', () => {
  const runs = [...two(D[0]), ...two(D[1], { contact: 230, hz: 3.2 })];
  assert.equal(go(ath({ sprintRuns: runs })).top[0].code, 'sled');
  const jumps = [test(D[0], null, null, null, { cmj: '30' }), test(D[1], null, null, null, { cmj: '31' })];
  const r = go(ath({ sprintRuns: runs, tests: jumps }));
  assert.equal(r.top[0].code, 'plyo');
  assert.equal(r.top.length, 1);
  assert.deepEqual([...r.top[0].also], ['Adım frekansı']);
});
check('0–10 m iyi, 10–20 m geriledi: sprint hacmi', () => {
  const r = go(ath({ tests: [test(D[0], 1.1, 1.9, 3.2), test(D[1], 1.1, 1.9, 3.32)] }));
  assert.deepEqual(Array.from(r.top, (p) => p.code), ['volume']);
});
check('grubun yavaş ucu tek başına öncelik değil, neden ölçümü de aralık dışında olmalı', () => {
  const mates = [1.8, 1.82, 1.84, 1.86, 1.88].map((x) => ath({ tests: [test(D[2], 1.05, x, 3.1)] }));
  const tests = D.map((d) => test(d, 1.2, 2.1, 3.5));
  const alone = go(ath({ tests }), mates);
  assert(alone.by.t10.low);
  assert.equal(alone.by.t10.status, null);
  const runs = [...two(D[0]), ...two(D[1]), ...two(D[2], { trunk1: 37, trunk3: 27 })];
  const both = go(ath({ tests, sprintRuns: runs }), mates);
  assert.equal(both.by.t10.status, 'first');
  assert.equal(both.top[0].code, 'lean');
  // Olgunlaşma grubu bilinmiyorsa takımın tamamına kıyas yok.
  const unknown = go(ath({ sex: '', tests, sprintRuns: runs }), mates);
  assert.equal(unknown.by.t10.low, undefined);
  assert.equal(unknown.group.text, 'Cinsiyet eksik');
});
check('en fazla üç öncelik', () => {
  const v = { contact: 240, hz: 3, trunk1: 30, trunk3: 20, shin1: 70, shin2: 70 };
  const r = go(ath({ tests: [test(D[0], 1, 1.8, 3), test(D[1], 1.2, 2.1, 3.6)], sprintRuns: [...two(D[0]), ...two(D[1], v)] }));
  assert(r.top.length <= 3 && r.top.length > 0);
  assert.equal(new Set(r.top.map((p) => p.code)).size, r.top.length);
});
check('sağ–sol farkı: adım sırası ayıklanır, üç koşuldan ikisi İZLE', () => {
  assert.equal(R.sideGap({ front: 0, c: [200, 180, 160] }).pct, 0);
  assert.equal(R.sideGap({ front: 0, c: [200, 220, 160] }).side, 1);
  assert.equal(R.sideGap({ front: 1, c: [200, 220, 160] }).side, 0);
  assert.equal(R.sideGap({ front: 0, c: [200, null, 160] }), null);
  const c = { c: [200, 215, 160] };
  const once = go(ath({ sprintRuns: two(D[0], {}, c) }));
  assert.equal(once.by.contact.asym.met, 1);
  assert.equal(once.by.contact.status, null);
  const twice = go(ath({ sprintRuns: [...two(D[0], {}, c), ...two(D[1], {}, c)] }));
  assert.equal(twice.by.contact.asym.met, 2);
  assert.equal(twice.by.contact.status, 'watch');
  assert.equal(twice.top[0].code, 'find');
  const jump = [test(D[1], null, null, null, { lateralCmj: { right: '40', left: '50' } })];
  const backed = go(ath({ tests: jump, sprintRuns: [...two(D[0], {}, c), ...two(D[1], {}, c)] }));
  assert.equal(backed.by.contact.asym.met, 3);
  assert.equal(backed.top[0].code, 'unilateral');
});
check('kendi TE: 15 sporcu 48–72 saat arayla ölçülünce literatür eşiği bırakılır', () => {
  const pair = (d) => ath({ tests: [test('2030-05-01', 1.1, 1.9, 3.2), test('2030-05-03', 1.1, +(1.9 + d).toFixed(3), 3.2)] });
  const list = Array.from({ length: 15 }, (_, i) => pair(i % 2 ? 0.02 : -0.02));
  assert.equal(R.team(list.slice(1), REF).te.t10, undefined);
  const ctx = R.team(list, REF);
  assert(ctx.te.t10 > 0.01 && ctx.te.t10 < 0.02);
  const r = R.evaluate(list[0], ctx);
  assert(r.by.t10.own && r.by.t10.thr < 0.05);
});
check('olgunlaşma: Moore, yetişkin ve eksik bilgi', () => {
  near(R.moore('M', 14, 170), -7.999994 + 0.0036124 * 14 * 170);
  assert.equal(R.moore('', 14, 170), null);
  assert.equal(R.maturity(ath({ dateOfBirth: '2000-01-01' }), REF).id, 'adult');
  assert.equal(R.maturity(ath({ dateOfBirth: '' }), REF).text, 'Doğum tarihi eksik');
  assert.equal(R.maturity(ath({ measurements: [] }), REF).text, 'Boy ölçümü eksik');
  assert.equal(R.maturity(ath({}), REF).id, 'post');
});
check('hazır metinler kendi denetiminden geçer, aile metni kıyas ve sağlık bilgisi içermez', () => {
  const v = { contact: 230, hz: 3.2 };
  const list = [
    ath({ tests: [test(D[0], 1.1, 1.9, 3.2)] }),
    ath({ tests: [test(D[0], 1.1, 1.95, 3.2), test(D[1], 1.1, 1.83, 3.08)] }),
    ath({ tests: [test(D[0], 1.1, 1.8, 3.1), test(D[1], 1.1, 1.92, 3.22), test(D[2], 1.1, 2.04, 3.34)] }),
    ath({ tests: [test(D[0], 1.1, 1.8, 3.1), test(D[1], 1.1, 1.95, 3.25)], sprintRuns: [...two(D[0]), ...two(D[1], v)] }),
  ];
  for (const a of list) {
    const r = go(a);
    const out = R.check(JSON.stringify({ tek_cumle: r.text, veli_metni: r.parent, oncelikler: R.findings(r).oncelikler }), r);
    assert(out.ok, out.why + ' | ' + r.text + ' | ' + r.parent);
    assert(!/ağrı|grup|takım|sakat|risk/i.test(r.parent));
  }
});
check('yapay zekâ yanıtı: uydurma sayı, yasak söz, değişen öncelik ve ters yön reddedilir', () => {
  const r = go(ath({ name: 'Gizli Ad', tests: [test(D[0], 1.1, 1.8, 3.1), test(D[1], 1.1, 1.95, 3.25)], wellness: [{ date: D[0], pain: { knee: 1 } }] }));
  const facts = R.findings(r);
  assert(!JSON.stringify(facts).includes('Gizli'));
  assert(!/ağrı|knee|pain/.test(JSON.stringify(facts)));
  const say = (o) => R.check(JSON.stringify({ tek_cumle: '0–10 m 1,95 sn, önceki 1,80 sn.', veli_metni: '10 metreyi 1,95 saniyede koştu.', oncelikler: facts.oncelikler, ...o }), r);
  assert(say({}).ok, say({}).why);
  assert(R.check('```json\n' + JSON.stringify({ tek_cumle: 'Tamam.', veli_metni: 'Tamam.', oncelikler: facts.oncelikler }) + '\n```', r).ok);
  assert.match(say({ tek_cumle: '0–10 m 1,97 sn.' }).why, /olmayan sayı/);
  assert.match(say({ veli_metni: 'Sakatlanma ihtimali var.' }).why, /ifade/);
  assert.match(say({ tek_cumle: 'Kesin sonuç.' }).why, /ifade/);
  assert.match(say({ oncelikler: [] }).why, /Öncelikler/);
  assert.match(say({ tek_cumle: '0–10 m gelişti.' }).why, /gelişme yok/);
  assert(!R.check('merhaba', r).ok);
});
check('onay sonuca bağlıdır', () => {
  const a = ath({ tests: [test(D[0], 1.1, 1.9, 3.2)] });
  const s = R.stamp(go(a));
  assert.equal(s, R.stamp(go({ ...a })));
  assert.notEqual(s, R.stamp(go({ ...a, tests: [...a.tests, test(D[1], 1.1, 1.7, 3)] })));
});
check('boş kayıtlar hata vermez', () => {
  const r = go({ id: 'x', name: 'Boş' });
  assert.equal(r.count, 0);
  assert.equal(r.parent, '');
});
console.log(process.exitCode ? 'Sprint kararları: HATA' : `Sprint kararları: ${n} denetim tamam`);
// Uygulamanın zamanlayıcıları süreci açık tutar.
process.exit(process.exitCode || 0);
