/* ═══════════════════════════════════════════════════════════════════════════
   KAYIT BAZLI SENKRON — ARTIMLI OKUMA TESTİ (senkron analizi S3, §5.3)

   Gerçek uygulamanın kodunu (index.html, validator-test.js'in yaklaşımıyla) yükler ve bir cihazın buluttan gelen
   değişikliği okumasını iki yolla karşılaştırır:

     tam     migrate(smFromDocs(belgeler))                 bugünkü okuma: bütün veri kurulur ve normalleştirilir
     artımlı smReader(MIGRATE_PARTS).read(ekran, belgeler)  yalnızca değişen birimler kurulur, normalleştirilir, ekrana yamanır

   Yazan cihaz HAM (eski biçimli, normalleştirilmemiş) veriyle başlar ve tohumlu rastgele düzenlemeler yapar: migrate'in
   her parçası (gün çevirme, sporcu takvimindeki takım seansı kopyalarının ayıklanması, şablon temizliği, kadro, kütüphane
   normalleştirmesi, parmak izi kısaltma) okuyan cihazda gerçekten iş yapar. Her adımda:

     R1  artımlı ≡ tam (activeTeamId hariç: cihaza ait)
     R2  değişiklik yoksa ekran aynı nesne; değişmeyen takımlar ve sporcular aynı nesne
     R3  tam yola düşüş yalnızca yapı değişince (takım ekleme/silme/sıra)

   Ayrıca migrate'in parçalara bölünmüş hâli eski tek parça hâliyle aynı sonucu verir (M1, birkaç eski biçimle).

   W (S3b, normLocal): bulutta eski biçimli belgeler; kişi normalleştirilmiş ekranda düzenler, gönderim yalnızca değişen
   birimlere gider (smUnitsChanged / smKeepUnits). Her adımda:
     W1  yazılan hâl okunduğunda (migrate) ekranın normalleştirilmiş hâlinin aynısı
     W2  düzenleme yoksa hiçbir yazım yok (normalleştirme kendiliğinden yazılmaz)

   Kullanım:  node store-read-test.js                       (CI: küçük hesap, 3 tohum × 120 adım)
              node store-read-test.js --size large --steps 300 --seed 4
   ═══════════════════════════════════════════════════════════════════════════ */
'use strict';
const { loadApp } = require('./tools/load-app.js');
const { makeFixture, prng } = require('./tools/sync-fixture.js');

const A = loadApp(['migrate', 'MIGRATE_PARTS', 'smToDocs', 'smFromDocs', 'smDiff', 'smApply', 'smCanon', 'smReader', 'smMigId', 'migrateTeam', 'migrateRoot',
  'smUnitsChanged', 'smKeepUnits', 'smCoupled']);

const argv = process.argv.slice(2);
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };
const STEPS = Number(opt('--steps', 120)), SIZE = opt('--size', 'small');
const SEEDS = opt('--seed', null) != null ? [Number(opt('--seed'))] : [1, 2, 3];

let pass = 0, fail = 0;
const failures = [];
const ok = (cond, name, detail) => { if (cond) pass++; else { fail++; if (failures.length < 12) failures.push(name + (detail ? '\n       ' + detail : '')); } };
const clone = o => JSON.parse(JSON.stringify(o));
const canon = A.smCanon;
function firstDiff(x, y, p = '') {
  if (canon(x) === canon(y)) return '';
  if (!x || !y || typeof x !== 'object' || typeof y !== 'object') return p + ': ' + String(canon(x)).slice(0, 140) + ' ≠ ' + String(canon(y)).slice(0, 140);
  for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) { const d = firstDiff(x[k], y[k], p + '/' + k); if (d) return d; }
  return p + ': ?';
}
const shared = d => { const c = Object.assign({}, d); delete c.activeTeamId; return c; };
const full = docs => shared(A.migrate(A.smFromDocs(docs)));

