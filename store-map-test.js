/* ═══════════════════════════════════════════════════════════════════════════
   KAYIT BAZLI SENKRON — eşleme testi (senkron Faz 2, docs/veri-modeli.md)

   src/app/468-store-map.jsx'teki <store-map> bölümünü olduğu gibi alır ve sınar:
     1. gidiş-dönüş BİREBİR: smFromDocs(smToDocs(d)) ≡ d (gerçekçi veri, kenar durumlar, rastgele veri)
     2. her belge Firestore'a yazılabilir (iç içe dizi yok, ayrılmış ad yok, boyut sınırı)
     3. tek düzenleme = tek belge (senkron planı B3): bir test değeri, bir seans adı, yeni bir
        wellness kaydı, kütüphanenin başına bir egzersiz yalnızca KENDİ belgesini değiştirir
     4. iki cihaz (B1, B2): aynı başlangıçtan iki cihazın düzenlemeleri alan düzeyinde sırayla
        uygulanınca ikisi de kalır; aynı alan → son yazan kazanır; silinen kayda düzenleme düşer

   Kurulum gerekmiyor: `node store-map-test.js`
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, 'src', 'app', '468-store-map.jsx'), 'utf8');
const a = src.indexOf('/* <store-map>');
const z = src.indexOf('/* </store-map> */');
if (a < 0 || z < a) { console.error('468-store-map.jsx: <store-map> bölümü bulunamadı'); process.exit(1); }
// eslint-disable-next-line no-new-func
const SM = new Function(src.slice(a, z) + '; return { smToDocs, smFromDocs, smCheckDocs, smCanon, smEnc, smDec, smDiff, smApply, smOrder, SM_DOC_LIMIT, smSeasonView, smSeasonShared, smSeasonOf, smSeasonSwap,'
  + ' smScope, smScopeDocs, smOwnIndex, smOwnApply, smDelGuard, SM_DEL_GUARD };')();

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  if (ok) { pass++; console.log('  ok   ' + name); }
  else { fail++; console.log('  FAIL ' + name + (detail ? '\n       ' + detail : '')); }
};
const section = s => console.log('\n== ' + s);
const clone = o => JSON.parse(JSON.stringify(o));
const strip = d => { const c = clone(d); delete c.activeTeamId; return c; };
const roundTrip = d => SM.smFromDocs(SM.smToDocs(clone(d)));
const same = (x, y) => SM.smCanon(x) === SM.smCanon(y);
const firstDiff = (x, y, p = '') => {
  if (SM.smCanon(x) === SM.smCanon(y)) return null;
  if (!x || !y || typeof x !== 'object' || typeof y !== 'object' || Array.isArray(x) !== Array.isArray(y)) return p + ': ' + SM.smCanon(x).slice(0, 80) + ' ≠ ' + SM.smCanon(y).slice(0, 80);
  const keys = new Set([...Object.keys(x), ...Object.keys(y)]);
  for (const k of keys) { const r = firstDiff(x[k], y[k], p + '.' + k); if (r) return r; }
  return p + ': (sıra)';
};
const rt = (name, d) => { const back = roundTrip(d); check(name, same(back, strip(d)), firstDiff(back, strip(d))); };

/* ── gerçekçi bir hesap ───────────────────────────────────────────────────── */
const D = n => { const t = new Date(Date.UTC(2026, 10, 12) + n * 864e5); return t.toISOString().slice(0, 10); };
/* FMS görsel ölçümleri ve sprint video analizi: ikisi de testin içinde kimlikli liste. */
const FM = (id, o) => Object.assign({ id, shot: 's1', tool: 'angle', region: 'knee', name: 'flex', side: 'right', pts: [0.1, 0.2, 0.3, 0.4, 0.5, 0.6], value: 90, unit: '°', note: '', hidden: false }, o);
const SA = (id, o) => Object.assign({ id, v: 1, name: id, date: D(-60), phase: 'max', fps: 240, clip: { count: 240, gaps: [1, 2], known: true }, events: [30, 0, 1, 0.9, 62, 0, 0, -1], flips: [4], fixes: [], tape: null, poses: 'QUJD' }, o);
function realistic() {
  const exercises = ['Back Squat', 'RDL', 'Bench Press', 'Pull Up', 'Nordic Curl'].map((n, i) => ({ id: 'e' + i, name: n, type: 'Lower Body', muscle: ['quads', 'glutes'], contra: [], videoUrl: '', purpose: 'Kuvvet' }));
  const mkSession = (id, extra) => Object.assign({ id, name: 'Kuvvet', time: '10:00', duration: 60, purpose: 'Strength', focus: ['Strength'], sRPE: '', au: '', athletes: ['a0', 'a1'], sourceId: null,
    blocks: [{ id: id + 'b', name: 'Ana', exercises: [{ name: 'Back Squat', sets: '4', reps: '5', load: '80', description: '', superset: '', image: '', link: '' }] }], notes: '' }, extra || {});
  const days = {};
  for (let o = -10; o <= 10; o++) days[D(o)] = { date: D(o), dailyNotes: o === 0 ? 'Maç haftası' : '', sessions: o % 4 === 0 ? [] : [mkSession('ts' + (o + 20)), ...(o === 1 ? [mkSession('tp1', { time: '17:00' })] : [])] };
  const parkedDays = { [D(-400)]: { date: D(-400), dailyNotes: '', sessions: [mkSession('old1')] } };
  const athletes = [];
  for (let k = 0; k < 6; k++) {
    const ath = { id: 'a' + k, name: 'Sporcu ' + k + ' Ğüşiöç', dateOfBirth: '2008-03-1' + k, position: 'PG', photo: '', sex: 'M', levelTag: '', trainingProfile: { goal: 'güç' },
      phaseBank: { prep: { rows: [['Squat', 3], ['RDL', 2]] } }, programs: [{ id: 'pg' + k, name: 'Program', weeks: [[1, 2], [3]] }],
      tests: [-60, -30].map((o, i) => ({ id: 't' + k + i, date: D(o), cmj: 40 + k, height: 190, ohs: { score: 2, problems: ['', '', '', '', ''] }, circ: { thighRight: 55 },
        ...(k || i ? {} : { fms: { deepSquat: '2', shots: [{ id: 's1', move: 'deepSquat', view: 'side', side: '', pos: 'end', src: 'https://x/o.jpg', sm: '', w: 1200, h: 1600, cal: { pts: [0, 0, 1, 1], cm: 20 } }], measures: [FM('m0')] }, sprintVideo: { v: 1, list: [SA('v0')] } }) })),
      injuries: k % 2 ? [{ id: 'i' + k, location: 'diz', status: 'Active', date: D(-10) }] : [],
      measurements: [{ id: 'm' + k, srcTest: 't' + k + '0', date: D(-60), height: 190, weight: 85 }],
      wellness: [-2, -1, 0].map(o => ({ date: D(o), sleep: 4, fatigue: 3, soreness: 2, painMap: { 'Sağ diz önü': 2 } })),   // kimliksiz (eski kayıtlar)
      srpeLog: [-35, -2, -1].map(o => ({ id: 'r' + k + o, date: D(o), scRPE: 6, scDuration: 60, totalLoad: 360 })),
      nightLog: [{ id: 'n' + k, date: D(-1), hrv: 70, sleepHR: 48 }],
      liftLog: [{ id: 'l' + k, date: D(-1), ex: [{ k: 'sq', n: 'Squat', pl: { s: 3, r: 5, l: 80 } }] }],
      deletedSrpeSrcIds: ['x1'], phone: '', phoneCode: '+90',
      days: { [D(1)]: { date: D(1), dailyNotes: '', sessions: [mkSession('as' + k, { sourceId: 'tp1' })] } } };
    athletes.push(ath);
  }
  const team = { id: 'T1', setup: { sport: 'Basketball', teamName: 'A Takımı', clubName: 'Kulüp', seasonStart: D(-90), seasonEnd: D(200), competitions: [{ id: 'h_c1', date: D(5), name: 'Maç' }, { id: 'm_g2', srcId: 'g2', date: D(12), name: 'Lig' }], model: 'block', periods: null,
      roughPlan: { types: [{ id: 'str', name: 'Kuvvet', color: '#ef4444' }, { id: 'spd', name: 'Sürat', color: '#38bdf8' }], days: { [D(2)]: [{ id: 'bx1', t: 'str' }], [D(3)]: ['spd'] }, locs: ['Salon'] } },
    days, weekOverrides: { [D(-7)]: { label: 'Deload' } }, athletes, staff: [{ id: 's1', name: 'Yardımcı', role: 'Assistant' }],
    seasons: [{ id: 'S2' }, { id: 'S1', name: '2025' }], activeSeasonId: 'S2',
    seasonData: { S1: { setup: { teamName: 'A Takımı', seasonStart: D(-450), seasonEnd: D(-200) }, days: parkedDays, weekOverrides: {} } },
    tallySync: { workerUrl: '', autoSync: false }, checkin: { token: 'tok' }, indiv: { ai: { k1: { instr: { phases: [] } } } }, tplIndivAutoCleanup: true };
  const team2 = { id: 'T2', setup: { teamName: 'U16' }, days: {}, weekOverrides: {}, athletes: [], staff: [], seasons: [{ id: 'X' }], activeSeasonId: 'X', seasonData: {} };
  return { activeTeamId: 'T1', teams: [team, team2], templates: [{ id: 'tpl1', name: 'Şablon', session: { focus: [] } }], exercises,
    customTests: [{ id: 'c1', name: 'Test' }], tryouts: [{ id: 'y1', name: 'Aday', tests: {}, picked: ['cmj'] }], tryoutTests: [], testTemplates: [],
    researches: [{ id: 'rs1', title: 'Makale', authors: ['A', 'B'] }], savedResearch: [{ title: 'kimliksiz' }], interval: { work: 30, rest: 15 }, ai: { model: 'x' }, customMuscles: ['core'] };
}

