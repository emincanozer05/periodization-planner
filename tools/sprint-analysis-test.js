// Full video analysis: angles, step parameters, corrections, saving. No browser needed.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readPart } = require('../assemble');
const parts = ['math.jsx', 'timing.ts', 'detection.ts', 'geometry.ts', 'analysis.ts'].map((n) => readPart('app/409-sprint-' + n));
const { SprintAnalysis: A, SprintTiming: T } = new Function(parts.join('\n') + ';return {SprintAnalysis,SprintTiming}')();
const near = (a, b, e = 1e-6) => assert.ok(a != null && Math.abs(a - b) <= e, a + ' instead of ' + b);

// Body built from angles, so every expected value is known beforehand.
const rad = Math.PI / 180;
function figure({ trunk = 20, shin = 10, knee = 150, ankle = 100, shoulder = 40, elbow = 90, dir = 1, at = [300, 200], v = 0.95 } = {}) {
  // `lean` is the direction of a segment from the vertical, forward positive, pointing up.
  const go = ([x, y], lean, d) => [x + dir * d * Math.sin(lean * rad), y - d * Math.cos(lean * rad)];
  const p = Array.from({ length: 33 }, () => [0, 0, 0]);
  const hip = at,
    chest = go(hip, trunk, 60);
  // Knee bends backwards: the shin leans forward by `shin`, the thigh by shin - (180 - knee).
  const thigh = shin - (180 - knee);
  const kneeAt = go(hip, thigh + 180, 50),
    foot = go(kneeAt, shin + 180, 50);
  // The foot opens `ankle` from the shank, in front of it.
  const toe = go(foot, shin + ankle, 18);
  const elbowAt = go(chest, trunk + 180 - shoulder, 30),
    hand = go(elbowAt, trunk + 180 - shoulder + 180 - (180 - elbow) + 180, 28);
  for (const s of [0, 1]) {
    Object.entries({ 11: chest, 13: elbowAt, 15: hand, 23: hip, 25: kneeAt, 27: foot, 29: foot, 31: toe }).forEach(
      ([k, q]) => (p[+k + s] = [...q, v]),
    );
  }
  return p;
}
test('seven angles equal the angles the figure was built from, both running directions', () => {
  for (const dir of [1, -1]) {
    const want = { trunk: 42, shin: -8, knee: 133, ankle: 104, shoulder: 35, elbow: 88 };
    const got = A.angles({ p: figure({ ...want, dir }) }, dir);
    for (const [k, v] of Object.entries(want)) near(got[k][0].v, v, 1e-6);
    // Hip: between trunk and thigh. Thigh leans shin - (180 - knee) = -55 from the vertical.
    near(got.hip[1].v, 180 - Math.abs(42 - -55), 1e-6);
    assert.equal(got.trunk.length, 1);
    assert.equal(got.knee[0].low, false);
  }
});
test('angles do not depend on the size or position of the picture', () => {
  const p = figure({ trunk: 33 }),
    a = A.angles({ p }, 1);
  for (const [scale, dx, dy] of [[0.37, 11, -4], [3.2, -90, 55]]) {
    const b = A.angles({ p: p.map(([x, y, v]) => [x * scale + dx, y * scale + dy, v]) }, 1);
    for (const k of A.angleKeys) a[k].forEach((r, i) => near(b[k][i].v, r.v, 1e-9));
  }
});
test('a joint that was not seen is never filled in, an unsure one is marked', () => {
  const p = figure();
  p[25] = [p[25][0], p[25][1], 0.2];
  p[15] = [p[15][0], p[15][1], 0.5];
  const f = { p },
    a = A.angles(f, 1);
  assert.equal(a.knee[0], null);
  assert.equal(a.hip[0], null);
  assert.equal(a.shin[0], null);
  assert.equal(a.ankle[0], null);
  assert.ok(a.knee[1]);
  assert.equal(a.elbow[0].low, true);
  assert.equal(a.elbow[1].low, false);
  assert.deepEqual(A.doubts(f), { missing: [25], low: [15] });
  for (const k of A.angleKeys) assert.ok(A.angles({ p, multi: true }, 1)[k].every((r) => r === null));
  assert.equal(A.angles(f, null).trunk[0], null, 'no lean without a running direction');
});