/* Yazan cihazın ham verisi: eski biçimler ve migrate'in iş yapacağı her şey. */
function legacy(d, r) {
  d.teams.forEach((t, ti) => {
    delete t.tplIndivAutoCleanup; delete t.tallySync; t.notionSync = { x: 1 };
    t.staff = (t.staff || []).map(m => ({ name: m.name, role: m.role }));          // kimliksiz kadro
    const ks = Object.keys(t.days || {});
    ks.slice(0, 2).forEach(k => { t.days[k] = { sections: { warmup: [{ name: 'a' }], main: [{ name: 'b' }] }, purpose: 'P' }; });
    (t.athletes || []).forEach((a, i) => {
      if (i % 3 === 0) a.tests = (a.tests || []).concat([{ id: 'tt' + ti + i, date: '2026-01-01', height: 180, circ: { thigh: 50 }, ohs: {} }]);
      const dk = Object.keys(t.days || {})[3 + (i % 5)];
      if (dk && t.days[dk] && t.days[dk].sessions) {
        a.days = a.days || {};
        const src = t.days[dk].sessions[0];
        a.days[dk] = { date: dk, dailyNotes: i % 2 ? 'n' : '', sessions: [
          { id: 'm' + ti + i, sourceId: src ? src.id : 'yok', name: 'kopya', blocks: [] },
          { id: 'y' + ti + i, indiv: { srcKey: 'tpl:1', sig: 'uzun-parmak-izi-' + 'x'.repeat(80) }, name: 't', blocks: [] },
          { id: 'z' + ti + i, notionId: 'notion-1', name: 'n' }] };
      }
    });
  });
  d.exercises.push({ name: 'kimliksiz' }, { name: 'kimliksiz' }, { type: 'COD', difficulty: 'Easy', review: ['movePattern'] });
  d.researches = [{ title: 'r' }]; d.tryouts = [{ tests: { a: '1' } }]; d.templates = [{ session: { purpose: 'x' } }];
  d.ai = { gkey: 'k', m: 1 };
  return d;
}

/* Rastgele düzenlemeler (başka bir cihazın yazdıkları). */
function edits(r) {
  const pick = arr => arr[Math.floor(r() * arr.length)];
  const int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  let n = 0; const nid = p => p + 'x' + (++n) + '_' + int(0, 1e6);
  const team = d => pick(d.teams);
  const ath = t => t.athletes.length ? pick(t.athletes) : null;
  const dayKey = t => pick(Object.keys(t.days));
  return [
    ['test değeri', d => { const a = ath(team(d)); if (a && a.tests && a.tests.length) pick(a.tests).cmj = int(20, 70); }],
    ['antropometri testi', d => { const a = ath(team(d)); if (a) a.tests = (a.tests || []).concat([{ id: nid('t'), date: '2026-03-0' + int(1, 9), weight: int(60, 90) }]); }],
    ['wellness ekle', d => { const a = ath(team(d)); if (a) a.wellness = (a.wellness || []).concat([{ date: '2026-02-1' + int(0, 9), sleep: int(1, 5) }]); }],
    ['seans adı', d => { const t = team(d), dd = t.days[dayKey(t)]; if (dd && dd.sessions && dd.sessions.length) pick(dd.sessions).name = 'Ad ' + int(0, 99); }],
    ['seans ekle (eksik alanlı)', d => { const t = team(d), dd = t.days[dayKey(t)]; if (dd && dd.sessions) dd.sessions.push({ id: nid('s'), name: '', purpose: 'Team Practice', blocks: [{ name: 'b', exercises: [{ name: 'e' }] }] }); }],
    ['seans sil (kopyası sporcuda kalır)', d => { const t = team(d); const k = Object.keys(t.days).find(x => t.athletes.some(a => a.days && a.days[x])); if (k && t.days[k].sessions && t.days[k].sessions.length) t.days[k].sessions.splice(0, 1); }],
    ['eski biçimli gün', d => { const t = team(d); t.days[dayKey(t)] = { sections: { main: [{ name: 'x' + int(0, 9) }] }, purpose: 'Q' }; }],
    ['günlük not', d => { const t = team(d), dd = t.days[dayKey(t)]; if (dd) dd.dailyNotes = 'not ' + int(0, 99); }],
    ['sporcu takvimine takım seansı kopyası', d => { const t = team(d), a = ath(t), k = dayKey(t); if (!a || !t.days[k] || !t.days[k].sessions) return; const s = t.days[k].sessions[0]; a.days = Object.assign({}, a.days, { [k]: { date: k, dailyNotes: '', sessions: [{ id: nid('as'), sourceId: s ? s.id : 'yok', name: 'k', blocks: [] }] } }); }],
    ['sporcu ekle', d => { const t = team(d); t.athletes.push({ id: nid('a'), name: 'Yeni', tests: [], injuries: [], days: {} }); }],
    ['sporcu sil', d => { const t = team(d); if (t.athletes.length > 2) t.athletes.splice(int(0, t.athletes.length - 1), 1); }],
    ['sporcu adı', d => { const a = ath(team(d)); if (a) a.name = 'Ad ' + int(0, 999); }],
    ['müsabaka ekle', d => { const t = team(d); t.setup = Object.assign({}, t.setup, { competitions: (t.setup.competitions || []).concat([{ id: nid('c'), date: '2026-05-0' + int(1, 9), name: 'Maç' }]) }); }],
    ['kadro ekle (kimliksiz)', d => { const t = team(d); t.staff = (t.staff || []).concat([{ name: 'Fizyo ' + int(0, 9) }]); }],
    ['şablon temizliği işareti', d => { const t = team(d); if (t.tplIndivAutoCleanup) delete t.tplIndivAutoCleanup; else t.tplIndivAutoCleanup = true; }],
    ['sezon değiştir (ortak)', d => {
      const t = team(d), ids = Object.keys(t.seasonData || {}); if (!ids.length) return;
      const id = ids[0], store = Object.assign({}, t.seasonData); store[t.activeSeasonId] = { setup: t.setup, days: t.days, weekOverrides: t.weekOverrides || {} };
      const nx = store[id]; delete store[id];
      Object.assign(t, { seasonData: store, activeSeasonId: id, setup: nx.setup, days: nx.days || {}, weekOverrides: nx.weekOverrides || {} });
    }],
    ['park edilmiş sezonda seans adı', d => { const t = team(d); const sd = t.seasonData && t.seasonData[Object.keys(t.seasonData)[0]]; if (!sd || !sd.days) return; const k = pick(Object.keys(sd.days)); const s = sd.days[k] && sd.days[k].sessions; if (s && s.length) s[0].name = 'Eski ' + int(0, 99); }],
    ['egzersiz ekle (eski tür)', d => { d.exercises.unshift({ id: nid('e'), name: 'Yeni', type: pick(['COD', 'Agility', 'Core']), difficulty: 'Easy' }); }],
    ['egzersiz sil', d => { if (d.exercises.length > 1) d.exercises.splice(int(0, d.exercises.length - 1), 1); }],
    ['seçme adayı', d => { d.tryouts = (d.tryouts || []).concat([{ id: nid('ty'), tests: {} }]); }],
    ['araştırma (kimliksiz)', d => { d.researches = (d.researches || []).concat([{ title: 'r' + int(0, 9) }]); }],
    ['kök ayar', d => { d.interval = Object.assign({}, d.interval, { work: int(10, 60) }); }],
    ['takım ekle', d => { d.teams.push({ id: nid('T'), setup: { teamName: 'Yeni' }, days: {}, athletes: [] }); }],
    ['hiçbir şey', () => {}],
  ];
}

