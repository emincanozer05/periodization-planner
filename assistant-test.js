/* ═══════════════════════════════════════════════════════════════════════════
   S&C ASİSTANI SINAMASI — app/685-sc-assistant.jsx

   Asistanın sayıları ve uyarıları KODDAN gelir; yapay zekâ yalnızca yorumlar. Bu yüzden
   koçun güvendiği şey bu dosyanın sınadığı saf işlevlerdir: maça göre gün (MD-1, MD+1),
   planlanan yük tahmini, program uygunluk puanı ve gerekçeleri, günlük raporun öncelikleri
   ve yapay zekâya giden gerçeklerde sporcu ADININ bulunmaması.

   index.html'deki betiğin kendisi yüklenir (tools/load-app.js): sınanan, koçun ekranındaki kod.

   Çalıştırma:  node assistant-test.js
   ═══════════════════════════════════════════════════════════════════════════ */
const { loadApp } = require('./tools/load-app.js');

const A = loadApp(['asEvaluateDay', 'asDailyReport', 'asSesLoad', 'asMdOf', 'asMatches', 'asLoadStats', 'asCodebook',
  'asDailyFacts', 'asEvalFacts', 'asVerdict', 'asLoader', 'asSquadState', 'asEvaluateWeek', 'asWeekFacts']);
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
const strength = o => ses(Object.assign({ name: 'Alt Vücut Kuvvet', focus: ['Strength'], region: 'Lower Body Strength&Power', duration: 70,
  blocks: [{ id: id('b'), name: 'Ana', exercises: [{ name: 'Back Squat', sets: '5', reps: '3', rpe: '8' }, { name: 'RDL', sets: '4', reps: '6', rpe: '7' }] }] }, o || {}));
const speed = o => ses(Object.assign({ name: 'Hız', focus: ['Speed'], duration: 30, blocks: [{ id: id('b'), name: 'Ana', exercises: [{ name: 'Fly 10', sets: '4', reps: '1', rpe: '5' }] }] }, o || {}));
const recovery = o => ses(Object.assign({ name: 'Recovery', focus: ['Recovery'], duration: 30 }, o || {}));
const match = o => ses(Object.assign({ name: 'Maç', kind: 'match', duration: 90, focus: ['Competition'], match: { opponent: 'Rakip', venue: 'home' } }, o || {}));
function team(days, extra) {
  return Object.assign({ id: 'T1',
    setup: { teamName: 'Test', seasonStart: '2026-08-03', seasonEnd: '2027-05-30', competitions: [], model: 'block', periods: null },
    days: days || {}, weekOverrides: {}, athletes: [] }, extra || {});
}
const day = (...s) => ({ sessions: s, dailyNotes: '' });
const M = '2026-12-12';   // maç günü (Cumartesi)

/* ─── planlanan yük ─────────────────────────────────────────────────────── */
group('Planlanan yük: AU → seans RPE → egzersiz RPE ortalaması → tür tahmini');
{
  const a = A.asSesLoad(ses({ au: '420', duration: 60 }));
  check('AU yazılmışsa o kullanılır', a.au === 420 && a.src === 'au');
  const b = A.asSesLoad(ses({ sRPE: '7', duration: 60 }));
  check('seans RPE × süre', b.au === 420 && b.src === 'rpe');
  const c = A.asSesLoad(strength());
  check('egzersizlerin RPE ortalaması × süre (7,5 × 70)', c.rpe === 7.5 && c.au === 525 && c.src === 'ex', JSON.stringify(c));
  const d = A.asSesLoad(recovery());
  check('hiçbiri yoksa tür tahmini (toparlanma = 3)', d.rpe === 3 && d.src === 'est' && d.au === 90, JSON.stringify(d));
  const e = A.asSesLoad(ses({ duration: '' }));
  check('süre yoksa yük 0', e.au === 0 && e.dur === 0);
}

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

