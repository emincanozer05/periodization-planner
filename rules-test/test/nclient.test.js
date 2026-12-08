/* Senkron analizi S6 (§5.9): N istemcili rastgele senaryo testi.

   Emulator'deki GERÇEK Firestore'a (kurallar devrede) aynı hesabın 4 koç cihazı ve bir izleyici (viewer) bağlanır.
   Her cihaz uygulamanın gerçek denetleyicisiyle (468 → smController) çalışır. Her tohumda cihazların bayrakları
   (S2–S4 ve hız planının bayrakları) ve denetleyiciye haberin gecikip gecikmediği rastgele seçilir: uygulamada veri
   depoda hemen değişir (445, S1), denetleyiciye haber ise çizimden sonra bir efektte gider (455 → changed); arada
   gelen bulut olayı düzenlemeyi henüz gönderilmemiş hâlde görür.
   Yumuşak silme (softDel) hepsinde açık: pilotun hedef ayarı. Cihazlar rastgele anlarda, birbirini beklemeden:
   - alan düzenler (sporcu adı / pozisyonu, test değeri, seans adı / süresi, egzersiz adı),
   - kayıt ekler (sporcu, egzersiz, seans, test, wellness girdisi),
   - kayıt siler (sporcu, egzersiz, seans → çöp kutusu), çöpten geri alır,
   - ağını kapatıp açar (disableNetwork / enableNetwork; çevrimdışı düzenleme kuyrukta bekler).

   Sonunda değişmezler (§5.9):
   G2  bütün cihazlar (izleyici dahil) ve sunucuyu yeni açan bir cihaz birebir aynı veriyi görür;
   G1  her alanın son değeri ona yazılmış değerlerden biridir ve o değeri yazan cihazın o alana son yazdığıdır
       (onaylanan her yazım ya son değerdir ya da daha sonraki bir yazımla ezilmiştir; eski bir değer geri gelmez),
       hiç yazılmamış alan ilk değerindedir; eklenen her liste girdisi tam bir kez vardır;
   G5  ekrandan kaybolan her kayıt silinmişti ve çöp kutusunda durur; çöp boşaltılınca (geri al) her kayıt döner;
   G6  düzenleme başına iş bütçesi aşılmaz (gönderim başına belge ve süre).
   Ayrıca hiçbir cihazda hata, onarım ağı kapanması ya da toplu silme tutması olmaz.

   Tohumlar: NCLIENT_SEEDS (varsayılan 1,2,3), adım: NCLIENT_STEPS (varsayılan 80). Uzun koşu:
   NCLIENT_SEEDS=1,2,3,4,5,6,7,8 NCLIENT_STEPS=200 npm test -- (ya da yalnız bu dosya). Kalan bir tohum aynı
   tohumla birebir aynı işlem sırasını üretir (zamanlama dışında); günlükteki işlem listesi tanıyı kolaylaştırır. */
