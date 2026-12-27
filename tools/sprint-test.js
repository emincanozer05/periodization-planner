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
