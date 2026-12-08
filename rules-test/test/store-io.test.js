/* Kayıt bazlı senkron — Firestore bağlantısı (senkron Faz 2b-2).
   src/app/468-store-map.jsx'teki <store-map> ve <store-io> bölümleri, emulator'deki GERÇEK
   Firestore'a karşı, aynı hesabın iki ayrı istemcisiyle (iki cihaz gibi) sınanır. Kurallar da
   gerçek: çalışma alanı üyeliği ve roller (firestore.rules) devrede. */
const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const fc = require('firebase/compat/app');
require('firebase/compat/firestore');
const { setDoc, doc } = require('firebase/firestore');
const { getEnv, seed, as } = require('./env');

const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'app', '468-store-map.jsx'), 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
// eslint-disable-next-line no-new-func
const SM = new Function(cut('/* <store-map>', '/* </store-map> */') + cut('/* <store-io>', '/* </store-io> */')
  + '; return { smToDocs, smFromDocs, smDiff, smCanon, smWrite, smListen, smController, smMigId, SM_ROOT };')();
const SM_ROOT = SM.SM_ROOT;

before(getEnv);
beforeEach(async () => {
  // Emülatör, ağı kapatılıp açılmış bir istemcinin akışı kapanırken temizliği bir kez 500 ile reddedebiliyor: bir kez yeniden denenir.
  try { await (await getEnv()).clearFirestore(); } catch (e) { await new Promise(r => setTimeout(r, 500)); await (await getEnv()).clearFirestore(); }
  await seed(async s => {
    await setDoc(doc(s, 'workspaces/alice'), { name: 'Kulüp', ownerUid: 'alice', schemaVersion: 2 });
    await setDoc(doc(s, 'workspaces/alice/members/alice'), { uid: 'alice', role: 'owner', teams: ['*'] });
    await setDoc(doc(s, 'workspaces/alice/members/carol'), { uid: 'carol', role: 'viewer', teams: ['*'] });
  });
});
after(async () => (await getEnv()).cleanup());

const WS = 'workspaces/alice';
const K = uid => ({ FieldPath: fc.firestore.FieldPath, FieldValue: fc.firestore.FieldValue, uid });
const device = async (uid = 'alice') => (await as(uid)).firestore();
const clone = o => JSON.parse(JSON.stringify(o));
const D = n => new Date(Date.UTC(2026, 10, 12) + n * 864e5).toISOString().slice(0, 10);

function sample() {
  const ses = (id, extra) => Object.assign({ id, name: 'Kuvvet', duration: 60, blocks: [{ id: id + 'b', exercises: [{ name: 'Squat', sets: '4' }] }] }, extra || {});
  const athletes = [0, 1, 2].map(k => ({
    id: 'a' + k, name: 'Sporcu ' + k + ' ğüş', position: 'PG', phaseBank: { rows: [['Squat', 3]] },
    tests: [{ id: 't' + k, date: D(-10), cmj: 40 + k }], injuries: [], measurements: [],
    wellness: [{ date: D(-1), sleep: 4 }], srpeLog: [{ id: 'r' + k, date: D(-1), scRPE: 6 }], nightLog: [], liftLog: [],
    days: { [D(1)]: { date: D(1), dailyNotes: '', sessions: [ses('as' + k, { sourceId: 's1' })] } },
  }));
  const days = {}; for (let o = -2; o <= 3; o++) days[D(o)] = { date: D(o), dailyNotes: '', sessions: [ses('s' + (o + 3))] };
  return {
    teams: [{ id: 'T1', setup: { teamName: 'A' }, days, weekOverrides: {}, athletes, staff: [], seasons: [{ id: 'S1' }], activeSeasonId: 'S1', seasonData: {} }],
    exercises: [{ id: 'e0', name: 'Squat' }, { id: 'e1', name: 'RDL' }], templates: [], interval: { work: 30 },
  };
}

/* İstemcinin gördüğü veri: dinleyiciden gelen belgeler → data. pred sağlanana kadar bekler. */
function watch(db) {
  let last = null, waiters = [];
  const off = SM.smListen(db, WS, docs => { last = docs; waiters = waiters.filter(w => !w(docs)); }, e => { throw e; });
  return {
    off,
    until: (pred, ms = 10000) => new Promise((res, rej) => {
      const t = setTimeout(() => rej(new Error('bekleme süresi doldu; son veri: ' + (last ? SM.smCanon(SM.smFromDocs(last)).slice(0, 300) : 'yok'))), ms);
      const w = docs => { try { const d = SM.smFromDocs(docs); if (pred(d, docs)) { clearTimeout(t); res(d); return true; } } catch (e) { /* henüz değil */ } return false; };
      if (last && w(last)) return; waiters.push(w);
    }),
  };
}
const same = (a, b) => SM.smCanon(a) === SM.smCanon(b);

/* Başlangıç: A bütün veriyi yazar; döner: belgeler (iki cihazın ortak başlangıcı). */
async function start(data) {
  const docs = SM.smToDocs(clone(data));
  const r = await SM.smWrite(await device(), WS, SM.smDiff({}, docs), K('alice'));
  assert.deepStrictEqual(r.failed, []);
  return docs;
}
const opsFrom = (docs0, data, mut) => { const d = clone(data); mut(d); return SM.smDiff(docs0, SM.smToDocs(d, docs0)); };

test('gerçek Firestore: yazılan veri öbür cihazda birebir geri kurulur', async () => {
  const data = sample(); data.ai = { grid: [[1, 2], [3]] };   // iç içe dizi de
  await start(data);
  const b = watch(await device());
  await b.until(d => same(d, data));
  b.off();
});

test('canlı güncelleme: A\'nın tek düzenlemesi B\'ye gelir', async () => {
  const data = sample(); const docs0 = await start(data);
  const b = watch(await device());
  await b.until(d => same(d, data));
  const ops = opsFrom(docs0, data, d => { d.teams[0].athletes[1].tests[0].cmj = 77; });
  assert.strictEqual(ops.length, 1, 'tek belge yazılmalı');
  await SM.smWrite(await device(), WS, ops, K('alice'));
  await b.until(d => d.teams[0].athletes[1].tests[0].cmj === 77);
  b.off();
});

test('iki cihaz AYNI ANDA: farklı sporcu ekler, aynı sporcunun farklı alanlarını değiştirir, aynı aya wellness ekler → hepsi kalır', async () => {
  const data = sample(); const docs0 = await start(data);
  const opsA = opsFrom(docs0, data, d => {
    d.teams[0].athletes.push({ id: 'ax', name: 'X' });
    d.teams[0].athletes[0].name = 'Yeni Ad';
    d.teams[0].athletes[2].wellness.push({ date: D(0), sleep: 1 });
    d.teams[0].days[D(1)].sessions[0].name = 'A adı';
  });
  const opsB = opsFrom(docs0, data, d => {
    d.teams[0].athletes.push({ id: 'ay', name: 'Y' });
    d.teams[0].athletes[0].position = 'C';
    d.teams[0].athletes[2].wellness.push({ date: D(0), sleep: 5 });
    d.teams[0].days[D(1)].sessions[0].duration = 90;
  });
  const [ra, rb] = await Promise.all([SM.smWrite(await device(), WS, opsA, K('alice')), SM.smWrite(await device(), WS, opsB, K('alice'))]);
  assert.deepStrictEqual(ra.failed.concat(rb.failed), []);
  const c = watch(await device());
  await c.until(d => {
    const t = d.teams[0], a0 = t.athletes.find(a => a.id === 'a0'), w = t.athletes.find(a => a.id === 'a2').wellness, s = t.days[D(1)].sessions[0];
    return ['ax', 'ay'].every(id => t.athletes.some(a => a.id === id)) && a0.name === 'Yeni Ad' && a0.position === 'C'
      && w.some(x => x.sleep === 1) && w.some(x => x.sleep === 5) && s.name === 'A adı' && s.duration === 90;
  });
  c.off();
});

test('silinen seansa gelen düzenleme düşer ve bildirilir; aynı paketteki öbür düzenleme kalır', async () => {
  const data = sample(); const docs0 = await start(data);
  await SM.smWrite(await device(), WS, opsFrom(docs0, data, d => { d.teams[0].days[D(2)].sessions = []; }), K('alice'));
  const opsB = opsFrom(docs0, data, d => { d.teams[0].days[D(2)].sessions[0].name = 'x'; d.exercises[0].name = 'Squat 2'; });
  const rb = await SM.smWrite(await device(), WS, opsB, K('alice'));
  assert.deepStrictEqual(rb.failed, ['teams/T1/sessions/s5']);   // D(2) günü → s5
  const c = watch(await device());
  await c.until(d => d.teams[0].days[D(2)].sessions.length === 0 && d.exercises[0].name === 'Squat 2');
  c.off();
});

test('belge içindeki listeler AYNI ANDA: iki çalışan, iki lokasyon, aynı güne iki kutucuk → hepsi kalır; silinen elemana düzenleme yarım kalmaz', async () => {
  const data = sample(); const t0 = data.teams[0];
  t0.staff = [{ id: 'st1', name: 'Yardımcı' }, { id: 'st2', name: 'Fizyo' }];
  t0.setup.roughPlan = { types: [{ id: 'str', name: 'Kuvvet', color: '#f00' }], days: { [D(2)]: [{ id: 'bx1', t: 'str' }] }, locs: ['Salon'] };
  const docs0 = await start(data);
  const opsA = opsFrom(docs0, data, d => {
    const t = d.teams[0]; t.staff.push({ id: 'stA', name: 'A' }); t.setup.roughPlan.locs.push('Saha');
    t.setup.roughPlan.days[D(2)].push({ id: 'bxA', t: 'str' }); t.staff = t.staff.filter(s => s.id !== 'st2');
  });
  const opsB = opsFrom(docs0, data, d => {
    const t = d.teams[0]; t.staff.push({ id: 'stB', name: 'B' }); t.setup.roughPlan.locs.push('Havuz');
    t.setup.roughPlan.days[D(2)].push({ id: 'bxB', t: 'str', time: '17:00' }); t.staff[1].name = 'Fizyoterapist';
  });
  const [ra, rb] = await Promise.all([SM.smWrite(await device(), WS, opsA, K('alice')), SM.smWrite(await device(), WS, opsB, K('alice'))]);
  assert.deepStrictEqual(ra.failed.concat(rb.failed), []);
  const c = watch(await device());
  const got = await c.until(d => {
    const t = d.teams[0], rp = t.setup.roughPlan;
    return ['st1', 'stA', 'stB'].every(id => t.staff.some(s => s.id === id))
      && ['Salon', 'Saha', 'Havuz'].every(l => rp.locs.includes(l)) && rp.days[D(2)].length === 3;
  });
  /* st2'yi A sildi, B düzenledi: hangisi sonra gelirse gelsin st2 ya hiç yok ya tam (kimliğiyle) */
  const st2 = got.teams[0].staff.find(s => s.name === 'Fizyoterapist' || s.id === 'st2');
  assert.ok(!st2 || st2.id === 'st2', 'yarım eleman okundu: ' + JSON.stringify(st2));
  assert.ok(got.teams[0].staff.every(s => s && typeof s.id === 'string'));
  c.off();
});

