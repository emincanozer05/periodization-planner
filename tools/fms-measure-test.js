// FMS pictures: geometry, scaling, editing, old photos, comparison and the trip through the sync documents.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readPart } = require('../assemble');
const F = new Function(readPart('app/041-fms-measure.ts') + ';return FmsMeasure')();

const W = 1200, H = 1600;
const shot = (o = {}) => ({ id: 's1', move: 'deepSquat', view: 'side', side: '', pos: 'end', src: 'https://x/o.jpg', sm: 'https://x/s.jpg', w: W, h: H, cal: null, ...o });
const mark = (o = {}) => ({ id: 'm1', shot: 's1', tool: 'angle', region: 'knee', name: 'flex', side: 'right', pts: [], note: '', hidden: false, ...o });
// Points are given in picture pixels here.
const at = (w, h, ...p) => p.map((v, i) => v / (i % 2 ? h : w));
const val = (tool, p, s = shot()) => F.value({ tool, pts: at(s.w, s.h, ...p) }, s)?.v;
const polar = (x, y, r, a) => [x + r * Math.cos((a * Math.PI) / 180), y - r * Math.sin((a * Math.PI) / 180)];

test('three point angle is exact for every opening and direction', () => {
  for (let a = 0; a <= 180; a += 7.5)
    for (const turn of [0, 33, 145, 270]) {
      const v = [600, 800];
      assert.equal(val('angle', [...polar(...v, 300, turn), ...v, ...polar(...v, 170, turn + a)]), Math.round(a * 10) / 10);
      assert.equal(val('angle', [...polar(...v, 300, turn + a), ...v, ...polar(...v, 170, turn)]), Math.round(a * 10) / 10, 'order of the arms');
    }
});
test('slopes to the horizontal and the vertical, whichever end is marked first', () => {
  for (const a of [-89, -45, -12.3, -0.4, 0, 0.4, 7.7, 30, 89]) {
    const from = [600, 800], flat = polar(...from, 250, a), up = polar(...from, 250, 90 - a);
    assert.equal(val('horizontal', [...from, ...flat]), a);
    assert.equal(val('horizontal', [...flat, ...from]), a);
    assert.equal(val('vertical', [...from, ...up]), a);
    assert.equal(val('vertical', [...up, ...from]), a);
  }
  assert.equal(F.way('horizontal', 3), 'right');
  assert.equal(F.way('vertical', -3), 'left');
  assert.equal(F.way('angle', 30), '');
});
test('angle between two lines is the smaller one and ignores their direction', () => {
  for (const a of [0, 15, 60, 90]) {
    const p = [200, 300], q = [700, 900];
    for (const [s, t] of [[1, 1], [-1, 1], [1, -1]])
      assert.equal(val('lines', [...p, ...polar(...p, 200 * s, 20), ...q, ...polar(...q, 130 * t, 20 + a)]), a);
  }
});
test('distance needs a calibration and follows it', () => {
  const p = [100, 100, 400, 500];
  assert.equal(val('distance', p), undefined);
  assert.equal(val('distance', p, shot({ cal: { pts: at(W, H, 0, 0, 100, 0), cm: null } })), undefined);
  assert.equal(val('distance', p, shot({ cal: { pts: at(W, H, 0, 0, 100, 0), cm: 20 } })), 100);
  assert.equal(val('distance', p, shot({ cal: { pts: at(W, H, 50, 50, 50, 250), cm: 20 } })), 50, 'calibrated along the other axis');
});
test('incomplete or collapsed points give no value', () => {
  assert.equal(val('angle', [1, 1, 1, 1, 5, 5]), undefined);
  assert.equal(val('lines', [1, 1, 5, 5, 9, 9, 9, 9]), undefined);
  assert.equal(val('angle', [1, 1, 5, 5]), undefined);
  assert.equal(val('ref', [1, 1, 5, 5]), undefined);
  assert.equal(val('point', [1, 1]), undefined);
  assert.equal(F.value({ tool: 'angle', pts: [0, 0, 1, 0, 1, 1] }, shot({ w: 0, h: 0 })), null);
});
test('a smaller copy or another screen size gives the same value', () => {
  const p = [137, 251, 655, 790, 300, 1422, 800, 1500];
  for (const [tool, n] of [['angle', 6], ['horizontal', 4], ['vertical', 4], ['lines', 8], ['distance', 4]]) {
    const pts = at(W, H, ...p.slice(0, n)), cal = { pts: at(W, H, 10, 10, 210, 10), cm: 45 };
    const full = F.value({ tool, pts }, shot({ cal }));
    for (const k of [0.01, 0.25, 0.5, 3]) assert.deepEqual(F.value({ tool, pts }, shot({ w: W * k, h: H * k, cal })), full, tool + ' × ' + k);
  }
});
test('measurements are added, edited, hidden and deleted without touching the scores', () => {
  const scores = { deepSquat: '2', hurdleStep: { right: '3', left: '2' } };
  let f = F.addShot(scores, shot());
  f = F.putMark(f, mark({ pts: at(W, H, 600, 400, 600, 800, 900, 800) }));
  assert.equal(f.measures[0].value, 90);
  assert.equal(f.measures[0].unit, '°');
  f = F.putMark(f, { ...f.measures[0], pts: at(W, H, 600, 400, 600, 800, 600, 1200) });
  assert.equal(f.measures.length, 1);
  assert.equal(f.measures[0].value, 180);
  f = F.putMark(f, { ...f.measures[0], hidden: true });
  f = F.putMark(f, mark({ id: 'm2', tool: 'distance', pts: at(W, H, 0, 0, 300, 0) }));
  assert.equal(f.measures[1].value, null);
  f = F.setShot(f, 's1', { cal: { pts: at(W, H, 0, 0, 0, 100), cm: 10 } });
  assert.equal(f.measures[1].value, 30, 'calibration recalculates what is on the picture');
  assert.equal(f.shots[0].src, 'https://x/o.jpg');
  f = F.dropMark(f, 'm1');
  assert.deepEqual(f.measures.map((m) => m.id), ['m2']);
  f = F.dropShot(f, 's1');
  assert.deepEqual([f.shots, f.measures], [[], []]);
  assert.deepEqual([f.deepSquat, f.hurdleStep], [scores.deepSquat, scores.hurdleStep]);
  assert.deepEqual(Object.keys(scores), ['deepSquat', 'hurdleStep'], 'the record passed in is not changed');
});
test('photos from before this layer stay visible and move over on the first change', () => {
  const old = { photos: { deepSquat: { front: 'A', side: 'B' } } };
  assert.deepEqual(F.photos(old, 'deepSquat'), { front: 'A', side: 'B' });
  assert.deepEqual(F.photos(old, 'aslr'), {});
  let f = F.setShot(old, 'old_deepSquat_side', { w: 900, h: 600 });
  assert.deepEqual(F.photos(f, 'deepSquat'), { front: 'A', side: 'B' });
  assert.equal(f.photos.deepSquat.side, null);
  assert.equal(F.shots(f).length, 2);
  f = F.putMark(f, mark({ shot: 'old_deepSquat_side', pts: [0, 0, 1, 0, 1, 1] }));
  assert.equal(f.measures[0].value, 90);
  f = F.dropShot(F.dropShot(f, 'old_deepSquat_side'), 'old_deepSquat_front');
  assert.deepEqual([F.shots(f), f.measures], [[], []]);
});