/* ── M1: parçalı migrate ≡ bütün migrate (parçalardan elle kurulan) ── */
{
  const raw = legacy(clone(makeFixture('small', 9)), prng(9));
  const a = A.migrate(clone(raw));
  // aynı veriyi parçalarla normalleştir
  const b = clone(raw);
  b.teams = b.teams.map(t => { const h = A.MIGRATE_PARTS.head(Object.assign({}, t, { tplIndivAutoCleanup: t.tplIndivAutoCleanup }));
    const clean = A.MIGRATE_PARTS.clean(t);
    for (const k of Object.keys(h.days)) if (h.days[k]) h.days[k] = A.MIGRATE_PARTS.day(h.id, k, h.days[k]);
    h.athletes = h.athletes.map(x => A.MIGRATE_PARTS.ath(x, h.id, h.days, clean)); A.MIGRATE_PARTS.compact(h); return h; });
  A.MIGRATE_PARTS.root(b);
  delete a.activeTeamId; delete b.activeTeamId;
  ok(canon(a) === canon(b), 'M1 parçalarla normalleştirme bütün migrate ile aynı', firstDiff(a, b));
}

/* ── R: düzenleme zinciri ── */
for (const seed of SEEDS) {
  const r = prng(seed * 104729 + 7);
  const E = edits(r);
  let data = legacy(clone(makeFixture(SIZE, seed)), r);
  delete data.activeTeamId;
  let docs = A.smToDocs(data);
  let mir = {}; for (const p in docs) mir[p] = clone(docs[p]);
  let screen = full(mir);
  const reader = A.smReader(A.MIGRATE_PARTS); reader.sync(mir);
  let rdN = 0, rdNull = 0, keep = 0, all = 0, tIncr = 0, tFull = 0;
  const nulls = {};
  for (let i = 0; i < STEPS; i++) {
    const [name, fn] = E[Math.floor(r() * E.length)];
    const next = clone(data); fn(next);
    const nd = A.smToDocs(next, docs), ops = A.smDiff(docs, nd);
    const nm = {}; for (const p in mir) nm[p] = mir[p];
    ops.forEach(op => { if (op.op === 'delete') delete nm[op.path]; else nm[op.path] = clone(nd[op.path]); });
    const tag = `tohum ${seed} adım ${i} (${name})`;
    let t0 = process.hrtime.bigint();
    const ref = full(nm);
    tFull += Number(process.hrtime.bigint() - t0) / 1e6;
    t0 = process.hrtime.bigint();
    const inc = reader.read(screen, nm);
    tIncr += Number(process.hrtime.bigint() - t0) / 1e6;
    if (inc === null) { rdNull++; nulls[name] = (nulls[name] || 0) + 1; screen = ref; }
    else {
      rdN++;
      ok(canon(inc) === canon(ref), 'R1 artımlı ≠ tam: ' + tag, firstDiff(inc, ref));
      ok((inc === screen) === (canon(ref) === canon(screen)), 'R2 ekranın kimliği: ' + tag + (inc === screen ? ' (değişiklik varken aynı nesne)' : ' (değişiklik yokken yeni nesne)'));
      if (inc !== screen) inc.teams.forEach((t, j) => { const ot = screen.teams[j]; (t.athletes || []).forEach(a => { all++; if (ot && (ot.athletes || []).indexOf(a) >= 0) keep++; }); });
      screen = inc;
    }
    data = next; docs = nd; mir = nm;
  }
  const structural = new Set(['takım ekle']);
  const badNull = Object.keys(nulls).filter(n => !structural.has(n));
  ok(badNull.length === 0, `R3 tohum ${seed}: yapı değişmeden tam yola düştü`, badNull.map(n => n + ' ×' + nulls[n]).join(', '));
  ok(all === 0 || keep / all > 0.8, `R2 tohum ${seed}: değişmeyen sporcular korunmadı (%${(100 * keep / Math.max(1, all)).toFixed(1)})`);
  console.log(`  tohum ${seed}: ${STEPS} adım, artımlı ${rdN} (tam yola düşen ${rdNull}), korunan sporcu %${(100 * keep / Math.max(1, all)).toFixed(1)}, ` +
    `okuma ort. artımlı ${(tIncr / STEPS).toFixed(2)} ms · tam ${(tFull / STEPS).toFixed(1)} ms`);
}

