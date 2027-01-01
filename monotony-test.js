/* ═══════════════════════════════════════════════════════════════════════════
   MONOTONİ & ZORLANMA SINAMASI — src/app/080 (weekMono), 085 (motor), 086 (ekran dili)

   index.html'deki betiğin kendisi (tools/load-app.js) yüklenir; sınanan kod koçun
   ekranındaki koddur. Beklenen değerler elle hesaplanmış örneklerdir. "Bugün" her
   testte açıkça verilir (tk), saatten bağımsızdır.

   Çalıştırma:  node monotony-test.js
   ═══════════════════════════════════════════════════════════════════════════ */
const { loadApp } = require('./tools/load-app.js');
const A = loadApp(['weekMono', 'monoCtx', 'monoWin', 'monoWeek', 'monoEval', 'monoRef', 'monoRefStat', 'monoClass', 'monoRolling', 'monoCombos',
  'monoPlannedSes', 'monoPlannedDay', 'monoActualDay', 'monoLogIndex', 'setDayStatus', 'monoReadinessChange', 'monoDefaultSrc', 'monoScale',
  'monoZoneOf', 'monoVerdict', 'monoStatusText', 'monoShown', 'monoShownTxt', 'monoApproxTxt', 'monoF2', 'monoMinPctOf', 'MONO_CFG', 'MonoBar', 'getAthleteRisks', 'athACWR', 'athDayLoad', 'fmt', 'addD',
  'parseD', 'sow', 'today', 'setLang', 'syncSessionsToAthletes', 'migrateTeamAthlete', 'mergeCheckins', 'plannedDayLoadMap', 'teamDailyLoadMap',
  'wltRows', 'spActualMap', 'buildLoadReport', 'buildWeekHTMLDoc', 'weekShareText', 'smEnc', 'smDec', 'SESS', 'SP_BLANK', 'spData', 'sesKind', 'sesConvert', 'sesTypeOf', 'athTrainingDays', 'tibPlanSes']);
A.setLang('tr');

let pass = 0, fail = 0;
function check(name, ok, detail) {
  ok ? pass++ : fail++;
  console.log(`  ${ok ? 'GEÇTİ' : 'KALDI'}  ${name}${!ok && detail !== undefined ? '\n          ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''}`);
}
function group(t) { console.log('\n── ' + t); }
const near = (a, b, e) => a != null && b != null && Math.abs(a - b) <= (e == null ? 1e-9 : e);
const r2 = v => Math.round(v * 100) / 100;
const add = (k, n) => A.fmt(A.addD(A.parseD(k), n));
const MON = '2026-03-02';            // Pazartesi
const TK = add(MON, 7);              // değerlendirilen haftanın ertesi günü
let n = 0; const uid = () => 'u' + (++n);
const ath = (id, over) => ({ id, name: id, days: {}, srpeLog: [], wellness: [], injuries: [], ...(over || {}) });
const row = (date, v) => ({ id: uid(), date, totalLoad: v });
/* loads: sayı → kayıt, 0 → doğrulanmış dinlenme, null → hiçbir şey */
function fill(a, ws, loads) {
  loads.forEach((v, i) => { const k = add(ws, i); if (v === 0) a.days = A.setDayStatus(a.days, k, 'rest'); else if (v != null) a.srpeLog.push(row(k, v)); });
  a.srpeLog = [...a.srpeLog]; return a;
}
const ses = over => ({ id: uid(), name: 'Seans', kind: 'sc', duration: 60, sRPE: '', au: '', athletes: [], blocks: [], ...over });
const ctx = (days, as, tk, pct) => A.monoCtx(days, as, tk || TK, pct == null ? 90 : pct);

