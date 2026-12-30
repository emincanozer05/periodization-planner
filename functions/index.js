/* ═══════════════════════════════════════════════════════════════════════════
   Atletron — sunucu tarafı

   Sporcu bir check-in formu gönderip `checkins` koleksiyonuna doküman düştüğünde:

   RPE (antrenman sonrası) gönderiminde tek iş var: günün kaydını `rpe_reports`
   koleksiyonuna yazmak — ekip üyesinin telefon sayfası RPE sekmesini oradan okuyor.
   Bildirim gitmiyor.

   Wellness (sabah) gönderiminde:
     1) o gönderim için BİR kayıt oluşturmak — kriteri aşsın aşmasın, çünkü koçun
        ekranı "bugün kim doldurdu" sorusunu da cevaplamak zorunda,
     2) kayıt uyarı kriterini aşıyorsa (`flagged`), o sporcuyla ilgili ekip
        üyelerinin telefonlarına push bildirimi göndermek.

   Neden burada, istemcide değil: uyarının kime gideceği kararı ve gönderimin
   kendisi koçun tarayıcısına bırakılamaz. Koç uygulamayı kapatmışsa uyarı hiç
   çıkmaz; açık olsa bile bir istemcinin başka kullanıcıların cihazlarına bildirim
   göndermesi güvenlik açısından verilemeyecek bir yetki (Madde 16). Sunucu bu işi
   sporcu formu gönderir göndermez, kimseye bağlı olmadan yapıyor.

   Neden 1. nesil (firebase-functions/v1): 2. nesil Firestore tetikleyicisi
   Eventarc üzerinden kuruluyor ve kurulumu ağırlaştırıyor; 1. nesil aynı işi
   daha az parça ile yapıyor.

   Mevcut akışa dokunmuyor: form aynı dokümanı aynı şekilde yazıyor, koçun
   tarayıcısı aynı dokümanı aynı şekilde işleyip siliyor. Buraya eklenen tek şey
   dokümanın üstündeki `alert*` damgaları — ve uyarının kendisi AYRI bir
   koleksiyona yazılıyor, çünkü `checkins` dokümanı işlendikten ~10 dakika sonra
   koçun tarayıcısı tarafından siliniyor; uyarının ondan uzun yaşaması gerekiyor.
   ═══════════════════════════════════════════════════════════════════════════ */

const functions = require('firebase-functions/v1');
const admin = require('firebase-admin');
const { shouldAlert, buildNotification, buildAlertRecord } = require('./wellness-alert');
const { tokensFor, groupForSend, eligibleStaff } = require('./recipients');
const { sendAlert } = require('./push');
const { buildRpeRecord } = require('./rpe-report');
const { rosterDocId, alertDocId, rpeDocId, staffAlertLink } = require('./ids');
const { claimForAlert } = require('./claim');
const { pickPending, pickImport, pushStillUseful, isNewer, SWEEP_LIMIT } = require('./pending');
const importLogs = require('./import/logs');

admin.initializeApp();

/* Function'ın çalışacağı bölge. Bu projenin Firestore'u eur3'te (Avrupa) duruyor,
   function ise us-central1'de: deploy her seferinde bunu uyarı olarak söylüyor ama
   tetikleme sahada sorunsuz çalışıyor, aradaki fark bir turluk ağ gecikmesi.
   Veritabanının yanına taşımak isteyen FUNCTION_REGION'ı europe-west1 yapar — ama
   bu YENİ bir function yaratır, eskisinin us-central1'den elle silinmesi gerekir.
   O yüzden varsayılan, halihazırda kurulu olan yer. */
const REGION = process.env.FUNCTION_REGION || 'us-central1';

const ROSTER_COL = 'alert_roster';       // takım başına: ad + ekip kadrosu + uygulama adresi
const TOKENS_COL = 'push_tokens';        // eşleştirilmiş cihazlar
const ALERTS_COL = 'wellness_alerts';    // uyarı kayıtları
const RPE_COL = 'rpe_reports';           // antrenman sonrası RPE kayıtları (telefonun RPE sekmesi)
const CHECKINS_COL = 'checkins';         // sporcu gönderimleri (formun yazdığı yer)
const STAFF_MEMBERS_COL = 'staff_members'; // ekip üyesinin eşleşme kaydı (anonim oturum → takım)

const db = () => admin.firestore();
const now = () => admin.firestore.FieldValue.serverTimestamp();

/* ── Tetikleyici ─────────────────────────────────────────────────────────── */
exports.wellnessAlert = functions
  .region(REGION)
  .runWith({
    timeoutSeconds: 120,
    memory: '256MB',
    // Platform aynı olayı ikinci kez getirirse aşağıdaki "sahiplenme" işlemi ikinci
    // gönderimi engelliyor; ayrıca otomatik yeniden denemeyi de açmıyoruz.
    failurePolicy: false,
  })
  .firestore.document('checkins/{checkinId}')
  .onCreate((snap, context) => processCheckin(snap.ref, snap.data() || {}, context.params.checkinId, 'trigger'));

