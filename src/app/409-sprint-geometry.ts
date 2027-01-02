// Display coordinates: x right, y down. Distances use the running line only.
// Three tapes at known distances determine a one-dimensional projective map.
const SprintGeometry = (() => {
  type P = number[];
  type Maybe = P | null;
  type Frame = { p: P[]; multi?: boolean; swap?: boolean; overlap?: boolean };
  type Run = { marks: (number | null)[]; foot: number; legCm: number; fps: number };
  // A joint the coach put in place on one frame. `k` is the model's own landmark number.
  type Fix = { i: number; k: number; x: number; y: number };
  const valid = (p: P) => p && p[2] >= 0.4 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
  const midpoint = (p: Maybe, q: Maybe) => (p && q ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : null);
  const metre = (m: number) => String(m).replace('.', ',');
  // `at` is where the coach put the second and third tape, in metres from the first.
  function calibration(points: number[], at: number[] = [3, 6]) {
    if (!points.length) return null;
    const [near, far] = at,
      part = near / far;
    if (!(near > 0 && far > near && part >= 0.2 && part <= 0.8))
      throw Error('Bant mesafelerini kontrol et. Orta bant ilk ve son bandın arasında olmalı.');
    const [a, y, b, v, c, z] = points;
    const ratio = (b - a) / (c - a);
    // 1 when the camera looks straight at the line, further from it the more oblique the view.
    const stretch = (part * (1 - ratio)) / (ratio * (1 - part));
    if (
      points.length !== 6 ||
      !points.every(Number.isFinite) ||
      Math.abs(c - a) < 24 ||
      !(stretch > 1 / 3 && stretch < 3) ||
      Math.abs(z - y) > 0.15 * Math.abs(c - a) ||
      Math.abs(v - y - ratio * (z - y)) > Math.max(5, 0.04 * Math.abs(c - a))
    )
      throw Error(`İlk karede aynı çizgideki 0, ${metre(near)} ve ${metre(far)} m bantlarını sırayla seç.`);
    const metres = (x: number) => {
      const u = (x - a) / (c - a);
      const d = ratio * (1 - part) + (part - ratio) * u;
      return u >= 0 && u <= 1 && d > 0 ? (near * (1 - ratio) * u) / d : null;
    };
    return { metres, dir: Math.sign(c - a) };
  }
  function direction(frames: Frame[], w: number) {
    const xs = frames
      .filter((f) => !f.multi && valid(f.p[23]) && valid(f.p[24]))
      .map((f) => (f.p[23][0] + f.p[24][0]) / 2);
    if (xs.length < 6) return null;
    const n = Math.ceil(xs.length / 5);
    const median = (a: number[]) => a.sort((x, y) => x - y)[Math.floor(a.length / 2)];
    const travel = median(xs.slice(-n)) - median(xs.slice(0, n));
    return Math.abs(travel) > 0.05 * w ? Math.sign(travel) : null;
  }
  function angle(a: Maybe, b: Maybe, c: Maybe, d: Maybe) {
    if (!a || !b || !c || !d) return null;
    const x = a[0] - b[0],
      y = a[1] - b[1],
      u = c[0] - d[0],
      v = c[1] - d[1];
    if (Math.hypot(x, y) < 1 || Math.hypot(u, v) < 1) return null;
    return (Math.atan2(Math.abs(x * v - y * u), x * u + y * v) * 180) / Math.PI;
  }
  const flipped = (i: number, flips: number[]) => flips.filter((n) => n <= i).length % 2 === 1;
  // The model's number for a joint as it is shown on frame i. A moved joint stays with its leg
  // when the sides are swapped afterwards.
  const source = (k: number, i: number, flips: number[]) =>
    k >= 23 && flipped(i, flips) ? (k % 2 ? k + 1 : k - 1) : k;
  // Corrections apply from the displayed frame until the next toggle, moved joints to their own
  // frame. Keep the original landmarks immutable for blind validation and the raw result.
  function corrected(f: Frame, i: number, flips: number[], fixes: Fix[] = []): Frame {
    const own = fixes.filter((x) => x.i === i),
      turn = flipped(i, flips);
    if (!f || (!own.length && (!turn || !f.p.length))) return f;
    const p = f.p.slice();
    for (const { k, x, y } of own) p[k] = [x, y, 1];
    if (turn) for (let k = 23; k <= 31; k += 2) [p[k], p[k + 1]] = [p[k + 1], p[k]];
    if (!own.length) return { ...f, p, swap: false };
    // The coach has looked at this body, so it is measured. The doubt about the frame stays in the score.
    return { ...f, p, swap: false, multi: false, overlap: !!(f.overlap || f.multi || (f.swap && !turn)) };
  }
  // Joints behind the numbers of one marked moment. The toe only gives distances, so it needs the tapes.
  function used(n: number, foot: number, tape: boolean) {
    const side = (foot + Math.floor(n / 2)) % 2,
      toe = tape ? [31 + side] : [];
    if (n === 8) return toe;
    return [11, 12, 23, 24, ...(n % 2 ? [25, 26, 27 + side] : [25 + side, 27 + side, ...toe])];
  }
  // Part of the picture around the runner, with room to move a joint that was found too close to the body.
  function around(f: Frame | null, w: number, h: number) {
    const seen = f ? joints.map((k) => f.p[k]).filter(valid) : [];
    if (!seen.length) return { x: 0, y: 0, w, h };
    const range = (axis: number) => {
      const ns = seen.map((p) => p[axis]);
      return [Math.min(...ns), Math.max(...ns)];
    };
    const [left, right] = range(0),
      [top, bottom] = range(1);
    const high = Math.min(h, Math.max(1.4 * (bottom - top), h / 5)),
      wide = Math.min(w, Math.max(right - left + 0.5 * (bottom - top), 0.8 * high));
    const from = (middle: number, size: number, full: number) =>
      Math.min(full - size, Math.max(0, middle - size / 2));
    return { x: from((left + right) / 2, wide, w), y: from((top + bottom) / 2, high, h), w: wide, h: high };
  }
  function measure(
    run: Run,
    frames: Frame[],
    dir: number,
    points: number[],
    flips: number[],
    fixes: Fix[] = [],
    at?: number[],
  ) {
    const line = calibration(points, at);
    if (line && line.dir !== dir)
      throw Error('Bant sırası koşu yönüyle uyuşmuyor. 0 m bandından başlayarak yeniden işaretle.');
    const legs = run.legCm / 100;
    const tilt = (a: Maybe, b: Maybe) =>
      !a || !b || Math.hypot(a[0] - b[0], a[1] - b[1]) < 1
        ? null
        : (Math.atan2(dir * (b[0] - a[0]), a[1] - b[1]) * 180) / Math.PI;
    const sample = (n: number) => {
      const i = run.marks[n],
        side = (run.foot + Math.floor(n / 2)) % 2;
      const f = i == null ? null : corrected(frames[i], i, flips, fixes);
      const at = (k: number) => (f && !f.multi && !f.swap && valid(f.p[k]) ? f.p[k] : null);
      const hips = midpoint(at(23), at(24)),
        shoulders = midpoint(at(11), at(12));
      const hip = at(23 + side),
        knee = at(25 + side),
        ankle = at(27 + side),
        toe = at(31 + side);
      const where = (p: Maybe) => (p && line && run.fps >= 120 ? line.metres(p[0]) : null);
      const foot = where(toe),
        centre = where(hips);
      const score =
        !f || f.multi || f.swap
          ? null
          : Math.round(
              100 *
                Math.min(
                  f.overlap || run.fps < 120 ? 0.55 : 1,
                  ...[11, 12, 23, 24, 25 + side, 27 + side, n % 2 ? 26 - side : 31 + side].map(
                    (k) => at(k)?.[2] ?? 0,
                  ),
                ),
            );
      return {
        foot,
        score,
        trunk: tilt(hips, shoulders),
        shin: tilt(ankle, knee),
        landing: foot != null && centre != null ? (foot - centre) / legs : null,
        knee: angle(hip, knee, ankle, knee),
        extension: angle(at(11 + side), hip, knee, hip),
        spread: angle(at(25), at(23), at(26), at(24)),
      };
    };
    const events = run.marks.map((_, n) => sample(n));
    const steps = [0, 2, 4, 6].map((n) => {
      const td = events[n],
        to = events[n + 1],
        next = events[n + 2];
      const length = td.foot != null && next.foot != null && next.foot > td.foot ? next.foot - td.foot : null;
      return {
        length,
        ratio: length == null ? null : length / legs,
        trunk: td.trunk,
        trunkTO: to.trunk,
        shin: td.shin,
        landing: td.landing,
        extension: to.extension,
        knee: td.knee,
        kneeTO: to.knee,
        spread: to.spread,
      };
    });
    const moved = fixes.filter(
      ({ i, k }, n) => run.marks.includes(i) && !fixes.some((x, m) => m > n && x.i === i && x.k === k),
    );
    type Key = keyof (typeof steps)[number];
    const mean = {} as Record<Key, number | null>;
    for (const k of Object.keys(steps[0]) as Key[]) {
      const ns = steps.map((s) => s[k]).filter((x): x is number => x != null);
      mean[k] = ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null;
    }
    return {
      steps,
      mean,
      scores: events.map((e) => e.score),
      dir,
      points: points.slice(),
      ...(line && at && { tape: at.slice() }),
      flips: flips.slice(),
      // Flat frame, joint, x, y. Only the last position of a joint on a measured frame counts.
      ...(moved.length && { fixes: moved.flatMap(({ i, k, x, y }) => [i, k, x, y]) }),
    };
  }

  // At most 600 samples + event frames per trial. Flat numeric storage avoids
  // nested Firestore arrays. Each visible joint fits in 22 bits (canvas <=1280).
  const joints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
  // The joints of the calculation without the coach's corrections, those are in the geometry of the run.
  // The frame number also says what is doubtful in the frame. In trials without a version (`algo`) the
  // corrections are already in the joints and frames with a doubt have none.
  const wide = 2 ** 17;
  function pack(run: Run, frames: Frame[]) {
    const marks = run.marks.filter((x): x is number => x != null);
    const start = marks[0],
      end = marks[marks.length - 1],
      stride = Math.ceil((end - start + 1) / 600);
    const samples: number[] = [];
    for (let i = start; i <= end; i++) {
      if ((i - start) % stride && !marks.includes(i)) continue;
      const f = frames[i];
      samples.push(i + wide * ((f?.multi ? 1 : 0) + (f?.swap ? 2 : 0) + (f?.overlap ? 4 : 0)));
      for (const k of joints) {
        const p = f?.p[k];
        samples.push(valid(p) ? Math.round(p[0]) * 2048 + Math.round(p[1]) : -1);
      }
    }
    return samples;
  }
  const sampled = (data: number[]) => data.filter((_, n) => n % (1 + joints.length) === 0).map((x) => x % wide);
  // One sample as the coach saw it when the trial was saved.
  function replayed(run: { samples: number[]; algo?: number; geometry?: { flips: number[]; fixes?: number[] } }, n: number) {
    const f = unpack(run.samples, n * (1 + joints.length)),
      flat = run.geometry?.fixes || [];
    if (!run.algo) return f;
    const fixes = flat.flatMap((i, m) => (m % 4 ? [] : [{ i, k: flat[m + 1], x: flat[m + 2], y: flat[m + 3] }]));
    return corrected(f, f.i, run.geometry?.flips || [], fixes);
  }
  function unpack(data: number[], offset: number) {
    const p: P[] = [],
      doubt = Math.floor(data[offset] / wide);
    joints.forEach((k, n) => {
      const code = data[offset + 1 + n];
      if (code >= 0) p[k] = [Math.floor(code / 2048), code % 2048, 1];
    });
    return { i: data[offset] % wide, p, multi: !!(doubt & 1), swap: !!(doubt & 2), overlap: !!(doubt & 4) };
  }
  return {
    calibration,
    direction,
    measure,
    corrected,
    flipped,
    source,
    used,
    around,
    pack,
    sampled,
    replayed,
    valid,
    width: 1 + joints.length,
  };
})();
