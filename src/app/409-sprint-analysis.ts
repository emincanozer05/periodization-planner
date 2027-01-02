// Full video analysis: every contact of a sprint, seven body angles and the step parameters.
// Everything shown is worked out from the stored joints, events and corrections, nothing is stored twice.
// Three things stay apart and none replaces another: what the model saw (`Raw`, on this device only), what the
// calculation made of it (`frames`, `auto`) and what the coach put in place (`flips`, `fixes`, events without a score).
// A joint or a moment that was not found stays empty. All positions are display pixels.
const SprintAnalysis = (() => {
  type P = number[];
  type Frame = { p: P[]; multi?: boolean; swap?: boolean; overlap?: boolean };
  // `score` is the quality of an automatic event, null for one the coach placed.
  type Event = { i: number; foot: number; on: boolean; score: number | null };
  type Fix = { i: number; k: number; x: number; y: number };
  type Tape = { points: number[]; at: number[] } | null;
  type Clip = { fileFps: number; gaps: number[]; count: number; clock: number[]; known: boolean; rate: number };
  type Analysis = {
    clip: Clip; fps: number; w: number; h: number; key: number[]; dir: number | null;
    frames: (Frame | undefined)[]; events: Event[]; flips: number[]; fixes: Fix[]; tape: Tape; still: boolean;
    // Version of the calculation and its own events, before the coach changed any. Null in records from before they were kept.
    algo: number; auto: Event[] | null;
  };
  type Reading = { v: number; low: boolean } | null;
  type Row = { on: Event | null; off: Event | null; foot: number };

  // Below this a joint is measured but marked, below SprintGeometry's own limit it is not measured.
  const sure = 0.7;
  // Contact and flight last about 0.1 s, one frame below 120 fps is already too long for them.
  const fast = 120;
  const joints = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32];
  const arms = [13, 14, 15, 16];
  const angleKeys = ['ankle', 'knee', 'hip', 'trunk', 'shin', 'shoulder', 'elbow'] as const;
  type Key = (typeof angleKeys)[number];
  const middle = (a: number[]) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

  // A frame as the coach sees it. A joint taken off the picture is stored at a negative position.
  function body(a: Pick<Analysis, 'frames' | 'flips' | 'fixes'>, i: number): Frame {
    const f = SprintGeometry.corrected(a.frames[i] || { p: [] }, i, a.flips, a.fixes);
    return f.p.some((p) => p && p[0] < 0) ? { ...f, p: f.p.map((p) => (p && p[0] < 0 ? [0, 0, 0] : p)) } : f;
  }

  // Seen, but not surely. Where the feet pass each other the model can mix them up.
  const weak = (f: Frame, k: number) => f.p[k][2] < sure || (!!f.overlap && k >= 27 && f.p[k][2] < 1);

  // What the coach should look at in one frame.
  function doubts(f: Frame) {
    const open = !f.multi && !f.swap;
    const missing = joints.filter((k) => !open || !SprintGeometry.valid(f.p[k]));
    return { missing, low: joints.filter((k) => !missing.includes(k) && weak(f, k)) };
  }

  // Joint angles are the inner angle at the joint. Trunk and shin are read from the vertical,
  // forward in the running direction is positive. [left, right], the trunk has one value.
  function angles(f: Frame, dir: number | null): Record<Key, Reading[]> {
    const at = (k: number) => (!f.multi && !f.swap && SprintGeometry.valid(f.p[k]) ? f.p[k] : null);
    const reading = (v: number | null, used: number[]): Reading =>
      v == null || !Number.isFinite(v) ? null : { v, low: used.some((k) => weak(f, k)) };
    const inner = (a: number, b: number, c: number) => {
      const used = [at(a), at(b), at(c)];
      const apart = (p: P | null, q: P | null) => !!p && !!q && Math.hypot(p[0] - q[0], p[1] - q[1]) >= 1;
      return reading(
        apart(used[0], used[1]) && apart(used[2], used[1]) ? SprintMath.inner(used[0], used[1], used[2]) : null,
        [a, b, c],
      );
    };
    const lean = (low: P | null, high: P | null, used: number[]) =>
      reading(
        !dir || !low || !high || Math.hypot(high[0] - low[0], high[1] - low[1]) < 1
          ? null
          : (Math.atan2(dir * (high[0] - low[0]), low[1] - high[1]) * 180) / Math.PI,
        used,
      );
    const mid = (a: number) => {
      const [p, q] = [at(a), at(a + 1)];
      return p && q ? [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] : null;
    };
    const both = (fn: (s: number) => Reading) => [fn(0), fn(1)];
    return {
      ankle: both((s) => inner(25 + s, 27 + s, 31 + s)),
      knee: both((s) => inner(23 + s, 25 + s, 27 + s)),
      hip: both((s) => inner(11 + s, 23 + s, 25 + s)),
      trunk: [lean(mid(23), mid(11), [11, 12, 23, 24])],
      shin: both((s) => lean(at(27 + s), at(25 + s), [27 + s, 25 + s])),
      shoulder: both((s) => inner(23 + s, 11 + s, 13 + s)),
      elbow: both((s) => inner(11 + s, 13 + s, 15 + s)),
    };
  }

  // Touchdowns with the toe-off that belongs to them. A toe-off without one keeps its own row.
  function contacts(events: Event[]): Row[] {
    const rows: Row[] = [];
    for (const e of events.slice().sort((a, b) => a.i - b.i || Number(a.on) - Number(b.on))) {
      const last = rows[rows.length - 1];
      if (e.on) rows.push({ on: e, off: null, foot: e.foot });
      else if (last?.on && !last.off && last.foot === e.foot && e.i > last.on.i) last.off = e;
      else rows.push({ on: null, off: e, foot: e.foot });
    }
    return rows;
  }

  // Many uneven frame steps in a row are an edited speed, the timestamps are not those of the run then.
  const steady = (gaps: number[], from: number, to: number) =>
    !gaps.some((g, n) => g >= from && g + 3 < to && gaps[n + 3] === g + 3);

  const average = (a: (number | null)[]) => {
    const list = a.filter((x): x is number => x != null);
    return list.length ? list.reduce((x, y) => x + y, 0) / list.length : null;
  };

  function measure(a: Analysis) {
    const line = a.tape && a.still && a.tape.points.length === 6 ? SprintGeometry.calibration(a.tape.points, a.tape.at) : null;
    if (line && a.dir && line.dir !== a.dir)
      throw Error('Bant sırası koşu yönüyle uyuşmuyor. 0 m bandından başlayarak yeniden işaretle.');
    const rows = contacts(a.events).filter((r) => r.on),
      time = (i: number) => (1000 * a.clip.clock[i]) / a.fps;
    const toe = (e: Event | null) => {
      const f = e && body(a, e.i);
      const p = f && !f.multi && !f.swap ? f.p[31 + e!.foot] : null;
      return line && p && SprintGeometry.valid(p) ? line.metres(p[0]) : null;
    };
    const first = rows[0]?.on!.i ?? 0,
      end = rows[rows.length - 1],
      last = end ? (end.off || end.on)!.i : 0,
      even = steady(a.clip.gaps, first, last);
    const timed = even && a.fps >= SprintDetection.least,
      short = even && a.fps >= fast;
    const steps = rows.map(({ on, off, foot }, n) => {
      const next = rows[n + 1]?.on || null,
        // The same foot twice in a row means that a contact in between is not marked.
        chain = !!next && next.foot !== foot;
      const middle = off ? Math.round((on!.i + off.i) / 2) : null;
      const span = (x: number, y: number) => time(y) - time(x);
      const step = timed && chain ? span(on!.i, next!.i) : null;
      const [here, there] = chain ? [toe(on), toe(next)] : [null, null];
      return {
        n,
        foot,
        frames: [on!.i, middle, off ? off.i : null],
        next: next ? next.i : null,
        broken: !!next && !chain,
        angles: [on!.i, middle, off ? off.i : null].map((i) => (i == null ? null : angles(body(a, i), a.dir))),
        contact: short && off ? span(on!.i, off.i) : null,
        flight: short && off && chain && next!.i >= off.i ? span(off.i, next!.i) : null,
        time: step,
        hz: step ? 1000 / step : null,
        length: here != null && there != null && there > here ? there - here : null,
      };
    });
    const sum = (list: typeof steps) => {
      const step = average(list.map((s) => s.time));
      return {
        count: list.length,
        contact: average(list.map((s) => s.contact)),
        flight: average(list.map((s) => s.flight)),
        time: step,
        // Steps over the time they took, so it always agrees with the step time next to it.
        hz: step ? 1000 / step : null,
        length: average(list.map((s) => s.length)),
      };
    };
    const all = sum(steps),
      sides = [0, 1].map((k) => sum(steps.filter((s) => s.foot === k)));
    // Difference of the two sides in percent of their mean, with the side that is larger.
    const gap = (k: 'contact' | 'flight' | 'time' | 'hz' | 'length') => {
      const [l, r] = sides.map((s) => s[k]);
      if (l == null || r == null || !(l + r > 0)) return null;
      return { v: (200 * Math.abs(r - l)) / (r + l), foot: r === l ? null : r > l ? 1 : 0 };
    };
    return {
      steps,
      all,
      sides,
      asym: { contact: gap('contact'), flight: gap('flight'), time: gap('time'), hz: gap('hz'), length: gap('length') },
      frame: 1000 / a.fps,
      even,
      calibrated: !!line,
    };
  }

  // Detected joints on a quarter pixel grid, so a saved analysis opens with exactly the same numbers.
  // Full visibility is kept for the joints the coach placed.
  const grid = (x: number) => Math.max(0, Math.min(8191, Math.round(4 * x))) / 4;
  const settle = (f: Frame): Frame => ({
    p: f.p.map((p) => [grid(p[0]), grid(p[1]), p[0] < 0 || p[1] < 0 ? 0 : Math.min(62, Math.round(63 * Math.max(0, p[2]))) / 63]),
    multi: !!f.multi, swap: !!f.swap, overlap: !!f.overlap,
  });

  // Toe-offs before the first touchdown belong to the start. Not so for a runner who comes into the picture
  // at speed with one foot on the ground. The speed limit is provisional, in trunk lengths per second.
  function running(frames: Frame[], i: number, size: number, fps: number) {
    const from = frames.findIndex((f) => SprintGeometry.valid(f.p[23])),
      [p, q] = [frames[from]?.p[23], frames[i].p[23]];
    return !!p && from < i && SprintGeometry.valid(q) && (Math.abs(q[0] - p[0]) * fps) / (i - from) > 6 * size;
  }

  // `views` are small pictures of the background for the camera check. They are not kept, `still` is its result.
  type Raw = { raw: { t: number; people: P[][] }[]; views?: Uint8Array[]; still?: boolean; w: number; h: number; key: number[] };
  // From the model's output to an editable analysis. What fails only costs its own part: without steps
  // the coach marks them, without a fixed camera there are no distances. `notes` say so.
  function start({ raw, views, still = true, w, h, key }: Raw, clip: Clip, fps: number, pick = 0) {
    if (raw.length !== clip.count) throw Error('Video kareleri eksik.');
    if (raw.length > 65535) throw Error('Video çok uzun. Yalnız koşuyu içeren bölümü seç.');
    const { frames, people } = SprintMath.track(raw, w, h, pick);
    if (!frames.some((f: Frame) => f.p.length))
      throw Error('Videoda sporcu bulunamadı. Tüm vücudun göründüğü, yandan çekilmiş bir video seç.');
    const notes: string[] = [];
    let events: Event[] = [];
    if (views)
      try {
        SprintDetection.camera(views);
      } catch (e) {
        still = false;
        notes.push((e as Error).message + ' Mesafe ölçülmez.');
      }
    const trunks = frames
      .filter((f: Frame) => SprintGeometry.valid(f.p[11]) && SprintGeometry.valid(f.p[23]))
      .map(({ p }: Frame) => Math.hypot(p[11][0] - p[23][0], p[11][1] - p[23][1]));
    let size = trunks.length ? Math.max(1, middle(trunks)) : h / 5;
    if (fps >= SprintDetection.least)
      try {
        size = SprintDetection.quality(frames, w, h, fps);
        const found = SprintDetection.all(frames, size, fps),
          on = found.findIndex((e) => e.landing),
          from = SprintDetection.fixes.entry && on > 0 && running(frames, found[on - 1].i, size, fps) ? on - 1 : on;
        // Next to a hole in the recording the event can be anywhere inside it.
        const hole = (i: number) => clip.gaps.includes(i - 1) || clip.gaps.includes(i);
        events = (from < 0 ? [] : found.slice(from)).map((e) => ({
          i: e.i, foot: e.foot, on: e.landing, score: hole(e.i) ? Math.min(e.score, 55) : e.score,
        }));
        if (!events.length) notes.push('Zemin teması bulunamadı. Basış ve kalkışları elle işaretle.');
        else if (SprintDetection.ground(frames, size, fps) === null)
          notes.push('Zemin çizgisi bulunamadı, zemin düz sayıldı. Basış ve kalkışları kontrol et.');
      } catch (e) {
        notes.push((e as Error).message + ' Basış ve kalkışları elle işaretle.');
      }
    else notes.push('Kare hızı 50 fps altında. Basış ve kalkışları elle işaretle, yalnız açılar ölçülür.');
    const dir = SprintGeometry.direction(frames, w);
    if (!dir) notes.push('Koşu yönü belirlenemedi. Gövde ve tibia eğimi için yönü seç.');
    return {
      analysis: {
        clip, fps, w, h, key, dir, still, events,
        frames: SprintDetection.smooth(frames, size, fps, arms).map((f: Frame) => (f.p.length ? settle(f) : undefined)),
        flips: [], fixes: [], tape: null, algo: SprintDetection.version, auto: events,
      } as Analysis,
      people,
      notes,
    };
  }

  // The same video with the calculation of today. What the coach put in place, moved or took away stays so:
  // near such a moment nothing automatic comes back.
  function renew(raw: Raw, a: Analysis) {
    const hips = (f?: Frame) => (f && SprintGeometry.valid(f.p[23]) ? f.p[23] : null);
    // The same runner as before, when there are several in the picture.
    const apart = ({ analysis: b }: ReturnType<typeof start>) => {
      const away = a.frames.flatMap((f, i) => {
        const [p, q] = [hips(f), hips(b.frames[i])];
        return p && q ? [Math.hypot(p[0] - q[0], p[1] - q[1])] : [];
      });
      return away.length ? middle(away) : Infinity;
    };
    const from = { ...raw, views: undefined, still: a.still };
    let best = start(from, a.clip, a.fps);
    for (let n = 1; n < best.people; n++) {
      const next = start(from, a.clip, a.fps, n);
      if (apart(next) < apart(best)) best = next;
    }
    const b = best.analysis,
      kept = a.events.filter((e) => e.score != null),
      own = a.events.filter((e) => e.score == null),
      gone = (a.auto || []).filter((x) => !kept.some((e) => e.on === x.on && e.i === x.i)),
      near = 0.05 * a.fps;
    // All automatic ones deleted means that the coach marks the run alone.
    const found = gone.length && !kept.length ? [] : b.events
      .filter((e) => ![...own, ...gone].some((x) => x.on === e.on && Math.abs(x.i - e.i) <= near))
      .map((e) => (SprintGeometry.flipped(e.i, a.flips) ? { ...e, foot: 1 - e.foot } : e));
    return {
      analysis: {
        ...b, dir: a.dir ?? b.dir, flips: a.flips, fixes: a.fixes, tape: a.tape,
        events: [...found, ...own].sort((x, y) => x.i - y.i),
      } as Analysis,
      notes: a.auto ? best.notes : [...best.notes, 'Eski kayıtta silinen işaretler bilinmiyor, geri gelmiş olabilir. Adımları kontrol et.'],
    };
  }

  // Legs of the wrong side from one frame on. The marked contacts follow their legs.
  function flip<A extends Pick<Analysis, 'flips' | 'events'>>(a: A, i: number): A {
    const flips = a.flips.includes(i) ? a.flips.filter((n) => n !== i) : [...a.flips, i].sort((x, y) => x - y);
    return { ...a, flips, events: a.events.map((e) => (e.i >= i ? { ...e, foot: 1 - e.foot } : e)) };
  }

  // Puts or moves one event. `mate` is the other moment of the same step, the two have to stay together.
  function place(events: Event[], e: { i: number; foot: number; on: boolean }, old: Event | null = null, mate?: Event | null): Event[] {
    const rest = events.filter((x) => x !== old);
    if (rest.some((x) => x.i === e.i && x.foot === e.foot)) throw Error('Bu karede aynı ayağın başka bir işareti var.');
    const row = old && contacts(events).find((r) => r.on === old || r.off === old),
      other = mate === undefined ? row && (old === row.on ? row.off : row.on) : mate,
      made = { ...e, score: null };
    const next = [...rest, made].sort((a, b) => a.i - b.i);
    if (other && !contacts(next).some((r) => (e.on ? r.on === made && r.off === other : r.off === made && r.on === other)))
      throw Error(e.on
        ? 'Basış, aynı adımın kalkışından önce gelmeli. Arada başka bir işaret varsa önce onu sil.'
        : 'Kalkış, aynı basıştan sonra ve sonraki basıştan önce gelmeli.');
    return next;
  }

  // The other foot for a whole step.
  function turn(events: Event[], row: Row): Event[] {
    const own = [row.on, row.off];
    if (events.some((x) => !own.includes(x) && x.foot !== row.foot && own.some((e) => e?.i === x.i)))
      throw Error('Bu karede diğer ayağın başka bir işareti var.');
    return events.map((x) => (own.includes(x) ? { ...x, foot: 1 - x.foot, score: null } : x));
  }

  // The rate the file seems to have been filmed at when the steps come impossibly slow or fast, as in slow motion.
  function rate(a: Analysis) {
    const steps = contacts(a.events).filter((r) => r.on);
    if (steps.length < 3) return null;
    const hz = (a.fps * (steps.length - 1)) / (a.clip.clock[steps[steps.length - 1].on!.i] - a.clip.clock[steps[0].on!.i]);
    if (SprintTiming.human(hz)) return null;
    const off = (r: number) => Math.abs(Math.log((hz * r) / a.fps / 4.2));
    const [best] = SprintTiming.rates(a.clip).sort((x, y) => off(x) - off(y));
    return best && best !== a.fps && SprintTiming.human((hz * best) / a.fps) ? best : null;
  }

  /* ── Record ──
     test.sprintVideo = { v: 1, list: [{ id, name, date, … }] }. Every analysis has its own id, so two
     devices can add one on the same day. Joints are packed: 2 bytes frame, 1 byte flags, 4 bytes a joint. */
  const size = 3 + 4 * joints.length;
  function pack(a: Analysis, most = 600) {
    const seen = a.frames.map((f, i) => (f ? i : -1)).filter((i) => i >= 0);
    const must = new Set(measure({ ...a, tape: null }).steps.flatMap((s) => s.frames).concat(a.events.map((e) => e.i)));
    const stride = Math.max(1, Math.ceil(seen.length / most));
    const keep = seen.filter((i) => i % stride === 0 || must.has(i));
    const bytes = new Uint8Array(keep.length * size),
      view = new DataView(bytes.buffer);
    keep.forEach((i, n) => {
      const f = a.frames[i]!,
        at = n * size;
      view.setUint16(at, i);
      view.setUint8(at + 2, (f.multi ? 1 : 0) | (f.swap ? 2 : 0) | (f.overlap ? 4 : 0));
      joints.forEach((k, j) => {
        const [x, y, v] = f.p[k] || [0, 0, 0];
        view.setUint32(at + 3 + 4 * j, ((4 * x) * 2 ** 19 + (4 * y) * 2 ** 6 + Math.round(63 * v)) >>> 0);
      });
    });
    let text = '';
    for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
    return btoa(text);
  }
  function unpack(data: string, count: number) {
    const text = atob(data),
      view = new DataView(Uint8Array.from(text, (c) => c.charCodeAt(0)).buffer);
    const frames: (Frame | undefined)[] = Array(count).fill(undefined);
    for (let at = 0; at + size <= text.length; at += size) {
      const flags = view.getUint8(at + 2),
        p: P[] = Array(33).fill(null).map(() => [0, 0, 0]);
      joints.forEach((k, j) => {
        const code = view.getUint32(at + 3 + 4 * j);
        p[k] = [Math.floor(code / 2 ** 19) / 4, (Math.floor(code / 64) % 8192) / 4, (code % 64) / 63];
      });
      frames[view.getUint16(at)] = { p, multi: !!(flags & 1), swap: !!(flags & 2), overlap: !!(flags & 4) };
    }
    return frames;
  }

  const flat = (events: Event[]) => events.flatMap((e) => [e.i, e.foot, e.on ? 1 : 0, e.score ?? -1]);
  const unflat = (list: number[]): Event[] => groups(list, 4).map(([i, foot, on, s]) => ({ i, foot, on: !!on, score: s < 0 ? null : s }));
  type Meta = { id: string; name: string; date: string; phase: string };
  function record(meta: Meta, a: Analysis, updated: number, most = 600) {
    const { clip } = a;
    // Only the last position of a joint on a frame counts.
    const fixes = a.fixes.filter((x, n) => !a.fixes.some((y, m) => m > n && y.i === x.i && y.k === x.k));
    return {
      id: meta.id, v: 1, name: meta.name, date: meta.date, phase: meta.phase, updated,
      fps: a.fps, fileFps: clip.fileFps, count: clip.count, w: a.w, h: a.h, dir: a.dir, still: a.still,
      // Flat: frame before the hole, frames missing in it.
      gaps: clip.gaps.flatMap((g) => [g, +(clip.clock[g + 1] - clip.clock[g] - 1).toFixed(4)]),
      clip: a.key, algo: a.algo,
      events: flat(a.events),
      ...(a.auto && { auto: flat(a.auto) }),
      flips: a.flips,
      fixes: fixes.flatMap(({ i, k, x, y }) => [i, k, x, y]),
      tape: a.tape && a.tape.points.length === 6 ? { points: a.tape.points, at: a.tape.at } : null,
      poses: pack(a, most),
    };
  }
  // `auto` and `algo` are missing in records from before they were kept.
  type Saved = Omit<ReturnType<typeof record>, 'algo' | 'auto'> & { algo?: number; auto?: number[] };
  const groups = (list: number[] = [], n: number) =>
    Array.from({ length: Math.floor(list.length / n) }, (_, i) => list.slice(n * i, n * i + n));
  function open(r: Saved): Analysis {
    const holes = new Map(groups(r.gaps, 2) as [number, number][]),
      clock = [0];
    for (let i = 1; i < r.count; i++) clock.push(clock[i - 1] + 1 + (holes.get(i - 1) || 0));
    return {
      clip: { fileFps: r.fileFps, gaps: [...holes.keys()], count: r.count, clock, known: true, rate: r.fps },
      fps: r.fps, w: r.w, h: r.h, key: r.clip || [], dir: r.dir ?? null, still: r.still !== false,
      frames: unpack(r.poses || '', r.count),
      algo: r.algo ?? 1, auto: r.auto ? unflat(r.auto) : null,
      events: unflat(r.events),
      flips: (r.flips || []).slice(),
      fixes: groups(r.fixes, 4).map(([i, k, x, y]) => ({ i, k, x, y })),
      tape: r.tape ? { points: r.tape.points.slice(), at: r.tape.at.slice() } : null,
    };
  }

  type Accel = { v: number; trials: Record<string, unknown> };
  type Day = { date: string; sprintVideo?: { v: number; list: Saved[] }; sprintAccel?: Accel; [k: string]: unknown };
  const held = (t: Day) => t.sprintVideo?.list || [];
  // A day that was only made to hold the sprint goes when its last analysis goes.
  function bare(t: Day, blank: Day) {
    const own = ['id', 'date', 'year', 'period'];
    return (
      Array.isArray(t.battery) && !t.battery.length &&
      Object.keys(t).every((k) => own.includes(k) || JSON.stringify(t[k]) === JSON.stringify(blank[k]))
    );
  }
  function remove(tests: Day[] = [], id: string, blank: Day) {
    return tests.flatMap((t) => {
      if (!held(t).some((r) => r.id === id)) return [t];
      const { sprintVideo, ...rest } = t,
        list = sprintVideo!.list.filter((r) => r.id !== id);
      return list.length ? [{ ...t, sprintVideo: { ...sprintVideo!, list } }] : bare(rest as Day, blank) ? [] : [rest as Day];
    });
  }
  // The four-step trials of earlier versions are in the same list and can go the same way.
  function removeTrial(tests: Day[] = [], date: string, trial: string, blank: Day) {
    return tests.flatMap((t) => {
      if (t.date !== date || !t.sprintAccel?.trials?.[trial]) return [t];
      const { sprintAccel, ...rest } = t,
        trials = Object.fromEntries(Object.entries(sprintAccel!.trials).filter(([n]) => n !== trial));
      return Object.keys(trials).length ? [{ ...t, sprintAccel: { ...sprintAccel!, trials } }] : bare(rest as Day, blank) ? [] : [rest as Day];
    });
  }
  function save(tests: Day[] = [], blank: Day, r: Saved) {
    const same = tests.find((t) => t.date === r.date && held(t).some((x) => x.id === r.id));
    if (same)
      return tests.map((t) =>
        t === same ? { ...t, sprintVideo: { v: 1, list: held(t).map((x) => (x.id === r.id ? r : x)) } } : t,
      );
    const rest = remove(tests, r.id, blank),
      day = rest.find((t) => t.date === r.date && t.sprintVideo) || rest.find((t) => t.date === r.date);
    return day
      ? rest.map((t) => (t === day ? { ...t, sprintVideo: { v: 1, list: [...held(t), r] } } : t))
      : [...rest, { ...blank, date: r.date, sprintVideo: { v: 1, list: [r] } }];
  }
  // One test is one synced document with a size limit. What is already in the day decides how many
  // joint frames of a long video are kept, the marked ones always are. `rest` is the record without the others.
  function room(tests: Day[] = [], date: string, id: string, rest?: Saved) {
    const used = Math.max(0, ...tests.filter((t) => t.date === date).map((t) =>
      JSON.stringify({ ...t, sprintVideo: { list: held(t).filter((r) => r.id !== id) } }).length));
    const frames = Math.floor((760000 - used - (rest ? JSON.stringify(rest).length : 0)) / ((size * 4) / 3));
    if (frames < 60) throw Error('Bu tarihe daha fazla analiz sığmıyor. Başka bir tarih seç veya eski bir analizi sil.');
    return Math.min(600, frames);
  }

  // Everything that can be opened from the first screen, newest first.
  function list(tests: Day[] = []) {
    return tests
      .flatMap((t) => [
        ...held(t).map((r) => ({ id: r.id, name: r.name, date: t.date, at: r.updated || 0, record: r, trial: '' })),
        ...(t.sprintAccel?.v === 1
          ? Object.keys(t.sprintAccel.trials || {}).map((n) => ({
              id: 'accel-' + t.date + '-' + n, name: 'İlk dört adım · ' + n + '. deneme', date: t.date, at: -Number(n), record: null, trial: n,
            }))
          : []),
      ])
      .sort((a, b) => b.date.localeCompare(a.date) || b.at - a.at);
  }

  return {
    start, renew, body, doubts, angles, contacts, measure, flip, place, turn, rate,
    record, open, save, remove, removeTrial, room, list, joints, angleKeys, sure, fast,
  };
})();