section('gidiş-dönüş birebir');
rt('gerçekçi hesap (2 takım, park edilmiş sezon, sporcu takvimi, günlükler)', realistic());
rt('yeni hesap (makeDefault benzeri)', { activeTeamId: 'T', teams: [{ id: 'T', setup: { teamName: 'X' }, days: {}, weekOverrides: {}, athletes: [], staff: [], seasons: [{ id: 's' }], activeSeasonId: 's', seasonData: {} }], templates: [] });
rt('boş nesne', {});

section('kenar durumlar: bölünemeyen veri olduğu gibi kalır');
const edge = (name, mut) => { const d = realistic(); mut(d); rt(name, d); };
edge('aynı kimlikli iki test', d => { d.teams[0].athletes[0].tests[1].id = d.teams[0].athletes[0].tests[0].id; });
edge('kimliksiz sakatlık', d => { delete d.teams[0].athletes[1].injuries[0].id; });
edge('kimliksiz sporcu', d => { delete d.teams[0].athletes[2].id; });
edge('sayı kimlikli egzersiz', d => { d.exercises[0].id = 7; });
edge('iki günde aynı seans kimliği', d => { const ds = d.teams[0].days; const ks = Object.keys(ds).filter(k => ds[k].sessions.length); ds[ks[1]].sessions[0].id = ds[ks[0]].sessions[0].id; });
edge('geçersiz gün anahtarı (/ içeriyor)', d => { d.teams[0].days['2026/11/12'] = { sessions: [] }; });
edge('gün değeri null', d => { d.teams[0].days[D(3)] = null; });
edge('aktif sezon kimliği yok', d => { d.teams[1].activeSeasonId = null; });
edge('seasonData aktif sezonu da içeriyor', d => { d.teams[0].seasonData.S2 = { setup: { x: 1 } }; });
edge('seasonData dizi', d => { d.teams[1].seasonData = []; });
edge('teams dizi değil', d => { d.teams = { T1: d.teams[0] }; });
edge('wellness dizi değil', d => { d.teams[0].athletes[0].wellness = { eski: true }; });
edge('tarihsiz günlük kaydı', d => { d.teams[0].athletes[0].srpeLog.push({ id: 'nd', scRPE: 5 }); });
edge('aynı kimlikli iki sRPE kaydı', d => { const l = d.teams[0].athletes[0].srpeLog; l.push(Object.assign({}, l[0])); });
edge('iç içe diziler (Firestore desteklemez → sarılır)', d => { d.teams[0].athletes[0].tests[0].grid = [[1, 2], [3, [4, 5]]]; d.ai.m = [[[]]]; });
edge('null ve boş değerler', d => { d.teams[0].setup.periods = null; d.teams[0].athletes[0].photo = ''; d.interval = null; });
edge('ayrılmış anahtara benzeyen ama geçerli değerler', d => { d.teams[0].athletes[0].notes = '__x__'; });
edge('alan adı _o / _split gibi iç adlara benziyor değil', d => { d.teams[0].athletes[0].order = 3; });

