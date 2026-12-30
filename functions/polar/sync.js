/* ═══════════════════════════════════════════════════════════════════════════
   POLAR — veri senkronu (Aşama 2: manuel "Verileri Senkronize Et")

   Bir sporcunun Polar verisi ayrı koleksiyonlara yazılıyor; sporcunun kendi
   kaydına (team.athletes, nightLog…) DOKUNULMUYOR:
     polar_sleep/{link}__{tarih}        uyku
     polar_recharge/{link}__{tarih}     Nightly Recharge (HRV, gece nabzı, solunum, ANS)
     polar_exercises/{link}__{tarih}__{id}  antrenman (süre, nabız, bölgeler, enerji, yük)
     polar_activity/{link}__{tarih}     günlük aktivite (adım, kalori)
     polar_cardio_load/{link}__{tarih}  kardiyo yükü (cihaz destekliyorsa)
     polar_hr_daily/{link}__{tarih}     sürekli nabzın günlük özeti: günün en düşük
                                        nabzı (RHR), en yüksek ve ortalama nabız

   Tekrar önleme: doküman adı deterministik, içerik özeti (hash) aynıysa hiç
   yazılmıyor. Aynı senkron iki kez çalışırsa ikincisi sıfır yazım yapar.

   Transaction sırası (günlük aktivite): Polar'ın transaction modelinde commit
   edilen veri bir daha gelmez. Bu yüzden ÖNCE Firestore'a yazılıyor, yazım geri
   okunarak DOĞRULANIYOR, ANCAK ONDAN SONRA commit ediliyor. Yazım ya da doğrulama
   başarısızsa commit yok: transaction Polar'da açık kalır, süresi dolunca veri
   bir sonraki transaction'da yeniden gelir.

   Uyku, recharge, antrenman ve kardiyo yükü transaction'sız uç noktalardan:
   commit yok, aynı veri tekrar çekilebilir, kayıp riski yok.

   Hız: veri türleri birbirinden bağımsız; AYNI ANDA çekiliyor (eskiden sırayla:
   bir sporcunun senkronu altı isteğin TOPLAMI kadar sürüyordu, şimdi en yavaşı kadar).
   Mevcut dokümanların yalnızca `hash` alanı okunuyor (sürekli nabız dokümanları yüzlerce
   KB; tamamını okuyup karşılaştırmak senkronu yavaşlatıyordu).

   Polar'ın istek sınırı (429) bütün client için ortak bir pencere. Bir sporcuda 429
   gelince `polar_meta/rate` kaydına pencerenin açılacağı an yazılıyor; o ana kadar
   hiçbir sporcunun senkronu Polar'a gitmiyor (RATE_LIMITED, ne zaman yeniden
   denenebileceğiyle). Eskiden her sporcu sınıra ayrı ayrı çarpıp üçer kez daha
   deniyordu: hem süre hem 24 saatlik kota boşa gidiyordu.
   ═══════════════════════════════════════════════════════════════════════════ */
const { COL } = require('./config');
const { decrypt } = require('./crypto');
const { PolarError } = require('./api');
const { makeClient } = require('./client');
const N = require('./normalize');
const { linkIdOf, LinkError } = require('./links');
const { safe } = require('../ids');

const DATA_COL = {
  sleep: 'polar_sleep', recharge: 'polar_recharge', exercises: 'polar_exercises',
  activity: 'polar_activity', cardioLoad: 'polar_cardio_load', hr: 'polar_hr_daily',
};
const HR_RANGE_DAYS = 28;   // sürekli nabız: tek istekte en çok 28 gün (Polar'ın sınırı)
const HR_FALLBACK_DAYS = 7; // aralık ucu yoksa gün gün en çok bu kadar gün
/* Kilit: aynı sporcu için eşzamanlı ikinci senkron yok. Bir senkron en çok bütçe +
   Firestore yazımları kadar sürer; kilit ondan uzun, function sınırından (300 sn) kısa:
   function bir sebeple kesilirse sporcu en geç 3 dakika sonra yeniden senkronlanabilir. */
