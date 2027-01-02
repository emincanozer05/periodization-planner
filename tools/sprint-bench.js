/* ═══════════════════════════════════════════════════════════════════════════
   SPRINT ÖLÇÜM TEZGÂHI — otomatik işaretlerin yapay koşularda doğruluğu

   Uygulamanın kendi kodunu (src/app/409-sprint-*) konumu bilinen yapay bir koşucuyla
   (tools/sprint-sim.js) çalıştırır: video analizi ve ilk dört adım kartı ayrı ayrı.
   Aynı tohum her sürümde aynı koşuyu ve aynı gürültüyü verir, iki sürüm böyle karşılaştırılır.
   SAHA DOĞRULUĞU DEĞİLDİR: gürültü ve ayak hızı varsayımdır, gerçek videoyla ölçülmedi.

     node tools/sprint-bench.js            bugünkü kodu ölç, başlangıçla (sürüm 1, sprint-bench.json) karşılaştır
     node tools/sprint-bench.js --last     bugünkü kodu ölç, son kaydedilen sonuçla (sprint-bench-son.json) karşılaştır
     node tools/sprint-bench.js --save     ölç ve sonucu kaydet (sprint-bench-son.json, docs/sprint-olcum.md)
     node tools/sprint-bench.js --proof    bilinen sorunların tek tek kanıtı
     node tools/sprint-bench.js --tune     ayar tohumları (kabul tohumlarına bakmadan denemek için)
     node tools/sprint-bench.js --same     açılar, düzeltmeler kapalıyken de bulunan ve yeni bulunan olaylarda ayrı ayrı
     --only ground,entry                   yalnız bu düzeltmeler açık (adlar: SprintDetection.fixes), --only none hepsi kapalı
   ═══════════════════════════════════════════════════════════════════════════ */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto'), os = require('node:os');
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const { simulate, SIM } = require('./sprint-sim');
const { code, video, card, A, T, M, D, CFG, LEG, ARM } = require('./sprint-output')();

// The first file is what everything is compared with, it is from before the corrections and never written again.
const FIRST = path.join(__dirname, 'sprint-bench.json'), LAST = path.join(__dirname, 'sprint-bench-son.json'), TABLE = path.join(__dirname, '..', 'docs', 'sprint-olcum.md');

// What counts as wrong. The frame limit is the coach's, the others are provisional (docs/sprint-plan.md).
const LIMIT = {
  frames: 2,                     // at 240 fps, the same duration at other rates
  match: 0.05,                   // s, further away an event is an extra one and the true one is missing
  angle: CFG.angle.limit,        // degrees
  joint: 0.075,                  // torso lengths: moves the angle of a shank by about 5 degrees
};
// Tuning never looks at the seeds that decide.
const SEEDS = { accept: [1001, 100], tune: [1, 30] };
const CASES = [
  ['temiz', {}], ['kamera yatık 1°', { roll: 1 }], ['kamera yatık 3°', { roll: 3 }],
  ['kamera dik değil 10°', { yaw: 10 }], ['kamera dik değil 20°', { yaw: 20 }],
  ['zemin eğimli 1°', { slope: 1 }], ['zemin eğimli 3°', { slope: 3 }], ['titrek', { shaky: true }],
  ['bacak karışması, kesişmede', { cross: 1 }], ['bacak karışması, ani', { sudden: 1 }], ['kayan eklem', { drift: 3 }],
  ['birleşim', { roll: 2, yaw: 10, slope: 1, shaky: true, cross: 1, drift: 2 }],
];
const SCENES = { near: 'yakın, ilk adımlar', far: 'uzak, uçan koşu' };
const RUNS = [
  ...Object.keys(SCENES).flatMap((scene) => CASES.map(([name, fault]) => ({ name, scene, fps: 240, fault }))),
  ...[120, 60].flatMap((fps) => [CASES[0], CASES[7]].map(([name, fault]) => ({ name, scene: 'near', fps, fault }))),
].map((r) => ({ ...r, id: r.name + ' · ' + (r.scene === 'near' ? 'yakın' : 'uzak') + (r.fps === 240 ? '' : ' · ' + r.fps + ' fps') }));

const names = { ankle: 'Ayak bileği açısı', knee: 'Diz açısı', hip: 'Kalça açısı', trunk: 'Gövde eğimi', shin: 'Tibia eğimi', shoulder: 'Omuz açısı', elbow: 'Dirsek açısı', spread: 'Uyluk açıklığı' };
const jointNames = { 23: 'Kalça', 25: 'Diz', 27: 'Ayak bileği', 29: 'Topuk', 31: 'Ayak ucu' };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const sd = (a) => { const m = mean(a); return a.length > 1 ? Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) : 0; };