const { test, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const { setDoc, doc } = require('firebase/firestore');
const { getEnv, seed } = require('./env');
const { SM, WS, D, sample, same, start, deviceCtl, device, upTeam, upAth, upDay } = require('./sm-harness');

/* NCLIENT_TRACE=<yol parçası>: her cihazın o yola yaptığı her yazım (set / merge / update / delete) adım numarasıyla günlüğe
   düşer (tanı: hangi cihaz, hangi adımda, ne yazdı). */
const TRACE = process.env.NCLIENT_TRACE || '';
function traceWrites(dv, log, stepOf) {
  if (!TRACE) return;
  const ob = dv.fs.batch.bind(dv.fs), short = v => JSON.stringify(v, (k, x) => (k === '_at' || k === '_del' ? undefined : x)).slice(0, 200);
  dv.fs.batch = () => {
    const b = ob(), wrap = (n, f) => (ref, ...args) => {
      if (ref.path.includes(TRACE)) log.push(`  [yazım ${stepOf()}] ${dv.name}${dv.offline ? '(çevrimdışı)' : ''} ${n} ${ref.path.split('/').slice(2).join('/')} ${n === 'update' ? short(args.filter((x, i) => i % 2 === 1 && typeof x !== 'object' || (x && !x._methodName && !x.segments))) : short(args[0])}${args[1] && args[1].merge ? ' (merge)' : ''}`);
      return f.call(b, ref, ...args);
    };
    b.set = wrap('set', b.set); b.update = wrap('update', b.update); b.delete = wrap('delete', b.delete);
    return b;
  };
}

const SEEDS = (process.env.NCLIENT_SEEDS || '1,2,3').split(',').map(Number).filter(n => Number.isFinite(n) && n > 0);
const STEPS = Number(process.env.NCLIENT_STEPS) || 80;
const COACHES = 4;
const PERF = ['metaSkip', 'echoSkip', 'pipeWrite', 'staleEcho', 'incMap', 'scopeWrite', 'incRead', 'delGuard'];
/* G6 bütçesi: cihaz başına gönderim başına ortalama belge (tek alan düzenlemesi 1 belge; sporcu silmek sporcu + testleri +
   günlük kovaları…) ve en uzun gönderim süresi (CI makinesi için geniş). Ölçülen: ortalama 1,0–1,3 belge, en uzun ≤ 7 ms. */
const MAX_OPS_PER_FLUSH = 4, MAX_FLUSH_MS = 400;

before(getEnv);
beforeEach(async () => {
  try { await (await getEnv()).clearFirestore(); } catch (e) { await new Promise(r => setTimeout(r, 500)); await (await getEnv()).clearFirestore(); }
  await seed(async s => {
    await setDoc(doc(s, 'workspaces/alice'), { name: 'Kulüp', ownerUid: 'alice', schemaVersion: 2 });
    await setDoc(doc(s, 'workspaces/alice/members/alice'), { uid: 'alice', role: 'owner', teams: ['*'] });
    await setDoc(doc(s, 'workspaces/alice/members/carol'), { uid: 'carol', role: 'viewer', teams: ['*'] });
  });
});
/* Senaryo nasıl biterse bitsin cihazlar kapanır: çevrimdışı kuyruğunda yazım kalmış bir cihaz açık kalırsa sonraki
   tohumun verisine yazar (ve süreç bitmez). */
const open = [];
afterEach(async () => {
  for (const dv of open.splice(0)) {
    clearTimeout(dv.tick);
    try { dv.ctl.stop(); } catch (e) { /* */ }
    try { await dv.fs.terminate(); } catch (e) { /* */ }
  }
});
after(async () => (await getEnv()).cleanup());

/* mulberry32: tohumlu, belirlenimci. */
function rng(s) {
  let a = s >>> 0;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const withTimeout = (p, ms, what) => Promise.race([p, sleep(ms).then(() => { throw new Error('zaman aşımı: ' + what); })]);

const T = d => d.teams[0];
const athOf = (d, id) => T(d).athletes.find(a => a.id === id);
const sesOf = (d, dk, id) => { const day = T(d).days[dk]; return day && (day.sessions || []).find(s => s.id === id); };
const exOf = (d, id) => (d.exercises || []).find(e => e.id === id);
const REC_PATH = { ath: id => 'teams/T1/athletes/' + id, ex: id => 'exercises/' + id, ses: id => 'teams/T1/sessions/' + id };
const recLive = (d, r) => r.kind === 'ath' ? !!athOf(d, r.id) : r.kind === 'ex' ? !!exOf(d, r.id) : !!sesOf(d, r.dk, r.id);

/* İki ekranın farkı, kayıt kayıt (tanı için): en çok 6 kayıt, kısa. */
function diffOf(a, b) {
  const parts = d => {
    const m = new Map();
    (d.exercises || []).forEach(e => m.set('ex:' + e.id, e));
    T(d).athletes.forEach(x => m.set('ath:' + x.id, x));
    Object.entries(T(d).days).forEach(([dk, day]) => { m.set('day:' + dk, { ...day, sessions: undefined }); (day.sessions || []).forEach(z => m.set('ses:' + z.id, z)); });
    const { athletes, days, ...rest } = T(d); m.set('team', rest);
    return m;
  };
  const pa = parts(a), pb = parts(b), out = [];
  new Set([...pa.keys(), ...pb.keys()]).forEach(k => {
    const x = pa.get(k), y = pb.get(k);
    if (x && y && SM.smCanon(x) === SM.smCanon(y)) return;
    if (!x || !y) { out.push(`${k}: ${x ? 'var' : 'YOK'} ≠ ${y ? 'var' : 'YOK'}`); return; }
    const cx = SM.smCanon(x), cy = SM.smCanon(y); let i = 0; while (i < cx.length && cx[i] === cy[i]) i++;
    out.push(`${k} @${i}: …${cx.slice(Math.max(0, i - 60), i + 80)} ≠ …${cy.slice(Math.max(0, i - 60), i + 80)}`);
  });
  return out.length ? out.slice(0, 6).join(' ¦ ') : 'aynı';
}

/* Model: hangi kayıtlar var, hangi alana kim ne yazdı. Yazım yalnızca güncelleyici gerçekten uygulandığında sayılır
   (sıradaki güncelleme işlendiğinde kayıt artık ekranda yoksa düzenleme düşer, uygulamadaki gibi).
   born: eklemenin yapıldığı cihaz ve gönderim kuşağı (gen). Aynı cihazda aynı gönderime düşen ekle + sil (gecikmeli cihazda
   tek habere toplanan düzenlemeler) hiç yazılmaz: kayıt / girdi "hayalet" sayılır, çöpte ve sonda aranmaz. */
function model() {
  const recs = new Map(), cells = new Map(), adds = [];
  let born = null;
  const at = b => { born = b; };
  const rec = (kind, id, dk) => { const k = kind + ':' + id; if (!recs.has(k)) recs.set(k, { kind, id, dk, del: 0, born }); return k; };
  const cell = (key, rk, get, init) => { if (!cells.has(key)) cells.set(key, { rk, get, init, writes: [], born }); return cells.get(key); };
  const add = a => adds.push(Object.assign(a, { born }));
  const same = b => !!(b && born && b.dv === born.dv && b.gen === born.dv.gen);
  /* Kayıt silindi (adım s). Aynı gönderimde eklenmişse ya da sporcunun aynı gönderimde eklenen testi / girdisi: hayalet. */
  const drop = (rk, s) => {
    const r = recs.get(rk); r.del = s;
    if (same(r.born)) r.ghost = true;
    for (const c of cells.values()) if (c.rk === rk && same(c.born)) c.ghost = true;
    if (r.kind === 'ath') adds.forEach(a => { if (a.aid === r.id && same(a.born)) a.ghost = true; });
  };
  const ghost = x => !!(x.ghost || (x.rk && recs.get(x.rk).ghost) || (x.aid && recs.get('ath:' + x.aid) && recs.get('ath:' + x.aid).ghost));
  const athCells = (aid, a) => {
    const rk = rec('ath', aid);
    ['name', 'position'].forEach(f => cell(`ath:${aid}:${f}`, rk, d => { const x = athOf(d, aid); return x && x[f]; }, a && a[f]));
    return rk;
  };
  const testCell = (aid, tid, init) => cell(`test:${aid}:${tid}`, rec('ath', aid), d => { const x = athOf(d, aid); const t = x && x.tests.find(y => y.id === tid); return t && t.cmj; }, init);
  const sesCells = (dk, s) => {
    const rk = rec('ses', s.id, dk);
    ['name', 'duration'].forEach(f => cell(`ses:${s.id}:${f}`, rk, d => { const x = sesOf(d, dk, s.id); return x && x[f]; }, s[f]));
    return rk;
  };
  const exCells = e => { const rk = rec('ex', e.id); cell(`ex:${e.id}:name`, rk, d => { const x = exOf(d, e.id); return x && x.name; }, e.name); return rk; };
  return { recs, cells, adds, rec, athCells, testCell, sesCells, exCells, at, add, drop, ghost };
}

async function scenario(seedN) {
  const R = rng(seedN), pick = xs => xs.length ? xs[Math.floor(R() * xs.length)] : undefined, chance = p => R() < p;
  const data = sample(); await start(data);
  const M = model();
  T(data).athletes.forEach(a => { M.athCells(a.id, a); a.tests.forEach(t => M.testCell(a.id, t.id, t.cmj)); });
  Object.entries(T(data).days).forEach(([dk, day]) => day.sessions.forEach(s => M.sesCells(dk, s)));
  data.exercises.forEach(e => M.exCells(e));

  /* Cihazlar: 0 bütün bayraklar açık (hedef), 1 yalnızca softDel (bugünün yolu), öbürleri rastgele. */
  const devs = [], traceLog = []; let curStep = 0;
  for (let i = 0; i < COACHES; i++) {
    const flags = { softDel: true };
    PERF.forEach(n => { if (i === 0 || (i > 1 && chance(0.5))) flags[n] = true; });
    const lazy = chance(0.5);
    const dv = await deviceCtl('alice', undefined, flags); open.push(dv);
    dv.name = 'c' + i; dv.flags = flags; dv.lazy = lazy; dv.offline = false;
    traceWrites(dv, traceLog, () => curStep);
    /* Düzenleme veriyi hemen değiştirir (depo). Haber: gecikmeli cihazda bir kare sonra, birkaç düzenleme tek habere
       toplanır (çizim + efekt gibi); öbüründe hemen. */
    dv.gen = 0;
    const run = g => { M.at({ dv, gen: dv.gen }); try { return g(); } finally { M.at(null); } };
    dv.push = f => {
      if (!dv.lazy) { const r = run(() => dv.editS(f)); dv.gen++; return r; }
      dv.screen.data = run(() => f(dv.screen.data));
      if (!dv.tick) dv.tick = setTimeout(() => { dv.tick = null; dv.gen++; dv.ctl.changed(); }, 16);
    };
    devs.push(dv);
  }
  const viewer = await deviceCtl('carol'); open.push(viewer); viewer.name = 'izleyici'; viewer.offline = false;
  const all = devs.concat([viewer]);
  await Promise.all(all.map(dv => dv.until(d => same(d.teams, data.teams))));
  traceWrites(viewer, traceLog, () => curStep);
  const log = [`tohum ${seedN}: ` + devs.map(dv => `${dv.name}${dv.lazy ? '(gecikmeli)' : ''}[${Object.keys(dv.flags).join(',')}]`).join(' ')];
  const pend = [];

  const issue = (key, dv, v, step) => { M.cells.get(key).writes.push({ c: dv.name, v, step }); };
  const OPS = [
    [20, 'sporcu alanı', (dv, d, s) => {
      const a = pick(T(d).athletes); if (!a) return; const f = pick(['name', 'position']), v = `${f}-${dv.name}-${s}`;
      dv.push(x => upAth(x, a.id, () => { issue(`ath:${a.id}:${f}`, dv, v, s); return { [f]: v }; }));
    }],
    [14, 'test değeri', (dv, d, s) => {
      const a = pick(T(d).athletes.filter(x => x.tests.length)); if (!a) return; const t = pick(a.tests), v = 1000 + s;
      dv.push(x => upAth(x, a.id, y => {
        if (!y.tests.some(z => z.id === t.id)) return {};
        issue(`test:${a.id}:${t.id}`, dv, v, s); return { tests: y.tests.map(z => z.id === t.id ? { ...z, cmj: v } : z) };
      }));
    }],
    [14, 'seans alanı', (dv, d, s) => {
      const all2 = []; Object.entries(T(d).days).forEach(([dk, day]) => (day.sessions || []).forEach(z => all2.push([dk, z])));
      const p = pick(all2); if (!p) return; const [dk, z] = p, f = pick(['name', 'duration']), v = f === 'name' ? `ad-${dv.name}-${s}` : 100 + s;
      dv.push(x => T(x).days[dk] && T(x).days[dk].sessions.some(q => q.id === z.id)
        ? upDay(x, dk, day => { issue(`ses:${z.id}:${f}`, dv, v, s); return { sessions: day.sessions.map(q => q.id === z.id ? { ...q, [f]: v } : q) }; }) : x);
    }],
    [8, 'egzersiz adı', (dv, d, s) => {
      const e = pick(d.exercises || []); if (!e) return; const v = `ex-${dv.name}-${s}`;
      dv.push(x => (x.exercises || []).some(q => q.id === e.id)
        ? { ...x, exercises: x.exercises.map(q => { if (q.id !== e.id) return q; issue(`ex:${e.id}:name`, dv, v, s); return { ...q, name: v }; }) } : x);
    }],
    [4, 'sporcu ekle', (dv, d, s) => {
      const a = { id: 'n' + s, name: `yeni-${s}`, position: `p-${s}`, phaseBank: { rows: [] }, tests: [{ id: 'tn' + s, date: D(-3), cmj: 1000 + s }],
        injuries: [], measurements: [], wellness: [], srpeLog: [], nightLog: [], liftLog: [], days: {} };
      dv.push(x => upTeam(x, t => { M.athCells(a.id, a); M.testCell(a.id, a.tests[0].id, a.tests[0].cmj); return { athletes: t.athletes.concat([a]) }; }));
    }],
    [4, 'egzersiz ekle', (dv, d, s) => {
      const e = { id: 'x' + s, name: `ex-yeni-${s}` };
      dv.push(x => { M.exCells(e); return { ...x, exercises: (x.exercises || []).concat([e]) }; });
    }],
    [4, 'seans ekle', (dv, d, s) => {
      const dk = pick(Object.keys(T(d).days)); if (!dk) return;
      const z = { id: 'sn' + s, name: `seans-${s}`, duration: 100 + s, blocks: [{ id: 'sn' + s + 'b', exercises: [{ name: 'Squat', sets: '3' }] }] };
      dv.push(x => T(x).days[dk] ? upDay(x, dk, day => { M.sesCells(dk, z); return { sessions: (day.sessions || []).concat([z]) }; }) : x);
    }],
    [6, 'test ekle', (dv, d, s) => {
      const a = pick(T(d).athletes); if (!a) return; const t = { id: 'tt' + s, date: D(-2 - (s % 5)), cmj: 1000 + s };
      dv.push(x => upAth(x, a.id, y => { M.testCell(a.id, t.id, t.cmj); return { tests: y.tests.concat([t]) }; }));
    }],
    [8, 'wellness ekle', (dv, d, s) => {
      const a = pick(T(d).athletes); if (!a) return; const w = { id: 'w' + s, date: D(-(s % 4)), sleep: 1 + (s % 5) };
      dv.push(x => upAth(x, a.id, y => { M.add({ aid: a.id, f: 'wellness', id: w.id }); return { wellness: (y.wellness || []).concat([w]) }; }));
    }],
    [3, 'sporcu sil', (dv, d, s) => {
      const a = pick(T(d).athletes); if (!a) return;
      dv.push(x => athOf(x, a.id) ? upTeam(x, t => { M.drop('ath:' + a.id, s); return { athletes: t.athletes.filter(q => q.id !== a.id) }; }) : x);
    }],
    [3, 'egzersiz sil', (dv, d, s) => {
      const e = pick(d.exercises || []); if (!e) return;
      dv.push(x => exOf(x, e.id) ? (M.drop('ex:' + e.id, s), { ...x, exercises: x.exercises.filter(q => q.id !== e.id) }) : x);
    }],
    [4, 'seans sil', (dv, d, s) => {
      const all2 = []; Object.entries(T(d).days).forEach(([dk, day]) => (day.sessions || []).forEach(z => all2.push([dk, z])));
      const p = pick(all2); if (!p) return; const [dk, z] = p;
      dv.push(x => sesOf(x, dk, z.id) ? upDay(x, dk, day => { M.drop('ses:' + z.id, s); return { sessions: day.sessions.filter(q => q.id !== z.id) }; }) : x);
    }],
    [4, 'çöpten geri al', dv => {
      const g = pick(dv.ctl.trash()); if (!g) return;
      pend.push(dv.ctl.restore(g.g).then(r => { if (r && (r.failed || r.blocked)) log.push(`  geri al ${g.g}: ${JSON.stringify(r)}`); }, e => dv.screen.errors.push(e)));
    }],
    [7, 'ağ', dv => {
      const off = all.filter(x => x.offline).length;
      if (dv.offline) { dv.offline = false; pend.push(dv.fs.enableNetwork()); }
      else if (off < 2) { dv.offline = true; pend.push(dv.fs.disableNetwork()); }
    }],
  ];
  const W = OPS.reduce((n, o) => n + o[0], 0);
  const choose = () => { let r = R() * W; for (const o of OPS) { r -= o[0]; if (r < 0) return o; } return OPS[0]; };

  for (let s = 1; s <= STEPS; s++) {
    curStep = s;
    const o = choose();
    const dv = o[1] === 'ağ' && chance(0.2) ? viewer : pick(devs);
    if (dv === viewer && o[1] !== 'ağ') continue;
    if (dv.screen.data) { o[2](dv, dv.screen.data, s); log.push(`  ${s} ${dv.name}${dv.offline ? '(çevrimdışı)' : ''}: ${o[1]}`); }
    if (chance(0.6)) await sleep(Math.floor(R() * 120));
  }

  curStep = 'son';
  const fail = (what, detail) => { throw new Error(`${what}\n${log.join('\n')}\n${detail || ''}${traceLog.length ? '\n' + traceLog.join('\n') : ''}`); };
  const settle = async label => {
    for (const dv of all) if (dv.offline) { dv.offline = false; await dv.fs.enableNetwork(); }
    await withTimeout(Promise.all(pend.splice(0)), 30000, label + ': geri alma / ağ');
    await withTimeout(Promise.all(devs.map(dv => dv.ctl.idle())), 30000, label + ': bekleyen yazımlar');
    /* Hepsi 'synced' ve ekranlar birebir aynı, art arda iki ölçümde (gecikmiş olaylar da gelsin). */
    const t0 = Date.now(); let stable = 0;
    while (stable < 2) {
      const ok = all.every(dv => dv.screen.status === 'synced' && !dv.tick)
        && all.every(dv => same(dv.screen.data.teams, devs[0].screen.data.teams) && same(dv.screen.data.exercises, devs[0].screen.data.exercises));
      stable = ok ? stable + 1 : 0;
      if (Date.now() - t0 > 30000) {
        const pw = await Promise.all(all.map(dv => Promise.race([dv.fs.waitForPendingWrites().then(() => 'yazım yok'), sleep(2000).then(() => 'yazım bekliyor')])));
        fail(`G2: ${label}: cihazlar aynı hâle gelmedi (30 sn)`, all.map((dv, i) => `${dv.name} ${dv.screen.status} (${pw[i]}, hata ${dv.screen.errors.length}`
          + `${dv.screen.errors.length ? ' ' + String(dv.screen.errors[0] && dv.screen.errors[0].message).slice(0, 200) : ''}, ${JSON.stringify((({ writeN, echoN, applyN, rebaseN, gHeld }) => ({ writeN, echoN, applyN, rebaseN, gHeld }))(dv.ctl.stats()))})`
        + `: ${diffOf(devs[0].screen.data, dv.screen.data)}`).join('\n'));
      }
      await sleep(stable ? 400 : 100);
    }
    await withTimeout(Promise.all(devs.map(dv => dv.ctl.idle())), 30000, label + ': son yazımlar');
  };

  await settle('çalışma sonu');
  const final = devs[0].screen.data;

  /* G5: ekranda olmayan her kayıt silinmişti ve çöpte. */
  await devs[0].until(() => devs[0].ctl.trash().every(g => g.at != null), 10000).catch(() => {});
  const trashPaths = new Set(); devs[0].ctl.trash().forEach(g => g.paths.forEach(p => trashPaths.add(p)));
  for (const [rk, r] of M.recs) {
    if (r.ghost || recLive(final, r)) continue;
    if (!r.del) fail(`G5: ${rk} hiç silinmedi ama ekranda yok`);
    if (!trashPaths.has(REC_PATH[r.kind](r.id))) fail(`G5: silinen ${rk} çöp kutusunda değil`, [...trashPaths].join(' '));
  }
  const trashed = devs[0].ctl.trash().length;

  /* Çöpü geri al: her kayıt döner. */
  /* Üst kaydı çöpte olan grup (ör. silinmiş sporcunun ayrıca silinmiş testi) önce üst kaydı ister ({ blocked }): uygulama
     da bunu söyler. Engellenen grup bir sonraki turda, üst kaydı döndükten sonra yeniden denenir. */
  for (let i = 0; i < 6 && devs[0].ctl.trash().length; i++) {
    for (const g of devs[0].ctl.trash()) {
      const r = await withTimeout(devs[0].ctl.restore(g.g), 20000, 'geri al');
      if (r && r.failed) fail('G5: çöpten geri alma başarısız', JSON.stringify(r));
    }
    await devs[0].until(() => devs[0].ctl.trash().length === 0, 5000).catch(() => {});
  }
  if (devs[0].ctl.trash().length) fail('G5: çöp boşalmadı', JSON.stringify(devs[0].ctl.trash().map(g => g.paths)));
  await settle('geri alma sonrası');
  const end = devs[0].screen.data;
  for (const [rk, r] of M.recs) if (!r.ghost && !recLive(end, r)) fail(`G5: ${rk} geri alındıktan sonra yok`);

  /* G2: sunucu (yeni açılan cihaz, bayraksız) ekranlarla aynı. */
  const fresh = await deviceCtl(); open.push(fresh);
  await fresh.until(d => same(d.teams, end.teams) && same(d.exercises, end.exercises), 15000)
    .catch(() => fail('G2: sunucudaki hâl ekranlardan farklı', SM.smCanon(fresh.screen.data && fresh.screen.data.teams).slice(0, 400)));
  fresh.ctl.stop();

  /* G1: her alan ya hiç yazılmadı (ilk değer) ya da son değeri, onu yazan cihazın o alana son yazdığı değer. */
  let written = 0;
  for (const [key, c] of M.cells) {
    if (M.ghost(c)) continue;
    const fv = c.get(end);
    if (!c.writes.length) { if (fv !== c.init) fail(`G1: ${key} hiç yazılmadı ama ${JSON.stringify(c.init)} → ${JSON.stringify(fv)}`); continue; }
    written++;
    const w = c.writes.find(x => x.v === fv);
    if (!w) {
      if (fv === c.init) fail(`G1: ${key} yazımları kayboldu (ilk değer geri geldi)`, JSON.stringify(c.writes));
      fail(`G1: ${key} kimsenin yazmadığı değer: ${JSON.stringify(fv)}`, JSON.stringify(c.writes));
    }
    const lastOfWriter = c.writes.filter(x => x.c === w.c).pop();
    if (lastOfWriter !== w) fail(`G1: ${key}: ${w.c}'nin eski yazımı (${w.step}) sonrakini (${lastOfWriter.step}) ezdi`, JSON.stringify(c.writes));
  }
  for (const a of M.adds) {
    if (M.ghost(a)) continue;
    const n = (athOf(end, a.aid)[a.f] || []).filter(x => x.id === a.id).length;
    if (n !== 1) {
      const db = await device(), base = WS + '/teams/T1/';
      const ath = (await db.doc(base + 'athletes/' + a.aid).get()).data() || {};
      const logs = (await db.collection(base + 'logs').where('_a', '==', a.aid).get()).docs.map(x => ({ id: x.id, del: x.get('_delG') || null, by: x.get('_by'), keys: Object.keys(x.get(a.f === 'wellness' ? 'wellness' : a.f) || {}) }));
      fail(`G1: ${a.aid}.${a.f} girdisi ${a.id} ${n} kez var (1 olmalı)`, `sporcu: _logs=${SM.smCanon(ath._logs)} _delG=${ath._delG || null} _by=${ath._by}\nkovalar: ${JSON.stringify(logs)}\n`
        + `eklemeler: ${JSON.stringify(M.adds.filter(x => x.aid === a.aid))}\nsilmeler: ${JSON.stringify([...M.recs].filter(([, r]) => r.del).map(([k, r]) => k + '@' + r.del))}`);
    }
  }

  /* Hata, onarım ağı kapanması, toplu silme tutması yok; G6: gönderim başına iş bütçesi. */
  const st = devs.map(dv => dv.ctl.stats());
  all.forEach(dv => {
    if (dv.screen.errors.length) fail(`${dv.name}: hata`, dv.screen.errors.map(e => (e && e.stack) || String(e)).join('\n'));
    if (dv.screen.trips.length) fail(`${dv.name}: onarım ağı bayrak kapattı`, dv.screen.trips.join(' | '));
    if (dv.screen.holds.length) fail(`${dv.name}: toplu silme sigortası tuttu`, JSON.stringify(dv.screen.holds).slice(0, 300));
  });
  st.forEach((x, i) => { if (x.flushMax > MAX_FLUSH_MS) fail(`G6: ${devs[i].name} en uzun gönderim ${x.flushMax} ms > ${MAX_FLUSH_MS}`); });
  const opsPer = st.map(x => x.flushN ? x.opsN / x.flushN : 0);
  if (opsPer.some(v => v > MAX_OPS_PER_FLUSH)) fail('G6: gönderim başına belge bütçesi aşıldı', JSON.stringify(opsPer));
  console.log(`  tohum ${seedN}: ${STEPS} adım, ${M.recs.size} kayıt, ${written}/${M.cells.size} alan yazıldı, ${M.adds.length} girdi eklendi, `
    + `çöpte ${trashed} grup; gönderim ${st.map(x => x.flushN).join('/')}, belge/gönderim ${opsPer.map(v => v.toFixed(1)).join('/')}, `
    + `en uzun ${st.map(x => Math.round(x.flushMax)).join('/')} ms, yeniden tabanlama ${st.map(x => x.rebaseN).join('/')}`);

}

for (const s of SEEDS) {
  test(`N istemci (4 koç + izleyici), tohum ${s}: rastgele düzenleme / ekleme / silme / geri alma / ağ kesintisi → G1, G2, G5, G6`, { timeout: 240000 }, () => scenario(s));
}