const LOCK_MS = 180 * 1000;
/* Bir senkronun Polar'a ayrılan süre bütçesi. polarApi'nin sınırı 300 sn (index.js); bütçe
   onun çok altında kalıyor ki Firestore yazımları, hesap bilgisi ve kilidin bırakılması
   sınıra asla çarpmasın. Sınıra çarpan istek Google tarafından CORS başlığı olmadan
   kesiliyordu ve tarayıcı bunu — veri o ana kadar yazılmış olsa bile — "Ağ hatası"
   olarak görüyordu. Bütçe dolunca kalan adımlar yapılmıyor ("deferred"): senkron
   "kısmi" sayılır, bir sonraki senkronda o adımlar EN ÖNCE çalışır. */
const SYNC_BUDGET_MS = 100 * 1000;
/* Düğmeye art arda basılırsa Polar'ı yormayalım — ama yalnızca bir önceki senkron
   TAMAMEN bittiyse. Yarıda kesilen ya da kısmi kalan senkrondan sonra beklemek yok:
   sporcu saatini eşitledikten sonra koç hemen yeniden alabilsin. */
const MANUAL_MIN_GAP_MS = 60 * 1000;
const BATCH = 400;
/* Firestore tek yazım isteğinde en çok 10 MiB kabul ediyor. 28 günlük sürekli nabız
   dokümanları (ham örneklerle gün başına yüzlerce KB) tek partide buna çarpıyor ve
   adım INVALID_ARGUMENT (kod 3) ile düşüyordu: parti boyutu bayta göre de sınırlı. */
const BATCH_BYTES = 4 * 1024 * 1024;
/* Polar'ın istek sınırı penceresi bilinmiyorsa bu kadar beklenir (pencere 15 dk). */
const RATE_DEFAULT_MS = 5 * 60 * 1000;
const RATE_MAX_MS = 16 * 60 * 1000;
/* Polar'da olmayan veri türü (404/403) bir gün yeniden sorulmuyor: her senkronda boşa istek. */
const UNAVAILABLE_RECHECK_MS = 24 * 3600 * 1000;
/* Polar hesap bilgisi (ad, kayıt tarihi) haftada bir yenilenir. */
const ACCOUNT_REFRESH_MS = 7 * 24 * 3600 * 1000;
const RATE_DOC = ['polar_meta', 'rate'];
const HASH_ONLY = { fieldMask: ['hash'] };
const SUMMARY_PAR = 3;                   // aktivite özetleri: aynı anda en çok bu kadar istek

/* Yalnızca değişen dokümanları yaz. Döner: { written, unchanged }. */
async function writeChanged(db, col, docs) {
  if (!docs.length) return { written: 0, unchanged: 0 };
  const refs = docs.map(d => db.collection(col).doc(d.id));
  const snaps = await db.getAll(...refs, HASH_ONLY);
  const changed = docs.filter((d, i) => !(snaps[i].exists && (snaps[i].data() || {}).hash === d.data.hash));
  let b = null, n = 0, bytes = 0;
  for (const d of changed) {
    const size = JSON.stringify(d.data).length + 200;
    if (b && (n >= BATCH || bytes + size > BATCH_BYTES)) { await b.commit(); b = null; }
    if (!b) { b = db.batch(); n = 0; bytes = 0; }
    b.set(db.collection(col).doc(d.id), d.data); n++; bytes += size;
  }
  if (b) await b.commit();
  return { written: changed.length, unchanged: docs.length - changed.length, ids: changed.map(d => d.id) };
}

/* Yazılan dokümanların gerçekten durduğunu geri okuyarak doğrula (commit öncesi). */
async function verifyWritten(db, col, docs) {
  if (!docs.length) return true;
  const snaps = await db.getAll(...docs.map(d => db.collection(col).doc(d.id)), HASH_ONLY);
  return docs.every((d, i) => snaps[i].exists && (snaps[i].data() || {}).hash === d.data.hash);
}