group('Foster hesabı (şartname testleri 1–5)');
{
  const t1 = A.weekMono([899, 884, 518, 863, 440, 749, 424]);
  check('T1 toplam 4777, ort. 682,43, SS 198,99, monotoni 3,43, zorlanma 16383',
    t1.total === 4777 && r2(t1.mean) === 682.43 && r2(t1.sd) === 198.99 && r2(t1.monotony) === 3.43 && Math.round(t1.strain) === 16383 && t1.status === 'ok', t1);
  check('T1 zorlanma yuvarlanmamış monotoniyle: toplam × ort ÷ SS', near(t1.strain, t1.total * t1.monotony, 1e-6) && Math.round(4777 * 3.43) !== Math.round(t1.strain));
  const t2 = A.weekMono([899, 884, 518, 863, 440, 749, 0]);
  check('T2 toplam 4353, monotoni 2,04, zorlanma 8880', t2.total === 4353 && r2(t2.monotony) === 2.04 && Math.round(t2.strain) === 8880, t2);
  const t3 = A.weekMono(Array(7).fill(500));
  check('T3 eşit yük: SS 0, monotoni ve zorlanma null, no_variability', t3.total === 3500 && t3.sd === 0 && t3.monotony === null && t3.strain === null && t3.status === 'no_variability', t3);
  const t4 = A.weekMono(Array(7).fill(0));
  check('T4 tümü 0: monotoni null, zorlanma 0, no_load', t4.total === 0 && t4.monotony === null && t4.strain === 0 && t4.status === 'no_load', t4);
  const t5 = A.weekMono([500, 600, null, 400, 300, 700, 0]);
  check('T5 eksik gün: incomplete, monotoni ve zorlanma null', t5.status === 'incomplete' && t5.monotony === null && t5.strain === null && !t5.isComplete && t5.validDays === 6 && t5.missingDays === 1, t5);
  check('kayan nokta: 7 × 0,1 de no_variability', A.weekMono(Array(7).fill(.1)).status === 'no_variability' && A.weekMono(Array(7).fill(333.3333333)).monotony === null);
  const all = [t1, t2, t3, t4, t5, A.weekMono([]), A.weekMono([NaN, 1, 2, 3, 4, 5, 6]), A.weekMono([1, 0, 0, 0, 0, 0, 0])];
  check('hiçbir sonuçta NaN / Infinity yok', all.every(w => ['mean', 'sd', 'monotony', 'strain', 'total'].every(k => w[k] === null || Number.isFinite(w[k]))));
  check('[{load}] ve düz sayı aynı sonuç', A.weekMono([1, 2, 3, 4, 5, 6, 7].map(load => ({ load }))).monotony === A.weekMono([1, 2, 3, 4, 5, 6, 7]).monotony);
}

group('Dinamik sınıf (test 6)');
{
  const ref = { mean: 1.8, sd: .4, stage: 'full', flat: false, n: 12 };
  const c = A.monoClass(2.6, ref);
  check('T6 ort 1,80 SS 0,40 değer 2,60 → Z +2,00 Çok Yüksek', near(c.z, 2, 1e-9) && c.key === 'vhigh' && A.monoZoneOf(c, ref).t === 'Çok Yüksek', c);
  const at = v => A.monoClass(v, ref).key;
  check('sınırlar: 0,99 çok düşük · 1,00 düşük · 1,40 normal · 2,19 normal · 2,20 yüksek · 2,59 yüksek',
    at(.99) === 'vlow' && at(1) === 'low' && at(1.39) === 'low' && at(1.4) === 'normal' && at(2.19) === 'normal' && at(2.2) === 'high' && at(2.59) === 'high');
  const sc = A.monoScale(2.6, ref);
  check('ölçek sınırları 1,00 / 1,40 / 2,20 / 2,60', sc.live && sc.bands.length === 5 && near(sc.bands[1].from, 1) && near(sc.bands[2].from, 1.4) && near(sc.bands[3].from, 2.2) && near(sc.bands[4].from, 2.6));
  check('ölçek büyük değere göre genişler', A.monoScale(9, ref).max > 9);
  check('yetersiz referans: nötr ölçek', !A.monoScale(1.9, { stage: 'none', n: 2 }).live && !A.monoScale(1.9, { ...ref, stage: 'prelim' }).live);
  const flat = A.monoRefStat(Array(12).fill(1.5));
  check('referans SS 0 → Z yok, açıklama var', flat.flat && A.monoClass(1.7, flat).z === null && A.monoZoneOf(A.monoClass(1.7, flat), flat).t === 'Referans değişkenliği bulunmuyor');
  const st = k => A.monoRefStat(Array.from({ length: k }, (_, i) => 1 + i * .1)).stage;
  check('aşamalar 3→yetersiz 4–7→ön 8–11→etkin 12→tam', st(3) === 'none' && st(4) === 'prelim' && st(7) === 'prelim' && st(8) === 'active' && st(11) === 'active' && st(12) === 'full');
  check('ön referansta sınıf rengi yok, sayılar var', (() => { const p = A.monoRefStat([1, 1.2, 1.4, 1.6]); const q = A.monoClass(3, p); return q.key === 'none' && q.z > 2 && p.mean != null; })());
}