/* ─── program uygunluğu ─────────────────────────────────────────────────── */
group('Program uygunluğu: maça yakınlık');
{
  const pre = add(M, -1);
  const heavy = A.asEvaluateDay(team({ [M]: day(match()), [pre]: day(strength()) }), pre, { todayKey: '2026-12-01' });
  const c = heavy.checks.find(x => x.id === 'md-1');
  check('MD-1 ağır kuvvet → öncelikli uyarı', c && c.level === 'high', JSON.stringify(heavy.checks.map(x => x.id + ':' + x.level)));
  check('MD-1 ağır kuvvet puanı 80\'in altında', heavy.score < 80, String(heavy.score));
  const light = A.asEvaluateDay(team({ [M]: day(match()), [pre]: day(speed()) }), pre, { todayKey: '2026-12-01' });
  const g = light.checks.find(x => x.id === 'md-1');
  check('MD-1 kısa hız seansı → olumlu', g && g.level === 'good', JSON.stringify(light.checks.map(x => x.id + ':' + x.level)));
  check('MD-1 kısa hız seansı uygun (≥80)', light.score >= 80 && light.verdict.id === 'ok', String(light.score));
  const post = add(M, 1);
  const mdp = A.asEvaluateDay(team({ [M]: day(match()), [post]: day(strength()) }), post, { todayKey: '2026-12-01' });
  check('MD+1 ağır kuvvet → öncelikli uyarı', (mdp.checks.find(x => x.id === 'md+1') || {}).level === 'high');
  const rec = A.asEvaluateDay(team({ [M]: day(match()), [post]: day(recovery()) }), post, { todayKey: '2026-12-01' });
  check('MD+1 toparlanma → olumlu', (rec.checks.find(x => x.id === 'md+1') || {}).level === 'good');
  const md4 = A.asEvaluateDay(team({ [M]: day(match()), [add(M, -4)]: day(strength()) }), add(M, -4), { todayKey: '2026-12-01' });
  check('MD-4 ağır kuvvet → doğru pencere (olumlu)', (md4.checks.find(x => x.id === 'md-34') || {}).level === 'good');
  const md0 = A.asEvaluateDay(team({ [M]: day(match(), strength()) }), M, { todayKey: '2026-12-01' });
  check('maç günü ağır kuvvet → öncelikli uyarı', (md0.checks.find(x => x.id === 'md0') || {}).level === 'high');
}

group('Program uygunluğu: yük, ACWR, üst üste zor günler, bölge');
{
  /* 5 hafta, haftada 4 gün 300 AU; değerlendirilen gün 1500 AU */
  const days = {};
  const start = '2026-10-26';   // Pazartesi
  for (let w = 0; w < 5; w++) for (const d of [0, 1, 3, 4]) days[add(start, w * 7 + d)] = day(ses({ name: 'Antrenman', focus: ['Strength'], sRPE: '5', duration: 60 }));
  const target = add(start, 5 * 7);
  days[target] = day(ses({ name: 'Büyük gün', focus: ['Strength'], sRPE: '10', duration: 150 }));
  const ev = A.asEvaluateDay(team(days), target, { todayKey: '2026-12-01' });
  const dl = ev.checks.find(x => x.id === 'dayload');
  check('olağanın 5 katı gün yükü → öncelikli', dl && dl.level === 'high', JSON.stringify(dl));
  check('gün yükü ve olağan gün sayıları doğru', ev.loads.day === 1500 && ev.loads.typical === 300, `${ev.loads.day} / ${ev.loads.typical}`);
  const st = A.asLoadStats(days, target);
  /* acute: hedefin haftası yalnızca o gün (1500), önceki hafta Cum 300 + ... son 7 gün = [T-6..T]:
     T Pzt; T-6..T-1 = önceki haftanın Sal..Paz → Sal 300, Per 300, Cum 300 = 900; + 1500 = 2400.
     28 gün: önceki 4 hafta 16×300 = 4800 içinden [T-27..T-1] ve T → (4800 - Pzt(T-28) 300) + 1500 = 6000 → /4 = 1500. */
  check('acute = 2400 AU', st.acute === 2400, String(st.acute));
  check('ACWR = 2400 / 1500 = 1,6', Math.abs(st.acwr - 1.6) < 1e-9, String(st.acwr));
  check('ACWR > 1,5 → öncelikli', (ev.checks.find(x => x.id === 'acwr') || {}).level === 'high');
  const few = A.asLoadStats({ '2026-12-01': day(ses({ sRPE: '5' })) }, '2026-12-02');
  check('3 haftadan az geçmişte ACWR hesaplanmaz', few.acwr === null);

  const d0 = '2026-12-02';
  const hard = { [add(d0, -1)]: day(ses({ name: 'Kondisyon', focus: ['Endurance'], sRPE: '8' })), [d0]: day(ses({ name: 'Kondisyon 2', focus: ['Endurance'], sRPE: '8' })) };
  const hv = A.asEvaluateDay(team(hard), d0, { todayKey: '2026-11-01' });
  check('zor günün yanında zor gün → dikkat', (hv.checks.find(x => x.id === 'hard2') || {}).level === 'watch', JSON.stringify(hv.checks.map(x => x.id)));
  const reg = { [add(d0, -1)]: day(strength()), [d0]: day(strength({ region: 'Full Body Strength&Power' })) };
  const rv = A.asEvaluateDay(team(reg), d0, { todayKey: '2026-11-01' });
  check('aynı bölgeye 48 saat dolmadan kuvvet → dikkat', (rv.checks.find(x => x.id === 'region48') || {}).level === 'watch');
  const reg2 = { [add(d0, -1)]: day(strength()), [d0]: day(strength({ region: 'Upper Body Strength&Power' })) };
  const rv2 = A.asEvaluateDay(team(reg2), d0, { todayKey: '2026-11-01' });
  check('alt vücut → üst vücut: uyarı yok', !rv2.checks.some(x => x.id === 'region48'));
}

