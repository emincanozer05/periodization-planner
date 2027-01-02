const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readPart } = require('../assemble');
const manifest = require('../src/manifest.json');
const part = 'app/409-sprint-detection.ts';
const D = manifest.includes(part) && new Function(readPart(part) + ';return SprintDetection')();
test('independent four-step detector is available to the sprint screen', () => assert.ok(D));

// A side view, starting on both feet. The athlete travels across the image.
// The reference is the first ground frame and the first subsequent airborne frame. A foot on the ground stays
// in its place. `slope` is the one of the ground in the picture, in degrees, the two feet are `apart` pixels.
const marks = [48, 86, 108, 144, 168, 202, 228, 260, 288];
function race(fps = 240, count = 320, { slope = 0, apart = 0 } = {}) {
  const tan = Math.tan((slope * Math.PI) / 180);
  return Array.from({ length: count }, (_, i) => {
    const t = (i * 240) / fps,
      x = 75 + 1.5 * t;
    const p = Array.from({ length: 33 }, () => [x, 90, 0.96]);
    for (let k = 0; k < 2; k++) {
      const support = k
        ? [
            [0, 24],
            [108, 144],
            [228, 260],
          ]
        : [
            [0, 10],
            [48, 86],
            [168, 202],
            [288, 330],
          ];
      const away = Math.min(...support.map(([a, b]) => Math.max(a - t, t - b + 1, 0)));
      const y = 330 - Math.min(65, away * 4);
      // Under the body in the middle of its contact, the time in the air goes into the way to the next one.
      const at = ([a, b]) => 75 + 1.5 * Math.max(0, (a + b) / 2),
        n = support.findIndex(([, b]) => t < b),
        [now, last] = [support[n], support[n - 1]];
      const foot = !now ? at(support[support.length - 1]) + 3 * (t - support[support.length - 1][1])
        : t >= now[0] || !last ? at(now) : at(last) + ((at(now) - at(last)) * (t - last[1])) / (now[0] - last[1]);
      p[k + 11] = [x + k * 6, 125, 0.98];
      p[k + 23] = [x + k * 6, 205, 0.99];
      p[k + 27] = [foot, y - 15 + k * apart, 0.98];
      p[k + 29] = [foot - 12, y - 2 + k * apart, 0.98];
      p[k + 31] = [foot + 14, y + k * apart, 0.98];
    }
    return { p: p.map(([u, v, seen]) => [u, v + tan * (u - 320), seen]) };
  });
}