group('Planlanan / gerçekleşen ayrımı (test 7–8)');
{
  const day = MON, days = { [day]: { date: day, sessions: [ses({ rpeTarget: 6, duration: 100 })] } };
  const a = ath('A'), b = ath('B'); a.srpeLog = [row(day, 700)]; b.srpeLog = [row(day, 900)];
  const c = ctx(days, [a, b]);
  check('T7 planlanan 600', A.monoWin(c, 'plan', null, add(MON, 6)).days[0].v === 600);
  check('T7 gerçekleşen 800', A.monoWin(c, 'act', null, add(MON, 6)).days[0].v === 800);
  const c8 = ctx(days, [ath('A'), ath('B')]);
  check('T8 veri yoksa gerçekleşen null, planlanan değer yerine geçmez', A.monoWin(c8, 'act', null, add(MON, 6)).days[0].v === null && A.monoWin(c8, 'plan', null, add(MON, 6)).days[0].v === 600);
  check('T8 sporcuda da null (kendi takviminde plan varken)', (() => {
    const s = days[day].sessions[0], x = ath('A', { days: { [day]: { date: day, sessions: [{ ...s, id: 'm', sourceId: s.id }] } } });
    return A.monoActualDay(days, x, day, TK).v === null && A.monoActualDay(days, x, day, TK).st === 'missing_srpe';
  })());
  check('sporcu ortalamasından dolan sRPE/AU plan sayılmaz', A.monoPlannedSes(ses({ rpeTarget: 6, duration: 100, sRPE: 8, au: 800, srpeFromManual: true })).v === 600);
  check('geçerli AU → hedef RPE × süre sırası', A.monoPlannedSes(ses({ au: 450, sRPE: 5, rpeTarget: 7, duration: 60 })).v === 450 && A.monoPlannedSes(ses({ sRPE: 5, rpeTarget: 7, duration: 60 })).v === 300);
  check('maçın planlanan yükü yoksa gün bilinmez, yazılırsa kullanılır', A.monoPlannedSes(ses({ kind: 'match' })).v === null && A.monoPlannedSes(ses({ kind: 'match', planAU: 540 })).v === 540);
  const two = { [day]: { date: day, sessions: [ses({ rpeTarget: 5, duration: 60 }), ses({ rpeTarget: 7, duration: 90 })] } };
  check('günde iki seans toplanır', A.monoPlannedDay(two, day).v === 300 + 630);
  const moved = { [add(day, 1)]: two[day] };
  check('seans taşınınca plan kendiliğinden güncellenir', A.monoPlannedDay(moved, day).v === 0 && A.monoPlannedDay(moved, add(day, 1)).v === 930);
  check('mevcut günlük yük haritaları değişmedi (ACWR yolu)', A.plannedDayLoadMap({ [day]: { sessions: [ses({ au: 300 })] } })[day] === 300 && A.teamDailyLoadMap({}, [a, b])[day] === 800);
}

group('sRPE kayıtları: yineleme, parçalar, eksikler');
{
  const d = MON, one = rows => A.monoActualDay({}, ath('A', { srpeLog: rows }), d, TK);
  check('geçerli toplam varken parçalar yeniden toplanmaz', one([{ id: '1', date: d, totalLoad: 700, tpLoad: 400, scLoad: 300 }]).v === 700);
  check('toplam yoksa parçalar toplanır (yük ya da RPE × dk)', one([{ id: '1', date: d, tpLoad: 400, scRPE: 5, scDuration: 60 }]).v === 700);
  check('aynı gönderim iki kez → bir kez (en yeni)', one([{ id: '1', srcId: 's1', date: d, totalLoad: 500, submittedAt: '2026-03-02T10:00' }, { id: '2', srcId: 's1', date: d, totalLoad: 600, submittedAt: '2026-03-02T12:00' }]).v === 600);
  check('eski kopya sonda dursa da en yeni kalır', one([{ id: '2', srcId: 's1', date: d, totalLoad: 600, submittedAt: '2026-03-02T12:00' }, { id: '1', srcId: 's1', date: d, totalLoad: 500, submittedAt: '2026-03-02T10:00' }]).v === 600);
  check('aynı günün ayrı seansları korunur', one([{ id: '1', date: d, sessionId: 'a', scRPE: 5, scDuration: 60, scLoad: 300, totalLoad: 300 }, { id: '2', date: d, sessionId: 'b', tpRPE: 6, tpDuration: 90, tpLoad: 540, totalLoad: 540 }]).v === 840);
  check('koçun düzelttiği tür form satırında ikinci kez sayılmaz', one([{ id: '1', srcId: 'f', date: d, tpLoad: 540, tpRPE: 6, tpDuration: 90, scLoad: 300, scRPE: 5, scDuration: 60, totalLoad: 840 }, { id: '2', date: d, sessionId: 'b', tpRPE: 8, tpDuration: 90, tpLoad: 720, totalLoad: 720 }]).v === 1020);
  check('süre eksik / RPE eksik / kısmi ayrılır', one([{ id: '1', date: d, tpRPE: 6 }]).st === 'missing_duration' && one([{ id: '1', date: d, tpDuration: 60 }]).st === 'missing_srpe' &&
    (r => r.st === 'partial' && r.v === null && r.known === 300)(one([{ id: '1', date: d, scRPE: 5, scDuration: 60, tpRPE: 6 }])));
  const a = ath('A', { srpeLog: [row(d, 500)] });
  A.monoLogIndex(a); const edited = { ...a, srpeLog: [{ ...a.srpeLog[0], totalLoad: 650 }] };
  check('geçmiş kayıt düzeltilince sonuç güncellenir', A.monoActualDay({}, a, d, TK).v === 500 && A.monoActualDay({}, edited, d, TK).v === 650);
}