/* ── Against the truth ── */
const blank = () => ({ hit: 0, due: 0, silent: 0, late: 0, foot: 0, extra: 0, missing: 0, right: 0, needless: 0, diffs: { on: [], off: [] },
  angle: { shown: 0, empty: 0, silent: 0, wrong: 0, right: 0, needless: 0, errors: {} } });
function countAngles(out, list, truth) {
  for (const { i, key, side, v, warned } of list) {
    const box = (out.errors[key] ||= { e: [], silent: 0, side: [0, 0] }), main = !ARM.includes(key);
    if (v == null) { if (main) out.empty++; continue; }
    const e = v - truth(i)[key][side], wrong = Math.abs(e) > LIMIT.angle;
    box.e.push(e);
    if (wrong && !warned) { box.silent++; box.side[side]++; }
    if (!main) continue;
    out.shown++;
    if (wrong) { out.wrong++; if (!warned) out.silent++; } else { out.right++; if (warned) out.needless++; }
  }
}
function judge(r, d, foot, warned, on) {
  // Frames are only averaged for the same moment, not for a step that was taken for another one.
  if (Math.abs(d) <= r.window) r.diffs[on ? 'on' : 'off'].push(d);
  const good = foot && Math.abs(d) <= r.slack;
  if (good) { r.hit++; r.right++; if (warned) r.needless++; return; }
  if (!foot) r.foot++; else r.late++;
  if (!warned) r.silent++;
}
const truthOf = (s) => { const memo = new Map(); return (i) => memo.get(i) || (memo.set(i, s.angles(i)), memo.get(i)); };
const limits = (s) => ({ slack: (LIMIT.frames * s.fps) / 240, window: Math.round(LIMIT.match * s.fps) });

function scoreVideo(s, truth) {
  const o = video(s), r = { ...blank(), ...limits(s) }, far = r.window, pairs = [];
  const all = [...s.events.map((e) => ({ ...e, due: true })), ...s.edge];
  all.forEach((t, a) => o.events.forEach((e, b) => t.on === e.on && Math.abs(t.i - e.i) <= far && pairs.push([Math.abs(t.i - e.i) + (t.foot === e.foot ? 0 : 0.5), a, b])));
  const usedT = new Set(), usedE = new Set();
  for (const [, a, b] of pairs.sort((x, y) => x[0] - y[0])) {
    if (usedT.has(a) || usedE.has(b)) continue;
    usedT.add(a); usedE.add(b);
    if (all[a].due) judge(r, o.events[b].i - all[a].i, all[a].foot === o.events[b].foot, o.events[b].warned, all[a].on);
  }
  r.due = s.events.length;
  r.missing = s.events.filter((_, a) => !usedT.has(a)).length;
  // Before the first and after the last moment of the truth there is nothing to compare with.
  o.events.forEach((e, b) => { if (!usedE.has(b) && e.i >= s.from && e.i <= s.to) { r.extra++; if (!e.warned) r.silent++; } });
  countAngles(r.angle, o.angles, truth);
  r.contact = [];
  for (const [i, ms] of o.contact) {
    const a = s.events.findIndex((t) => t.on && Math.abs(t.i - i) <= far), off = a >= 0 && s.events.find((t) => !t.on && t.foot === s.events[a].foot && t.i > s.events[a].i);
    if (ms != null && off) r.contact.push(ms - (1000 * (off.i - s.events[a].i)) / s.fps);
  }
  // Every joint on every frame of the run, not only on the marked ones.
  const near = s.dir > 0 ? 1 : 0;
  r.joints = {};
  r.turned = [0, 0];
  r.slid = [0, 0];
  for (let i = s.events[0]?.i ?? 0; i <= (s.events.at(-1)?.i ?? -1); i++) {
    const f = A.body(o.a, i);
    if (!f.p.length) continue;
    const { missing, low } = A.doubts(f), told = (n) => missing.includes(n) || low.includes(n);
    // Left and right the wrong way round: each leg is nearer to where the other one really is.
    const legs = [25, 27, 29, 31], gap = (turn) => total(legs.flatMap((k) => [[k, k + turn], [k + 1, k + 1 - turn]]), ([n, m]) => Math.hypot(f.p[n][0] - s.seen[i][m][0], f.p[n][1] - s.seen[i][m][1]));
    r.turned[1]++;
    if (!legs.some((k) => told(k) || told(k + 1)) && gap(1) < gap(0)) r.turned[0]++;
    for (const { k, from, to } of s.moved) if (i >= from && i <= to) { r.slid[1]++; if (!told(k)) r.slid[0]++; }
    for (const k of [23, 25, 27, 29, 31]) for (const side of [0, 1]) {
      const b = (r.joints[k] ||= { n: 0, silent: 0, right: 0, needless: 0, left: 0, far: 0 }), n = k + side;
      b.n++;
      if (missing.includes(n)) continue;
      const bad = Math.hypot(f.p[n][0] - s.seen[i][n][0], f.p[n][1] - s.seen[i][n][1]) > LIMIT.joint * s.torso[i], warned = low.includes(n);
      if (bad) { if (!warned) { b.silent++; if (!side) b.left++; if (side !== near) b.far++; } } else { b.right++; if (warned) b.needless++; }
    }
  }
  return r;
}
// Scored by position, as the field validation does it: a wrong first foot fails all nine.
function scoreCard(s, truth) {
  const o = card(s), r = { ...blank(), ...limits(s) }, want = s.events.slice(0, 9);
  r.due = want.length;
  want.forEach((t, n) => (o.marks[n] == null ? r.missing++ : judge(r, o.marks[n] - t.i, o.foot === want[0].foot, o.warned[n], t.on)));
  r.stopped = o.foot == null ? 1 : 0;
  countAngles(r.angle, o.angles, truth);
  return r;
}

