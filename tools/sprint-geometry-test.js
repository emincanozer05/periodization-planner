const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readPart } = require('../assemble');
const G = new Function(readPart('app/409-sprint-geometry.ts') + ';return SprintGeometry')();
const run = { foot: 0, legCm: 100, fps: 240, marks: [0, 1, 2, 3, 4, 5, 6, 7, 8] };
const markers = [0, 300, 300, 300, 600, 300];
function race(dir = 1) {
  return run.marks.map((i) => {
    const p = Array(33)
      .fill(null)
      .map(() => [0, 0, 1]);
    for (let side = 0; side < 2; side++) {
      const x = 40 + 50 * i;
      const set = (k, dx, y) => (p[k + side] = [dir === 1 ? x + dx : 600 - x - dx, y, 1]);
      set(11, 50, 50);
      set(23, 0, 100);
      set(25, side ? -40 : 40, 140);
      set(27, side ? -60 : 20, 160);
      set(31, side ? -5 : 15, 175);
    }
    return { p };
  });
}
test('3-point perspective, mirrored runs, joint angles and signed landing distances', () => {
  const m = G.calibration([0, 10, 200, 10, 500, 10]).metres;
  assert.deepEqual([m(0), m(200), m(500), m(530)], [0, 3, 6, null]);
  assert.throws(() => G.calibration([0, 0, 330, 50, 600, 0]));
  assert.throws(() => G.calibration([0, 0, 300, 0, 250, 0]));
  const right = race(),
    left = race(-1);
  assert.equal(G.direction(left, 600), -1);
  assert.equal(G.direction(right, 600), 1);
  const a = G.measure(run, right, 1, markers, []);
  const b = G.measure(run, left, -1, [600, 300, 300, 300, 0, 300], []);
  assert.deepEqual(a.steps, b.steps);
  assert.throws(() => G.measure(run, left, -1, markers, []));
  assert.equal(a.mean.trunk, 45);
  assert.equal(a.mean.shin, 45);
  assert.equal(a.mean.spread, 90);
  assert.ok(a.steps[0].landing > 0 && a.steps[1].landing < 0);
  assert.ok(Math.abs(a.steps[0].length - 0.8) < 1e-8);
  assert.equal(a.mean.ratio, a.mean.length);
  assert.equal(a.steps[0].knee, 90);
  assert.equal(a.steps[0].extension, 90);
});
test('no calibration, missing/obscured joints, low capture rates and corrected frames', () => {
  const f = race();
  const sample = (patch = {}, line = markers, changes = []) =>
    G.measure({ ...run, ...patch }, f, 1, line, changes);
  assert.equal(sample({}, []).mean.length, null);
  assert.equal(sample({ marks: run.marks.slice(0, 8).concat(null) }).steps[3].ratio, null);
  const slow = sample({ fps: 60 });
  assert.equal(slow.mean.length, null);
  assert.equal(slow.mean.landing, null);
  assert.equal(slow.mean.trunk, 45);
  assert.ok(slow.scores.every((s) => s < 70));
  assert.ok(sample({}, markers, [0, 2]).steps[0].landing < 0);
  assert.ok(sample().steps[0].landing > 0);
  f[0].p[25][2] = 0;
  f[2].overlap = true;
  f[4].multi = true;
  const result = sample();
  assert.equal(result.steps[0].shin, null);
  assert.equal(result.steps[2].trunk, null);
  assert.ok(result.scores[2] < 70);
});
test('replay uses numeric flat storage and retains events on very long clips', () => {
  const f = race(),
    frames = Array.from({ length: 3000 }, (_, i) => f[i % 9]);
  const long = { ...run, marks: run.marks.map((n) => n * 347) };
  const data = G.pack(long, frames, [0]);
  assert.ok(data.every(Number.isSafeInteger) && data.length <= 609 * G.width);
  assert.deepEqual(G.unpack(data, 0).p[31], f[0].p[32]);
  const saved = data.filter((n, i) => i % G.width === 0);
  assert.ok(long.marks.every((i) => saved.includes(i)));
});