/* ── İkinci kapı: HTTPS ile işletme ──────────────────────────────────────────
   Tetikleyici TEK yol olduğu sürece, olay teslim edilmediği her an gönderimler
   sessizce `checkins` içinde bekliyordu. Sahada tam olarak bu oldu: function 8 Ekim
   akşamı GitHub dışından yeniden deploy edildi ve o andan sonra Firestore
   tetikleyicisi bir kez bile çalışmadı. Ertesi sabah 10 sporcunun formu yazılmıştı,
   hiçbiri işlenmemişti; telefon sayfası "0/17" diyordu, hiçbir yerde hata yoktu.

   Bu kapı aynı işi tetikleyiciden BAĞIMSIZ yapıyor (Firestore olayı değil, düz bir
   HTTPS isteği) ve üç yerden çağrılıyor:
     • sporcunun formu, gönderimi yazar yazmaz kendi kaydı için ({id}),
     • ekip üyesinin uyarı sayfası, açılınca kendi takımının bekleyenleri için,
     • koçun uygulaması, gelen kutusunda işlenmemiş gönderim görünce.
   Tetikleyici çalışıyorsa bu kapı boşa döner: sahiplenme damgası ve `rpeRecordedAt`
   ikinci işlemeyi engelliyor, ikinci bildirim gitmiyor. */
exports.processCheckins = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 120, memory: '256MB' })
  .https.onCall(async (data, context) => {
    const uid = context.auth && context.auth.uid;
    if (!uid) throw new functions.https.HttpsError('unauthenticated', 'Oturum yok.');
    const id = data && typeof data.id === 'string' ? data.id : '';
    let snaps = [];
    if (id) {
      // Tek gönderim: formun kendi yazdığı doküman. Ad tahmin edilemez (add() kimliği).
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw new functions.https.HttpsError('invalid-argument', 'Geçersiz kimlik.');
      const s = await db().collection(CHECKINS_COL).doc(id).get();
      if (s.exists) snaps = [s];
    } else {
      /* Kapsam çağıranın kim olduğundan çıkıyor, istekten DEĞİL: eşleşmiş ekip üyesi
         yalnızca kendi takımını, hesabın sahibi kendi hesabını süpürebiliyor. Kimseyle
         eşleşmemiş bir oturum coachUid == kendi kimliği sorgusuyla boş döner. */
      const sm = await db().collection(STAFF_MEMBERS_COL).doc(uid).get();
      const m = sm.exists ? (sm.data() || {}) : null;
      let q = db().collection(CHECKINS_COL);
      q = (m && m.coachUid && m.teamId)
        ? q.where('coachUid', '==', m.coachUid).where('teamId', '==', m.teamId)
        : q.where('coachUid', '==', uid);
      snaps = (await q.limit(SWEEP_LIMIT).get()).docs;
    }
    const pending = pickPending(snaps.map(s => ({ id: s.id, ref: s.ref, data: s.data() || {} })), Date.now());
    for (const p of pending) {
      try { await processCheckin(p.ref, p.data, p.id, id ? 'kick' : 'sweep'); }
      catch (err) { functions.logger.error('checkin: işlenemedi', { checkinId: p.id, error: String(err) }); }
    }
    /* İçe aktarım (S5): uyarısı işlenmiş ama sporcunun kaydına henüz yazılmamış gönderimler. Hesabın sahibi süpürünce
       eski linklerin lift günlükleri de (tetikleyicisi kaçırmışsa). */
    let imported = 0;
    if (await importOn()) {
      const done = new Set(pending.map(p => p.id));
      const rows = snaps.map(s => ({ id: s.id, ref: s.ref, data: s.data() || {} })).filter(r => !done.has(r.id));
      if (!id) {
        const sm = await db().collection(STAFF_MEMBERS_COL).doc(uid).get();
        if (!sm.exists) {
          const ls = await db().collection(LIFT_LOGS_COL).where('coachUid', '==', uid).limit(SWEEP_LIMIT).get();
          ls.docs.forEach(s => rows.push({ id: s.id, ref: s.ref, data: s.data() || {}, lift: true }));
        }
      }
      for (const r of pickImport(rows, Date.now())) {
        const x = await importInto(r.ref, r.lift ? 'lift' : 'checkin', r.id, r.data, id ? 'kick' : 'sweep');
        if (x && x.status === 'written') imported++;
      }
    }
    if (pending.length) {
      functions.logger.warn('checkin: tetikleyicinin işlemediği gönderimler HTTPS ile işlendi', {
        processed: pending.length, checked: snaps.length, via: id ? 'kick' : 'sweep',
      });
    }
    return { checked: snaps.length, processed: pending.length, imported };
  });

/* ── Form hatırlatması: "Hatırlatma Bildirimi Gönder" ──────────────────────────
   Uyarı sayfasındaki düğme. İki iş: { action:'status' } günün durumunu (kim doldurmadı,
   kimin telefonu eşleşmiş, son hatırlatma) döndürür; { action:'send' } doldurmayanların
   telefonuna hatırlatma gönderir. Kapsam çağıranın eşleşme kaydından çıkar; kime
   gideceğine sunucu karar verir. Mantık: reminder.js (test: test/reminder.test.js). */
const reminder = require('./reminder');
exports.checkinReminder = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 60, memory: '256MB' })
  .https.onCall(async (data, context) => {
    const a = context.auth;
    const auth = a ? {
      uid: a.uid,
      anonymous: ((a.token && a.token.firebase && a.token.firebase.sign_in_provider) || '') === 'anonymous',
    } : null;
    const input = (data && typeof data === 'object') ? data : {};
    const deps = {
      db: db(),
      messaging: admin.messaging(),
      now: () => Date.now(),
      log: (level, event, fields) => (functions.logger[level] || functions.logger.info)(event, fields || {}),
    };
    try {
      return input.action === 'send'
        ? await reminder.sendReminder(deps, auth, input)
        : await reminder.reminderStatus(deps, auth, input);
    } catch (err) {
      const code = err && err.code;
      if (['unauthenticated', 'permission-denied', 'invalid-argument', 'failed-precondition'].indexOf(code) >= 0) {
        throw new functions.https.HttpsError(code, String(err.message || code));
      }
      functions.logger.error('reminder: işlenemedi', { error: String((err && err.message) || err).slice(0, 300) });
      throw new functions.https.HttpsError('internal', 'Hatırlatma gönderilemedi.');
    }
  });

