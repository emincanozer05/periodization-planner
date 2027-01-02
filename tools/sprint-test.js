const assert = require('node:assert/strict'),
  fs = require('node:fs');
const M = require('node:vm').runInNewContext(
  ['config', 'math'].map((k) => fs.readFileSync(__dirname + `/../src/app/409-sprint-${k}.jsx`, 'utf8')).join('\n') + ';SprintMath',
);
const p = Array.from({ length: 33 }, () => [10, 10, 1]);
const frames = Array.from({ length: 80 }, (_, i) => ({ t: i / 100, p }));
const events = [
  { i: 10, type: 'on', foot: 0 },
  { i: 28, type: 'off', foot: 0 },
  { i: 35, type: 'on', foot: 1 },
  { i: 55, type: 'off', foot: 1 },
  { i: 60, type: 'on', foot: 0 },
];
const v = { frames, events, scale: 1, exact: true, dir: 1, ground: [20, 0] };
function values(contact, flight) {
  const r = M.report(v);
  assert.equal(Math.round(r.rows[0].contact), contact);
  assert.equal(Math.round(r.rows[0].flight), flight);
  assert.equal(r.freq, 4);
  assert.equal(r.rows[0].length, null);
  assert.equal(r.rows[2].contact, null);
}
values(180, 70);
events[1].i = 29;
values(190, 60);
assert.equal(M.report({ ...v, scale: 8 }).freq, 32);
assert.equal(M.report({ ...v, scale: 0 }).mean, null);
assert.equal(M.report({ ...v, exact: false }).freq, null);
assert(M.quality(frames));
assert(!M.quality(frames.filter((_, i) => i !== 25)));
assert(!M.quality([...frames, { t: 1 }]));
frames[2].duplicate = true;
assert(!M.quality(frames));
frames[21].overlap = true;
assert.equal(M.report(v).rows[0].contact, null);
frames[21].overlap = false;
frames[21].p = [];
assert.equal(M.report(v).freq, null);
frames[21].p = p;
events[1].i = 36;
assert.equal(M.report(v).rows[0].flight, null);
assert.equal(M.inner([0, 0], [1, 0], [1, 1]), 90);
assert.equal(M.inner([0, 0], [1, 0], [2, 0]), 180);
for (const dir of [1, -1]) {
  p[11] = [20 + dir * 10, 10, 1];
  p[23] = [20, 20, 1];
  p[25] = [20, 30, 1];
  p[27] = [20, 40, 1];
  const a = M.angles({ p }, 0, dir, 0);
  assert.equal(a.trunk, 45);
  assert.equal(a.shin, 90);
  assert.equal(a.knee, 180);
  assert.equal(a.diff, -45);
}
assert(!M.detect(frames, [10, 0]).some((e) => e.type === 'on'));
console.log('Sprint measurements OK');
// A missing intermediate toe-off must not fabricate flight time.
const sparse = M.report({ ...v, events: [events[0], { i: 28, type: 'off', foot: 0 }, events[2], events[4]] });
assert.equal(sparse.freq, 4);
assert.equal(sparse.rows[1].flight, null);
assert.equal(
  M.direction(
    Array.from({ length: 10 }, (_, i) => ({ p: p.map(() => [100 - i * 10, 1, 1]) })),
    100,
  ),
  -1,
);
const steps = Array.from({ length: 24 }, (_, i) => {
  const foot = p.map(() => [0, 100, 1]);
  foot[23] = [0, 10, 1];
  foot[24] = [0, 10, 1];
  if (i >= 5 && i < 15) for (const j of [27, 29, 31]) foot[j] = [0, 70, 1];
  return { t: i / 100, p: foot };
});
assert.deepEqual(
  Array.from(
    M.detect(steps, [100, 0]).filter((e) => !e.foot),
    (e) => e.type + e.i,
  ),
  ['initial0', 'off5', 'on15'],
);
// Kinematic table. A runner built from known segment angles, upright is 0 and forward is positive.
{
  const rad = Math.PI / 180;
  const pose = (dir, { trunk, legs }) => {
    const q = Array.from({ length: 33 }, () => [0, 0, 1]),
      go = ([x, y], a, len) => [x + dir * len * Math.sin(a * rad), y + len * Math.cos(a * rad), 1];
    for (const k of [0, 1]) {
      const [thigh, shin] = legs[k];
      q[23 + k] = [500, 300, 1];
      q[11 + k] = go(q[23 + k], 180 - trunk, 100);
      q[25 + k] = go(q[23 + k], thigh, 100);
      q[27 + k] = go(q[25 + k], -shin, 100);
      q[29 + k] = [q[27 + k][0] - dir * 10, q[27 + k][1] + 10, 1];
      q[31 + k] = [q[27 + k][0] + dir * 10, q[27 + k][1] + 10, 1];
    }
    return q;
  };
  const near = (a, b, tol = 0.01) => assert(Math.abs(a - b) < tol, a + ' ≠ ' + b);
  for (const dir of [1, -1]) {
    // Each leg swings as a sine, half a cycle apart: 40 frames, flexion 15 ± 45.
    const wave = (i, k) => 15 + 45 * Math.sin((2 * Math.PI * (i + 20 * k)) / 40);
    const run = Array.from({ length: 121 }, (_, i) => ({
      t: i / 240,
      p: pose(dir, { trunk: 38, legs: [0, 1].map((k) => [wave(i, k), k ? 24 : 33]) }),
    }));
    const marks = [0, 1, 2].flatMap((n) => [
      { i: 20 + 40 * n - 5, type: 'on', foot: 0 },
      { i: 30 + 40 * n - 5, type: 'off', foot: 0 },
      { i: 40 + 40 * n - 5, type: 'on', foot: 1 },
      { i: 50 + 40 * n - 5, type: 'off', foot: 1 },
    ]).filter((e) => e.i <= 120);
    const v = { frames: run, events: marks, ground: [900, 0], dir };
    const kin = M.kinematics(v);
    near(kin.fps, 240);
    for (const k of [0, 1]) {
      near(kin.trunk[k].v, 38);
      near(kin.shin[k].v, k ? 24 : 33);
      const off = marks.find((e) => e.type === 'off' && e.foot === k).i;
      near(kin.split[k].v, Math.abs(wave(off, 0) - wave(off, 1)));
      // The right leg swings between its second and later landings, the left one from the start.
      near(kin.drive[k].v, 60, 0.6);
      const landing = marks.find((e) => e.type === 'on' && e.foot === 1 - k).i;
      near(kin.swing[k].v, 180 - wave(landing, k) - (k ? 24 : 33));
      assert(kin.reach[k].v > -40 && kin.reach[k].v < 60);
    }
    assert.deepEqual(JSON.parse(JSON.stringify(M.report({ ...v, scale: 1, exact: true }).kin)), JSON.parse(JSON.stringify(kin)));
    // Ambiguous people or sides give no reading instead of a wrong one.
    run[marks[0].i].swap = true;
    assert.equal(M.kinematics(v).trunk[0], null);
    assert.equal(M.kinematics({ ...v, events: [] }).trunk[1], null);
  }
  // The foot under the centre of mass reads 0, ahead of it is positive in both directions.
  for (const dir of [1, -1]) {
    const upright = pose(dir, { trunk: 0, legs: [[0, 0], [0, 0]] });
    const at = (dx) => {
      const q = upright.map((x) => x.slice());
      for (const j of [27, 29, 31]) q[j][0] += dir * dx;
      return M.kinematics({ frames: [{ t: 0, p: q }], events: [{ i: 0, type: 'on', foot: 0 }], ground: [900, 0], dir }).reach[0].v;
    };
    near(at(0), 0);
    assert(at(60) > 5 && at(-60) < -5);
  }
  // Decision-screen measures: trunk at toe-off from the vertical, shin at touchdown from the ground ahead.
  for (const dir of [1, -1]) {
    const run = Array.from({ length: 121 }, (_, i) => ({
      t: i / 240,
      p: pose(dir, { trunk: 50 - i / 5, legs: [[20, i < 40 ? 45 : 30], [20, 38]] }),
    }));
    const events = [
      { i: 0, type: 'initial', foot: 1 },
      { i: 2, type: 'off', foot: 1 },
      { i: 10, type: 'on', foot: 0 },
      { i: 50, type: 'off', foot: 0 },
      { i: 60, type: 'on', foot: 1 },
      { i: 95, type: 'off', foot: 1 },
      { i: 100, type: 'on', foot: 0 },
      { i: 120, type: 'off', foot: 0 },
    ];
    const v = { frames: run, events, ground: [900, 0], dir, scale: 1, exact: true };
    const s = M.start(v);
    assert(s.complete);
    assert.equal(s.front, 0);
    near(s.v.trunk1, 40);
    near(s.v.trunk3, 26);
    near(s.v.shin1, 45);
    near(s.v.shin2, 52);
    near(s.c[0], 1000 / 6);
    near(s.v.contact, (40 + 35 + 20) / 3 / 0.24);
    near(s.v.hz, 2 / (90 / 240));
    near(s.fps, 240);
    // Slow motion: 240 fps stored as 30 has the same times once the ratio is known.
    const slow = M.start({ ...v, scale: 8, frames: run.map((f) => ({ ...f, t: f.t * 8 })) });
    near(slow.v.hz, s.v.hz);
    near(slow.fps, 240);
    // No ratio, no times. Angles stay.
    const blind = M.start({ ...v, scale: 0 });
    assert.equal(blind.v.contact, null);
    assert.equal(blind.v.hz, null);
    near(blind.v.trunk1, 40);
    // A missing toe-off or the same foot twice is not three steps.
    for (const bad of [events.filter((e) => e.i !== 95), events.map((e) => (e.i >= 60 && e.i < 100 ? { ...e, foot: 0 } : e)), events.slice(0, 6)]) {
      const x = M.start({ ...v, events: bad });
      assert(!x.complete);
      assert(Object.values(x.v).every((y) => y == null));
    }
  }
  // Step tables: every step at initial contact, mid-stance and toe-off, in both running directions.
  for (const dir of [1, -1]) {
    const mpp = 0.005,
      at = (i) => 0.004 * i; // hip travel in metres
    const run = Array.from({ length: 241 }, (_, i) => ({
      t: i / 240,
      p: pose(dir, { trunk: 40 - i / 10, legs: [[30, i < 40 ? 38 : 50], [-10, 5]] }).map(([x, y, s]) => [x + (dir * at(i)) / mpp, y, s]),
    }));
    const events = [
      { i: 20, type: 'on', foot: 0 }, { i: 60, type: 'off', foot: 0 },
      { i: 72, type: 'on', foot: 1 }, { i: 108, type: 'off', foot: 1 },
      { i: 120, type: 'on', foot: 0 },
    ];
    const v = { frames: run, events, ground: [900, 0], dir, scale: 1, exact: true, fps: 240, metresPerPixel: mpp };
    const r = M.steps(v), [a, b, c] = r.list;
    assert.equal(r.list.length, 3);
    assert.deepEqual([...a.t], [20 / 240, 40 / 240, 60 / 240]);
    near(a.trunk[0], 38); near(a.trunk[2], 34); assert.equal(a.trunk[1], null);
    near(a.shin[0], 38); near(a.shin[2], 50); near(b.shin[0], 5);
    near(a.hip[0], 180 - 38 - 30); near(b.hip[0], 180 - 32.8 + 10);
    near(a.knee[0], 180 - 30 - 38); near(a.knee[1], 100); near(a.knee[2], 100);
    // Toe 100 px × (sin 30 − sin 38) + 10 px from the hip, ahead is positive in both directions.
    near(a.reach[0], 100 * mpp * (100 * (Math.sin(30 * rad) - Math.sin(38 * rad)) + 10));
    assert(b.reach[0] < 0);
    assert.equal(a.reach[2], null);
    near(a.contact, 40 / 0.24); near(a.flight, 12 / 0.24); near(b.contact, 150);
    near(a.length, at(72) - at(20) + (b.reach[0] - M.steps({ ...v, events: [{ i: 20, type: 'on', foot: 0 }] }).list[0].reach[0]) / 100);
    // The last landing has no toe-off and no next step: unknown, not zero.
    for (const x of [c.contact, c.flight, c.length, c.trunk[2], c.knee[1]]) assert.equal(x, null);
    near(r.hz, 2 / (100 / 240)); assert.equal(r.n, 2);
    // Without a calibration there are no distances, without a camera rate no times. Angles stay.
    const px = M.steps({ ...v, metresPerPixel: 0 });
    assert(!px.scaled && px.list[0].length === null && px.list[0].reach[0] === null);
    near(px.list[0].contact, a.contact);
    const blind = M.steps({ ...v, fps: 0, scale: 0 });
    assert(blind.why && blind.hz === null && blind.list[0].contact === null && blind.list[0].flight === null);
    near(blind.list[0].trunk[0], 38); assert(blind.list[0].length != null);
    // Mid-stance can be set by hand, a frame outside the contact is ignored.
    assert.equal(M.steps({ ...v, events: [{ ...events[0], ms: 35 }, ...events.slice(1)] }).list[0].i[1], 35);
    assert.equal(M.steps({ ...v, events: [{ ...events[0], ms: 90 }, ...events.slice(1)] }).list[0].i[1], 40);
    // Frames confirmed for the first three steps count here too, the events themselves stay as they were.
    const marks = [{ i: 24 }, { i: 56 }, null, null, null, { i: 160 }];
    const m = M.steps({ ...v, marks }).list;
    assert.deepEqual([...m[0].i], [24, 40, 56]);
    assert.deepEqual([...m[1].i], [72, 90, 108]);
    assert.equal(m[2].i[2], 160);
    assert.equal(events[0].i, 20);
  }
  assert.deepEqual([0, 2, 3, 5, 9].map((n) => M.phase(n)), ['first', 'first', 'next', 'next', 'next']);
  assert.deepEqual([0, 4, 5].map((n) => M.phase(n, 4)), ['first', 'max', 'max']);
// Capture rate, not playback: 240 fps, touchdown 100, toe-off 148 and third touchdown 220.
near(M.contactMs(100, 148, 240), 200);
near(M.stepHz(100, 220, 240), 4);
{
  const upright = pose(1, { trunk: 20, legs: [[20, 45], [20, 38]] });
  // The file plays at 30 fps, the camera ran at 240.
  const clip = Array.from({ length: 260 }, (_, i) => ({ t: i / 30, p: upright }));
  const marks = [100, 148, 160, 205, 220, 260 - 1].map((i) => ({ i, ok: true }));
  const v = { frames: clip, events: [], marks, front: 0, fps: 240, scale: 8, ground: [900, 0], dir: 1, exact: true };
  let s = M.start(v);
  assert(s.complete && !s.why, s.why);
  near(s.c[0], 200);
  near(s.v.hz, 4);
  near(s.v.trunk1, 20);
  // Below 120 fps no times, angles stay.
  s = M.start({ ...v, fps: 100 });
  assert(/120/.test(s.why) && s.v.contact === null && s.v.hz === null);
  near(s.v.trunk1, 20);
  // A real-time 120 fps file cannot come from a 60 fps camera, dropped frames give impossible times.
  const quick = clip.map((f, i) => ({ ...f, t: i / 240 }));
  assert(/Dosya/.test(M.start({ ...v, frames: quick, fps: 120 }).why));
  assert(/gerçekçi/.test(M.start({ ...v, fps: 1000 }).why));
  // Wrong order and an empty slot stop everything. A skipped frame only matters inside the three steps.
  const swapMarks = marks.slice(); swapMarks[1] = { i: 170 };
  assert(!M.start({ ...v, marks: swapMarks }).complete);
  assert(!M.start({ ...v, marks: [null, ...marks.slice(1)] }).complete);
  assert.equal(M.start({ ...v, frames: clip.map((f, i) => (i > 40 ? f : { ...f, t: f.t - 1 })) }).why, '');
  assert(/eksik/.test(M.start({ ...v, frames: clip.map((f, i) => (i > 120 ? f : { ...f, t: f.t - 1 })) }).why));
  // No pose at all: hand-marked times still work.
  s = M.start({ ...v, frames: clip.map((f) => ({ ...f, p: [] })) });
  near(s.v.contact, (48 + 45 + 39) / 3 / 0.24);
  assert.equal(s.v.trunk1, null);
}
}
console.log('Sprint kinematics OK');
// The runner is followed, bystanders are not. People: [x, hip y, torso length], a pose swaps list order halfway.
{
  const body = (x, y, size) => Array.from({ length: 33 }, (_, i) => [x, i < 13 ? y - size : i < 25 ? y : y + size + i, 1]);
  const W = 1000, H = 600;
  const clip = (extra) => Array.from({ length: 60 }, (_, i) => {
    const run = body(100 + 13 * i, 300, 90), stand = extra(i);
    return { t: i / 60, duplicate: false, people: i % 2 ? [run, ...stand] : [...stand, run] };
  });
  // Two bystanders far behind the hall: nothing is lost.
  let r = M.track(clip(() => [body(300, 100, 40), body(800, 110, 45)]), W, H);
  assert.equal(r.people, 3);
  assert(r.frames.every((f, i) => f.p[23][0] === 100 + 13 * i && !f.multi));
  // A larger person right behind the running line only spoils the frames where they overlap.
  r = M.track(clip(() => [body(500, 280, 110)]), W, H);
  assert(r.frames.every((f, i) => f.p[23][0] === 100 + 13 * i));
  const bad = r.frames.filter((f) => f.multi).length;
  assert(bad > 5 && bad < 25);
  // The next candidate can be chosen by hand.
  assert(M.track(clip(() => [body(500, 280, 110)]), W, H, 1).frames.every((f) => f.p[23][0] === 500));
  // A lost frame stays empty and the track goes on, the same person twice is one person.
  const gap = clip(() => []);
  gap[20].people = gap[21].people = [];
  gap[30].people.push(gap[30].people[0].map((p) => p.slice()));
  r = M.track(gap, W, H);
  assert.equal(r.people, 1);
  assert.equal(r.frames[20].p.length, 0);
  assert.equal(r.frames.filter((f) => f.p.length).length, 58);
  assert(!r.frames[30].multi);
  assert.equal(M.track([{ t: 0, people: [] }], W, H).people, 0);
}
console.log('Sprint runner tracking OK');
require('./sprint-timing-test');
require('./sprint-detection-test');
require('./sprint-geometry-test');
require('./sprint-insights-test');
require('./sprint-analysis-test');
require('./sprint-run-test');
require('./sprint-field-test');
