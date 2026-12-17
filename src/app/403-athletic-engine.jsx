/* Operational sample policy, not scientific norms. */
const AP_SAMPLE = { min: 5, veryLimited: 10, limited: 20 };
function apRank(v, values, d, policy = AP_SAMPLE) {
  const a = values.filter(Number.isFinite),
    sign = apSign(d);
  if (!sign || !Number.isFinite(v) || a.length < policy.min) return null;
  return (100 * a.reduce((n, x) => n + (x === v ? 0.5 : (v - x) * sign > 0 ? 1 : 0), 0)) / a.length;
}
const apClass = (p) =>
  p == null
    ? '—'
    : p >= 90
      ? 'Çok yüksek'
      : p >= 75
        ? 'Yüksek'
        : p >= 25
          ? 'Orta'
          : p >= 10
            ? 'Düşük'
            : 'Çok düşük';
const apWarning = (n) =>
  n < AP_SAMPLE.min
    ? 'Yetersiz referans'
    : n < AP_SAMPLE.veryLimited
      ? 'Çok sınırlı referans'
      : n < AP_SAMPLE.limited
        ? 'Sınırlı referans'
        : 'Grup içi';
function apStats(values) {
  const a = values.filter(Number.isFinite).sort((x, y) => x - y),
    n = a.length;
  if (n < AP_SAMPLE.min) return null;
  const mean = a.reduce((x, y) => x + y, 0) / n;
  const q = (p) => {
    const i = (n - 1) * p,
      j = Math.floor(i);
    return a[j] + (a[Math.ceil(i)] - a[j]) * (i - j);
  };
  return {
    N: n,
    Ortalama: mean,
    'SS (örneklem)': Math.sqrt(a.reduce((s, x) => s + (x - mean) ** 2, 0) / (n - 1)),
    Min: a[0],
    P10: q(0.1),
    P25: q(0.25),
    'P50 (medyan)': q(0.5),
    P75: q(0.75),
    P90: q(0.9),
    Maks: a[n - 1],
  };
}
function apChange(v, b, d) {
  if (!Number.isFinite(v) || !Number.isFinite(b)) return null;
  if (!apSign(d)) return v - b;
  return b === 0 ? null : (100 * apSign(d) * (v - b)) / b;
}
function apReliability(delta, config, d) {
  const positive = (x) => (apNumber(x) > 0 ? +x : null);
  const sem = positive(config.sem),
    mdc = positive(config.mdc) ?? (sem ? 1.96 * Math.SQRT2 * sem : null),
    swc = positive(config.swc);
  const size = Number.isFinite(delta) ? Math.abs(delta) : null;
  const reliable = size == null || !mdc ? null : size > mdc ? Math.sign(delta) * (apSign(d) || 1) : 0;
  return { mdc, reliable, important: size != null && swc ? size >= swc : null };
}
function apProgress(v, g, d) {
  const start = apNumber(g.start),
    target = apNumber(g.target),
    upper = apNumber(g.upper);
  if (!Number.isFinite(v) || target == null) return {};
  if (g.mode === 'range' || g.mode === 'hold') {
    if (upper == null || upper < target) return {};
    return { inside: v >= target && v <= upper, left: Math.max(0, target - v, v - upper) };
  }
  if (start == null || apSign(d) * (target - start) <= 0) return {};
  const pct = (100 * (v - start)) / (target - start);
  return { pct, left: Math.max(0, (target - v) * apSign(d)) };
}
function apBaseline(s, f, best) {
  const past = s.slice(0, -1);
  switch (f.base) {
    case 'first':
      return past[0]?.v;
    case 'season':
      return f.season ? past.find((x) => x.date >= f.season)?.v : null;
    case 'day':
      return past.filter((x) => x.date === f.day).at(-1)?.v;
    case 'mean': {
      const a = past.filter((x) => x.date >= f.start && x.date <= f.until);
      return f.start && f.until && a.length ? a.reduce((n, x) => n + x.v, 0) / a.length : null;
    }
    case 'best':
      return past.length ? best : null;
    default:
      return past.at(-1)?.v;
  }
}
function apBuild(ath, teams, teamId, metrics, f) {
  const records = apRecords(ath, f.end);
  const peers = apPeers(teams, ath, teamId, f);
  if (f.group !== 'past') peers.push({ a: ath, teamId, records });
  return metrics.map((m) => {
    const cfg = ath.athletic?.settings?.[m.id] || {};
    const { good, bad } = apSeries(records, m),
      cur = good.at(-1),
      v = cur?.v;
    const stale = !!cur && cfg.days > 0 && apDays(cur.date, f.end) > +cfg.days;
    const invalid = !!bad.length && (!cur || bad.at(-1).date >= cur.date);
    // A legacy result remains visible even when the protocol cannot be verified.
    const s = good.filter((x) => x.key === cur.key && (x === cur || f.verified || x.protocol.every(Boolean)));
    const prev = s.at(-2)?.v,
      sign = apSign(m.direction);
    const best = s.length && sign ? s.reduce((b, x) => ((x.v - b) * sign > 0 ? x.v : b), v) : null;
    const base = apBaseline(s, f, best),
      change = apChange(v, base, m.direction);
    const sample =
      stale || invalid || !cur || f.from > f.to || (f.group === 'past' && (!f.from || !f.to || f.to >= f.end))
        ? []
        : apSample(peers, cur, m, f, cfg.days);
    const values = sample.map((x) => x.v),
      p = apRank(v, values, m.direction);
    const rel = apReliability(
      f.base === 'mean' ? null : v - base,
      (!cfg.unit || cfg.unit === m.u) &&
        cfg.protocol &&
        cur?.protocol[0] === cfg.protocol &&
        (!cfg.key || cur.key === cfg.key)
        ? cfg
        : {},
      m.direction
    );
    const status = invalid
      ? 'Geçersiz ölçüm'
      : !cur
        ? 'Veri yok'
        : stale
          ? 'Güncel değil'
          : !sign
            ? 'Betimleyici'
            : apWarning(values.length);
    return {
      ...m,
      cfg,
      cur,
      v,
      good,
      bad,
      s,
      prev,
      best,
      base,
      change,
      sample,
      p,
      old: apRank(prev, values, m.direction),
      rel,
      status,
      usable: !!cur && !stale && !invalid,
    };
  });
}