/* ── Sunucu tarafı içe aktarım (senkron analizi S5) ──────────────────────────
   Gönderim, yeni yapıya taşınmış hesapta doğrudan sporcunun ay kovasına yazılır (import/logs.js): uygulama
   kapalıyken de, tek kez, kulübün yöneticileri de görür. Uyarı akışından BAĞIMSIZ: düşerse uyarı yine çalışır;
   uygulamanın gelen kutusu (bayrak açılmadıkça) işlemeye devam eder. Açılış: config/sync.flags.srvImport. */
const LIFT_LOGS_COL = 'lift_logs';
let importCfg = { at: 0, on: false };
async function importOn() {
  if (Date.now() - importCfg.at < 60 * 1000) return importCfg.on;
  let on = false;
  try { const s = await db().doc('config/sync').get(); on = importLogs.srvImportOn(s.exists ? s.data() : null); }
  catch (err) { functions.logger.warn('import: config/sync okunamadı, kapalı sayıldı', { error: String(err).slice(0, 200) }); }
  importCfg = { at: Date.now(), on };
  return on;
}
async function importInto(ref, kind, id, sub, via) {
  if (!(await importOn())) return null;
  try {
    const r = await importLogs.importSubmission({ db: db(), FieldValue: admin.firestore.FieldValue, FieldPath: admin.firestore.FieldPath }, kind, id, sub);
    // Eski düzendeki hesap damgalanmaz: taşınınca sonraki süpürmede işlenebilir.
    if (r.status === 'written' || r.status === 'same') await ref.update({ importedAt: now() }).catch(() => {});
    else if (r.reason !== 'legacy') await ref.update({ importSkip: r.reason }).catch(() => {});
    functions.logger.info('import: ' + r.status, { kind, id, via, reason: r.reason || null });
    return r;
  } catch (err) {
    functions.logger.error('import: işlenemedi', { kind, id, via, error: String((err && err.message) || err).slice(0, 300) });
    return null;
  }
}

