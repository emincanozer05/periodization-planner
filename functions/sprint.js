'use strict';
const { randomUUID, createHash } = require('node:crypto');
const { readLegacy } = require('./mcp/data');
const MAX = 28 * 1024 * 1024;
const hash = (x) => createHash('sha256').update(x).digest('hex');
function check(ok, message = 'İşlem veya erişim geçersiz.') {
  if (!ok) throw Object.assign(new Error(message), { safe: true });
}
function id(x) {
  check(typeof x === 'string' && /^[\w-]{1,128}$/.test(x));
  return x;
}
async function authorize(db, { uid, ws, team, athlete }, write) {
  const root = db.doc('workspaces/' + ws);
  if ((await root.get()).data()?.migrated) {
    const [member, t, a] = await Promise.all(
      ['members/' + uid, 'teams/' + team, 'teams/' + team + '/athletes/' + athlete].map((p) =>
        db.doc(root.path + '/' + p).get(),
      ),
    );
    const m = member.data();
    check(
      ['owner', 'admin', 'coach', ...(write ? [] : ['viewer'])].includes(m?.role) &&
        Array.isArray(m.teams) &&
        (m.teams.includes('*') || m.teams.includes(team)),
    );
    check(t.exists && a.exists && !t.data()._delG && !a.data()._delG);
  } else {
    check(uid === ws);
    const data = await readLegacy(db, ws);
    check(
      data?.teams?.some((t) => String(t.id) === team && t.athletes?.some((a) => String(a.id) === athlete)),
    );
  }
  return db.doc('sprintVault/' + ws + '/teams/' + team + '/athletes/' + athlete);
}
async function inspect(buf, type, original = true) {
  check(Buffer.isBuffer(buf) && buf.length > 12 && buf.length <= MAX, 'Dosya sınırı 28 MiB.');
  const m = await import('mediabunny');
  const webm = type === 'video/webm';
  check(
    webm
      ? buf.readUInt32BE() === 0x1a45dfa3
      : ['video/mp4', 'video/quicktime'].includes(type) && buf.toString('ascii', 4, 8) === 'ftyp',
    'Dosya biçimi doğrulanamadı.',
  );
  const media = new m.Input({ formats: webm ? [m.WEBM] : [m.MP4, m.QTFF], source: new m.BufferSource(buf) });
  try {
    const track = await media.getPrimaryVideoTrack();
    check(
      track &&
        (await track.getCodec()) &&
        (await track.getDisplayWidth()) * (await track.getDisplayHeight()) <= 16777216,
    );
    if (!original) {
      const w = await track.getDisplayWidth(),
        h = await track.getDisplayHeight();
      check(
        type === 'video/mp4' &&
          (await track.getCodec()) === 'avc' &&
          !(await media.getAudioTracks()).length &&
          Math.max(w, h) <= 1280 &&
          Math.min(w, h) <= 720,
        'Geçerli bir sessiz izleme kopyası gerekli.',
      );
    }
    const duration = await media.computeDuration();
    check(duration > 0 && duration <= 90, 'Video en fazla 90 saniye olabilir.');
    return { duration, type, size: buf.length, digest: hash(buf) };
  } finally {
    media.dispose();
  }
}
function budget(usage, bytes, n) {
  const size = (usage?.size || 0) + bytes,
    count = (usage?.count || 0) + n;
  check(
    size <= Number(process.env.SPRINT_BYTES || 1073741824) &&
      count <= Number(process.env.SPRINT_FILES || 500),
    'Arşiv kotası dolu.',
  );
  return { size, count };
}
async function purge(db, bucket, ref, all, stale = false) {
  const usage = db.doc(ref.path.split('/').slice(0, 2).join('/'));
  const files = await db.runTransaction(async (tx) => {
    const data = (await tx.get(ref)).data();
    if (!data || (stale && (!data.pending || data.updated > Date.now() - 86400000))) return null;
    check(!data.busyUntil || data.busyUntil < Date.now(), 'Aktarım sürüyor. Daha sonra tekrar dene.');
    tx.update(ref, { deleting: true, busyUntil: Date.now() + 180000 });
    return Object.values(data.files);
  });
  if (!files) return;
  await Promise.all(files.map((f) => bucket.file(f.key).delete({ ignoreNotFound: true })));
  await db.runTransaction(async (tx) => {
    const current = (await tx.get(ref)).data();
    if (!current?.deleting) return;
    const u = (await tx.get(usage)).data();
    tx.set(usage, budget(u, -files.reduce((s, f) => s + f.size, 0), -files.length), { merge: true });
    if (all) {
      tx.delete(ref.collection('details').doc('report'));
      tx.delete(ref);
    } else tx.update(ref, { files: {}, deleted: true, deleting: false, busyUntil: 0 });
  });
}
async function handle(req, res, admin) {
  res.set('Cache-Control', 'private, no-store');
  try {
    check(req.method === 'POST');
    const token = await admin
      .auth()
      .verifyIdToken((req.get('Authorization') || '').replace(/^Bearer /, ''), true);
    check(token.firebase?.sign_in_provider !== 'anonymous');
    const { ws, team, athlete, action, record, slot, cursor } = JSON.parse(req.get('X-Sprint') || '{}');
    const db = admin.firestore(),
      bucket = admin.storage().bucket('periodization-planner.firebasestorage.app');
    const uid = id(token.uid),
      scope = await authorize(
        db,
        { uid, ws: id(ws), team: id(team), athlete: id(athlete) },
        !['list', 'read', 'watch'].includes(action),
      );
    const permission = (await scope.get()).data();
    const grant = () =>
      check(permission?.videoAllowed === true, 'Bu sporcu için video arşivleme izni doğrulanamadı.');
    const collection = scope.collection('sprintRecords');
    if (action === 'list') {
      let query = collection.orderBy('sort', 'desc');
      if (cursor) query = query.startAfter(String(cursor));
      const docs = (await query.limit(12).get()).docs;
      return res.json({
        items: docs.map((d) => ({ ...d.data(), id: d.id })),
        allowed: permission?.videoAllowed === true,
        original: permission?.originalAllowed === true,
      });
    }
    const ref = collection.doc(id(record)),
      detail = ref.collection('details').doc('report');
    const current = (await ref.get()).data();
    if (action === 'remove' || action === 'strip') {
      check(current && !current.pending);
      await purge(db, bucket, ref, action === 'remove');
      return res.json({ ok: true });
    }
    if (action === 'read') {
      check(current && !current.pending && !current.deleting);
      return res.json({ summary: current, data: JSON.parse((await detail.get()).data().json) });
    }
    grant();
    check(!current?.deleting);
    if (action === 'watch') {
      check(current && !current.pending && /^(side|front)$/.test(slot) && current.files[slot]);
      const f = current.files[slot];
      check(!f.original || permission.originalAllowed === true, 'Orijinal kayıt izni yok.');
      const [bytes] = await bucket.file(f.key, { generation: f.generation }).download();
      check(hash(bytes) === f.digest);
      return res.type(f.type).send(bytes);
    }
    const usage = db.doc('sprintVault/' + ws);
    if (action === 'put') {
      check(/^(side|front)(Original)?$/.test(slot));
      const original = slot.endsWith('Original') || JSON.parse(req.get('X-Sprint')).original === true;
      check(!original || permission.originalAllowed === true, 'Orijinal kayıt izni yok.');
      const meta = await inspect(req.rawBody, req.get('Content-Type'), original);
      const file = await db.runTransaction(async (tx) => {
        const doc = (await tx.get(ref)).data();
        check(!doc || (doc.by === uid && doc.pending && !doc.deleting));
        const prev = doc?.files[slot];
        if (prev) {
          check(prev.digest === meta.digest && prev.original === original);
          if (prev.ready) return prev;
        }
        check(!doc?.busyUntil || doc.busyUntil < Date.now(), 'Yükleme sürüyor.');
        const f = prev || { ...meta, original, key: 'sprint-private/' + hash(ws) + '/' + randomUUID() };
        const liveConsent = (await tx.get(scope)).data();
        check(liveConsent?.videoAllowed === true && (!original || liveConsent.originalAllowed === true));
        if (!prev) tx.set(usage, budget((await tx.get(usage)).data(), meta.size, 1), { merge: true });
        tx.set(ref, {
          files: { ...doc?.files, [slot]: f },
          by: uid,
          updated: Date.now(),
          pending: true,
          busyUntil: Date.now() + 150000,
        });
        return f;
      });
      if (!file.ready) {
        const object = bucket.file(file.key);
        try {
          try {
            await object.save(req.rawBody, {
              resumable: false,
              contentType: file.type,
              preconditionOpts: { ifGenerationMatch: 0 },
              metadata: { cacheControl: 'private, no-store' },
            });
          } catch (e) {
            if (e.code !== 412) throw e;
          }
          const [info] = await object.getMetadata();
          check(+info.size === file.size && hash((await object.download())[0]) === file.digest);
          await ref.update({
            ['files.' + slot + '.ready']: true,
            ['files.' + slot + '.generation']: info.generation,
            busyUntil: 0,
          });
        } catch (e) {
          await ref.update({ busyUntil: 0 });
          throw e;
        }
      }
      return res.json({ ok: true });
    }
    check(action === 'finish' && current?.by === uid);
    if (!current.pending) return res.json({ ok: true });
    const data = req.body,
      { date, trial, distance, protocol, views } = data;
    check(
      /^\d{4}-\d\d-\d\d$/.test(date) &&
        Number.isInteger(trial) &&
        trial > 0 &&
        distance > 0 &&
        Number.isFinite(distance) &&
        typeof protocol === 'string' &&
        protocol.length <= 80 &&
        views.side,
    );
    check(
      Object.keys(views).every((k) => ['side', 'front'].includes(k)) &&
        Object.values(views).every(
          (v) =>
            Array.isArray(v.frames) &&
            v.frames.length <= 500 &&
            Array.isArray(v.events) &&
            v.events.length <= 500,
        ),
    );
    check(
      typeof data.notes === 'string' &&
        data.notes.length <= 2000 &&
        typeof data.approved === 'boolean' &&
        typeof data.same === 'boolean' &&
        (!data.same ||
          (data.checked === true &&
            views.front &&
            Object.values(views).every((v) => Number.isFinite(v.anchor)))),
    );
    check(Array.isArray(views.side.report?.rows) && views.side.report.rows.length <= 500);
    for (const [key, v] of Object.entries(views)) {
      check(
        Number.isFinite(v.offset) &&
          v.offset >= 0 &&
          v.start >= 0 &&
          v.end > v.start &&
          v.end - v.start <= 15.001 &&
          Number.isInteger(v.w) &&
          Number.isInteger(v.h) &&
          v.w > 0 &&
          v.h > 0 &&
          v.w * v.h <= 16777216,
      );
      check(
        v.frames.every(
          (f) =>
            Number.isFinite(f.t) &&
            Array.isArray(f.p) &&
            f.p.length <= 33 &&
            f.p.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite)),
        ),
      );
      check(
        v.events.every(
          (e) => ['on', 'initial', 'off'].includes(e.type) && [0, 1].includes(e.foot) && Number.isFinite(e.t),
        ),
      );
      if (key === 'front') check(!v.report && !v.events.length);
    }
    const json = JSON.stringify(data);
    check(
      Buffer.byteLength(json) < 300000 && !/base64|blob:|data:video/i.test(json),
      'Rapor boyutu veya biçimi geçersiz.',
    );
    await db.runTransaction(async (tx) => {
      const doc = (await tx.get(ref)).data();
      const consent = (await tx.get(scope)).data();
      check(
        consent?.videoAllowed === true &&
          Object.values(doc.files).every((f) => !f.original || consent.originalAllowed === true),
      );
      check(
        !['side', 'front'].some((k) => doc.files[k + 'Original'] && (!doc.files[k] || doc.files[k].original)),
      );
      check(
        doc?.pending &&
          !doc.deleting &&
          doc.files.side &&
          !!doc.files.front === !!views.front &&
          Object.values(doc.files).every((f) => f.ready),
      );
      for (const [slot, v] of Object.entries(views)) {
        if (v.externalCopy)
          check(
            Math.abs(doc.files[slot].duration - v.sourceDuration) < 0.12,
            'Kopyanın süresi kaynakla eşleşmiyor.',
          );
      }
      tx.set(detail, { json });
      tx.update(ref, {
        date,
        trial,
        distance,
        protocol,
        sort: date + '_' + record,
        pending: false,
        approvedBy: data.approved ? uid : null,
        updated: Date.now(),
      });
    });
    return res.json({ ok: true });
  } catch (e) {
    res
      .status(400)
      .json({ error: e.safe ? e.message : 'Arşiv işlemi tamamlanamadı. Oturumu ve dosyayı kontrol et.' });
  }
}
async function cleanup(admin) {
  const db = admin.firestore();
  const docs = await db
    .collectionGroup('sprintRecords')
    .where('pending', '==', true)
    .where('updated', '<', Date.now() - 86400000)
    .limit(50)
    .get();
  for (const doc of docs.docs)
    await purge(db, admin.storage().bucket('periodization-planner.firebasestorage.app'), doc.ref, true, true);
}
module.exports = { handle, cleanup, inspect, authorize, budget };
