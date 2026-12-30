/* ═══════════════════════════════════════════════════════════════════════════
   SUNUCU TARAFI İÇE AKTARIM (senkron analizi S5 §5.6, K9)

   Sporcunun check-in (sRPE, wellness) ve lift gönderimi, yeni yapıya taşınmış
   hesapta doğrudan sporcunun ay kovasına yazılır:
     workspaces/{koç}/teams/{takım}/logs/{sporcu}_{YYYY-MM}
   Eskiden bunu açık olan HER koç cihazı ayrı ayrı yapıyordu (gelen kutuları, 670 / 675):
   yazımlar tekrarlanıyor, uygulama kapalıyken hiçbir şey işlenmiyor, kulübün
   yöneticileri akışı hiç görmüyordu.

   Kurallar uygulamanınkiyle BİREBİR aynı, çünkü kod aynı: applib.js src/app'ten
   üretiliyor (tools/applib.js). Gönderim, sporcunun o günlüğünün (bütün ay kovaları)
   üstünde mergeCheckins / liftMerge ile işlenir; ortaya çıkan dizi uygulamanın
   kendi eşlemesiyle (anahtar, sıra `_o`, kodlama smEnc) kovalara yazılır — yalnızca
   değişen girdiler. Hepsi tek işlemde (transaction): aynı gönderim iki kez işlense de
   ikincisi hiçbir şey yazmaz.

   Açılış: config/sync → flags.srvImport (bulut ayarı; cihazdaki açma sunucuyu
   etkilemez), `off` ya da `kill.srvImport` kapatır. Eski düzendeki hesap (migrated
   değil) atlanır: onu uygulamanın gelen kutusu işlemeye devam eder.

   Saf modül: Firestore ve FieldValue dışarıdan (index.js → admin), testte sahtesi.
   ═══════════════════════════════════════════════════════════════════════════ */
const lib = require('./applib');

const KINDS = { srpe: ['srpeLog', 'srpe'], wellness: ['wellness', 'wellness'], lift: ['liftLog', 'lift'] };
const DEL_KEYS = ['_del', '_delBy', '_delG'];
const BY = 'srv-import';
const ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

/* 447 → syncFlag ile aynı yorum: kapatma geniş, açma katı (yalnızca gerçek true). */
const on = v => v !== undefined && v !== null && v !== false && v !== 0 && v !== '' && v !== 'false';
function srvImportOn(cfg) {
  const c = cfg && typeof cfg === 'object' ? cfg : {};
  if (on(c.off)) return false;
  const k = c.kill;
  if (Array.isArray(k) ? k.includes('srvImport') : (k && typeof k === 'object' && on(k.srvImport))) return false;
  return !!(c.flags && c.flags.srvImport === true);
}

const isDel = d => !!(d && d._delG != null);
const delOf = d => { const r = {}; DEL_KEYS.forEach(k => { if (d && d[k] !== undefined) r[k] = d[k]; }); return r; };

/* Gönderim → işlenecek şekil. kind: 'checkin' (sub.kind srpe | wellness) | 'lift'. */
function kindOf(kind, sub) {
  if (kind === 'lift') return 'lift';
  return sub && (sub.kind === 'srpe' || sub.kind === 'wellness') ? sub.kind : null;
}

/* Bir sporcunun bir günlük alanı (f) için kovalardaki satırlar, uygulamanın okuduğu sırayla (468 → smAthBuild). */
function rowsOf(buckets, f) {
  const rows = [];
  buckets.forEach(b => {
    const m = b.dec[f];
    if (m && typeof m === 'object') for (const k in m) if (lib.smLogEntryOk(k, m[k])) rows.push({ o: m[k]._o, k, v: m[k].v, b });
  });
  return rows.sort(lib.smByOrder);
}