test('zero-phase filtering preserves TD/TO and skips the initial two-foot stance', () => {
  for (const fps of [120, 240]) {
    const result = D.detect(race(fps, (320 * fps) / 240), 640, 360, fps);
    assert.equal(result.foot, 0);
    assert.equal(result.marks.length, 9);
    result.marks.forEach((n, i) => {
      assert.ok(n != null && Math.abs(n - (marks[i] * fps) / 240) <= 1, fps + ' fps event ' + i + ' at ' + n);
      assert.ok(result.scores[i] >= 70 && result.scores[i] <= 100);
    });
  }
});
test('a tilted picture or ground moves no event and costs no confidence', () => {
  for (const slope of [-3, -1, 1, 3]) for (const fps of [120, 240]) {
    const frames = race(fps, (320 * fps) / 240, { slope, apart: 4 }), r = D.detect(frames, 640, 360, fps);
    assert.ok(Math.abs((Math.atan(D.ground(frames, 80, fps)) * 180) / Math.PI - slope) < 0.3, slope + '° at ' + fps);
    r.marks.forEach((n, i) => {
      assert.ok(n != null && Math.abs(n - (marks[i] * fps) / 240) <= 1, slope + '°, ' + fps + ' fps event ' + i + ' at ' + n);
      assert.ok(r.scores[i] >= D.low);
    });
  }
});
test('without a line on the ground the events are the old ones, and none of them is sure', () => {
  // Both feet slide, so nothing says where the ground is.
  const sliding = race().map((f, i) => ({ p: f.p.map(([x, y, seen], k) => [k >= 27 ? 75 + 1.5 * i + (k >= 31 ? 14 : 0) : x, y, seen]) }));
  // Standing on two feet and one step: too little for a line.
  const short = race(240, 80);
  for (const f of [sliding, short]) assert.equal(D.ground(f, 80, 240), null);
  const r = D.detect(sliding, 640, 360, 240);
  r.marks.forEach((n, i) => assert.ok(Math.abs(n - marks[i]) <= 1));
  assert.ok(r.scores.every((s) => s < D.low));
  // Places that do not lie on one line.
  const stairs = race().map((f) => ({ p: f.p.map(([x, y, seen], k) => [x, k >= 27 ? y - 14 * Math.round((x % 160) / 80) : y, seen]) }));
  assert.equal(D.ground(stairs, 80, 240), null);
});
test('one wrong place does not turn the line', () => {
  const f = race(240, 320, { slope: 2 });
  for (let i = 168; i < 202; i++) f[i].p[31][1] += 30;
  assert.ok(Math.abs((Math.atan(D.ground(f, 80, 240)) * 180) / Math.PI - 2) < 0.5);
});
test('a 50 or 60 fps phone video gives frames to check, never confident ones', () => {
  for (const fps of [50, 60]) {
    const r = D.detect(race(fps, (320 * fps) / 240), 640, 360, fps);
    r.marks.forEach((n, i) => {
      assert.ok(n != null && Math.abs(n - (marks[i] * fps) / 240) <= 1, fps + ' fps event ' + i + ' at ' + n);
      assert.ok(r.scores[i] < D.low);
    });
  }
});
test('the camera may keep filming after the runner has left the picture', () => {
  const gone = [...race(), ...Array.from({ length: 400 }, () => ({ p: [] }))];
  assert.deepEqual(D.detect(gone, 640, 360, 240).marks, D.detect(race(), 640, 360, 240).marks);
  const patchy = race().map((f, i) => (i % 2 ? { p: [] } : f));
  assert.throws(() => D.quality(patchy, 640, 360, 240), /kadraj/);
});
test('a one-frame spike and short gap do not shift events or inflate confidence', () => {
  const frames = race();
  frames[70].p[29][1] = frames[70].p[31][1] = 70;
  frames[108].p[30][2] = frames[108].p[32][2] = 0;
  frames[144].overlap = true;
  frames[202].p[31][2] = 0.45;
  const r = D.detect(frames, 640, 360, 240);
  assert.equal(r.marks[1], 86);
  assert.ok(Math.abs(r.marks[2] - 108) <= 2);
  assert.ok(r.scores[2] < 70 && r.scores[3] < 70);
  assert.ok(r.scores[5] < 70, 'low toe visibility at TO should lower confidence');
  assert.equal(frames[70].p[31][1], 70);
});
test('lost feet and truncated footage do not create measured events', () => {
  const f = race(240, 278);
  assert.equal(D.detect(f, 640, 360, 240).marks[8], null);
  for (let n = 187; n <= 219; n++) f[n].p[29][2] = f[n].p[31][2] = 0;
  const r = D.detect(f, 640, 360, 240);
  assert.equal(r.marks[5], null);
  assert.equal(r.scores[5], null);
});
test('framing, camera motion, side angle and timing failures stop automatic analysis', () => {
  assert.throws(() => D.detect(race(), 640, 360, 30), /50/);
  assert.throws(
    () =>
      D.detect(
        race().map(() => ({ p: [] })),
        640,
        360,
        240,
      ),
    /kadraj/,
  );
  const frontal = race();
  frontal.forEach((f) => (f.p[12][0] += 65));
  assert.throws(() => D.detect(frontal, 640, 360, 240), /yandan/);
  const cropped = race();
  cropped.forEach((f) => (f.p[0][1] = -1));
  assert.throws(() => D.detect(cropped, 640, 360, 240), /kadraj/);
  const a = Uint8Array.from({ length: 64 * 36 }, (_, i) => (i * 13 + (i % 64) * 33) % 251);
  const b = a.map((_, i) => a[(i + 4) % a.length]);
  assert.doesNotThrow(() => D.camera([a, a, a, a]));
  assert.doesNotThrow(() => D.camera([a, a.map((x) => Math.min(255, x + 25))]));
  assert.throws(() => D.camera([a, b, b, b]), /kamera/i);
  assert.throws(() => D.camera([new Uint8Array(a.length), new Uint8Array(a.length)]), /arka plan/i);
});
test('only distinct blind references count, misses stay in denominator, and nine events required', () => {
  const trial = (i) => ({
    fps: 240,
    foot: 0,
    marks: [...marks],
    auto: { v: D.version, foot: 0, marks: [47, 88, 108, 144, 168, 202, 228, 260, 288], scores: [] },
    reference: { clip: [1, 2, 3, i], foot: 0, marks: marks.slice() },
  });
  const all = Array.from({ length: 15 }, (_, i) => trial(i));
  // Calculated again after its result was seen: not a new test.
  assert.equal(D.validation([{ ...trial(1), before: [{}] }, trial(2)]).videos, 1);
  const invalid = [{...trial(18), reference:{...trial(18).reference,marks:marks.slice(0,8)}},trial(1), { ...trial(16), fps: 120 }, { ...trial(17), reference: undefined }];
  const early = D.validation([...all.slice(0, 14), ...invalid]);
  assert.equal(early.videos, 14);
  assert.equal(early.passed, false);
  assert.equal(early.total.bias, 1 / 9);
  assert.equal(early.total.mae, 3 / 9);
  assert.equal(early.rows.length, 14);
  assert.deepEqual(early.rows[0].diffs, [-1, 2, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(early.td.bias, -1 / 5);
  assert.equal(early.to.mae, 2 / 4);
  for (const r of all.slice(0, 13)) r.auto.marks[1] = null;
  const result = D.validation(all);
  assert.equal(result.total.n, 135);
  assert.equal(result.total.paired, 122);
  assert.equal(result.total.rate, 12200/135);
  assert.equal(result.passed, true);
  all[13].auto.marks[1] = 89;
  assert.equal(D.validation(all).passed, false);
  all[14].auto.foot = 1;
  assert.equal(D.validation(all).total.paired, 113);
  assert.equal(D.validation([]).total.mae, null);
});
