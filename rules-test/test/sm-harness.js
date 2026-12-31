/* Senkron testlerinin ortak yardımcıları (store-io.test.js, nclient.test.js).
   src/app/468-store-map.jsx'teki <store-map> ve <store-io> bölümleri burada yüklenir; "cihaz", gerçek
   denetleyiciyle (smController) çalışan ve ekranı düz bir nesne olan bir istemcidir. */
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const fc = require('firebase/compat/app');
require('firebase/compat/firestore');
const { as } = require('./env');
const src = fs.readFileSync(path.join(__dirname, '..', '..', 'src', 'app', '468-store-map.jsx'), 'utf8');
const cut = (a, b) => src.slice(src.indexOf(a), src.indexOf(b));
// eslint-disable-next-line no-new-func
const SM = new Function(cut('/* <store-map>', '/* </store-map> */') + cut('/* <store-io>', '/* </store-io> */')
  + '; return { smToDocs, smFromDocs, smDiff, smCanon, smWrite, smListen, smController, smGuard, smMigId, SM_ROOT };')();
const SM_ROOT = SM.SM_ROOT;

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

/* ── denetleyici: iki cihaz, her birinin kendi "ekranı" ─────────────────────── */
/* opt.norm: okurken normalleştirme (migrate yerine; belirlenimci, kendi sonucuna uygulanınca değiştirmez). Verilince
   belge başına okuyucu (mig) verilmez: okuyucu bu normalleştirmeyi bilmez. */
async function deviceCtl(uid = 'alice', teams, flags, reactQ, opt = {}) {
  const screen = { data: null, status: '', notes: 0, errors: [], shadows: [], trips: [], holds: [], q: reactQ ? [] : null, applies: 0 };
  let ctl = null;
  const fsx = opt.fs || await device(uid);
  ctl = SM.smController(Object.assign({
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
  }, opt.extra));   // opt.extra: bekçinin seçenekleri (listenError, outbox)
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

module.exports = { SM, SM_ROOT, WS, K, device, clone, D, sample, watch, same, start, opsFrom, deviceCtl, upTeam, upAth, upDay, A0 };