test('the two photos of the test screen and the profile are the same pictures', () => {
  let f = F.setPhoto({ deepSquat: '2' }, 'deepSquat', 'front', 'A');
  assert.deepEqual(f, { deepSquat: '2', photos: { deepSquat: { front: 'A' } } }, 'saved as before');
  f = F.putMark(F.setShot(f, 'old_deepSquat_front', { w: 10, h: 10 }), mark({ shot: 'old_deepSquat_front', pts: [0, 0, 1, 0, 1, 1] }));
  assert.equal(F.photoMarks(f, 'deepSquat', 'front'), 1);
  f = F.setPhoto(f, 'deepSquat', 'front', 'B');
  assert.deepEqual([F.photos(f, 'deepSquat'), f.shots, f.measures], [{ front: 'B' }, [], []]);
  f = F.setPhoto(F.addShot(f, shot()), 'deepSquat', 'side', null);
  assert.deepEqual(F.photos(f, 'deepSquat'), { front: 'B' });
});

const day = (id, date, list, shots = [shot()]) => ({ id, date, fms: list.reduce((f, m) => F.putMark(f, m), shots.reduce((f, s) => F.addShot(f, s), {})) });
const knee = (deg, o = {}) => mark({ pts: at(W, H, ...polar(600, 800, 300, 0), 600, 800, ...polar(600, 800, 300, deg)), ...o });
test('only the same measurement is compared, with the latest earlier one', () => {
  const tests = [
    day('a', '2026-01-10', [knee(100)]),
    day('b', '2026-03-10', [knee(95)]),
    day('later', '2026-09-10', [knee(10)]),
    day('c', '2026-06-10', [knee(88.5), knee(90.5, { id: 'm2', side: 'left' })]),
  ];
  const [r, l] = F.compare(tests, tests[3]);
  assert.deepEqual([r.prev, r.v, r.change, r.gap], [{ date: '2026-03-10', v: 95 }, 88.5, { v: -6.5, turned: false }, -2]);
  assert.deepEqual([l.prev, l.change, l.gap], [null, null, -2]);
  const same = (patchMark, patchShot) => F.compare([day('x', '2026-02-01', [knee(95, patchMark)], [shot(patchShot)]), tests[3]], tests[3])[0].prev;
  assert.ok(same({}, {}));
  assert.ok(same({ name: ' FLEX ' }, {}), 'spelling of a typed name does not matter');
  for (const o of [{ region: 'hip' }, { name: 'ext' }, { side: 'both' }, { tool: 'lines', pts: [0, 0, 1, 0, 0, 0, 1, 1] }]) assert.equal(same(o, {}), null, JSON.stringify(o));
  for (const o of [{ view: 'front' }, { pos: 'start' }, { move: 'aslr' }, { side: 'right' }]) assert.equal(same({}, o), null, JSON.stringify(o));
  assert.deepEqual(F.compare([], day('n', '2026-01-01', [knee(90, { region: '' })])), [], 'without a region nothing is compared');
  assert.deepEqual(F.compare(tests, tests[3], () => false), [], 'a movement taken off the record is left out');
});
test('a slope that changes direction counts through zero, sides compare sizes', () => {
  const tilt = (deg, o) => mark({ tool: 'horizontal', region: 'pelvis', side: '', pts: at(W, H, 600, 800, ...polar(600, 800, 300, deg)), ...o });
  const run = (a, b) => F.compare([day('a', '2026-01-01', [tilt(a)]), day('b', '2026-02-01', [tilt(b)])], day('b', '2026-02-01', [tilt(b)]))[0].change;
  assert.deepEqual(run(-3, -5), { v: 2, turned: false });
  assert.deepEqual(run(-3, 2), { v: 5, turned: true });
  const t = day('b', '2026-02-01', [tilt(4, { side: 'right' }), tilt(-6, { id: 'm2', side: 'left' })]);
  assert.deepEqual(F.compare([], t).map((r) => r.gap), [-2, -2]);
});
test('sides can also come from the picture, for a movement done once per side', () => {
  const t = day('b', '2026-02-01', [knee(20, { side: '', region: 'trunk' }), knee(26, { id: 'm2', shot: 's2', side: '', region: 'trunk' })],
    [shot({ side: 'right' }), shot({ id: 's2', side: 'left' })]);
  assert.deepEqual(F.compare([], t).map((r) => r.gap), [-6, -6]);
});