/* ── Tek bir gönderimin işlenmesi — tetikleyici ve HTTPS kapısı aynı yolu kullanıyor ── */
async function processCheckin(ref, sub, checkinId, via) {
    await importInto(ref, 'checkin', checkinId, sub, via);
    if (sub.kind === 'srpe') return recordRpe(ref, sub, checkinId);
    if (sub.kind !== 'wellness') return null;
    if (!sub.coachUid || !sub.teamId || !sub.athleteId) {
      functions.logger.warn('wellness: eksik kimlik alanları, uyarı atlandı', { checkinId });
      return null;
    }

    /* ── Kriter: KAYDI DEĞİL, BİLDİRİMİ belirliyor ────────────────────────
       Burada eskiden kriteri karşılamayan gönderim hemen dönüyordu: ne kayıt
       yazılıyordu ne de bir iz kalıyordu. Sahadaki karşılığı şuydu — 17 sporcunun
       formu doldurduğu bir sabah koç ekranda 6 kişi görüyor, kalan 11'in forma hiç
       dokunup dokunmadığını hiçbir yerden bilemiyordu. Eksik kayıt "bildirim
       gelmedi" gibi okunuyordu, oysa gönderim gelmişti.

       Artık HER wellness gönderimi kaydediliyor; `flagged` alanı kriteri taşıyor.
       PUSH yalnızca flagged gönderimler için gidiyor: ekran günün tamamını
       gösteriyor, telefon yalnızca ilgilenilmesi gerekeni çalıyor. */
    const crit = shouldAlert(sub.payload || {});
    /* Geç işlenen gönderim (tetikleyici kaçırdı, HTTPS kapısı saatler sonra yakaladı)
       kaydediliyor ama telefonu ÇALDIRMIYOR: dünün sabahının uyarısı bugün öğlen
       gelirse gürültüdür. Ekranda kaydı ve ölçümleri yine duruyor. */
    const late = crit && !pushStillUseful(sub, Date.now());
    const flagged = crit && !late;

    /* ── Çift gönderim koruması (Madde 13, Test 14) ───────────────────────
       Gönderimden ÖNCE dokümanı bir işlem (transaction) içinde sahipleniyoruz.
       Aynı olay ikinci kez işlenirse damga zaten duruyor olacağı için ikinci
       çalışma hiç bildirim atmadan çıkar. Damgayı gönderimden sonra atmak, iki
       çalışmanın aynı anda gönderim yapmasına kapı bırakırdı.

       Damga artık kriteri karşılamayan gönderimlere de basılıyor: onlar da bir
       doküman yazıyor ve o yazımın da tek olması gerekiyor. */
    const claimed = await claimForAlert(db(), ref, now);
    if (!claimed) {
      functions.logger.info('wellness: bu gönderim zaten işlenmiş, ikinci bildirim yok', { checkinId, via });
      return null;
    }

    /* ── Takım kadrosu ────────────────────────────────────────────────────
       Takım adı ve ekip listesi buradan geliyor. Doküman yoksa (koç henüz bu
       sürümü açmamış) uyarı yine de KAYDEDİLİYOR — sadece alıcısı kalmıyor.
       Uyarının kaybolmaması, bildirimin gitmesinden önce gelir. */
    let roster = {};
    let rosterFound = false;
    try {
      const rs = await db().collection(ROSTER_COL).doc(rosterDocId(sub.coachUid, sub.teamId)).get();
      if (rs.exists) { roster = rs.data() || {}; rosterFound = true; }
    } catch (err) {
      functions.logger.error('wellness: kadro okunamadı', { checkinId, error: String(err) });
    }
    const staff = Array.isArray(roster.staff) ? roster.staff : [];
    /* Kadro dokümanı yoksa uyarı yine çıkıyor ama ekipten kimse bildirilemiyor ve
       bildirimin linki de kurulamıyor. Bu, bildirimin gelmemesinin sahada en sık
       görülen sebebiydi ve hiçbir yerde YAZMIYORDU: koç ekranda "0/0" görüyor,
       nedenini göremiyordu. Artık sebep uyarı kaydına giriyor (Madde 20). */
    if (!rosterFound) {
      functions.logger.warn('wellness: takımın kadro dokümanı yok — ekip bildirilemez', {
        checkinId, teamId: sub.teamId, rosterDoc: rosterDocId(sub.coachUid, sub.teamId),
      });
    }

    /* ── Uyarı kaydı — bildirimden ÖNCE (Madde 14) ────────────────────────
       Push patlasa bile uyarı ekranda duruyor. Sıra tersine olsaydı, bildirim
       gönderilemeyen bir sabahın uyarısı hiçbir yerde kalmazdı. */
    const alertId = alertDocId(sub.coachUid, sub.athleteId, sub.date);
    const alertRef = db().collection(ALERTS_COL).doc(alertId);
    const record = buildAlertRecord(sub, roster.teamName);

    /* Geç işlenen ESKİ bir gönderim, aynı sporcunun aynı günkü daha YENİ kaydının
       üstüne yazmasın (sporcunun düzeltmesi kazanır — koçun gelen kutusundaki kural). */
    try {
      const cur = await alertRef.get();
      if (cur.exists && isNewer((cur.data() || {}).submittedAt, sub.at)) {
        await ref.update({ alertSent: true, alertSentAt: now() }).catch(() => {});
        functions.logger.info('wellness: daha yeni kayıt var, eski gönderim yalnızca damgalandı', { checkinId, alertId, via });
        return null;
      }
    } catch (err) { /* okunamadıysa eskisi gibi yaz */ }

    const base = Object.assign({}, record, {
      coachUid: sub.coachUid,
      checkinId,
      submittedAt: sub.at || null,
      createdAt: now(),
      // Kriteri karşılamayan gönderimde gönderilecek bir bildirim yok; durum bunu
      // 'failed' ile karıştırılmayacak biçimde söylüyor. Geç işlenen uyarıda bildirim
      // bilerek gönderilmedi: 'late'.
      notificationStatus: flagged ? 'pending' : (late ? 'late' : 'not_flagged'),
      /* Aynı sporcunun aynı günkü İKİNCİ gönderimi bu dokümanın üstüne yazıyor
         (ad sporcu+tarihten türüyor). Sabah kriteri aşan bir gönderim yapıp
         öğleden sonra düzelten sporcunun kaydında, artık gönderilmeyen bir
         bildirimin alıcı listesi kalmasın: kriter düştüyse liste de düşüyor. */
      ...(flagged ? {} : { recipients: [], unreachable: [] }),
      // "Bildirim neden gelmedi" sorusunun uygulamadan okunabilir cevabı (Madde 21).
      rosterPublished: rosterFound,
      v: 1,
    });
    try {
      await alertRef.set(base, { merge: true });
    } catch (err) {
      functions.logger.error('wellness: uyarı kaydı yazılamadı', { checkinId, alertId, error: String(err) });
      // Kayıt yazılamasa da bildirim denenmeye devam ediyor: koçun sabah haberi
      // olması, kaydın arşivlenmesinden daha acil.
    }

    /* Kriteri karşılamayan gönderim burada bitiyor: kaydı yazıldı, ekranda görünecek,
       ama kimsenin telefonu çalmayacak. Cihaz listesi bile okunmuyor — okunacak bir
       sebep yok ve her sabah 17 gereksiz sorgu demek olurdu. */
    if (!flagged) {
      await ref.update({ alertSent: true, alertSentAt: now() }).catch(() => {});
      functions.logger.info(late
        ? 'wellness: uyarı geç işlendi — kaydedildi, bildirim gönderilmedi'
        : 'wellness: gönderim kaydedildi, kriter karşılanmadı — bildirim yok', {
        checkinId, alertId, athleteId: sub.athleteId, date: sub.date, via,
      });
      return null;
    }

    /* ── Alıcılar ─────────────────────────────────────────────────────────
       Hesabın tüm cihazları tek sorguda geliyor, kapsam kararı recipients.js'te
       veriliyor. Takım sayısı da ekip sayısı da küçük; sorguyu bölmek yerine
       filtrelemek hem daha az okuma hem daha az kod. */
    let tokenRows = [];
    try {
      const ts = await db().collection(TOKENS_COL).where('coachUid', '==', sub.coachUid).get();
      tokenRows = ts.docs.map(d => Object.assign({ token: d.id }, d.data()));
    } catch (err) {
      functions.logger.error('wellness: cihaz listesi okunamadı', { checkinId, error: String(err) });
    }
    const targets = tokensFor(tokenRows, {
      coachUid: sub.coachUid,
      teamId: sub.teamId,
      athleteId: sub.athleteId,
      staff,
    });

    /* Kapsamda olup CİHAZI OLMAYAN ekip üyeleri. Uyarının kime GİTMEDİĞİ, kime
       gittiği kadar önemli: "bildirim almadım" diyen kişinin telefonunu hiç
       eşleştirmemiş olması sahada en sık görülen sebep, ve koç bunu bugüne kadar
       hiçbir ekrandan göremiyordu (Madde 21). Bu liste zaten elimizdeki iki
       veriden çıkıyor — fazladan tek bir okuma yapmıyor. */
    const withDevice = new Set(targets.filter(t => t.staffId).map(t => t.staffId));
    const unreachable = eligibleStaff(staff, sub.athleteId)
      .filter(m => !withDevice.has(m.id))
      .map(m => ({
        staffId: m.id,
        name: ((m && m.name) || '').trim(),
        role: m.role || '',
        reason: 'no_device',
      }));

    if (!targets.length) {
      functions.logger.info('wellness: uyarı kaydedildi ama bildirilecek cihaz yok', {
        checkinId, alertId, athleteId: sub.athleteId,
        rosterPublished: rosterFound, eligible: unreachable.length,
      });
      await alertRef.set({
        recipients: [], unreachable, notificationStatus: 'no_recipients',
      }, { merge: true }).catch(() => {});
      await ref.update({ alertSent: true, alertSentAt: now() }).catch(() => {});
      return null;
    }

    /* ── Gönderim ─────────────────────────────────────────────────────────
       Bildirim metni kişinin diline göre kuruluyor; aynı dili paylaşan cihazlar
       tek istekte gidiyor. Tıklama adresi artık herkeste aynı. */
    const appUrl = roster.appUrl || process.env.APP_ORIGIN;
    /* TEK adres, herkes için: uyarı sayfası. Koçun bildirimi eskiden kendi
       uygulamasına, sporcunun Wellness ekranına açılıyordu; telefonda başka bir
       Atletron sayfası (çoğu zaman check-in formu) açıkken o tıklama oraya
       düşebiliyordu. Uyarı sayfası hem herkeste aynı yere gidiyor hem de uyarıların
       tamamını, en ağırı üstte gösteriyor. */
    const link = staffAlertLink(appUrl);
    /* Linksiz bildirim GÖNDERİLİYOR ama tıklanınca hiçbir yere gitmiyor. Sebebi
       neredeyse her zaman kadro dokümanının hiç yayımlanmamış olması; o yüzden
       burada sessiz kalmıyor. */
    if (!link) {
      functions.logger.warn('wellness: uygulama adresi bilinmiyor — bildirim linksiz gidiyor', {
        checkinId, alertId, rosterPublished: rosterFound,
      });
    }
    const data = {
      alertId,
      athleteId: String(sub.athleteId),
      teamId: String(sub.teamId),
      date: String(sub.date || ''),
    };

    const byToken = new Map(targets.map(t => [t.token, t]));
    const results = [];
    const dead = [];
    for (const [, group] of groupForSend(targets)) {
      const text = buildNotification(sub, roster.teamName, group.lang);
      const r = await sendAlert(admin.messaging(), group.tokens.map(t => t.token), text, data, link);
      results.push(...r.results);
      dead.push(...r.dead);
    }

    /* Ölü token'ları temizle: silinmiş uygulama, kapatılmış bildirim ya da dönmüş
       token her sabah yeniden denenip her sabah yeniden hata üretmesin. */
    if (dead.length) {
      const batch = db().batch();
      dead.forEach(t => batch.delete(db().collection(TOKENS_COL).doc(t)));
      await batch.commit().catch(err =>
        functions.logger.warn('wellness: ölü token temizliği başarısız', { error: String(err) }));
    }

    /* Kimin aldığı, kimin alamadığı (Madde 11 ve 15). Token'ın kendisi kayda
       YAZILMIYOR — bir cihaz adresi, uyarı geçmişinde durmasına gerek olmayan
       bir sırdır; kim olduğu staffId ve isimle zaten belli. */
    const okCount = results.filter(r => r.ok).length;
    const recipients = results.map(r => {
      const t = byToken.get(r.token) || {};
      return {
        staffId: t.staffId || null,
        name: t.name || '',
        role: t.role || (t.kind === 'coach' ? 'coach' : ''),
        kind: t.kind || 'staff',
        // Hangi cihaz: "telefonuma gelmiyor ama bilgisayarda geliyor" ayrımı
        // ancak bu alan kayıtta durursa yapılabiliyor (Madde 21).
        platform: t.platform || '',
        status: r.ok ? 'sent' : 'failed',
        error: r.ok ? null : String(r.error || ''),
      };
    });
    const status = okCount === 0 ? 'failed' : (okCount === results.length ? 'sent' : 'partial');

    await alertRef.set({
      recipients,
      unreachable,
      notificationStatus: status,
      notifiedAt: now(),
    }, { merge: true }).catch(err =>
      functions.logger.error('wellness: uyarı durumu yazılamadı', { alertId, error: String(err) }));

    /* Check-in kaydına ASLA dokunulmuyor, silinmiyor — sadece damga (Madde 14).
       Gönderim başarısız olsa bile sahiplenme damgası duruyor, aynı olay tekrar
       gelse ikinci bildirim atılmıyor. */
    await ref.update({ alertSent: true, alertSentAt: now() }).catch(() => {});

    /* Boru hattının son satırı (Madde 20). Skor, ağrı bölgesi ve isim BURAYA
       GİRMİYOR — bir uyarının neden ulaşmadığını anlamak için gerekmiyorlar ve
       sporcunun sağlık verisi log arşivinde yaşamamalı. Kalanı teşhis için yeterli:
       kaç cihaza gitti, kaç tanesi hangi hatayla döndü, linkli mi gitti. */
    functions.logger.info('wellness: uyarı gönderildi', {
      checkinId, alertId, athleteId: sub.athleteId, date: sub.date,
      sent: okCount, failed: results.length - okCount, dead: dead.length,
      unreachableStaff: unreachable.length,
      linked: !!link,
      errors: Array.from(new Set(results.filter(r => !r.ok).map(r => String(r.error || '')))),
      via,
    });
    return null;
}