group('Dinlenme, katılmama, iptal, gelecek');
{
  const d = MON, D = st => ({ [d]: { date: d, sessions: [], dayStatus: st } });
  check('boş gün dinlenme sayılmaz', A.monoActualDay({}, ath('A'), d, TK).v === null && A.monoActualDay({}, ath('A'), d, TK).st === 'unverified');
  check('doğrulanmış takım dinlenmesi 0', (r => r.v === 0 && r.st === 'rest')(A.monoActualDay(D('rest'), ath('A'), d, TK)));
  check('doğrulanmış bireysel dinlenme 0', A.monoActualDay({}, ath('A', { days: D('rest') }), d, TK).v === 0);
  const s = ses({}), T = st => ({ [d]: { date: d, sessions: [s], ...(st ? { dayStatus: st } : {}) } });
  check('sonradan seans eklenen günde dinlenme geçersiz', A.monoActualDay(T('rest'), ath('A'), d, TK).st === 'missing_srpe');
  check('iptal edilen antrenman 0', (r => r.v === 0 && r.st === 'cancelled')(A.monoActualDay(T('cancelled'), ath('A'), d, TK)));
  check('katılmadı: yalnız koç doğrularsa 0', A.monoActualDay(T(), ath('A', { days: D('absent') }), d, TK).st === 'absent' &&
    (r => r.v === null && r.st === 'not_assigned')(A.monoActualDay({ [d]: { sessions: [{ ...s, athletes: ['B'] }] } }, ath('A'), d, TK)));
  check('kayıt varsa durum onu ezmez', A.monoActualDay(D('rest'), ath('A', { srpeLog: [row(d, 400)] }), d, TK).v === 400);
  check('gelecek ve bugünün girilmemiş günü bekliyor, 0 değil', A.monoActualDay({}, ath('A'), add(TK, 1), TK).st === 'pending' && A.monoActualDay({}, ath('A'), TK, TK).st === 'pending');
  const days = A.setDayStatus({}, d, 'rest');
  check('durum geri alınınca gün iz bırakmaz', days[d].dayStatus === 'rest' && !(d in A.setDayStatus(days, d, '')));
  check('durumu olan sporcu günü seans senkronunda ve yüklemede silinmez', (() => {
    const x = ath('A', { days: { [d]: { date: d, sessions: [{ ...s, id: 'k', sourceId: s.id }], dayStatus: 'absent', dailyNotes: '' } } });
    const y = A.syncSessionsToAthletes([x], d, [s], [])[0];
    const z = A.migrateTeamAthlete(JSON.parse(JSON.stringify(x)), 't', {}, true);
    return y.days[d] && y.days[d].dayStatus === 'absent' && z.days[d] && z.days[d].dayStatus === 'absent';
  })());
}