group('Program uygunluğu: sporcular ve boş gün');
{
  const d0 = '2026-12-02';
  const ath = [{ id: 'a1', name: 'Ali Kaya', injuries: [{ sidelinedDate: '2026-11-28', actualReturn: '' }], wellness: [] },
    { id: 'a2', name: 'Can Demir', injuries: [], wellness: [{ date: d0, readiness: 2 }] },
    { id: 'a3', name: 'Ece Yıldız', injuries: [], wellness: [{ date: d0, readiness: 4 }] }];
  const t = team({ [d0]: day(strength()) }, { athletes: ath });
  const ev = A.asEvaluateDay(t, d0, { todayKey: d0 });
  const inj = ev.checks.find(x => x.id === 'injured');
  check('sakat sporcu seansta (liste boş = herkes) → öncelikli', inj && inj.level === 'high' && inj.athletes.join() === 'a1', JSON.stringify(inj));
  const rd = ev.checks.find(x => x.id === 'ready');
  check('düşük hazır oluş → dikkat, sakat olan iki kez sayılmaz', rd && rd.level === 'watch' && rd.athletes.join() === 'a2', JSON.stringify(rd));
  const t2 = team({ [d0]: day(strength({ athletes: ['a3'] })) }, { athletes: ath });
  const ev2 = A.asEvaluateDay(t2, d0, { todayKey: d0 });
  check('yalnızca seçili sporcular değerlendirilir', !ev2.checks.some(x => x.id === 'injured' || x.id === 'ready'));
  const done = A.asEvaluateDay(team({ '2026-11-01': day(strength()) }, { athletes: ath }), '2026-11-01', { todayKey: d0 });
  check('geçmiş bir günde hazır oluş sorulmaz', !done.checks.some(x => x.id === 'ready'));
  const back = [{ id: 'b1', name: 'B', injuries: [{ sidelinedDate: '2026-11-20', actualReturn: '2026-11-30' }] }];
  check('dönüş tarihi geçmiş sakatlık aktif sayılmaz', A.asSquadState(back, d0).injured.length === 0);
  const empty = A.asEvaluateDay(team({ [M]: day(match()) }), M, { todayKey: d0 });
  check('yalnızca maç olan gün: değerlendirilecek program yok', empty.status === 'empty' && empty.score === null);
  const none = A.asEvaluateDay(team({}), d0, { todayKey: d0 });
  check('boş gün: değerlendirilecek program yok', none.status === 'empty');
}

group('Puan ve karar');
{
  check('100 → uygun', A.asVerdict(100).id === 'ok');
  check('80 → uygun', A.asVerdict(80).id === 'ok');
  check('79 → dikkatle uygun', A.asVerdict(79).id === 'care');
  check('59 → gözden geçir', A.asVerdict(59).id === 'review');
  /* çok sayıda öncelikli bulgu: puan 5'in altına inmez */
  const pre = add(M, -1);
  const ath = [1, 2, 3].map(i => ({ id: 'i' + i, name: 'S' + i, injuries: [{ sidelinedDate: '2026-12-01' }] }));
  const days = { [M]: day(match()), [pre]: day(strength({ duration: 150 })), [add(pre, -1)]: day(ses({ sRPE: '9', focus: ['Endurance'] })) };
  const ev = A.asEvaluateDay(team(days, { athletes: ath }), pre, { todayKey: pre });
  check('puan 5–100 arasında kalır', ev.score >= 5 && ev.score <= 100, String(ev.score));
  check('bulgular düzeye göre sıralı (öncelikli önce)', ev.checks.every((c, i, a) => !i || ['high', 'watch', 'good', 'info'].indexOf(a[i - 1].level) <= ['high', 'watch', 'good', 'info'].indexOf(c.level)));
}