function missingSummary(items) {
  const m = {};
  for (const it of items) for (const k of it.missing || []) m[k] = (m[k] || 0) + 1;
  return m;
}

/* Bir Polar kaydını Firestore dokümanına çevir. */
function docFor(ctx, kind, raw, norm, key) {
  const id = `${ctx.linkId}__${safe(key)}`;
  return {
    id,
    data: Object.assign({
      coachUid: ctx.coachUid, teamId: ctx.teamId, athleteId: ctx.athleteId, linkId: ctx.linkId,
      polarUserId: ctx.polarUserId, source: 'polar', kind,
    }, norm, { raw, hash: N.hashOf(raw), fetchedAt: ctx.now }),
  };
}

/* 404 / 403: bu veri türü bu kullanıcı ya da client için yok — hata değil, rapor.
   `at`: ne zaman soruldu (bir gün yeniden sorulmuyor). */
const unavailable = (ctx, code) => ({ status: 'unavailable', code, count: 0, written: 0, at: ctx.now });

async function syncList(ctx, kind, path, listKeys, normFn, keyFn) {
  const r = await ctx.client.get(path);
  if (r.status === 404 || r.status === 403) return unavailable(ctx, r.status === 404 ? 'NOT_FOUND' : 'FORBIDDEN');
  if (r.status === 204 || r.json == null) return { status: 'ok', count: 0, written: 0, missing: {} };
  if (r.status < 200 || r.status >= 300) return { status: 'error', code: 'HTTP_' + r.status, count: 0, written: 0 };
  const items = N.listOf(r.json, listKeys);
  const docs = [];
  const norms = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const norm = normFn(raw);
    const key = keyFn(norm);
    if (!key) continue;                       // tarihi / kimliği olmayan kayıt yazılmaz
    norms.push(norm);
    docs.push(docFor(ctx, kind, raw, norm, key));
  }
  const w = await writeChanged(ctx.db, DATA_COL[kind], docs);
  // Polar'ın gönderdiği en yeni kaydın tarihi: takım tablosu "bu gecenin verisi
  // henüz gelmedi / son uyku 03.11" diyebilsin. Kayıt yoksa alan hiç yazılmaz.
  const out = { status: 'ok', count: docs.length, written: w.written, missing: missingSummary(norms) };
  const latest = norms.map(n => n.date).filter(Boolean).sort().pop();
  if (latest) out.latest = latest;
  return out;
}

/* Sürekli nabız → günlük özet (en düşük / en yüksek / ortalama nabız).
   Önce aralık ucu (son 28 gün, tek istek); Polar onu kabul etmezse gün gün son 7 gün.
   Transaction'sız: aynı gün yeniden çekilebilir, içerik değişmediyse yazılmaz. Bugünün
   kaydı gün içinde büyür; özeti her senkronda yeniden hesaplanır. */
const isoDay = ms => new Date(ms).toISOString().slice(0, 10);
/* Sürekli nabzın isteneceği ilk gün. İlk senkronda son 28 gün; sonrakilerde yalnızca
   son alınan günün iki gün öncesinden (en az son 4 gün): her senkronda 28 günlük örnek
   yığınını yeniden indirmek senkronu uzatıyor ve belleği zorluyordu. */