/* ── Sums ── */
// Every measure is a sum over a sum, [numerator, denominator] of one run. `better` is 1 when more is better.
const total = (list, fn) => list.reduce((s, x) => s + fn(x), 0);
const MAIN = {
  // A missing event counts as well: nobody is told, and finding it must not look worse than not finding it.
  silentEvents: ['Uyarısız yanlış veya eksik olay (%)', (r) => [100 * (r.silent + r.missing), r.due + r.extra], -1],
  silentAngles: ['Uyarısız yanlış açı (%)', (r) => [100 * r.angle.silent, r.angle.shown], -1],
  hits: ['±2 kare isabeti (%)', (r) => [100 * r.hit, r.due], 1],
  needlessEvents: ['Gereksiz uyarı, olay (%)', (r) => [100 * r.needless, r.right], -1],
  needlessAngles: ['Gereksiz uyarı, açı (%)', (r) => [100 * r.angle.needless, r.angle.right], -1],
  // Leaving values out must not look like progress.
  empty: ['Boş açı (%)', (r) => [100 * r.angle.empty, r.angle.empty + r.angle.shown], -1],
};
const DETAIL = {
  silentEventsN: ['Uyarısız yanlış olay (koşu başına)', (r) => [r.silent, 1]],
  silentAnglesN: ['Uyarısız yanlış açı (koşu başına)', (r) => [r.angle.silent, 1]],
  missing: ['Eksik olay (koşu başına)', (r) => [r.missing, 1]],
  extra: ['Fazla olay (koşu başına)', (r) => [r.extra, 1]],
  late: ['2 kareden uzak (koşu başına)', (r) => [r.late, 1]],
  foot: ['Yanlış ayak (koşu başına)', (r) => [r.foot, 1]],
  turned: ['Uyarısız ters bacak (karelerin %’si)', (r) => (r.turned ? [100 * r.turned[0], r.turned[1]] : [0, 0])],
  slid: ['Uyarısız kayan nokta (kayanların %’si)', (r) => (r.slid ? [100 * r.slid[0], r.slid[1]] : [0, 0])],
  contact: ['Temas süresi sapması (ms)', (r) => (r.contact ? [total(r.contact, (x) => x), r.contact.length] : [0, 0])],
};
for (const [k, name] of [['on', 'Basış'], ['off', 'Kalkış']]) {
  DETAIL[k + 'Bias'] = [name + ' sapması (kare)', (r) => [total(r.diffs[k], (x) => x), r.diffs[k].length]];
  DETAIL[k + 'Mae'] = [name + ' mutlak hata (kare)', (r) => [total(r.diffs[k], Math.abs), r.diffs[k].length]];
}
for (const [k, name] of Object.entries(names)) {
  const box = (r) => r.angle.errors[k] || { e: [], silent: 0, side: [0, 0] };
  DETAIL[k + '.mae'] = [name + ' hatası (°)', (r) => [total(box(r).e, Math.abs), box(r).e.length]];
  DETAIL[k + '.bias'] = [name + ' sapması (°)', (r) => [total(box(r).e, (x) => x), box(r).e.length]];
  for (const [side, n] of [['sol', 0], ['sağ', 1]])
    if (!['trunk', 'spread'].includes(k) || !n) DETAIL[k + '.' + side] = [name + (['trunk', 'spread'].includes(k) ? '' : ' ' + side) + ', uyarısız yanlış (koşu başına)', (r) => [box(r).side[n], 1]];
}
for (const [k, name] of Object.entries(jointNames)) {
  const of = (fn, half) => (r) => { const j = r.joints?.[k]; return j ? [100 * fn(j), j.n * half] : [0, 0]; };
  DETAIL['j' + k] = [name + ' noktası, uyarısız yanlış (%)', of((j) => j.silent, 1)];
  DETAIL['j' + k + '.sol'] = [name + ' sol', of((j) => j.left, 0.5)];
  DETAIL['j' + k + '.sağ'] = [name + ' sağ', of((j) => j.silent - j.left, 0.5)];
  DETAIL['j' + k + '.uzak'] = [name + ' uzak bacak', of((j) => j.far, 0.5)];
  DETAIL['j' + k + '.yakın'] = [name + ' yakın bacak', of((j) => j.silent - j.far, 0.5)];
  DETAIL['j' + k + '.boşuna'] = [name + ' noktası, gereksiz uyarı (%)', (r) => (r.joints?.[k] ? [100 * r.joints[k].needless, r.joints[k].right] : [0, 0])];
}
const ALL = { ...MAIN, ...DETAIL };
// Fewer values than this say nothing about a share (provisional).
const ENOUGH = 50;
// [value, noise margin]. The margin is the 95% range of the difference between two such results when only
// the athletes and the noise differ, from the spread of today's runs around their common ratio. Where the
// runs do not differ at all (0% or 100%) it is 3 / n, the 95% limit for something never seen in n values.
function summary(list) {
  const out = {}, runs = list.length;
  for (const [k, [, fn]] of Object.entries(ALL)) {
    const v = list.map(fn), den = total(v, (x) => x[1]);
    if (!den || (den < ENOUGH && v.some((x) => x[1] !== 1))) continue;
    const ratio = total(v, (x) => x[0]) / den, off = v.map((x) => x[0] - ratio * x[1]);
    const least = ALL[k][0].includes('%') ? 300 / den : 0;
    out[k] = [ratio, Math.max(least, (1.96 * Math.SQRT2 * sd(off) * Math.sqrt(runs)) / den)].map((x) => +x.toFixed(2));
  }
  if (list[0].stopped != null) out.stopped = [total(list, (r) => r.stopped), 0];
  return out;
}
// The archive panel uses the same tracking. Its numbers must not move at all.
function legacy() {
  const hash = crypto.createHash('sha256');
  for (const [seed, scene, fault] of [[1, 'near', {}], [2, 'far', { cross: 1 }], [3, 'near', { sudden: 2, drift: 2, roll: 2 }], [4, 'far', { shaky: true, yaw: 15 }], [5, 'near', CASES[11][1]]]) {
    const s = simulate(seed, scene, 240, fault), { frames, people } = M.track(s.raw, s.w, s.h), ground = M.floor(frames, s.h), events = M.detect(frames, ground);
    const v = { frames, events, ground, dir: M.direction(frames, s.w) || 1, scale: 1, exact: M.quality(frames), fps: 240, metresPerPixel: 0.006 };
    hash.update(JSON.stringify([people, frames, events, M.report(v), M.steps(v), M.start(v)], (_, x) => (typeof x === 'number' ? Math.round(x * 1e6) / 1e6 : x)));
  }
  return hash.digest('hex').slice(0, 16);
}
function measureRun(run, [first, n]) {
  const lists = { video: [], card: [] };
  for (let seed = first; seed < first + n; seed++) {
    const s = simulate(seed, run.scene, run.fps, run.fault), truth = truthOf(s);
    lists.video.push(scoreVideo(s, truth));
    if (run.scene === 'near') lists.card.push(scoreCard(s, truth));
  }
  return Object.entries(lists).filter(([, list]) => list.length).map(([k, list]) => [(k === 'video' ? 'Video analizi' : 'İlk dört adım') + ' · ' + run.id, summary(list)]);
}
// The parts do not depend on each other, so they are shared out over the processor cores.
async function share(count, job) {
  const todo = Array.from({ length: count }, (_, n) => n), done = [];
  await Promise.all(Array.from({ length: Math.min(count, Math.max(1, os.availableParallelism() - 1)) }, () => new Promise((resolve, reject) => {
    const w = new Worker(__filename, { workerData: job });
    const next = () => (todo.length ? w.postMessage(todo.shift()) : w.terminate().then(resolve));
    w.on('message', ([n, r]) => { done[n] = r; next(); });
    w.on('error', reject);
    next();
  })));
  return done;
}
async function measure(seeds, only) {
  const all = (await share(RUNS.length, { seeds, only })).flat();
  return Object.fromEntries([...all.filter(([k]) => k.startsWith('Video')), ...all.filter(([k]) => !k.startsWith('Video'))]);
}
// Corrections that are not named are switched off. Without a list all of them are on, as in the app.
function choose(only) {
  const unknown = (only || []).filter((k) => k !== 'none' && !(k in D.fixes));
  if (unknown.length) throw Error('Böyle bir düzeltme yok: ' + unknown.join(', ') + '. Olanlar: ' + Object.keys(D.fixes).join(', '));
  if (only) for (const k of Object.keys(D.fixes)) D.fixes[k] = only.includes(k);
}
const version = () => ({
  detection: D.version,
  source: crypto.createHash('sha256').update(code).digest('hex').slice(0, 12),
});

