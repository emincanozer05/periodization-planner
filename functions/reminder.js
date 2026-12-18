/* ═══════════════════════════════════════════════════════════════════════════
   FORM HATIRLATMASI — "Hatırlatma Bildirimi Gönder"

   Uyarı sayfasında (alerts.html) koç ya da ekip üyesi düğmeye basar; o gün formu
   (wellness ya da RPE) henüz doldurmamış sporcuların telefonuna "Bugünkü formunu
   doldurmayı unutma" bildirimi gider. Otomatik değil, bilerek: formun WhatsApp'tan
   ne zaman atıldığını sistem bilemiyor, dinlenme gününü ve izinli sporcuyu da koç
   biliyor. Ne zaman hatırlatılacağına koç karar veriyor.

   Kime gideceğine SUNUCU karar veriyor. Sayfadaki "doldurmayan" listesine güvenilmiyor;
   liste burada kayıtlardan yeniden kuruluyor — formu doldurmuş birine, ekrandaki liste
   bir an geride kaldı diye bildirim gitmesin, bir istemci de istediği sporcuyu
   çaldıramasın.

   Sporcunun telefonu: `athlete_push/<fcmToken>__<sporcuId>`. Sporcu formu gönderdikten
   sonra "Hatırlatmaları aç" deyip izin veriyor (checkin.html). Doküman adı sporcuyu da
   taşıyor: aynı telefonu kullanan iki kardeş iki ayrı kayıt. Kaydın hangi linkle
   açıldığı (`linkToken`) da duruyor: koç "Linkleri yenile" dediğinde eski linkle
   açılmış kayıtlar sayılmıyor — linki yanlış kişiye gitmiş bir takımda, o kişinin
   telefonu da hatırlatma almayı bırakıyor. Sporcunun kendi telefonu ise yeni linki
   açtığı an kaydını sessizce tazeliyor.

   Spam koruması: aynı takım + gün + form için 30 dakikada bir. Ekipten üç kişi aynı
   anda bassa da sporcunun telefonu bir kez çalıyor (sayaç bir işlem içinde alınıyor).

   Bildirimde sağlık bilgisi yok: yalnızca sporcunun adı ve hangi formun beklendiği.
   Kadroda reşit olmayan sporcular var; kilit ekranında skor ya da ağrı görünmemeli.

   Firebase'e bağlı değil: veritabanı ve FCM dışarıdan veriliyor (test/reminder.test.js).
   ═══════════════════════════════════════════════════════════════════════════ */
const { appDir, safe } = require('./ids');
const { sendAlert } = require('./push');

const COOLDOWN_MS = 30 * 60 * 1000;
const TTL_SECONDS = 12 * 60 * 60;          // akşama kalmış bir sabah hatırlatması gelmesin
const HISTORY_MAX = 10;

const COL = {
  devices: 'athlete_push',
  log: 'checkin_reminders',
  roster: 'alert_roster',
  links: 'checkin_links',
  checkins: 'checkins',
  staff: 'staff_members',
  staffLinks: 'staff_links',
};

/* Formun türü → onu dolduranların kaydı. `checkins` ise sunucunun henüz işlemediği
   (ya da hiç işleyemediği) gönderimler: sunucu bir an geride kalsa da formu dolduran
   sporcuya hatırlatma gitmesin. */
const KINDS = {
  wellness: { records: 'wellness_alerts', checkinKind: 'wellness' },
  srpe: { records: 'rpe_reports', checkinKind: 'srpe' },
};

function err(code, message) {
  const e = new Error(message || code);
  e.code = code;
  return e;
}

/* Türkiye'nin bugünü (YYYY-MM-DD). Form tarihi sporcunun telefonundan geliyor; sunucu
   yalnızca istenen günün "bugün"e yakın olduğunu doğruluyor. */
function istanbulDate(ms) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Istanbul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(ms));
}
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
/* İstenen gün bugünden en çok bir gün uzak mı. Geçmiş bir gün için hatırlatma
   anlamsız; bir günlük pay, saat dilimi farklı bir telefondan basılan düğme için. */
function dateOk(date, today) {
  if (!DAY_RE.test(String(date || '')) || !DAY_RE.test(String(today || ''))) return false;
  const a = Date.parse(date + 'T12:00:00Z'), b = Date.parse(today + 'T12:00:00Z');
  return !isNaN(a) && !isNaN(b) && Math.abs(a - b) <= 24 * 60 * 60 * 1000;
}