/* ── RPE kaydı ───────────────────────────────────────────────────────────────
   Antrenman sonrası gönderimin telefondaki karşılığı. Sahiplenme damgası yok:
   kaydın adı sporcu + tarihten türüyor ve yazım tüm dokümanı değiştiriyor, yani
   aynı olay ikinci kez gelse de sonuç aynı — gönderilecek bir bildirim olmadığı
   için "iki kez gitti" diye bir risk de yok. Aynı sporcunun aynı günkü ikinci
   gönderimi, koçun günlüğünde olduğu gibi öncekinin üstüne yazıyor.

   Takım adı kadro özetinden geliyor; okunamazsa kayıt adsız yazılıyor, çünkü
   sayfa zaten tek bir takımı gösteriyor ve adı başlığında taşıyor. */
async function recordRpe(ref, sub, checkinId) {
  if (!sub.coachUid || !sub.teamId || !sub.athleteId) {
    functions.logger.warn('rpe: eksik kimlik alanları, kayıt atlandı', { checkinId });
    return null;
  }
  const id = rpeDocId(sub.coachUid, sub.athleteId, sub.date);
  const rpeRef = db().collection(RPE_COL).doc(id);
  /* `rpeRecordedAt`: HTTPS kapısının "bu gönderim işlendi mi" sorusunun cevabı, koçun
     gelen kutusunun da "silebilir miyim" sorusunun. */
  const stamp = () => ref.update({ rpeRecordedAt: now() }).catch(() => {});
  try {
    const cur = await rpeRef.get();
    if (cur.exists && isNewer((cur.data() || {}).submittedAt, sub.at)) {
      await stamp();
      return null;
    }
  } catch (err) { /* okunamadıysa eskisi gibi yaz */ }
  let teamName = '';
  try {
    const rs = await db().collection(ROSTER_COL).doc(rosterDocId(sub.coachUid, sub.teamId)).get();
    if (rs.exists) teamName = (rs.data() || {}).teamName || '';
  } catch (err) {
    functions.logger.warn('rpe: kadro okunamadı, kayıt takım adısız yazılıyor', { checkinId, error: String(err) });
  }
  const record = Object.assign(buildRpeRecord(sub, teamName), {
    coachUid: sub.coachUid,
    checkinId,
    submittedAt: sub.at || null,
    createdAt: now(),
    v: 1,
  });
  try {
    await rpeRef.set(record);
    await stamp();
    functions.logger.info('rpe: kayıt yazıldı', { checkinId, rpeId: id, sessions: record.sessions.length });
  } catch (err) {
    functions.logger.error('rpe: kayıt yazılamadı', { checkinId, rpeId: id, error: String(err) });
  }
  return null;
}

