/* ═══════════════════════════════════════════════════════════════════════════
   SUNUCU TARAFI İÇE AKTARIM (senkron analizi S5) — açılış, seçim, ortak kod

   Yazımın kendisi (kova, anahtar, sıra, çöp) gerçek Firestore emülatörüyle
   rules-test/test/store-io.test.js ve tools/v2-e2e-test.js içinde sınanıyor.
   Burada: bayrağın kimde açık sayıldığı, süpürmenin neyi seçtiği ve sunucunun
   kullandığı kodun uygulamadan üretilmiş hâlinin yüklenebildiği.
   ═══════════════════════════════════════════════════════════════════════════ */
const assert = require('assert');
const { section, t } = require('./harness');
const { srvImportOn, KINDS } = require('../import/logs');
const { pickImport, IMPORT_MAX_AGE_MS } = require('../pending');
const lib = require('../import/applib');

section('SUNUCU İÇE AKTARIMI — açılış, seçim, ortak kod');

t('bayrak yalnızca bulutta gerçek true ise açık', () => {
  assert.strictEqual(srvImportOn(null), false);
  assert.strictEqual(srvImportOn({}), false);
  assert.strictEqual(srvImportOn({ flags: { srvImport: 'true' } }), false);
  assert.strictEqual(srvImportOn({ flags: { srvImport: 1 } }), false);
  assert.strictEqual(srvImportOn({ flags: { srvImport: true } }), true);
});
t('genel kapatma ve kapatma anahtarı (dizi ya da nesne) kapatır', () => {
  const f = { srvImport: true };
  assert.strictEqual(srvImportOn({ flags: f, off: true }), false);
  assert.strictEqual(srvImportOn({ flags: f, off: 'true' }), false);
  assert.strictEqual(srvImportOn({ flags: f, kill: ['srvImport'] }), false);
  assert.strictEqual(srvImportOn({ flags: f, kill: { srvImport: 1 } }), false);
  assert.strictEqual(srvImportOn({ flags: f, kill: { srvImport: false } }), true);
  assert.strictEqual(srvImportOn({ flags: f, kill: ['başka'] }), true);
});

const NOW = Date.parse('2026-11-20T08:00:00Z');
const ts = v => ({ toMillis: () => (typeof v === 'number' ? v : Date.parse(v)) });
const row = (id, data) => ({ id, data });
t('süpürme: içe aktarılmamışları en eskiden seçer, işlenmiş / atlanmış / çok eskiyi almaz', () => {
  const rows = [
    row('yeni', { at: ts('2026-11-20T07:00:00Z') }),
    row('eski', { at: ts('2026-11-19T07:00:00Z') }),
    row('damgasız', {}),
    row('bitti', { at: ts('2026-11-19T06:00:00Z'), importedAt: 1 }),
    row('atlandı', { at: ts('2026-11-19T06:00:00Z'), importSkip: 'athlete' }),
    row('bayat', { at: ts(NOW - IMPORT_MAX_AGE_MS - 1000) }),
  ];
  assert.deepStrictEqual(pickImport(rows, NOW).map(r => r.id), ['eski', 'yeni', 'damgasız']);
  assert.deepStrictEqual(pickImport(null, NOW), []);
});

t('uygulamadan üretilen kod yükleniyor ve uygulamanın kimliğini veriyor', () => {
  ['mergeCheckins', 'liftMerge', 'smEnc', 'smDec', 'smOrder', 'smLogKeys', 'smMonth', 'checkinSrcId']
    .forEach(n => assert.strictEqual(typeof lib[n], 'function', n));
  assert.strictEqual(lib.checkinSrcId('srpe', 'a1', '2026-11-20'), 'ci-srpe-a1-2026-11-20');
  assert.strictEqual(lib.smMonth('2026-11-20'), '2026-11');
  assert.deepStrictEqual(Object.keys(KINDS).sort(), ['lift', 'srpe', 'wellness']);
});
t('yeni check-in girdisinin kimliği srcId (sunucu ile cihaz aynı anahtara yazar)', () => {
  const team = { id: 'T1', athletes: [{ id: 'a1', name: 'Ali', srpeLog: [] }] };
  const r = lib.mergeCheckins(team, [{ kind: 'srpe', coachUid: 'c', teamId: 'T1', athleteId: 'a1', athleteName: 'Ali',
    date: '2026-11-20', payload: { tpRPE: 5, tpDuration: 60 }, _docId: 'x' }]);
  const e = r.athletes[0].srpeLog[0];
  assert.strictEqual(e.id, 'ci-srpe-a1-2026-11-20');
  assert.strictEqual(e.srcId, e.id);
  assert.deepStrictEqual(lib.smLogKeys([e]), ['k_ci-srpe-a1-2026-11-20']);
});