/* ── Angles of the same moments ── */
// A version that finds more events also shows more angles. This keeps them apart: the touchdowns and toe-offs
// that are found with and without the corrections, and those that only the corrected version finds.
function sameRun(run, [first, n]) {
  const lists = { 'Video analizi': video, ...(run.scene === 'near' && { 'İlk dört adım': (s) => { const o = card(s); return { ...o, events: o.marks.flatMap((i, k) => (i == null ? [] : [{ i, on: k % 2 === 0 }])) }; } }) };
  return Object.entries(lists).map(([name, fn]) => {
    const sum = { before: [0, 0, 0, 0], after: [0, 0, 0, 0], added: [0, 0, 0, 0] };
    for (let seed = first; seed < first + n; seed++) {
      const s = simulate(seed, run.scene, run.fps, run.fault), truth = truthOf(s), { window } = limits(s);
      const [old, now] = [['none'], null].map((only) => {
        choose(only || Object.keys(D.fixes));
        const o = fn(s), at = s.events.map((t) => o.events.filter((e) => e.on === t.on && Math.abs(e.i - t.i) <= window).sort((a, b) => Math.abs(a.i - t.i) - Math.abs(b.i - t.i))[0]?.i);
        return { at, angles: Map.groupBy(o.angles.filter((a) => a.v != null && !ARM.includes(a.key)), (a) => a.i) };
      });
      const add = (to, list = []) => list.forEach(({ i, key, side, v, warned }) => {
        const wrong = Math.abs(v - truth(i)[key][side]) > LIMIT.angle;
        to[0]++; if (wrong) { if (!warned) to[1]++; } else { to[2]++; if (warned) to[3]++; }
      });
      s.events.forEach((_, k) => {
        if (old.at[k] != null && now.at[k] != null) { add(sum.before, old.angles.get(old.at[k])); add(sum.after, now.angles.get(now.at[k])); } else if (now.at[k] != null) add(sum.added, now.angles.get(now.at[k]));
      });
    }
    return [name + ' · ' + run.id, sum];
  });
}
function sameTable(rows) {
  const share = (a, b) => (b < ENOUGH ? '—' : num((100 * a) / b));
  const cell = ([all, silent, right, needless]) => share(silent, all) + ' / ' + share(needless, right) + ' (' + all + ')';
  const start = first();
  // The same noise margins as everywhere.
  const worse = rows.flatMap(([n, { before: b, after: a }]) => [['silentAngles', 1, 0], ['needlessAngles', 3, 2]]
    .filter(([k, x, y]) => b[y] >= ENOUGH && a[y] >= ENOUGH && 100 * (a[x] / a[y] - b[x] / b[y]) > start[n][k][1]).map(([k]) => n + ' · ' + MAIN[k][0]));
  return ['Uyarısız yanlış açı / gereksiz uyarı, % (açı sayısı), basış ve kalkış karelerinde', '', '| Koşul | İkisinin de bulduğu olaylar, önce | sonra | Yalnız yeni bulunanlar |', '|---|---|---|---|',
    ...rows.map(([n, r]) => `| ${n} | ${cell(r.before)} | ${cell(r.after)} | ${cell(r.added)} |`),
    '', 'Aynı olaylarda payı aşan kötüleşme: ' + (worse.join(', ') || 'yok')].join('\n');
}

