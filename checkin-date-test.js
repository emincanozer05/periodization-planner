/* ANKET TARİHİNİ DÜZELTME SINAMASI — src/app/670 (moveCheckin + mergeCheckins). Değerler uydurmadır.
   Çalıştırma:  node checkin-date-test.js */
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['mergeCheckins', 'moveCheckin', 'checkinClash']);
let pass = 0, fail = 0;
function check(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail !== undefined ? '\n          ' + JSON.stringify(detail) : ''}`);
}
const sub = (kind, date, atIso, payload) => ({ kind, teamId: 't', athleteId: 'a-1', athleteName: 'X', date, atIso, payload });
const well = (date, at, v) => sub('wellness', date, at, { sleep: v, mentalFatigue: v, physicalFatigue: v });
const rpe = (date, at, v) => sub('srpe', date, at, { tpRPE: v, tpDuration: 60 });
const merge = (a, docs) => { const r = A.mergeCheckins({ id: 't', athletes: [a] }, docs); return r ? r.athletes[0] : a; };
const move = (a, kind, from, to) => { const f = kind === 'wellness' ? 'wellness' : 'srpeLog'; return { ...a, ...A.moveCheckin(a, kind, a[f].find(x => x.date === from).id, to) }; };
const blank = { id: 'a-1', name: 'X', wellness: [], srpeLog: [] };
const days = (a, f) => a[f].map(x => x.date + ':' + (f === 'wellness' ? x.sleep : x.tpRPE)).sort().join(' ');

for (const [kind, make, f] of [['wellness', well, 'wellness'], ['srpe', rpe, 'srpeLog']]) {
  // 10'unda doğru form; 11'inde sporcu tarihi yine 10 seçti ve ilk formunun üstüne yazdı.
  const first = make('2026-03-10', '2026-03-10T06:00:00.000Z', 2), wrong = make('2026-03-10', '2026-03-11T06:00:00.000Z', 5);
  let a = merge(blank, [wrong, first]);
  check(kind + ': yanlış tarih öncekinin üstüne yazıyor', days(a, f) === '2026-03-10:5', a[f]);
  a = move(a, kind, '2026-03-10', '2026-03-11');
  check(kind + ': kayıt doğru güne taşındı', days(a, f) === '2026-03-11:5', a[f]);
  a = merge(a, [wrong, first]);
  check(kind + ': taşınan gönderim geri gelmez, o günün kendi formu geri gelir', days(a, f) === '2026-03-10:2 2026-03-11:5', a[f]);
  check(kind + ': kimlikler benzersiz', new Set(a[f].map(x => x.id)).size === 2);
  check(kind + ': ikinci kez işlemek bir şeyi değiştirmez', !A.mergeCheckins({ id: 't', athletes: [a] }, [wrong, first])?.touched);
  const late = make('2026-03-10', '2026-03-11T09:00:00.000Z', 3), redo = make('2026-03-11', '2026-03-11T10:00:00.000Z', 4);
  check(kind + ': sonradan gelen formlar kendi günlerine yazılır', days(merge(a, [wrong, first, late, redo]), f) === '2026-03-10:3 2026-03-11:4');
  // Aynı sabah iki kez yanlış tarihle gönderim: taslak olan ilki geri gelmez.
  const draft = make('2026-03-10', '2026-03-11T05:55:00.000Z', 1);
  check(kind + ': aynı sabahın ilk denemesi geri gelmez', days(merge(move(merge(blank, [draft, wrong]), kind, '2026-03-10', '2026-03-11'), [draft, wrong]), f) === '2026-03-11:5');
  // Dolu güne taşıma.
  const there = make('2026-03-11', '2026-03-11T07:00:00.000Z', 1);
  let b = merge(blank, [wrong, there]);
  check(kind + ': dolu gün bildirilir', A.checkinClash(b, kind, b[f].find(x => x.date === '2026-03-10'), '2026-03-11').length === 1);
  b = merge(move(b, kind, '2026-03-10', '2026-03-11'), [wrong, there]);
  check(kind + ': yerine geçilen kayıt geri gelmez', days(b, f) === '2026-03-11:5', b[f]);
  // Eski sürümde yalnız tarihi değiştirilmiş kayıt.
  const old = merge(blank, [wrong]); old[f] = old[f].map(x => ({ ...x, date: '2026-03-11' }));
  const c = merge(old, [wrong, late]);
  check(kind + ': eski usul taşınmış kayıt korunur, yeni form ayrı yazılır', days(c, f) === '2026-03-10:3 2026-03-11:5' && new Set(c[f].map(x => x.id)).size === 2, c[f]);
}
const man = { ...merge(blank, [rpe('2026-03-10', '2026-03-10T18:00:00.000Z', 6)]) };
man.srpeLog = [...man.srpeLog, { id: 'm', srcId: null, date: '2026-03-11', tpRPE: 7 }];
check('koçun elle girdiği RPE silinmez', move(man, 'srpe', '2026-03-10', '2026-03-11').srpeLog.length === 2);
check('geçersiz ya da aynı tarih taşınmaz', !A.moveCheckin(man, 'srpe', 'm', '') && !A.moveCheckin(man, 'srpe', 'm', '0002-03-11') && !A.moveCheckin(man, 'srpe', 'm', '2026-03-11'));
console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