test('izleyici (viewer) yazamaz: hata yukarı çıkar, hiçbir şey yazılmaz', async () => {
  const data = sample(); const docs0 = await start(data);
  const ops = opsFrom(docs0, data, d => { d.exercises[0].name = 'izinsiz'; });
  await assert.rejects(SM.smWrite(await device('carol'), WS, ops, K('carol')), e => e.code === 'permission-denied');
  const c = watch(await device());
  await c.until(d => d.exercises[0].name === 'Squat');
  c.off();
});

test('büyük ilk yazım (900 egzersiz) paketlere bölünür', async () => {
  const data = sample();
  data.exercises = Array.from({ length: 900 }, (_, i) => ({ id: 'x' + i, name: 'Egzersiz ' + i }));
  await start(data);
  const c = watch(await device());
  await c.until(d => d.exercises.length === 900 && d.exercises[899].id === 'x899', 20000);
  c.off();
});

test('verinin üst düzey alanları state/root\'ta; çalışma alanı belgesi (sahiplik) bozulmaz', async () => {
  await start(sample());
  const db = await device();
  const ws = (await db.doc(WS).get()).data();
  assert.strictEqual(ws.ownerUid, 'alice');
  const root = (await db.doc(WS + '/state/root').get()).data();
  assert.deepStrictEqual(root.interval, { work: 30 });
  assert.strictEqual(root._by, 'alice');
});

/* ── denetleyici: iki cihaz, her birinin kendi "ekranı" ─────────────────────── */
/* opt.norm: okurken normalleştirme (migrate yerine; belirlenimci, kendi sonucuna uygulanınca değiştirmez). Verilince
   belge başına okuyucu (mig) verilmez: okuyucu bu normalleştirmeyi bilmez. */
async function deviceCtl(uid = 'alice', teams, flags, reactQ, opt = {}) {
  const screen = { data: null, status: '', notes: 0, errors: [], shadows: [], trips: [], holds: [], q: reactQ ? [] : null, applies: 0 };
  let ctl = null;
  const fsx = await device(uid);
  ctl = SM.smController({
    fs: fsx, wsPath: WS, K: K(uid), teams,
    flag: n => !!(flags && flags[n]), shadow: (n, i) => screen.shadows.push(n + ':' + i), trip: (n, w) => screen.trips.push(n + ':' + w),
    getData: () => screen.data,
    /* reactQ: ekran React gibi davranır — güncellemeler sıraya girer, render() onları sırayla işler. apply, uygulamanın
       455'teki güncelleyicisiyle aynı: sıradaki son hâl karşılaştırılan hâl değilse yeniden tabanlanır. */
    apply: (d, cx) => {
      screen.applies++;
      if (!screen.q || screen.data === null) { screen.data = d; if (screen.trace) screen.trace.push(screen.traceOf(d)); return; }
      screen.q.push(prev => (!cx || prev === cx.cur || prev === d) ? d : (ctl.rebase(prev, cx) || d));
    },
    prep: d => { const c = Object.assign({}, d); delete c.activeTeamId; return c; },
    fromDocs: docs => Object.assign(opt.norm ? opt.norm(SM.smFromDocs(docs)) : SM.smFromDocs(docs), { activeTeamId: 'T1' }),
    /* Belge başına okuma (S3): normalleştirme yok (fromDocs gibi), ekran hâli = ortak hâl + activeTeamId. Her cihazda
       verilir: bayrak kapalıyken her olayda gölgede sınanır. */
    mig: opt.norm ? undefined : SM.smMigId, view: m => Object.assign(m, { activeTeamId: 'T1' }),
    status: s => { screen.status = s; }, note: n => { screen.notes += n; }, error: e => { screen.errors.push(e); },
    hold: h => { screen.holds.push(h); },
  });
  ctl.start();
  const render = () => { if (!screen.q) return; let v = screen.data; const q = screen.q.splice(0); q.forEach(f => { v = f(v); }); if (v !== screen.data) { screen.data = v; ctl.changed(); } };
  const enqueue = mut => screen.q.push(prev => { const d = clone(prev); mut(d); return d; });
  /* Ekranda düzenleme: yeni nesne (React gibi), sonra denetleyiciye haber. */
  const edit = (mut, notify = true) => { const d = clone(screen.data); mut(d); screen.data = d; if (notify) ctl.changed(); };
  /* Ekranlardaki gibi yapısal paylaşımlı düzenleme: f(veri) yeni veri döner; değişmeyen her şey aynı nesne. */
  const editS = f => { screen.data = f(screen.data); ctl.changed(); };
  const until = (pred, ms = 10000) => new Promise((res, rej) => {
    const t0 = Date.now();
    const tick = () => { let ok = false; try { ok = !!screen.data && pred(screen.data); } catch (e) { /* henüz */ }
      if (ok) return res(screen.data); if (Date.now() - t0 > ms) return rej(new Error('bekleme doldu: ' + (screen.data ? SM.smCanon(screen.data).slice(0, 200) : 'veri yok')));
      setTimeout(tick, 50); };
    tick();
  });
  return { screen, ctl, edit, editS, until, render, enqueue, fs: fsx };
}
/* Yapısal paylaşımlı güncelleyiciler (690 → updateTeam, 340/428/430 → updAth gibi). */
const upTeam = (d, f) => ({ ...d, teams: d.teams.map((t, i) => i === 0 ? { ...t, ...f(t) } : t) });
const upAth = (d, aid, f) => upTeam(d, t => ({ athletes: t.athletes.map(x => x.id === aid ? { ...x, ...f(x) } : x) }));
const upDay = (d, dk, f) => upTeam(d, t => ({ days: { ...t.days, [dk]: { ...t.days[dk], ...f(t.days[dk]) } } }));
const A0 = d => d.teams[0].athletes.find(a => a.id === 'a0');

test('denetleyici: iki cihaz açılır, A\'nın düzenlemesi B\'nin ekranına gelir', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  a.edit(d => { A0(d).tests[0].cmj = 99; });
  await b.until(d => A0(d).tests[0].cmj === 99);
  await a.ctl.idle(); await a.until(() => a.screen.status === 'synced');
  // Ölçüm (senkron hız planı R0): sayaçlar yalnızca sayar; bir gönderim, bir yazım onayı, gelen turlar.
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.ok(sa.flushN >= 1 && sa.opsN >= 1 && sa.writeN === 1 && sa.ackMs >= 0, JSON.stringify(sa));
  assert.ok(sb.echoN >= 2 && sb.applyN >= 2 && sb.writeN === 0, JSON.stringify(sb));   // ilk yükleme + A'nın düzenlemesi
  a.ctl.stop(); b.ctl.stop();
});

/* Senkron hız planı R2 — metaSkip: hiçbir belgenin değişmediği dinleyici olayları (yazım onayı, önbellek→sunucu). */
test('metaSkip gölge (bayrak kapalı): sessiz olaylar sayılır, atlanmaz, hiçbiri ekranı değiştirmezdi', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 4; i++) { a.edit(d => { A0(d).tests[0].cmj = 70 + i; }); await a.ctl.idle(); }
  await b.until(d => A0(d).tests[0].cmj === 73);
  await new Promise(r => setTimeout(r, 400));
  const sa = a.ctl.stats();
  assert.ok(sa.quietN >= 1, 'yazım onayı sessiz olay olarak görülmeli: ' + JSON.stringify(sa));
  assert.strictEqual(sa.quietSkip, 0); assert.strictEqual(sa.quietMiss, 0, JSON.stringify(a.screen.shadows));
  assert.ok(same(a.screen.data, b.screen.data));
  assert.strictEqual(b.ctl.stats().quietMiss, 0);
  a.ctl.stop(); b.ctl.stop();
});

test('metaSkip açık: sessiz olaylar atlanır; iki cihaz AYNI ANDA düzenler, ikisi de aynı hâle gelir, bayrak kapanmaz', async () => {
  const data = sample(); await start(data);
  const F = { metaSkip: true };
  const a = await deviceCtl('alice', undefined, F), b = await deviceCtl('alice', undefined, F);
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 6; i++) {
    a.edit(d => { A0(d).tests[0].cmj = 80 + i; });
    b.edit(d => { A0(d).position = 'P' + i; d.exercises[0].name = 'Ex' + i; });
    await Promise.all([a.ctl.idle(), b.ctl.idle()]);
  }
  const fin = d => A0(d).tests[0].cmj === 85 && A0(d).position === 'P5' && d.exercises[0].name === 'Ex5';
  await a.until(fin); await b.until(fin);
  await a.until(() => a.screen.status === 'synced'); await b.until(() => b.screen.status === 'synced');
  assert.ok(same(a.screen.data, b.screen.data), 'iki ekran birebir aynı olmalı');
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.ok(sa.quietSkip + sb.quietSkip >= 1, 'en az bir sessiz olay atlanmalı: ' + JSON.stringify([sa, sb]));
  assert.strictEqual(sa.quietMiss + sb.quietMiss, 0, JSON.stringify([a.screen.shadows, b.screen.shadows]));
  assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  // Sunucudaki hâl de ekranla aynı (atlanan olaylar hiçbir yazımı kaçırmadı)
  const c = await deviceCtl(); await c.until(fin); assert.ok(same(c.screen.data.teams, a.screen.data.teams));
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

/* Senkron hız planı R2 — echoSkip: değişen belgelerin hepsi bu cihazın gönderdiğiyle aynıysa (kendi yankısı). */
test('echoSkip gölge (bayrak kapalı): kendi yazımlarının yankısı tanınır, liste hiç eksik değil', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 4; i++) { a.edit(d => { A0(d).tests[0].cmj = 50 + i; d.exercises[0].name = 'Y' + i; }); await a.ctl.idle(); }
  await b.until(d => A0(d).tests[0].cmj === 53 && d.exercises[0].name === 'Y3');
  await new Promise(r => setTimeout(r, 400));
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.ok(sa.ownHit >= 1, 'A kendi yankısını tanımalı: ' + JSON.stringify(sa));
  assert.strictEqual(sa.ownSkip, 0); assert.strictEqual(sa.ownMiss + sb.ownMiss, 0, JSON.stringify([a.screen.shadows, b.screen.shadows]));
  assert.strictEqual(sb.ownHit, 0, 'B için A\'nın yazımı yankı değil: ' + JSON.stringify(sb));
  assert.ok(same(a.screen.data, b.screen.data));
  a.ctl.stop(); b.ctl.stop();
});