// 240 fps run. Ground contacts [foot, touchdown, toe-off].
const ground = [[0, 40, 64], [1, 90, 112], [0, 140, 163], [1, 190, 211], [0, 240, 262]];
const count = 300;
const tape = { points: [100, 300, 400, 300, 700, 300], at: [3, 6] };
function analysis(extra = {}) {
  const clip = T.timeline(Array.from({ length: count }, (_, i) => i * 100), 24000);
  const frames = Array.from({ length: count }, (_, i) => ({ p: figure({ at: [100 + 2 * i, 200] }) }));
  // Feet stand still on the ground, 130 px further with every step.
  ground.forEach(([foot, on, off], n) => {
    for (let i = on; i <= off; i++) frames[i].p[31 + foot] = [110 + 130 * n, 300, 0.95];
  });
  const events = ground.flatMap(([foot, on, off]) => [
    { i: on, foot, on: true, score: 90 },
    { i: off, foot, on: false, score: 90 },
  ]);
  return {
    clip, fps: 240, w: 1280, h: 720, key: [1, 2, 3, 4], dir: 1, still: true, frames,
    events, flips: [], fixes: [], tape: null, algo: 1, auto: events, ...extra,
  };
}
test('step times come from the frame times', () => {
  const m = A.measure(analysis());
  assert.equal(m.all.count, 5);
  assert.deepEqual(m.sides.map((s) => s.count), [3, 2]);
  near(m.steps[0].contact, (24 / 240) * 1000);
  near(m.steps[0].flight, (26 / 240) * 1000);
  near(m.steps[0].time, (50 / 240) * 1000);
  near(m.steps[0].hz, 4.8);
  near(m.steps[0].contact + m.steps[0].flight, m.steps[0].time);
  near(m.all.hz, 1000 / m.all.time);
  assert.deepEqual(m.steps[0].frames, [40, 52, 64]);
  // The last contact has no next one: nothing is assumed about it.
  assert.equal(m.steps[4].time, null);
  assert.equal(m.steps[4].flight, null);
  near(m.steps[4].contact, (22 / 240) * 1000);
});
test('a hole in the recording counts with its real duration', () => {
  const pts = Array.from({ length: count }, (_, i) => (i + (i > 70 ? 3 : 0)) * 100);
  const m = A.measure(analysis({ clip: T.timeline(pts, 24000) }));
  near(m.steps[0].time, (53 / 240) * 1000);
  near(m.steps[0].contact, (24 / 240) * 1000);
  near(m.steps[1].time, (50 / 240) * 1000);
});
test('slow motion is measured at the capture rate, a slow video gives no contact times', () => {
  const clip = T.timeline(Array.from({ length: count }, (_, i) => i * 100), 3000);
  near(A.measure(analysis({ clip })).steps[0].contact, 100);
  const slow = A.measure(analysis({ fps: 60 }));
  assert.equal(slow.all.contact, null);
  assert.equal(slow.all.flight, null);
  assert.ok(slow.all.time > 0);
  assert.equal(A.measure(analysis({ fps: 30 })).all.time, null);
  assert.ok(A.measure(analysis({ fps: 30 })).steps[0].angles[0].knee[0], 'angles stay');
  // Filmed at 240, played at 30: steps would take two seconds.
  assert.equal(A.rate(analysis({ clip, fps: 30 })), 240);
  assert.equal(A.rate(analysis()), null);
});
test('edited speed gives no times', () => {
  let t = 0;
  const pts = Array.from({ length: count }, (_, i) => (t += i > 100 && i < 130 ? 300 : 100));
  const m = A.measure(analysis({ clip: T.timeline(pts, 24000) }));
  assert.equal(m.even, false);
  assert.equal(m.all.time, null);
});
test('step length only with a valid calibration on a fixed camera', () => {
  assert.equal(A.measure(analysis()).all.length, null);
  const m = A.measure(analysis({ tape }));
  assert.ok(m.calibrated);
  // 600 px are 6 m here, feet land 130 px apart.
  near(m.steps[0].length, 1.3, 1e-9);
  assert.equal(m.steps[4].length, null);
  assert.equal(A.measure(analysis({ tape, still: false })).all.length, null);
  assert.equal(A.measure(analysis({ tape: { points: [100, 300, 400, 300], at: [3, 6] } })).calibrated, false);
  assert.throws(() => A.measure(analysis({ tape, dir: -1 })), /yön/);
});
test('asymmetry compares both sides and names the larger one', () => {
  const m = A.measure(analysis());
  const l = (24 + 23 + 22) / 3,
    r = (22 + 21) / 2;
  near(m.asym.contact.v, (200 * (l - r)) / (l + r), 1e-9);
  assert.equal(m.asym.contact.foot, 0);
  const one = analysis();
  one.events = one.events.slice(0, 2);
  assert.equal(A.measure(one).asym.contact, null, 'one side alone has no asymmetry');
});
test('a missing contact breaks the step, it is not bridged', () => {
  const a = analysis();
  a.events = a.events.filter((e) => e.i !== 90 && e.i !== 112);
  const m = A.measure(a);
  assert.equal(m.steps[0].broken, true);
  assert.equal(m.steps[0].time, null);
  assert.ok(m.steps[0].contact > 0);
});

