// The number file, from the saved trial to the numbers of sprint-field.js.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readPart } = require('../assemble');
const { simulate } = require('./sprint-sim');
const field = require('./sprint-field');
const app = require('./sprint-output')();
const N = new Function(['timing.ts', 'detection.ts', 'numbers.ts'].map((n) => readPart('app/409-sprint-' + n)).join('\n') + ';return SprintNumbers')();
const names = { label: 'Ayşe Yılmaz · 2026-01-01 · 1. deneme', clip: [123456789, 2, 3, 4] };

// A marked video as the app stores it: what the model saw on the device, the coach's marks in the trial.
function marked(seed, { scene = 'near', clip = names.clip, pts = (i) => 100 * i, shift = 0, id = 'trial-a-' + seed } = {}) {
  const s = simulate(seed, scene, 240, {}), time = app.T.timeline(s.raw.map((_, i) => pts(i)), 24000);
  const events = s.events.slice(s.events.findIndex((e) => e.on)).slice(0, 9);
  const trial = { id, label: names.label, fps: 240, name: 'Ayşe', reference: { clip, foot: events[0].foot, marks: events.map((e) => e.i + shift) } };
  return { s, trial, stored: { v: 1, raw: s.raw, w: s.w, h: s.h, key: clip, clip: time, file: 'IMG_1234.mov' } };
}
const build = (list) => N.file(N.videos(list.map((x) => x.trial)).map((v) => N.pack(v, list.find((x) => x.trial.id === v.ids[0]).stored)));

test('the file holds joints, times, capture rate, size and blind marks, and nothing else', () => {
  const list = [marked(1), marked(2, { clip: [5, 6, 7, 8] })], text = build(list), file = JSON.parse(text);
  assert.deepEqual(Object.keys(file), ['v', 'videos']);
  assert.equal(file.videos.length, 2);
  for (const v of file.videos) {
    assert.deepEqual(Object.keys(v).sort(), ['fps', 'h', 'marks', 'people', 'times', 'w']);
    assert.deepEqual(v.marks.map((m) => Object.keys(m)), [['foot', 'frames']]);
    assert.equal(v.people.length, v.times.length);
    for (const key of ['fps', 'w', 'h']) assert.equal(typeof v[key], 'number');
    assert.ok([...v.times, ...v.people.flat(2), v.marks[0].foot, ...v.marks[0].frames].every(Number.isFinite), 'numbers only');
  }
  for (const word of ['Ayşe', 'Yılmaz', '2026-01-01', 'deneme', 'IMG', 'mov', 'trial', 'clip', '123456789']) assert.ok(!text.includes(word), word);
});
test('calculated from the file, the events and angles are those of the app', () => {
  for (const scene of ['near', 'far']) for (let seed = 1; seed <= 6; seed++) {
    const x = marked(seed, { scene }), [v] = field.open(build([x]), app.T);
    const here = { raw: x.s.raw, w: x.s.w, h: x.s.h, fps: 240, clip: x.stored.clip };
    const a = app.card(here), b = app.card(v), c = app.video(here), d = app.video(v);
    assert.deepEqual([b.marks, b.foot, b.warned], [a.marks, a.foot, a.warned], scene + ' ' + seed);
    assert.deepEqual(d.events, c.events, scene + ' ' + seed);
    d.angles.forEach((r, i) => assert.ok(r.v === c.angles[i].v || Math.abs(r.v - c.angles[i].v) < 0.01));
  }
});
test('a hole in the recording keeps its place and its length', () => {
  const x = marked(3, { pts: (i) => 100 * (i + (i > 200 ? 3 : 0)) }), [v] = field.open(build([x]), app.T);
  assert.deepEqual(v.clip.gaps, [200]);
  v.clip.clock.forEach((c, i) => assert.ok(Math.abs(c - x.stored.clip.clock[i]) < 0.01));
});
test('only complete blind marks at 240 fps count, a second marking belongs to the same video', () => {
  const one = marked(1), two = marked(1, { shift: 1, id: 'again' }), { reference, ...none } = marked(2).trial;
  const slow = { ...marked(2).trial, fps: 120 }, short = { ...marked(2).trial, reference: { ...reference, marks: reference.marks.slice(0, 8) } };
  const list = N.videos([one.trial, none, slow, short, two.trial]);
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].ids, [one.trial.id, 'again']);
  const videos = field.open(N.file([N.pack(list[0], one.stored)]), app.T), twice = field.repeated(videos);
  assert.equal(twice.videos, 1);
  assert.deepEqual(twice.kinds.map((r) => [r.n, r.bias, r.mae, r.missing]), [[5, 1, 1, 0], [4, 1, 1, 0], [9, 1, 1, 0]]);
  assert.ok(Math.abs(twice.kinds[2].biasMs - 1000 / 240) < 0.01);
  assert.equal(field.repeated(field.open(build([one]), app.T)), null);
});
test('errors, missing and extra events are counted as they are', () => {
  const x = marked(4), [v] = field.open(build([x]), app.T), marks = x.trial.reference.marks, foot = x.trial.reference.foot;
  const fake = (change) => {
    const card = { foot, marks: change(marks.slice()), warned: marks.map((_, n) => n === 2) };
    const events = card.marks.flatMap((i, n) => (i == null ? [] : [{ i, on: n % 2 === 0, foot: (foot + (n >> 1)) % 2, warned: false }]));
    return field.measure({ card: () => card, video: () => ({ events: [...events, { i: marks[4], on: false, foot, warned: false }] }) }, [v]);
  };
  const r = fake((m) => { m[0] -= 1; m[1] += 2; m[2] += 4; m[3] = null; return m; });
  const [on, off, all] = field.kinds.map((k) => field.report(r.card, k));
  assert.deepEqual([on.n, off.n, all.n], [5, 4, 9]);
  assert.ok(Math.abs(on.bias - 3 / 5) < 1e-9 && Math.abs(on.mae - 5 / 5) < 1e-9);
  assert.ok(Math.abs(off.biasMs - (2 / 3) * (1000 / 240)) < 0.01);
  assert.deepEqual([all.missing, all.extra, all.silent], [1, 0, 1], 'the late one carries a mark, the missing one none');
  assert.ok(Math.abs(all.hit.rate - 700 / 9) < 1e-9);
  assert.equal(field.report(r.video).extra, 1);
});
test('the range is never narrower than the one of independent events', () => {
  const even = field.range(Array.from({ length: 15 }, () => [8, 9])), uneven = field.range(Array.from({ length: 15 }, (_, i) => [i % 3 ? 9 : 6, 9]));
  assert.ok(even.low < 100 * (8 / 9) && even.high > 100 * (8 / 9));
  assert.ok(even.low > 80 && even.high < 95);
  assert.ok(uneven.low <= even.low + 0.5);
  const full = field.range(Array.from({ length: 15 }, () => [9, 9]));
  assert.ok(full.rate === 100 && full.low > 96 && full.low < 98, 'all hits are still no certainty');
  assert.equal(field.range([]), null);
});