function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || '';
}

/* Bildirimin metni. Sporcunun ADI (yalnız ilk adı) duruyor: aynı telefonu kullanan
   kardeşler hangisinin formunun beklendiğini görsün. Başka hiçbir bilgi yok. */
function reminderText(kind, name, lang) {
  const n = firstName(name);
  if (lang === 'en') {
    return kind === 'wellness'
      ? { title: 'Wellness check-in', body: (n ? n + ', d' : 'D') + "on't forget to fill in today's wellness form." }
      : { title: 'Post-training form (RPE)', body: (n ? n + ', d' : 'D') + "on't forget to fill in today's post-training form." };
  }
  return kind === 'wellness'
    ? { title: 'Wellness formu', body: (n ? n + ', b' : 'B') + 'ugünkü wellness formunu doldurmayı unutma.' }
    : { title: 'Antrenman sonrası formu (RPE)', body: (n ? n + ', b' : 'B') + 'ugünkü antrenman sonrası formunu doldurmayı unutma.' };
}

/* Bildirime dokununca açılacak adres: formun KENDİSİ. wellness.html / rpe.html değil,
   doğrudan checkin.html — iPhone'da ana ekrana eklenen form checkin.html'in kapsamında
   kuruluyor ve kapsam dışı bir adres Safari'de açılırdı. */
function formLink(appUrl, linkToken, kind) {
  const base = appDir(appUrl);
  if (!base || !linkToken) return '';
  return `${base}/checkin.html#k=${encodeURIComponent(linkToken)}&f=${kind === 'wellness' ? 'wellness' : 'srpe'}`;
}

/* Takım kadrosundan, formu doldurmamış sporcular (ada göre sıralı). */
function missingAthletes(athletes, filled) {
  const done = filled instanceof Set ? filled : new Set(filled || []);
  const seen = new Set();
  const out = [];
  for (const a of (Array.isArray(athletes) ? athletes : [])) {
    const id = a && a.id ? String(a.id) : '';
    const name = String((a && a.name) || '').trim();
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    if (!done.has(id)) out.push({ id, name });
  }
  return out.sort((x, y) => x.name.localeCompare(y.name, 'tr'));
}

/* Bir sonraki hatırlatmaya kalan süre (ms); 0 → şimdi gönderilebilir. */
function cooldownLeft(lastMs, nowMs) {
  const last = Number(lastMs) || 0;
  if (!last) return 0;
  return Math.max(0, last + COOLDOWN_MS - nowMs);
}

/* Geçerli cihaz kayıtları: takımın, HÂLÂ GEÇERLİ bir linkiyle açılmış olanlar. */
function liveDevices(rows, validTokens) {
  const ok = validTokens instanceof Set ? validTokens : new Set(validTokens || []);
  return (Array.isArray(rows) ? rows : []).filter(r => r && r.fcmToken && r.athleteId && ok.has(r.linkToken));
}

const logId = (coachUid, teamId, date, kind) => `${safe(coachUid)}__${safe(teamId)}__${safe(date)}__${kind}`;

/* ── Kim basıyor, hangi takım ──────────────────────────────────────────────
   Kapsam isteğin İÇİNDEN değil, çağıranın kim olduğundan çıkıyor:
     • eşleşmiş ekip üyesi → eşleşme kaydının takımı; linki geçersiz kılınmışsa hiç yok,
     • hesabın sahibi (koç) → istekteki takım, kendi hesabının.
   Kimseyle eşleşmemiş anonim bir oturum hiçbir takıma ulaşamıyor. */
async function resolveScope(db, auth, input) {
  const uid = auth && auth.uid;
  if (!uid) throw err('unauthenticated', 'Oturum yok.');
  const sm = await db.collection(COL.staff).doc(uid).get();
  const m = sm.exists ? (sm.data() || {}) : null;
  if (m && m.coachUid && m.teamId && m.token) {
    const ls = await db.collection(COL.staffLinks).doc(String(m.token)).get();
    const l = ls.exists ? (ls.data() || {}) : null;
    if (!l || l.coachUid !== m.coachUid || l.teamId !== m.teamId || l.staffId !== m.staffId) {
      throw err('permission-denied', 'Bu bildirim linki geçersiz kılınmış.');
    }
    return { coachUid: m.coachUid, teamId: m.teamId, by: { kind: 'staff', staffId: m.staffId || null } };
  }
  const teamId = input && typeof input.teamId === 'string' ? input.teamId : '';
  if (teamId && !auth.anonymous) {
    return { coachUid: uid, teamId, by: { kind: 'coach', staffId: null } };
  }
  throw err('permission-denied', 'Bu takım için yetki yok.');
}

