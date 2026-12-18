/* ═══════════════════════════════════════════════════════════════════════════
   FORM HATIRLATMASI — "Hatırlatma Bildirimi Gönder" (reminder.js)

   Sahte Firestore ve sahte FCM ile: yalnızca doldurmayanlara mı gidiyor, kapsamı kim
   belirliyor, 30 dakikalık koruma tutuyor mu, eski linkle açılmış telefon sayılıyor mu.
   ═══════════════════════════════════════════════════════════════════════════ */
const assert = require('assert');
const { section, t, ta } = require('./harness');
const R = require('../reminder');

/* ── Sahte Firestore: yalnızca reminder.js'in kullandığı kadarı ─────────────── */
function fakeDb(seed) {
  const store = {};                      // col → id → data
  Object.keys(seed || {}).forEach(c => { store[c] = Object.assign({}, seed[c]); });
  const colOf = c => (store[c] = store[c] || {});
  const snap = (id, d) => ({ id, exists: d !== undefined, data: () => (d === undefined ? undefined : JSON.parse(JSON.stringify(d))) });
  function docRef(c, id) {
    return {
      _c: c, id,
      async get() { return snap(id, colOf(c)[id]); },
      async set(d, o) { colOf(c)[id] = (o && o.merge) ? Object.assign({}, colOf(c)[id] || {}, d) : Object.assign({}, d); },
      async delete() { delete colOf(c)[id]; },
    };
  }
  function query(c, filters) {
    return {
      where(f, op, v) { assert.strictEqual(op, '=='); return query(c, filters.concat([[f, v]])); },
      async get() {
        const docs = Object.keys(colOf(c))
          .filter(id => filters.every(([f, v]) => colOf(c)[id][f] === v))
          .map(id => snap(id, colOf(c)[id]));
        return { docs };
      },
    };
  }
  return {
    store,
    collection(c) { return Object.assign(query(c, []), { doc: id => docRef(c, id) }); },
    async runTransaction(fn) {
      const writes = [];
      const out = await fn({ get: r => r.get(), set: (r, d, o) => writes.push([r, d, o]) });
      for (const [r, d, o] of writes) await r.set(d, o);
      return out;
    },
  };
}

function fakeMessaging(plan) {
  const calls = [];
  return {
    calls,
    async sendEachForMulticast(msg) {
      calls.push(msg);
      return {
        responses: msg.tokens.map(tok => (plan && plan[tok])
          ? { success: false, error: { code: plan[tok], message: plan[tok] } }
          : { success: true, messageId: 'm' }),
      };
    },
  };
}

const NOW = Date.parse('2026-12-18T07:00:00Z');       // İstanbul'da 10:00
const TODAY = '2026-12-18';
const COACH = 'coach1', TEAM = 't1';
const staffAuth = { uid: 'staffUid', anonymous: true };
const dev = (tok, athleteId, over) => Object.assign({
  fcmToken: tok, athleteId, coachUid: COACH, teamId: TEAM, linkToken: 'L1', lang: 'tr', uid: 'u-' + tok,
}, over || {});

function world(over) {
  const o = over || {};
  return {
    staff_members: { staffUid: { coachUid: COACH, teamId: TEAM, staffId: 's1', token: 'S1' } },
    staff_links: { S1: { coachUid: COACH, teamId: TEAM, staffId: 's1' } },
    checkin_links: { L1: { coachUid: COACH, teamId: TEAM } },
    alert_roster: {
      [`${COACH}__${TEAM}`]: {
        appUrl: 'https://coach.example.com/index.html',
        athletes: [{ id: 'a1', name: 'Ali Kaya' }, { id: 'a2', name: 'Can Öz' }, { id: 'a3', name: 'Ece Er' }, { id: 'a4', name: 'Deniz Ak' }],
      },
    },
    wellness_alerts: { w1: { coachUid: COACH, teamId: TEAM, athleteId: 'a1', date: TODAY } },
    rpe_reports: {},
    checkins: { c1: { coachUid: COACH, teamId: TEAM, athleteId: 'a2', date: TODAY, kind: 'wellness' } },
    athlete_push: {
      'T2__a2': dev('T2', 'a2'),
      'T3__a3': dev('T3', 'a3'),
      'T3e__a3': dev('T3e', 'a3', { lang: 'en' }),
      'T1__a1': dev('T1', 'a1'),
    },
    ...o,
  };
}
const deps = (db, messaging, now) => ({ db, messaging: messaging || fakeMessaging(), now: () => (now || NOW) });