/* ── W: normalleştirme yerelde kalır ── */
for (const seed of SEEDS) {
  const r = prng(seed * 7919 + 3);
  const E = edits(r);
  const raw0 = legacy(clone(makeFixture(SIZE, seed)), r);
  delete raw0.activeTeamId;
  let docs = A.smToDocs(raw0);
  let screen = full(docs);
  let nW = 0, nFull = 0, noop = 0, coupled = 0;
  { const first = A.smDiff(docs, A.smToDocs(screen, docs)).length; ok(first > 0, `W tohum ${seed}: eski biçimli hesapta normalleştirme farkı olmalı (sınamanın anlamı)`); }
  for (let i = 0; i < STEPS; i++) {
    const [name, fn] = E[Math.floor(r() * E.length)];
    const tag = `tohum ${seed} adım ${i} (${name})`;
    const next = clone(screen); fn(next);
    const a = A.smToDocs(screen, docs), b = A.smToDocs(next, docs);
    const U = A.smUnitsChanged(a, b), all = A.smDiff(docs, b);
    let ops = A.smKeepUnits(all, U, docs, b);
    if (A.smCoupled(ops, docs, b)) { ops = all; coupled++; }   // temsil değişiyor: süzülmez (denetleyicideki gibi)
    nW += ops.length; nFull += all.length;
    if (canon(next) === canon(screen)) { noop++; ok(ops.length === 0, 'W2 düzenleme yokken yazım: ' + tag, ops.slice(0, 3).map(x => x.path).join(', ')); }
    const nd = A.smApply(docs, ops).docs;
    const back = full(nd), want = full(b);
    ok(canon(back) === canon(want), 'W1 yazılan hâl okununca ekranın normalleştirilmiş hâlinden farklı: ' + tag, firstDiff(back, want));
    docs = nd; screen = back;
  }
  console.log(`  W tohum ${seed}: ${STEPS} adım (düzenlemesiz ${noop}, bağlı birim ${coupled}), yazım ${nW} · tam farkla ${nFull} (%${(100 * nW / Math.max(1, nFull)).toFixed(1)})`);
}

if (failures.length) console.log('\n  KALANLAR:\n  · ' + failures.join('\n  · '));
console.log('\n' + '─'.repeat(64) + `\n  ${pass} geçti, ${fail} kaldı  (boyut=${SIZE}, adım=${STEPS}, tohum=${SEEDS.join(',')})`);
process.exit(fail ? 1 : 0);