section('rastgele veri (200 deneme)');
let seed = 12345;
const rnd = n => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
const rv = depth => {
  const t = rnd(depth > 3 ? 4 : 7);
  if (t === 0) return rnd(1000) - 500;
  if (t === 1) return ['', 'a', 'ğüş', '2026-01-02', null, true][rnd(6)];
  if (t === 2) return rnd(2) === 0;
  if (t === 3) return null;
  if (t === 4) return Array.from({ length: rnd(4) }, () => rv(depth + 1));
  const o = {}; for (let i = rnd(4); i > 0; i--) o[['x', 'y', 'name', 'date', 'id', 'notes'][rnd(6)]] = rv(depth + 1); return o;
};
let fuzzOk = 0, fuzzFirst = null;
for (let i = 0; i < 200; i++) {
  const d = realistic();
  const ath = d.teams[0].athletes[rnd(6)];
  ath['f' + rnd(5)] = rv(0);
  ath.tests[0]['g' + rnd(5)] = rv(0);
  const ds = Object.keys(d.teams[0].days); const day = d.teams[0].days[ds[rnd(ds.length)]];
  if (day.sessions[0]) day.sessions[0]['h' + rnd(5)] = rv(0);
  d['w' + rnd(5)] = rv(0);
  if (rnd(3) === 0) ath.wellness.push({ date: D(rnd(60) - 30), v: rv(1) });
  const back = roundTrip(d);
  if (same(back, strip(d))) fuzzOk++; else if (!fuzzFirst) fuzzFirst = firstDiff(back, strip(d));
}
check('200 rastgele hesabın hepsi birebir döner', fuzzOk === 200, fuzzFirst);

section('undefined değerler (eski senkronun JSON\'u gibi: nesnede atılır, dizide null)');
{
  /* clone() JSON'dan geçirir ve undefined'ı zaten siler; burada ekrandaki nesne olduğu gibi verilir. */
  const raw = () => { const d = realistic(); const t = d.teams[0];
    t.seasons = t.seasons.map(s => s.id === 'S1' ? Object.assign({}, s, { name: undefined }) : s);   // sezon adı silindi (180-season-plan.jsx)
    t.athletes[0].tests[0].note = undefined; t.days[D(1)].sessions[0].sourceId = undefined;
    d.ai.list = [1, undefined, 3]; d.interval.extra = undefined; return d; };
  const docs = SM.smToDocs(raw());
  const iss = SM.smCheckDocs(docs).issues.filter(i => i.kind === 'undefined');
  check('hiçbir belgede undefined yok (Firestore bütün paketi reddederdi)', iss.length === 0, JSON.stringify(iss.slice(0, 3)));
  const back = SM.smFromDocs(docs);
  check('geri kurulan hâl JSON\'dan geçmiş hâlle birebir', same(back, strip(raw())), firstDiff(back, strip(raw())));
  check('smCanon undefined\'ı JSON gibi sayar', SM.smCanon(raw()) === SM.smCanon(clone(raw())));
  const base = SM.smToDocs(clone(realistic()));
  const ops = SM.smDiff(base, SM.smToDocs(raw(), base));
  const hasUndef = v => v === undefined || (v && typeof v === 'object' && Object.keys(v).some(k => hasUndef(v[k])));
  check('yazım listesinde undefined değer yok', !ops.some(o => (o.op === 'set' && hasUndef(o.data)) || (o.fields || []).some(f => !f.del && hasUndef(f.value))));
}

section('Firestore\'a yazılabilirlik');
{
  const d = realistic(); d.teams[0].athletes[0].tests[0].grid = [[1, 2]];
  const docs = SM.smToDocs(d);
  const c = SM.smCheckDocs(docs);
  check('sorun yok (iç içe dizi sarıldı)', c.issues.length === 0, JSON.stringify(c.issues.slice(0, 3)));
  const paths = Object.keys(docs);
  check('belge yolları çift parçalı (koleksiyon/kimlik)', paths.every(p => p === '' || p.split('/').length % 2 === 0), paths.find(p => p !== '' && p.split('/').length % 2 !== 0));
  const want = ['', 'exercises/e0', 'teams/T1', 'teams/T1/seasons/S2', 'teams/T1/seasons/S1', 'teams/T1/athletes/a0', 'teams/T1/tests/t00',
    'teams/T1/injuries/i1', 'teams/T1/measurements/m0', 'teams/T1/logs/a0_2026-11', 'teams/T1/athleteSessions/as0', 'teams/T1/athleteDays/a0_' + D(1),
    'teams/T1/sessions/tp1', 'teams/T1/sessions/old1', 'teams/T1/days/S2_' + D(0), 'teams/T1/days/S1_' + D(-400), 'teams/T2'];
  check('beklenen belgeler var', want.every(p => p in docs), want.filter(p => !(p in docs)).join(', '));
  const depth = Math.max(...paths.map(p => p ? p.split('/').length : 0));
  check('en derin yol 4 parça (takım düzeyinde düz koleksiyonlar)', depth === 4, 'derinlik ' + depth);
  check('cihaza ait activeTeamId yazılmıyor', !JSON.stringify(docs['']).includes('activeTeamId'));
  const big = { teams: [{ id: 'T', athletes: [{ id: 'a', blob: 'x'.repeat(SM.SM_DOC_LIMIT + 10) }] }] };
  check('çok büyük belge raporlanır', SM.smCheckDocs(SM.smToDocs(big)).issues.some(i => i.kind === 'too-large'));
}

section('tek düzenleme = tek belge (B3)');
/* Gerçek akış: cihaz elindeki belgelerden (prev) yeni belgeleri üretir, yalnızca farkı yazar. */
const changed = (before, after) => {
  const x = SM.smToDocs(clone(before));
  const y = SM.smToDocs(clone(after), x);
  return SM.smDiff(x, y).map(o => o.path);
};
const one = (name, mut, expect) => {
  const d = realistic(); const e = clone(d); mut(e);
  const c = changed(d, e).sort();
  const ok = expect ? SM.smCanon(c) === SM.smCanon(expect.slice().sort()) : c.length === 1;
  check(name + ' → ' + (expect ? expect.length : 1) + ' belge', ok, 'değişen: ' + c.join(', '));
};
one('bir test değeri', d => { d.teams[0].athletes[2].tests[1].cmj = 99; });
one('bir seansın adı', d => { d.teams[0].days[D(1)].sessions[0].name = 'Yeni'; });
one('park edilmiş sezondaki seans', d => { d.teams[0].seasonData.S1.days[D(-400)].sessions[0].duration = 75; });
one('yeni wellness kaydı (kimliksiz)', d => { d.teams[0].athletes[3].wellness.push({ date: D(0), sleep: 5 }); });
one('bir sRPE kaydının değeri', d => { d.teams[0].athletes[1].srpeLog[2].scRPE = 8; });
one('sporcunun mevkisi', d => { d.teams[0].athletes[4].position = 'C'; });
one('kütüphanede bir egzersiz', d => { d.exercises[3].purpose = 'Çekiş'; });
one('sezon tarihleri', d => { d.teams[0].setup.seasonEnd = D(210); });
one('günlük not', d => { d.teams[0].days[D(2)].dailyNotes = 'Yağmur'; });
one('sporcunun kendi takvimindeki seans', d => { d.teams[0].athletes[0].days[D(1)].sessions[0].notes = 'not'; });
one('iki farklı sporcunun iki ayrı testi', d => { d.teams[0].athletes[0].tests[0].cmj = 1; d.teams[0].athletes[5].tests[0].cmj = 2; },
  ['teams/T1/tests/t00', 'teams/T1/tests/t50']);