/* ═══════════════════════════════════════════════════════════════════════════
   YAPAY ZEKÂ — program üretim işi ve Gemini proxy'si

   Gemini API anahtarı yalnızca burada, Secret Manager'dan gelir:
       firebase functions:secrets:set GEMINI_API_KEY
   Tarayıcıda, depoda, localStorage'da ya da senkronlanan veride durmaz.
   Ayrıntı: functions/ai/*.js ve AI_RELIABILITY.md.
   ═══════════════════════════════════════════════════════════════════════════ */
const aiJob = require('./ai/job');
const aiProxy = require('./ai/proxy');
const gemini = require('./ai/gemini');
const AI_SECRET = 'GEMINI_API_KEY';
const billing = require('./billing/entitlement');
/* Abonelik kapısı: config/billing.enforced kapalıyken her zaman true. */
const aiHasAccess = uid => billing.hasFullAccess({ db: db(), ws: uid, now: () => Date.now() });

/* Yapılandırılmış log satırı. Anahtar ve sporcunun sağlık verisi buraya girmez;
   iş kimliği, sporcu/seans kimliği, model, deneme, hata türü, HTTP durumu,
   geçen süre, fallback ve doğrulama sonucu girer (Madde 20). */
const aiLog = (level, event, fields) => {
  const fn = functions.logger[level] || functions.logger.info;
  fn('ai: ' + event, Object.assign({ event }, fields || {}));
};

exports.aiGenerationJob = functions
  .region(REGION)
  .runWith({
    secrets: [AI_SECRET],
    // İşin kendisi 120 sn'de biter; kalan pay kilit bırakma ve son yazım için.
    timeoutSeconds: 180,
    memory: '512MB',
    // Otomatik yeniden deneme YOK: aynı iş ikinci kez çalışırsa sahiplenme onu
    // zaten durduruyor, ama platformun kendi retry'ı 6 çağrılık bütçeyi aşmanın
    // ikinci bir yolu olurdu.
    failurePolicy: false,
  })
  .firestore.document(aiJob.COL_JOBS + '/{jobId}')
  .onCreate(async snap => {
    await aiJob.processJob({
      db: db(),
      ref: snap.ref,
      gemini,
      apiKey: process.env[AI_SECRET] || '',
      log: aiLog,
      hasAccess: aiHasAccess,
    });
    return null;
  });