test('echoSkip + metaSkip açık: iki cihaz AYNI ANDA ve aynı belgeyi hızlı hızlı düzenler → hepsi kalır, iki ekran ve sunucu birebir', async () => {
  const data = sample(); await start(data);
  const F = { echoSkip: true, metaSkip: true };
  const a = await deviceCtl('alice', undefined, F), b = await deviceCtl('alice', undefined, F);
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 6; i++) {
    a.edit(d => { A0(d).tests[0].cmj = 90 + i; });
    a.edit(d => { A0(d).tests[0].cmj = 100 + i; });              // aynı belgeye arka arkaya iki düzenleme (eski yankı)
    b.edit(d => { A0(d).position = 'Q' + i; d.exercises[0].name = 'Z' + i; });   // aynı sporcu belgesi, başka alan
    await Promise.all([a.ctl.idle(), b.ctl.idle()]);
  }
  const fin = d => A0(d).tests[0].cmj === 105 && A0(d).position === 'Q5' && d.exercises[0].name === 'Z5';
  await a.until(fin); await b.until(fin);
  await a.until(() => a.screen.status === 'synced'); await b.until(() => b.screen.status === 'synced');
  assert.ok(same(a.screen.data, b.screen.data), 'iki ekran birebir aynı olmalı');
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.ok(sa.ownSkip + sb.ownSkip >= 1, 'en az bir yankı atlanmalı: ' + JSON.stringify([sa, sb]));
  assert.strictEqual(sa.ownMiss + sb.ownMiss + sa.quietMiss + sb.quietMiss, 0, JSON.stringify([a.screen.shadows, b.screen.shadows]));
  assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  const c = await deviceCtl(); await c.until(fin); assert.ok(same(c.screen.data.teams, a.screen.data.teams), 'sunucu ekranla aynı olmalı');
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

/* Senkron hız planı R2 — pipeWrite: yazımlar onay beklemeden art arda Firestore'a verilir. */
for (const pipe of [false, true]) {
  test(`${pipe ? 'pipeWrite açık' : 'sıralı (bayrak kapalı)'}: silinmiş seansa düşen paket reddedilir, ARKASINDAN gelen yeni değer ezilmez`, async () => {
    const data = sample(); await start(data);
    const a = await deviceCtl('alice', undefined, pipe ? { pipeWrite: true } : {});
    await a.until(d => same(d.teams, data.teams));
    a.ctl.stop();                                             // A silinmeyi görmesin (çevrimdışı kalmış gibi)
    await (await device()).doc(WS + '/teams/T1/sessions/s3').delete();   // başka cihaz seansı sildi
    a.edit(d => { d.exercises[0].name = 'X1'; d.teams[0].days[D(0)].sessions[0].duration = 99; });   // paket 1: e0 + s3 (reddedilir)
    a.edit(d => { d.exercises[0].name = 'X2'; });                                                     // paket 2: e0 (daha yeni)
    await a.ctl.idle();
    const e0 = (await (await device()).doc(WS + '/exercises/e0').get()).data();
    const s3 = await (await device()).doc(WS + '/teams/T1/sessions/s3').get();
    assert.strictEqual(e0.name, 'X2', 'daha yeni değer kalmalı (eski X1 onu ezmemeli)');
    assert.strictEqual(s3.exists, false, 'silinen seans geri gelmemeli');
    assert.strictEqual(a.screen.notes, 1, 'silinmiş kayda düşen düzenleme bildirilmeli');
    assert.deepStrictEqual(a.screen.errors, []); assert.deepStrictEqual(a.screen.trips, []);
    if (pipe) assert.ok(a.ctl.stats().pipeN >= 2 && a.ctl.stats().pipeRetry === 1, JSON.stringify(a.ctl.stats()));
  });
}

test('pipeWrite + echoSkip + metaSkip: iki cihaz beklemeden art arda düzenler → hepsi kalır, iki ekran ve sunucu birebir, geri alma yok', async () => {
  const data = sample(); await start(data);
  const F = { pipeWrite: true, echoSkip: true, metaSkip: true };
  const a = await deviceCtl('alice', undefined, F), b = await deviceCtl('alice', undefined, F);
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 10; i++) {
    a.edit(d => { A0(d).tests[0].cmj = 200 + i; });
    if (i % 2) b.edit(d => { A0(d).position = 'R' + i; d.exercises[1].name = 'W' + i; });
  }
  await Promise.all([a.ctl.idle(), b.ctl.idle()]);
  const fin = d => A0(d).tests[0].cmj === 209 && A0(d).position === 'R9' && d.exercises[1].name === 'W9';
  await a.until(fin); await b.until(fin);
  await a.until(() => a.screen.status === 'synced'); await b.until(() => b.screen.status === 'synced');
  assert.ok(same(a.screen.data, b.screen.data), 'iki ekran birebir aynı olmalı');
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.strictEqual(sa.ownMiss + sb.ownMiss + sa.quietMiss + sb.quietMiss, 0, JSON.stringify([a.screen.shadows, b.screen.shadows]));
  assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  assert.ok(sa.pipeN >= 1 && sb.pipeN >= 1);
  const c = await deviceCtl(); await c.until(fin); assert.ok(same(c.screen.data.teams, a.screen.data.teams), 'sunucu ekranla aynı olmalı');
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

/* Senkron hız planı R2 — staleEcho: kendi onaylanmamış yazımının ESKİ yankısı ekrana konmaz (yazarken geri gitme). */
const cmjOf = d => A0(d).tests[0].cmj;
test('staleEcho gölge (bayrak kapalı): hızlı düzenlemede tam yolun geri almaları sayılır, uyuşmazlık yok', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, { pipeWrite: true });
  await a.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 10; i++) a.edit(d => { A0(d).tests[0].cmj = 300 + i; });
  await a.ctl.idle(); await a.until(d => cmjOf(d) === 309); await a.until(() => a.screen.status === 'synced');
  const sa = a.ctl.stats();
  assert.ok(sa.staleHit >= 1 && sa.staleRevert >= 1, 'eski yankı görülmeli ve tam yol ekranı geri almalı: ' + JSON.stringify(sa));
  assert.strictEqual(sa.staleSkip, 0); assert.strictEqual(sa.ownMiss, 0);
  a.ctl.stop();
});

test('staleEcho açık (dört bayrak): hızlı düzenlemeden sonra ekran bir daha ESKİ değere dönmez; karşı cihazın değişikliği gelir', async () => {
  const data = sample(); await start(data);
  const F = { pipeWrite: true, echoSkip: true, metaSkip: true, staleEcho: true };
  const a = await deviceCtl('alice', undefined, F), b = await deviceCtl('alice', undefined, F);
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  a.screen.traceOf = cmjOf; a.screen.trace = [];
  for (let i = 0; i < 10; i++) a.edit(d => { A0(d).tests[0].cmj = 400 + i; });
  b.edit(d => { A0(d).position = 'BB'; d.exercises[1].name = 'Bx'; });
  await Promise.all([a.ctl.idle(), b.ctl.idle()]);
  const fin = d => cmjOf(d) === 409 && A0(d).position === 'BB' && d.exercises[1].name === 'Bx';
  await a.until(fin); await b.until(fin);
  await a.until(() => a.screen.status === 'synced'); await b.until(() => b.screen.status === 'synced');
  assert.deepStrictEqual(a.screen.trace.filter(v => v !== 409), [], 'A\'nın ekranı eski değere dönmemeli: ' + a.screen.trace.join(' '));
  assert.ok(same(a.screen.data, b.screen.data));
  const sa = a.ctl.stats();
  assert.ok(sa.staleSkip >= 1, JSON.stringify(sa));
  assert.strictEqual(sa.ownMiss + b.ctl.stats().ownMiss, 0); assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  const c = await deviceCtl(); await c.until(fin); assert.ok(same(c.screen.data.teams, a.screen.data.teams), 'sunucu ekranla aynı olmalı');
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

test('staleEcho açık: karşı cihaz AYNI ALANA A\'nın eski değerini yazar → A\'nın ekranı yine sunucuyla birebir aynı kalır', async () => {
  const data = sample(); await start(data);
  const F = { pipeWrite: true, echoSkip: true, metaSkip: true, staleEcho: true };
  const a = await deviceCtl('alice', undefined, F), b = await deviceCtl('alice', undefined, F);
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let r = 0; r < 4; r++) {
    for (let i = 0; i < 5; i++) a.edit(d => { A0(d).tests[0].cmj = 500 + i; });
    b.edit(d => { A0(d).tests[0].cmj = 501; });          // A'nın gönderdiği eski bir sürümle aynı değer
    await Promise.all([a.ctl.idle(), b.ctl.idle()]);
  }
  await a.until(() => a.screen.status === 'synced'); await b.until(() => b.screen.status === 'synced');
  await new Promise(r => setTimeout(r, 600));
  const c = await deviceCtl(); await c.until(d => !!d.teams);
  await new Promise(r => setTimeout(r, 400));
  const srv = cmjOf(c.screen.data);
  assert.strictEqual(cmjOf(a.screen.data), srv, 'A ekranı sunucuyla aynı olmalı');
  assert.strictEqual(cmjOf(b.screen.data), srv, 'B ekranı sunucuyla aynı olmalı');
  assert.ok(same(a.screen.data, b.screen.data) && same(c.screen.data.teams, a.screen.data.teams));
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

/* VERİ KAYBI (bulundu: uçtan uca test bölüm 10). Gelen veri ekrana düz değer olarak konunca, ekranda henüz
   işlenmemiş (React'in topladığı) bir düzenleme siliniyordu ve hiç gönderilmiyordu. */
test('gelen veri, ekranın SIRADA BEKLEYEN düzenlemesini silmez: yeniden tabanlanır ve gönderilir', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, undefined, true), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  const ap0 = a.screen.applies;
  a.enqueue(d => { A0(d).tests[0].cmj = 901; d.exercises[1].name = 'Asırada'; });   // A'da sıraya girdi, işlenmedi
  b.edit(d => { A0(d).position = 'RR'; }); await b.ctl.idle();                       // B uzaktan değiştirdi
  for (let k = 0; k < 100 && a.screen.applies === ap0; k++) await new Promise(r => setTimeout(r, 50));
  assert.ok(a.screen.applies > ap0, 'A gelen veriyi işlemeli');
  a.render();                                                                      // React sırayı işler
  const d = a.screen.data;
  assert.strictEqual(A0(d).tests[0].cmj, 901, 'A\'nın sıradaki düzenlemesi silinmemeli');
  assert.strictEqual(d.exercises[1].name, 'Asırada');
  assert.strictEqual(A0(d).position, 'RR', 'B\'nin değişikliği de ekranda olmalı');
  assert.strictEqual(a.ctl.stats().rebaseN, 1);
  await a.ctl.idle(); await a.until(() => a.screen.status === 'synced');
  await b.until(x => A0(x).tests[0].cmj === 901 && x.exercises[1].name === 'Asırada' && A0(x).position === 'RR');
  const srv = (await (await device()).doc(WS + '/teams/T1/tests/t0').get()).data();
  assert.strictEqual(srv.cmj, 901, 'sunucuya gitmeli');
  a.ctl.stop(); b.ctl.stop();
});

/* Senkron hız planı R3 — incMap: artımlı eşleme (ezber). Ekran değişmez nesnelerle günceller (edit = derin kopya,
   bu yüzden ezber burada hiç tutmazdı); yapısal paylaşım için düzenlenen sporcuyu tek başına kopyalayan editS. */
const editS = (dev, ai, mut) => {
  const d = Object.assign({}, dev.screen.data);
  d.teams = d.teams.slice(); const t = d.teams[0] = Object.assign({}, d.teams[0]);
  t.athletes = t.athletes.slice(); const a = t.athletes[ai] = clone(t.athletes[ai]);
  mut(a, d); dev.screen.data = d; dev.ctl.changed();
};
test('incMap gölge (bayrak kapalı): her düzenlemede aday aynı yazımları üretir', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 6; i++) { editS(a, 0, x => { x.tests[0].cmj = 600 + i; }); editS(a, 1, x => { x.position = 'S' + i; }); await a.ctl.idle(); }
  b.edit(d => { d.exercises[0].name = 'Bremote'; }); await a.until(d => d.exercises[0].name === 'Bremote');
  editS(a, 2, x => { x.tests[0].cmj = 699; }); await a.ctl.idle();
  await b.until(d => d.teams[0].athletes[2].tests[0].cmj === 699 && d.teams[0].athletes[1].position === 'S5');
  const sa = a.ctl.stats();
  assert.ok(sa.shN >= 13, JSON.stringify(sa)); assert.strictEqual(sa.shMiss, 0, JSON.stringify(a.screen.shadows));
  assert.strictEqual(sa.incN, 0);
  a.ctl.stop(); b.ctl.stop();
});