/* ─── günlük rapor ──────────────────────────────────────────────────────── */
group('Günlük rapor');
{
  const d0 = '2026-12-10';   // maça 2 gün
  const ath = [{ id: 'a1', name: 'Ali Kaya', injuries: [{ sidelinedDate: '2026-12-05' }], wellness: [{ date: d0, readiness: 4 }] },
    { id: 'a2', name: 'Can Demir', injuries: [], wellness: [{ date: d0, readiness: 1.5 }] },
    { id: 'a3', name: 'Ece Yıldız', injuries: [], wellness: [] }];
  const t = team({ [M]: day(match()), [d0]: day(speed()), [add(d0, 1)]: day(strength()) }, { athletes: ath });
  const r = A.asDailyReport(t, d0);
  check('maça 2 gün: MD-2', r.md === 'MD-2' && r.toNext === 2);
  check('bugünün ve yarının seansları', r.today.length === 1 && r.tomorrow.length === 1);
  check('check-in 2/3, ortalama hazır oluş 2,8', r.squad.n === 2 && r.squad.total === 3 && r.squad.avg === 2.8, JSON.stringify(r.squad));
  check('sakat sporcu → öncelikli madde', r.items.some(x => x.id === 'injured' && x.level === 'high' && x.athletes.join() === 'a1'));
  check('düşük hazır oluş → dikkat maddesi', r.items.some(x => x.id === 'low' && x.level === 'watch' && x.athletes.join() === 'a2'));
  check('yarının programı (MD-1 ağır kuvvet) gözden geçirilmeli', r.items.some(x => x.id === 'fitT' && x.goEval === add(d0, 1)), JSON.stringify(r.items.map(x => x.id)));
  check('öncelikler sıralı', r.items.every((c, i, a) => !i || ['high', 'watch', 'good', 'info'].indexOf(a[i - 1].level) <= ['high', 'watch', 'good', 'info'].indexOf(c.level)));
  const calm = A.asDailyReport(team({ '2026-12-01': day(speed()) }), '2026-12-01');
  check('uyarı yoksa "plan yolunda"', calm.items.some(x => x.id === 'clear' && x.level === 'good'), JSON.stringify(calm.items.map(x => x.id)));
  const empty = A.asDailyReport(team({}), '2026-12-01');
  check('boş gün: "takvimde seans yok"', empty.items.some(x => x.id === 'empty'));

  group('Yapay zekâya giden gerçekler: sporcu adı yok, kod geri çevrilir');
  const cb = A.asCodebook(ath);
  const facts = JSON.stringify(A.asDailyFacts(r, cb));
  check('günlük gerçeklerde sporcu adı yok', !/Ali|Kaya|Can Demir|Ece/.test(facts), facts.slice(0, 300));
  check('sporcular kodla var', facts.includes('[A1]') && facts.includes('[A2]'));
  const ev = A.asEvaluateDay(t, add(d0, 1), { todayKey: d0 });
  const ef = JSON.stringify(A.asEvalFacts(ev, t, cb));
  check('program gerçeklerinde sporcu adı yok', !/Ali|Kaya|Can Demir|Ece/.test(ef));
  check('program gerçeklerinde egzersizler var', ef.includes('Back Squat'));
  check('[A2] yanıtta ada çevrilir', cb.restore('**[A2]** bugün hafif çalışsın; A1 kadro dışı.') === '**Can Demir** bugün hafif çalışsın; Ali Kaya kadro dışı.');
  check('bilinmeyen kod olduğu gibi kalır', cb.restore('[A9]') === '[A9]');
}