// Both endpoints use the same subscription and per-user quota. Keep the
// original URL for old clients and run chat near the eur3 database on Gen 1.
async function handleGemini(data, context) {
  try {
    return await aiProxy.handle(data, context.auth, {
      db: db(), gemini, apiKey: process.env[AI_SECRET] || '', log: aiLog, hasAccess: aiHasAccess,
    });
  } catch (e) {
    if (e instanceof aiProxy.ProxyError) {
      throw new functions.https.HttpsError(e.httpsCode, e.message, { code: e.code });
    }
    aiLog('error', 'ai_proxy_internal', { error: String((e && e.message) || e).slice(0, 300) });
    throw new functions.https.HttpsError('internal', aiProxy.USER_MSG.DEFAULT, { code: 'INTERNAL' });
  }
}
const proxyOptions = { secrets: [AI_SECRET], timeoutSeconds: 120, memory: '256MB' };
exports.geminiProxy = functions.region(REGION).runWith(proxyOptions).https.onCall(handleGemini);
exports.coachChatEU = functions.region('europe-west1').runWith({ ...proxyOptions, maxInstances: 20 })
  .https.onCall((data, context) => {
    if (!['generate', 'listModels'].includes(data?.op)) {
      throw new functions.https.HttpsError('invalid-argument', 'Invalid operation');
    }
    return handleGemini(data, context);
  });

/* ═══════════════════════════════════════════════════════════════════════════
   ABONELİK DURUMU (docs/yayina-hazirlik-plani.md §3)

   Uygulama oturum açınca bir kez çağırır. billing/{uid} yoksa açar: bu tarihten
   önce açılmış hesaplara "kurucu" (ücretsiz), yenilere 14 gün deneme. Belgeyi
   yalnızca bu function (ve ileride ödeme sağlayıcısının webhook'u) yazar.
   ═══════════════════════════════════════════════════════════════════════════ */
exports.billingStatus = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 20, memory: '256MB' })
  .https.onCall(async (data, context) => {
    const auth = context.auth;
    if (!auth || !auth.uid || (auth.token && auth.token.firebase && auth.token.firebase.sign_in_provider === 'anonymous'))
      throw new functions.https.HttpsError('unauthenticated', 'Oturum açman gerekiyor.');
    let createdAt = null;
    try {
      const u = await admin.auth().getUser(auth.uid);
      createdAt = u.metadata && u.metadata.creationTime ? Date.parse(u.metadata.creationTime) : null;
    } catch (e) {
      functions.logger.warn('billing: getUser failed', { uid: auth.uid, error: String(e && e.message || e).slice(0, 200) });
    }
    return billing.ensureBilling({ db: db(), ws: auth.uid, createdAt, now: () => Date.now(), serverTimestamp: now });
  });

/* ═══════════════════════════════════════════════════════════════════════════
   POLAR ACCESSLINK — sporcunun Polar hesabını bağlama (Aşama 1)

   Tek HTTPS function: davet, Polar izin akışı, callback ve bağlantı kesme.
   Ayrıntı: functions/polar/*.js ve POLAR_SETUP.md.

   Bölge europe-west1: YENİ bir function, mevcutlar (us-central1) yerinde kalıyor;
   Firestore eur3'te olduğu için veritabanına yakın. Vercel /api/polar/* isteklerini
   buraya yönlendiriyor (vercel.json → rewrites), redirect adresi Vercel'de kalıyor.

   Sırlar Secret Manager'da: POLAR_CLIENT_SECRET, POLAR_TOKEN_KEY.
   ═══════════════════════════════════════════════════════════════════════════ */
const polarConfig = require('./polar/config');
const polarHandler = require('./polar/handler');
const POLAR_REGION = process.env.POLAR_FUNCTION_REGION || 'europe-west1';

/* Token, code, secret ve sporcunun verisi log'a girmez; yalnızca olay, bağlantı
   kimliği ve hata kodu. */
const polarLog = (level, event, fields) => {
  const fn = functions.logger[level] || functions.logger.info;
  fn('polar: ' + event, Object.assign({ event }, fields || {}));
};

exports.polarApi = functions
  .region(POLAR_REGION)
  /* 300 sn / 512 MB: function süre ya da bellek sınırına çarparsa Google bağlantıyı CORS
     başlığı olmadan kesiyor; tarayıcı bunu — veri o ana kadar yazılmış olsa bile — "Ağ
     hatası" olarak görüyordu (120 sn / 256 MB'ta sahada olan buydu). Senkronun Polar
     bütçesi 100 sn (polar/sync.js); kalan pay Firestore yazımları ve soğuk başlangıç için. */
  .runWith({ secrets: polarConfig.SECRETS, timeoutSeconds: 300, memory: '512MB' })
  .https.onRequest((req, res) => polarHandler.handle(req, res, {
    db: db(),
    fetch: (...a) => globalThis.fetch(...a),
    verifyIdToken: t => admin.auth().verifyIdToken(t),
    docIdField: admin.firestore.FieldPath.documentId(),
    cfg: polarConfig.settings(),
    now: () => Date.now(),
    log: polarLog,
  }));

/* ═══════════════════════════════════════════════════════════════════════════
   CLAUDE DUET BAĞLANTISI (MCP) — functions/mcp/

   Claude'un (Duet, claude.ai) koçun kendi verisini SALT OKUNUR görmesi için uzak
   MCP sunucusu. Giriş OAuth 2.1 (PKCE + dinamik istemci kaydı); onay ekranında koç
   Atletron hesabıyla giriş yapar. Yalnızca Firestore'daki config/mcp → allowedUids
   listesindeki hesaplar bağlanabilir; liste boşsa kimse bağlanamaz. Sır gerekmiyor.
   Vercel aynı alan adından yönlendiriyor (vercel.json): adres
   https://periodization-planner-rust.vercel.app/api/mcp
   ═══════════════════════════════════════════════════════════════════════════ */