one('yeni seans (gün belgesine dokunmaz)', d => { d.teams[0].days[D(2)].sessions.push({ id: 'new1', name: 'Saha', blocks: [] }); },
  ['teams/T1/sessions/new1']);
one('kütüphanenin BAŞINA egzersiz (diğerleri yeniden yazılmaz)', d => { d.exercises.unshift({ id: 'eNew', name: 'Yeni' }); }, ['exercises/eNew']);
one('takımın başına sporcu', d => { d.teams[0].athletes.unshift({ id: 'aNew', name: 'Yeni' }); }, ['teams/T1/athletes/aNew']);
one('iki egzersizin yerini değiştirmek (yalnız biri yeni sıra alır)', d => { const x = d.exercises; [x[1], x[2]] = [x[2], x[1]]; });
one('sezon değiştirmek (günler ve seanslar yazılmaz)', d => {
  const t = d.teams[0]; const park = { setup: t.setup, days: t.days, weekOverrides: t.weekOverrides };
  const nx = t.seasonData.S1; t.seasonData = { S2: park }; t.activeSeasonId = 'S1';
  t.setup = nx.setup; t.days = nx.days; t.weekOverrides = nx.weekOverrides;
}, ['teams/T1', 'teams/T1/seasons/S1', 'teams/T1/seasons/S2']);

section('kişiye ait sezon (K6): sezon değiştirmek buluta yazılmaz');
{
  const d = strip(realistic());
  const docs = SM.smToDocs(clone(d));
  const shared = SM.smSeasonOf(d);
  check('ortak sezonlar buluttan okunur', shared.T1 === 'S2' && shared.T2 === 'X', JSON.stringify(shared));
  // Kişi S1'i seçmiş: yalnızca onun ekranında S1 aktif
  const view = SM.smSeasonView(d, tid => (tid === 'T1' ? 'S1' : null));
  const vt = view.teams[0];
  check('kişinin sezonu ekrana konur', vt.activeSeasonId === 'S1' && vt.setup.seasonStart === d.teams[0].seasonData.S1.setup.seasonStart && vt.seasonData.S2 && !vt.seasonData.S1);
  check('girdi değişmez, öbür takım aynı nesne', d.teams[0].activeSeasonId === 'S2' && view.teams[1] === d.teams[1]);
  check('seçim yoksa aynı nesne döner', SM.smSeasonView(d, () => null) === d);
  check('olmayan sezon seçilmişse ortak kalır', SM.smSeasonView(d, () => 'yok') === d);
  // Yazarken ortak sezona geri çevrilir: fark yok
  const back = SM.smSeasonShared(view, shared);
  const ops = SM.smDiff(docs, SM.smToDocs(clone(back), docs));
  check('sezon değiştirmek: sıfır yazım', ops.length === 0, ops.map(o => o.path).join(', '));
  check('geri çevirme birebir', same(back, d), firstDiff(back, d));
  // O sezonda yapılan düzenleme kendi belgesine gider, varsayılan sezon değişmez
  const e = clone(view); e.teams[0].setup.seasonEnd = D(-150);
  const ops2 = SM.smDiff(docs, SM.smToDocs(clone(SM.smSeasonShared(e, shared)), docs));
  check('seçili sezondaki düzenleme yalnızca o sezonun belgesine', ops2.length === 1 && ops2[0].path === 'teams/T1/seasons/S1', ops2.map(o => o.path).join(', '));
  const e2 = clone(view); e2.teams[0].days[D(-400)].sessions[0].duration = 90;
  const ops3 = SM.smDiff(docs, SM.smToDocs(clone(SM.smSeasonShared(e2, shared)), docs));
  check('seçili sezondaki seans düzenlemesi yalnızca o seansın belgesine', ops3.length === 1 && ops3[0].path === 'teams/T1/sessions/old1', ops3.map(o => o.path).join(', '));
  // Seçili sezondayken yeni sezon eklemek (180 → yeni sezona geçer): varsayılan yine S2
  const n = clone(view); const nt = n.teams[0];
  nt.seasonData = Object.assign({}, nt.seasonData, { S1: { setup: nt.setup, days: nt.days, weekOverrides: nt.weekOverrides } });
  nt.seasons = nt.seasons.concat([{ id: 'S3' }]); nt.activeSeasonId = 'S3'; nt.setup = { teamName: 'A Takımı', seasonStart: D(300) }; nt.days = {}; nt.weekOverrides = {};
  const nd = SM.smToDocs(clone(SM.smSeasonShared(n, shared)), docs);
  const ops4 = SM.smDiff(docs, nd);
  const paths4 = ops4.map(o => o.path).sort();
  check('yeni sezon eklemek: varsayılan değişmez', nd['teams/T1'].activeSeasonId === 'S2' && nd['teams/T1/seasons/S2']._active === true && !nd['teams/T1/seasons/S3']._active,
    JSON.stringify({ a: nd['teams/T1'].activeSeasonId, p: paths4 }));
  check('yeni sezon eklemek: yalnızca takım listesi + yeni sezon belgesi', paths4.join(',') === 'teams/T1,teams/T1/seasons/S3', paths4.join(', '));
  // Kişi varsayılan sezonu siler (o sezonu ekranda açıp): yeni varsayılan yazılır
  const del = clone(d); const dt = del.teams[0]; const nx = dt.seasonData.S1;
  dt.seasons = dt.seasons.filter(x => x.id !== 'S2'); dt.seasonData = {}; dt.activeSeasonId = 'S1'; dt.setup = nx.setup; dt.days = nx.days; dt.weekOverrides = nx.weekOverrides;
  const dd = SM.smToDocs(clone(SM.smSeasonShared(del, shared)), docs);
  check('varsayılan sezonu silmek: yeni varsayılan yazılır', dd['teams/T1'].activeSeasonId === 'S1' && !dd['teams/T1/seasons/S2'] && dd['teams/T1/seasons/S1']._active === true);
  // İki kişi: A S1'de, B S2'de; A'nın düzenlemesi B'nin ekranında S1'e geçirmez
  const fromCloud = SM.smFromDocs(SM.smApply(docs, ops2).docs);
  const bView = SM.smSeasonView(fromCloud, () => null);
  check('öbür kişinin ekranı kendi sezonunda kalır', bView.teams[0].activeSeasonId === 'S2' && bView.teams[0].seasonData.S1.setup.seasonEnd === D(-150));
}