group('Takım haftası: sabit grup, tamlık, sporcu ortalamasından farkı');
{
  const L1 = [600, 0, 500, 0, 700, 300, 0], L2 = [400, 200, 0, 600, 0, 500, 0];
  const as = [fill(ath('A'), MON, L1), fill(ath('B'), MON, L2)];
  const c = ctx({}, as), w = A.monoWeek(c, 'act', null, MON);
  const exp = A.weekMono(L1.map((v, i) => (v + L2[i]) / 2));
  check('takım monotonisi = günlük ortalama yüklerin monotonisi', near(w.monotony, exp.monotony) && near(w.strain, exp.strain) && w.included === 2 && w.eligible === 2 && w.completeness === 100, w.monotony);
  const m = as.map(a => A.monoWeek(c, 'act', a, MON).monotony);
  check('bireysel monotonilerin ortalaması değildir', Math.abs(w.monotony - (m[0] + m[1]) / 2) > .05);
  check('günlük ortalama yuvarlanmaz', (() => {
    const x = [fill(ath('A'), MON, [100, 200, 300, 100, 50, 0, 0]), fill(ath('B'), MON, [101, 200, 301, 100, 50, 0, 0]), fill(ath('C'), MON, [100, 200, 300, 100, 50, 0, 0])];
    return near(A.monoWeek(ctx({}, x), 'act', null, MON).days[0].v, 301 / 3);
  })());
  const ten = Array.from({ length: 10 }, (_, i) => fill(ath('S' + i), MON, L1.map(v => v ? v + i * 10 : 0)));
  check('9/10 = %90 → hesaplanır, grup sabit 9 kişi', (() => {
    const x = [...ten.slice(0, 9), fill(ath('E'), MON, [5000, null, 500, 0, 700, 300, 0])], q = A.monoWeek(ctx({}, x), 'act', null, MON);
    return q.completeness === 90 && q.status === 'ok' && q.included === 9 && q.days.every(z => z.n === 9) && q.days[0].v < 1000 && q.missing.length === 1 && q.missing[0].days[0].dk === add(MON, 1);
  })());
  const eight = [...ten.slice(0, 8), fill(ath('E'), MON, [500, null, 500, 0, 700, 300, 0]), fill(ath('F'), MON, [null, null, null, null, null, null, null])];
  const q = A.monoWeek(ctx({}, eight), 'act', null, MON);
  check('8/10 = %80 → takım monotonisi yok, sınıf yok, eksikler görünür', q.status === 'insufficient_data' && q.monotony === null && q.strain === null && q.cls.mono.key === 'none' && q.missing.length === 2 && q.included === 8 && q.eligible === 10, q.status);
  check('eşik tutmayınca yaklaşık değer sabit gruptan (8 tam + 1 boş günü dinlenme sayılan), kesin alana girmez', (() => {
    const same = [...ten.slice(0, 8), fill(ath('E2'), MON, [500, 0, 500, 0, 700, 300, 0])];
    return q.approx.included === 9 && near(q.approx.monotony, A.monoWeek(ctx({}, same), 'act', null, MON).monotony) && q.monotony === null && !w.approx;
  })());
  check('yaklaşık: seanssız kayıtsız gün dinlenme, seansı olup kaydı olmayan gün eksik, kayıtsız sporcu dışarıda', (() => {
    const x = [fill(ath('G'), MON, [600, null, 500, null, 700, 300, null]), ath('H')];
    const g = A.monoWeek(ctx({}, x), 'act', null, MON), d = add(MON, 1);
    const h = A.monoWeek(ctx({ [d]: { date: d, sessions: [ses({})] } }, x), 'act', null, MON);
    return g.monotony === null && g.approx.included === 1 && near(g.approx.monotony, A.weekMono([600, 0, 500, 0, 700, 300, 0]).monotony) && h.approx === null;
  })());
  check('eşik ayarlanabilir (%80)', A.monoWeek(ctx({}, eight, TK, 80), 'act', null, MON).status === 'ok' && A.monoMinPctOf({ monoMinPct: 80 }) === 80 && A.monoMinPctOf({}) === 90 && A.monoMinPctOf({ monoMinPct: 5 }) === 90);
  check('sonradan katılan ve hafta boyu sakat sporcu beklenmez', (() => {
    const x = [...ten.slice(0, 3), ath('Y', { joinDate: add(MON, 3) }), ath('Z', { injuries: [{ sidelinedDate: add(MON, -5), actualReturn: '' }] })];
    const w2 = A.monoWeek(ctx({}, x), 'act', null, MON); return w2.eligible === 3 && w2.status === 'ok';
  })());
  check('takım değişince (başka kadro) sonuç karışmaz', A.monoWeek(ctx({}, [as[0]]), 'act', null, MON).monotony !== w.monotony);
}

group('Süren hafta, kayan 7 gün');
{
  const a = fill(ath('A'), add(MON, -7), [500, 0, 400, 300, 0, 600, 0]); fill(a, MON, [450, 300, 0, null, null, null, null]);
  const tk = add(MON, 3), c = ctx({}, [a], tk);
  const w = A.monoWeek(c, 'act', null, MON);
  check('süren hafta: kesin monotoni yok, eldeki toplam var', w.status === 'ongoing' && w.monotony === null && w.strain === null && w.total === 750 && A.monoStatusText(w.status) === 'Hafta devam ediyor');
  check('gelecek günler 0 değil null', w.days.slice(3).every(d => d.v === null && d.st !== 'done'));
  const r = A.monoRolling(c, a);
  check('kayan 7 gün dünle biter, dünden önceki yedi gün', r.end === add(MON, 2) && near(r.monotony, A.weekMono([300, 0, 600, 0, 450, 300, 0]).monotony));
  check('takımın kayan 7 günü', A.monoRolling(c, null).monotony === r.monotony);
  check('biten haftanın varsayılanı gerçekleşen, süren ve gelecek planlanan', A.monoDefaultSrc(add(MON, -7), tk) === 'act' && A.monoDefaultSrc(MON, tk) === 'plan' && A.monoDefaultSrc(add(MON, 7), tk) === 'plan');
  check('gelecek hafta bekliyor', A.monoWeek(c, 'act', null, add(MON, 7)).status === 'pending');
}