/* ── Known problems, one by one ── */
const PROOF = 7;
function proof(part) {
  const text = [], line = (...a) => text.push(a.join(' ')), n = 40, pct = (a, b) => (b ? Math.round((100 * a) / b) + '%' : '—');
  const each = (scene, fps, fault, fn) => Array.from({ length: n }, (_, i) => fn(simulate(1 + i, scene, fps, fault)));
  if (part === 0) {
    line('\n1 · Sürüm ve ham kayıt');
    const s = simulate(1, 'near', 240, { shaky: true }), { a } = video(s);
    const rec = A.record({ id: 'x', name: '', date: '2026-01-01', phase: '' }, a, 1);
    const moved = s.raw.map((f, i) => (f.people.length && a.frames[i] ? Math.hypot(a.frames[i].p[25][0] - f.people[0][25][0], a.frames[i].p[25][1] - f.people[0][25][1]) : 0));
    line('  kayıt alanları:', Object.keys(rec).join(' '));
    line('  kaydedilen sol diz, modelin verdiği yerden en çok', Math.max(...moved).toFixed(1), 'px farklı (ham konum yok)');
    const e = a.events.find((x) => x.on), next = A.place(a.events, { i: e.i + 3, foot: e.foot, on: true }, e);
    line('  elle taşınan basışın ilk önerisi kayıtta', next.some((x) => x.i === e.i) ? 'duruyor' : 'kayboluyor');
  }
  if (part === 1) {
    line('\n3 · Eğik zemin: bulunan olay / gerçek olay, ±2 kare isabeti');
    for (const [name, key] of [['kamera yatık', 'roll'], ['zemin eğimli', 'slope']])
      for (const scene of ['near', 'far'])
        line('  ' + name + ', ' + SCENES[scene] + ':', [0, 0.5, 1, 2, 3].map((d) => {
          const r = each(scene, 240, { [key]: d }, (s) => scoreVideo(s, truthOf(s))), due = r.reduce((x, y) => x + y.due, 0);
          return d + '° ' + pct(due - r.reduce((x, y) => x + y.missing, 0), due) + ' / ' + pct(r.reduce((x, y) => x + y.hit, 0), due);
        }).join('   '));
  }
  if (part === 2) {
    line('\n4 · Bacak karışması: karışık kareler, uyarı alan kareler, yanlış ayağa yazılan olaylar');
    for (const scene of ['near', 'far']) for (const [name, fault] of [['kesişmede', { cross: 1 }], ['ani', { sudden: 1 }]]) {
      let wrong = 0, told = 0, start = 0, foot = 0, due = 0;
      each(scene, 240, fault, (s) => {
        const { frames } = M.track(s.raw, s.w, s.h), at = s.swapped.indexOf(1), r = scoreVideo(s, truthOf(s));
        s.swapped.forEach((x, i) => { if (x && frames[i].p.length) { wrong++; if (frames[i].swap) told++; } });
        if (at >= 0 && frames[at].swap) start++;
        foot += r.foot; due += r.due;
      });
      line('  ' + SCENES[scene] + ', ' + name + ':', wrong, 'karışık kare,', told, 'uyarılı ·', start + '/' + n, 'başlangıç fark edildi · yanlış ayak', pct(foot, due));
    }
  }
  if (part === 3) {
    line('\n5 · Kayan eklem: 0,15–0,45 gövde boyu uzakta 12–50 ms duran nokta');
    for (const scene of ['near', 'far']) {
      let bad = 0, told = 0;
      each(scene, 240, { drift: 3 }, (s) => {
        const { a } = video(s);
        for (const { k, from, to } of s.moved) for (let i = Math.max(from, 0); i <= Math.min(to, s.raw.length - 1); i++) {
          const f = A.body(a, i);
          if (!f.p.length) continue;
          const { low, missing } = A.doubts(f);
          bad++;
          if (low.includes(k) || missing.includes(k)) told++;
        }
      });
      line('  ' + SCENES[scene] + ':', bad, 'yanlış nokta-kare,', told, 'uyarılı (' + pct(told, bad) + ')');
    }
  }
  if (part === 4) {
    line('\n6 · Kamera ve zemin: gövde ve tibia eğiminde ortalama mutlak hata (sistematik sapma), uyarılı açı');
    for (const [name, fault] of [['temiz', {}], ['kamera yatık 3°', { roll: 3 }], ['kamera dik değil 20°', { yaw: 20 }], ['zemin eğimli 3°', { slope: 3 }]]) {
      const e = { trunk: [], shin: [] };
      let told = 0, all = 0;
      each('near', 240, fault, (s) => {
        const truth = truthOf(s), sign = Math.sign(s.tilt.roll * s.dir) || 1;
        video(s).angles.forEach((x) => { if (e[x.key] && x.v != null) { e[x.key].push(sign * (x.v - truth(x.i)[x.key][x.side])); all++; if (x.warned) told++; } });
      });
      line('  ' + name + ':', Object.entries(e).map(([k, v]) => names[k] + ' ' + mean(v.map(Math.abs)).toFixed(1) + '° (' + mean(v).toFixed(1) + '°)').join(' · '), '· uyarılı', pct(told, all));
    }
  }
  if (part === 5) {
    line('\n7 · Filtre (1 / 2 / 1 ağırlık): kalan titreme ve gerçek hareketten kaybı, diz açısı');
    const calm = SIM.noise;
    for (const fps of [60, 120, 240]) {
      const spread = (noise) => {
        const e = [[], []];
        SIM.noise = { ...calm, base: noise };
        each('near', fps, {}, (s) => {
          const { frames } = M.track(s.raw, s.w, s.h), size = D.quality(frames, s.w, s.h, fps), smooth = D.smooth(frames, size, fps), leg = s.dir > 0 ? 1 : 0;
          const plain = s.seen.map((p) => ({ p: Array.from({ length: 33 }, (_, k) => (p[k] ? [...p[k], 1] : [0, 0, 0])) }));
          for (let i = s.from + 2; i < s.to - 2; i++) [frames, smooth].forEach((f, n) => {
            const v = A.angles(f[i], s.dir).knee[leg], t = A.angles(plain[i], s.dir).knee[leg];
            if (v) e[n].push(v.v - t.v);
          });
        });
        SIM.noise = calm;
        return e.map(sd);
      };
      const [before, after] = spread({ white: 0.02, slow: 0, jump: 0 }), [, lost] = spread({ white: 0, slow: 0, jump: 0 });
      line('  ' + fps + ' fps: yarı güç ' + (0.182 * fps).toFixed(0) + ' Hz · titreme ' + before.toFixed(2) + '° → ' + after.toFixed(2) + '° · gürültüsüz harekette bozulma ' + lost.toFixed(2) + '°');
    }
  }
  if (part === 6) {
    line('\nEk · Temiz çekimde basış ve kalkışın sistematik sapması (kare, 240 fps)');
    for (const [name, toe] of [['varsayılan, iniş 1,5–3,5 m/s, kalkış 80–200 m/s²', SIM.toe], ['iniş 2, kalkış 100', { down: [2, 2], up: [100, 100] }], ['iniş 3, kalkış 200', { down: [3, 3], up: [200, 200] }],
      ['iniş 4, kalkış 400', { down: [4, 4], up: [400, 400] }], ['iniş 6, kalkış 1500 (mevcut testlerdeki gibi ani)', { down: [6, 6], up: [1500, 1500] }]]) {
      const old = SIM.toe;
      SIM.toe = toe;
      const r = each('near', 240, {}, (s) => scoreVideo(s, truthOf(s)));
      line('  ' + name + ': basış', mean(r.flatMap((x) => x.diffs.on)).toFixed(1), '· kalkış', mean(r.flatMap((x) => x.diffs.off)).toFixed(1), '· isabet', pct(r.reduce((a, b) => a + b.hit, 0), r.reduce((a, b) => a + b.due, 0)));
      SIM.toe = old;
    }
  }
  return text.join('\n');
}