// Evidence is computed from the current view. No write, inference or training adjustment.
function apEvidence(caps, rows, goals, asOf) {
  const index = new Map(rows.map((r) => [r.id, r]));
  const missing = [],
    signals = [],
    pairs = [];
  for (const c of caps) {
    const r = c.r,
      other = c.metrics
        .slice(1)
        .map((id) => index.get(id))
        .filter((x) => x?.usable);
    if (!r?.usable || (r.p == null && apSign(r.direction)))
      missing.push({
        c,
        other,
        status: !r?.cur && other.length ? 'Dolaylı değerlendirildi' : r?.status || 'Veri yok',
      });
    if (!r?.usable || !apSign(r.direction)) continue;
    const why = [];
    if (r.p != null && r.p < 25) why.push('Düşük relatif performans');
    if (r.rel.reliable === -1) why.push('MDC üzerinde gerileme');
    const g = goals.find(
      (x) => x.metric === r.id && x.status === 'active' && x.begin <= r.cur.date && (!x.key || x.key === r.cur.key)
    );
    const progress = g && (!g.unit || g.unit === r.u) && apProgress(r.v, g, r.direction);
    if (progress?.pct < 0 || (progress?.left > 0 && g.end <= asOf)) why.push('Hedefi yeniden değerlendir');
    if (why.length)
      signals.push({ c, r, why: why.join(' · '), key: [c.id, r.cur.date, r.v, r.p, why.join()].join('|') });
  }
  const height = rows.find((x) => x.role === 'height'),
    contact = rows.find((x) => x.role === 'contact');
  for (const [a, b] of [
    [height?.id, contact?.id],
    ['cmj', 'sj'],
    ['cmj', 'dj'],
    ['cmj', 'hj'],
    ['acc10', 'tTest'],
    ['lcjR', 'lcjL'],
    ['f505R', 'f505L'],
    ['sq', 'sqRel'],
    ['bp', 'bpRel'],
    ['tbdl', 'tbdlRel'],
    ['sq', 'cmj'],
    ['tbdl', 'cmj'],
  ]) {
    const x = index.get(a),
      y = index.get(b);
    if (x?.usable && y?.usable && x.cur.date === y.cur.date && x.cur.t === y.cur.t) {
      const gap = x.p != null && y.p != null ? x.p - y.p : null;
      pairs.push({ x, y, gap });
      if (gap != null)
        for (const [low, high] of [
          [x, y],
          [y, x],
        ]) {
          const signal = signals.find((s) => s.r === low);
          if (signal && low.p < 25 && high.p >= 75)
            signal.why += ' · Aynı gün ' + high.tr + ' P' + Number(high.p.toFixed(1));
        }
    }
  }
  return { missing, signals, pairs };
}