async function readRoster(db, scope) {
  const s = await db.collection(COL.roster).doc(`${safe(scope.coachUid)}__${safe(scope.teamId)}`).get();
  const d = s.exists ? (s.data() || {}) : null;
  if (!d || !Array.isArray(d.athletes)) throw err('failed-precondition', 'Takımın kadro özeti yok.');
  return d;
}

const byTeam = (db, col, scope) =>
  db.collection(col).where('coachUid', '==', scope.coachUid).where('teamId', '==', scope.teamId);

async function filledIds(db, scope, date, kind) {
  const k = KINDS[kind];
  const [rec, pend] = await Promise.all([
    byTeam(db, k.records, scope).where('date', '==', date).get(),
    byTeam(db, COL.checkins, scope).where('date', '==', date).get(),
  ]);
  const ids = new Set();
  rec.docs.forEach(d => { const x = d.data() || {}; if (x.athleteId) ids.add(String(x.athleteId)); });
  pend.docs.forEach(d => {
    const x = d.data() || {};
    if (x.kind === k.checkinKind && x.athleteId) ids.add(String(x.athleteId));
  });
  return ids;
}

async function devicesOf(db, scope) {
  const [dev, links] = await Promise.all([
    byTeam(db, COL.devices, scope).get(),
    byTeam(db, COL.links, scope).get(),
  ]);
  const tokens = links.docs.map(d => d.id);
  const rows = dev.docs.map(d => Object.assign({ docId: d.id }, d.data() || {}));
  return { devices: liveDevices(rows, tokens), linkToken: tokens[0] || '' };
}

function checkInput(input, now) {
  const kind = input && input.kind;
  if (!KINDS[kind]) throw err('invalid-argument', 'Form türü wellness ya da srpe olmalı.');
  const date = input && input.date;
  if (!dateOk(date, istanbulDate(now))) throw err('invalid-argument', 'Hatırlatma yalnızca bugünün formu için gönderilebilir.');
  return { kind, date };
}

/* ── Durum: kim doldurmadı, kimin telefonu eşleşmiş, son hatırlatma ne zaman ── */
async function reminderStatus(deps, auth, input) {
  const now = deps.now();
  const { kind, date } = checkInput(input, now);
  const scope = await resolveScope(deps.db, auth, input);
  const roster = await readRoster(deps.db, scope);
  const [filled, dv, logSnap] = await Promise.all([
    filledIds(deps.db, scope, date, kind),
    devicesOf(deps.db, scope),
    deps.db.collection(COL.log).doc(logId(scope.coachUid, scope.teamId, date, kind)).get(),
  ]);
  const withDevice = new Set(dv.devices.map(d => String(d.athleteId)));
  const athletes = missingAthletes(roster.athletes, []);
  const log = logSnap.exists ? (logSnap.data() || {}) : {};
  return {
    kind, date,
    total: athletes.length,
    paired: athletes.filter(a => withDevice.has(a.id)).map(a => a.id),
    missing: missingAthletes(roster.athletes, filled).map(a => a.id),
    lastSentAt: Number(log.lastSentAt) || null,
    lastSent: Number(log.lastSent) || 0,
    retryInMs: cooldownLeft(log.lastSentAt, now),
  };
}

/* ── Gönder ────────────────────────────────────────────────────────────────
   Dönen: { status, sent:[ad], noDevice:[ad], failed:[ad], retryInMs }
     status: 'sent' · 'none_missing' (herkes doldurmuş) · 'no_devices' (doldurmayanların
             hiçbirinin telefonu eşleşmemiş) · 'cooldown' (30 dk dolmadı) */
