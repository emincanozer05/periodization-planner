// All comparisons are per athlete and test day. The UI supplies only the
// selected team's roster and the existing wellness interpretation.
const SprintInsights = (() => {
  type Value = number | null;
  type Values = Record<string, Value>;
  type Trial = {
    fps: number;
    foot: number;
    gates?: { m: number; s: Value }[];
    // Before the distance was the coach's choice: 0–5 m and 0–10 m.
    t5?: Value;
    t10?: Value;
    marks: Value[];
    mean: Values;
    steps: Values[];
    geometry?: { mean: Values; steps: Values[]; scores: Value[]; flips: number[]; fixes?: number[] };
    auto?: { marks: Value[]; scores: Value[]; foot: Value };
    algo?: number;
  };
  type Side = { right?: unknown; left?: unknown };
  type Day = {
    date: string;
    sprintAccel?: { v: number; trials: Record<string, Trial> };
    ankleDF?: Side;
    ohs?: { score?: unknown };
    aslr?: Side;
    fms?: { aslr?: Side; deepSquat?: unknown };
  };
  type Athlete = { id: string; ageCategory?: string; tests?: Day[] };
  type Health = { pain: boolean; ready: Value };
  // Photocell rows are keyed by distance: t10 is 0–10 m.
  const gate = (k: string) => /^t\d/.test(k);
  const primary = ['contact', 'hz', 'ratio', 'trunk', 'shin', 'landing', 'extension'];
  const extra = ['flight', 'length', 'trunkTO', 'knee', 'kneeTO', 'spread'];
  // In the order they are shown.
  const angles = ['trunk', 'trunkTO', 'shin', 'knee', 'kneeTO', 'extension', 'spread'];
  const targets = ['trunk', 'shin', 'landing', 'extension'];
  const high = ['hz', 'ratio'];
  const low = ['contact', 'flight'];
  const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  const number = (x: unknown): Value => {
    if (finite(x)) return x;
    if (typeof x !== 'string' || !/^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(x.trim())) return null;
    const n = Number(x.trim().replace(',', '.'));
    return finite(n) ? n : null;
  };
  const times = (r: Trial) =>
    r.gates ||
    [
      { m: 5, s: r.t5 ?? null },
      { m: 10, s: r.t10 ?? null },
    ].filter((g) => g.s !== null);
  // Version of the calculation behind a trial, none when the frames were only marked by hand.
  const version = (r: Trial): Value => (r.geometry || r.auto ? (r.algo ?? 1) : null);
  const versions = (rs: Trial[]) => [...new Set(rs.map(version).filter(finite))].sort((a, b) => a - b);
  const avg = (xs: Value[]) => {
    const ns = xs.filter(finite);
    return ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : null;
  };
  const sd = (ns: number[], mean: Value) =>
    ns.length === 3 && mean != null ? Math.sqrt(ns.reduce((sum, v) => sum + (v - mean) ** 2, 0) / 2) : null;
  const runs = (day?: Day): Trial[] => Object.values(day?.sprintAccel?.trials || {});
  const days = (ath: Athlete, date: string) =>
    (ath.tests || [])
      .filter((t) => t.date <= date && t.sprintAccel?.v === 1 && runs(t).length)
      .sort((a, b) => b.date.localeCompare(a.date));
  const group = (a: Athlete) =>
    a.ageCategory === 'Senior' ? 1 : /^U\d+$/.test(a.ageCategory || '') ? 0 : null;
  function value(r: Trial, k: string) {
    if (gate(k)) return times(r).find((g) => 't' + g.m === k)?.s ?? null;
    if (r.fps < 120 && !angles.includes(k)) return null;
    return r.mean[k] ?? r.geometry?.mean[k] ?? null;
  }
  function stats(list: Trial[], k: string) {
    const values = list.map((r) => value(r, k)).filter(finite);
    const mean = avg(values);
    return { mean, sd: sd(values, mean), n: values.length };
  }
  // One frame in the units of the reported metric. For frequency take
  // the larger of the two one-frame changes around its measured period.
  function resolution(k: string, rate: number, hz: number) {
    if (k === 'hz') return hz < rate ? (hz * hz) / (rate - hz) : Infinity;
    if (gate(k)) return 1 / rate;
    if (low.includes(k)) return 1000 / rate;
    return 0;
  }
  function confidence(list: Trial[], k: string) {
    if (gate(k)) return 'Fotosel';
    const scores: number[] = [];
    let manual = false;
    for (const r of list) {
      if (!finite(value(r, k))) continue;
      if (r.fps < 120) return 'Düşük';
      const time = ['contact', 'flight', 'hz'].includes(k);
      if (!r.auto || r.auto.foot !== r.foot || r.geometry?.flips?.length) manual = true;
      // Frames with a joint the coach moved. Stored flat, the frame is every fourth number.
      const moved = (r.geometry?.fixes || []).filter((_, n) => n % 4 === 0);
      const phases =
        k === 'contact'
          ? [0, 1]
          : k === 'flight'
            ? [1, 2]
            : ['hz', 'length', 'ratio'].includes(k)
              ? [0, 2]
              : ['extension', 'trunkTO', 'kneeTO', 'spread'].includes(k)
                ? [1]
                : [0];
      for (let i = 0; i < 4; i++) {
        if (!finite(r.steps[i]?.[k] ?? r.geometry?.steps[i]?.[k])) continue;
        for (const phase of phases) {
          const j = i * 2 + phase;
          if (!r.auto || r.marks[j] !== r.auto.marks[j]) manual = true;
          else if (finite(r.auto.scores[j])) scores.push(r.auto.scores[j] as number);
          if (!time && moved.includes(r.marks[j]!)) manual = true;
          const q = r.geometry?.scores[j];
          if (!time && finite(q)) scores.push(q);
        }
      }
    }
    return scores.some((s) => s < 70)
      ? 'Düşük'
      : manual
        ? 'Elle'
        : scores.length
          ? Math.min(...scores) + '/100'
          : '—';
  }
  function rank(v: number, peers: number[], up: boolean) {
    if (peers.length < 8) return null;
    // Ties on the cut are not split arbitrarily. A wholly tied group
    // therefore has no bottom-third priority.
    const better = peers.filter((n) => (up ? n > v : n < v)).length;
    return better >= Math.ceil((2 * peers.length) / 3);
  }
  function sides(list: Trial[], k: string, config: Values) {
    if (list.length !== 3 || list.some((r) => !finite(value(r, k)))) return null;
    const degree = angles.includes(k);
    const threshold = degree ? config.asymDeg : config.asymPct;
    const delta = (r: number, l: number) =>
      degree
        ? r - l
        : Math.max(Math.abs(l), Math.abs(r)) === 0
          ? 0
          : (100 * (r - l)) / Math.max(Math.abs(l), Math.abs(r));
    const pairs = list.map((run) => {
      const side = (n: number) =>
        avg(
          run.steps.map((s, i) =>
            (i + run.foot) % 2 === n ? (s[k] ?? run.geometry?.steps[i]?.[k] ?? null) : null,
          ),
        );
      const right = side(1),
        left = side(0);
      return { right, left, d: finite(right) && finite(left) ? delta(right, left) : null };
    });
    const diffs = pairs.map((p) => p.d).filter(finite);
    if (diffs.length !== 3) return null;
    const r = avg(pairs.map((p) => p.right))!,
      l = avg(pairs.map((p) => p.left))!;
    const consistent =
      finite(threshold) &&
      threshold > 0 &&
      [1, -1].some((sign) => diffs.filter((v) => v * sign >= threshold).length >= 2);
    return { right: r, left: l, diff: delta(r, l), degree, consistent };
  }
  function screens(ath: Athlete, date: string) {
    const tests = (ath.tests || [])
      .filter((t) => t.date <= date)
      .sort((a, b) => b.date.localeCompare(a.date));
    const latest = (get: (t: Day) => Value) => {
      for (const t of tests) {
        const n = get(t);
        if (finite(n)) return n;
      }
      return null;
    };
    const weaker = (s?: Side) => {
      const ns = [number(s?.right), number(s?.left)].filter(finite);
      return ns.length ? Math.min(...ns) : null;
    };
    return {
      df: latest((t) => weaker(t.ankleDF)),
      ohs: latest((t) => number(t.ohs?.score) ?? number(t.fms?.deepSquat)),
      aslr: latest((t) => weaker(t.aslr) ?? weaker(t.fms?.aslr)),
    };
  }
  function evaluate(ath: Athlete, roster: Athlete[], date: string, config: Values, health: Health) {
    const [today, previous] = days(ath, date);
    const list = runs(today),
      before = runs(previous);
    const category = group(ath);
    const peers = Array.from(new Map([...roster, ath].map((a) => [a.id, a])).values())
      .filter((a) => category != null && group(a) === category)
      .map((a) => runs(days(a, date)[0]));
    const dfLimit = config.df ?? 35;
    const screen = screens(ath, date);
    // Frames found by the model and frames marked by hand can differ by a constant few, which looks like progress.
    const method = (rs: Trial[]) => {
      const auto = rs.filter((r) => r.auto).length;
      return !auto ? 'elle' : auto === rs.length ? 'otomatik' : 'karışık';
    };
    const methods = before.length && method(list) !== method(before) ? [method(list), method(before)] : null;
    const made = [versions(list), versions(before)];
    const rate = Math.min(...[...list, ...before].map((r) => r.fps));
    function row(k: string) {
      const now = stats(list, k),
        old = stats(before, k);
      const x = now.mean,
        y = old.mean;
      const higher = high.includes(k),
        direct = higher || gate(k) || low.includes(k);
      const delta = finite(x) && finite(y) ? x - y : null;
      const noise =
        finite(now.sd) && finite(old.sd)
          ? Math.max(now.sd, old.sd, resolution(k, rate, Math.max(x ?? 0, y ?? 0)))
          : null;
      const changed = finite(delta) && finite(noise) ? Math.abs(delta) > noise + 1e-10 : null;
      const trend =
        changed == null
          ? ''
          : !changed
            ? 'Değişmedi'
            : !direct
              ? 'Değişti'
              : (higher ? delta! > 0 : delta! < 0)
                ? 'Gelişti'
                : 'Geriledi';
      const values = peers.map((rs) => stats(rs, k).mean).filter(finite);
      const priority = finite(x) && direct ? rank(x, values, higher) : null;
      const a = config[k + 'Min'],
        b = config[k + 'Max'];
      const zone =
        targets.includes(k) && finite(x) && finite(a) && finite(b) && a <= b
          ? x < a
            ? -1
            : x > b
              ? 1
              : 0
          : null;
      let state = '—',
        color = 'grey';
      if (zone != null) {
        state = zone === 0 ? 'Hedefte' : zone < 0 ? 'Hedef altı' : 'Hedef üstü';
        color = zone === 0 ? 'green' : 'red';
      } else if (direct && finite(x)) {
        if (priority) {
          state = 'Öncelik';
          color = 'red';
        } else if (trend) {
          state = trend;
          color = trend === 'Gelişti' ? 'green' : trend === 'Geriledi' ? 'red' : 'yellow';
        } else if (priority === false) {
          state = 'Takım içi';
          color = 'green';
        }
      }
      return {
        k,
        x,
        y,
        n: now.n,
        delta,
        noise,
        trend,
        priority,
        peers: values.length,
        zone,
        state,
        color,
        confidence: x == null ? '—' : confidence(list, k),
        side: gate(k) ? null : sides(list, k, config),
      };
    }
    const gates = [...new Set(list.flatMap((r) => times(r).map((g) => g.m)))].sort((a, b) => a - b).map((m) => 't' + m);
    const rows = Object.fromEntries([...gates, ...primary, ...extra].map((k) => [k, row(k)]));
    const checks: { title: string; why: string; work: string; alternative?: string; metric?: string }[] = [];
    const add = (title: string, why: string, work: string, alternative?: string, metric?: string) => {
      checks.push({
        title,
        why,
        work: health.pain ? 'Önce değerlendir' : work,
        alternative: health.pain ? undefined : alternative,
        metric,
      });
    };
    const contact = rows.contact,
      ratio = rows.ratio,
      hz = rows.hz;
    const long = finite(config.contactMax)
      ? finite(contact.x) && contact.x > config.contactMax
      : contact.priority;
    const short = finite(config.ratioMin) ? finite(ratio.x) && ratio.x < config.ratioMin : ratio.priority;
    const normal = finite(config.hzMin) ? finite(hz.x) && hz.x >= config.hzMin : hz.priority === false;
    if (long && screen.df != null && screen.df < dfLimit)
      add(
        'Temas uzun, dorsifleksiyon kısıtlı',
        'Ayak bileği katkısını kontrol et.',
        'Ayak bileği mobilitesi · İzometrik baldır',
        'Pogo',
      );
    if (rows.landing.zone === 1 && rows.landing.x! > 0)
      add('Ayak kalçanın önünde', 'Olası frenlemeyi kontrol et.', 'Duvar drili · Hafif kızak yürüyüşü');
    const early = avg(list.map((r) => avg((r.geometry?.steps || []).slice(0, 2).map((s) => s.trunk))));
    if (rows.trunk.zone != null && finite(early) && early < config.trunkMin!)
      add(
        'Gövde erken dikleşiyor',
        'İlk iki basışta yatay itiş konumunu kontrol et.',
        'Duvar drili · Kızak itme',
      );
    if (rows.extension.zone === -1)
      add(
        'Kalkışta kalça ekstansiyonu eksik',
        'İtişin tamamlanıp tamamlanmadığını kontrol et.',
        'Hip thrust · Split squat',
        'Bounding',
      );
    if (short && normal)
      add('Adım kısa, frekans normal', 'Yatay kuvvet üretimini kontrol et.', 'Kızak · Durarak uzun atlama');
    const asym = [...primary, ...extra].find((k) => rows[k].side?.consistent);
    if (asym)
      add(
        'Tutarlı sağ-sol farkı',
        'Olası tek taraflı eksikliği kontrol et.',
        'Tek bacak testi · Tek bacak çalışması',
        undefined,
        asym,
      );
    return {
      rows,
      gates,
      checks: checks.slice(0, 2),
      asym,
      screen,
      health,
      count: list.length,
      previous: previous?.date,
      methods,
      // Two calculations can differ by more than the athlete did.
      versions: new Set(made.flat()).size > 1 ? made : null,
      otherVersions: made[0].length > 0 && versions(peers.flat()).some((v) => !made[0].includes(v)),
      category,
      dfLimit,
    };
  }
  return { evaluate, primary, extra, targets, angles, number, times, version };
})();