/* ── Table ── */
const first = () => JSON.parse(fs.readFileSync(FIRST, 'utf8')).results;
const num = (x, d = 1) => (x == null ? '—' : x.toFixed(d).replace('.', ','));
function table(saved) {
  const rows = Object.entries(saved.results);
  const cell = (r, k, d = 1) => (r[k] ? num(r[k][0], d) + ' ± ' + num(r[k][1], d) : '—'), val = (r, k, d = 1) => num(r[k]?.[0], d);
  const block = (title, head, body) => ['', '## ' + title, '', '| ' + head.join(' | ') + ' |', '|' + head.map(() => '---').join('|') + '|', ...body.map((r) => '| ' + r.join(' | ') + ' |')];
  const simple = (title, keys, d = 1, list = rows) => block(title, ['Koşul', ...keys.map((k) => ALL[k][0])], list.map(([n, r]) => [n, ...keys.map((k) => cell(r, k, d))]));
  const films = rows.filter(([, r]) => r.j23), start = first();
  return [
    '# Sprint Analizi · yapay ölçüm',
    '',
    '<!-- Üretilmiş dosya: node tools/sprint-bench.js --save -->',
    'Yapay koşucuyla ölçüldü, **gerçek doğruluk değildir**. Ölçütler ve kabul koşulları: [sprint-plan.md](sprint-plan.md).',
    '',
    `Kaynak özeti \`${saved.version.source}\`, tespit sürümü ${saved.version.detection}. Her satır ${saved.settings.seeds[1]} ayrı koşu ve gürültü (tohum ${saved.settings.seeds[0]} ve sonrası). Başlangıç, düzeltmelerden önceki sürüm 1'dir. ± gürültü payıdır: hiçbir şey değişmeden, yalnız sporcu ve gürültü farklıyken iki sonuç arasında beklenen farkın %95 sınırı. — yeterli veri yok demektir.`,
    ...block('Ana ölçüler, başlangıç → şimdi', ['Koşul', ...Object.values(MAIN).map(([name]) => name)],
      rows.map(([n, r]) => [n, ...Object.keys(MAIN).map((k) => cell(start[n], k) + ' → ' + val(r, k))])),
    ...simple('Olaylar, koşu başına', ['silentEventsN', 'missing', 'extra', 'late', 'foot'], 2),
    ...simple('Basış ve kalkış zamanı', ['onBias', 'onMae', 'offBias', 'offMae', 'contact']),
    ...simple('Uyarısız yanlış açı, ters bacak, kayan nokta', ['silentAnglesN', 'turned', 'slid']),
    ...block('Açı hatası (°): ortalama mutlak hata / sistematik sapma', ['Koşul', ...Object.values(names)],
      rows.map(([n, r]) => [n, ...Object.keys(names).map((k) => val(r, k + '.mae') + ' / ' + val(r, k + '.bias'))])),
    ...block('Uyarısız yanlış açı, türe ve tarafa göre (koşu başına, sol / sağ)', ['Koşul', ...Object.values(names)],
      rows.map(([n, r]) => [n, ...Object.keys(names).map((k) => val(r, k + '.sol', 2) + (['trunk', 'spread'].includes(k) ? '' : ' / ' + val(r, k + '.sağ', 2)))])),
    ...block('Uyarısız yanlış nokta, ekleme göre (bütün karelerin %’si: toplam · sol / sağ · kameraya yakın / uzak bacak)', ['Koşul', ...Object.values(jointNames)],
      films.map(([n, r]) => [n, ...Object.keys(jointNames).map((k) => ['', '.sol', '.sağ', '.yakın', '.uzak'].map((x) => val(r, 'j' + k + x))).map(([a, b, c, d, e]) => `${a} · ${b} / ${c} · ${d} / ${e}`)])),
    ...block('Gereksiz uyarı alan nokta, ekleme göre (doğru noktaların %’si)', ['Koşul', ...Object.values(jointNames)],
      films.map(([n, r]) => [n, ...Object.keys(jointNames).map((k) => val(r, 'j' + k + '.boşuna'))])),
    '',
  ].join('\n');
}