group('Referans penceresi: yalnız önceki 12 hafta, sızıntı yok');
const pat = i => [500 + 37 * (i * 7 % 5), 0, 300 + 23 * (i * 3 % 7), 600, 0, 200 + 41 * (i * 5 % 6), 0];
{
  const a = ath('A'); for (let i = 1; i <= 15; i++) fill(a, add(MON, -7 * i), pat(i));
  fill(a, MON, [610, 600, 590, 600, 605, 600, 0]);
  const c = ctx({}, [a]), ev = A.monoWeek(c, 'act', a, MON);
  const ws = Array.from({ length: 12 }, (_, i) => A.weekMono(pat(i + 1)).monotony), mean = ws.reduce((x, y) => x + y, 0) / 12, sd = Math.sqrt(ws.reduce((x, y) => x + (y - mean) ** 2, 0) / 11);
  check('ortalama ve SS önceki 12 haftadan (değerlendirilen hafta hariç)', near(ev.ref.mono.mean, mean) && near(ev.ref.mono.sd, sd) && ev.ref.mono.n === 12 && ev.ref.mono.stage === 'full', ev.ref.mono);
  check('Z = (değer − ort) ÷ SS ve Çok Yüksek', near(ev.cls.mono.z, (ev.monotony - mean) / sd) && ev.cls.mono.key === 'vhigh');
  const later = { ...a, srpeLog: a.srpeLog.map(e => e.date >= MON ? { ...e, totalLoad: 9999 } : e) };
  check('sonraki veri geçmiş haftanın referansını değiştirmez', near(A.monoWeek(ctx({}, [later]), 'act', later, add(MON, -7)).ref.mono.mean, A.monoWeek(c, 'act', a, add(MON, -7)).ref.mono.mean));
  check('referans plan ile gerçekleşeni karıştırmaz', A.monoWeek(c, 'plan', a, MON).ref.mono.n === 0);
  const s = A.monoWeek(ctx({}, [a], add(MON, 3)), 'act', a, MON);
  check('süren haftada da referans önceki 12 biten hafta', near(s.ref.mono.mean, mean) && s.cls.mono.key === 'none');
  const bad = { ...a, days: { ...a.days } }; delete bad.days[add(MON, -7 + 1)];
  const eb = A.monoWeek(ctx({}, [bad]), 'act', bad, MON);
  check('geçersiz hafta referanstan elenir, pencere geriye uzamaz', eb.ref.mono.n === 11 && eb.ref.load.n === 11 && eb.ref.mono.stage === 'active');
  check('önceki haftaya fark', near(ev.chg.load, (ev.total - ev.prev.total) / ev.prev.total * 100));
  const b = ath('B'); for (let i = 1; i <= 8; i++) fill(b, add(MON, -7 * i), i === 3 ? Array(7).fill(400) : pat(i)); fill(b, MON, pat(2));
  const e2 = A.monoWeek(ctx({}, [b]), 'act', b, MON);
  check('monotonisi tanımsız hafta yük referansında kalır, monotonininkinde kalmaz', e2.ref.load.n === 8 && e2.ref.mono.n === 7 && e2.ref.mono.stage === 'prelim');
}

group('Uyarılar');
{
  const T = A.fmt(A.today), yes = add(T, -1);
  const mk = weeks => { const a = ath('A'); for (let i = 1; i <= weeks; i++) fill(a, add(yes, -6 - 7 * i), pat(i)); fill(a, add(yes, -6), [610, 600, 590, 600, 605, 600, 0]); return a; };
  const r = A.getAthleteRisks({ athletes: [mk(12)], days: {} });
  check('kişisel Z ≥ 2 → öncelikli inceleme, birleşik açıklama', r.length === 1 && r[0].metric === 'mono' && r[0].severity === 'high' && r[0].action === 'priority' && r[0].z >= 2 && r[0].combos[0] === 'monoLoad', r);
  check('7 geçerli hafta → otomatik monotoni uyarısı yok', !A.getAthleteRisks({ athletes: [mk(7)], days: {} }).some(x => x.metric === 'mono'));
  check('sabit 2,0 eşiği kalktı: alışılmış yüksek monotoni uyarmaz', (() => {
    const a = ath('A'); for (let i = 0; i <= 12; i++) fill(a, add(yes, -6 - 7 * i), [600, 610, 590, 600, 605, 600, 20 * (i % 4)]);
    const ev = A.monoRolling(A.monoCtx({}, [a]), a); return ev.monotony > 2 && !A.getAthleteRisks({ athletes: [a], days: {} }).some(x => x.metric === 'mono');
  })());
  check('hazır oluş uyarısı değişmedi', A.getAthleteRisks({ athletes: [ath('R', { wellness: [{ date: T, readiness: 2 }] })] })[0].metric === 'readiness');
  const E = (l, m, s) => ({ cls: { load: { key: l }, mono: { key: m }, strain: { key: s || 'normal' } } });
  check('birleşik okuma', A.monoCombos(E('high', 'high'), null)[0] === 'monoLoad' && A.monoCombos(E('normal', 'vhigh'), null)[0] === 'monoOnly' && A.monoCombos(E('low', 'high'), null)[0] === 'monoLow' &&
    A.monoCombos(E('high', 'low'), null)[0] === 'spread' && A.monoCombos(E('normal', 'normal', 'high'), -.7)[0] === 'strainWell' && !A.monoCombos(E('normal', 'normal', 'high'), -.2).length && !A.monoCombos(E('none', 'none', 'none'), -2).length);
}
module.exports = { A, ath, fill, ses, add, pat, check, group };

