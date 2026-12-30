/* ═══════════════════════════════════════════════════════════════════════════
   CLAUDE DUET BAĞLANTISI — koçun verisini okumak

   Uygulamanın gördüğü veriyi, uygulamanın KENDİ koduyla kurar: yeni yapıya taşınmış
   hesapta belgeler (workspaces/{uid}/…) smFromDocs ile tek JSON'a çevrilir; eski
   düzendeki hesapta kullanici_verileri parçaları birleştirilir. İki yoldan da aynı
   biçim çıkar (data.teams[].athletes[]…), araçlar yalnızca onu okur.

   Neden bütün veri, tek tek alanlar değil: koç uygulamaya sürekli yeni alan ve modül
   ekliyor. Burada bir alan listesi tutulsaydı her yeni özellikte bu dosya da
   değişmek zorunda kalırdı. Bütün veri okununca yeni alan kendiliğinden görünür.

   Yalnızca OKUR. Hiçbir yere yazmaz.
   ═══════════════════════════════════════════════════════════════════════════ */
const lib = require('../import/applib');

const TEAM_SUBS = ['seasons', 'days', 'sessions', 'athletes', 'tests', 'injuries', 'measurements', 'athleteDays', 'athleteSessions', 'logs'];
const META = ['_at', '_by'];
const CACHE_MS = 60 * 1000;
const cache = new Map();

class DataError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

function strip(d) {
  const o = Object.assign({}, d || {});
  META.forEach(k => { delete o[k]; });
  return o;
}

/* Yeni yapı: workspaces/{uid}. '' = state/root (468 → SM_ROOT). Çöpteki belge (`_delG`) yokmuş gibi okunur. */
async function readWorkspace(db, uid) {
  const ws = 'workspaces/' + uid;
  const root = await db.doc(ws + '/state/root').get();
  if (!root.exists) return null;
  const docs = { '': strip(root.data()) };
  const put = (rel, snap) => {
    const d = snap.data() || {};
    if (lib.smIsDel(d)) return;
    docs[rel] = strip(d);
  };
  await Promise.all(lib.SM_WS_COLS.concat(['teams']).map(async c => {
    const qs = await db.collection(ws + '/' + c).get();
    qs.docs.forEach(s => put(c + '/' + s.id, s));
  }));
  const teamIds = Object.keys(docs).filter(p => /^teams\/[^/]+$/.test(p)).map(p => p.slice(6));
  await Promise.all([].concat(...teamIds.map(T => TEAM_SUBS.map(async c => {
    const qs = await db.collection(ws + '/teams/' + T + '/' + c).get();
    qs.docs.forEach(s => put('teams/' + T + '/' + c + '/' + s.id, s));
  }))));
  return lib.smFromDocs(docs);
}

/* Eski düzen: kullanici_verileri/{uid} manifesti, ids sırasıyla <uid>_<hash> parçaları (440 → legacyReadBack). */
async function readLegacy(db, uid) {
  const col = db.collection('kullanici_verileri');
  const m = await col.doc(uid).get();
  if (!m.exists) return null;
  const md = m.data() || {};
  if (md.userId !== uid) return null;
  const ids = Array.isArray(md.ids) ? md.ids : null;
  if (!ids) throw new DataError('legacy-format', 'Bu hesabın verisi çok eski bir senkron biçiminde. Uygulamayı bir kez açıp kaydetmek yeni biçime geçirir.');
  const parts = await Promise.all(ids.map(h => col.doc(uid + '_' + h).get()));
  if (!parts.every(p => p.exists && typeof (p.data() || {}).c === 'string')) {
    throw new DataError('legacy-incomplete', 'Veri şu anda yazılıyor (parçalar eksik). Birkaç saniye sonra tekrar dene.');
  }
  try { return JSON.parse(parts.map(p => p.data().c).join('')); }
  catch (e) { throw new DataError('legacy-parse', 'Kayıtlı veri okunamadı.'); }
}

/* deps: { db, now }. Döner: { source: 'workspace' | 'legacy', data, readAt }. */
async function loadCoachData(deps, uid) {
  const now = deps.now ? deps.now() : Date.now();
  const hit = cache.get(uid);
  if (hit && now - hit.at < CACHE_MS) return hit.value;
  const wsSnap = await deps.db.doc('workspaces/' + uid).get();
  const wsd = wsSnap.exists ? (wsSnap.data() || {}) : null;
  let value = null;
  if (wsd && wsd.migrated === true) {
    const data = await readWorkspace(deps.db, uid);
    if (data) value = { source: 'workspace', data };
  }
  if (!value) {
    const data = await readLegacy(deps.db, uid);
    if (data) value = { source: 'legacy', data };
  }
  if (!value) throw new DataError('no-data', 'Bu hesapta Atletron verisi bulunamadı.');
  value.readAt = new Date(now).toISOString();
  cache.set(uid, { at: now, value });
  return value;
}

function clearCache() { cache.clear(); }

module.exports = { loadCoachData, readWorkspace, readLegacy, DataError, clearCache, TEAM_SUBS };