test('a corrected joint changes exactly the angles that use it, on its own frame', () => {
  const a = analysis(),
    before = A.measure(a);
  const b = { ...a, fixes: [{ i: 40, k: 25, x: 250, y: 230 }] },
    after = A.measure(b);
  const [x, y] = [before.steps[0].angles[0], after.steps[0].angles[0]];
  for (const k of ['knee', 'hip', 'shin', 'ankle']) assert.notEqual(y[k][0].v, x[k][0].v, k);
  for (const k of ['trunk', 'shoulder', 'elbow']) assert.deepEqual(y[k], x[k], k);
  for (const k of ['knee', 'hip']) assert.deepEqual(y[k][1], x[k][1], 'the other leg stays');
  assert.deepEqual(after.steps[0].angles[1], before.steps[0].angles[1], 'other frames stay');
  assert.deepEqual(after.steps[0].contact, before.steps[0].contact);
  assert.deepEqual(a.frames[40].p[25], analysis().frames[40].p[25], 'the model is not overwritten');
  // Taken off the picture: empty, and back with the next position.
  const gone = A.measure({ ...a, fixes: [{ i: 40, k: 25, x: -1, y: -1 }] }).steps[0].angles[0];
  assert.equal(gone.knee[0], null);
  // A moved toe on a calibrated video changes the step length.
  const c = analysis({ tape }),
    moved = A.measure({ ...c, fixes: [{ i: 90, k: 32, x: 260, y: 300 }] });
  near(moved.steps[0].length, 1.5, 1e-9);
  near(moved.steps[1].length, 1.1, 1e-9);
});
test('moved, added and removed events are measured again', () => {
  const a = analysis();
  const old = a.events.find((e) => e.i === 64);
  const m = A.measure({ ...a, events: A.place(a.events, { i: 70, foot: 0, on: false }, old) });
  near(m.steps[0].contact, (30 / 240) * 1000);
  near(m.steps[0].flight, (20 / 240) * 1000);
  near(m.steps[0].time, (50 / 240) * 1000);
  assert.throws(() => A.place(a.events, { i: 30, foot: 0, on: false }, old), /basıştan sonra/);
  assert.throws(() => A.place(a.events, { i: 40, foot: 0, on: true }), /başka/);
  assert.equal(A.measure({ ...a, events: A.place(a.events, { i: 285, foot: 1, on: true }) }).all.count, 6);
  // A moment that was empty only takes a frame that belongs to its own step.
  const row = A.contacts(a.events)[1], open = a.events.filter((e) => e !== row.off);
  assert.throws(() => A.place(open, { i: 20, foot: row.foot, on: false }, null, row.on), /basıştan sonra/);
  assert.throws(() => A.place(open, { i: 200, foot: row.foot, on: false }, null, row.on), /sonraki basıştan önce/);
  assert.equal(A.contacts(A.place(open, { i: row.off.i, foot: row.foot, on: false }, null, row.on)).length, A.contacts(a.events).length);
  // The whole step changes its foot, the others stay as they are.
  const turned = A.turn(a.events, row);
  assert.deepEqual(A.contacts(turned).map((r) => r.foot), A.contacts(a.events).map((r, n) => (n === 1 ? 1 - r.foot : r.foot)));
  assert.deepEqual(turned.filter((e) => a.events.includes(e)).length, a.events.length - 2);
  const fewer = A.measure({ ...a, events: a.events.filter((e) => e !== old) });
  assert.equal(fewer.steps[0].contact, null);
  assert.equal(fewer.steps[0].frames[1], null, 'no middle of a contact without its end');
  near(fewer.steps[0].time, (50 / 240) * 1000);
});
test('swapped legs carry joints and contacts with them, and swap back', () => {
  const a = analysis();
  a.frames[140].p[25] = [250, 240, 0.95];
  const b = A.flip(a, 120);
  assert.deepEqual(b.events.map((e) => e.foot), [0, 0, 1, 1, 1, 1, 0, 0, 1, 1]);
  assert.deepEqual(A.body(b, 140).p[26], a.frames[140].p[25]);
  assert.deepEqual(A.body(b, 100), a.frames[100]);
  assert.deepEqual(A.flip(b, 120), a);
});