function hrFrom(ctx) {
  const full = isoDay(ctx.now - (HR_RANGE_DAYS - 2) * 86400000);
  const p = ctx.prev && ctx.prev.hr;
  const latest = p && p.status === 'ok' && /^\d{4}-\d{2}-\d{2}$/.test(String(p.latest || '')) ? String(p.latest) : null;
  if (!latest) return full;
  const inc = [isoDay(Date.parse(latest + 'T00:00:00Z') - 2 * 86400000), isoDay(ctx.now - 3 * 86400000)].sort()[0];
  return inc > full ? inc : full;
}
async function syncContinuousHr(ctx) {
  // Polar tarihleri sporcunun yerel günü; UTC'ye göre bir gün ileri pay (Türkiye UTC+3).
  const to = isoDay(ctx.now + 86400000);
  const from = hrFrom(ctx);
  let items = null;
  const r = await ctx.client.get(`/users/continuous-heart-rate?from=${from}&to=${to}`);
  if (r.status === 403) return unavailable(ctx, 'FORBIDDEN');
  if (r.status === 204) items = [];
  else if (r.status >= 200 && r.status < 300 && r.json != null) {
    items = r.json && Array.isArray(r.json.heart_rate_samples) ? [r.json] : N.listOf(r.json, ['heart_rates', 'heart-rates', 'days']);
  }
  if (items == null) {
    // Aralık ucu yok / reddedildi: gün gün (bugün dahil son N gün).
    items = [];
    let errors = 0, forbidden = false;
    for (let i = 0; i < HR_FALLBACK_DAYS; i++) {
      const d = isoDay(ctx.now - i * 86400000);
      if (d < from) break;
      const g = await ctx.client.get(`/users/continuous-heart-rate/${d}`);
      if (g.status === 403) { forbidden = true; break; }
      if (g.status === 204 || g.status === 404) continue;
      if (g.status < 200 || g.status >= 300 || !g.json) { errors++; continue; }
      items.push(Object.assign({ date: d }, g.json));
    }
    if (forbidden) return unavailable(ctx, 'FORBIDDEN');
    if (errors && !items.length) return { status: 'error', code: 'HR_FETCH', count: 0, written: 0 };
  }
  const docs = [], norms = [];
  for (const raw of items) {
    if (!raw || typeof raw !== 'object') continue;
    const norm = N.hrDaily(raw);
    if (!norm.date || !norm.samples) continue;
    norms.push(norm);
    /* Ham örnekler SAKLANMIYOR: saat bütün gün takılıyken günde ~20.000 örnek geliyor ve
       doküman Firestore'un sınırlarına (1 MiB, 40.000 dizin girdisi) çarpıyordu. Tek bir
       böyle gün bütün partiyi INVALID_ARGUMENT (kod 3) ile düşürüyor, sporcunun RHR'si
       haftalarca hiç yazılmıyordu. Özet (hash) yine tam kayıttan. */
    const doc = docFor(ctx, 'hr', raw, norm, norm.date);
    doc.data.raw = Object.assign({}, raw);
    delete doc.data.raw.heart_rate_samples;
    docs.push(doc);
  }
  const w = await writeChanged(ctx.db, DATA_COL.hr, docs);
  const out = { status: 'ok', count: docs.length, written: w.written, missing: missingSummary(norms) };
  const latest = norms.map(n => n.date).filter(Boolean).sort().pop();
  if (latest) out.latest = latest;
  return out;
}

