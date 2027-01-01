// Display coordinates: x right, y down. Distances use the running line only.
// The three known distances determine a one-dimensional projective map.
const SprintGeometry = (() => {
  type P = number[];
  type Maybe = P | null;
  type Frame = { p: P[]; multi?: boolean; swap?: boolean; overlap?: boolean };
  type Run = { marks: (number | null)[]; foot: number; legCm: number; fps: number };
  const valid = (p: P) => p && p[2] >= 0.4 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
  const midpoint = (p: Maybe, q: Maybe) => (p && q ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : null);
  function calibration(points: number[]) {
    if (!points.length) return null;
    const [a, y, b, v, c, z] = points;
    const ratio = (b - a) / (c - a);
    if (
      points.length !== 6 ||
      !points.every(Number.isFinite) ||
      Math.abs(c - a) < 24 ||
      !(ratio > 0.25 && ratio < 0.75) ||
      Math.abs(z - y) > 0.15 * Math.abs(c - a) ||
      Math.abs(v - y - ratio * (z - y)) > Math.max(5, 0.04 * Math.abs(c - a))
    )
      throw Error('İlk karede aynı çizgideki 0, 3 ve 6 m bantlarını sırayla seç.');
    const metres = (x: number) => {
      const u = (x - a) / (c - a);
      const d = ratio + (1 - 2 * ratio) * u;
      return u >= 0 && u <= 1 && d > 0 ? (6 * (1 - ratio) * u) / d : null;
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
  // Corrections apply from the displayed frame until the next toggle. Keep
  // the original landmarks immutable for blind validation and the raw result.
  function corrected(f: Frame, i: number, flips: number[]) {
    if (!f?.p.length || flips.filter((n) => n <= i).length % 2 === 0) return f;
    const p = f.p.slice();
    for (let k = 23; k <= 31; k += 2) [p[k], p[k + 1]] = [p[k + 1], p[k]];
    return { ...f, p, swap: false };
  }
  function measure(run: Run, frames: Frame[], dir: number, points: number[], flips: number[]) {
    const line = calibration(points);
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
      const f = i == null ? null : corrected(frames[i], i, flips);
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
      flips: flips.slice(),
    };
  }

  // At most 600 samples + event frames per trial. Flat numeric storage avoids
  // nested Firestore arrays. Each visible joint fits in 22 bits (canvas <=1280).
  const joints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
  function pack(run: Run, frames: Frame[], flips: number[]) {
    const marks = run.marks.filter((x): x is number => x != null);
    const start = marks[0],
      end = marks[marks.length - 1],
      stride = Math.ceil((end - start + 1) / 600);
    const samples: number[] = [];
    for (let i = start; i <= end; i++) {
      if ((i - start) % stride && !marks.includes(i)) continue;
      const f = corrected(frames[i], i, flips);
      samples.push(i);
      for (const k of joints) {
        const p = f?.p[k];
        samples.push(!f?.multi && !f?.swap && valid(p) ? Math.round(p[0]) * 2048 + Math.round(p[1]) : -1);
      }
    }
    return samples;
  }
  function unpack(data: number[], offset: number) {
    const p: P[] = [];
    joints.forEach((k, n) => {
      const code = data[offset + 1 + n];
      if (code >= 0) p[k] = [Math.floor(code / 2048), code % 2048, 1];
    });
    return { p };
  }
  return { calibration, direction, measure, corrected, pack, unpack, width: 1 + joints.length };
})();
