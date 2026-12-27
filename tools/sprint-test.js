const assert = require('node:assert/strict'),
  fs = require('node:fs');
const M = require('node:vm').runInNewContext(
  fs.readFileSync(__dirname + '/../src/app/409-sprint-math.jsx', 'utf8') + ';SprintMath',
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
  const judge = (r, l, ...rest) => M.judge([l, r].map((v) => (v == null ? null : { v })), ...rest);
  const levels = (x) => [x.diff, x.level, x.side];
  assert.deepEqual(levels(judge(38, 39, [56, 56], -1)).slice(0, 2), [1, 1]);
  assert.deepEqual(levels(judge(24, 33, [41, 41], -1)), [9, 2, 1]);
  assert.deepEqual(levels(judge(78, 90, undefined, -1)), [12, 1, 1]);
  assert.deepEqual(levels(judge(19, 30, [16, 18], 1)), [11, 2, 0]);
  assert.equal(judge(19, 18, [16, 18], 1).level, 0);
  assert.equal(judge(60, 60, [16, 18], -1).level, 0);
  assert.deepEqual(levels(judge(30, null, [41, 41], -1)), [null, 1, null]);
  assert.equal(judge(78, null, undefined, -1).level, null);
  assert.equal(judge(null, null, [41, 41], -1).level, null);
}
console.log('Sprint kinematics OK');
