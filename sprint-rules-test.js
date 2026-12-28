/* Sprint kararları (src/app/409-sprint-rules.jsx, sayılar 409-sprint-config.jsx): eşik, etiket, seviye, yorum
   kuralları, kayıt, metin denetimi. Uygulamanın kendi betiği yüklenir (tools/load-app.js). Sporcular uydurmadır. */
const assert = require('node:assert/strict');
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['SprintRules', 'SPRINT_CFG', 'setLang']);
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
const P = { start: 0.5, gates: 'Tek ışınlı', surface: 'Parke' };
// Test kaydı. trials: [[t5, t10, t20], ...]; proto null ise #937 öncesi gibi yalın kayıt.
const old = (date, t5, t10, t20, more) => ({
  id: 't' + ++ids, date,
  sprintSplits: { t5: t5 == null ? '' : String(t5), t10: t10 == null ? '' : String(t10) },
  sprint20m: { time: t20 == null ? '' : String(t20) }, ...more,
});
const lab = (date, trials, more, proto = P) => ({
  id: 't' + ++ids, date,
  sprintLab: { v: 1, protocol: proto, retest: false, trials: trials.map(([t5, t10, t20, valid = true], i) => ({ id: i, t5, t10, t20, valid })) },
  ...more,
});
const run = (date, v, more) => ({
  id: 'r' + ++ids, date, trial: 1, protocol: 'Ayakta', start: 0.5, surface: 'Parke', front: 0, fps: 240, square: true,
  v: { contact: 180, hz: 4.2, trunk1: 45, trunk3: 35, shin1: 50, shin2: 55, ...v }, ...more,
});
const two = (date, v, more) => [run(date, v, more), run(date, v, { ...more, trial: 2 })];
const ath = (o) => ({ id: 'a' + ++ids, name: 'Deneme Sporcu', sex: 'M', dateOfBirth: '2012-09-01',
  measurements: [{ date: '2030-01-05', height: '180' }], ...o });
const go = (a, others = []) => R.evaluate(a, R.team([a, ...others], REF));
const D = ['2030-02-01', '2030-04-01', '2030-06-01'];
const codes = (r) => Array.from(r.top, (p) => p.code);
// Yedi arkadaş: 0–5 m 1,00–1,12, 0–10 m 1,80–1,92, 10–20 m 1,20. Video normal aralıkta.
const mates = (count = 9, more = () => ({})) =>
  Array.from({ length: count }, (_, i) => {
    const k = i * 0.015;
    return ath({
      tests: [lab(D[2], [[1 + k, 1.8 + k, 3 + k + i * 0.01]], { cmj: String(30 + i), squatJump: '28' })],
      sprintRuns: two(D[2], { contact: 160 + 4 * i, hz: 4 + i * 0.05, trunk1: 40 + i, trunk3: 30 + i, shin1: 45 + i, shin2: 50 + i }),
      ...more(i),
    });
  });

