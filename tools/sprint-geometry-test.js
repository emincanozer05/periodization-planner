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
  // Tapes wherever the coach put them: the same view of 0, 2.5 and 10 m. x = 100 m / (1 + m / 20).
  const seen = (d) => (100 * d) / (1 + d / 20),
    own = G.calibration([seen(0), 10, seen(2.5), 10, seen(10), 10], [2.5, 10]).metres;
  for (const d of [0, 1, 2.5, 6, 9.9]) assert.ok(Math.abs(own(seen(d)) - d) < 1e-9, 'at ' + d);
  for (const at of [[6, 3], [0, 6], [3, NaN], [5.9, 6]])
    assert.throws(() => G.calibration([0, 10, 200, 10, 500, 10], at), /Bant mesafelerini/);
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
test('joints moved by hand change their own frame, follow their leg and never touch the model', () => {
  const f = race(),
    raw = JSON.stringify(f);
  const sample = (fixes, flips = []) => G.measure(run, f, 1, markers, flips, fixes);
  const plain = sample([]);
  assert.equal(plain.fixes, undefined);
  // Left knee of the first touchdown straight above the ankle: upright shin, other moments as before.
  const moved = sample([{ i: 0, k: 25, x: 55, y: 150 }, { i: 0, k: 25, x: 60, y: 140 }, { i: 99, k: 25, x: 1, y: 1 }]);
  assert.equal(moved.steps[0].shin, 0);
  assert.notEqual(moved.steps[0].knee, plain.steps[0].knee);
  assert.deepEqual(moved.steps.slice(1), plain.steps.slice(1));
  assert.deepEqual(moved.fixes, [0, 25, 60, 140], 'the last position of a marked frame, stored flat');
  assert.equal(JSON.stringify(f), raw);
  // Once the sides are swapped the shown left knee is the model's right one.
  assert.equal(G.source(25, 0, [0]), 26);
  assert.equal(G.source(26, 1, [0, 1]), 26);
  assert.equal(G.source(11, 0, [0]), 11);
  assert.deepEqual(G.corrected(f[0], 0, [0], [{ i: 0, k: 26, x: 7, y: 8 }]).p[25], [7, 8, 1]);
  // A joint the model lost can be placed, a doubtful frame is measured with a low score.
  f[0].p[25][2] = 0;
  f[1].multi = true;
  assert.equal(sample([]).steps[0].shin, null);
  assert.equal(sample([]).steps[0].extension, null);
  const placed = sample([{ i: 0, k: 25, x: 60, y: 140 }, { i: 1, k: 25, x: 130, y: 140 }]);
  assert.equal(placed.steps[0].shin, 0);
  assert.equal(placed.scores[0], 100);
  assert.equal(placed.steps[0].extension, 90);
  assert.ok(placed.scores[1] < 70);
  // A frame without any body, and the replay shows what was measured.
  f[3].p = [];
  const two = [{ i: 3, k: 23, x: 10, y: 10 }, { i: 3, k: 24, x: 10, y: 10 }];
  assert.equal(sample(two).steps[1].trunkTO, null);
  const saved = { algo: 1, samples: G.pack(run, f), geometry: { flips: [], fixes: two.flatMap((x) => [x.i, x.k, x.x, x.y]) } };
  assert.deepEqual(G.replayed(saved, 3).p[24], [10, 10, 1]);
});
test('every joint offered for a moment is one its numbers depend on', () => {
  const f = race();
  const base = JSON.stringify(G.measure(run, f, 1, markers, []).steps);
  for (let n = 0; n < 9; n++) {
    const list = G.used(n, 0, true);
    for (let k = 11; k < 33; k++) {
      const p = f[n].p[k];
      const next = G.measure(run, f, 1, markers, [], [{ i: n, k, x: p[0] + 9, y: p[1] + 7 }]);
      assert.equal(JSON.stringify(next.steps) !== base, list.includes(k), n + ' · ' + k);
    }
  }
  assert.deepEqual(G.used(8, 0, false), []);
  assert.ok(!G.used(0, 0, false).includes(31));
});
test('the close-up keeps the whole body inside the picture', () => {
  const f = race();
  for (const body of [f[0], f[8], { p: [] }, null]) {
    const box = G.around(body, 640, 360);
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.w <= 640 && box.y + box.h <= 360 && box.w > 0 && box.h > 0);
    for (const p of body?.p.slice(11) || [])
      if (p[0] > 0 && p[0] < 640)
        assert.ok(p[0] >= box.x && p[0] <= box.x + box.w && p[1] >= box.y && p[1] <= box.y + box.h);
  }
  assert.ok(G.around(f[3], 640, 360).w < 400);
});
test('replay uses numeric flat storage and retains events on very long clips', () => {
  const f = race(),
    frames = Array.from({ length: 3000 }, (_, i) => f[i % 9]);
  const long = { ...run, marks: run.marks.map((n) => n * 347) };
  const data = G.pack(long, frames);
  assert.ok(data.every(Number.isSafeInteger) && data.length <= 609 * G.width);
  assert.deepEqual(G.replayed({ algo: 1, samples: data, geometry: { flips: [0] } }, 0).p[31], f[0].p[32]);
  const saved = G.sampled(data);
  assert.ok(long.marks.every((i) => saved.includes(i)));
});

test('a trial keeps the joints of the calculation apart from the corrections', () => {
  const f = race();
  f[2].swap = true;
  f[4].multi = true;
  f[5].overlap = true;
  const samples = G.pack(run, f),
    fixes = [1, 25, 60, 140],
    at = (n, geometry) => G.replayed({ algo: 1, samples, geometry }, n);
  // Nothing of the coach is in the stored joints, the replay puts it on top.
  assert.deepEqual(at(1, { flips: [], fixes: [] }).p[25], f[1].p[25]);
  assert.deepEqual(at(1, { flips: [], fixes }).p[25], [60, 140, 1]);
  assert.deepEqual(at(3, { flips: [3] }).p[25], f[3].p[26]);
  assert.deepEqual(samples, G.pack(run, f));
  // Frames with a doubt keep their joints and say what it is.
  for (const [n, k] of [[2, 'swap'], [4, 'multi'], [5, 'overlap']]) {
    const g = at(n, { flips: [] });
    assert.deepEqual(['swap', 'multi', 'overlap'].filter((x) => g[x]), [k]);
  }
  assert.deepEqual(G.sampled(samples), run.marks);
});
test('a trial saved before there were versions replays exactly as it did', () => {
  const { trial, shown } = require('./sprint-old-record.json');
  assert.ok(!('algo' in trial));
  shown.forEach((p, n) => assert.deepEqual(JSON.parse(JSON.stringify(G.replayed(trial, n).p)), p));
});