async function sendReminder(deps, auth, input) {
  const { db, messaging, log } = deps;
  const now = deps.now();
  const { kind, date } = checkInput(input, now);
  const scope = await resolveScope(db, auth, input);
  const roster = await readRoster(db, scope);
  const [filled, dv] = await Promise.all([filledIds(db, scope, date, kind), devicesOf(db, scope)]);
  const missing = missingAthletes(roster.athletes, filled);
  if (!missing.length) return { status: 'none_missing', sent: [], noDevice: [], failed: [], retryInMs: 0 };

  const byAthlete = new Map();
  for (const d of dv.devices) {
    const id = String(d.athleteId);
    if (!byAthlete.has(id)) byAthlete.set(id, []);
    if (!byAthlete.get(id).some(x => x.fcmToken === d.fcmToken)) byAthlete.get(id).push(d);
  }
  const targets = missing.filter(a => byAthlete.has(a.id));
  const noDevice = missing.filter(a => !byAthlete.has(a.id)).map(a => a.name);
  if (!targets.length) return { status: 'no_devices', sent: [], noDevice, failed: [], retryInMs: 0 };

  /* Sayaç bir işlem içinde: iki kişi aynı anda bassa yalnızca biri geçer. Sayaç
     gönderimden ÖNCE alınıyor; gönderim yarıda kalsa bile 30 dakika içinde ikinci bir
     tur gitmiyor — sporcunun telefonunun iki kez çalması, bir hatırlatmanın gecikmesinden
     kötü. */
  const ref = db.collection(COL.log).doc(logId(scope.coachUid, scope.teamId, date, kind));
  const wait = await db.runTransaction(async tx => {
    const s = await tx.get(ref);
    const cur = s.exists ? (s.data() || {}) : {};
    const left = cooldownLeft(cur.lastSentAt, now);
    if (left > 0) return left;
    tx.set(ref, {
      coachUid: scope.coachUid, teamId: scope.teamId, date, kind,
      lastSentAt: now, lastBy: scope.by, count: (Number(cur.count) || 0) + 1,
    }, { merge: true });
    return 0;
  });
  if (wait > 0) return { status: 'cooldown', sent: [], noDevice, failed: [], retryInMs: wait };

  const link = formLink(roster.appUrl, dv.linkToken, kind);
  const data = { coachosReminder: '1', kind, date, teamId: String(scope.teamId) };
  const tag = `coachos-rem-${kind}-${date}`;
  const sent = [], failed = [], dead = [];
  for (const a of targets) {
    const devs = byAthlete.get(a.id);
    const langs = new Map();
    devs.forEach(d => {
      const l = d.lang === 'en' ? 'en' : 'tr';
      if (!langs.has(l)) langs.set(l, []);
      langs.get(l).push(d);
    });
    let ok = false;
    for (const [lang, list] of langs) {
      const r = await sendAlert(messaging, list.map(d => d.fcmToken), reminderText(kind, a.name, lang), data, link,
        { tag, ttl: TTL_SECONDS });
      if (r.results.some(x => x.ok)) ok = true;
      r.dead.forEach(tok => list.filter(d => d.fcmToken === tok).forEach(d => dead.push(d.docId)));
    }
    (ok ? sent : failed).push(a.name);
  }

  /* Ölü kayıtlar: uygulamayı silmiş ya da izni kapatmış telefon her turda yeniden denenmesin. */
  if (dead.length) {
    await Promise.all(dead.map(id => db.collection(COL.devices).doc(id).delete().catch(() => {})));
  }
  /* Kimin aldığı kayda ADLA değil SAYIYLA giriyor: geçmişte isim listesi tutmanın bir
     karşılığı yok, sayfa güncel listeyi zaten kayıtlardan kuruyor. */
  try {
    const s = await ref.get();
    const hist = ((s.exists && (s.data() || {}).history) || []).slice(-(HISTORY_MAX - 1));
    hist.push({ at: now, by: scope.by, sent: sent.length, failed: failed.length, noDevice: noDevice.length });
    await ref.set({ lastSent: sent.length, history: hist }, { merge: true });
  } catch (e) { /* kayıt yazılamasa da bildirim gitti */ }
  if (log) {
    log('info', 'reminder: gönderildi', {
      teamId: scope.teamId, kind, date, by: scope.by.kind,
      sent: sent.length, failed: failed.length, noDevice: noDevice.length, dead: dead.length, linked: !!link,
    });
  }
  return { status: 'sent', sent, noDevice, failed, retryInMs: COOLDOWN_MS };
}

module.exports = {
  COOLDOWN_MS, TTL_SECONDS, KINDS, COL,
  istanbulDate, dateOk, firstName, reminderText, formLink, missingAthletes, cooldownLeft,
  liveDevices, logId, resolveScope, reminderStatus, sendReminder,
};
