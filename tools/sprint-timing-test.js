// Exercise the exact TypeScript compilation used by the assembled application.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const { readPart } = require('../assemble');
const source = 'app/409-sprint-timing.ts';
const T = new Function(readPart(source) + ';return SprintTiming')();
test('the four-step calculator is available without React or a video element', () => {
  assert.ok(T, 'missing independent acceleration measurements');
});
{
  const pts = Array.from({ length: 320 }, (_, i) => 512 * i);
  const movie = T.timeline(pts, 15360);
  const input = {
    fps: 240, confirmed: true, foot: 0, legCm: 94, gates: [{ m: 10, s: 1.97 }],
    marks: [0, 48, 60, 96, 120, 156, 180, 210, null],
  };
  const run = (change = {}, clip = movie) => T.measure(clip, { ...input, ...change });
  test('30 fps slow motion uses confirmed capture fps, with a valid frame zero', () => {
    const r = run();
    assert.equal(r.fileFps, 30);
    assert.deepEqual(r.steps[0], { contact: 200, flight: 50, hz: 4 });
    assert.deepEqual(r.steps[3], { contact: 125, flight: null, hz: null });
    assert.deepEqual(r.mean, { contact: 156.25, flight: 250 / 3, hz: 4 });
    assert.deepEqual(r.gates, [{ m: 10, s: 1.97 }]);
  });
  test('distance and photocell time are the choice of the coach and never required', () => {
    assert.deepEqual(run({ gates: [] }).mean, run().mean, 'video timing does not depend on them');
    assert.deepEqual(run({ gates: [] }).gates, []);
    assert.deepEqual(run({ gates: [{ m: 20, s: null }] }).gates, [{ m: 20, s: null }]);
    assert.deepEqual(run({ gates: [{ m: 20, s: 3.2 }, { m: 7.5, s: 1.5 }, { m: 10, s: null, note: 'x' }] }).gates,
      [{ m: 7.5, s: 1.5 }, { m: 10, s: null }, { m: 20, s: 3.2 }]);
    for (const gates of [
      [{ m: 0, s: 1 }], [{ m: NaN, s: null }], [{ m: 10, s: 1.9 }, { m: 10, s: 2 }], [{ m: 10, s: 0 }],
      [{ m: 5, s: 1.9 }, { m: 10, s: null }, { m: 20, s: 1.8 }],
    ]) assert.throws(() => run({ gates }), Error, JSON.stringify(gates));
  });
  test('fifth landing enables only the missing interval, averaging per-step frequencies', () => {
    const r = run({ marks: [...input.marks.slice(0, 8), 260] });
    assert.deepEqual(r.steps[3], { contact: 125, flight: 1000 * 50 / 240, hz: 3 });
    assert.equal(r.mean.hz, 3.75);
    assert.equal(run({ fps: 120 }).steps[0].contact, 400);
  });
  test('unconfirmed, contradictory and invalid inputs cannot become measurements', () => {
    for (const change of [
      { confirmed: false }, { fps: null }, { fps: 0 }, { fps: Infinity }, { fps: 24 },
      { gates: [{ m: 10, s: NaN }] }, { gates: [{ m: 5, s: 1.99 }, { m: 10, s: 1.97 }] }, { gates: [{ m: 5, s: -1 }] }, { legCm: 0 }, { foot: null },
      { marks: input.marks.slice(0, 7) }, { marks: [0,0,60,96,120,156,180,210,null] },
      { marks: [0,62,60,96,120,156,180,210,null] }, { marks: [...input.marks.slice(0,8), 320] },
      { marks: [0,48,null,96,120,156,180,210,null] }, { marks: [0,48,60.5,96,120,156,180,210,null] },
    ]) assert.throws(() => run(change), Error, JSON.stringify(change));
  });
  test('below 120 fps all video timing stays blank, gate readings remain available', () => {
    const r = run({ fps: 119.9, gates: [{ m: 5, s: 1.13 }] });
    for (const row of [...r.steps, r.mean]) assert.deepEqual(row, { contact: null, flight: null, hz: null });
    assert.equal(r.gates[0].s, 1.13);
  });
  test('frames the camera skipped are counted from the timestamps of the file', () => {
    assert.throws(() => T.timeline([0, 0, 1], 30));
    assert.throws(() => T.timeline([], 0));
    const same = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + ' vs ' + b);
    // One frame, then three in a row are missing. Later frames move up, the times must not.
    for (const gone of [[100], [70, 71, 72], [100, 130, 190, 191]]) {
      const clip = T.timeline(pts.filter((_, i) => !gone.includes(i)), 15360);
      const shifted = input.marks.map((m) => m === null ? null : m - gone.filter((g) => g < m).length);
      assert.ok(clip.gaps.length);
      run({ marks: shifted }, clip).steps.forEach((s, i) => {
        for (const k of ['contact', 'flight', 'hz']) if (run().steps[i][k] !== null) same(s[k], run().steps[i][k]);
      });
    }
    assert.deepEqual(movie.clock, pts.map((_, i) => i), 'regular video counts plain frames');
    // A phone that films 60 fps with every fifth frame 1.5 times as long.
    const phone = [0];
    for (let i = 0; i < 99; i++) phone.push(phone[i] + (i % 5 === 4 ? 1500 : 1000));
    const clip = T.timeline(phone, 60000);
    same((clip.clock[90] - clip.clock[10]) / 60, (phone[90] - phone[10]) / 60000);
    assert.equal(run({}, T.timeline(pts.filter((_, i) => i !== 300), 15360)).mean.hz, 4);
    const quantized = T.timeline(pts.map((_, i) => Math.round(i * 1000 / 240)), 1000);
    assert.equal(run({}, quantized).mean.hz, 4);
  });
  test('a speed that changes inside the marked range gives no times', () => {
    // Phone effect: real speed at both ends, slow motion in the middle, or the other way round.
    for (const slow of [(i) => i > 60 && i < 150, (i) => i > 140, (i) => i < 60 || i > 120]) {
      const ramp = [0];
      for (let i = 1; i < pts.length; i++) ramp.push(ramp[i - 1] + (slow(i) ? 512 : 64));
      const clip = T.timeline(ramp, 15360);
      assert.throws(() => run({ fps: Math.max(240, clip.rate) }, clip), /hızı işaretli aralıkta/);
    }
    // Angles need no times.
    const clip = T.timeline(pts.map((p, i) => p + (i > 60 && i < 150 ? i * 400 : i >= 150 ? 60000 : 0)), 15360);
    assert.ok(clip.gaps.length > 4);
    assert.equal(run({ fps: 60 }, clip).mean.hz, null);
  });
  test('the capture rate comes from the file, the camera note wins, and wrong rates are noticed', () => {
    assert.equal(movie.rate, 30);
    assert.equal(movie.known, false);
    const noted = T.timeline(pts, 15360, 240);
    assert.equal(noted.rate, 240);
    assert.equal(noted.known, true);
    assert.equal(T.timeline(pts, 15360, 10).rate, 30, 'a time-lapse note is no capture rate');
    assert.equal(T.timeline(pts.map((_, i) => i * 1001), 60000).rate, 60);
    // Landings 60 frames apart: 4 per second at 240 fps.
    assert.equal(T.rate(movie, input.marks, 240), null);
    assert.deepEqual(T.rate(movie, input.marks, 30), { hz: 0.5, fps: 240 });
    assert.deepEqual(T.rate(movie, input.marks, 960), { hz: 16, fps: 240 });
    const real = T.timeline(pts.map((_, i) => i * 1000), 60000);
    const steps = [0, 9, 14, 23, 28, 38, 43, 52, null];
    assert.equal(T.rate(real, steps, 60), null);
    assert.equal(T.rate(real, steps, 120).fps, 60, '120 typed for a real 60 fps video');
    assert.equal(T.rate(movie, [0, 9, 14, null, null, null, null, null, null], 30), null, 'two landings say too little');
  });
  test('only numeric data is merged into the athlete test, without changing legacy times or other trials', () => {
    const old = { id: 'day', date: '2026-09-15', sprintSplits: { t10:'2.1' }, sprintLab:{ v:1 }, cmj:42 };
    const blank = { id:'blank', date:old.date };
    const r = run({ file: new Blob(['private']), name:'secret.mp4', landmarks:[1], url:'blob:private' });
    const first = T.save([old], blank, 1, r);
    const both = T.save(first, blank, 2, run({ foot:1 }));
    const tests = T.save(both, blank, 1, run({ gates: [{ m: 10, s: 1.93 }] }));
    assert.equal(tests.length, 1);
    assert.equal(tests[0].id, 'day');
    assert.equal(tests[0].cmj, 42);
    assert.equal(tests[0].sprintSplits.t10, '2.1');
    assert.equal(tests[0].sprintAccel.trials[1].gates[0].s, 1.93);
    assert.equal(tests[0].sprintAccel.trials[2].foot, 1);
    assert.equal(first[0].sprintAccel.trials[1].gates[0].s, 1.97);
    assert.equal(old.sprintAccel, undefined);
    assert.equal(T.save(undefined, blank, 3, r)[0].id, 'blank');
    assert.throws(() => T.save(tests, blank, 4, r));
    const numeric = x => x === null || Number.isFinite(x) ||
      (typeof x === 'object' && Object.values(x).every(numeric));
    assert.ok(numeric(tests[0].sprintAccel));
    assert.deepEqual(Object.keys(r).sort(), ['fileFps','foot','fps','gates','legCm','marks','mean','steps']);
    // Firestore's real projection rejects nested arrays and unsupported values.
    const src = fs.readFileSync('src/app/468-store-map.jsx', 'utf8');
    const sm = new Function(src.slice(src.indexOf('/* <store-map>'), src.indexOf('/* </store-map> */')) +
      ';return {smToDocs,smFromDocs,smCheckDocs}')();
    const docs = sm.smToDocs({teams:[{id:'t', athletes:[{id:'a', tests}]}]});
    assert.deepEqual(sm.smCheckDocs(docs).issues, []);
    assert.equal(docs['teams/t/tests/day']._a, 'a');
    assert.deepEqual(sm.smFromDocs(docs).teams[0].athletes[0].tests, tests);
  });
}