section('sıra: kesirli değerler');
{
  const o = SM.smOrder(['x', 'a', 'b', 'c'], { a: 0, b: 1024, c: 2048 });
  check('başa ekleme: eskiler aynı, yeni öncesinde', o[1] === 0 && o[2] === 1024 && o[3] === 2048 && o[0] < 0, JSON.stringify(o));
  const m = SM.smOrder(['a', 'x', 'b'], { a: 0, b: 1024 });
  check('araya ekleme: komşuların arası', m[0] === 0 && m[2] === 1024 && m[1] > 0 && m[1] < 1024, JSON.stringify(m));
  const r = SM.smOrder(['c', 'a', 'b'], { a: 0, b: 1024, c: 2048 });
  check('taşıma: yalnızca taşınan değişir', r[1] === 0 && r[2] === 1024 && r[0] < 0, JSON.stringify(r));
  let keys = ['a', 'b'], prev = { a: 0, b: 1 };
  for (let i = 0; i < 80; i++) { keys = [keys[0], 'n' + i, ...keys.slice(1)]; const v = SM.smOrder(keys, prev); prev = {}; keys.forEach((k, j) => { prev[k] = v[j]; }); }
  const vals = keys.map(k => prev[k]);
  check('80 kez aynı araya ekleme: sıra bozulmaz (gerekirse yeniden numaralanır)', vals.every((v, i) => i === 0 || v > vals[i - 1]));
}

section('iki cihaz aynı anda (B1, B2)');
/* Aynı başlangıç → iki cihaz kendi düzenlemesini yapar → ikisinin farkı sırayla uygulanır
   (Firestore'un alan düzeyindeki update'i gibi) → geri kurulan veri. */
const twoDevices = (mutA, mutB) => {
  const base = realistic(); delete base.activeTeamId;
  const docs0 = SM.smToDocs(clone(base));
  const opsOf = mut => { const d = clone(base); mut(d); return SM.smDiff(docs0, SM.smToDocs(d, docs0)); };
  const a = opsOf(mutA), b = opsOf(mutB);
  const r1 = SM.smApply(docs0, a), r2 = SM.smApply(r1.docs, b);
  return { data: SM.smFromDocs(r2.docs), failed: r1.failed.concat(r2.failed), base };
};
const both = (name, mutA, mutB, test) => {
  const r = twoDevices(mutA, mutB);
  let ok = false, why = '';
  try { ok = test(r.data, r); } catch (e) { why = e.message; }
  check(name, ok, why || 'beklenen sonuç yok');
};
const T = d => d.teams[0];
both('ikisi de ayrı sporcu ekler → ikisi de var',
  d => T(d).athletes.push({ id: 'ax', name: 'X' }), d => T(d).athletes.push({ id: 'ay', name: 'Y' }),
  d => ['ax', 'ay'].every(id => T(d).athletes.some(a => a.id === id)) && T(d).athletes.length === 8);
both('biri test girer, öbürü aynı sporcuya sakatlık ekler',
  d => { T(d).athletes[0].tests[0].cmj = 77; }, d => { T(d).athletes[0].injuries.push({ id: 'iNew', location: 'ayak' }); },
  d => T(d).athletes[0].tests[0].cmj === 77 && T(d).athletes[0].injuries.some(i => i.id === 'iNew'));
both('iki cihaz aynı teste FMS ölçümü ekler, biri eski ölçümü düzeltir',
  d => { const m = T(d).athletes[0].tests[0].fms.measures; m.push(FM('a')); m[0].pts = [0, 0, 1, 1, 0, 1]; m[0].value = 45; }, d => { T(d).athletes[0].tests[0].fms.measures.push(FM('b')); },
  d => { const m = T(d).athletes[0].tests[0].fms.measures; return m.length === 3 && m[0].value === 45 && ['a', 'b'].every(id => m.some(x => same(x, FM(id)))); });
both('biri FMS ölçümünü siler, öbürü puan girer',
  d => { T(d).athletes[0].tests[0].fms.measures = []; }, d => { T(d).athletes[0].tests[0].fms.deepSquat = '3'; },
  d => { const f = T(d).athletes[0].tests[0].fms; return !f.measures.length && f.deepSquat === '3' && f.shots.length === 1; });
both('iki cihaz aynı güne sprint analizi kaydeder',
  d => { T(d).athletes[0].tests[0].sprintVideo.list.push(SA('a')); }, d => { T(d).athletes[0].tests[0].sprintVideo.list.push(SA('b')); },
  d => ['a', 'b', 'v0'].every(id => T(d).athletes[0].tests[0].sprintVideo.list.some(m => same(m, SA(id)))));
both('aynı seansın farklı alanları (ad / süre)',
  d => { T(d).days[D(1)].sessions[0].name = 'A adı'; }, d => { T(d).days[D(1)].sessions[0].duration = 90; },
  d => T(d).days[D(1)].sessions[0].name === 'A adı' && T(d).days[D(1)].sessions[0].duration === 90);
both('aynı sporcunun farklı alanları (ad / mevki)',
  d => { T(d).athletes[2].name = 'Yeni Ad'; }, d => { T(d).athletes[2].position = 'C'; },
  d => T(d).athletes[2].name === 'Yeni Ad' && T(d).athletes[2].position === 'C');
both('aynı ay, aynı sporcuya kimliksiz iki ayrı wellness kaydı → ikisi de var',
  d => { T(d).athletes[0].wellness.push({ date: D(0), sleep: 1 }); }, d => { T(d).athletes[0].wellness.push({ date: D(0), sleep: 5 }); },
  d => { const w = T(d).athletes[0].wellness; return w.length === 5 && w.some(x => x.sleep === 1) && w.some(x => x.sleep === 5); });
both('ikisi de kütüphanenin başına egzersiz ekler → ikisi de var',
  d => d.exercises.unshift({ id: 'eA', name: 'A' }), d => d.exercises.unshift({ id: 'eB', name: 'B' }),
  d => d.exercises.length === 7 && d.exercises[0].id[0] === 'e' && ['eA', 'eB'].every(id => d.exercises.slice(0, 2).some(x => x.id === id)));
both('biri günlük not, öbürü aynı güne seans',
  d => { T(d).days[D(3)].dailyNotes = 'Not'; }, d => { T(d).days[D(3)].sessions.push({ id: 'sN', name: 'Yeni' }); },
  d => T(d).days[D(3)].dailyNotes === 'Not' && T(d).days[D(3)].sessions.some(s => s.id === 'sN'));
both('aynı alan → son yazan kazanır (K6)',
  d => { T(d).athletes[1].position = 'C'; }, d => { T(d).athletes[1].position = 'PF'; },
  d => T(d).athletes[1].position === 'PF');
