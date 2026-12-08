/* ÇÖP KUTUSU — 30 günü geçen, işaretli (`_delG`) kayıtlar silinir; gerisi kalır. */
const assert = require('assert');
const { section, ta } = require('./harness');
const { purgeTrash, TEAM_COLS } = require('../trash/purge');

const NOW = Date.parse('2026-12-08T03:00:00Z');
const DAY = 864e5;
const ago = d => new Date(NOW - d * DAY);

/* Sahte Firestore: tam yol → veri. collection(p).listDocuments / where('<').limit.get, batch. */
function fakeDb(seed) {
  const docs = new Map(Object.entries(seed));
  const calls = { queries: [] };
  const ref = p => ({ id: p.split('/').pop(), path: p });
  const children = col => {
    const pre = col + '/', ids = new Set();
    for (const p of docs.keys()) if (p.startsWith(pre)) ids.add(p.slice(pre.length).split('/')[0]);
    return [...ids].map(id => ref(pre + id));
  };
  const db = {
    docs, calls,
    collection: col => ({
      listDocuments: async () => children(col),
      where: (f, op, v) => {
        assert.strictEqual(op, '<');
        return {
          limit: n => ({
            get: async () => {
              calls.queries.push(col);
              const out = [];
              for (const [p, d] of docs) {
                const rest = p.slice(col.length + 1);
                if (!p.startsWith(col + '/') || rest.includes('/')) continue;
                if (d[f] instanceof Date && d[f].getTime() < v.getTime()) out.push({ id: rest, ref: ref(p), data: () => d });
                if (out.length >= n) break;
              }
              return { docs: out, size: out.length, empty: !out.length };
            },
          }),
        };
      },
    }),
    batch: () => { const ops = []; return { delete: r => ops.push(r.path), commit: async () => ops.forEach(p => docs.delete(p)) }; },
  };
  return db;
}

section('ÇÖP KUTUSU — 30 gün sonra kalıcı silme');
ta('30 günü geçen işaretli kayıt silinir; yenisi, işaretsizi ve canlısı kalır', async () => {
  const db = fakeDb({
    'workspaces/w1/state/root': { a: 1 },
    'workspaces/w1/teams/T1': { name: 'A' },
    'workspaces/w1/teams/T1/athletes/a1': { name: 'eski', _del: ago(31), _delG: 'g1' },
    'workspaces/w1/teams/T1/logs/l1': { _a: 'a1', _del: ago(31), _delG: 'g1' },
    'workspaces/w1/teams/T1/athletes/a2': { name: 'yeni', _del: ago(29), _delG: 'g2' },
    'workspaces/w1/teams/T1/athletes/a3': { name: 'canlı' },
    'workspaces/w1/teams/T1/athletes/a4': { name: 'işaretsiz', _del: ago(90) },   // `_del` elle yazılmış: dokunulmaz
    'workspaces/w1/exercises/e1': { name: 'Squat', _del: ago(40), _delG: 'g3' },
    'workspaces/w2/teams/T9': { name: 'çöpte', _del: ago(35), _delG: 'g4' },
    'workspaces/w2/teams/T9/sessions/s1': { _del: ago(35), _delG: 'g4' },
  });
  const r = await purgeTrash({ db, now: () => NOW });
  assert.deepStrictEqual([...db.docs.keys()].sort(), [
    'workspaces/w1/state/root', 'workspaces/w1/teams/T1', 'workspaces/w1/teams/T1/athletes/a2',
    'workspaces/w1/teams/T1/athletes/a3', 'workspaces/w1/teams/T1/athletes/a4',
  ]);
  assert.strictEqual(r.deleted, 5);
  assert.strictEqual(r.workspaces, 2);
});
ta('takım belgesi kalıcı silinmiş olsa da altındaki çöp gezilir; takım belgesi koleksiyonlarından sonra silinir', async () => {
  const db = fakeDb({
    'workspaces/w1/teams/T5/days/d1': { _del: ago(45), _delG: 'g' },
    'workspaces/w1/teams/T6': { _del: ago(45), _delG: 'h' },
    'workspaces/w1/teams/T6/athletes/a': { _del: ago(45), _delG: 'h' },
  });
  await purgeTrash({ db, now: () => NOW });
  assert.strictEqual(db.docs.size, 0);
  const q = db.calls.queries;
  assert.ok(q.indexOf('workspaces/w1/teams') > q.indexOf('workspaces/w1/teams/T6/athletes'));
  assert.ok(TEAM_COLS.every(c => q.includes('workspaces/w1/teams/T5/' + c)));
});
ta('sayfalar: 300\'den fazla kayıt tek koleksiyonda silinir; üst sınır aşılınca durur', async () => {
  const seed = {};
  for (let i = 0; i < 650; i++) seed['workspaces/w/teams/T/logs/l' + i] = { _del: ago(31), _delG: 'g' };
  const db = fakeDb(seed);
  const r = await purgeTrash({ db, now: () => NOW });
  assert.strictEqual(r.deleted, 650);
  assert.strictEqual(db.docs.size, 0);
  const db2 = fakeDb(Object.assign({}, seed));
  const r2 = await purgeTrash({ db: db2, now: () => NOW, maxDeletes: 300 });
  assert.ok(r2.capped && r2.deleted === 300 && db2.docs.size === 350);
});
ta('bir çalışma alanının hatası öbürlerini durdurmaz', async () => {
  const db = fakeDb({ 'workspaces/a/exercises/e': { _del: ago(31), _delG: 'g' }, 'workspaces/b/exercises/e': { _del: ago(31), _delG: 'g' } });
  const orig = db.collection;
  db.collection = p => (p === 'workspaces/a/teams' ? { listDocuments: async () => { throw new Error('boom'); } } : orig(p));
  const logs = [];
  const r = await purgeTrash({ db, now: () => NOW, log: (l, e) => logs.push(l + ':' + e) });
  assert.strictEqual(r.deleted, 1);
  assert.ok(db.docs.has('workspaces/a/exercises/e') && !db.docs.has('workspaces/b/exercises/e'));
  assert.ok(logs.includes('error:workspace failed'));
});
ta('koleksiyon listeleri uygulamanınkiyle aynı (468 → SM_WS_COLS, SM_TEAM_COLS)', async () => {
  const src = require('fs').readFileSync(require('path').join(__dirname, '../../src/app/468-store-map.jsx'), 'utf8');
  const { WS_COLS } = require('../trash/purge');
  const arr = n => JSON.parse(new RegExp('var ' + n + '=(\\[[^\\]]*\\])').exec(src)[1].replace(/'/g, '"'));
  assert.deepStrictEqual(WS_COLS, arr('SM_WS_COLS'));
  assert.deepStrictEqual(TEAM_COLS, arr('SM_TEAM_COLS'));
});