const blank = { id: 'new', date: '2026-05-01', year: 2026, battery: [], fms: { deepSquat: '' }, period: 'pre' };
const meta = { id: 's1', name: 'Deneme', date: '2026-05-01', phase: 'max' };
function quantised(extra) {
  const a = analysis(extra);
  // As the model's output is stored in memory.
  a.frames = a.frames.map((f) => ({ p: f.p.map(([x, y, v]) => [Math.round(4 * x) / 4, Math.round(4 * y) / 4, Math.round(63 * v) / 63]) }));
  return a;
}
test('a saved analysis opens with the same numbers and can be edited again', () => {
  const a = quantised({ tape, fixes: [{ i: 90, k: 26, x: 300, y: 250 }, { i: 90, k: 26, x: 301.5, y: 251 }], flips: [250] });
  a.frames[3] = undefined;
  a.clip = T.timeline(Array.from({ length: count }, (_, i) => (i + (i > 70 ? 2 : 0)) * 100), 24000);
  const r = JSON.parse(JSON.stringify(A.record(meta, a, 5)));
  const b = A.open(r);
  assert.deepEqual(A.measure(b), A.measure(a));
  assert.equal(b.frames[3], undefined);
  assert.equal(b.fixes.length, 1, 'only the last position of a joint is kept');
  assert.deepEqual(A.record(meta, b, 5), r, 'saving again changes nothing');
  const c = { ...b, events: A.place(b.events, { i: 68, foot: 0, on: false }, b.events[1]) };
  near(A.measure(A.open(A.record(meta, c, 6))).steps[0].contact, (28 / 240) * 1000);
  assert.ok(r.poses.length < 30000, 'one second of video stays small');
});
test('a long video keeps every measured frame', () => {
  const a = quantised(),
    r = A.record(meta, a, 1, 70),
    b = A.open(r);
  assert.ok(b.frames.filter(Boolean).length <= 70 + 20);
  assert.deepEqual(A.measure(b), A.measure(a));
});
test('save, rename, move to another day and delete leave other tests alone', () => {
  const other = { id: 't0', date: '2026-05-01', fms: { deepSquat: '2' }, battery: ['fms'] },
    far = { id: 't9', date: '2025-01-01', battery: [] };
  const r = A.record(meta, quantised(), 1);
  let tests = A.save([other, far], blank, r);
  assert.equal(tests.length, 2);
  assert.equal(tests[1], far);
  assert.deepEqual(tests[0].fms, other.fms);
  tests = A.save(tests, blank, { ...r, id: 's2', name: 'İkinci' });
  tests = A.save(tests, blank, { ...r, name: 'Yeni ad' });
  assert.deepEqual(tests[0].sprintVideo.list.map((x) => x.name), ['Yeni ad', 'İkinci']);
  tests = A.save(tests, { ...blank, date: '2026-06-02' }, { ...r, date: '2026-06-02' });
  assert.deepEqual(tests.map((t) => (t.sprintVideo?.list || []).length), [1, 0, 1]);
  assert.deepEqual(A.list(tests).map((x) => [x.date, x.name]), [['2026-06-02', 'Deneme'], ['2026-05-01', 'İkinci']]);
  tests = A.remove(tests, 's1', blank);
  assert.equal(tests.length, 2, 'the day made for the sprint goes with it');
  tests = A.remove(tests, 's2', blank);
  assert.deepEqual(tests, [other, far]);
  assert.deepEqual(A.remove(tests, 'nothing', blank), tests);
});
test('earlier four-step trials are listed and removed one by one', () => {
  const day = { ...blank, id: 'x', sprintAccel: { v: 1, trials: { 1: { fps: 240 }, 2: { fps: 240 } } } };
  assert.deepEqual(A.list([day]).map((x) => x.trial), ['1', '2']);
  const one = A.removeTrial([day], day.date, '1', blank);
  assert.deepEqual(Object.keys(one[0].sprintAccel.trials), ['2']);
  assert.deepEqual(A.removeTrial(one, day.date, '2', blank), []);
});
test('a full day refuses instead of exceeding the sync limit', () => {
  const day = (n) => [{ date: '2026-05-01', note: 'x'.repeat(n) }];
  assert.equal(A.room([], '2026-05-01', 's1'), 600);
  assert.ok(A.room(day(720000), '2026-05-01', 's1') < 600);
  assert.throws(() => A.room(day(759000), '2026-05-01', 's1'), /sığmıyor/);
  assert.equal(A.room(day(759000), '2026-05-02', 's1'), 600);
});