both('aynı ayda: biri sRPE kaydını siler, öbürü onu düzenler → silme kalır, yarım kayıt okunmaz',
  d => { const l = T(d).athletes[0].srpeLog; l.splice(l.findIndex(x => x.date === D(-2)), 1); },
  d => { T(d).athletes[0].srpeLog.find(x => x.date === D(-2)).scRPE = 9; },
  d => { const l = T(d).athletes[0].srpeLog; return l.length === 2 && l.every(x => x.id && x.date) && !l.some(x => x.date === D(-2)); });
both('aynı ayda: biri sRPE kaydını siler, öbürü sırayı değiştirir → yarım kayıt ({_o}) okunmaz',
  d => { const l = T(d).athletes[0].srpeLog; l.splice(l.findIndex(x => x.date === D(-2)), 1); },
  d => { const l = T(d).athletes[0].srpeLog; l.unshift(l.splice(l.findIndex(x => x.date === D(-2)), 1)[0]); },   // silinen kaydın _o'su değişir
  d => T(d).athletes[0].srpeLog.every(x => x && x.id && x.date));
both('biri seansı siler, öbürü düzenler → silme kalır, düzenleme bildirilir',
  d => { T(d).days[D(5)].sessions = []; }, d => { T(d).days[D(5)].sessions[0].name = 'x'; },
  (d, r) => T(d).days[D(5)].sessions.length === 0 && r.failed.length === 1);
{
  /* Tablo açıldıktan sonra her kutu ayrı alandır. Tablo hiç yokken iki cihazın aynı anda yazdığı ilk
     hedefte son yazan kalır: yeni açılan her eşlemede olduğu gibi, alan bütün hâlde yazılır. */
  const base = realistic(); delete base.activeTeamId;
  T(base).weekTargets = { 'push|h': { sets: 6, max: 8 } }; T(base).athletes[0].weekTargets = { 'push|h': { sets: 4 } };
  const docs0 = SM.smToDocs(clone(base));
  const ops = mut => { const d = clone(base); mut(d); return SM.smDiff(docs0, SM.smToDocs(d, docs0)); };
  const a = ops(d => { T(d).weekTargets['push|v'] = { sets: 8 }; T(d).weekTargets['push|h'].sets = 7; T(d).athletes[0].weekTargets['pull|v'] = { max: 9 }; });
  const b = ops(d => { T(d).weekTargets['pull|h'] = { sets: 0 }; T(d).weekTargets['push|h'].max = 12; T(d).athletes[0].weekTargets['pull|h'] = { sets: 5 }; });
  const r = SM.smApply(SM.smApply(docs0, a).docs, b), t = T(SM.smFromDocs(r.docs));
  check('haftalık hedef tablosu: iki cihaz ayrı kutulara yazar → hepsi kalır', !r.failed.length
    && same(t.weekTargets, { 'push|h': { sets: 7, max: 12 }, 'push|v': { sets: 8 }, 'pull|h': { sets: 0 } })
    && same(t.athletes[0].weekTargets, { 'push|h': { sets: 4 }, 'pull|v': { max: 9 }, 'pull|h': { sets: 5 } }), JSON.stringify([t.weekTargets, t.athletes[0].weekTargets]));
}
both('çevrimdışı 3 düzenleme + öbür cihazda 2 düzenleme → 5\'i de var',
  d => { T(d).athletes[0].tests[0].cmj = 11; T(d).athletes[1].position = 'SF'; T(d).days[D(2)].dailyNotes = 'off'; },
  d => { d.exercises[0].name = 'Squat 2'; T(d).athletes[3].srpeLog[0].scRPE = 9; },
  d => T(d).athletes[0].tests[0].cmj === 11 && T(d).athletes[1].position === 'SF' && T(d).days[D(2)].dailyNotes === 'off'
    && d.exercises[0].name === 'Squat 2' && T(d).athletes[3].srpeLog[0].scRPE === 9);
both('biri sezon değiştirir, öbürü o sırada seans düzenler → ikisi de kalır',
  d => { const t = T(d); const park = { setup: t.setup, days: t.days, weekOverrides: t.weekOverrides }; const nx = t.seasonData.S1;
    t.seasonData = { S2: park }; t.activeSeasonId = 'S1'; t.setup = nx.setup; t.days = nx.days; t.weekOverrides = nx.weekOverrides; },
  d => { T(d).days[D(1)].sessions[0].name = 'Düzenlendi'; },
  d => T(d).activeSeasonId === 'S1' && T(d).seasonData.S2.days[D(1)].sessions[0].name === 'Düzenlendi');


section('belge içindeki listeler anahtarlı: iki cihaz aynı listeye yazar');
const RP = d => T(d).setup.roughPlan;
both('ikisi de takıma ayrı bir çalışan ekler → ikisi de var',
  d => T(d).staff.push({ id: 's2', name: 'Fizyo' }), d => T(d).staff.push({ id: 's3', name: 'Analist' }),
  d => T(d).staff.length === 3 && ['s1', 's2', 's3'].every(id => T(d).staff.some(x => x.id === id)));
both('biri sezona ad verir, öbürü yeni sezon açar → ikisi de kalır',
  d => { T(d).seasons[0].name = '2026-27'; }, d => { T(d).seasons.push({ id: 'S3' }); },
  d => T(d).seasons.length === 3 && T(d).seasons[0].name === '2026-27' && T(d).seasons[2].id === 'S3');
both('Aylık Takvim: ikisi de ayrı antrenman türü ekler → ikisi de var',
  d => RP(d).types.push({ id: 'ty2', name: 'Koşu', color: '#0f0' }), d => RP(d).types.push({ id: 'ty3', name: 'Yüzme', color: '#00f' }),
  d => RP(d).types.length === 4);
both('Aylık Takvim: ikisi de ayrı lokasyon ekler → ikisi de var',
  d => RP(d).locs.push('Saha'), d => RP(d).locs.push('Havuz'),
  d => RP(d).locs.length === 3 && ['Salon', 'Saha', 'Havuz'].every(l => RP(d).locs.includes(l)));
both('Aylık Takvim: ikisi de AYNI güne kutucuk ekler → ikisi de var, eskisi başta',
  d => RP(d).days[D(2)].push({ id: 'bxA', t: 'spd' }), d => RP(d).days[D(2)].push({ id: 'bxB', t: 'str', time: '17:00' }),
  d => { const l = RP(d).days[D(2)]; return l.length === 3 && l[0].id === 'bx1' && ['bxA', 'bxB'].every(id => l.some(b => b.id === id)); });
both('Aylık Takvim: biri kutucuğu düzenler, öbürü aynı güne kutucuk ekler → ikisi de kalır',
  d => { RP(d).days[D(2)][0].time = '09:00'; }, d => RP(d).days[D(2)].push({ id: 'bxC', t: 'spd' }),
  d => RP(d).days[D(2)].length === 2 && RP(d).days[D(2)][0].time === '09:00');
