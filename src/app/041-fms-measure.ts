// FMS pictures and the manual measurements on them. Kept apart from the official scores: nothing here
// reads or writes a score. The picture is never changed, the lines are a layer of their own.
//   fms.shots    [{ id, move, view, side, pos, src, sm, w, h, cal: { pts, cm } | null }]
//   fms.measures [{ id, shot, tool, region, name, side, pts, value, unit, note, hidden }]
// Points are fractions of the picture (0–1, x then y), so screen size and zoom cannot change a value.
// Every function returns a new `fms`, the record is only replaced by the caller.
const FmsMeasure = (() => {
  type Cal = { pts: number[]; cm: number | null } | null;
  type Shot = {
    id: string; move: string; view: string; side: string; pos: string; src: string; sm?: string;
    w: number; h: number; cal?: Cal; old?: string; lite?: boolean;
  };
  type Mark = {
    id: string; shot: string; tool: string; region: string; name: string; side: string; pts: number[];
    value?: number | null; unit?: string; note?: string; hidden?: boolean;
  };
  type Fms = { shots?: Shot[]; measures?: Mark[]; photos?: Record<string, Record<string, string | null>> } & Record<string, unknown>;
  type Test = { id?: string; date: string; fms?: Fms };
  type Value = { v: number; unit: string } | null;

  const views = ['front', 'side', 'back'];
  // Points each tool needs and the unit it gives. The reference line and the landmark have no value.
  const tools: Record<string, { n: number; unit: string }> = {
    angle: { n: 3, unit: '°' },
    horizontal: { n: 2, unit: '°' },
    vertical: { n: 2, unit: '°' },
    lines: { n: 4, unit: '°' },
    ref: { n: 2, unit: '' },
    distance: { n: 2, unit: 'cm' },
    point: { n: 1, unit: '' },
  };
  const sloped = (tool: string) => tool === 'horizontal' || tool === 'vertical';
  const list = <T,>(x: T[] | undefined): T[] => (Array.isArray(x) ? x.filter(Boolean) : []);
  const deg = 180 / Math.PI;
  const round = (v: number) => Math.round(v * 10) / 10 || 0;

  // Fractions back to picture pixels. Without this a picture that is not square would bend every angle.
  const pixels = (pts: number[], s: { w: number; h: number }) =>
    Array.from({ length: pts.length / 2 }, (_, i) => [pts[i * 2] * s.w, pts[i * 2 + 1] * s.h]);
  const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const between = (a: number[], b: number[]) =>
    Math.atan2(Math.abs(a[0] * b[1] - a[1] * b[0]), a[0] * b[0] + a[1] * b[1]) * deg;

  // angle      inside angle at the second point, 0–180
  // horizontal slope of the line, positive when its right end in the picture is higher, up to ±90
  // vertical   lean of the line, positive when its upper end goes to the right of the picture, up to ±90
  // lines      smaller angle between the two lines, 0–90
  // distance   centimetres, only on a calibrated picture
  function value(m: Pick<Mark, 'tool' | 'pts'>, s: Shot | undefined): Value {
    const t = tools[m.tool];
    if (!t?.unit || !s || !(s.w > 0 && s.h > 0) || m.pts?.length !== t.n * 2 || !m.pts.every(Number.isFinite)) return null;
    const p = pixels(m.pts, s);
    if (m.tool === 'angle') {
      if (!apart(p[0], p[1]) || !apart(p[2], p[1])) return null;
      return { v: round(between([p[0][0] - p[1][0], p[0][1] - p[1][1]], [p[2][0] - p[1][0], p[2][1] - p[1][1]])), unit: t.unit };
    }
    if (!apart(p[0], p[1])) return null;
    if (m.tool === 'lines') {
      if (!apart(p[2], p[3])) return null;
      const d = between([p[1][0] - p[0][0], p[1][1] - p[0][1]], [p[3][0] - p[2][0], p[3][1] - p[2][1]]);
      return { v: round(Math.min(d, 180 - d)), unit: t.unit };
    }
    if (m.tool === 'distance') {
      const c = s.cal;
      if (!c?.cm || c.pts?.length !== 4) return null;
      const [a, b] = pixels(c.pts, s);
      return apart(a, b) ? { v: round((apart(p[0], p[1]) / apart(a, b)) * c.cm), unit: t.unit } : null;
    }
    const flat = m.tool === 'horizontal';
    // The order in which the two ends were marked does not matter.
    const [a, b] = flat ? (p[0][0] <= p[1][0] ? p : [p[1], p[0]]) : p[0][1] >= p[1][1] ? p : [p[1], p[0]];
    const across = b[0] - a[0], up = a[1] - b[1];
    return { v: round((flat ? Math.atan2(up, across) : Math.atan2(across, up)) * deg), unit: t.unit };
  }

  // Which way a slope goes: 'right' is the right end up (horizontal) or the upper end to the right (vertical).
  const way = (tool: string, v: number) => (!sloped(tool) || !v || Math.abs(v) === 90 ? '' : v > 0 ? 'right' : 'left');

  // Photos saved before this layer existed (`photos[move].front|side`) are shown as pictures of the movement.
  // They move into `shots` the first time something on them is changed.
  function shots(f: Fms | undefined, move?: string): Shot[] {
    const moves = move ? [move] : Object.keys(f?.photos || {});
    const old = moves.flatMap((m) =>
      ['front', 'side'].flatMap((k) => {
        const src = f?.photos?.[m]?.[k];
        return src ? [{ id: 'old_' + m + '_' + k, move: m, view: k, side: '', pos: 'end', src, sm: '', w: 0, h: 0, cal: null, old: k }] : [];
      }),
    );
    const own = list(f?.shots).filter((s) => s.id && s.src && (!move || s.move === move));
    return [...own, ...old.filter((o) => !own.some((s) => s.id === o.id))].sort(
      (a, b) => views.indexOf(a.view) - views.indexOf(b.view) || a.side.localeCompare(b.side),
    );
  }
  // One picture per view for the printed reports, the light copy where there is one.
  function photos(f: Fms | undefined, move: string): Record<string, string> {
    const out: Record<string, string> = {};
    shots(f, move).forEach((s) => (out[s.view] ||= s.sm || s.src));
    return out;
  }
  const marks = (f: Fms | undefined, shot?: string) => list(f?.measures).filter((m) => m.id && tools[m.tool] && (!shot || m.shot === shot));
  const find = (f: Fms | undefined, id: string) => shots(f).find((s) => s.id === id);
  const upsert = <T extends { id: string }>(all: T[], x: T) => (all.some((y) => y.id === x.id) ? all.map((y) => (y.id === x.id ? x : y)) : [...all, x]);

  // The value is stored with its points for other readers of the record. Screens work it out again.
  const filled = (m: Mark, s: Shot | undefined): Mark => {
    const v = value(m, s);
    return { ...m, value: v ? v.v : null, unit: tools[m.tool].unit };
  };
  const addShot = (f: Fms | undefined, s: Shot): Fms => ({ ...f, shots: upsert(list(f?.shots), s) });
  function setShot(f: Fms | undefined, id: string, patch: Partial<Shot>): Fms {
    const found = find(f, id);
    if (!found) return f || {};
    const { old, ...rest } = found;
    const s = { ...rest, ...patch };
    const next: Fms = { ...f, shots: upsert(list(f?.shots), s) };
    if (old) next.photos = { ...f?.photos, [s.move]: { ...f?.photos?.[s.move], [old]: null } };
    if (f?.measures) next.measures = list(f.measures).map((m) => (m.shot === id && tools[m.tool] ? filled(m, s) : m));
    return next;
  }
  // A picture takes its measurements with it.
  function dropShot(f: Fms | undefined, id: string): Fms {
    const s = find(f, id);
    if (!s) return f || {};
    const next: Fms = { ...f };
    if (f?.shots) next.shots = list(f.shots).filter((x) => x.id !== id);
    if (f?.measures) next.measures = list(f.measures).filter((m) => m.shot !== id);
    if (s.old) next.photos = { ...f?.photos, [s.move]: { ...f?.photos?.[s.move], [s.old]: null } };
    return next;
  }
  // The test screen keeps one plain photo per view. It replaces the picture `photos` shows for that view.
  const shownIn = (f: Fms | undefined, move: string, view: string) => shots(f, move).find((s) => s.view === view);
  const photoMarks = (f: Fms | undefined, move: string, view: string) => {
    const s = shownIn(f, move, view);
    return s ? marks(f, s.id).length : 0;
  };
  function setPhoto(f: Fms | undefined, move: string, view: string, src: string | null): Fms {
    const s = shownIn(f, move, view);
    const rest = s ? dropShot(f, s.id) : f || {};
    return { ...rest, photos: { ...rest.photos, [move]: { ...rest.photos?.[move], [view]: src } } };
  }
  const putMark = (f: Fms | undefined, m: Mark): Fms => ({ ...f, measures: upsert(list(f?.measures), filled(m, find(f, m.shot))) });
  const dropMark = (f: Fms | undefined, id: string): Fms => ({ ...f, measures: list(f?.measures).filter((m) => m.id !== id) });

  // Two readings are the same measurement only when everything about them agrees: movement, view, position,
  // side of the picture, region, tool, name and side. Without a region it is not known what was measured.
  const key = (m: Mark, s: Shot, mirror = false) => {
    const side = (x: string) => (mirror ? ({ right: 'left', left: 'right' } as Record<string, string>)[x] || x : x) || '';
    return [s.move, s.view, s.pos || 'end', side(s.side), m.region, m.tool, (m.name || '').trim().toLocaleLowerCase('tr'), side(m.side)].join('|');
  };
  type Read = { m: Mark; s: Shot; v: number; unit: string; key: string };
  function readings(t: Test, keep: (t: Test, move: string) => boolean): Read[] {
    const by = new Map<string, Read>();
    marks(t.fms).forEach((m) => {
      const s = find(t.fms, m.shot), v = value(m, s);
      if (s && v && m.region && keep(t, s.move)) by.set(key(m, s), { m, s, v: v.v, unit: v.unit, key: key(m, s) });
    });
    return [...by.values()];
  }
  // Change since the previous reading. A slope that now goes the other way has crossed zero, so its two
  // sizes add up, `turned` says so. Whether a change is good or bad is not decided here.
  function change(tool: string, before: number, now: number) {
    const turned = sloped(tool) && before * now < 0;
    return { v: round(turned || !sloped(tool) ? now - before : Math.abs(now) - Math.abs(before)), turned };
  }
  // Every labelled value of one test beside the latest earlier one of the same measurement.
  function compare(tests: Test[], current: Test, keep: (t: Test, move: string) => boolean = () => true) {
    const earlier = list(tests)
      .filter((t) => t.fms && t.date && t !== current && t.id !== current.id && t.date < current.date)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((t) => ({ date: t.date, all: readings(t, keep) }));
    const now = readings(current, keep);
    return now.map((r) => {
      const found = earlier.map((t) => ({ date: t.date, r: t.all.find((x) => x.key === r.key) })).find((x) => x.r);
      const both = ['right', 'left'].includes(r.m.side) || ['right', 'left'].includes(r.s.side);
      const other = both && now.find((x) => x.key === key(r.m, r.s, true));
      const right = (r.m.side || r.s.side) === 'right';
      // Slopes lean in mirrored directions on the two sides, so their sizes are compared.
      const size = (x: number) => (sloped(r.m.tool) ? Math.abs(x) : x);
      return {
        key: r.key, move: r.s.move, mark: r.m, shot: r.s, unit: r.unit, v: r.v,
        prev: found ? { date: found.date, v: found.r!.v } : null,
        change: found ? change(r.m.tool, found.r!.v, r.v) : null,
        gap: other ? round(right ? size(r.v) - size(other.v) : size(other.v) - size(r.v)) : null,
      };
    });
  }
  return { views, tools, value, way, sloped, shots, photos, marks, find, addShot, setShot, dropShot, photoMarks, setPhoto, putMark, dropMark, compare, change };
})();