test('model output becomes an editable analysis with every step of the run', () => {
  const marks = [[0, 48, 86], [1, 108, 144], [0, 168, 202], [1, 228, 260], [0, 288, 318]];
  const raw = Array.from({ length: 340 }, (_, i) => {
    const x = 75 + 1.5 * i,
      p = Array.from({ length: 33 }, () => [x, 90, 0.96]);
    for (const k of [0, 1]) {
      const on = [[0, k ? 24 : 10], ...marks.filter((m) => m[0] === k).map((m) => m.slice(1))];
      const away = Math.min(...on.map(([a, b]) => Math.max(a - i, i - b + 1, 0)));
      const y = 330 - Math.min(65, away * 4);
      // A foot stays where it landed and catches up with the body within ten frames after toe-off.
      const now = on.find(([a, b]) => i >= a && i < b), last = on.filter(([, b]) => b <= i).pop();
      const foot = x - 1.5 * (now ? i - now[0] : last ? (last[1] - last[0]) * Math.max(0, 1 - (i - last[1]) / 10) : 0);
      p[k + 11] = [x + k * 6, 125, 0.98];
      p[k + 23] = [x + k * 6, 205, 0.99];
      p[k + 27] = [foot + 20 * k, y - 15, 0.98];
      p[k + 29] = [foot - 12, y - 2, 0.98];
      p[k + 31] = [foot + 14, y, 0.98];
    }
    return { t: i / 240, people: [p] };
  });
  const view = Uint8Array.from({ length: 64 * 36 }, (_, i) => ((i >> 2) % 2 ? 200 : 20));
  const clip = T.timeline(raw.map((_, i) => i * 100), 24000);
  const input = { raw, views: [view, view, view], w: 700, h: 360, key: [1, 2, 3, 4] };
  const { analysis: a, notes } = A.start(input, clip, 240);
  assert.deepEqual(notes, []);
  assert.equal(a.dir, 1);
  const rows = A.contacts(a.events);
  assert.equal(rows.length, 5, 'more than the first four steps, without the start from both feet');
  rows.forEach((r, n) => {
    assert.equal(r.foot, marks[n][0]);
    near(r.on.i, marks[n][1], 1);
    near(r.off.i, marks[n][2], 1);
  });
  // A moving camera costs the distances only.
  const shaken = A.start({ ...input, views: [view, view.map((v) => 220 - v), view.map((v) => (v > 99 ? 20 : 200))] }, clip, 240);
  assert.equal(shaken.analysis.still, false);
  assert.equal(shaken.analysis.events.length, a.events.length);
  assert.match(shaken.notes.join(), /Mesafe ölçülmez/);
  // Too slow to look for steps in: nothing is guessed.
  const slow = A.start(input, T.timeline(raw.map((_, i) => i * 100), 3000), 30);
  assert.deepEqual(slow.analysis.events, []);
  assert.throws(() => A.start({ ...input, raw: raw.map((f) => ({ ...f, people: [] })) }, clip, 240), /bulunamadı/);
});