/* Günlük aktivite: transaction → yaz → doğrula → commit. */
async function syncActivity(ctx) {
  const t = await ctx.client.post(`/users/${encodeURIComponent(ctx.polarUserId)}/activity-transactions`);
  if (t.status === 204) return { status: 'ok', count: 0, written: 0, missing: {}, committed: false };
  if (t.status === 404 || t.status === 403) return unavailable(ctx, t.status === 404 ? 'NOT_FOUND' : 'FORBIDDEN');
  if (t.status < 200 || t.status >= 300 || !t.json || !t.json['resource-uri']) {
    return { status: 'error', code: 'TRANSACTION_' + t.status, count: 0, written: 0 };
  }
  const txUrl = String(t.json['resource-uri']);
  const list = await ctx.client.get(txUrl);
  const urls = (list.json && Array.isArray(list.json['activity-log'])) ? list.json['activity-log'] : [];
  /* Özetler en çok SUMMARY_PAR tanesi aynı anda okunuyor (ilk senkronda 28 günlük özet
     sırayla okunurken senkronun en uzun adımıydı). Sonuçlar yine listedeki SIRAYLA
     işleniyor: aynı güne düşen özetlerden hangisinin kalacağı sıralı okumayla aynı.
     Biri okunamazsa yenisi başlatılmıyor ve commit yok. */
  const got = new Array(urls.length);
  let next = 0, bad = null, stop = false;
  const reader = async () => {
    while (!stop && next < urls.length) {
      const i = next++;
      let s;
      // 401 / kalıcı 429 / ağ hatası fırlatılır: öbür okuyucular yeni istek açmasın.
      try { s = await ctx.client.get(String(urls[i])); } catch (e) { stop = true; throw e; }
      if (s.status < 200 || s.status >= 300 || !s.json) { stop = true; if (!bad) bad = s; return; }
      got[i] = s.json;
    }
  };
  await Promise.all(Array.from({ length: Math.min(SUMMARY_PAR, urls.length) }, reader));
  if (bad) {
    // Bir özet okunamadıysa commit ETME: o veri kaybolur.
    return { status: 'error', code: 'SUMMARY_' + bad.status, count: 0, written: 0, committed: false };
  }
  // Aynı gün için birden çok özet gelebilir (gün içinde güncellenir): en son oluşturulan kalır.
  const byDate = new Map();
  for (const json of got) {
    const norm = N.activity(json);
    if (!norm.date) continue;
    const prev = byDate.get(norm.date);
    if (!prev || String(norm.created || '') >= String(prev.norm.created || '')) byDate.set(norm.date, { raw: json, norm });
  }
  const docs = [...byDate.values()].map(({ raw, norm }) => docFor(ctx, 'activity', raw, norm, norm.date));
  let w;
  try {
    w = await writeChanged(ctx.db, DATA_COL.activity, docs);
  } catch (e) {
    ctx.log('error', 'activity_write_failed_no_commit', { linkId: ctx.linkId, error: String((e && e.message) || e).slice(0, 200) });
    return { status: 'error', code: 'WRITE_FAILED', count: docs.length, written: 0, committed: false };
  }
  let ok = false;
  try { ok = await verifyWritten(ctx.db, DATA_COL.activity, docs); } catch (e) { ok = false; }
  if (!ok) {
    ctx.log('error', 'activity_verify_failed_no_commit', { linkId: ctx.linkId });
    return { status: 'error', code: 'VERIFY_FAILED', count: docs.length, written: w.written, committed: false };
  }
  const c = await ctx.client.put(txUrl);
  const committed = c.status >= 200 && c.status < 300;
  if (!committed) ctx.log('warn', 'activity_commit_failed', { linkId: ctx.linkId, status: c.status });
  const out = { status: committed ? 'ok' : 'error', count: docs.length, written: w.written, missing: missingSummary(docs.map(d => d.data)), committed };
  const latest = docs.map(d => d.data.date).filter(Boolean).sort().pop();
  if (latest) out.latest = latest;
  if (!committed) out.code = 'COMMIT_' + c.status;   // Firestore undefined kabul etmiyor: alan ya var ya yok
  return out;
}

/* GET /v3/users/{id}: hesabın adı ve kayıt tarihi. Doğum tarihi, kilo gibi alanlar
   SAKLANMIYOR — yalnızca hesabı tanımaya yetenler. */
async function fetchAccount(ctx) {
  const r = await ctx.client.get(`/users/${encodeURIComponent(ctx.polarUserId)}`);
  if (r.status < 200 || r.status >= 300 || !r.json || typeof r.json !== 'object') return null;
  const j = r.json;
  const name = [j['first-name'], j['last-name']].map(x => (x == null ? '' : String(x).trim())).filter(Boolean).join(' ').slice(0, 120);
  const reg = j['registration-date'] == null ? null : String(j['registration-date']).slice(0, 40);
  if (!name && !reg) return null;
  return { name: name || null, registeredAt: reg };
}

