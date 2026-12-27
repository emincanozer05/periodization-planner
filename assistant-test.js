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

const A = loadApp(['agSplit','agProposal','agEditable','agCommitAll','agCommandItem','agSystem','agNeedsData','agQuickChat','agModelOrder','agDialogue','agFailure','agCommand','agCommit','agDate','agReport','agMask','agentTopics','asActiveInjuries','makeDefaultTeam','agDays',
  'asEvaluateDay', 'asDailyReport', 'asSesLoad', 'asMdOf', 'asMatches', 'asLoadStats', 'asCodebook',
  'asDailyFacts', 'asEvalFacts', 'asVerdict', 'asLoader', 'asSquadState', 'asEvaluateWeek', 'asWeekFacts',
  'asSesBrief', 'asMatchPlay', 'asAthDay', 'asRegionOf', 'asSesTests', 'asDayHardness', 'asSystemDaily', 'asSystemWeek', 'asSystemEval',
  'asDropPastAdvice', 'asRetroChecks']);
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
  check('sakatlık kaydı tek başına uyarı/ceza doğurmaz (bölgesi bilinmiyor)', !ev.checks.some(x => /^inj/.test(x.id) || x.level === 'high'), JSON.stringify(ev.checks.map(x => x.id + ':' + x.level)));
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
  check('açık sakatlık → bilgi maddesi (kadro dışı denmez)', r.items.some(x => x.id === 'injured' && x.level === 'info' && x.athletes.join() === 'a1' && !/kadro dışı/.test(x.text)));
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
  const ath = [{ id: 'a1', name: 'Ali Kaya', injuries: [{ sidelinedDate: '2026-12-01', location: 'Sol diz' }] }];
  const tw = team({ [add(ws, 2)]: day(strength({ athletes: ['a1'] })), [M]: day(match()) }, { athletes: ath });
  const wf = A.asWeekFacts(A.asEvaluateWeek(tw, ws, { todayKey: '2026-12-01' }), tw, A.asCodebook(ath), '2026-12-01');
  const wfs = JSON.stringify(wf);
  check('haftalık gerçekler 7 gün taşır', wf.days.length === 7);
  check('haftalık gerçeklerde egzersizler var', wfs.includes('Back Squat'));
  check('haftalık gerçeklerde sporcu adı yok, kod var', !/Ali|Kaya/.test(wfs) && wfs.includes('[A1]'), wfs.slice(0, 200));
}

/* ─── maç ve test: planlanan süre / RPE / yük yok ───────────────────────── */
group('Maç ve test: süre, RPE ve yük tahmin edilmez');
{
  const m = A.asSesLoad(match());
  check('planlanmış maçın yükü 0, süresi kullanılmaz', m.au === 0 && m.dur === 0 && m.rpe === null, JSON.stringify(m));
  check('girilmiş maç yükü (AU) sayılır', A.asSesLoad(match({ au: '640' })).au === 640);
  const tst = ses({ name: 'Test', kind: 'test', focus: ['Testing'], duration: 60, tests: ['cmj', 'sprint', 'ift3015'] });
  check('test seansının yükü yok', A.asSesLoad(tst).au === 0 && A.asSesLoad(tst).dur === 0);
  const b = A.asSesBrief(tst);
  check('test özeti: seçilen testlerin adları, süre yok', b.kind === 'test' && b.tests.includes('CMJ') && b.tests.length === 3 && !b.duration, JSON.stringify(b));
  check('maç zor gün sayılır, test maksimalse zor', A.asDayHardness({ [M]: day(match()) }, M) >= 7 && A.asDayHardness({ [M]: day(tst) }, M) >= 7);
  check('yalnızca tarama testi zor gün değil', A.asDayHardness({ [M]: day(ses({ kind: 'test', tests: ['fms_deepSquat', 'ankleDF'] })) }, M) < 5);

  /* yapay zekâya: maçın dakika/RPE/yükü, testin süresi gitmez */
  const d0 = add(M, -1);
  const t = team({ [M]: day(match()), [d0]: day(tst) }, { athletes: [{ id: 'a1', name: 'Ali', injuries: [] }] });
  const r = A.asDailyReport(t, M);
  const f = A.asDailyFacts(r, A.asCodebook(t.athletes), t);
  const ms = f.today.sessions.find(x => x.kind === 'match');
  check('maç gerçeği: rakip var, dakika/RPE/yük yok', ms && ms.opponent === 'Rakip' && ms.minutes === undefined && ms.rpe === undefined && ms.load_au === undefined, JSON.stringify(ms));
  const r2 = A.asDailyReport(t, add(d0, -1));
  const f2 = A.asDailyFacts(r2, A.asCodebook(t.athletes), t);
  const ts = f2.tomorrow.sessions.find(x => x.kind === 'test');
  check('test gerçeği: test adları, dakika/RPE yok', ts && Array.isArray(ts.tests) && ts.tests.includes('20m Sprint') && ts.minutes === undefined && ts.rpe === undefined, JSON.stringify(ts));
}