test('incMap gölge: ekran veriyi YERİNDE değiştirirse (ezberin göremeyeceği) gölge farkı yakalar, buluta doğrusu gider', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl();
  await a.until(d => same(d.teams, data.teams));
  editS(a, 0, x => { x.tests[0].cmj = 610; }); await a.ctl.idle();
  const d = Object.assign({}, a.screen.data); d.teams[0].athletes[0].tests[0].cmj = 777;   // yerinde değiştirme
  a.screen.data = d; a.ctl.changed(); await a.ctl.idle();
  assert.ok(a.ctl.stats().shMiss >= 1, 'gölge farkı yakalamalı: ' + JSON.stringify(a.ctl.stats()));
  const t0 = (await (await device()).doc(WS + '/teams/T1/tests/t0').get()).data();
  assert.strictEqual(t0.cmj, 777, 'bayrak kapalıyken buluta tam eşlemenin doğrusu gider');
  a.ctl.stop();
});

test('incMap açık: iki cihaz düzenler, yazımlar doğru; uzlaşma fark bulmaz', async () => {
  const data = sample(); await start(data);
  const F = { incMap: true };
  const a = await deviceCtl('alice', undefined, F), b = await deviceCtl('alice', undefined, F);
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 6; i++) {
    editS(a, 0, x => { x.tests[0].cmj = 620 + i; x.wellness.push({ date: D(i), sleep: i % 5 + 1 }); });
    editS(b, 1, x => { x.position = 'P' + i; x.srpeLog.push({ id: 'rb' + i, date: D(-i), scRPE: 5 }); });
    await Promise.all([a.ctl.idle(), b.ctl.idle()]);
  }
  const fin = d => d.teams[0].athletes[0].tests[0].cmj === 625 && d.teams[0].athletes[1].position === 'P5' && d.teams[0].athletes[1].srpeLog.length === 7;
  await a.until(fin); await b.until(fin);
  await a.until(() => a.screen.status === 'synced'); await b.until(() => b.screen.status === 'synced');
  assert.ok(same(a.screen.data, b.screen.data));
  assert.ok(a.ctl.stats().incN >= 6 && b.ctl.stats().incN >= 6);
  assert.deepStrictEqual(a.ctl.reconcile(), { ops: 0 }); assert.deepStrictEqual(b.ctl.reconcile(), { ops: 0 });
  assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  const c = await deviceCtl(); await c.until(fin); assert.ok(same(c.screen.data.teams, a.screen.data.teams), 'sunucu ekranla aynı olmalı');
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

/* Uzlaşma tek başına: dinleyici durdurulur (arada gelen bir olay ekranı sunucunun hâline çevirip yerinde yapılmış
   düzenlemeyi ekrandan da silebilir — bu yüzden incMap gölgede 0 fark görülmeden AÇILMAZ; bkz. plan R3b). */
test('incMap açık: yerinde değiştirmeyi ezber kaçırır, UZLAŞMA bulur → gönderir, bayrak kapanır', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, { incMap: true });
  await a.until(d => same(d.teams, data.teams));
  editS(a, 0, x => { x.tests[0].cmj = 630; }); await a.ctl.idle();
  await new Promise(r => setTimeout(r, 300)); a.ctl.stop();
  const d = Object.assign({}, a.screen.data); d.teams[0].athletes[0].tests[0].cmj = 888;   // yerinde değiştirme
  a.screen.data = d; a.ctl.changed(); await a.ctl.idle();
  const before = (await (await device()).doc(WS + '/teams/T1/tests/t0').get()).data().cmj;
  assert.strictEqual(before, 630, 'ezber yerinde değiştirmeyi kaçırır (beklenen: bu yüzden uzlaşma var)');
  const r = a.ctl.reconcile(); await a.ctl.idle();
  assert.strictEqual(r.ops, 1);
  assert.strictEqual((await (await device()).doc(WS + '/teams/T1/tests/t0').get()).data().cmj, 888, 'uzlaşma doğrusunu göndermeli');
  assert.ok(a.screen.trips.some(t => /^incMap:/.test(t)), 'bayrak kapanmalı: ' + JSON.stringify(a.screen.trips));
});

test('denetleyici: iki cihaz AYNI ANDA aynı sporcunun farklı alanlarını değiştirir ve ayrı sporcu ekler → iki ekran da ikisini gösterir', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => !!d.teams); await b.until(d => !!d.teams);
  a.edit(d => { A0(d).name = 'A adı'; d.teams[0].athletes.push({ id: 'ax', name: 'X' }); });
  b.edit(d => { A0(d).position = 'C'; d.teams[0].athletes.push({ id: 'ay', name: 'Y' }); });
  const ok = d => A0(d).name === 'A adı' && A0(d).position === 'C' && ['ax', 'ay'].every(id => d.teams[0].athletes.some(x => x.id === id));
  await a.until(ok); await b.until(ok);
  a.ctl.stop(); b.ctl.stop();
});

test('denetleyici: ekranda GÖNDERİLMEMİŞ düzenleme varken öbür cihazdan güncelleme gelir → yerel düzenleme ezilmez, gönderilir', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => !!d.teams); await b.until(d => !!d.teams);
  b.edit(d => { d.exercises[0].name = 'B yerel'; }, false);   // B yazdı ama henüz göndermedi
  a.edit(d => { A0(d).position = 'SF'; });                     // A'nın güncellemesi B'ye gelir
  await b.until(d => A0(d).position === 'SF' && d.exercises[0].name === 'B yerel');
  await a.until(d => d.exercises[0].name === 'B yerel');       // B'nin düzenlemesi A'ya da ulaştı
  a.ctl.stop(); b.ctl.stop();
});

test('denetleyici: veri daha yeni bir biçimle (_fmt) yazılmışsa ne okunur ne yazılır, hata bildirilir', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl();
  await a.until(d => same(d.teams, data.teams));
  /* "gelecekteki" bir sürüm kök belgeyi kendi biçimiyle yazar */
  await SM.smWrite(await device(), WS, [{ op: 'update', path: '', fields: [{ path: ['_fmt'], value: 99 }, { path: ['interval'], value: { yeni: true } }] }], K('alice'));
  const t0 = Date.now(); while (!a.screen.errors.length && Date.now() - t0 < 10000) await new Promise(r => setTimeout(r, 50));
  assert.strictEqual(a.screen.errors[0] && a.screen.errors[0].code, 'newer-format');
  assert.ok(!a.screen.data.interval.yeni, 'yeni biçimdeki veri ekrana konmamalı');
  a.edit(d => { d.exercises[0].name = 'eski sürümden'; });
  await a.ctl.idle();
  const c = watch(await device());
  await c.until(d => d.interval && d.interval.yeni === true);
  await new Promise(r => setTimeout(r, 300));
  const back = await c.until(() => true);
  assert.strictEqual(back.exercises[0].name, 'Squat', 'eski sürüm yazmamalı');
  c.off(); a.ctl.stop();
});

test('denetleyici: silinmiş seansa düzenleme → not düşer, öbür değişiklikler kalır', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => !!d.teams); await b.until(d => !!d.teams);
  b.ctl.stop();                                                // B çevrimdışı gibi: güncelleme almıyor
  a.edit(d => { d.teams[0].days[D(3)].sessions = []; });
  await a.ctl.idle();
  b.edit(d => { d.teams[0].days[D(3)].sessions[0].name = 'x'; d.exercises[1].name = 'RDL 2'; });
  await b.ctl.idle();
  if (b.screen.notes !== 1) throw new Error('not bekleniyordu, notes=' + b.screen.notes);
  const c = await deviceCtl();
  await c.until(d => d.teams[0].days[D(3)].sessions.length === 0 && d.exercises[1].name === 'RDL 2');
  a.ctl.stop(); c.ctl.stop();
});