section('Form hatırlatması · saf kurallar');

t('İstanbul günü: UTC 22:30 → ertesi gün', () => {
  assert.strictEqual(R.istanbulDate(Date.parse('2026-12-17T22:30:00Z')), '2026-12-18');
  assert.strictEqual(R.istanbulDate(Date.parse('2026-12-17T20:30:00Z')), '2026-12-17');
});

t('gün: bugün ve ±1 gün geçer, daha eskisi ve bozuk biçim geçmez', () => {
  assert.ok(R.dateOk('2026-12-18', '2026-12-18'));
  assert.ok(R.dateOk('2026-12-17', '2026-12-18'));
  assert.ok(!R.dateOk('2026-12-16', '2026-12-18'));
  assert.ok(!R.dateOk('18.12.2026', '2026-12-18'));
  assert.ok(!R.dateOk('', '2026-12-18'));
});

t('metin: yalnızca ilk ad ve formun adı — skor, ağrı yok', () => {
  const w = R.reminderText('wellness', 'Ali Kaya', 'tr');
  assert.strictEqual(w.body, 'Ali, bugünkü wellness formunu doldurmayı unutma.');
  assert.ok(!/Kaya/.test(w.body));
  assert.ok(/RPE/.test(R.reminderText('srpe', 'Ali', 'tr').title));
  assert.ok(/post-training/.test(R.reminderText('srpe', 'Ali', 'en').body));
  assert.strictEqual(R.reminderText('wellness', '', 'tr').body, 'Bugünkü wellness formunu doldurmayı unutma.');
});

t('link: formun kendisi (checkin.html), uygulama klasöründen', () => {
  assert.strictEqual(R.formLink('https://x.com/app/index.html', 'L1', 'wellness'), 'https://x.com/app/checkin.html#k=L1&f=wellness');
  assert.strictEqual(R.formLink('https://x.com', 'L1', 'srpe'), 'https://x.com/checkin.html#k=L1&f=srpe');
  assert.strictEqual(R.formLink('', 'L1', 'srpe'), '');
});

t('doldurmayanlar: kadrodan, dolduranlar çıkarılarak, ada göre', () => {
  const m = R.missingAthletes([{ id: 'b', name: 'Zeki' }, { id: 'a', name: 'Ali' }, { id: 'c', name: 'Can' }, { id: 'd', name: ' ' }], new Set(['c']));
  assert.deepStrictEqual(m.map(x => x.id), ['a', 'b']);
});

t('30 dakika: 29. dakikada bekle, 30. dakikada gönder', () => {
  assert.strictEqual(R.cooldownLeft(null, NOW), 0);
  assert.strictEqual(R.cooldownLeft(NOW - 29 * 60000, NOW), 60000);
  assert.strictEqual(R.cooldownLeft(NOW - 30 * 60000, NOW), 0);
});

t('eski linkle açılmış telefon sayılmıyor (koç linkleri yeniledi)', () => {
  const live = R.liveDevices([dev('x', 'a1', { linkToken: 'OLD' }), dev('y', 'a1')], ['L1']);
  assert.deepStrictEqual(live.map(d => d.fcmToken), ['y']);
});

section('Form hatırlatması · gönderim');

ta('yalnızca doldurmayanların telefonuna gidiyor (bekleyen form da "doldurdu" sayılıyor)', async () => {
  const db = fakeDb(world()), fcm = fakeMessaging();
  const r = await R.sendReminder(deps(db, fcm), staffAuth, { kind: 'wellness', date: TODAY });
  assert.strictEqual(r.status, 'sent');
  // a1 kayıtlı (wellness_alerts), a2 bekleyen formda (checkins) → ikisi de dolduranlar.
  assert.deepStrictEqual(r.sent, ['Ece Er']);
  assert.deepStrictEqual(r.noDevice, ['Deniz Ak']);
  const tokens = [].concat(...fcm.calls.map(c => c.tokens)).sort();
  assert.deepStrictEqual(tokens, ['T3', 'T3e']);
  // Dil başına ayrı istek, metin sporcunun adıyla, link formun kendisi.
  assert.strictEqual(fcm.calls.length, 2);
  const tr = fcm.calls.find(c => c.tokens[0] === 'T3');
  assert.strictEqual(tr.webpush.notification.body, 'Ece, bugünkü wellness formunu doldurmayı unutma.');
  assert.strictEqual(tr.webpush.fcmOptions.link, 'https://coach.example.com/checkin.html#k=L1&f=wellness');
  assert.strictEqual(tr.webpush.notification.tag, `coachos-rem-wellness-${TODAY}`);
  assert.strictEqual(tr.webpush.headers.TTL, String(R.TTL_SECONDS));
});