group('Test günü: zamanlama, sıra, ağrı/sakatlık çakışması');
{
  const post = add(M, 1);
  const tst = o => ses(Object.assign({ name: 'Test', kind: 'test', tests: ['cmj', 'sprint'] }, o || {}));
  const ev = A.asEvaluateDay(team({ [M]: day(match()), [post]: day(tst()) }), post, { todayKey: '2026-12-01' });
  check('maç ertesi maksimal test → öncelikli', (ev.checks.find(x => x.id === 'test-md') || {}).level === 'high', JSON.stringify(ev.checks.map(x => x.id)));
  const pre = add(M, -1);
  const ev2 = A.asEvaluateDay(team({ [M]: day(match()), [pre]: day(tst()) }), pre, { todayKey: '2026-12-01' });
  check('maç arifesi maksimal test → öncelikli', (ev2.checks.find(x => x.id === 'test-pre') || {}).level === 'high');
  const d = '2026-12-02';
  const ev3 = A.asEvaluateDay(team({ [d]: day(tst({ tests: ['ift3015', 'cmj', 'fms_deepSquat'] })) }), d, { todayKey: '2026-11-01' });
  const ord = ev3.checks.find(x => x.id === 'test-order');
  check('test sırası: tarama → sıçrama → kondisyon en sonda', ord && /tarama.*sıçrama.*kondisyon/.test(ord.detail), ord && ord.detail);
  const ath = [{ id: 'k1', name: 'Kaan', injuries: [], wellness: [{ date: d, painMap: { 'Sol diz': 2 }, readiness: 4 }] },
    { id: 'k2', name: 'Kerem', injuries: [], wellness: [{ date: d, painMap: { 'Sağ omuz': 2 }, readiness: 4 }] }];
  const ev4 = A.asEvaluateDay(team({ [d]: day(tst()) }, { athletes: ath }), d, { todayKey: d });
  const pc = ev4.checks.find(x => x.id === 'pain-conflict');
  check('diz ağrısı + sıçrama/sprint testi → sporcuya özel uyarı', pc && pc.items.length === 1 && pc.items[0].id === 'k1' && pc.items[0].hits.includes('CMJ'), JSON.stringify(pc));
  check('omuz ağrısı sıçrama/sprint testiyle çakışmaz', !(pc && pc.items.some(x => x.id === 'k2')));
}