/* ── Kilit: aynı sporcu için tek senkron ──────────────────────────────────── */
async function acquire(db, linkRef, now, manual) {
  return db.runTransaction(async tx => {
    const s = await tx.get(linkRef);
    if (!s.exists) return { err: 'NOT_FOUND' };
    const l = s.data() || {};
    if (l.status !== 'active' || !l.polarUserId) return { err: 'NOT_ACTIVE', link: l };
    const t = now();
    if (Number(l.syncLockUntil) > t) return { err: 'SYNC_IN_PROGRESS' };
    // Bir dakika kuralı yalnızca TAMAMLANMIŞ bir senkrondan sonra. Function
    // kesildiyse (lastSyncResult o başlangıçtan eski) ya da senkron kısmi kaldıysa beklemek yok.
    const r = l.lastSyncResult || {};
    const prevDone = r.ok === true && Number(r.at) >= Number(l.lastSyncStartedAt || 0);
    if (manual && prevDone && Number(l.lastSyncStartedAt) > t - MANUAL_MIN_GAP_MS) return { err: 'TOO_SOON', retryAt: Number(l.lastSyncStartedAt) + MANUAL_MIN_GAP_MS };
    tx.set(linkRef, { syncLockUntil: t + LOCK_MS, lastSyncStartedAt: t }, { merge: true });
    return { link: l };
  });
}

/* Ortak istek sınırı kapısı: Polar 429 verdiyse pencere açılana kadar kimse gitmez. */
async function rateGate(db, now) {
  try {
    const g = await db.collection(RATE_DOC[0]).doc(RATE_DOC[1]).get();
    const until = g.exists ? Number((g.data() || {}).until) : 0;
    return until > now() ? until : 0;
  } catch (e) { return 0; }   // kapı okunamazsa senkron engellenmez
}

/* Bir veri türünün en yeni kaydının tarihi, senkronlar boyunca (yalnızca ileri gider).
   Ekran "bu sporcunun Polar'a en son gelen gecesi 10 Ara" diyebilsin: senkron
   başarılı ama Polar'da yeni veri yoksa sorun sporcunun saatinde / Polar Flow
   eşitlemesinde, Atletron'da değil. */
function mergeLatest(prev, report) {
  const out = Object.assign({}, prev && typeof prev === 'object' ? prev : {});
  for (const k of Object.keys(report)) {
    const d = report[k] && report[k].latest;
    if (/^\d{4}-\d{2}-\d{2}$/.test(String(d || '')) && !(String(out[k] || '') >= d)) out[k] = d;
  }
  return out;
}