// A run with known steps, looked at by the whole calculation. See sprint-sim.js.
const { simulate } = require('./sprint-sim');
const seen = (...more) => {
  const s = simulate(...more);
  return { raw: { raw: s.raw, w: s.w, h: s.h, key: [1, 2, 3, 4], still: true }, clip: T.timeline(s.raw.map((_, i) => i * 100), 24000) };
};
const text = JSON.stringify;
test('a record without a version opens with exactly the numbers it had', () => {
  const old = require('./sprint-old-record.json'),
    a = A.open(old.record);
  assert.ok(!('algo' in old.record) && !('auto' in old.record));
  assert.equal(a.algo, 1);
  assert.equal(a.auto, null, 'what the coach deleted from it is not known');
  assert.deepEqual(JSON.parse(text(A.measure(a))), old.measured);
  assert.deepEqual(a.events.map((e) => A.doubts(A.body(a, e.i))), old.doubts);
  // Saving it again keeps the numbers and its version.
  const again = A.record({ ...meta, name: 'Eski' }, a, 2);
  assert.equal(again.algo, 1);
  assert.ok(!('auto' in again));
  assert.equal(again.poses, old.record.poses);
  assert.deepEqual(JSON.parse(text(A.measure(A.open(again)))), old.measured);
});
test('a runner who comes in at speed keeps the first toe-off, a standing start has none', () => {
  const s = simulate(1, 'far', 240, { yaw: 10 }), clip = T.timeline(s.raw.map((_, i) => i * 100), 24000);
  const { analysis: a, notes } = A.start({ ...s, key: [1, 2, 3, 4] }, clip, 240);
  assert.ok(!s.events[0].on && !a.events[0].on && Math.abs(a.events[0].i - s.events[0].i) <= 12);
  assert.equal(a.events.length, s.events.length);
  assert.deepEqual(notes, []);
  // It has no contact time, and the steps are counted from the first touchdown.
  const { steps } = A.measure(a);
  assert.equal(steps[0].frames[0], a.events[1].i);
  const { raw, clip: time } = seen(1, 'near', 240, {});
  assert.ok(A.start(raw, time, 240).analysis.events[0].on, 'the feet of the stance leave without a step');
});
test('without a line on the ground the coach is told to check the steps', () => {
  const { raw, clip } = seen(1, 'near', 240, {});
  // A moving belt: the feet never stand still in the picture.
  const moving = raw.raw.map((f, i) => ({ ...f, people: f.people.map((p) => p.map(([x, y, v]) => [x + 4 * i, y, v])) }));
  const { analysis: a, notes } = A.start({ ...raw, raw: moving, w: 4000 }, clip, 240);
  assert.match(notes.join(), /Zemin çizgisi bulunamadı/);
  assert.ok(a.events.length && a.events.every((e) => e.score < 70));
});
test('what the calculation found stays next to what the coach made of it', () => {
  const { raw, clip } = seen(3, 'near', 240, {}),
    { analysis: a } = A.start(raw, clip, 240),
    found = text(a.auto), joints = text(a.frames);
  assert.equal(found, text(a.events));
  let b = { ...a, events: A.place(a.events, { ...a.events[2], i: a.events[2].i + 2 }, a.events[2]) };
  b = { ...b, events: A.turn(b.events, A.contacts(b.events)[3]), fixes: [{ i: a.events[0].i, k: 25, x: 5, y: 5 }] };
  b = A.flip({ ...b, events: b.events.slice(1) }, 300);
  const c = A.open(JSON.parse(text(A.record(meta, b, 1))));
  assert.equal(text(c.auto), found);
  assert.equal(text(b.frames), joints);
  assert.deepEqual(c.fixes, b.fixes);
  assert.deepEqual(c.flips, [300]);
  assert.equal(c.events.filter((e) => e.score == null).length, 3, 'the moved one and both of the turned step');
});
test('calculated again from the same raw joints: the same result, and the coach stays in front', () => {
  const { raw, clip } = seen(5, 'near', 240, {}),
    before = text(raw),
    { analysis: a } = A.start(raw, clip, 240),
    plain = A.renew(raw, a);
  assert.deepEqual(plain.notes, []);
  assert.deepEqual(plain.analysis, a);
  // Moved, deleted, added, turned, legs swapped, a joint moved, tapes.
  const [first, , third, fourth] = a.events;
  let b = { ...a, tape, fixes: [{ i: third.i, k: 25, x: 300, y: 200 }] };
  b = { ...b, events: A.place(b.events, { ...first, i: first.i - 4 }, first).filter((e) => e !== fourth) };
  b = A.flip(b, a.events[8].i);
  b = A.open(JSON.parse(text(A.record(meta, b, 1))));
  const now = A.renew(raw, b).analysis;
  assert.deepEqual(now.events, b.events);
  for (const k of ['fixes', 'flips', 'tape', 'dir', 'fps', 'still']) assert.deepEqual(now[k], b[k], k);
  assert.equal(text(now.auto), text(a.auto), 'the automatic ones are the new ones, untouched');
  assert.equal(text(raw), before, 'the raw joints are only read');
  // Everything automatic deleted: nothing comes back by itself.
  const alone = { ...a, events: [{ i: 200, foot: 1, on: true, score: null }] };
  assert.deepEqual(A.renew(raw, alone).analysis.events, alone.events);
  // A record from before the automatic events were kept says that deleted ones may be back.
  assert.match(A.renew(raw, { ...a, auto: null }).notes.join(), /silinen işaretler bilinmiyor/);
});
test('calculated again for the same one of two runners', () => {
  const { raw, clip } = seen(6, 'near', 240, {});
  const two = { ...raw, raw: raw.raw.map((f) => ({ t: f.t, people: f.people.flatMap((p) => [p, p.map(([x, y, v]) => [0.5 * x + 500, 0.5 * y, v])]) })) };
  const all = [0, 1].map((n) => A.start(two, clip, 240, n));
  assert.equal(all[0].people, 2);
  assert.notDeepEqual(all[0].analysis.frames, all[1].analysis.frames);
  for (const { analysis } of all) assert.deepEqual(A.renew(two, analysis).analysis.frames, analysis.frames);
});
test('the largest record stays inside the sync limit, also on a day that is nearly full', () => {
  // A long video with many steps, every one of them corrected by hand.
  const known = analysis(), long = 6000, a = analysis({ clip: T.timeline(Array.from({ length: long }, (_, i) => i * 100), 24000) });
  a.frames = Array.from({ length: long }, (_, i) => known.frames[i % count]);
  a.events = Array.from({ length: 116 }, (_, n) => ({ i: 40 + 50 * (n >> 1) + 20 * (n % 2), foot: (n >> 1) % 2, on: n % 2 === 0, score: 90 }));
  a.auto = a.events;
  a.fixes = a.events.map(({ i }) => ({ i, k: 25, x: 1234.25, y: 567.75 }));
  const pack = (most) => A.record(meta, a, Date.now(), most);
  const full = JSON.stringify(pack()).length;
  assert.ok(full < 100000, 'record ' + full);
  for (const used of [0, 600000, 680000, 700000, 715000, 725000]) {
    const day = [{ ...blank, note: 'x'.repeat(used) }];
    const r = pack(A.room(day, meta.date, 's1', pack(1)));
    const size = JSON.stringify(A.save(day, blank, r)[0]).length;
    assert.ok(size <= 760000, used + ' gives ' + size);
  }
  assert.throws(() => A.room([{ ...blank, note: 'x'.repeat(745000) }], meta.date, 's1', pack(1)), /sığmıyor/);
});
