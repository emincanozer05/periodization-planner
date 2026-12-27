// Frame times are presentation seconds, all coordinates are display pixels.
const SprintMath = (() => {
  const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
  const point = (f, i) => (f?.p?.[i]?.[2] >= 0.55 ? f.p[i] : null);
  function quality(frames) {
    const gaps = frames.slice(1).map((f, i) => f.t - frames[i].t),
      dt = median(gaps);
    return (
      frames.length > 2 &&
      dt > 0 &&
      !frames.some((f) => f.duplicate) &&
      gaps.every((g) => Math.abs(g / dt - 1) < 0.22)
    );
  }
  function direction(frames, w) {
    const x = frames
      .filter((f) => !f.multi && point(f, 23) && point(f, 24))
      .map((f) => (f.p[23][0] + f.p[24][0]) / 2);
    if (x.length < 6) return null;
    const count = Math.ceil(x.length / 5);
    const delta = median(x.slice(-count)) - median(x.slice(0, count));
    return Math.abs(delta) > w * 0.12 ? Math.sign(delta) : null;
  }
  function floor(frames, h) {
    const ys = frames
      .flatMap((f) => [29, 30, 31, 32].map((i) => point(f, i)?.[1]).filter(Number.isFinite))
      .sort((a, b) => a - b);
    return [ys[Math.floor(ys.length * 0.95)] ?? h, 0];
  }
  function detect(frames, [base, slope], threshold = 0.055) {
    const events = [];
    for (const foot of [0, 1]) {
      let state = null,
        run = 0,
        candidate;
      const data = frames.map((f) => {
        const heel = point(f, 29 + foot),
          toe = point(f, 31 + foot),
          ankle = point(f, 27 + foot),
          hip = point(f, 23 + foot);
        if (!heel || !toe || !ankle || !hip || f.multi) return null;
        const dist = (p) => base + slope * p[0] - p[1];
        const leg = Math.hypot(ankle[0] - hip[0], ankle[1] - hip[1]);
        if (leg < 12) return null;
        return { gap: Math.min(dist(heel), dist(toe)) / leg, x: ankle[0], leg };
      });
      data.forEach((d, i) => {
        if (!d) {
          run = 0;
          state = null;
          return;
        }
        const prev = data[i - 1],
          next = data[i + 1];
        const speed =
          prev && next ? Math.abs(next.x - prev.x) / d.leg / (frames[i + 1].t - frames[i - 1].t) : 0;
        const down = d.gap < threshold * (state ? 1.4 : 1) && speed < (state ? 6 : 4);
        if (down === state) {
          run = 0;
          return;
        }
        if (!run) candidate = i;
        run++;
        if (run < 2 || frames[i].t - frames[candidate].t < 0.004) return;
        if (state !== null || down)
          events.push({ i: candidate, foot, type: down ? (state === null ? 'initial' : 'on') : 'off' });
        state = down;
        run = 0;
      });
    }
    return events.sort((a, b) => a.i - b.i);
  }
  const deg = 180 / Math.PI;
  function inner(a, b, c) {
    if (!a || !b || !c) return null;
    const u = a[0] - b[0],
      v = a[1] - b[1],
      x = c[0] - b[0],
      y = c[1] - b[1];
    const n = Math.hypot(u, v) * Math.hypot(x, y);
    return n ? deg * Math.acos(Math.min(1, Math.max(-1, (u * x + v * y) / n))) : null;
  }
  // Line from a up to b against the ground ahead of the runner. Upright is 90.
  function rise(a, b, dir, slope) {
    if (!a || !b) return null;
    const x = b[0] - a[0],
      y = b[1] - a[1];
    return x || y ? deg * Math.atan2(x * slope - y, dir * (x + slope * y)) : null;
  }
  function angles(f, k, dir, slope) {
    const [shoulder, hip, knee, ankle] = [11, 23, 25, 27].map((i) => point(f, i + k));
    const angle = (a, b) => rise(a, b, dir, slope);
    const trunk = angle(hip, shoulder),
      shin = angle(ankle, knee);
    return {
      trunk,
      shin,
      diff: trunk != null && shin != null ? trunk - shin : null,
      knee: inner(hip, knee, ankle),
      hip: inner(shoulder, hip, knee),
    };
  }
  function front(f) {
    const [a, b, c, d] = [11, 12, 23, 24].map((i) => point(f, i));
    if (!a || !b || !c || !d || f.multi) return {};
    const tilt = (x, y) => deg * Math.atan((y[1] - x[1]) / (y[0] - x[0]));
    return {
      shoulders: tilt(a, b),
      pelvis: tilt(c, d),
      lean: deg * Math.atan2(a[0] + b[0] - c[0] - d[0], c[1] + d[1] - a[1] - b[1]),
    };
  }
  // Seven segments (feet, shanks, thighs, head-arms-trunk) with Winter's mass and length fractions.
  function mass(f) {
    const mid = (a, b) => (a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : a || b);
    const [shoulder, hip] = [11, 23].map((i) => mid(point(f, i), point(f, i + 1)));
    const parts = [[shoulder && hip ? [hip, shoulder] : null, 0.626, 0.678]];
    for (const k of [0, 1]) {
      const [h, n, a] = [23, 25, 27].map((i) => point(f, i + k));
      if (!h || !n || !a) return null;
      const foot = mid(point(f, 29 + k), point(f, 31 + k)) || a;
      parts.push([[h, n], 0.433, 0.1], [[n, a], 0.433, 0.0465], [[foot, foot], 0, 0.0145]);
    }
    if (!parts[0][0]) return null;
    return [0, 1].map((c) => parts.reduce((s, [[a, b], at, m]) => s + m * (a[c] + at * (b[c] - a[c])), 0));
  }
  // [left, right] pairs for the kinematic table. Segment angles are taken from the vertical.
  function kinematics({ frames, events, ground, dir }) {
    const tilt = (low, high) => {
      const x = rise(low, high, dir, ground[1]);
      return x == null ? null : x < -90 ? -270 - x : 90 - x;
    };
    const thigh = (f, k) => {
      const x = tilt(point(f, 25 + k), point(f, 23 + k));
      return x == null ? null : -x;
    };
    const read = (f, fn) => {
      const v = f && !f.multi && !f.swap ? fn(f) : null;
      return Number.isFinite(v) ? { t: f.t, v } : null;
    };
    const on = (k) => events.filter((e) => e.type === 'on' && e.foot === k);
    const pair = (fn) => [0, 1].map((k) => fn(k) || null);
    const first = (fn) => pair((k) => on(k).length && read(frames[on(k)[0].i], (f) => fn(f, k)));
    // Median of the last three readings, linked to the reading closest to it.
    const late = (list) => {
      const last = list.filter(Boolean).slice(-3),
        s = last.map((x) => x.v).sort((a, b) => a - b);
      if (!s.length) return null;
      const v = s.length === 2 ? (s[0] + s[1]) / 2 : s[s.length >> 1];
      return { v, t: last.reduce((a, b) => (Math.abs(b.v - v) < Math.abs(a.v - v) ? b : a)).t };
    };
    // Swing peak between the last event of the leg and its landing. Three-frame medians drop single bad
    // poses, a peak at either edge means that the swing was not fully seen.
    const peak = (k, e) => {
      const from = events.filter((x) => x.foot === k && x.i < e.i).at(-1)?.i ?? 0;
      const swing = frames
        .slice(from, e.i + 1)
        .map((f) => read(f, (g) => thigh(g, k)))
        .filter(Boolean);
      const smooth = swing.slice(1, -1).map((x, i) => ({ t: x.t, v: median([swing[i].v, x.v, swing[i + 2].v]) }));
      const best = smooth.reduce((a, x, i) => (a < 0 || x.v > smooth[a].v ? i : a), -1);
      return best > 0 && best < smooth.length - 1 ? smooth[best] : null;
    };
    return {
      fps: frames.length > 2 ? 1 / median(frames.slice(1).map((f, i) => f.t - frames[i].t)) : null,
      trunk: first((f, k) => tilt(point(f, 23 + k), point(f, 11 + k))),
      shin: first((f, k) => tilt(point(f, 27 + k), point(f, 25 + k))),
      split: pair((k) => {
        const e = on(k)[0],
          off = e && events.find((x) => x.foot === k && x.i > e.i);
        return (
          off?.type === 'off' &&
          read(frames[off.i], (f) => {
            const [a, b] = [thigh(f, k), thigh(f, 1 - k)];
            return a == null || b == null ? null : Math.abs(a - b);
          })
        );
      }),
      reach: pair((k) =>
        late(
          on(k).map((e) =>
            read(frames[e.i], (f) => {
              const [heel, toe, com] = [point(f, 29 + k), point(f, 31 + k), mass(f)];
              if (!heel || !toe || !com) return null;
              return -tilt([(heel[0] + toe[0]) / 2, (heel[1] + toe[1]) / 2], com);
            }),
          ),
        ),
      ),
      swing: pair((k) =>
        late(
          on(1 - k).map((e) =>
            read(frames[e.i], (f) => inner(point(f, 23 + k), point(f, 25 + k), point(f, 27 + k))),
          ),
        ),
      ),
      drive: pair((k) => late(on(k).map((e) => peak(k, e)))),
    };
  }
  // Pose angles are a few degrees off, so smaller differences are not called a finding.
  const margin = 5;
  // `weak` is the direction that needs work: -1 below the reference, 1 above it.
  function judge(values, ref, weak) {
    const v = [0, 1].map((k) => (Number.isFinite(values?.[k]?.v) ? Math.round(values[k].v) : null)),
      seen = v.filter((x) => x != null);
    const both = seen.length === 2,
      diff = both ? Math.abs(v[0] - v[1]) : null;
    const far = !!ref && seen.some((x) => (weak < 0 ? ref[0] - x : x - ref[1]) > margin),
      uneven = both && diff > margin;
    return {
      v,
      diff,
      far,
      uneven,
      side: both ? +(weak * (v[1] - v[0]) > 0) : null,
      level: both || (ref && seen.length) ? far + uneven : null,
    };
  }
  function report({ frames, events, scale, ground, dir, metresPerPixel, exact }) {
    const sorted = events.slice().sort((a, b) => a.i - b.i),
      ons = sorted.filter((e) => e.type === 'on');
    const factor = exact && scale > 0 ? 1000 / scale : 0;
    const proj = (p) => ((dir * (p[0] + ground[1] * p[1])) / Math.hypot(1, ground[1])) * metresPerPixel;
    const rows = ons.map((e, j) => {
      const f = frames[e.i],
        k = e.foot,
        next = ons[j + 1],
        idx = sorted.indexOf(e),
        off = sorted[idx + 1];
      const validOff = off?.type === 'off' && off.foot === k && off.i > e.i;
      const end = validOff ? frames[off.i].t : null;
      const clear = (a, b) =>
        frames
          .slice(a, b + 1)
          .every(
            (g) => !g.multi && [27, 28, 29, 30, 31, 32].every((n) => point(g, n)) && !g.overlap && !g.swap,
          );
      const valid = validOff && clear(e.i, off.i);
      const seq = !!(
        valid &&
        next &&
        next.foot !== k &&
        sorted[idx + 2] === next &&
        next.i >= off.i &&
        clear(off.i, next.i)
      );
      // Contact cadence needs consecutive landings, while flight also requires toe-off.
      const consecutive =
        seq ||
        !!(
          next &&
          next === off &&
          next.i > e.i &&
          k !== next.foot &&
          clear(e.i, next.i) &&
          !(sorted[idx + 2]?.type === 'off' && sorted[idx + 2].foot === k)
        );
      const interval = factor && consecutive ? (frames[next.i].t - f.t) * factor : null;
      const toe = point(f, 31 + k),
        hip = point(f, 23 + k);
      return {
        i: e.i,
        foot: k,
        t: f.t,
        end,
        mid: end == null ? null : (end + f.t) / 2,
        valid,
        reason: !validOff
          ? 'Eksik veya sırasız ayrılma'
          : !valid
            ? 'Örtüşme veya görünürlük'
            : !factor
              ? 'Zaman doğrulanmadı'
              : !seq
                ? 'Kesintisiz karşı temas yok'
                : '',
        contact: factor && valid ? (end - f.t) * factor : null,
        flight: seq && interval ? (frames[next.i].t - end) * factor : null,
        interval,
        hz: interval ? 1000 / interval : null,
        placement: metresPerPixel && valid && hip ? proj(toe) - proj(hip) : null,
        length: metresPerPixel && seq ? proj(point(frames[next.i], 31 + next.foot)) - proj(toe) : null,
        ...(!f.multi ? angles(f, k, dir, ground[1]) : {}),
      };
    });
    const contacts = rows.map((r) => r.contact).filter(Number.isFinite);
    return {
      rows,
      kin: kinematics({ frames, events: sorted, ground, dir }),
      count: rows.length,
      valid: rows.filter((r) => r.valid).length,
      mean: contacts.length ? contacts.reduce((a, b) => a + b) / contacts.length : null,
      freq:
        factor && rows.length > 1 && rows.slice(0, -1).every((r) => r.interval > 0)
          ? ((rows.length - 1) * scale) / (rows.at(-1).t - rows[0].t)
          : null,
    };
  }
  return { detect, angles, inner, report, kinematics, judge, margin, front, quality, floor, direction };
})();
