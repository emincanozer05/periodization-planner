/* Maça göre gün (MD) ve maç listesi — app/180-season-plan.jsx (asMatches, asMdOf).
   Sezon tablosu ve yük dalgası bu iki işlevi okur.
   Çalıştırma:  node match-day-test.js */
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['asMdOf', 'asMatches']);
A.setLang('tr');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail ? '\n          ' + detail : ''}`);
}
function group(t) { console.log('\n── ' + t); }

/* ─── fikstür ───────────────────────────────────────────────────────────── */
let n = 0;
const id = p => (p || 'x') + (++n);
const add = (k, d) => { const x = new Date(k + 'T12:00:00'); x.setDate(x.getDate() + d); return x.toISOString().slice(0, 10); };
const ses = o => Object.assign({ id: id('s'), name: 'Seans', time: '17:00', duration: 60, sRPE: '', au: '', blocks: [], focus: [], athletes: [], notes: '' }, o || {});
const match = o => ses(Object.assign({ name: 'Maç', kind: 'match', duration: 90, focus: ['Competition'], match: { opponent: 'Rakip', venue: 'home' } }, o || {}));
function team(days, extra) {
  return Object.assign({ id: 'T1',
    setup: { teamName: 'Test', seasonStart: '2026-08-03', seasonEnd: '2027-05-30', competitions: [], model: 'block', periods: null },
    days: days || {}, weekOverrides: {}, athletes: [] }, extra || {});
}
const day = (...s) => ({ sessions: s, dailyNotes: '' });
const M = '2026-12-12';   // maç günü (Cumartesi)

/* ─── maça göre gün ─────────────────────────────────────────────────────── */
group('Maça göre gün (MD)');
{
  const t = team({ [M]: day(match()) }, {});
  t.setup.competitions = [{ date: '2026-12-20', name: 'Kupa' }];
  const ms = A.asMatches(t);
  check('fikstür + takvimdeki maç seansı birlikte okunur', ms.length === 2 && ms[0].date === M && ms[1].date === '2026-12-20', JSON.stringify(ms));
  check('maç günü = MD', A.asMdOf(ms, M).md === 'MD');
  check('bir gün önce = MD-1', A.asMdOf(ms, add(M, -1)).md === 'MD-1');
  check('dört gün önce = MD-4', A.asMdOf(ms, add(M, -4)).md === 'MD-4');
  check('ertesi gün = MD+1', A.asMdOf(ms, add(M, 1)).md === 'MD+1');
  /* 14 Aralık: 12'sinden 2 gün sonra, 20'sinden 6 gün önce → yakın olan MD+2 */
  check('iki maç arası: yakın olan yazılır', A.asMdOf(ms, add(M, 2)).md === 'MD+2', A.asMdOf(ms, add(M, 2)).md);
  check('maçtan 3 gün sonra, sonraki maça 5 gün → MD-5', A.asMdOf(ms, add(M, 3)).md === 'MD-5', A.asMdOf(ms, add(M, 3)).md);
  check('maç yoksa MD yok', A.asMdOf([], M).md === null);
}

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