/* ── Senkron analizi S2: kapsamlı yazım (scopeWrite) ve toplu silme sigortası (delGuard) ─────────────── */
const A1 = d => d.teams[0].athletes.find(a => a.id === 'a1');
test('scopeWrite gölge (bayrak kapalı): her gönderimde kapsamlı fark tam farkla birebir aynı', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  a.editS(d => upAth(d, 'a1', x => ({ tests: x.tests.map(t => ({ ...t, cmj: 55 })) }))); await a.ctl.idle();
  a.editS(d => upDay(d, D(1), x => ({ sessions: x.sessions.map(s => ({ ...s, name: 'Gün 1' })) }))); await a.ctl.idle();
  a.editS(d => upTeam(d, t => ({ athletes: t.athletes.filter(x => x.id !== 'a2') }))); await a.ctl.idle();
  a.editS(d => ({ ...d, exercises: d.exercises.concat([{ id: 'e2', name: 'Hip Thrust' }]) })); await a.ctl.idle();
  // Takımın tamamı kurulur (her nesne yeni) ve yeni bir park edilmiş sezon günü eklenir: yeni birimler de kapsamın içinde.
  a.edit(d => { d.teams[0].seasons.push({ id: 'S9' }); d.teams[0].seasonData = { S9: { setup: { teamName: 'Eski' }, days: { '2025-05-01': { date: '2025-05-01', dailyNotes: '', sessions: [{ id: 's9', name: 'Eski', blocks: [] }] } }, weekOverrides: {} } }; });
  await a.ctl.idle();
  await b.until(d => d.teams[0].athletes.length === 2 && d.exercises.length === 3 && d.teams[0].days[D(1)].sessions[0].name === 'Gün 1' && A1(d).tests[0].cmj === 55
    && d.teams[0].seasonData && d.teams[0].seasonData.S9);
  const sa = a.ctl.stats();
  assert.ok(sa.scSh >= 5, 'her gönderim gölgede sınanmalı: ' + JSON.stringify(sa));
  assert.strictEqual(sa.scMiss, 0, JSON.stringify(a.screen.shadows));
  assert.strictEqual(sa.nlSkip, 0, 'normalleştirme yokken kapsam dışına yazım olmamalı: ' + JSON.stringify(a.screen.shadows));
  assert.strictEqual(sa.scFall, 0, 'kapsam her düzenlemede çıkarılmalı: ' + JSON.stringify(sa));
  assert.strictEqual(sa.scN, 0, 'bayrak kapalıyken buluta tam fark gider');
  a.ctl.stop(); b.ctl.stop();
});

test('scopeWrite açık: iki cihaz aynı anda farklı sporculara, günlere, kütüphaneye yazar → hepsi kalır, ekranlar ve sunucu birebir', async () => {
  const data = sample(); await start(data);
  const F = { scopeWrite: true };
  const a = await deviceCtl('alice', undefined, F), b = await deviceCtl('alice', undefined, F);
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  for (let i = 0; i < 5; i++) {
    a.editS(d => upAth(d, 'a0', x => ({ tests: x.tests.map(t => ({ ...t, cmj: 60 + i })) })));
    b.editS(d => upAth(d, 'a1', () => ({ position: 'P' + i })));
    a.editS(d => upDay(d, D(0), () => ({ dailyNotes: 'A' + i })));
    b.editS(d => ({ ...d, exercises: d.exercises.map((e, j) => j === 0 ? { ...e, name: 'B' + i } : e) }));
    await Promise.all([a.ctl.idle(), b.ctl.idle()]);
  }
  const fin = d => A0(d).tests[0].cmj === 64 && A1(d).position === 'P4' && d.teams[0].days[D(0)].dailyNotes === 'A4' && d.exercises[0].name === 'B4';
  await a.until(fin); await b.until(fin);
  await a.until(() => a.screen.status === 'synced'); await b.until(() => b.screen.status === 'synced');
  assert.ok(same(a.screen.data, b.screen.data), 'iki ekran birebir aynı olmalı');
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.ok(sa.scN + sb.scN >= 10, 'gönderimler kapsamlı yapılmalı: ' + JSON.stringify([sa, sb]));
  assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  // Onarım ağı: boşta tam karşılaştırma hiçbir fark bulmaz (kapsam hiçbir değişikliği kaçırmadı).
  assert.strictEqual(a.ctl.reconcile().ops, 0); assert.strictEqual(b.ctl.reconcile().ops, 0);
  const c = await deviceCtl(); await c.until(fin); assert.ok(same(c.screen.data.teams, a.screen.data.teams), 'sunucu ekranla aynı olmalı');
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

test('scopeWrite açık: ekran veriyi YERİNDE değiştirirse kapsam kaçırır, onarım ağı bulur ve gönderir, bayrak kapanır', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, { scopeWrite: true });
  await a.until(d => same(d.teams, data.teams));
  a.editS(d => upAth(d, 'a1', () => ({ position: 'C' })));
  A0(a.screen.data).name = 'Yerinde';                       // hata: nesne yerinde değişti, kimlik aynı
  const r = a.ctl.reconcile(); await a.ctl.idle();         // arada olay işlenmeden (yankı ekranı değiştirmeden)
  assert.ok(r.ops >= 1, 'onarım ağı farkı bulmalı');
  assert.ok(a.screen.trips.some(t => t.startsWith('scopeWrite:')), JSON.stringify(a.screen.trips));
  const c = await deviceCtl(); await c.until(d => A0(d).name === 'Yerinde' && A1(d).position === 'C');
  a.ctl.stop(); c.ctl.stop();
});

/* 6 seans + 3 test + 2 egzersiz = 11 ana kayıt (üst kayıtları duruyor) → sigorta eşiği (10) aşılır. */
const wipe = d => ({ ...upTeam(d, t => ({ days: Object.fromEntries(Object.entries(t.days).map(([k, x]) => [k, { ...x, sessions: [] }])),
  athletes: t.athletes.map(x => ({ ...x, tests: [] })) })), exercises: [] });
test('delGuard gölge (bayrak kapalı): toplu silme gönderilir, yalnızca bildirilir', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl();
  await a.until(d => same(d.teams, data.teams));
  a.editS(wipe); await a.ctl.idle();
  const s = a.ctl.stats();
  assert.strictEqual(s.gN, 1); assert.strictEqual(s.gHeld, 0);
  assert.deepStrictEqual(a.screen.holds, []);
  assert.ok(a.screen.shadows.some(x => x.startsWith('delGuard:') && x.includes('11 kayıt')), JSON.stringify(a.screen.shadows));
  assert.strictEqual((await (await device()).doc(WS + '/exercises/e0').get()).exists, false, 'bayrak kapalıyken silme gider');
  a.ctl.stop();
});

test('delGuard açık: 11 kaydı birden silen gönderim tutulur; tutulurken gelen düzenleme görünür; "geri al" ekranı buluta döndürür, "gönder" siler', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, { delGuard: true }), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  a.editS(wipe); await a.ctl.idle();
  assert.strictEqual(a.screen.holds.length, 1); assert.strictEqual(a.screen.holds[0].n, 11);
  assert.strictEqual(a.ctl.held().n, 11);
  assert.strictEqual(a.screen.status, 'syncing', 'tutulan değişiklik gönderilmiş sayılmaz');
  // Tutulurken başka cihazın düzenlemesi gelir: ekranda silme durur, gelen düzenleme de görünür; sunucuda hiçbir şey silinmez.
  b.edit(d => { A0(d).position = 'SF'; });
  await a.until(d => A0(d).position === 'SF');
  assert.strictEqual(a.screen.data.exercises.length, 0, 'tutulan silme ekranda kalmalı');
  await a.ctl.idle();
  assert.ok((await (await device()).doc(WS + '/exercises/e0').get()).exists, 'tutulurken hiçbir şey silinmemeli');
  // Geri al: ekran buluttaki hâle döner (b'nin düzenlemesi dahil).
  a.ctl.release(false);
  await a.until(d => d.exercises.length === 2 && d.teams[0].days[D(0)].sessions.length === 1 && A0(d).tests.length === 1 && A0(d).position === 'SF');
  assert.strictEqual(a.ctl.held(), null);
  await a.until(() => a.screen.status === 'synced');
  // Aynı silme yeniden: bu kez gönder.
  a.editS(wipe); await a.ctl.idle();
  assert.strictEqual(a.screen.holds.length, 2);
  a.ctl.release(true); await a.ctl.idle();
  await b.until(d => d.exercises.length === 0 && d.teams[0].days[D(0)].sessions.length === 0 && A0(d).tests.length === 0 && A0(d).position === 'SF');
  assert.deepStrictEqual(a.screen.errors, []);
  assert.strictEqual(a.ctl.stats().gHeld, 2);
  a.ctl.stop(); b.ctl.stop();
});

/* ── Senkron analizi S3: belge başına okuma (incRead) ───────────────────────── */
test('incRead gölge (bayrak kapalı): her gelen olayda artımlı okuma tam kurulumla birebir aynı', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  a.editS(d => upAth(d, 'a1', x => ({ tests: x.tests.map(t => ({ ...t, cmj: 41 })) }))); await a.ctl.idle();
  a.editS(d => upDay(d, D(1), x => ({ sessions: x.sessions.map(s => ({ ...s, name: 'Gün 1' })) }))); await a.ctl.idle();
  a.editS(d => upTeam(d, t => ({ setup: { ...t.setup, teamName: 'Yeni ad' } }))); await a.ctl.idle();
  a.editS(d => upTeam(d, t => ({ athletes: t.athletes.filter(x => x.id !== 'a2').concat([{ id: 'a9', name: 'Yeni', tests: [] }]) }))); await a.ctl.idle();
  a.editS(d => ({ ...d, exercises: d.exercises.concat([{ id: 'e2', name: 'Hip Thrust' }]), interval: { work: 30 } })); await a.ctl.idle();
  await b.until(d => d.exercises.length === 3 && d.interval && d.interval.work === 30 && d.teams[0].athletes.some(x => x.id === 'a9')
    && d.teams[0].setup.teamName === 'Yeni ad' && d.teams[0].days[D(1)].sessions[0].name === 'Gün 1' && A1(d).tests[0].cmj === 41);
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.ok(sb.rdSh >= 5, 'gelen her olay gölgede sınanmalı: ' + JSON.stringify(sb));
  assert.strictEqual(sa.rdMiss + sb.rdMiss, 0, JSON.stringify(a.screen.shadows.concat(b.screen.shadows)));
  assert.strictEqual(sa.rdFall + sb.rdFall, 0, 'yapı değişmedikçe artımlı okuma tam yola düşmemeli: ' + JSON.stringify([sa, sb]));
  assert.strictEqual(sa.rdN + sb.rdN, 0, 'bayrak kapalıyken ekrana tam kurulum konur');
  a.ctl.stop(); b.ctl.stop();
});

