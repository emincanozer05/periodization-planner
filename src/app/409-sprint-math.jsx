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
  // Gyms are never empty. Poses are linked into one track per person and the runner is the one who
  // crosses the picture, size decides when nobody does. `pick` steps to the next candidate.
  function track(raw, w, h, pick = 0) {
    const centre = (p, a, b) => [(p[a][0] + p[b][0]) / 2, (p[a][1] + p[b][1]) / 2];
    const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const read = (p) => {
      const at = centre(p, 23, 24);
      return { p, at, size: Math.max(1, dist(at, centre(p, 11, 12))) };
    };
    const tracks = [];
    raw.forEach((f, i) => {
      const seen = [];
      // The model can return the same person twice.
      for (const x of (f.people || []).map(read))
        if (!seen.some((y) => dist(x.at, y.at) < 0.15 * y.size && Math.abs(Math.log(x.size / y.size)) < 0.15))
          seen.push(x);
      const links = [];
      for (const x of seen)
        for (const k of tracks) {
          const gap = f.t - k.t;
          if (gap > 0.5) continue;
          const guess = [k.at[0] + k.speed[0] * gap, k.at[1] + k.speed[1] * gap],
            size = Math.abs(Math.log(x.size / k.size)),
            away = dist(x.at, guess);
          if (away < w * (0.04 + 1.2 * gap) && size < 0.6) links.push({ x, k, cost: away + 0.15 * w * size });
        }
      links.sort((a, b) => a.cost - b.cost);
      const used = new Set();
      for (const { x, k } of links) {
        if (used.has(x) || used.has(k)) continue;
        used.add(x).add(k);
        const gap = f.t - k.t,
          mix = Math.min(1, gap / 0.08);
        k.speed = [0, 1].map((c) => k.speed[c] + mix * ((x.at[c] - k.at[c]) / gap - k.speed[c]));
        k.size += 0.2 * (x.size - k.size);
        Object.assign(k, { t: f.t, at: x.at });
        k.list.set(i, x);
      }
      for (const x of seen)
        if (!used.has(x)) tracks.push({ t: f.t, at: x.at, size: x.size, speed: [0, 0], list: new Map([[i, x]]) });
    });
    const score = ({ list }) => {
      const all = [...list.values()],
        x = all.map((s) => s.at[0]).sort((a, b) => a - b);
      const travel = x[Math.floor(0.95 * (x.length - 1))] - x[Math.ceil(0.05 * (x.length - 1))];
      return travel / w + median(all.map((s) => s.size)) / h;
    };
    const enough = tracks.filter((k) => k.list.size >= Math.min(6, raw.length));
    const people = (enough.length ? enough : tracks)
      .map((k) => ({ list: k.list, score: score(k) }))
      .sort((a, b) => b.score - a.score);
    const runner = people.length ? people[pick % people.length].list : new Map();
    let prior;
    const frames = raw.map(({ t, duplicate }, i) => {
      const me = runner.get(i),
        p = me ? me.p : [];
      const overlap = !!me && dist(p[27], p[28]) < h * 0.035;
      const swap =
        !!me &&
        !!prior &&
        dist(p[27], prior[28]) + dist(p[28], prior[27]) + 0.12 * h < dist(p[27], prior[27]) + dist(p[28], prior[28]);
      prior = me ? p : null;
      // Someone else only spoils a frame when the two bodies are on top of each other.
      const multi =
        !!me && people.some(({ list }) => list !== runner && list.has(i) && dist(list.get(i).at, me.at) < me.size);
      return { t, p, duplicate, overlap, swap, multi };
    });
    return { frames, people: people.length };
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
  // The same line from the vertical: upright is 0, forward is positive, backward is negative.
  const fromVertical = (x) => (x == null ? null : x < -90 ? -270 - x : 90 - x);
  const tilt = (low, high, dir, slope) => fromVertical(rise(low, high, dir, slope));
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
    const lean = (low, high) => tilt(low, high, dir, ground[1]);
    const thigh = (f, k) => {
      const x = lean(point(f, 25 + k), point(f, 23 + k));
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
      fps: rate(frames),
      trunk: first((f, k) => lean(point(f, 23 + k), point(f, 11 + k))),
      shin: first((f, k) => lean(point(f, 27 + k), point(f, 25 + k))),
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
              return -lean([(heel[0] + toe[0]) / 2, (heel[1] + toe[1]) / 2], com);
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
  const rate = (frames) => (frames.length > 2 ? 1 / median(frames.slice(1).map((f, i) => f.t - frames[i].t)) : null);
  // Frame numbers and the camera's real rate, never playback time.
  const contactMs = (on, off, fps) => ((off - on) / fps) * 1000;
  const stepHz = (first, third, fps) => 2 / ((third - first) / fps);
  const inside = (x, [a, b]) => x >= a && x <= b;
  // Camera rate of the clip, and why no time can be read from it.
  function clock(v) {
    const file = rate(v.frames),
      fps = v.fps > 0 ? v.fps : file && v.scale > 0 ? file * v.scale : null,
      { min } = SPRINT_CFG.fps;
    const why = v.manual
      ? 'Video kare kare çözülemedi, süre hesaplanamaz'
      : !fps
        ? 'Gerçek çekim fps değerini gir'
        : fps < min
          ? min + ' fps altında temas süresi ve frekans hesaplanmaz'
          : file > fps * 1.1
            ? 'Dosya ' + Math.round(file) + ' fps, çekim fps değeri bundan düşük olamaz'
            : '';
    return { file, fps, why };
  }
  // Events with the frames set in "İlk 3 adımı onayla" laid over them, so both screens show the same step.
  function marked({ events, marks, front }) {
    const sorted = events.map((e) => ({ ...e })).sort((a, b) => a.i - b.i),
      ons = sorted.filter((e) => e.type === 'on').slice(0, 3),
      first = front ?? ons[0]?.foot;
    if (first == null || !marks?.some(Boolean)) return sorted;
    const ends = ons.map((on) => {
      const next = sorted[sorted.indexOf(on) + 1];
      return next?.type === 'off' && next.foot === on.foot ? next : null;
    });
    for (let j = 0; j < 3; j++) {
      const foot = j === 1 ? 1 - first : first,
        [on, off] = [marks[2 * j], marks[2 * j + 1]];
      if (on) ons[j] ? Object.assign(ons[j], { i: on.i, foot }) : sorted.push({ i: on.i, foot, type: 'on' });
      if (on && ends[j]) ends[j].foot = foot;
      if (off) ends[j] ? (ends[j].i = off.i) : sorted.push({ i: off.i, foot, type: 'off' });
    }
    return sorted.sort((a, b) => a.i - b.i);
  }
  // Every step at initial contact, mid-stance and toe-off, only the measures that belong to each position.
  // Trunk and tibia from the vertical (forward +), hip and knee as inner angles, distances only with a
  // calibration. What was not measured is null, never 0.
  function steps(v) {
    const { frames, dir, ground, metresPerPixel: mpp } = v,
      { fps, file, why } = clock(v),
      { contact: okContact, hz: okHz } = SPRINT_CFG.plausible;
    const sorted = marked(v),
      ons = sorted.filter((e) => e.type === 'on');
    const along = (p) => ((dir * (p[0] + ground[1] * p[1])) / Math.hypot(1, ground[1])) * mpp;
    const ms = (a, b) => (!why && quality(frames.slice(a, b + 1)) ? contactMs(a, b, fps) : null);
    const list = ons.map((e, j) => {
      const k = e.foot,
        after = sorted[sorted.indexOf(e) + 1],
        off = after?.type === 'off' && after.foot === k && after.i > e.i ? after.i : null,
        next = ons[j + 1];
      const mid =
        off == null
          ? null
          : e.ms > e.i && e.ms < off
            ? e.ms
            : frames.reduce((best, f, i) => {
                const at = (frames[e.i].t + frames[off].t) / 2;
                return i >= e.i && i <= off && Math.abs(f.t - at) < Math.abs(frames[best].t - at) ? i : best;
              }, e.i);
      const read = (i, fn) => {
        const f = i == null ? null : frames[i];
        const x = f && !f.multi && !f.swap ? fn(f) : null;
        return Number.isFinite(x) ? x : null;
      };
      const p = (f, i) => point(f, i + k);
      const trunk = (i) => read(i, (f) => tilt(p(f, 23), p(f, 11), dir, ground[1])),
        shin = (i) => read(i, (f) => tilt(p(f, 27), p(f, 25), dir, ground[1])),
        hip = (i) => read(i, (f) => inner(p(f, 11), p(f, 23), p(f, 25))),
        knee = (i) => read(i, (f) => inner(p(f, 23), p(f, 25), p(f, 27)));
      // A step ends on the other foot. A landing that was missed in between makes the interval impossibly long.
      const gap = next && next.foot !== k ? ms(e.i, next.i) : null,
        linked = !!next && next.foot !== k && (gap == null || inside(1000 / gap, okHz));
      const contact = off == null ? null : ms(e.i, off),
        real = contact != null && inside(contact, okContact);
      const toe = (i, foot) => (mpp > 0 && !frames[i].multi ? point(frames[i], 31 + foot) : null),
        a = toe(e.i, k),
        b = linked ? toe(next.i, next.foot) : null,
        length = a && b ? along(b) - along(a) : null;
      const seen = (i) => {
        const f = frames[i];
        return !f.multi && !f.swap && !f.overlap && [27, 29, 31].every((n) => p(f, n));
      };
      const at = (i) => (i == null ? null : frames[i].t);
      return {
        foot: k,
        i: [e.i, mid, off],
        t: [at(e.i), at(mid), at(off)],
        trunk: [trunk(e.i), null, trunk(off)],
        shin: [shin(e.i), null, shin(off)],
        hip: [hip(e.i), null, hip(off)],
        knee: [knee(e.i), knee(mid), knee(off)],
        reach: [a ? read(e.i, (f) => p(f, 23) && 100 * (along(a) - along(p(f, 23)))) : null, null, null],
        contact: real ? contact : null,
        flight: real && linked && gap != null && next.i >= off && ms(e.i, next.i) != null ? contactMs(off, next.i, fps) : null,
        length: length > 0 ? length : null,
        gap: linked ? gap : null,
        check: !seen(e.i) || (off != null && !seen(off)),
      };
    });
    const timed = list.filter((s) => s.gap > 0),
      total = timed.reduce((sum, s) => sum + s.gap, 0) / 1000;
    return { list, fps, file, why, scaled: mpp > 0, hz: total ? timed.length / total : null, n: timed.length, total };
  }
  // Field phases: steps 1–3, then 4 onwards. Top speed starts where the coach says, never at a fixed step.
  const phase = (n, maxFrom) => (maxFrom != null && n >= maxFrom ? 'max' : n < 3 ? 'first' : 'next');
  // Six frames: touchdown and toe-off of steps 1, 2 and 3. A frame the coach set wins over the suggestion.
  function slots({ events, marks, front }) {
    const sorted = events.slice().sort((a, b) => a.i - b.i),
      ons = sorted.filter((e) => e.type === 'on').slice(0, 3),
      auto = [];
    for (const [j, on] of ons.entries()) {
      if (on.foot !== (j === 1 ? 1 - ons[0].foot : ons[0].foot)) break;
      // The other foot can only land after this one has left the ground.
      const next = sorted[sorted.indexOf(on) + 1];
      auto.push(on, next?.type === 'off' && next.foot === on.foot ? next : null);
    }
    return {
      front: front ?? ons[0]?.foot ?? null,
      list: Array.from({ length: 6 }, (_, n) => marks?.[n] || (auto[n] ? { i: auto[n].i, ok: !!auto[n].ok, auto: true } : null)),
    };
  }
  // Decision-screen measures of the first three steps, see SprintRules. Trunk is taken from the vertical at
  // toe-off (0 upright, larger leans forward), shin from the ground ahead at touchdown (90 upright).
  function start(v) {
    const { frames, ground, dir } = v,
      { front, list } = slots(v),
      i = list.map((s) => s?.i ?? null);
    const filled = front != null && i.every((x) => x != null && frames[x]),
      complete = filled && i[0] < i[1] && i[1] <= i[2] && i[2] < i[3] && i[3] <= i[4] && i[4] < i[5];
    const { rows, kin } = report(v),
      time = clock(v),
      { file, fps } = time;
    const angle = (n, foot, low, high) => {
      const f = complete ? frames[i[n]] : null;
      return f && !f.multi && !f.swap ? rise(point(f, low + foot), point(f, high + foot), dir, ground[1]) : null;
    };
    const trunk = (n) => {
      return fromVertical(angle(n, front, 23, 11));
    };
    const { plausible } = SPRINT_CFG;
    let why = !filled
      ? 'Altı kare de işaretlenmeli'
      : !complete
        ? 'Karelerin sırası yanlış: her adımda temas, sonra kopuş gelmeli'
        : time.why || (!quality(frames.slice(i[0], i[5] + 1)) ? 'İlk 3 adımda kareler eksik veya tekrarlı' : '');
    let c = [null, null, null],
      hz = null;
    if (!why) {
      const steps = [0, 2, 4].map((n) => contactMs(i[n], i[n + 1], fps)),
        found = stepHz(i[0], i[4], fps);
      if (steps.every((x) => inside(x, plausible.contact)) && inside(found, plausible.hz)) [c, hz] = [steps, found];
      else why = 'Süreler gerçekçi değil. İşaretleri ve çekim fps değerini kontrol et, video kopyalanırken kare atlanmış olabilir';
    }
    const own = complete && rows[0]?.i === i[0] ? rows[0] : null;
    return {
      list, front, complete, fps, file, why, c,
      v: {
        contact: hz ? c.reduce((a, b) => a + b) / 3 : null,
        hz,
        trunk1: trunk(1),
        trunk3: trunk(5),
        shin1: angle(0, front, 27, 25),
        shin2: angle(2, 1 - front, 27, 25),
        split: own ? (kin.split[front]?.v ?? null) : null,
        reach: own?.placement ?? null,
      },
    };
  }
  return { detect, angles, inner, report, start, steps, marked, phase, clock, fromVertical, kinematics, front, quality, floor, direction, track, rate, contactMs, stepHz };
})();
