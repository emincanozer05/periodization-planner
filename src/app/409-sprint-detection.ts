// All positions are display pixels. The sample clock is the confirmed capture
// rate, including for slow-motion containers. Detector scores are quality
// indicators, not calibrated probabilities.
const SprintDetection = (() => {
  type Frame = { p: number[][]; multi?: boolean; swap?: boolean; overlap?: boolean };
  type Mark = number | null;
  type Event = { i: number; foot: number; landing: boolean; score: number };
  // Of the whole calculation: events, joints, angles and what is marked as unsure. Every result keeps the
  // one it was made with and stays as it is when this goes up. Results without one are from version 1.
  const version = 2;
  // What changed since version 1, each on its own so that tools/sprint-bench.js can measure it alone.
  const fixes = { ground: true, entry: true };
  const low = 70;
  // Slowest video the steps are looked for in. Below 120 fps a frame is too long for times, so the
  // events only serve the angles and every one of them is shown as uncertain.
  const least = 49;
  const percentile = (xs: number[], q: number) =>
    xs.slice().sort((a, b) => a - b)[Math.floor(q * (xs.length - 1))];
  const median = (xs: number[]) => percentile(xs, 0.5);
  const usable = (p: number[]) => p && p[2] >= 0.4 && Number.isFinite(p[0]) && Number.isFinite(p[1]);

  // On a fixed camera the majority of textured background edges should remain
  // in place. Ignore the central running lane and compensate global exposure.
  function camera(views: Uint8Array[]) {
    const ref = views[0];
    const edges: number[] = [];
    if (!ref || views.length < 2) throw Error('Kamera kontrolü için kayıt çok kısa.');
    for (let i = 65; i < ref.length - 65; i++) {
      const x = i % 64,
        y = Math.floor(i / 64);
      if (x >= 8 && x < 56 && y > 8 && y < 31) continue;
      if (x === 0 || x === 63) continue;
      if (Math.max(Math.abs(ref[i - 1] - ref[i + 1]), Math.abs(ref[i - 64] - ref[i + 64])) >= 12)
        edges.push(i);
    }
    if (edges.length < 18) throw Error('Arka plan ayrıntıları yetersiz. Kamera sabitliği doğrulanamadı.');
    let moving = 0;
    for (const view of views.slice(1)) {
      const changes = edges.map((i) => view[i] - ref[i]);
      const bias = changes.reduce((a, b) => a + b, 0) / changes.length;
      const changed = changes.filter((d) => Math.abs(d - bias) > 14).length;
      if (changed > edges.length * 0.45) moving++;
    }
    if (moving > (views.length - 1) * 0.2)
      throw Error('Kamera hareketi algılandı. Tripod kullan ve kadrajı sabit tut.');
  }

  function quality(frames: Frame[], w: number, h: number, fps: number) {
    if (!Number.isFinite(fps) || fps <= 0) throw Error('Çekim hızını kontrol et.');
    const bodies = frames.filter(
      ({ p, multi }) =>
        !multi &&
        [0, 11, 12, 23, 24].every(
          (k) => usable(p[k]) && p[k][0] > 0 && p[k][0] < w && p[k][1] > 0 && p[k][1] < h,
        ) &&
        [29, 30, 31, 32].some(
          (k) => usable(p[k]) && p[k][1] < h && p[k][1] > 0 && p[k][0] > 0 && p[k][0] < w,
        ),
    );
    // Only while the runner is in the picture, the camera often keeps filming after them.
    const there = frames.map((f, i) => (f.p.length ? i : -1)).filter((i) => i >= 0);
    if (bodies.length < 8 || bodies.length < (there[there.length - 1] - there[0] + 1) * 0.65)
      throw Error('Sporcunun tüm vücudu yeterince görünmüyor. Baş ve ayaklar kadrajda kalmalı.');
    const torso = (p: number[][]) => Math.hypot(p[11][0] - p[23][0], p[11][1] - p[23][1]);
    const size = median(bodies.map((f) => torso(f.p)));
    if (size < 12) throw Error('Sporcu kadrajda çok küçük. Kamerayı yaklaştır.');
    const x = bodies.map((f) => (f.p[23][0] + f.p[24][0]) / 2);
    const frontal = bodies.map(
      ({ p }) => (Math.abs(p[11][0] - p[12][0]) + Math.abs(p[23][0] - p[24][0])) / Math.max(1, 2 * torso(p)),
    );
    if (median(frontal) > 0.38 || percentile(x, 0.95) - percentile(x, 0.05) < 0.12 * w)
      throw Error('Yatay koşu veya yan açı doğrulanamadı. Koşu çizgisine dik, tam yandan çek.');
    return size;
  }

  // Reject isolated jumps before interpolating only bounded gaps <= 12.5 ms.
  // Symmetric smoothing has no causal lag. Never bridge extended occlusion.
  function clean(values: Mark[], size: number, fps: number, weak: boolean[]) {
    const points = values.map((v, i) => {
      const a = values[i - 1],
        b = values[i + 1];
      if (
        a != null &&
        b != null &&
        v != null &&
        Math.abs(a - b) < 0.12 * size &&
        Math.abs(v - (a + b) / 2) > 0.22 * size
      )
        return null;
      return v;
    });
    for (let i = 0; i < points.length;) {
      if (points[i] != null) {
        i++;
        continue;
      }
      const start = i;
      while (i < points.length && points[i] == null) i++;
      const a = points[start - 1],
        b = points[i];
      if (a == null || b == null || i - start > Math.round(0.0125 * fps)) continue;
      for (let j = start; j < i; j++) {
        weak[j] = true;
        points[j] = a + ((b - a) * (j - start + 1)) / (i - start + 1);
      }
    }
    return points.map((v, i) => {
      const a = points[i - 1],
        b = points[i + 1];
      return a == null || b == null || v == null ? v : (a + 2 * v + b) / 4;
    });
  }

  // Smooth each coordinate around the same centre frame. Missing joints stay
  // unmeasurable, even when short gaps help filter neighbouring observations.
  // `more` adds joints that only the full video analysis measures.
  function smooth(frames: Frame[], size: number, fps: number, more: number[] = []) {
    const output = frames.map((f) => ({ ...f, p: f.p.map((p) => p.slice()) }));
    for (const k of [11, 12, ...more, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32]) {
      const weak = frames.map(() => false);
      for (const axis of [0, 1]) {
        const values = clean(
          frames.map((f) => (!f.multi && usable(f.p[k]) ? f.p[k][axis] : null)),
          size,
          fps,
          weak,
        );
        values.forEach((v, i) => {
          const p = output[i].p[k];
          if (!usable(p)) return;
          if (v == null) p[2] = 0;
          else {
            p[axis] = v;
            if (weak[i]) p[2] = Math.min(p[2], 0.55);
          }
        });
      }
    }
    return output;
  }

  // Slope of the ground in the picture, from the places where the feet stand still. It is a straight line
  // with a tilted camera, a real slope and a camera that is not square to the run alike, and this does not
  // tell which of them it is. Null when the places do not show one line.
  // The limits are provisional, they were chosen on made-up runs.
  function ground(frames: Frame[], size: number, fps: number): number | null {
    const reach = Math.max(1, Math.round(0.0125 * fps)),
      still = (4 * size * 2 * reach) / fps,
      mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    const places = [0, 1].flatMap((foot) => {
      const [x, y] = [0, 1].map((axis) =>
        clean(
          frames.map((f) => (!f.multi && !f.swap && usable(f.p[31 + foot]) ? f.p[31 + foot][axis] : null)),
          size,
          fps,
          [],
        ),
      );
      const found: { at: number; x: number[]; y: number[] }[] = [];
      for (let i = reach; i < frames.length - reach; i++) {
        const [u, v] = [x[i], y[i]],
          near = [x[i - reach], x[i + reach], y[i - reach], y[i + reach]];
        if (u == null || v == null || near.some((n) => n == null)) continue;
        const [x0, x1, y0, y1] = near as number[];
        if (Math.hypot(x1 - x0, y1 - y0) > still) continue;
        let last = found[found.length - 1];
        if (!last || Math.abs(last.at - u) > 0.3 * size) found.push((last = { at: u, x: [], y: [] }));
        last.x.push(u);
        last.y.push(v);
      }
      return found.filter((p) => p.x.length >= Math.max(2, 0.04 * fps)).map((p) => ({ foot, x: mean(p.x), y: median(p.y) }));
    });
    // Middle slope between every two places. The feet run beside each other, each on a line of its own, so
    // two places of the same foot count double. Mixed up legs cannot pull the line away like that.
    const pairs = places
      .flatMap((p, n) =>
        places.slice(n + 1).map((q) => {
          const way = Math.abs(q.x - p.x);
          return { way, slope: (q.y - p.y) / (q.x - p.x), weight: p.foot === q.foot ? way : way / 2 };
        }),
      )
      .filter((p) => p.way > size)
      .sort((a, b) => a.slope - b.slope);
    if (pairs.length < 3) return null;
    let left = pairs.reduce((s, p) => s + p.weight, 0) / 2;
    const { slope } = pairs.find((p) => (left -= p.weight) <= 0)!;
    // All of up to four places have to lie along it, of more at least three quarters.
    const level = places.map((p) => p.y - slope * p.x),
      off = level.map((v) => Math.abs(v - median(level))).sort((a, b) => a - b);
    return off[Math.ceil(0.75 * (off.length - 1))] < 0.08 * size ? slope : null;
  }

  function footEvents(frames: Frame[], foot: number, size: number, fps: number, slope: number | null): Event[] {
    const weak = frames.map((f) => !!(f.overlap || f.multi || f.swap));
    // Height in the picture, measured from a line with the slope of the ground.
    const series = (k: number) =>
      clean(
        frames.map((f) => {
          const p = f.p[k + foot];
          return !f.multi && !f.swap && usable(p) ? p[1] - (slope || 0) * p[0] : null;
        }),
        size,
        fps,
        weak,
      );
    const heel = series(29),
      toe = series(31);
    const y = heel.map((v, i) => {
      const t = toe[i];
      if (t == null || v == null) {
        weak[i] = true;
        return t ?? v;
      }
      return Math.max(v, t);
    });
    const found = y.filter((v): v is number => v != null);
    if (!found.length) return [];
    const floor = percentile(found, 0.95);
    const hold = Math.max(2, Math.round(fps * 0.0125)),
      window = Math.max(3, Math.round(0.04 * fps));
    const events: Event[] = [];
    let state: boolean | null = null,
      streak = 0,
      airborne = false;
    for (let i = 1; i < y.length - 1; i++) {
      const prev = y[i - 1],
        now = y[i],
        next = y[i + 1];
      if (prev == null || now == null || next == null) {
        state = null;
        streak = 0;
        airborne = false;
        continue;
      }
      const speed = ((next - prev) * fps) / (2 * size);
      const near = (floor - now) / size < 0.065 && Math.abs(speed) < 7.5;
      if ((floor - now) / size > 0.12) airborne = true;
      if (near === state) {
        streak = 0;
        continue;
      }
      if (++streak < hold) continue;
      const at = i - hold + 1,
        initial = state === null;
      streak = 0;
      state = near;
      // The stationary feet before the start do not count as touchdowns.
      if (initial || (near && !airborne)) continue;
      const before = y.slice(Math.max(0, at - window), at);
      const after = y.slice(at, at + window);
      const swing = near ? before : after;
      if (swing.some((v) => v == null) || swing.length < hold) continue;
      const travel = (floor - Math.min(...(swing as number[]))) / size;
      if (travel < 0.08) continue;
      const zone = frames.slice(at - 1, at + 2);
      const visibility = Math.min(...zone.flatMap((f) => [27, 29, 31].map((k) => f.p[k + foot]?.[2] ?? 0)));
      const obscured = weak.slice(Math.max(0, at - 2), at + 3).some(Boolean);
      const score = Math.max(
        0,
        Math.round(100 * Math.min(1, visibility, travel / 0.18, obscured || slope === null || fps < 120 ? 0.55 : 1)),
      );
      events.push({ i: at, foot, landing: near, score });
      if (near) airborne = false;
    }
    return events;
  }

  // Every touchdown and toe-off of both feet, in order.
  function all(frames: Frame[], size: number, fps: number) {
    const slope = fixes.ground ? ground(frames, size, fps) : 0;
    return [0, 1].flatMap((foot) => footEvents(frames, foot, size, fps, slope)).sort((a, b) => a.i - b.i);
  }

  function detect(frames: Frame[], w: number, h: number, fps: number) {
    if (!(fps >= least)) throw Error('Otomatik tespit için en az 50 fps gerekli.');
    const size = quality(frames, w, h, fps);
    const events = all(frames, size, fps);
    const ons = events.filter((e) => e.landing);
    const foot = ons[0]?.foot ?? null;
    const marks: Mark[] = Array(9).fill(null),
      scores: Mark[] = Array(9).fill(null);
    for (let step = 0; step < Math.min(5, ons.length); step++) {
      const td = ons[step],
        next = ons[step + 1];
      if (step && (td.foot === ons[step - 1].foot || td.i - ons[step - 1].i < fps * 0.09)) break;
      marks[step * 2] = td.i;
      scores[step * 2] = td.score;
      if (step === 4) break;
      const off = events.find(
        (e) => e.foot === td.foot && !e.landing && e.i > td.i && (!next || e.i <= next.i),
      );
      if (off) {
        marks[step * 2 + 1] = off.i;
        scores[step * 2 + 1] = off.score;
      }
    }
    return { v: version, foot, marks, scores };
  }

  type Trial = {
    label?: string;
    fps: number;
    auto?: ReturnType<typeof detect>;
    reference?: { clip: number[]; foot: number; marks: number[] };
    before?: unknown[];
  };
  // Marked at 240 fps without seeing the model: both feet, all nine moments, in order.
  const blind = ({ fps, reference: r }: Trial) =>
    fps === 240 &&
    !!r &&
    r.clip?.length === 4 &&
    r.clip.every(Number.isInteger) &&
    [0, 1].includes(r.foot) &&
    r.marks?.length === 9 &&
    r.marks.every(
      (m, i) => Number.isInteger(m) && m >= 0 && (!i || (i % 2 ? m > r.marks[i - 1] : m >= r.marks[i - 1])),
    );
  function validation(trials: Trial[]) {
    const seen = new Set<string>();
    const rows = [];
    for (const trial of trials) {
      const { auto, reference: r, label, before } = trial;
      // Calculated again after its first result was seen: no longer an independent test.
      if (before?.length || !r || auto?.v !== version || !blind(trial)) continue;
      const id = r.clip.join('.');
      if (seen.has(id)) continue;
      seen.add(id);
      const errors = r.marks.map((ref, i) => {
        const pred = auto.marks[i];
        return auto.foot === r.foot && pred != null && Number.isInteger(pred) ? pred - ref : null;
      });
      rows.push({ label, reference: r, auto, diffs: errors });
    }
    const report = (list: Mark[]) => {
      const paired = list.filter((d): d is number => d != null);
      const hits = paired.filter((d) => Math.abs(d) <= 2).length;
      return {
        n: list.length,
        paired: paired.length,
        bias: paired.length ? paired.reduce((a, b) => a + b, 0) / paired.length : null,
        mae: paired.length ? paired.reduce((a, b) => a + Math.abs(b), 0) / paired.length : null,
        rate: list.length ? (100 * hits) / list.length : null,
      };
    };
    const diffs = rows.flatMap((row) => row.diffs);
    const total = report(diffs);
    return {
      videos: seen.size,
      total,
      rows,
      td: report(rows.flatMap((row) => row.diffs.filter((_, i) => i % 2 === 0))),
      to: report(rows.flatMap((row) => row.diffs.filter((_, i) => i % 2 === 1))),
      passed: seen.size >= 15 && total.rate != null && total.rate >= 90,
    };
  }
  return { detect, all, ground, camera, blind, validation, version, fixes, low, least, quality, smooth };
})();