both('müsabakalar (kimlikli): iki cihaz iki ayrı satırı düzenler → ikisi de kalır',
  d => { T(d).setup.competitions[0].scoreFor = '80'; }, d => { T(d).setup.competitions[1].location = 'Ev'; },
  d => T(d).setup.competitions[0].scoreFor === '80' && T(d).setup.competitions[1].location === 'Ev');
both('seansın sporcuları: biri sporcu ekler, öbürü başka sporcuyu çıkarır → ikisi de uygulanır',
  d => T(d).days[D(1)].sessions[0].athletes.push('a2'), d => { const s = T(d).days[D(1)].sessions[0]; s.athletes = s.athletes.filter(x => x !== 'a0'); },
  d => SM.smCanon(T(d).days[D(1)].sessions[0].athletes) === SM.smCanon(['a1', 'a2']));
both('biri listeyi boşaltır, öbürü o sırada eleman ekler → eklenen kalır',
  d => { T(d).staff = []; }, d => T(d).staff.push({ id: 's9', name: 'Yeni' }),
  d => T(d).staff.length === 1 && T(d).staff[0].id === 's9');
both('biri çalışanı siler, öbürü onu düzenler → silme kalır (yarım girdi okunmaz)',
  d => { T(d).staff = []; }, d => { T(d).staff[0].role = 'Head'; },
  d => T(d).staff.length === 0);
{
  const d = realistic(); const e = clone(d); e.teams[0].setup.roughPlan.types.unshift({ id: 'ty0', name: 'Mobilite', color: '#fff' });
  const x = SM.smToDocs(clone(d)), ops = SM.smDiff(x, SM.smToDocs(clone(e), x));
  const f = ops.flatMap(o => (o.fields || []).map(ff => ff.path.join('.')));
  check('listenin başına eleman: yalnızca o elemanın alanı yazılır', f.length === 1 && /types\._kl\.k_ty0$/.test(f[0]), f.join(', '));
}
{
  /* Anahtarlı listeden önce yazılmış belgeler (diziler düz) okunur; ilk yazımda yeni biçime geçilir. */
  const d = strip(realistic());
  const plain = v => Array.isArray(v) ? v.map(plain) : (v && typeof v === 'object')
    ? (Object.keys(v).length === 1 && v._kl && typeof v._kl === 'object'
      ? Object.entries(v._kl).sort((p, q) => p[1]._o - q[1]._o).map(([, en]) => plain(en.v))
      : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]))) : v;
  const old = {}; const cur = SM.smToDocs(clone(d)); for (const p in cur) old[p] = plain(cur[p]);
  check('eski biçimdeki belgeler birebir okunur', same(SM.smFromDocs(old), d), firstDiff(SM.smFromDocs(old), d));
  const e = clone(d); e.teams[0].staff.push({ id: 's5', name: 'X' });
  const r = SM.smApply(old, SM.smDiff(old, SM.smToDocs(clone(e), old)));
  check('eski biçimden ilk yazım: sonuç birebir', !r.failed.length && same(SM.smFromDocs(r.docs), e), firstDiff(SM.smFromDocs(r.docs), e));
}