ta('RPE: wellness dolduranlar RPE hatırlatmasını yine alıyor', async () => {
  const db = fakeDb(world({ rpe_reports: { r1: { coachUid: COACH, teamId: TEAM, athleteId: 'a3', date: TODAY } } }));
  const fcm = fakeMessaging();
  const r = await R.sendReminder(deps(db, fcm), staffAuth, { kind: 'srpe', date: TODAY });
  assert.deepStrictEqual(r.sent, ['Ali Kaya', 'Can Öz']);
  assert.ok(/antrenman sonrası/.test(fcm.calls[0].webpush.notification.body));
  assert.ok(/f=srpe$/.test(fcm.calls[0].webpush.fcmOptions.link));
});

ta('30 dakika içinde ikinci basış gönderim yapmıyor; sonra yapıyor', async () => {
  const db = fakeDb(world()), fcm = fakeMessaging();
  await R.sendReminder(deps(db, fcm, NOW), staffAuth, { kind: 'wellness', date: TODAY });
  const n = fcm.calls.length;
  const r2 = await R.sendReminder(deps(db, fcm, NOW + 10 * 60000), staffAuth, { kind: 'wellness', date: TODAY });
  assert.strictEqual(r2.status, 'cooldown');
  assert.strictEqual(r2.retryInMs, 20 * 60000);
  assert.strictEqual(fcm.calls.length, n);
  // Sayaç form başına: aynı anda RPE hatırlatması gidebilir.
  const r3 = await R.sendReminder(deps(db, fcm, NOW + 10 * 60000), staffAuth, { kind: 'srpe', date: TODAY });
  assert.strictEqual(r3.status, 'sent');
  const r4 = await R.sendReminder(deps(db, fcm, NOW + 31 * 60000), staffAuth, { kind: 'wellness', date: TODAY });
  assert.strictEqual(r4.status, 'sent');
});

ta('herkes doldurduysa gönderim yok, sayaç da başlamıyor', async () => {
  const w = world();
  w.wellness_alerts = {};
  ['a1', 'a2', 'a3', 'a4'].forEach(id => { w.wellness_alerts[id] = { coachUid: COACH, teamId: TEAM, athleteId: id, date: TODAY }; });
  const db = fakeDb(w), fcm = fakeMessaging();
  const r = await R.sendReminder(deps(db, fcm), staffAuth, { kind: 'wellness', date: TODAY });
  assert.strictEqual(r.status, 'none_missing');
  assert.strictEqual(fcm.calls.length, 0);
  assert.deepStrictEqual(db.store.checkin_reminders || {}, {});
});

ta('doldurmayanların hiçbirinin telefonu yoksa: no_devices, sayaç başlamıyor', async () => {
  const db = fakeDb(world({ athlete_push: {} })), fcm = fakeMessaging();
  const r = await R.sendReminder(deps(db, fcm), staffAuth, { kind: 'wellness', date: TODAY });
  assert.strictEqual(r.status, 'no_devices');
  assert.deepStrictEqual(r.noDevice, ['Deniz Ak', 'Ece Er']);
  assert.deepStrictEqual(db.store.checkin_reminders || {}, {});
});

ta('başka takımın ya da eski linkin telefonu çalmıyor', async () => {
  const w = world();
  w.athlete_push = {
    'X__a3': dev('X', 'a3', { teamId: 't2' }),
    'Y__a3': dev('Y', 'a3', { coachUid: 'other' }),
    'Z__a3': dev('Z', 'a3', { linkToken: 'OLD' }),
  };
  const db = fakeDb(w), fcm = fakeMessaging();
  const r = await R.sendReminder(deps(db, fcm), staffAuth, { kind: 'wellness', date: TODAY });
  assert.strictEqual(r.status, 'no_devices');
  assert.strictEqual(fcm.calls.length, 0);
});