group('Sakatlık: programdan çıkar yok, bölge–hareket çakışması');
{
  check('bölge okunur: "Sol diz" → knee, "ayak bileği burkulması" → ankle, "arka uyluk" → hamstring',
    A.asRegionOf('Sol diz') === 'knee' && A.asRegionOf('ayak bileği burkulması') === 'ankle' && A.asRegionOf('Arka uyluk') === 'hamstring');
  const d = '2026-12-02';
  const knee = { id: 'i1', name: 'Efe', injuries: [{ sidelinedDate: '2026-11-25', location: 'Diz' }] };
  const shoulder = { id: 'i2', name: 'Arda', injuries: [{ sidelinedDate: '2026-11-25', location: 'Omuz' }] };
  const t = team({ [d]: day(strength()) }, { athletes: [knee, shoulder] });
  const ev = A.asEvaluateDay(t, d, { todayKey: '2026-11-01' });
  const ic = ev.checks.find(x => x.id === 'inj-conflict');
  check('diz sakatlığı + squat → dikkat (öncelikli değil), hareket adıyla', ic && ic.level === 'watch' && ic.items[0].id === 'i1' && ic.items[0].hits.includes('Back Squat'), JSON.stringify(ic));
  check('omuz sakatlığı alt vücut kuvvetiyle çakışmaz', ic && !ic.items.some(x => x.id === 'i2'));
  check('uyarıda "programdan çıkar" yok', !ev.checks.some(x => /çıkar|kadro dışı|remove/i.test(x.title + ' ' + x.detail)), JSON.stringify(ev.checks.map(x => x.detail)));

  /* bireysel program: sporcunun takviminde bireyselleştirilmiş seans → o değerlendirilir */
  const tses = strength({ id: 'TS1' });
  const indiv = ses({ id: 'IV1', name: 'Diz Rehab + Üst Vücut', focus: ['Strength'], indiv: { srcKey: `team:${d}:TS1` },
    blocks: [{ name: 'Ana', exercises: [{ name: 'Bench Press', sets: '4', reps: '6' }, { name: 'Hip Thrust', sets: '3', reps: '8' }] }] });
  const knee2 = Object.assign({}, knee, { days: { [d]: { sessions: [indiv] } } });
  const t2 = team({ [d]: day(tses) }, { athletes: [knee2] });
  const pr = A.asAthDay(t2, knee2, d);
  check('sporcunun günü: bireysel sürüm takım seansının yerine geçer', pr.individual && pr.sessions.length === 1 && pr.sessions[0].id === 'IV1', JSON.stringify(pr.sessions.map(s => s.id)));
  const ev2 = A.asEvaluateDay(t2, d, { todayKey: '2026-11-01' });
  check('bireysel programı bölgeyi yüklemiyor → olumlu, uyarı yok', ev2.checks.some(x => x.id === 'inj-ok' && x.level === 'good') && !ev2.checks.some(x => x.id === 'inj-conflict'), JSON.stringify(ev2.checks.map(x => x.id)));
  const pr3 = A.asAthDay(team({ [d]: day(tses) }), { id: 'z', days: {} }, d);
  check('takviminde bir şey yoksa takım seansı', !pr3.individual && pr3.sessions[0].id === 'TS1');
  const f = JSON.stringify(A.asEvalFacts(ev2, t2, A.asCodebook([knee2]), '2026-11-01'));
  check('gün gerçeklerinde bireysel program var, sporcu adı yok', f.includes('individual_programs') && f.includes('Hip Thrust') && !/Efe/.test(f), f.slice(0, 300));
}

group('Maçtan sonra: oynanan süreye göre MD+1');
{
  const post = add(M, 1);
  const ath = ['p1', 'p2', 'p3', 'p4'].map(id => ({ id, name: id.toUpperCase(), injuries: [], srpeLog: [] }));
  const mt = match({ id: 'MT', athletes: ['p1', 'p2', 'p3', 'p4'], match: { opponent: 'X', minutes: { p1: 34, p2: 30, p3: 4, p4: 0 } } });
  ath[0].srpeLog = [{ sessionId: 'MT', gameRPE: 9 }];
  const t = team({ [M]: day(mt), [post]: day(strength({ name: 'Telafi Kuvvet' })) }, { athletes: ath });
  const mp = A.asMatchPlay(t, M);
  check('süreler: çok oynayan p1,p2 · az oynayan p3,p4', mp.high.map(x => x.id).join() === 'p1,p2' && mp.low.map(x => x.id).join() === 'p3,p4' && mp.maxMin === 34, JSON.stringify(mp));
  check('RPE ≥9 olan sporcu ayrı', mp.hard.map(x => x.id).join() === 'p1');
  const ev = A.asEvaluateDay(t, post, { todayKey: '2026-12-01' });
  const sp = ev.checks.find(x => x.id === 'play-split');
  check('aynı program → dikkat: ikiye ayır', sp && sp.level === 'watch' && sp.groups.high.join() === 'p1,p2', JSON.stringify(ev.checks.map(x => x.id)));
  const t2 = team({ [M]: day(mt), [post]: day(strength({ name: 'Telafi', athletes: ['p3', 'p4'] }), recovery({ athletes: ['p1', 'p2'] })) }, { athletes: ath });
  const ev2 = A.asEvaluateDay(t2, post, { todayKey: '2026-12-01' });
  check('gruplara ayrılmış program → olumlu', (ev2.checks.find(x => x.id === 'play-split') || {}).level === 'good', JSON.stringify(ev2.checks.map(x => x.id + ':' + x.level)));
  const t3 = team({ [M]: day(match()), [post]: day(recovery()) }, { athletes: ath });
  check('süre girilmemişse bilgi', A.asEvaluateDay(t3, post, { todayKey: '2026-12-31' }).checks.some(x => x.id === 'play-none'));
  const r = A.asDailyReport(t, post);
  const f = JSON.stringify(A.asDailyFacts(r, A.asCodebook(ath), t));
  check('günlük gerçeklerde son maçın süreleri kodlu', f.includes('last_match_play') && f.includes('"minutes":34') && f.includes('high_minute_players'), f.slice(0, 200));
}