const mcpServer = require('./mcp/server');
const polarTeamData = require('./polar/teamdata');
const MCP_BASE = (process.env.MCP_BASE_URL || 'https://periodization-planner-rust.vercel.app').replace(/\/+$/, '');

exports.mcpApi = functions
  .region(POLAR_REGION)
  .runWith({ timeoutSeconds: 120, memory: '512MB' })
  .https.onRequest((req, res) => mcpServer.handle(req, res, {
    db: db(),
    verifyIdToken: t => admin.auth().verifyIdToken(t),
    issuer: MCP_BASE,
    now: () => Date.now(),
    log: (level, event, fields) => (functions.logger[level] || functions.logger.info)('mcp: ' + event, fields || {}),
    loadPolar: opts => polarTeamData.loadTeamData({
      db: db(), docIdField: admin.firestore.FieldPath.documentId(), now: () => Date.now(),
    }, opts),
  }));

/* ═══════════════════════════════════════════════════════════════════════════
   HESABI SİL (KVKK) — functions/account/delete.js

   Ayarlar → Gizlilik ve KVKK → "Hesabımı sil". Son 15 dakikada giriş ve hesabın
   e-postasını yazarak onay şart. Polar sırları, sporcunun Polar'daki kaydını da
   kaldırabilmek için (token çözülüp Polar'a silme isteği gider).
   ═══════════════════════════════════════════════════════════════════════════ */
const accountDelete = require('./account/delete');
const polarApiMod = require('./polar/api');
const polarCrypto = require('./polar/crypto');
const ACCOUNT_ERR = {
  UNAUTHENTICATED: 'unauthenticated',
  REQUIRES_RECENT_LOGIN: 'failed-precondition',
  CONFIRM_MISMATCH: 'invalid-argument',
};

exports.deleteAccount = functions
  .region(REGION)
  .runWith({ secrets: polarConfig.SECRETS, timeoutSeconds: 300, memory: '512MB' })
  .https.onCall(async (data, context) => {
    try {
      return await accountDelete.deleteAccount(context.auth, data, {
        db: db(),
        auth: admin.auth(),
        bucket: admin.storage().bucket(),
        recursiveDelete: ref => admin.firestore().recursiveDelete(ref),
        deregister: ({ accessToken, polarUserId }) =>
          polarApiMod.deregisterUser({ fetch: (...a) => globalThis.fetch(...a), accessToken, polarUserId }),
        decrypt: polarCrypto.decrypt,
        tokenKey: polarConfig.settings().tokenKey,
        now: () => Date.now(),
        log: (level, event, fields) => (functions.logger[level] || functions.logger.info)('account: ' + event, fields || {}),
      });
    } catch (e) {
      if (e instanceof accountDelete.DeleteError) {
        throw new functions.https.HttpsError(ACCOUNT_ERR[e.code] || 'internal', e.message, { code: e.code });
      }
      functions.logger.error('account: delete failed', { error: String((e && e.message) || e).slice(0, 300) });
      throw new functions.https.HttpsError('internal', 'Hesap silinirken bir hata oldu. Tekrar dene; kalan kayıtlar silinir.', { code: 'INTERNAL' });
    }
  });

/* ═══════════════════════════════════════════════════════════════════════════
   ÇÖP KUTUSU (senkron analizi S4 §5.4) — günde bir kez, 30 günü geçen çöp kayıtlarını kalıcı siler.
   Uygulama silinen kaydı kaldırmaz, işaretler (`_del`, `_delG`); Ayarlar → Çöp kutusu'ndan geri alınabilir.
   Mantık: trash/purge.js (saf, test: test/trash.test.js). Zamanlanmış fonksiyon Cloud Scheduler ister
   (Blaze); deploy edilemezse çöp yalnızca birikir, uygulamada hiçbir şey bozulmaz.
   ═══════════════════════════════════════════════════════════════════════════ */
const trashPurge = require('./trash/purge');
exports.purgeTrash = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 540, memory: '512MB' })
  .pubsub.schedule('every day 03:17')
  .timeZone('Europe/Istanbul')
  .onRun(async () => {
    await trashPurge.purgeTrash({
      db: db(),
      now: () => Date.now(),
      log: (level, event, fields) => (functions.logger[level] || functions.logger.info)('trash: ' + event, fields || {}),
    });
    return null;
  });

/* ── Lift günlüğü (eski linkler) → sporcunun kaydı (senkron S5). Yalnızca içe aktarım; bayrak kapalıysa hiçbir şey yapmaz. */
exports.importLift = functions
  .region(REGION)
  .runWith({ timeoutSeconds: 60, memory: '256MB', failurePolicy: false })
  .firestore.document(LIFT_LOGS_COL + '/{logId}')
  .onCreate(snap => importInto(snap.ref, 'lift', snap.id, snap.data() || {}, 'trigger').then(() => null));

const sprintArchive = require('./sprint');
exports.sprintArchive = require('firebase-functions/v2/https').onRequest(
  { region:'europe-west1', cors:true, memory:'512MiB', concurrency:1, timeoutSeconds:120 },
  (req,res)=>sprintArchive.handle(req,res,admin));
exports.sprintCleanup = require('firebase-functions/v2/scheduler').onSchedule(
  { region:'europe-west1', schedule:'every 24 hours', timeoutSeconds:540 },
  ()=>sprintArchive.cleanup(admin));