/* ── Old against new ── */
function compare(old, now) {
  const size = (k, v) => (/Bias$|\.bias$|^contact$/.test(k) ? Math.abs(v) : v), worse = { main: 0, detail: 0 };
  for (const [part, title, list] of [['main', 'Ana ölçüler', MAIN], ['detail', 'Ayrıntı', DETAIL]]) {
    console.log('\n' + title + ' · gürültü payını aşan farklar');
    for (const [id, r] of Object.entries(now.results)) for (const [k, [name, , better = -1]] of Object.entries(list)) {
      const a = old.results[id]?.[k], b = r[k];
      if (!a || !b) { if (a || b) console.log('  ?  ' + id + ' · ' + name + ': ' + num(a?.[0], 2) + ' → ' + num(b?.[0], 2)); continue; }
      const gain = better * (size(k, b[0]) - size(k, a[0]));
      if (Math.abs(gain) <= a[1] + 1e-9) continue;
      if (gain < 0) worse[part]++;
      console.log((gain > 0 ? '  +  ' : '  −  ') + id + ' · ' + name + ': ' + num(a[0], 2) + ' → ' + num(b[0], 2) + ' (pay ' + num(a[1], 2) + ')');
    }
  }
  const same = old.legacy === now.legacy;
  console.log('\nAna ölçülerde ' + worse.main + ', ayrıntıda ' + worse.detail + ' kötüleşme. Eski arşiv panelinin sonucu ' + (same ? 'aynı.' : 'DEĞİŞTİ: ' + old.legacy + ' → ' + now.legacy));
  return worse.main + (same ? 0 : 1);
}