group('Geçmiş gün: öneri yok');
{
  const ws = '2026-12-07';
  const days = { [M]: day(match()) };
  days[add(M, -1)] = day(strength({ sRPE: '8' }));   // Cuma, MD-1, ağır
  days[add(ws, 1)] = day(strength({ sRPE: '8' }));
  const w = A.asEvaluateWeek(team(days), ws, { todayKey: '2026-12-12' });
  check('geçmiş MD-1 "gözden geçir" listesine girmez', !w.checks.some(c => c.id === 'days-review' && c.dates.includes(add(M, -1))), JSON.stringify(w.checks.map(c => c.id + ':' + (c.dates || []).join('|'))));
  check('günler zamanlamasını taşır', w.days[4].timing === 'past' && w.days[5].timing === 'today' && w.days[6].timing === 'upcoming');
  const wf = A.asWeekFacts(w, team(days), A.asCodebook([]), '2026-12-12');
  check('haftalık gerçeklerde her gün "timing" var', wf.days.every(d => ['past', 'today', 'upcoming'].includes(d.timing)));

  /* Geçmiş günün bulguları kayıttır: "şunu yap" açıklaması yok. */
  const past = w.days.find(d => d.date === add(M, -1));
  const pastWarn = past.checks.filter(c => c.level === 'high' || c.level === 'watch');
  check('geçmiş günde uyarı var ama öneri metni yok', pastWarn.length > 0 && pastWarn.every(c => c.retro && c.detail === ''), JSON.stringify(past.checks));
  const evUp = A.asEvaluateDay(team(days), add(M, -1), { todayKey: '2026-12-01' });
  check('aynı gün ileride iken öneri metni durur', evUp.checks.some(c => (c.level === 'high' || c.level === 'watch') && c.detail && !c.retro), JSON.stringify(evUp.checks));

  /* Yapay zekâya geçmiş gün için düzeltilecek bulgu gitmez; yalnızca ne olduğu gider. */
  const pastF = wf.days.filter(d => d.timing === 'past');
  check('geçmiş günlerde findings yok', pastF.every(d => d.findings === undefined));
  check('geçmiş programlı günde what_happened var', (wf.days.find(d => d.date === add(M, -1)).what_happened || []).length > 0);
  check('ileri günlerde findings durur', wf.days.filter(d => d.timing !== 'past' && d.fit_score != null).every(d => Array.isArray(d.findings)));
  check('öneri açık günler yalnızca bugün ve sonrası', JSON.stringify(wf.days_open_for_suggestions) === JSON.stringify(['2026-12-12', '2026-12-13']), JSON.stringify(wf.days_open_for_suggestions));
}

group('Geçmiş hafta: hafta bulguları kayda döner');
{
  const ws = '2026-11-30';
  const days = {};
  for (let i = 0; i < 7; i++) days[add(ws, i)] = day(strength({ sRPE: '8' }));
  const t = team(days);
  const wPast = A.asEvaluateWeek(t, ws, { todayKey: '2026-12-15' });
  const r0 = wPast.checks.find(c => c.id === 'rest0'), hr = wPast.checks.find(c => c.id === 'hardrun');
  check('bitmiş haftada "dinlenme yok" kayıt olarak yazılır', r0 && r0.retro && !/gerekli/.test(r0.detail), JSON.stringify(r0));
  check('bitmiş haftada art arda zor günler kayıt', hr && hr.retro && !/koymak/.test(hr.detail), JSON.stringify(hr));
  const wNow = A.asEvaluateWeek(t, ws, { todayKey: '2026-12-02' });
  const r1 = wNow.checks.find(c => c.id === 'rest0');
  check('hafta sürerken "dinlenme yok" önerisi durur', r1 && !r1.retro && /gerekli/.test(r1.detail), JSON.stringify(r1));
  const wf = A.asWeekFacts(wPast, t, A.asCodebook([]), '2026-12-15');
  check('bitmiş haftada öneri açık gün yok', wf.days_open_for_suggestions.length === 0);
  check('kayıt bulgusu yapay zekâya record_only gider', wf.week_findings.filter(f => f.record_only).length >= 2, JSON.stringify(wf.week_findings));
  check('günlük rapor bugünü geçmiş saymaz', !A.asRetroChecks([]).length && A.asDailyReport(t, '2026-12-02').fit.checks.every(c => !c.retro));
}