section('kapsamlı fark (S2): değişen parça nesne kimliğinden, sonuç tam farkla birebir');
{
  const US = '\u0001', show = u => u.split(US).join('|');
  const opsKey = ops => ops.map(o => SM.smCanon(o)).sort().join('\n');
  /* Düzenlemeler ekranlardaki gibi yapısal paylaşımlı: değişen yol yeni nesne, gerisi aynı nesne. */
  const upTeam = (d, i, f) => ({ ...d, teams: d.teams.map((t, j) => j === i ? { ...t, ...f(t) } : t) });
  const upAth = (d, aid, f) => upTeam(d, 0, t => ({ athletes: t.athletes.map(x => x.id === aid ? { ...x, ...f(x) } : x) }));
  const upDay = (d, dk, f) => upTeam(d, 0, t => ({ days: { ...t.days, [dk]: { ...t.days[dk], ...f(t.days[dk]) } } }));
  const scopeCase = (name, base, f, units) => {
    const prev = SM.smToDocs(base), next = f(base);
    const sc = SM.smScope(base, next);
    const r = sc && SM.smScopeDocs(next, prev, sc, base, SM.smOwnIndex(prev));
    const full = SM.smToDocs(next, prev), fops = SM.smDiff(prev, full);
    const same = !!r && opsKey(r.ops) === opsKey(fops) && Object.keys(full).length === Object.keys(r.next).length
      && Object.keys(full).every(p => p in r.next && SM.smCanon(r.next[p]) === SM.smCanon(full[p]));
    const got = r ? r.drop.map(show) : [];
    const unitOk = typeof units === 'function' ? units(got, r) : SM.smCanon(got.slice().sort()) === SM.smCanon(units.slice().sort());
    check(name, same && unitOk && fops.length > 0, r ? 'birimler: ' + got.join(', ') + (same ? '' : ' · yazımlar tam farktan farklı') : 'kapsam çıkarılamadı');
    return r;
  };
  const base = strip(realistic());
  scopeCase('test değeri → yalnızca o sporcu', base,
    d => upAth(d, 'a2', x => ({ tests: x.tests.map((t, i) => i === 0 ? { ...t, cmj: 77 } : t) })), ['a|T1|a2']);
  scopeCase('wellness kaydı (kimliksiz günlük) → yalnızca o sporcu', base,
    d => upAth(d, 'a4', x => ({ wellness: x.wellness.concat([{ date: D(1), sleep: 2 }]) })), ['a|T1|a4']);
  scopeCase('seans adı → yalnızca o gün', base,
    d => upDay(d, D(1), dd => ({ sessions: dd.sessions.map((s, i) => i === 0 ? { ...s, name: 'Yeni' } : s) })), ['d|T1|S2|' + D(1)]);
  scopeCase('seansı başka güne taşı → iki gün, seans belgesi güncellenir', base,
    d => upTeam(d, 0, t => ({ days: { ...t.days, [D(1)]: { ...t.days[D(1)], sessions: t.days[D(1)].sessions.filter(s => s.id !== 'tp1') },
      [D(2)]: { ...t.days[D(2)], sessions: t.days[D(2)].sessions.concat(t.days[D(1)].sessions.filter(s => s.id === 'tp1')) } } })),
    ['d|T1|S2|' + D(1), 'd|T1|S2|' + D(2)]);
  scopeCase('park edilmiş sezonda seans adı → yalnızca o sezonun günü', base,
    d => upTeam(d, 0, t => { const sl = t.seasonData.S1, dd = sl.days[D(-400)];
      return { seasonData: { ...t.seasonData, S1: { ...sl, days: { ...sl.days, [D(-400)]: { ...dd, sessions: [{ ...dd.sessions[0], name: 'Eski' }] } } } } }; }),
    ['d|T1|S1|' + D(-400)]);
  scopeCase('müsabaka ekle → takım ve sezon belgeleri (takvim ve sporcular yok)', base,
    d => upTeam(d, 0, t => ({ setup: { ...t.setup, competitions: t.setup.competitions.concat([{ id: 'h_c9', date: D(9), name: 'Kupa' }]) } })), ['t|T1']);
  scopeCase('sporcu ekle → yalnızca yeni sporcu', base,
    d => upTeam(d, 0, t => ({ athletes: t.athletes.concat([{ id: 'a9', name: 'Yeni', tests: [{ id: 't90', date: D(0), cmj: 50 }], injuries: [], measurements: [], wellness: [], srpeLog: [], days: {} }]) })), ['a|T1|a9']);
  const rm = scopeCase('sporcu sil → yalnızca o sporcunun belgeleri silinir', base,
    d => upTeam(d, 0, t => ({ athletes: t.athletes.filter(x => x.id !== 'a3') })), ['a|T1|a3']);
  check('  … ve hepsi silme işlemi', !!rm && rm.ops.length > 3 && rm.ops.every(o => o.op === 'delete'), rm && rm.ops.map(o => o.op + ' ' + o.path).join(', '));
  scopeCase('kütüphanede egzersiz düzenle → yalnızca kütüphane', base,
    d => ({ ...d, exercises: d.exercises.map((x, i) => i === 1 ? { ...x, name: 'RDL 2' } : x) }), ['c|exercises']);
  scopeCase('kök ayar → yalnızca kök belge', base, d => ({ ...d, interval: { work: 40, rest: 15 } }), ['r']);
  scopeCase('ikinci takım düzenlenir → birinciye dokunulmaz', base,
    d => upTeam(d, 1, t => ({ setup: { ...t.setup, teamName: 'U18' } })), ['t|T2']);
  scopeCase('sezon değişir → takımın tamamı', base,
    d => upTeam(d, 0, t => SM.smSeasonSwap(t, 'S1')), got => got.includes('t|T1') && got.some(u => u.startsWith('a|T1|')) && got.some(u => u.startsWith('d|T1|')));
  {
    const dup = clone(base); dup.teams[0].athletes[1].tests[0].id = 't00';   // a0 ile a1 aynı test kimliğini taşıyor
    scopeCase('değişen sporcunun test kimliği başka sporcuda da var → takımın tamamı (bölünebilirlik)', dup,
      d => upAth(d, 'a0', x => ({ tests: x.tests.map((t, i) => i === 0 ? { ...t, cmj: 61 } : t) })), got => got.includes('t|T1') && got.length > 6);
    scopeCase('… başka bir sporcu değişince kapsam yine dar', dup,
      d => upAth(d, 'a4', x => ({ name: 'Ad' })), ['a|T1|a4']);
    const dd = clone(base); dd.teams[0].days[D(2)].sessions[0].id = 'ts21';   // iki günde aynı seans kimliği
    scopeCase('değişen günün seans kimliği başka günde de var → takımın tamamı', dd,
      d => upDay(d, D(1), x => ({ dailyNotes: 'not' })), got => got.includes('t|T1') && got.length > 6);
    scopeCase('… başka bir gün değişince kapsam yine dar', dd,
      d => upDay(d, D(5), x => ({ dailyNotes: 'not' })), ['d|T1|S2|' + D(5)]);
  }
  check('takım eklenince kapsam çıkarılamaz (tam yol yürür)', SM.smScope(base, { ...base, teams: base.teams.concat([{ id: 'T3', days: {}, athletes: [] }]) }) === null);
  check('takımların sırası değişince kapsam çıkarılamaz', SM.smScope(base, { ...base, teams: base.teams.slice().reverse() }) === null);
  check('hiçbir şey değişmezse kapsam boş', (() => { const sc = SM.smScope(base, base); return sc && !sc.root && !sc.cols.length && !Object.keys(sc.teams).length; })());
  {
    /* Birim dizini adım adım güncellenince baştan kurulanla aynı kalır. */
    let d = base, prev = SM.smToDocs(d), idx = SM.smOwnIndex(prev), ok = true;
    const steps = [x => upAth(x, 'a1', y => ({ name: 'B' })), x => upTeam(x, 0, t => ({ athletes: t.athletes.filter(y => y.id !== 'a5') })),
      x => upDay(x, D(3), y => ({ sessions: [] })), x => ({ ...x, exercises: x.exercises.slice(1) })];
    for (const f of steps) {
      const n = f(d), r = SM.smScopeDocs(n, prev, SM.smScope(d, n), d, idx);
      if (!r) { ok = false; break; }
      SM.smOwnApply(idx, r.drop, r.add); prev = r.next; d = n;
    }
    const norm = x => JSON.stringify(Object.keys(x.u).sort().map(k => [k, Object.keys(x.u[k]).sort()]));
    check('birim dizini adım adım güncellenince baştan kurulanla aynı', ok && norm(idx) === norm(SM.smOwnIndex(prev)));
  }
}

section('toplu silme sigortası (K2): üst kaydı duran çok sayıda ana kaydın silinmesi');
{
  const d = strip(realistic()), prev = SM.smToDocs(d);
  const g = f => { const e = clone(d); f(e); const nx = SM.smToDocs(e, prev); return SM.smDelGuard(SM.smDiff(prev, nx), prev, nx); };
  check('sporcu silinince (testleri, seansları, günlükleriyle) 1 kayıt sayılır', g(e => { e.teams[0].athletes.splice(2, 1); }).n === 1);
  check('takım silinince (içindeki her şeyle) 1 kayıt sayılır', g(e => { e.teams.splice(0, 1); }).n === 1);
  check('sezon tüm planıyla silinince seansları sayılmaz', g(e => { delete e.teams[0].seasonData.S1; e.teams[0].seasons = e.teams[0].seasons.filter(s => s.id !== 'S1'); }).n === 0);
  const all = g(e => { Object.values(e.teams[0].days).forEach(x => { x.sessions = []; }); });
  check('takvimdeki 17 seans birden silinince 17 sayılır → sigorta tutar (eşik ' + SM.SM_DEL_GUARD + ')', all.n === 17 && all.n >= SM.SM_DEL_GUARD && all.sample.length === 5, JSON.stringify(all));
  check('tek seans silinince eşiğin altında', g(e => { e.teams[0].days[D(1)].sessions.pop(); }).n === 1);
  check('test ve sakatlıklar (sporcu duruyor) sayılır', g(e => { e.teams[0].athletes.forEach(x => { x.tests = []; x.injuries = []; }); }).n === 15);
  check('kütüphane kayıtları sayılır', g(e => { e.exercises = []; }).n === 5);
}

console.log('\n' + '─'.repeat(64) + '\n  ' + pass + ' geçti, ' + fail + ' kaldı');
process.exit(fail ? 1 : 0);