/* Ekran ↔ rapor tutarlılığı ve başarım: monotony-test'in ikinci yarısı. */
require('./tools/monotony-consistency.js')({ A, ath, fill, ses, add, pat, check, group, near });

group('Takvimin yaklaşık değeri: planlanan yükü olmayan müsabaka, kaydı eksik hafta');
{
  const wk = (...list) => Object.fromEntries(list.map((l, i) => [add(MON, i), { date: add(MON, i), sessions: l }]));
  const bb = { kind: 'tp', duration: 90, rpeTarget: 6 }, sc = { duration: 50, rpeTarget: 6 }, mt = { kind: 'match', duration: 90, sRPE: 6.4, au: 578, srpeFromManual: true };
  const plan = (...list) => A.monoWeek(ctx(wk(...list), []), 'plan', null, MON);
  const p = plan([ses(bb)], [ses(mt)], [ses(sc)], [ses(bb)], [], [], [ses(bb), ses(sc)]);
  const exp = A.weekMono([540, 630, 300, 540, 0, 0, 840]);
  check('plan: müsabaka RPE 7 × süre sayılır, kesin alanlar boş kalır', p.monotony === null && p.strain === null && p.status === 'incomplete' && p.cls.mono.key === 'none' &&
    near(p.approx.monotony, exp.monotony) && near(p.approx.strain, exp.strain) && p.approx.total === 2850 && p.days[1].v === null, p.approx);
  check('ekranda ≈ ile yazılır, kesin değer işaretsizdir', A.monoShownTxt(p) === '≈ ' + A.monoF2(exp.monotony) && !A.monoShownTxt(plan([ses(bb)], [ses(sc)], [], [], [], [], [])).includes('≈') && A.monoApproxTxt(p).includes('RPE 7'));
  check('sporcuların maça verdiği puan plana karışmaz', near(plan([ses(bb)], [ses({ ...mt, au: 99, sRPE: 1.1 })], [ses(sc)], [ses(bb)], [], [], [ses(bb), ses(sc)]).approx.monotony, exp.monotony));
  check('süresi olmayan müsabaka ve hedefsiz toparlanma: tahmin yok', plan([ses(bb)], [ses({ ...mt, duration: '' })]).approx === null && plan([ses(bb)], [ses({ focus: ['Recovery'] })]).approx === null && A.monoShownTxt(plan([ses({ ...mt, duration: '' })])) === '—');
  check('planlanan yükü yazılan müsabaka kesin hesaplanır', plan([ses(bb)], [ses({ ...mt, planAU: 500 })], [], [], [], [], []).monotony !== null);
  const a = fill(ath('A'), MON, [600, null, 500, null, 700, 300, null]), one = d => A.monoWeek(ctx(d, [a]), 'act', a, MON);
  check('tek sporcu: seanssız kayıtsız gün dinlenme sayılır, seansı olup kaydı olmayan gün hesaplatmaz', one({}).monotony === null && near(one({}).approx.monotony, A.weekMono([600, 0, 500, 0, 700, 300, 0]).monotony) &&
    one({ [add(MON, 1)]: { sessions: [ses({})] } }).approx === null);
  check('yaklaşık haftalar referansa girmez', A.monoRef(ctx({}, [a]), 'act', a, add(MON, 13)).mono.n === 0);
}