/* deps: { db, FieldValue, FieldPath, now?, log? }
   sub: gönderim belgesinin verisi; id: belge kimliği (lift girdisinin kimliği).
   Döner: { status: 'written' | 'same' | 'skip', reason?, path?, n? } */
async function importSubmission(deps, kind, id, sub) {
  const { db, FieldValue, FieldPath } = deps;
  const k = kindOf(kind, sub);
  if (!k) return { status: 'skip', reason: 'kind' };
  const coach = sub.coachUid, T = sub.teamId, A = sub.athleteId;
  if (![coach, T].every(x => typeof x === 'string' && ID_RE.test(x))) return { status: 'skip', reason: 'ids' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(sub.date || ''))) return { status: 'skip', reason: 'date' };
  const ws = 'workspaces/' + coach;
  const wsSnap = await db.doc(ws).get();
  if (!wsSnap.exists || (wsSnap.data() || {}).migrated !== true) return { status: 'skip', reason: 'legacy' };
  const [c, f] = KINDS[k];
  const teamBase = ws + '/teams/' + T;

  /* Okunacak belgeler işlemden önce bulunur (istemci SDK'sının işlemi sorgu okuyamaz; testler ve uçtan uca test onunla
     çalışır), işlemin içinde tek tek okunur. Hedef ay kovası (gönderimin tarihi: srcId'li girdi ancak orada olabilir) her
     zaman okunur; arada açılmış başka bir ay kovası yalnızca sıra (`_o`) hesabını etkiler. */
  let athRef = typeof A === 'string' && ID_RE.test(A) ? db.doc(teamBase + '/athletes/' + A) : null;
  if (!(athRef && (await athRef.get()).exists)) {
    athRef = null;
    if (k !== 'lift' && sub.athleteName) {   // kadro kimliği değiştiyse ad (yalnız check-in; 670 ile aynı)
      const want = lib.NORM(sub.athleteName);
      const hit = (await db.collection(teamBase + '/athletes').get()).docs.find(d => !isDel(d.data()) && lib.NORM(lib.smDec(d.data() || {}).name) === want);
      if (hit) athRef = hit.ref;
    }
  }
  if (!athRef) return { status: 'skip', reason: 'athlete' };
  const aid = athRef.id;
  const target = aid + '_' + lib.smMonth(sub.date);
  const bids = new Set([target]);
  (await db.collection(teamBase + '/logs').where('_a', '==', aid).get()).docs.forEach(d => bids.add(d.id));

  return db.runTransaction(async tx => {
    const team = await tx.get(db.doc(teamBase));
    if (!team.exists) return { status: 'skip', reason: 'team' };
    const ath = await tx.get(athRef);
    if (!ath.exists) return { status: 'skip', reason: 'athlete' };
    const ad = lib.smDec(ath.data() || {});
    if (ad[c] !== undefined && !(ad._logs || []).includes(c)) return { status: 'skip', reason: 'inline' };   // günlük kovada değil (beklenmez)
    /* Kovalar: sporcunun çöpte olma durumu ne ise o (canlı sporcunun canlı kovaları; çöpteki sporcunun aynı silme grubundakiler). */
    const all = [];
    for (const bid of [...bids].sort()) {
      const s = await tx.get(db.doc(teamBase + '/logs/' + bid));
      if (s.exists && (s.data() || {})._a === aid) all.push({ ref: s.ref, id: bid, raw: s.data() || {} });
    }
    const g = isDel(ad) ? ad._delG : null;
    const live = all.filter(b => (isDel(b.raw) ? b.raw._delG : null) === g).map(b => Object.assign(b, { dec: lib.smDec(b.raw) }));
    const rows = rowsOf(live, f);

    /* Uygulamanın birleştirmesi: tek sporculuk takım, tek gönderim. */
    const a = { id: aid, name: ad.name, deletedSrpeSrcIds: ad.deletedSrpeSrcIds, deletedWellnessSrcIds: ad.deletedWellnessSrcIds, movedCheckins: ad.movedCheckins };
    a[c] = rows.map(r => r.v);
    const doc = Object.assign({}, sub, { teamId: T, athleteId: aid, _docId: id });
    const res = k === 'lift' ? lib.liftMerge({ id: T, athletes: [a] }, [doc]) : lib.mergeCheckins({ id: T, athletes: [a] }, [doc]);
    if (!res || !res.touched) return { status: 'same' };
    const next = res.athletes[0][c];

    /* Yeni dizinin kovalara eşlenmesi (468 → smAthleteToDocs ile aynı): duran girdi anahtarını ve kovasını korur,
       yeni girdi uygulamanın anahtarını alır; sıra önceki `_o`'lar korunarak (smOrder). */
    const byV = new Map(rows.map(r => [r.v, r]));
    const fresh = lib.smLogKeys(next);
    const keys = next.map((v, i) => (byV.has(v) ? byV.get(v).k : (rows.find(r => r.k === fresh[i] && !next.includes(r.v)) || { k: fresh[i] }).k));
    const prevO = {}; rows.forEach(r => { prevO[r.k] = r.o; });
    const order = lib.smOrder(keys, prevO);
    const writes = new Map();   // kova yolu → { bucket?, fields: {anahtar: değer} }
    const put = (bid, key, val) => { const w = writes.get(bid) || { fields: {} }; w.fields[key] = val; writes.set(bid, w); };
    next.forEach((v, i) => {
      const bid = aid + '_' + lib.smMonth(v && v.date);                 // girdinin kovası tarihinin ayı (smAthleteToDocs)
      const r = byV.get(v);
      if (r && r.o === order[i] && r.b.id === bid) return;              // değişmedi
      const prev = rows.find(x => x.k === keys[i]);
      if (prev && prev.b.id !== bid) put(prev.b.id, keys[i], null);    // ayı değişmiş girdi eski kovasından çıkar
      const pe = prev && prev.b.id === bid && prev.b.raw[f] && prev.b.raw[f][keys[i]];
      put(bid, keys[i], { v: lib.smEnc(JSON.parse(JSON.stringify(v)), pe && pe.v), _o: order[i] });
    });
    // Diziden çıkan girdi (liftMerge aynı gün + plan için eskisini yenisiyle değiştirir; anahtar değiştiyse eskisi silinir).
    rows.forEach(r => { if (!next.includes(r.v) && !keys.includes(r.k)) put(r.b.id, r.k, null); });

    const meta = { _at: FieldValue.serverTimestamp(), _by: BY };
    for (const [bid, w] of writes) {
      const ref = db.doc(teamBase + '/logs/' + bid);
      const b = all.find(x => x.id === bid);
      const usable = b && (isDel(b.raw) ? b.raw._delG : null) === g;
      if (usable) {
        const args = [];
        for (const key in w.fields) args.push(new FieldPath(f, key), w.fields[key] === null ? FieldValue.delete() : w.fields[key]);
        args.push('_at', meta._at, '_by', BY);
        tx.update(ref, ...args);
      } else {
        /* Kova yok ya da başka bir silme grubuyla çöpte (koç o ayı boşaltmış): yerine yeni kova. Çöpteki sporcunun yeni kovası
           onun silme grubunu taşır (geri alınınca birlikte döner). */
        const body = { _a: aid, _m: bid.slice(aid.length + 1), [f]: {} };
        for (const key in w.fields) if (w.fields[key] !== null) body[f][key] = w.fields[key];
        tx.set(ref, Object.assign(body, g ? delOf(ad) : {}, meta));
      }
    }
    if (!(ad._logs || []).includes(c)) tx.update(athRef, '_logs', FieldValue.arrayUnion(c), '_at', meta._at, '_by', BY);
    return { status: 'written', path: teamBase + '/logs', n: next.length };
  });
}

module.exports = { importSubmission, srvImportOn, rowsOf, KINDS };