group('Kod bekçisi: önerilerde geçmiş gün yok');
{
  const past = ['2026-12-07', '2026-12-08'];   // Pazartesi, Salı
  const txt = ['Hafta maça göre kurulmuş.', '', '**Geçen günler**', '- Pazartesi ve Salı yük yüksekti.', '',
    '**Öneriler**', '- **Pazartesi (MD-5):** hacmi azalt.', '- Salı yerine hafif gün olsaydı daha iyiydi.',
    '- **Cumartesi (MD-1):** kısa hız bloğu.', '- Cuma (MD-2): kuvveti hafiflet.', '', 'Haftanın odağı: tazelik.'].join('\n');
  const out = A.asDropPastAdvice(txt, past);
  check('geçmiş güne öneri maddesi düşer', !/MD-5/.test(out) && !/Salı yerine/.test(out), out);
  check('ileri günlerin önerileri kalır', /Cumartesi \(MD-1\)/.test(out) && /Cuma \(MD-2\)/.test(out), out);
  check('"Geçen günler" özeti dokunulmaz', /Pazartesi ve Salı yük yüksekti/.test(out), out);
  const only = A.asDropPastAdvice('**Öneriler**\n- Pazartesi: azalt.\nHaftanın odağı: x', past);
  check('hepsi düşerse "ek öneri yok" yazar', /Kalan günler için ek öneri yok/.test(only) && !/azalt/.test(only), only);
  check('geçmiş gün yoksa metin aynen kalır', A.asDropPastAdvice(txt, []) === txt);
  check('"Cumartesi" "cuma" sanılmaz', /Cumartesi/.test(A.asDropPastAdvice('**Öneriler**\n- Cumartesi: hafif.', ['2026-12-11'])));
}

group('Asistanın kuralları (istemler)');
{
  const all = A.asSystemDaily() + A.asSystemEval() + A.asSystemWeek();
  check('üç istem de kuralları taşır', [A.asSystemDaily(), A.asSystemEval(), A.asSystemWeek()].every(x => x.includes('NEVER suggest removing an injured athlete')));
  check('geçmiş gün kuralı', /past day cannot be changed/.test(all));
  check('geçmiş gün kayıttır, öneri yalnızca açık günlere', /Past days are a record/.test(all) && /days_open_for_suggestions/.test(A.asSystemWeek()));
  check('haftalık istem haftayı bütün değerlendirir ve geçen günleri özetler', /Evaluate the week as a whole/.test(A.asSystemWeek()) && /Geçen günler/.test(A.asSystemWeek()));
  check('gün istemi geçmiş güne öneri vermez', /give no suggestions/.test(A.asSystemEval()));
  check('maçta takım süresi/RPE yok kuralı', /A match has no team duration, RPE or load/.test(all));
  check('test günü kuralı', /test session has no meaningful duration or RPE/.test(all));
  check('bireysel program kuralı', /individual_programs/.test(all));
  check('maç haftası yapısı kuralı (MD-1 RPE ≤5, MD ≤30 dk)', /MD-1: short and sharp \(speed\/quickness, RPE ≤5\)/.test(all) && /MD: at most ~30 min activation/.test(all));
  check('eklem ağrısı → yönlendirme, teşhis/risk puanı yok', /sits in a joint/.test(all) && /never give an injury probability or risk score/.test(all));
  check('18 yaş altı kuralı', /under-18 athletes/.test(all));
}

group('Asistan koç · sohbet, komut ve analiz');
require('./tools/agent-test')(A);

console.log(`\n${pass} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