test('incRead açık: iki cihaz aynı anda farklı yerlere yazar → hepsi kalır; değişmeyen sporcu aynı nesne; boşta tam karşılaştırma fark bulmaz', async () => {
  const data = sample(); await start(data);
  const F = { incRead: true };
  const a = await deviceCtl('alice', undefined, F), b = await deviceCtl('alice', undefined, F);
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  const a2b = b.screen.data.teams[0].athletes.find(x => x.id === 'a2');
  for (let i = 0; i < 4; i++) {
    a.editS(d => upAth(d, 'a0', x => ({ tests: x.tests.map(t => ({ ...t, cmj: 60 + i })) })));
    b.editS(d => upAth(d, 'a1', () => ({ position: 'P' + i })));
    a.editS(d => upDay(d, D(0), () => ({ dailyNotes: 'A' + i })));
    b.editS(d => ({ ...d, exercises: d.exercises.map((e, j) => j === 0 ? { ...e, name: 'B' + i } : e) }));
    await Promise.all([a.ctl.idle(), b.ctl.idle()]);
  }
  const fin = d => A0(d).tests[0].cmj === 63 && A1(d).position === 'P3' && d.teams[0].days[D(0)].dailyNotes === 'A3' && d.exercises[0].name === 'B3';
  await a.until(fin); await b.until(fin);
  await a.until(() => a.screen.status === 'synced'); await b.until(() => b.screen.status === 'synced');
  assert.ok(same(a.screen.data, b.screen.data), 'iki ekran birebir aynı olmalı');
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.ok(sa.rdN >= 2 && sb.rdN >= 2, 'gelen olaylar artımlı okunmalı: ' + JSON.stringify([sa, sb]));
  assert.ok(b.screen.data.teams[0].athletes.find(x => x.id === 'a2') === a2b, 'hiç değişmeyen sporcu aynı nesne kalmalı');
  assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  assert.ok(!a.ctl.reconcile().read && !b.ctl.reconcile().read, 'onarım ağı ekranı tam kurulumla aynı bulmalı');
  assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  const c = await deviceCtl(); await c.until(fin); assert.ok(same(c.screen.data.teams, a.screen.data.teams), 'sunucu ekranla aynı olmalı');
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

test('incRead açık: onaylanmamış yerel yazım taşıyan belge ekrana konmaz, sunucunun onayı gelince konur (başkasının aynı belgedeki değişikliği dahil)', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, { incRead: true }), b = await deviceCtl();
  await a.until(d => same(d.teams, data.teams)); await b.until(d => same(d.teams, data.teams));
  await a.fs.disableNetwork();
  a.editS(d => upAth(d, 'a0', () => ({ name: 'Çevrimdışı' })));          // a'da onaylanmamış: a0 belgesi
  await new Promise(r => setTimeout(r, 300));
  assert.ok(a.ctl.stats().rdSkip >= 1, 'kendi onaylanmamış yazımı ekrana yeniden konmamalı: ' + JSON.stringify(a.ctl.stats()));
  assert.strictEqual(A0(a.screen.data).name, 'Çevrimdışı');
  b.editS(d => upAth(upAth(d, 'a0', () => ({ position: 'C' })), 'a1', () => ({ name: 'B adı' }))); await b.ctl.idle();
  await a.fs.enableNetwork();
  const fin = d => A0(d).name === 'Çevrimdışı' && A0(d).position === 'C' && A1(d).name === 'B adı';
  await a.until(fin); await b.until(fin);
  await a.ctl.idle(); await a.until(() => a.screen.status === 'synced');
  assert.deepStrictEqual(a.screen.trips, []);
  assert.ok(!a.ctl.reconcile().read, 'onarım ağı fark bulmamalı');
  assert.ok(same(a.screen.data, b.screen.data), 'iki ekran birebir aynı olmalı');
  a.ctl.stop(); b.ctl.stop();
});

/* ── Senkron analizi S3b: normalleştirme yerelde kalır (normLocal) ─────────────
   Buluttaki belgelerde eski biçim var: takım belgesinde `legacy`, a2'de `pos2` (yeni yeri position), kökte `oldRoot`.
   Okuyan cihaz normalleştirir (migrate gibi). Bayrak açıkken bir gönderim yalnızca kişinin değiştirdiği birimlere gider. */
const NORM = d => {
  delete d.oldRoot;
  (d.teams || []).forEach(t => { delete t.legacy; (t.athletes || []).forEach(a => { if (a.pos2 !== undefined) { a.position = a.pos2; delete a.pos2; } }); });
  return d;
};
const legacyData = () => { const d = sample(); d.oldRoot = 1; d.teams[0].legacy = 1; d.teams[0].athletes[2].pos2 = 'X'; return d; };
const raw = async p => { const s = await (await device()).doc(WS + '/' + (p || SM_ROOT)).get(); return s.exists ? s.data() : null; };
const normScreen = () => NORM(clone(legacyData()));

test('normLocal gölge (bayrak kapalı): ilk düzenleme normalleştirmeyi de yazar (bugünkü davranış), sayılır ve bildirilir', async () => {
  await start(legacyData());
  const a = await deviceCtl('alice', undefined, {}, false, { norm: NORM });
  await a.until(d => same(d.teams, normScreen().teams));
  a.editS(d => upAth(d, 'a0', () => ({ position: 'C' }))); await a.ctl.idle();
  assert.strictEqual((await raw('teams/T1/athletes/a0')).position, 'C');
  assert.strictEqual((await raw('teams/T1/athletes/a2')).pos2, undefined, 'bayrak kapalıyken normalleştirme yazılır');
  const s = a.ctl.stats();
  assert.ok(s.nlSkip >= 1 && s.nlN === 0, JSON.stringify(s));
  assert.ok(a.screen.shadows.some(x => x.startsWith('normLocal:')), JSON.stringify(a.screen.shadows));
  a.ctl.stop();
});

test('normLocal açık: düzenleme yalnızca değişen birime gider; dokunulmayan birimin eski biçimi bulutta kalır; okuyan cihaz aynı ekranı kurar', async () => {
  await start(legacyData());
  const F = { normLocal: true };
  const a = await deviceCtl('alice', undefined, F, false, { norm: NORM }), b = await deviceCtl('alice', undefined, F, false, { norm: NORM });
  await a.until(d => same(d.teams, normScreen().teams)); await b.until(d => same(d.teams, normScreen().teams));
  a.editS(d => upAth(d, 'a0', () => ({ position: 'C' }))); await a.ctl.idle();
  assert.strictEqual((await raw('teams/T1/athletes/a0')).position, 'C');
  assert.strictEqual((await raw('teams/T1/athletes/a2')).pos2, 'X', 'dokunulmayan sporcu yazılmamalı');
  assert.strictEqual((await raw('teams/T1')).legacy, 1, 'dokunulmayan takım belgesi yazılmamalı');
  assert.strictEqual((await raw('')).oldRoot, 1, 'dokunulmayan kök yazılmamalı');
  await b.until(d => A0(d).position === 'C');
  // a2'nin kendisi düzenlenince birimi bütünüyle (normalleştirilmiş) yazılır.
  b.editS(d => upAth(d, 'a2', () => ({ name: 'Yeni' }))); await b.ctl.idle();
  const a2 = await raw('teams/T1/athletes/a2');
  assert.ok(a2.name === 'Yeni' && a2.position === 'X' && a2.pos2 === undefined, JSON.stringify(a2));
  assert.strictEqual((await raw('teams/T1')).legacy, 1);
  // Takım başı düzenlenince takım belgesi normalleşir; kök hâlâ dokunulmadı.
  a.editS(d => upTeam(d, t => ({ setup: { ...t.setup, teamName: 'B' } }))); await a.ctl.idle();
  const t1 = await raw('teams/T1');
  assert.ok(t1.legacy === undefined, JSON.stringify(t1));
  assert.strictEqual((await raw('')).oldRoot, 1);
  const fin = d => A0(d).position === 'C' && d.teams[0].athletes[2].name === 'Yeni' && d.teams[0].setup.teamName === 'B';
  await a.until(fin); await b.until(fin);
  const c = await deviceCtl('alice', undefined, {}, false, { norm: NORM }); await c.until(fin);
  assert.ok(same(c.screen.data, a.screen.data) && same(a.screen.data, b.screen.data), 'yazılan hâl okunduğunda üç ekran birebir aynı');
  const sa = a.ctl.stats(), sb = b.ctl.stats();
  assert.ok(sa.nlN >= 1 && sb.nlN >= 1, JSON.stringify([sa, sb]));
  assert.deepStrictEqual(a.screen.trips.concat(b.screen.trips), []);
  a.ctl.stop(); b.ctl.stop(); c.ctl.stop();
});

test('normLocal + scopeWrite açık: kapsamlı yazım normalleştirme yazmaz; onarım ağı normalleştirmeyi fark saymaz; kapsam çıkmayınca (takım ekleme) yalnızca değişen birimler', async () => {
  await start(legacyData());
  const a = await deviceCtl('alice', undefined, { normLocal: true, scopeWrite: true }, false, { norm: NORM });
  await a.until(d => same(d.teams, normScreen().teams));
  a.editS(d => upDay(d, D(0), () => ({ dailyNotes: 'N' }))); await a.ctl.idle();
  assert.strictEqual((await raw('teams/T1/athletes/a2')).pos2, 'X');
  assert.strictEqual((await raw('teams/T1')).legacy, 1);
  const r = a.ctl.reconcile(); await a.ctl.idle();
  assert.strictEqual(r.ops, 0, 'onarım ağı normalleştirmeyi kaçırılmış değişiklik saymamalı');
  assert.strictEqual((await raw('')).oldRoot, 1);
  // Yerinde değiştirme (kapsamın göremediği) yine bulunur ve yalnızca o birim gönderilir.
  a.editS(d => upAth(d, 'a1', () => ({ position: 'F' })));
  A0(a.screen.data).name = 'Yerinde';
  const r2 = a.ctl.reconcile(); await a.ctl.idle();
  assert.ok(r2.ops >= 1, 'yerinde değişiklik bulunmalı');
  assert.strictEqual((await raw('teams/T1/athletes/a0')).name, 'Yerinde');
  assert.strictEqual((await raw('teams/T1/athletes/a2')).pos2, 'X', 'onarım ağı da normalleştirme yazmamalı');
  // Takım ekleme: kapsam çıkarılamaz → tam fark, değişen birimlerle sınırlanır.
  a.editS(d => ({ ...d, teams: d.teams.concat([{ id: 'T2', setup: { teamName: 'U16' }, days: {}, weekOverrides: {}, staff: [], seasons: [{ id: 'X' }], activeSeasonId: 'X', seasonData: {}, athletes: [] }]) }));
  await a.ctl.idle();
  assert.ok(await raw('teams/T2'), 'yeni takım yazılmalı');
  assert.strictEqual((await raw('teams/T1/athletes/a2')).pos2, 'X');
  assert.strictEqual((await raw('teams/T1')).legacy, 1);
  const c = await deviceCtl('alice', undefined, {}, false, { norm: NORM });
  await c.until(d => d.teams.length === 2 && A0(d).name === 'Yerinde');
  assert.ok(same(c.screen.data, a.screen.data), 'yazılan hâl okunduğunda ekranla aynı');
  a.ctl.stop(); c.ctl.stop();
});