group('Haftalık plan kartı (180): gerçekleşen yük, eksik kayıt, uyarılar');
{
  const W0 = A.fmt(A.sow(A.today)), TD = A.fmt(A.today), wk = i => add(W0, 7 * i);
  const weeks = [-4, -3, -2, -1, 0, 1].map(i => ({ week: wk(i), period: 'comp', taper: false }));
  const rows = (days, o) => A.wltRows({ setup: { competitions: (o && o.comps) || [], loadRef: 3000 }, days, athletes: (o && o.aths) || [], weekOverrides: (o && o.ov) || {} }, weeks).rows;
  const typed = (k, au) => ({ [k]: { sessions: [ses({ au })] } });
  const load = (i, v) => fill(ath('L' + i), wk(i), Array(7).fill(v)).srpeLog;

  const plan = rows({ ...typed(wk(-1), 420), ...typed(wk(1), 420), ...typed(TD, 500) });
  check('gelecek haftanın ve bugünün planı gerçekleşen sayılmaz', plan[5].au === 0 && plan[4].dl.find(d => d.k === TD).au === 0, plan.map(r => r.au));
  check('kaydı olmayan geçmiş günde elle yazılan yük sayılır ve işaretlenir', plan[3].au === 420 && plan[3].est === 420 && plan[3].dl[0].est, plan[3]);
  const k = wk(-1), both = A.spActualMap({ [k]: { sessions: [ses({ au: 900 })] } }, [ath('a', { srpeLog: [row(k, 300)] }), ath('b', { srpeLog: [row(k, 500)] })], TD);
  check('sporcu kaydı elle yazılan yükün önüne geçer', both[k].v === 400 && !both[k].est, both[k]);

  const only = v => ath('x', { srpeLog: v });
  check('boş geçmiş haftalardan sonra normal hedef ani artış değildir', !rows(typed(wk(-1), 420))[4].flags.includes('spike'));
  const full = [-4, -3, -2].flatMap(i => load(i, 300));
  const spk = rows({}, { aths: [only([...full, ...load(-1, 500)])] });
  check('kayıtları tam haftalarda gerçek sıçrama hâlâ uyarır', spk[3].flags.includes('spike') && spk[3].chg === 67, spk[3]);
  const sesDays = Object.fromEntries([0, 1, 2, 3].map(d => [add(wk(-2), d), { sessions: [ses()] }]));
  const thin = rows(sesDays, { aths: [only([...load(-4, 430), ...load(-3, 430), row(wk(-2), 400), ...load(-1, 430)])] });
  check('kaydı eksik hafta: thin, değişim hesaplanmaz', thin[2].thin && thin[2].chg === null && thin[3].chg === null && !thin[3].thin, thin.map(r => [r.thin, r.chg]));

  const comps = n => [0, 2, 4, 6].slice(0, n).map(d => ({ date: add(wk(1), d) }));
  const dense = (n, load) => rows({}, { comps: comps(n), ov: { [wk(1)]: { load } } })[5].flags.includes('dense');
  check('yoğun maç: 3+ maç Normal yükte uyarır, Düşük yükte uyarmaz; 2 maç yalnız Yüksekte', dense(4, 'moderate') && dense(3, 'moderate') && !dense(4, 'low') && !dense(2, 'moderate') && dense(2, 'high'));

  const ed = o => rows({}, { ov: { [wk(0)]: o } })[4];
  check('boş kayıt ve yalnız etiket "düzenlenmiş" sayılmaz', !ed({}).edited && !ed({ focus: 'x' }).edited && ed({ target: 900 }).edited);
  check('dönemin kendi fazı değişiklik sayılmaz, başka faz sayılır', !ed({ phase: 'perf' }).edited && !ed({ phase: 'perf' }).set.phase && ed({ phase: 'gp' }).set.phase && ed({ phase: 'gp' }).edited);
  const s1 = ed({ emphasis: 'speed' }).steps, s2 = ed({ emphasis: 'power', emphasis2: 'power' }).steps;
  check('iki odak aynı olamaz', s1.emphasis === 'speed' && s1.emphasis2 === 'power' && s2.emphasis2 === 'none', [s1, s2]);
}

group('Boş Kutu: yalnız saat ve süre, antrenman değil');
{
  const b = () => A.SESS(A.spData(A.SP_BLANK)), k = MON, day = (...sessions) => ({ [k]: { date: k, sessions } });
  check('kendi türüyle açılır, adı ve odağı boştur', A.sesKind(b()) === 'blank' && A.sesTypeOf(b()) === 'Blank' && b().name === '' && !b().focus.length && b().duration === 60, b());
  check('planlanan yükü 0, bilinmiyor değil', A.monoPlannedSes(b()).v === 0 && A.tibPlanSes(b()) === 0);
  const p1 = A.monoPlannedDay(day(ses({ rpeTarget: 6 })), k), p2 = A.monoPlannedDay(day(ses({ rpeTarget: 6 }), b()), k);
  check('günün planlanan yükünü değiştirmez', p1.v === 360 && p2.v === 360 && !p2.est, [p1, p2]);
  const st = d => A.monoActualDay(d, ath('b'), k, TK).st;
  check('kaydı beklenmez: yalnız boş kutu olan gün boş gün gibidir', st(day(b())) === 'unverified' && st(day(ses())) === 'missing_srpe', [st(day(b())), st(day(ses()))]);
  check('doğrulanmış dinlenme gününü bozmaz', st(A.setDayStatus(day(b()), k, 'rest')) === 'rest');
  const td = A.athTrainingDays(day(b()), 'b', null, null);
  check('devamsızlık sayılmaz', td.attended === 0 && td.missed === 0, td);
  const sc = A.sesConvert(b(), 'Strength & Power'), back = A.sesConvert({ ...sc, name: 'Video' }, 'Blank');
  check('türü değişince tam seans olur, geri çevrilir ve adı korunur', A.sesKind(sc) === '' && sc.focus.length > 0 && sc.name !== '' && A.sesKind(back) === 'blank' && !back.focus.length && back.name === 'Video', [sc, back]);
}

console.log('\n' + '─'.repeat(64) + `\n  ${pass} geçti, ${fail} kaldı\n` + '─'.repeat(64));
process.exit(fail ? 1 : 0);