check('eşik: TE 0,04 ve küçük SWC → 0,111 sn; 2,13 → 2,03 net değişim yok, 2,13 → 2,00 gelişti', () => {
  const thr = R.limit(0.04, 0.02),
    m = R.metric('t10');
  near(thr, 0.111, 0.0005);
  assert.equal(R.verdict(m, 2.03 - 2.13, thr), 'same');
  assert.equal(R.verdict(m, 2.0 - 2.13, thr), 'up');
  assert.equal(R.verdict(m, 2.13 - 2.0, thr), 'down');
  assert.equal(R.verdict(m, thr, thr), 'down');
  near(R.limit(0.04, 0.2), 0.2);
});
check('eşik kaynağı yoksa GELİŞTİ ya da GERİLEDİ çıkmaz', () => {
  assert.equal(R.limit(null, 0.1), null);
  assert.equal(R.verdict(R.metric('t05'), -5, null), 'unsure');
  const r = go(ath({
    tests: [lab(D[0], [[1.3, 2.2, 3.9]]), lab(D[1], [[1.0, 2.18, 3.4]])],
    sprintRuns: [...two(D[0]), ...two(D[1], { contact: 300, hz: 2 })],
  }));
  for (const id of ['t05', 't1020', 'contact', 'hz']) {
    assert.equal(r.by[id].label, 'unsure', id);
    assert.equal(r.by[id].why, 'Eşik yok');
    assert.equal(r.by[id].thr, null);
  }
});
check('önceki test yoksa başlangıç değeri', () => {
  const r = go(ath({ tests: [lab(D[0], [[1.1, 1.9, 3.2]])], sprintRuns: [run(D[0])] }));
  for (const x of r.rows) assert.equal(x.label, 'first', x.id);
  assert.match(r.by.trunk1.why, /1\/2/);
  assert.equal(R.LABELS.first.text, 'BAŞLANGIÇ DEĞERİ');
  assert.equal(r.top.length, 0);
});
check('tek video denemesinde açı değişimi belirsiz', () => {
  const r = go(ath({ sprintRuns: [...two(D[0]), run(D[1], { trunk1: 20 })] }));
  assert.equal(r.by.trunk1.label, 'unsure');
  assert.match(r.by.trunk1.why, /Yetersiz deneme/);
  const back = go(ath({ sprintRuns: [run(D[0]), ...two(D[1], { trunk1: 20 })] }));
  assert.equal(back.by.trunk1.label, 'unsure');
});
check('açılar: 5° eşik, iyi–kötü yok, eğik kamera belirsiz', () => {
  const r = go(ath({ sprintRuns: [...two(D[0]), ...two(D[1], { trunk1: 50, trunk3: 30.1, shin1: 55, shin2: 49 })] }));
  assert.equal(r.by.trunk1.label, 'lean');
  assert.equal(r.by.trunk3.label, 'same');
  assert.equal(r.by.shin1.label, 'upright');
  assert.equal(r.by.shin2.label, 'lean');
  assert.equal(r.top.length, 0);
  assert.equal(r.by.trunk1.status, 'watch');
  const tilted = go(ath({ sprintRuns: two(D[0], {}, { square: false }) }));
  assert.equal(tilted.by.shin1.label, 'unsure');
  assert.equal(tilted.by.contact.label, 'first');
});
check('günün en iyi geçerli denemesi, 10–20 m aynı denemeden', () => {
  const s = R.sessions(ath({ tests: [lab(D[0], [['1,10', 1.95, 3.2], [1.12, 1.9, 3.3], [0.9, 1.5, 2.5, false]])] }))[0];
  assert.deepEqual([s.v.t05, s.v.t10, s.v.t20, s.v.t1020], [1.1, 1.9, 3.2, 1.25]);
  assert.equal(s.n.t10, 2);
});
check('video ortalaması bütün denemelerden, 120 fps altı temas ve frekansa girmez', () => {
  const s = R.sessions(ath({ sprintRuns: [run(D[0], { contact: 200 }), run(D[0], { contact: 180 })] }))[0];
  near(s.v.contact, 190);
  const slow = R.sessions(ath({ sprintRuns: two(D[0], {}, { fps: 60 }) }))[0];
  assert.equal(slow.v.contact, undefined);
  assert.equal(slow.v.hz, undefined);
  near(slow.v.trunk1, 45);
});
check('protokol farklı ya da eksikse kıyaslanamaz, fps yalnız videoyu, fotosel düzeni yalnız süreyi etkiler', () => {
  const pair = (p) => go(ath({ tests: [lab(D[0], [[1.1, 2.1, 3.5]], {}, { ...P, ...p }), lab(D[1], [[1.1, 1.8, 3.1]])] })).by.t10;
  assert.equal(pair({}).label, 'up');
  assert.equal(pair({ surface: ' PARKE ' }).label, 'up');
  for (const p of [{ start: 0.3 }, { gates: 'Çift ışınlı' }, { surface: 'Tartan' }, { surface: '' }]) assert.equal(pair(p).label, 'clash');
  assert.match(pair({ start: 0.3 }).why, /başlangıç mesafesi/);
  assert.match(pair({ surface: '' }).why, /Protokol eksik: zemin/);
  const film = (more) => go(ath({ sprintRuns: [...two(D[0], {}, more), ...two(D[1])] })).by.trunk1.label;
  assert.equal(film({}), 'same');
  assert.equal(film({ fps: 120 }), 'clash');
  assert.equal(film({ surface: 'Tartan' }), 'clash');
  // Aradaki farklı protokollü test atlanır, son kıyaslanabilir teste bakılır.
  const r = go(ath({ tests: [lab(D[0], [[1.1, 2.1, 3.5]]), lab(D[1], [[1, 1, 2]], {}, { ...P, start: 1 }), lab(D[2], [[1.1, 1.8, 3.1]])] }));
  assert.equal(r.by.t10.prevDate, D[0]);
  assert.equal(r.by.t10.label, 'up');
});
check('literatür eşiği: 0–10 m için değerin %2,1’i, 0–20 m için %1,4’ü, geçici', () => {
  const r = go(ath({ tests: [lab(D[0], [[1.1, 2, 3.4]]), lab(D[1], [[1.1, 1.9, 3.3]])] }));
  near(r.by.t10.thr.v, 1.96 * Math.SQRT2 * 0.042);
  near(r.by.t20.thr.v, 1.96 * Math.SQRT2 * 0.014 * 3.4);
  assert(r.by.t10.thr.provisional);
  assert.equal(r.by.t10.label, 'same');
});
check('kendi verimiz: tekrar test 15 sporcu, yoksa aynı gün denemeleri 10 sporcu (geçici)', () => {
  const again = (i, flag = true) => ath({ tests: [
    lab('2030-05-01', [[1.1, 1.9, 3.2]]),
    { ...lab('2030-05-04', [[1.1 + (i % 2 ? 0.02 : -0.02), 1.9, 3.2]]), sprintLab: { ...lab('x', [[1.1 + (i % 2 ? 0.02 : -0.02), 1.9, 3.2]]).sprintLab, retest: flag } },
  ] });
  const list = Array.from({ length: 16 }, (_, i) => again(i));
  const te = R.team(list, REF).te.t05;
  assert.equal(te.from, 'retest');
  near(te.v, Math.sqrt(16 * 0.0004 / 15) / Math.SQRT2);
  assert.equal(R.team(list.slice(0, 14), REF).te.t05, null);
  // Tarih yakın olsa da işaretlenmemiş test tekrar test sayılmaz.
  assert.equal(R.team(Array.from({ length: 16 }, (_, i) => again(i, false)), REF).te.t05, null);
  const day = Array.from({ length: 10 }, () => ath({ tests: [lab(D[1], [[1.1, 1.9, 3.2], [1.14, 1.9, 3.2]])] }));
  const same = R.team(day, REF).te;
  assert.equal(same.t05.from, 'sameDay');
  near(same.t05.v, 0.04 / Math.SQRT2);
  // Hepsi birebir aynıysa hata sıfır sayılmaz.
  assert.equal(same.t10, null);
  assert.equal(R.team(day.slice(1), REF).te.t05, null);
  const r = R.evaluate(day[0], R.team(day, REF));
  assert(r.by.t05.thr.provisional);
});
check('seviye: en az 8 sporcu, en yavaş %25 zayıf, medyandan hızlı iyi', () => {
  const me = (t) => ath({ tests: [lab(D[2], [[t - 0.8, t, t + 1.2]])] });
  assert.equal(go(me(2.1), mates(6)).by.t10.level, null);
  assert.equal(go(me(2.1), mates()).by.t10.level, 'weak');
  assert.equal(go(me(1.81), mates()).by.t10.level, 'good');
  assert.equal(go(me(1.87), mates()).by.t10.level, 'mid');
  // Başka protokol, eski test: takım verisi sayılmaz.
  assert.equal(go(ath({ tests: [lab(D[2], [[1.3, 2.1, 3.5]], {}, { ...P, start: 1 })] }), mates()).by.t10.level, null);
});
check('kural: yavaş ve uzun temas → yatay itiş kuvveti, eksik testler yazılır', () => {
  const r = go(ath({ tests: [lab(D[2], [[1.3, 2.1, 3.3]], { cmj: '31' })], sprintRuns: two(D[2], { contact: 230 }) }), mates());
  assert.deepEqual(codes(r), ['push']);
  assert.match(r.top[0].text, /0–5 m ve 0–10 m/);
  assert.deepEqual([...r.top[0].missing], ['SJ', 'yatay sıçrama']);
  assert.deepEqual([...r.top[0].have], ['CMJ 31 cm']);
  assert.equal(r.top[0].due, '2030-07-13');
  assert.match(r.text, /olası neden/);
});
check('kural: temas uzun, frekans düşük, CMJ iyi → reaktif kuvvet; CMJ yoksa çalışmaz, eksik yazılır', () => {
  const tests = (cmj) => [lab(D[2], [[1.05, 1.86, 3.1]], { cmj })];
  const slow = two(D[2], { contact: 230, hz: 3 });
  assert.deepEqual(codes(go(ath({ tests: tests('45'), sprintRuns: slow }), mates())), ['reactive']);
  assert.deepEqual(codes(go(ath({ tests: tests('20'), sprintRuns: slow }), mates())), []);
  const none = go(ath({ tests: tests(''), sprintRuns: slow }), mates());
  assert.equal(none.top.length, 0);
  assert(none.watch.some((w) => /CMJ testi eksik/.test(w.text)));
});
check('kural: yavaş, gövde ve tibia dik → teknik; büyüme atağı öncesinde teknik denmez', () => {
  const tests = [lab(D[2], [[1.05, 2.1, 3.3]])],
    sprintRuns = two(D[2], { trunk1: 20, shin1: 80, contact: 175 });
  const r = go(ath({ tests, sprintRuns }), mates());
  assert.deepEqual(codes(r), ['technique']);
  assert.match(r.top[0].cause, /Teknik/);
  const small = go(ath({ tests, sprintRuns, dateOfBirth: '2018-01-01', measurements: [{ date: '2030-05-01', height: 150 }] }), mates());
  assert.equal(small.group.id, 'pre');
  assert(!/teknik/i.test(small.top[0].cause + small.top[0].text + small.text));
  assert.match(small.top[0].notes.join(), /olgunlaşma/);
});
check('kural: 0–10 iyi ama 10–20 zayıf → geç ivmelenme; video normalse kuvvet testleri; veri yoksa neden uydurulmaz', () => {
  assert.deepEqual(codes(go(ath({ tests: [lab(D[2], [[1, 1.8, 3.3]])] }), mates())), ['late']);
  const tests = [lab(D[2], [[1.05, 2.1, 3.3]])];
  const normal = two(D[2], { contact: 176, hz: 4.2, trunk1: 44, trunk3: 34, shin1: 49, shin2: 54 });
  assert.deepEqual(codes(go(ath({ tests, sprintRuns: normal }), mates())), ['strength']);
  assert.deepEqual(codes(go(ath({ tests }), mates())), ['unknown']);
});
check('tek başına açı öncelik olmaz, süre bulguları önce, en fazla üç', () => {
  const angle = go(ath({ tests: [lab(D[2], [[1.05, 1.86, 3.1]])], sprintRuns: two(D[2], { trunk1: 10, contact: 176 }) }), mates());
  assert.equal(angle.top.length, 0);
  assert(angle.watch.some((w) => /Gövde açısı, 1. adım: takımın dik ucunda/.test(w.text)));
  const all = go(ath({
    tests: [lab(D[1], [[1, 1.8, 3]]), lab(D[2], [[1.4, 2.3, 4]], { cmj: '50' })],
    sprintRuns: two(D[2], { contact: 260, hz: 2.5, trunk1: 10, shin1: 85 }),
  }), mates());
  assert.equal(all.top.length, 3);
  assert.deepEqual(codes(all), ['push', 'technique', 'reactive']);
  assert(all.top[0].fell);
});
check('hazırlık 3,5 altı ya da ağrı: gerileme kalır, yanına not düşer', () => {
  const tests = [lab(D[0], [[1.1, 1.8, 3.1]]), lab(D[1], [[1.1, 2, 3.3]])];
  const note = (w) => go(ath({ tests, wellness: [{ date: D[1], ...w }] })).by.t10;
  for (const w of [{ readiness: 3.4 }, { readiness: 5, painMap: { 'knee-l': 2 } }]) {
    assert.equal(note(w).label, 'down');
    assert.match(note(w).note, /Yorgunluk\/ağrı/);
  }
  assert.equal(note({ readiness: 3.5 }).note, undefined);
  assert.equal(go(ath({ tests })).by.t10.note, undefined);
});
check('olgunlaşma: Moore, sınırlar, en yakın boy, yetişkin ve eksik bilgi', () => {
  near(R.moore('M', 14, 170), -7.999994 + 0.0036124 * 14 * 170);
  near(R.moore('F', 12, 155), -7.709133 + 0.0042232 * 12 * 155);
  assert.equal(R.moore('', 14, 170), null);
  assert.equal(R.maturity(ath({ dateOfBirth: '2000-01-01' }), REF).id, 'adult');
  assert.match(R.maturity(ath({ dateOfBirth: '' }), REF).text, /doğum tarihi eksik/);
  assert.match(R.maturity(ath({ sex: '' }), REF).text, /cinsiyet eksik/);
  assert.match(R.maturity(ath({ measurements: [] }), REF).text, /boy ölçümü eksik/);
  const kid = ath({ dateOfBirth: '2016-06-30', measurements: [{ date: '2029-01-01', height: 140 }, { date: '2030-07-02', height: 160 }] });
  near(R.maturity(kid, REF).offset, +R.moore('M', 14, 160).toFixed(1));
});
check('eski kayıtlar açılır: yalın test, #937 denemeleri, boş sporcu', () => {
  const r = go(ath({
    tests: [old(D[0], 1.1, '1,95', 3.3), old(D[1], null, 1.9, null), { id: 'x', date: D[2] }, { id: 'y' }, null],
    sprintRuns: [{ id: 'z', date: D[0], trial: 1, protocol: 'Ayakta', front: 0, fps: 240, square: true, c: [200, 180, 160], v: { contact: 180 } }, null],
  }));
  assert.equal(r.count, 2);
  assert.equal(r.by.t10.label, 'clash');
  assert.match(r.by.t10.why, /Protokol eksik/);
  assert.equal(r.by.t10.prev, 1.95);
  assert.equal(r.by.contact.label, 'first');
  const empty = go({ id: 'x', name: 'Boş' });
  assert.equal(empty.count, 0);
  assert.equal(empty.parent, '');
});
check('kayıt: eski teste protokol eklenir, başka alanlar ve testler korunur', () => {
  const tests = [old(D[0], 1.1, 1.95, 3.3, { cmj: '30', battery: ['cmj'], sprint20m: { time: '3.3', sideStep1: 'foto' } }), old(D[1], 1, 1.8, 3)];
  const entry = { date: D[0], protocol: P, retest: false, trials: [{ id: 1, t5: 1.1, t10: 1.95, t20: 3.3, valid: true }] };
  assert.equal(R.overwrites(R.testOn(tests, D[0]), entry.trials).length, 0);
  const next = R.saveTimes(tests, entry, {});
  assert.equal(next.length, 2);
  assert.equal(next[1], tests[1]);
  assert.equal(next[0].cmj, '30');
  assert.equal(next[0].sprint20m.sideStep1, 'foto');
  assert.deepEqual([...next[0].battery], ['cmj', 'sprint']);
  assert.equal(next[0].sprint20m.time, '3.3');
  // Farklı değer önce sorulur, geçersiz deneme en iyiye girmez.
  const faster = [{ id: 1, t5: 1.05, t10: 1.9, t20: 3.2, valid: true }, { id: 2, t5: 0.9, t10: 1.5, t20: 2.9, valid: false }];
  assert.deepEqual(Array.from(R.overwrites(tests[0], faster), (x) => [x.k, x.old, x.next]), [['t5', 1.1, 1.05], ['t10', 1.95, 1.9], ['t20', 3.3, 3.2]]);
  assert.equal(R.overwrites(next[0], faster).length, 0);
  // Yeni gün yeni kayıt açar, silinen denemenin süresi geri gelmez.
  const add = R.saveTimes(next, { ...entry, date: D[2] }, { id: 'yeni' });
  assert.equal(add.length, 3);
  assert.equal(add[2].date, D[2]);
  const cut = R.saveTimes(next, { ...entry, trials: [{ id: 1, t5: null, t10: 1.95, t20: null, valid: true }] }, {});
  assert.equal(cut[0].sprintSplits.t5, '');
  assert.equal(cut[0].sprint20m.time, '');
  assert.equal(R.lastProtocol({ tests: add }).surface, 'Parke');
});
check('hazır metinler kendi denetiminden geçer, aile metni kıyas ve sağlık bilgisi içermez', () => {
  const slow = [lab(D[1], [[1, 1.8, 3]]), lab(D[2], [[1.4, 2.3, 4]], { cmj: '50' })];
  for (const r of [
    go(ath({ tests: [lab(D[0], [[1.1, 1.9, 3.2]])] })),
    go(ath({ tests: [lab(D[0], [[1.1, 1.95, 3.2]]), lab(D[1], [[1.1, 1.8, 3.08]])] })),
    go(ath({ tests: slow, sprintRuns: two(D[2], { contact: 260, hz: 2.5 }) }), mates()),
    go(ath({ tests: [lab(D[2], [[1, 1.8, 3.3]])] }), mates()),
    go(ath({ tests: [lab(D[2], [[1.05, 2.1, 3.3]])] }), mates()),
    go(ath({ tests: slow, sprintRuns: two(D[2], { trunk1: 10, shin1: 85 }), wellness: [{ date: D[2], readiness: 2, painMap: { 'knee-l': 2 } }] }), mates()),
    go(ath({ tests: [old(D[0], 1.1, 1.9, 3.2), old(D[1], 1.1, 1.8, 3.2)] })),
    go(ath({ sprintRuns: [...two(D[0]), run(D[1])] })),
  ]) {
    const out = R.check(JSON.stringify({ tek_cumle: r.text, veli_metni: r.parent || 'Tamam.', oncelikler: R.findings(r).oncelikler }), r);
    assert(out.ok, out.why + ' | ' + r.text + ' | ' + r.parent);
    assert(!/ağrı|yorgun|takım|sakat|risk/i.test(r.parent));
    assert(!/maksimum hız|asimetri|sakat/i.test(JSON.stringify([r.text, r.top, r.watch])));
  }
});
check('yapay zekâ yanıtı: uydurma sayı, yasak söz, değişen öncelik ve ters yön reddedilir', () => {
  const r = go(ath({ name: 'Gizli Ad', tests: [lab(D[0], [[1.1, 1.8, 3.1]]), lab(D[1], [[1.1, 1.95, 3.25]])], wellness: [{ date: D[1], painMap: { 'knee-l': 1 } }] }));
  const facts = R.findings(r);
  assert(!/Gizli|ağrı|knee|pain/.test(JSON.stringify(facts)));
  const say = (o) => R.check(JSON.stringify({ tek_cumle: '0–10 m 1,95 sn, önceki 1,80 sn.', veli_metni: '10 metreyi 1,95 saniyede koştu.', oncelikler: facts.oncelikler, ...o }), r);
  assert(say({}).ok, say({}).why);
  assert.match(say({ tek_cumle: '0–10 m 1,97 sn.' }).why, /olmayan sayı/);
  assert.match(say({ veli_metni: 'Sakatlanma ihtimali var.' }).why, /ifade/);
  assert.match(say({ oncelikler: [] }).why, /Öncelikler/);
  assert.match(say({ tek_cumle: '0–10 m gelişti.' }).why, /gelişme yok/);
  assert(!R.check('merhaba', r).ok);
});
check('onay sonuca bağlıdır', () => {
  const a = ath({ tests: [lab(D[0], [[1.1, 1.9, 3.2]])] });
  const s = R.stamp(go(a));
  assert.equal(s, R.stamp(go({ ...a })));
  assert.notEqual(s, R.stamp(go({ ...a, tests: [...a.tests, lab(D[1], [[1.1, 1.7, 3]])] })));
});
console.log(process.exitCode ? 'Sprint kararları: HATA' : `Sprint kararları: ${n} denetim tamam`);
// Uygulamanın zamanlayıcıları süreci açık tutar.
process.exit(process.exitCode || 0);