/* ── Senkron analizi S4: yumuşak silme ve çöp kutusu (softDel) ──────────────── */
const SOFT = { softDel: true };
const A2 = d => d.teams[0].athletes.find(a => a.id === 'a2');
test('softDel açık: silinen sporcu çöpe gider (belge durur, işaretli); bayrağı kapalı cihaz da gizler; çöp grubu; geri al iki ekrana döner', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, SOFT), b = await deviceCtl();
  await a.until(d => !!A2(d)); await b.until(d => !!A2(d));
  a.edit(d => { d.teams[0].athletes = d.teams[0].athletes.filter(x => x.id !== 'a2'); });
  await a.ctl.idle();
  await b.until(d => !A2(d) && d.teams[0].athletes.length === 2);
  const r = await raw('teams/T1/athletes/a2');
  assert.ok(r && r.name === 'Sporcu 2 ğüş' && r._delG && r._delBy === 'alice' && r._del, 'belge çöpte durmalı: ' + JSON.stringify(r));
  await a.until(() => a.ctl.trash().length === 1 && a.ctl.trash()[0].at != null);
  const g = a.ctl.trash()[0];
  assert.deepStrictEqual([g.items[0].kind, g.items[0].label, g.by], ['athletes', 'Sporcu 2 ğüş', 'alice']);
  assert.ok(g.n >= 2 && g.paths.every(p => p === 'teams/T1/athletes/a2' || /\/(tests|logs|athleteDays|athleteSessions)\//.test(p)), JSON.stringify(g.paths));
  assert.strictEqual(b.ctl.trash().length, 1);
  const res = await a.ctl.restore(g.g);
  assert.ok(res.n === g.paths.length && !res.failed && !res.blocked, JSON.stringify(res));
  await a.until(d => !!A2(d)); await b.until(d => !!A2(d) && same(d.teams, data.teams));
  assert.ok(same(a.screen.data.teams, data.teams), 'geri gelen sporcu silinmeden önceki hâliyle');
  assert.strictEqual((await raw('teams/T1/athletes/a2'))._delG, undefined);
  await a.until(() => a.ctl.trash().length === 0);
  assert.deepStrictEqual([a.screen.errors.length, b.screen.errors.length, a.screen.notes, b.screen.notes], [0, 0, 0, 0]);
  a.ctl.stop(); b.ctl.stop();
});

test('softDel: biri siler, öbürü (çevrimdışı) düzenler → düzenleme reddedilmez, çöpteki kayda işlenir; geri alınınca son hâliyle döner', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, SOFT), b = await deviceCtl('alice', undefined, SOFT);
  await a.until(d => !!A2(d)); await b.until(d => !!A2(d));
  b.ctl.stop();                                                 // B güncelleme almıyor
  a.edit(d => { d.teams[0].athletes = d.teams[0].athletes.filter(x => x.id !== 'a2'); d.teams[0].days[D(3)].sessions = []; });
  await a.ctl.idle();
  b.edit(d => { A2(d).position = 'C'; A2(d).tests[0].cmj = 77; d.teams[0].days[D(3)].sessions[0].name = 'Çöpte düzenlendi'; });
  await b.ctl.idle();
  assert.strictEqual(b.screen.notes, 0, 'silinmiş kayda düzenleme notu düşmemeli');
  assert.strictEqual(b.screen.errors.length, 0);
  const r = await raw('teams/T1/athletes/a2');
  assert.ok(r._delG && r.position === 'C', 'düzenleme çöpteki kayıtta: ' + JSON.stringify(r));
  const c = await deviceCtl();
  await c.until(d => !A2(d) && d.teams[0].days[D(3)].sessions.length === 0);
  await c.until(() => c.ctl.trash().length === 1);
  await c.ctl.restore(c.ctl.trash()[0].g);
  await c.until(d => !!A2(d) && A2(d).position === 'C' && A2(d).tests[0].cmj === 77 && d.teams[0].days[D(3)].sessions[0].name === 'Çöpte düzenlendi');
  await a.until(d => !!A2(d) && A2(d).position === 'C' && d.teams[0].days[D(3)].sessions[0].name === 'Çöpte düzenlendi');
  assert.ok(same(a.screen.data.teams, c.screen.data.teams));
  a.ctl.stop(); c.ctl.stop();
});

test('softDel: kalıcı sil hemen kaldırır; bayrak kapalıyken silme bugünkü gibi kalıcı', async () => {
  const data = sample(); await start(data);
  const a = await deviceCtl('alice', undefined, SOFT);
  await a.until(d => !!A2(d));
  a.edit(d => { d.exercises = d.exercises.filter(x => x.id !== 'e1'); });
  await a.ctl.idle();
  await a.until(() => a.ctl.trash().length === 1);
  const g = a.ctl.trash()[0];
  assert.deepStrictEqual([g.items[0].kind, g.items[0].label], ['exercises', 'RDL']);
  assert.ok((await raw('exercises/e1'))._delG);
  const res = await a.ctl.purge(g.g);
  assert.strictEqual(res.failed, 0);
  assert.strictEqual(await raw('exercises/e1'), null);
  await a.until(() => a.ctl.trash().length === 0);
  a.ctl.stop();
  const h = await deviceCtl();                                  // bayrak kapalı
  await h.until(d => !!A2(d));
  h.edit(d => { d.teams[0].athletes = d.teams[0].athletes.filter(x => x.id !== 'a2'); });
  await h.ctl.idle();
  assert.strictEqual(await raw('teams/T1/athletes/a2'), null);
  assert.strictEqual(h.ctl.trash().length, 0);
  h.ctl.stop();
});

test('softDel + üyeler: koç takımı çöpe atamaz; yöneticinin çöpe attığı takım koçun ekranından gider, geri alınınca döner; üst kaydı çöpteki kayıt önce takım ister', async () => {
  await twoTeams();
  const owner = await deviceCtl('alice', undefined, SOFT), bob = await deviceCtl('bob', ['T1'], SOFT), dave = await deviceCtl('dave', ['*']);
  await owner.until(d => d.teams.length === 2); await bob.until(d => d.teams.length === 1); await dave.until(d => d.teams.length === 2);
  bob.edit(d => { d.teams = []; });
  await bob.ctl.idle();
  assert.ok(bob.screen.errors.some(e => e.code === 'permission-denied'), 'koçun takım silmesi reddedilmeli');
  assert.ok(!(await raw('teams/T1'))._delG);
  bob.ctl.stop();
  const bob2 = await deviceCtl('bob', ['T1'], SOFT);
  await bob2.until(d => d.teams.length === 1);
  // sahip önce T2'nin sporcusunu, sonra T2'yi siler (iki ayrı grup)
  owner.edit(d => { d.teams[1].athletes = []; });
  await owner.ctl.idle();
  owner.edit(d => { d.teams = d.teams.filter(t => t.id !== 'T2'); });
  await owner.ctl.idle();
  await dave.until(d => d.teams.length === 1 && d.teams[0].id === 'T1');
  await owner.until(() => owner.ctl.trash().length === 2);
  const [gT, gA] = owner.ctl.trash();                           // en yeni önce: takım
  assert.deepStrictEqual([gT.items[0].kind, gT.items[0].label, gA.items[0].kind, gA.items[0].label], ['team', 'U16', 'athletes', 'Genç']);
  assert.deepStrictEqual(await owner.ctl.restore(gA.g), { blocked: 'team', label: 'U16' });
  // sahip T1'i çöpe atar: yalnız T1'e erişen koçun tek belge dinleyicisi de gizler
  owner.edit(d => { d.teams = d.teams.filter(t => t.id !== 'T1'); });
  await owner.ctl.idle();
  await bob2.until(d => d.teams.length === 0);
  await owner.until(() => owner.ctl.trash().length === 3);
  await owner.ctl.restore(owner.ctl.trash()[0].g);
  await bob2.until(d => d.teams.length === 1 && A0(d).name === 'Sporcu 0 ğüş');
  await owner.ctl.restore(gT.g);
  await dave.until(d => d.teams.length === 2 && d.teams.find(t => t.id === 'T2').athletes.length === 0);
  await owner.ctl.restore(gA.g);
  await dave.until(d => d.teams.length === 2 && (d.teams.find(t => t.id === 'T2').athletes[0] || {}).name === 'Genç');
  await owner.until(d => d.teams.length === 2 && same(d.teams, dave.screen.data.teams));
  assert.strictEqual(owner.screen.errors.length, 0);
  owner.ctl.stop(); bob2.ctl.stop(); dave.ctl.stop();
});

/* ── Senkron analizi S5: sunucu tarafı içe aktarım (functions/import/logs.js) ─────────────────────────────
   Sunucunun yazdığı, uygulamanın kendi birleştirmesinin (mergeCheckins / liftMerge, aynı kod: applib.js) ekranda
   kuracağıyla birebir aynı olmalı; açık cihazlar yalnızca okur. */
const IMP = require('../../functions/import/logs.js');
const LIB = require('../../functions/import/applib.js');
const TS = ms => fc.firestore.Timestamp.fromMillis(ms);
const T0 = Date.UTC(2026, 10, 12, 7);
const srv = async (kind, id, sub) => { let r; await (await getEnv()).withSecurityRulesDisabled(async c => {
  r = await IMP.importSubmission({ db: c.firestore(), FieldValue: fc.firestore.FieldValue, FieldPath: fc.firestore.FieldPath }, kind, id, sub); }); return r; };
const migrated = () => seed(async s => { await setDoc(doc(s, WS), { name: 'Kulüp', ownerUid: 'alice', schemaVersion: 2, migrated: true }); });
const ci = (kind, athleteId, date, payload, at, extra) => Object.assign({ kind, coachUid: 'alice', teamId: 'T1', athleteId, athleteName: 'Sporcu ' + athleteId.slice(1) + ' ğüş', date, payload, at: TS(at) }, extra || {});
/* Beklenen: uygulamanın gelen kutusu aynı gönderimi ekrandaki veriye işleseydi. */
const expectMerge = (data, docs, lift) => { const t = clone(data.teams[0]); const r = lift ? LIB.liftMerge(t, docs) : LIB.mergeCheckins(t, docs); return r ? r.athletes : t.athletes; };
const strip = o => JSON.parse(JSON.stringify(o));

test('srvImport: iki koç cihazı açıkken gönderim bir kez yazılır; cihazlar yalnız okur; ekran uygulamanın birleştirmesiyle birebir; ikinci işleme hiçbir şey yazmaz', async () => {
  const data = sample(); await start(data); await migrated();
  const a = await deviceCtl(), b = await deviceCtl();
  await a.until(d => !!d.teams); await b.until(d => !!d.teams);
  const w0 = a.ctl.stats().writeN + b.ctl.stats().writeN, before0 = clone(a.screen.data);
  const sr = ci('srpe', 'a1', D(0), { tpRPE: 7, tpDuration: 90, scRPE: 5, scDuration: 30, jGood: 'iyi' }, T0);
  const wl = ci('wellness', 'a1', D(0), { sleep: 4, mentalFatigue: 3, physicalFatigue: 2, soreness: 4, RHR: 52, painMap: { 'Sağ diz': 2 } }, T0 + 1000);
  assert.strictEqual((await srv('checkin', 'c1', sr)).status, 'written');
  assert.strictEqual((await srv('checkin', 'c2', wl)).status, 'written');
  const want = expectMerge(before0, [Object.assign({}, sr), Object.assign({}, wl)]);
  const W = want.find(x => x.id === 'a1');
  for (const dv of [a, b]) await dv.until(d => same(strip(A1(d).srpeLog), strip(W.srpeLog)) && same(strip(A1(d).wellness), strip(W.wellness)));
  assert.strictEqual(A1(a.screen.data).srpeLog.filter(e => e.srcId === 'ci-srpe-a1-' + D(0)).length, 1);
  const bk = await raw('teams/T1/logs/a1_' + D(0).slice(0, 7));
  assert.ok(bk.srpe['k_ci-srpe-a1-' + D(0)], 'sRPE girdisi uygulamanın anahtarıyla: ' + Object.keys(bk.srpe));
  assert.strictEqual(bk._by, 'srv-import');
  // aynı gönderim yeniden (tetikleyici + süpürme): yazım yok
  assert.strictEqual((await srv('checkin', 'c1', sr)).status, 'same');
  assert.strictEqual((await srv('checkin', 'c2', wl)).status, 'same');
  await new Promise(r => setTimeout(r, 600));
  assert.strictEqual(a.ctl.stats().writeN + b.ctl.stats().writeN, w0, 'açık cihazlar içe aktarım için yazmamalı');
  assert.ok(same(a.screen.data.teams, b.screen.data.teams));
  assert.deepStrictEqual([a.screen.errors.length, b.screen.errors.length], [0, 0]);
  a.ctl.stop(); b.ctl.stop();
});