/* deps: { db, fetch, cfg, now, log, sleep } — opts: { coachUid, athleteId, manual } */
async function syncLink(deps, { coachUid, athleteId, manual }) {
  const { db, now } = deps;
  const log = deps.log || (() => {});
  const linkId = linkIdOf(coachUid, athleteId);
  const linkRef = db.collection(COL.LINKS).doc(linkId);
  const gate = await rateGate(db, now);
  if (gate) { const e = new LinkError('RATE_LIMITED'); e.retryAt = gate; throw e; }
  const lock = await acquire(db, linkRef, now, manual);
  if (lock.err) { const e = new LinkError(lock.err); e.retryAt = lock.retryAt; throw e; }
  const l = lock.link;
  if (l.coachUid !== coachUid) { await linkRef.set({ syncLockUntil: null }, { merge: true }); throw new LinkError('NOT_FOUND'); }
  const pid = String(l.polarUserId);
  const report = {};
  const finish = async (fields) => {
    await linkRef.set(Object.assign({ syncLockUntil: null, updatedAt: now() }, fields), { merge: true });
  };

  let accessToken;
  try {
    const ts = await db.collection(COL.TOKENS).doc(pid).get();
    if (!ts.exists) throw new Error('no token');
    accessToken = decrypt((ts.data() || {}).enc, deps.cfg.tokenKey, pid);
  } catch (e) {
    await finish({ status: 'error', lastError: { code: 'TOKEN_UNAVAILABLE', at: now() }, lastSyncResult: { ok: false, at: now(), code: 'TOKEN_UNAVAILABLE' } });
    throw new LinkError('TOKEN_UNAVAILABLE');
  }

  const ctx = {
    db, now: now(), log, linkId, coachUid, athleteId, teamId: l.teamId || null, polarUserId: pid,
    prev: (l.lastSyncReport && typeof l.lastSyncReport === 'object') ? l.lastSyncReport : {},
    client: makeClient({ fetch: deps.fetch, accessToken, sleep: deps.sleep, log, deadline: now() + SYNC_BUDGET_MS, clock: now }),
  };
  const steps = [
    ['sleep', () => syncList(ctx, 'sleep', '/users/sleep', ['nights'], N.sleep, n => n.date)],
    ['recharge', () => syncList(ctx, 'recharge', '/users/nightly-recharge', ['recharges'], N.recharge, n => n.date)],
    // Ad tarihle başlıyor: takım ekranı son N günü ad aralığıyla, ek indeks olmadan okuyor.
    ['exercises', () => syncList(ctx, 'exercises', '/exercises?zones=true', ['exercises'], N.exercise, n => (n.date && n.exerciseId ? `${n.date}__${n.exerciseId}` : null))],
    ['cardioLoad', () => syncList(ctx, 'cardioLoad', '/users/cardio-load/', ['cardio_load', 'cardio-load'], N.cardioLoad, n => n.date)],
    ['activity', () => syncActivity(ctx)],
    ['hr', () => syncContinuousHr(ctx)],
  ];
  /* Bir önceki senkronda süre bütçesine sığmayan adımlar bu sefer EN ÖNCE başlar. */
  const wasDeferred = k => (ctx.prev[k] || {}).status === 'deferred';
  steps.sort((a, b) => wasDeferred(b[0]) - wasDeferred(a[0]));
  /* Polar'da olmadığı yakın zamanda öğrenilen tür yeniden sorulmuyor (rapor taşınıyor). */
  const skip = k => {
    const p = ctx.prev[k];
    return p && p.status === 'unavailable' && Number(p.at) > ctx.now - UNAVAILABLE_RECHECK_MS;
  };
  /* Bağlı Polar hesabının sahibi (ad, kayıt tarihi): koç doğru hesabın bağlandığını görebilsin.
     Yalnızca bilgi — alınamazsa senkron etkilenmez; haftada bir yenilenir (her senkronda bir istek). */
  const wantAccount = !(l.polarAccount && Number(l.polarAccountAt) > ctx.now - ACCOUNT_REFRESH_MS);
  let unauthorized = false, rateReset = null, rateHit = false;
  const runStep = async (kind, run) => {
    if (skip(kind)) { report[kind] = Object.assign({}, ctx.prev[kind]); return; }
    try {
      report[kind] = await run();
    } catch (e) {
      if (e instanceof PolarError && e.code === 'UNAUTHORIZED') { unauthorized = true; report[kind] = { status: 'error', code: 'UNAUTHORIZED', count: 0, written: 0 }; return; }
      if (e instanceof PolarError && e.code === 'TIME_BUDGET') {
        report[kind] = { status: 'deferred', code: 'TIME_BUDGET', count: 0, written: 0 };
        log('warn', 'sync_time_budget', { linkId, kind });
        return;
      }
      if (e instanceof PolarError && e.code === 'RATE_LIMITED') {
        rateHit = true;
        if (e.resetMs != null) rateReset = Math.max(rateReset || 0, e.resetMs);
        report[kind] = { status: 'error', code: 'RATE_LIMITED', count: 0, written: 0 };
        return;
      }
      report[kind] = { status: 'error', code: (e && e.code) || 'ERROR', count: 0, written: 0 };
      log('warn', 'sync_step_failed', { linkId, kind, code: e && e.code, error: String((e && e.message) || e).slice(0, 160) });
    }
  };
  let account = null;
  const accountTask = wantAccount
    ? fetchAccount(ctx).then(a => { account = a; }, e => {
      if (e instanceof PolarError && e.code === 'RATE_LIMITED') { rateHit = true; if (e.resetMs != null) rateReset = Math.max(rateReset || 0, e.resetMs); }
    })
    : Promise.resolve();
  await Promise.all(steps.map(([kind, run]) => runStep(kind, run)).concat([accountTask]));

  if (rateHit) {
    // Bütün sporcular için ortak kapı: pencere açılana kadar kimse Polar'a gitmesin.
    const until = now() + Math.min(RATE_MAX_MS, Math.max(30 * 1000, rateReset == null ? RATE_DEFAULT_MS : rateReset));
    try {
      await db.collection(RATE_DOC[0]).doc(RATE_DOC[1]).set({ until, at: now(), linkId, usage: ctx.client.rate.usage, limit: ctx.client.rate.limit }, { merge: true });
    } catch (e) { /* kapı yazılamazsa yalnızca bu sporcu etkilenir */ }
    log('warn', 'rate_limited', { linkId, until, usage: ctx.client.rate.usage, limit: ctx.client.rate.limit });
  }

  if (unauthorized) {
    // 401: sporcu izni kaldırmış ya da token iptal. Bağlantı geçersiz işaretlenir;
    // koç panelde "Yeniden bağla" görür. Token artık işe yaramıyor, silinir.
    await db.collection(COL.TOKENS).doc(pid).delete().catch(() => {});
    await finish({ status: 'revoked', revokedAt: now(), lastError: { code: 'REVOKED', at: now() },
      lastSyncResult: { ok: false, at: now(), code: 'REVOKED' }, lastSyncReport: report });
    log('warn', 'sync_revoked', { linkId });
    throw new LinkError('REVOKED');
  }

  const kinds = Object.keys(report);
  /* Rapor `merge` ile yazılıyor: başarılı adımda `code` açıkça silinmezse önceki senkronun
     hata kodu ("ok" ama RATE_LIMITED) raporda kalıyordu. */
  for (const k of kinds) if (report[k].code == null) report[k].code = null;
  const failed = kinds.filter(k => report[k].status === 'error');
  const deferred = kinds.filter(k => report[k].status === 'deferred');
  // Ertelenen adım varsa senkron TAMAM sayılmaz: "son senkron" ilerlemez, bir sonraki
  // senkron beklemeden başlayabilir ve o adımlarla başlar.
  const ok = failed.length === 0 && deferred.length === 0;
  const t = now();
  const fields = { lastSyncReport: report, lastSyncResult: { ok, at: t, failed, deferred }, latest: mergeLatest(l.latest, report) };
  if (account) Object.assign(fields, { polarAccount: account, polarAccountAt: t });
  if (ok) Object.assign(fields, { lastSyncAt: t, lastError: null });
  else fields.lastError = { code: rateHit ? 'RATE_LIMITED' : 'SYNC_PARTIAL', at: t };
  await finish(fields);
  log('info', 'synced', { linkId, ok, failed, deferred, ms: t - ctx.now, rate: ctx.client.rate.usage, counts: kinds.reduce((o, k) => (o[k] = report[k].written || 0, o), {}) });
  return { ok, report, lastSyncAt: ok ? t : (l.lastSyncAt || null), rateLimited: rateHit || undefined };
}

module.exports = { syncLink, DATA_COL, MANUAL_MIN_GAP_MS, LOCK_MS, SYNC_BUDGET_MS, RATE_DOC, UNAVAILABLE_RECHECK_MS };