ta('ölü telefon kaydı siliniyor, sporcu "gönderilemedi" listesinde', async () => {
  const w = world();
  w.athlete_push = { 'T4__a4': dev('T4', 'a4') };
  const db = fakeDb(w), fcm = fakeMessaging({ T4: 'messaging/registration-token-not-registered' });
  const r = await R.sendReminder(deps(db, fcm), staffAuth, { kind: 'wellness', date: TODAY });
  assert.deepStrictEqual(r.failed, ['Deniz Ak']);
  assert.ok(!db.store.athlete_push['T4__a4']);
});

section('Form hatırlatması · kapsam ve yetki');

ta('oturumsuz istek reddediliyor', async () => {
  await assert.rejects(R.sendReminder(deps(fakeDb(world())), null, { kind: 'wellness', date: TODAY }), e => e.code === 'unauthenticated');
});

ta('eşleşmemiş anonim oturum istediği takımı yazsa da reddediliyor', async () => {
  await assert.rejects(R.sendReminder(deps(fakeDb(world())), { uid: 'nobody', anonymous: true },
    { kind: 'wellness', date: TODAY, teamId: TEAM }), e => e.code === 'permission-denied');
});

ta('geçersiz kılınmış ekip linki reddediliyor', async () => {
  const db = fakeDb(world({ staff_links: {} }));
  await assert.rejects(R.sendReminder(deps(db), staffAuth, { kind: 'wellness', date: TODAY }), e => e.code === 'permission-denied');
});

ta('ekip üyesi istekte başka takım yazsa da kendi takımına gidiyor', async () => {
  const db = fakeDb(world()), fcm = fakeMessaging();
  const r = await R.sendReminder(deps(db, fcm), staffAuth, { kind: 'wellness', date: TODAY, teamId: 't9' });
  assert.deepStrictEqual(r.sent, ['Ece Er']);
});

ta('hesabın sahibi (koç) kendi takımı için gönderebiliyor', async () => {
  const db = fakeDb(world()), fcm = fakeMessaging();
  const r = await R.sendReminder(deps(db, fcm), { uid: COACH, anonymous: false }, { kind: 'wellness', date: TODAY, teamId: TEAM });
  assert.strictEqual(r.status, 'sent');
  assert.strictEqual(db.store.checkin_reminders[R.logId(COACH, TEAM, TODAY, 'wellness')].lastBy.kind, 'coach');
});

ta('geçmiş bir gün ve tanınmayan form reddediliyor', async () => {
  await assert.rejects(R.sendReminder(deps(fakeDb(world())), staffAuth, { kind: 'wellness', date: '2026-12-10' }), e => e.code === 'invalid-argument');
  await assert.rejects(R.sendReminder(deps(fakeDb(world())), staffAuth, { kind: 'lift', date: TODAY }), e => e.code === 'invalid-argument');
});

ta('kadro özeti yoksa failed-precondition', async () => {
  await assert.rejects(R.sendReminder(deps(fakeDb(world({ alert_roster: {} }))), staffAuth, { kind: 'wellness', date: TODAY }),
    e => e.code === 'failed-precondition');
});

section('Form hatırlatması · durum');

ta('durum: eşleşmiş telefonlar, doldurmayanlar ve bekleme süresi', async () => {
  const db = fakeDb(world());
  const s0 = await R.reminderStatus(deps(db), staffAuth, { kind: 'wellness', date: TODAY });
  assert.strictEqual(s0.total, 4);
  assert.deepStrictEqual(s0.paired.sort(), ['a1', 'a2', 'a3']);
  assert.deepStrictEqual(s0.missing, ['a4', 'a3']);     // Deniz, Ece (ada göre)
  assert.strictEqual(s0.lastSentAt, null);
  await R.sendReminder(deps(db), staffAuth, { kind: 'wellness', date: TODAY });
  const s1 = await R.reminderStatus(deps(db, null, NOW + 5 * 60000), staffAuth, { kind: 'wellness', date: TODAY });
  assert.strictEqual(s1.lastSentAt, NOW);
  assert.strictEqual(s1.lastSent, 1);
  assert.strictEqual(s1.retryInMs, 25 * 60000);
});