test('srvImport: uygulama kapalıyken işlenir; aynı günün yenisi eskisini değiştirir, eskisi yenisini ezmez; koçun elle düzelttiği alan ve sildiği kayıt korunur', async () => {
  const data = sample(); await start(data); await migrated();
  const w1 = ci('wellness', 'a2', D(0), { sleep: 2, mentalFatigue: 2, physicalFatigue: 2, soreness: 2 }, T0);
  assert.strictEqual((await srv('checkin', 'w1', w1)).status, 'written');           // hiçbir cihaz açık değil
  const a = await deviceCtl();
  await a.until(d => A2(d).wellness.some(w => w.srcId === 'ci-w-a2-' + D(0) && w.sleep === 2));
  // koç uykuyu elle düzeltir
  a.edit(d => { const w = A2(d).wellness.find(x => x.srcId === 'ci-w-a2-' + D(0)); w.sleep = 5; w.manualEdits = ['sleep']; });
  await a.ctl.idle();
  const w2 = ci('wellness', 'a2', D(0), { sleep: 3, mentalFatigue: 4, physicalFatigue: 4, soreness: 4 }, T0 + 60000);
  assert.strictEqual((await srv('checkin', 'w2', w2)).status, 'written');
  await a.until(d => { const w = A2(d).wellness.find(x => x.srcId === 'ci-w-a2-' + D(0)); return w && w.mentalFatigue === 4 && w.sleep === 5; });
  assert.strictEqual(A2(a.screen.data).wellness.filter(x => x.srcId === 'ci-w-a2-' + D(0)).length, 1);
  assert.strictEqual((await srv('checkin', 'w1', w1)).status, 'same', 'eski gönderim yenisini ezmez');
  // koç bir sRPE kaydını siler (mezar taşı): sunucu geri getirmez
  const s1 = ci('srpe', 'a2', D(-3), { tpRPE: 6, tpDuration: 60 }, T0 - 3 * 864e5);
  assert.strictEqual((await srv('checkin', 's1', s1)).status, 'written');
  await a.until(d => A2(d).srpeLog.some(e => e.srcId === 'ci-srpe-a2-' + D(-3)));
  a.edit(d => { const x = A2(d); x.srpeLog = x.srpeLog.filter(e => e.srcId !== 'ci-srpe-a2-' + D(-3)); x.deletedSrpeSrcIds = ['ci-srpe-a2-' + D(-3)]; });
  await a.ctl.idle();
  assert.strictEqual((await srv('checkin', 's1b', Object.assign({}, s1, { at: TS(T0) }))).status, 'same');
  await new Promise(r => setTimeout(r, 500));
  assert.ok(!A2(a.screen.data).srpeLog.some(e => e.srcId === 'ci-srpe-a2-' + D(-3)));
  const c = await deviceCtl();
  await c.until(d => same(d.teams, a.screen.data.teams));
  assert.strictEqual(a.screen.errors.length, 0);
  a.ctl.stop(); c.ctl.stop();
});

test('srvImport: lift günlüğü (iç içe diziler) uygulamanın birleştirmesiyle aynı; aynı gün + planın yenisi eskisinin yerine; eski düzendeki hesap atlanır', async () => {
  const data = sample(); await start(data);
  const L1 = { coachUid: 'alice', teamId: 'T1', athleteId: 'a0', date: D(0), planId: 'p1', at: TS(T0), note: 'ok',
    ex: [{ k: 'sq', n: 'Squat', pl: { s: '3', r: '5', kg: 100 }, s: [{ kg: 100, r: 5, p: 8 }, { kg: 102.5, r: 5 }] }] };
  assert.deepStrictEqual(await srv('lift', 'L1', L1), { status: 'skip', reason: 'legacy' });
  await migrated();
  const a = await deviceCtl();
  await a.until(d => !!d.teams);
  const before1 = clone(a.screen.data);
  assert.strictEqual((await srv('lift', 'L1', L1)).status, 'written');
  const want1 = expectMerge(before1, [Object.assign({ _docId: 'L1' }, L1)], true).find(x => x.id === 'a0').liftLog;
  await a.until(d => same(strip(A0(d).liftLog || []), strip(want1)));
  const L2 = Object.assign({}, L1, { at: TS(T0 + 3600e3), ex: [{ k: 'sq', n: 'Squat', s: [{ kg: 105, r: 3 }] }] });
  const before = clone(a.screen.data);
  assert.strictEqual((await srv('lift', 'L2', L2)).status, 'written');
  const want2 = expectMerge(before, [Object.assign({ _docId: 'L2' }, L2)], true).find(x => x.id === 'a0').liftLog;
  await a.until(d => same(strip(A0(d).liftLog), strip(want2)) && A0(d).liftLog.length === 1);
  assert.strictEqual((await srv('lift', 'L1', L1)).status, 'same', 'eski günlük yenisini ezmez');
  const bk = await raw('teams/T1/logs/a0_' + D(0).slice(0, 7));
  assert.deepStrictEqual(Object.keys(bk.lift), ['k_L2']);
  a.ctl.stop();
});

test('srvImport: cihazda gönderilmemiş düzenleme varken içe aktarım → ikisi de kalır; çöpteki sporcuya gelen gönderim çöpte bekler, geri alınınca görünür', async () => {
  const data = sample(); await start(data); await migrated();
  const a = await deviceCtl('alice', undefined, SOFT);
  await a.until(d => !!A1(d));
  a.edit(d => { A1(d).position = 'SF'; A1(d).srpeLog.push({ id: 'man1', date: D(1), scRPE: 4 }); });
  const r = await srv('checkin', 'x1', ci('srpe', 'a1', D(1), { tpRPE: 8, tpDuration: 45 }, T0));
  assert.strictEqual(r.status, 'written');
  await a.until(d => A1(d).position === 'SF' && A1(d).srpeLog.some(e => e.id === 'man1') && A1(d).srpeLog.some(e => e.srcId === 'ci-srpe-a1-' + D(1)));
  await a.ctl.idle();
  const c = await deviceCtl();
  await c.until(d => same(d.teams, a.screen.data.teams));
  c.ctl.stop();
  // çöpteki sporcu
  a.edit(d => { d.teams[0].athletes = d.teams[0].athletes.filter(x => x.id !== 'a1'); });
  await a.ctl.idle();
  await a.until(() => a.ctl.trash().length === 1);
  assert.strictEqual((await srv('checkin', 'x2', ci('wellness', 'a1', D(2), { sleep: 4 }, T0 + 5000))).status, 'written');
  assert.ok((await raw('teams/T1/logs/a1_' + D(2).slice(0, 7)))._delG, 'çöpteki sporcunun kovası çöpte kalır');
  await new Promise(r => setTimeout(r, 400));
  assert.ok(!A1(a.screen.data));
  await a.ctl.restore(a.ctl.trash()[0].g);
  await a.until(d => !!A1(d) && A1(d).wellness.some(w => w.srcId === 'ci-w-a1-' + D(2)) && A1(d).position === 'SF');
  assert.strictEqual(a.screen.errors.length, 0);
  a.ctl.stop();
});

/* ── Faz 5: kulüp üyeleri ────────────────────────────────────────────────── */
async function twoTeams() {
  const data = sample();
  data.teams.push({ id: 'T2', setup: { teamName: 'U16' }, days: {}, weekOverrides: {}, staff: [], seasons: [{ id: 'X' }], activeSeasonId: 'X', seasonData: {},
    athletes: [{ id: 'u1', name: 'Genç', tests: [], injuries: [], measurements: [], wellness: [], srpeLog: [], nightLog: [], liftLog: [], days: {} }] });
  await start(data);
  await seed(async s => {
    await setDoc(doc(s, 'workspaces/alice/members/bob'), { uid: 'bob', role: 'coach', teams: ['T1'] });
    await setDoc(doc(s, 'workspaces/alice/members/dave'), { uid: 'dave', role: 'admin', teams: ['*'] });
  });
  return data;
}

test('üye: yalnız T1\'e erişen antrenör yalnız T1\'i görür, düzenler; düzenlemesi sahibe gelir', async () => {
  await twoTeams();
  const owner = await deviceCtl('alice'), bob = await deviceCtl('bob', ['T1']);
  await owner.until(d => d.teams.length === 2);
  await bob.until(d => d.teams.length === 1 && d.teams[0].id === 'T1');
  if (bob.screen.errors.length) throw new Error('beklenmeyen hata: ' + bob.screen.errors[0].code);
  bob.edit(d => { A0(d).position = 'C'; });
  await owner.until(d => A0(d).position === 'C' && d.teams.length === 2);
  await bob.ctl.idle();
  if (bob.screen.errors.length) throw new Error('yazımda hata: ' + bob.screen.errors[0].code);
  owner.ctl.stop(); bob.ctl.stop();
});

test('üye: yönetici bütün takımları görür', async () => {
  await twoTeams();
  const dave = await deviceCtl('dave', ['*']);
  await dave.until(d => d.teams.length === 2 && d.teams[1].athletes[0].name === 'Genç');
  dave.ctl.stop();
});

test('üye: izleyicinin yazımı reddedilir ve bildirilir, veri değişmez', async () => {
  await twoTeams();
  const carol = await deviceCtl('carol', ['*']);
  await carol.until(d => d.teams.length === 2);
  carol.edit(d => { d.exercises[0].name = 'izinsiz'; });
  await carol.ctl.idle();
  if (!carol.screen.errors.some(e => e.code === 'permission-denied')) throw new Error('reddedilme bildirilmedi');
  const owner = await deviceCtl('alice');
  await owner.until(d => d.exercises[0].name === 'Squat');
  carol.ctl.stop(); owner.ctl.stop();
});