/* Existing planner qualities remain canonical for overlapping ids. Additional capacities
   carry their own coach decisions. All paths retain a snapshot before a revision. */
function apDecisions(ath) {
  const q = atpRead(ath).qualities;
  const items = (ath.athletic?.priorities || []).filter(
    (x) => !ATP_QUALITIES.some((k) => k.id === x.cap) || (!q[x.cap] && x.status !== 'active')
  );
  for (const [cap, v] of Object.entries(q)) {
    const saved = ath.athletic?.priorities?.find((x) => x.cap === cap);
    items.push({ ...saved, cap, level: v.priority, status: 'active', source: saved?.source || 'Antrenör' });
  }
  return items;
}
function apRevise(ath, changes, date) {
  const a = ath.athletic || {},
    raw = ath.trainingProfile || {},
    items = apDecisions(ath);
  const history = [...(a.history || [])],
    qualities = { ...(raw.qualities || atpRead(ath).qualities) };
  let shared = false;
  for (const item of changes) {
    const i = items.findIndex((x) => x.cap === item.cap);
    if (i >= 0) {
      history.unshift({ ...items[i], revised: date });
      items[i] = item;
    } else items.push(item);
    if (!ATP_QUALITIES.some((x) => x.id === item.cap)) continue;
    shared = true;
    for (const id of [item.cap, ...(ATP_LEGACY_ALIAS[item.cap] || [])]) {
      if (qualities[id]) {
        if (id !== item.cap || i < 0) history.unshift({ cap: id, legacy: qualities[id], revised: date });
        else history[0].legacy = qualities[id];
        delete qualities[id];
      }
    }
    if (item.status === 'active') qualities[item.cap] = { priority: item.level };
  }
  const before = apDecisions(ath).filter((x) => x.status === 'active' && x.level === 'high').length;
  if (items.filter((x) => x.status === 'active' && x.level === 'high').length > Math.max(before, ATP_HIGH_MAX))
    return {};
  return {
    athletic: { ...a, priorities: items, history, method: AP_METHOD },
    ...(shared ? { trainingProfile: { ...raw, qualities, updated: date } } : {}),
  };
}

// Read-only planning context. The validator and dose/health controls remain authoritative.
function apPlanning(ath, ref) {
  const a = ath.athletic;
  if (!a) return null;
  const relevant = (x) =>
    (!x.begin || x.begin <= ref) && (!x.approved || x.approved <= ref) && x.status === 'active';
  const goals = (a.goals || []).filter(relevant);
  const priorities = apDecisions(ath).filter(relevant);
  if (!goals.length && !priorities.length) return null;
  const needed = new Set([...goals, ...priorities].map((x) => x.metric).filter(Boolean));
  const records = apRecords(ath, ref);
  const custom = [...needed].filter((id) => id.startsWith('ct_')).map((id) => ({ id: id.slice(3), name: id }));
  const tests = apMetrics(custom, a.definitions)
    .filter((m) => needed.has(m.id))
    .flatMap((m) => {
      const { good, bad } = apSeries(records, m),
        last = good.at(-1),
        days = a.settings?.[m.id]?.days;
      if (!last || bad.at(-1)?.date >= last.date || (days > 0 && apDays(last.date, ref) > days)) return [];
      return [{ metric: m.id, value: last.v, unit: m.u, date: last.date, protocol: last.protocol }];
    });
  return {
    method: AP_METHOD,
    priorities: priorities.map((x) => ({
      capacity: apCapName(x.cap),
      level: x.level,
      metric: x.metric || null,
      reason: x.reason || null,
      target: x.goal || null,
      start: x.begin || null,
      period: x.period || null,
      review: x.review || null,
      restrictions: x.limits || null,
    })),
    goals: goals.map((g) => ({
      metric: g.metric,
      mode: g.mode,
      start: g.start,
      target: g.target,
      upper: g.upper || null,
      deadline: g.end,
      reason: g.reason || null,
    })),
    tests,
  };
}