async function main() {
  const has = (x) => process.argv.includes(x);
  if (has('--proof')) return console.log((await share(PROOF, { proof: true })).join('\n'));
  const seeds = has('--tune') ? SEEDS.tune : SEEDS.accept;
  const only = has('--only') ? process.argv[process.argv.indexOf('--only') + 1].split(',') : null;
  choose(only);
  if (only && has('--save')) throw Error('--save bütün düzeltmeler açıkken çalışır.');
  if (has('--same')) return console.log(sameTable((await share(RUNS.length, { seeds, same: true })).flat()));
  const now = { version: version(), settings: { seeds, limit: LIMIT, sim: SIM, cases: Object.fromEntries(CASES) }, legacy: legacy(), results: await measure(seeds, only) };
  if (has('--save')) {
    fs.writeFileSync(LAST, JSON.stringify(now).replace(/("(?:İlk dört adım|Video analizi) · |"legacy"|"results")/g, '\n$1') + '\n');
    fs.writeFileSync(TABLE, table(now));
    console.log('Kaydedildi: ' + path.relative(process.cwd(), LAST) + ', ' + path.relative(process.cwd(), TABLE));
  } else if (has('--tune')) console.log(table(now));
  else process.exitCode = compare(JSON.parse(fs.readFileSync(has('--last') ? LAST : FIRST, 'utf8')), now) ? 1 : 0;
}
if (!isMainThread) choose(workerData.only);
if (!isMainThread) parentPort.on('message', (n) => parentPort.postMessage([n, workerData.proof ? proof(n) : workerData.same ? sameRun(RUNS[n], workerData.seeds) : measureRun(RUNS[n], workerData.seeds)]));
else if (require.main === module) main();
module.exports = { D, video, card, scoreVideo, scoreCard, truthOf, measure, legacy, LIMIT, CASES };