/* ─── haftalık program ──────────────────────────────────────────────────── */
group('Haftalık program: günler, hafta bulguları, puan');
{
  const ws = '2026-12-07';   // Pazartesi; maç Cumartesi (M)
  const good = team({
    [ws]: day(recovery()), [add(ws, 1)]: day(speed()), [add(ws, 2)]: day(strength()),
    [add(ws, 3)]: day(speed({ name: 'Taktik', focus: ['Practice'] })), [add(ws, 4)]: day(speed()), [M]: day(match()) });
  const w = A.asEvaluateWeek(good, add(ws, 3), { todayKey: '2026-12-01' });
  check('hafta Pzt–Paz', w.weekStart === ws && w.weekEnd === add(ws, 6) && w.days.length === 7);
  check('her güne MD yazılır (Cuma MD-1, Cmt maç)', w.days[4].md === 'MD-1' && w.days[5].match === true, w.days.map(d => d.md).join());
  check('günlerin puanı hesaplanır, maç günü puansız', w.days[2].score != null && w.days[5].score == null);
  check('antrenman 6 gün, 1 dinlenme', w.stats.trainDays === 6 && w.stats.rest === 1, JSON.stringify(w.stats));
  check('kuvvet sayısı ve maç sayısı', w.stats.strength === 1 && w.stats.matches === 1);
  check('dengeli hafta → uygun', w.verdict.id === 'ok', `${w.score} ${JSON.stringify(w.checks.map(c => c.id))}`);
  check('kuvvet maçtan uzak → olumlu bulgu', w.checks.some(c => c.id === 'strtime' && c.level === 'good'));

  /* her gün zor, dinlenme yok, MD-1'de ağır kuvvet */
  const bad = {};
  for (let i = 0; i < 5; i++) bad[add(ws, i)] = day(strength({ sRPE: '8' }));
  bad[M] = day(match()); bad[add(ws, 6)] = day(ses({ sRPE: '7', focus: ['Endurance'] }));
  const b = A.asEvaluateWeek(team(bad), ws, { todayKey: '2026-12-01' });
  check('dinlenme yok → dikkat', b.checks.some(c => c.id === 'rest0' && c.level === 'watch'));
  check('art arda zor günler → dikkat', b.checks.some(c => c.id === 'hardrun' && /7/.test(c.title)), JSON.stringify(b.stats));
  check('gözden geçirilecek günler listelenir (MD-1)', b.checks.some(c => c.id === 'days-review' && c.dates.includes(add(ws, 4))));
  check('kötü hafta puanı iyi haftadan düşük ve "gözden geçir"', b.score < w.score && b.verdict.id === 'review', String(b.score));
  check('hafta bulguları sıralı', b.checks.every((c, i, a) => !i || ['high', 'watch', 'good', 'info'].indexOf(a[i - 1].level) <= ['high', 'watch', 'good', 'info'].indexOf(c.level)));

  /* geçen haftaya göre sıçrama */
  const jump = { [add(ws, -5)]: day(speed()), [add(ws, -3)]: day(speed()) };
  [0, 2, 4].forEach(i => { jump[add(ws, i)] = day(strength()); });
  const j = A.asEvaluateWeek(team(jump), ws, { todayKey: '2026-12-01' });
  check('haftalık yük %50+ arttı → öncelikli', j.checks.some(c => c.id === 'wjump' && c.level === 'high'), JSON.stringify(j.stats));

  const e = A.asEvaluateWeek(team({}), ws, { todayKey: '2026-12-01' });
  check('boş hafta: değerlendirilecek program yok', e.status === 'empty' && e.score == null);

  /* yapay zekâya giden haftalık gerçekler */
  const ath = [{ id: 'a1', name: 'Ali Kaya', injuries: [] }];
  const tw = team({ [add(ws, 2)]: day(strength({ athletes: ['a1'] })), [M]: day(match()) }, { athletes: ath });
  const wf = A.asWeekFacts(A.asEvaluateWeek(tw, ws, { todayKey: '2026-12-01' }), tw, A.asCodebook(ath));
  const wfs = JSON.stringify(wf);
  check('haftalık gerçekler 7 gün taşır', wf.days.length === 7);
  check('haftalık gerçeklerde egzersizler var', wfs.includes('Back Squat'));
  check('haftalık gerçeklerde sporcu adı yok, kod var', !/Ali|Kaya/.test(wfs) && wfs.includes('[A1]'), wfs.slice(0, 200));
}

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
