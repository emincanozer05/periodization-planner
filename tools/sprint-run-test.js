// The saved four-step trial: numbers stay as they are until the coach asks for a new calculation.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readPart } = require('../assemble');
const { simulate } = require('./sprint-sim');
// `ahead` is what a later release would have.
const load = (ahead = 0) => {
  const names = ['math.jsx', 'timing.ts', 'detection.ts', 'geometry.ts', 'run.ts'].map((n) => 'app/409-sprint-' + n);
  const code = names.map(readPart).join('\n'), now = /const version = (\d+);/g;
  assert.equal(code.match(now).length, 1);
  return new Function(code.replace(now, (_, n) => 'const version = ' + (+n + ahead) + ';') +
    ';return {M:SprintMath,T:SprintTiming,D:SprintDetection,G:SprintGeometry,R:SprintRun}')();
};
const { M, T, D, G, R } = load(), later = load(1).R, V = D.version;
const copy = (x) => JSON.parse(JSON.stringify(x));

// What the editor saves for a video, with the coach's corrections on top of the automatic result.
function saved({ marks, flips = [], fixes = [] } = {}) {
  const s = simulate(7, 'near', 240, {}), clip = T.timeline(s.raw.map((_, i) => i * 100), 24000), key = [1, 2, 3, 4];
  const { frames } = M.track(s.raw, s.w, s.h), poses = D.smooth(frames, D.quality(frames, s.w, s.h, 240), 240);
  const auto = R.detect(frames, s.w, s.h, clip, 240), dir = G.direction(frames, s.w);
  const run = T.measure(clip, { fps: 240, confirmed: true, foot: auto.foot, legCm: 90, gates: [], marks: marks ? marks(auto.marks) : auto.marks });
  run.geometry = G.measure(run, poses, dir, [], flips, fixes.map((x) => ({ ...x, i: run.marks[x.n] })));
  const trial = { ...run, algo: V, clip: key, samples: G.pack(run, poses), auto: R.original(clip, run, auto, poses, dir, []) };
  return { trial: copy(trial), stored: { v: 1, raw: s.raw, w: s.w, h: s.h, key, clip } };
}

test('calculated again with the same version nothing moves', () => {
  const { trial, stored } = saved(), before = JSON.stringify(stored);
  const { before: was, ...next } = copy(R.renew(trial, stored));
  assert.deepEqual(next, trial);
  const { samples, ...old } = trial;
  assert.deepEqual(was, [old]);
  assert.equal(JSON.stringify(stored), before, 'the raw joints are only read');
});
test('a later version keeps the old result, its own number and the order', () => {
  const { trial, stored } = saved();
  const next = copy(later.renew(trial, stored));
  assert.equal(next.algo, V + 1);
  assert.equal(next.auto.v, V + 1);
  assert.equal(next.before[0].algo, V);
  assert.deepEqual(next.before[0].steps, trial.steps);
  assert.deepEqual(next.before[0].geometry, trial.geometry);
  const again = copy(later.renew(next, stored));
  assert.deepEqual(again.before.map((r) => r.algo), [V + 1, V]);
  assert.ok(again.before.every((r) => !r.samples && !r.before), 'what is kept stays small');
});
test('a tilted video of version 1 gets its missing steps, the old result stays', () => {
  const s = simulate(7, 'near', 240, { roll: 3 }), clip = T.timeline(s.raw.map((_, i) => i * 100), 24000);
  const { frames } = M.track(s.raw, s.w, s.h), found = (on) => {
    D.fixes.ground = on;
    const { marks } = R.detect(frames, s.w, s.h, clip, 240);
    D.fixes.ground = true;
    return marks.filter((m) => m != null).length;
  };
  assert.ok(found(false) < 6, 'the reason for the correction');
  assert.equal(found(true), 9);
});
test("the coach's marks, joints and legs stay in front", () => {
  const fixes = [{ n: 2, k: 25, x: 300, y: 200 }];
  const { trial, stored } = saved({ marks: (m) => m.map((x, n) => (n === 3 ? x + 2 : x)), flips: [5], fixes });
  const next = copy(later.renew(trial, stored));
  assert.deepEqual(next.marks, trial.marks);
  assert.deepEqual(next.geometry.fixes, trial.geometry.fixes);
  assert.deepEqual(next.geometry.flips, [5]);
  assert.notDeepEqual(next.auto.marks, next.marks, 'the automatic ones stay apart');
});
test('without the raw joints of this video nothing is calculated', () => {
  const { trial, stored } = saved(), before = JSON.stringify(trial);
  for (const s of [undefined, { ...stored, key: [9, 9, 9, 9] }]) assert.throws(() => R.renew(trial, s), /tekrar analiz et/);
  assert.equal(JSON.stringify(trial), before);
  // A trial saved before there were versions has no raw joints either.
  assert.throws(() => R.renew(require('./sprint-old-record.json').trial, undefined), /tekrar analiz et/);
});
