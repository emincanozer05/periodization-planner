// Sprint kararları: hangi değişim gerçek, olası neden ne, neye öncelik verilmeli. Etiketi bu dosyadaki kurallar
// koyar, yapay zekâ yalnızca hazır sonucu cümleye döker (SprintRules.check). Sayılar SPRINT_CFG içindedir.
const SprintRules = (() => {
  const C = SPRINT_CFG;
  // better: iyi yön. lean: değer büyüdükçe gövde öne eğiliyorsa 1, dikleşiyorsa −1 (açılarda iyi–kötü yönü yok).
  // ends: takımın alt ve üst ucundaki değerin adı.
  const METRICS = [
    { id: 't05', kind: 'time', name: '0–5 m', unit: 'sn', digits: 2, better: -1 },
    { id: 't10', kind: 'time', name: '0–10 m', unit: 'sn', digits: 2, better: -1 },
    { id: 't1020', kind: 'time', name: '10–20 m', unit: 'sn', digits: 2, better: -1, sub: 'geç ivmelenme' },
    { id: 'contact', kind: 'video', name: 'Temas süresi', unit: 'ms', digits: 0, better: -1, ends: ['kısa', 'uzun'], sub: 'ilk 3 adım ortalaması' },
    { id: 'hz', kind: 'video', name: 'Adım frekansı', unit: 'Hz', digits: 2, better: 1, ends: ['düşük', 'yüksek'], sub: '1.–3. temas' },
    { id: 'trunk1', kind: 'video', name: 'Gövde açısı, 1. adım', unit: '°', digits: 0, lean: 1, ends: ['dik', 'öne eğik'], sub: 'kopuşta, dikeyden' },
    { id: 'trunk3', kind: 'video', name: 'Gövde açısı, 3. adım', unit: '°', digits: 0, lean: 1, ends: ['dik', 'öne eğik'], sub: 'kopuşta, dikeyden' },
    { id: 'shin1', kind: 'video', name: 'Tibia açısı, 1. adım', unit: '°', digits: 0, lean: -1, ends: ['öne eğik', 'dik'], sub: 'temasta, yataydan' },
    { id: 'shin2', kind: 'video', name: 'Tibia açısı, 2. adım', unit: '°', digits: 0, lean: -1, ends: ['öne eğik', 'dik'], sub: 'temasta, yataydan' },
  ];
  // 0–20 m ana tabloda yok, yalnızca detayda durur.
  const T20 = { id: 't20', kind: 'time', name: '0–20 m', unit: 'sn', digits: 2, better: -1 };
  const ALL = [...METRICS, T20];
  const metric = (id) => ALL.find((m) => m.id === id);
  const LABELS = {
    up: { sym: '▲', text: 'GELİŞTİ' },
    down: { sym: '▼', text: 'GERİLEDİ' },
    same: { sym: '●', text: 'NET DEĞİŞİM YOK' },
    lean: { sym: '↗', text: 'DAHA ÖNE EĞİK' },
    upright: { sym: '↑', text: 'DAHA DİK' },
    unsure: { sym: '◇', text: 'BELİRSİZ' },
    clash: { sym: '≠', text: 'KIYASLANAMAZ' },
    first: { sym: '○', text: 'BAŞLANGIÇ DEĞERİ' },
  };
  const STATUS = { first: 'ÖNCELİK', watch: 'İZLE', ok: 'İYİ' };
  const LEVELS = {
    weak: { sym: '▼', text: 'Zayıf' },
    mid: { sym: '●', text: 'Orta' },
    good: { sym: '▲', text: 'İyi' },
  };
  const TESTS = {
    sj: { name: 'SJ', unit: ' cm', get: (t) => t.squatJump },
    cmj: { name: 'CMJ', unit: ' cm', get: (t) => t.cmj },
    broad: { name: 'yatay sıçrama', unit: ' cm', get: (t) => t.horizontalJump },
    rsi: { name: 'DJ RSI', unit: '', get: (t) => t.dropJump },
  };
  // Hepsi olası nedendir, kesin teşhis değildir. checks: nedeni sınayacak testler.
  const ACTIONS = {
    push: { short: 'yatay itiş kuvveti', cause: 'Yatay itiş kuvveti', checks: ['sj', 'cmj', 'broad'], title: 'Kızak ve kuvvet çalışması' },
    technique: {
      cause: 'Teknik veya itiş kuvveti', checks: ['sj'], video: true,
      title: 'Duvar drilleri, hafif–orta kızak, ipucu: "yeri arkaya it"',
    },
    late: {
      short: '10 m sonrası hızlanma',
      cause: 'Sorun geç ivmelenmede, ilk 3 adım bunu açıklamaz', checks: [],
      title: '10–20 m videosu çek, maksimal sprint çalışması ekle',
    },
    strength: {
      short: 'kuvvet testleri ve olgunlaşma',
      cause: 'İlk 3 adımın videosu normal, kuvvet ya da olgunlaşma etkili olabilir', checks: ['sj', 'cmj', 'broad', 'rsi'],
      title: 'Kuvvet testlerine ve olgunlaşmaya bak',
    },
    reactive: { short: 'reaktif kuvvet', cause: 'Reaktif kuvvet', checks: ['rsi'], title: 'Pliometri' },
    unknown: {
      cause: 'Henüz söylenemez, video ya da takım verisi yetersiz', checks: ['sj', 'cmj'],
      title: 'Yandan 240 fps en az 2 deneme çek, eksik testleri tamamla',
    },
    regress: {
      cause: 'Belirlenemedi', checks: [],
      title: 'Aynı koşullarda yeniden test et, son haftaların yükünü gözden geçir',
    },
  };

  const has = Number.isFinite;
  const num = (v) => {
    const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
    return v === '' || v == null || !has(n) ? null : n;
  };
  const norm = (v) => (v == null ? '' : String(v).trim().toLocaleLowerCase('tr'));
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const sd = (a) => {
    if (a.length < 2) return null;
    const m = mean(a);
    return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
  };
  const quantile = (a, q) => {
    const s = a.slice().sort((x, y) => x - y),
      at = (s.length - 1) * q,
      i = Math.floor(at);
    return s[i] + (at - i) * ((s[i + 1] ?? s[i]) - s[i]);
  };
  const show = (v, digits = 2) => (has(v) ? v.toFixed(digits).replace('.', ',') : '—');
  const unit = (m, text) => text + (m.unit === '°' ? '°' : ' ' + m.unit);
  const value = (m, v) => (has(v) ? unit(m, show(v, m.digits)) : '—');
  const change = (m, v) => {
    if (!has(v)) return '—';
    const text = show(Math.abs(v), m.digits);
    return unit(m, (/^[0,]+$/.test(text) ? '' : v > 0 ? '+' : '−') + text);
  };

  // ---- Eşik ----
  // MDC95 = 1,96 × √2 × TE. Eşik MDC95 ile SWC'nin büyüğüdür, SWC bilinmiyorsa MDC95 kalır.
  const limit = (te, swc) => (te > 0 ? Math.max(1.96 * Math.SQRT2 * te, swc || 0) : null);
  // Eşik yoksa hüküm yok. Eşiğe eşit fark gerçek sayılır, 1e-9 yalnızca ondalık gösterim payıdır.
  function verdict(m, d, thr) {
    if (!has(d) || !(thr > 0)) return 'unsure';
    if (Math.abs(d) < thr - 1e-9) return 'same';
    if (m.lean) return d * m.lean > 0 ? 'lean' : 'upright';
    return d * m.better > 0 ? 'up' : 'down';
  }

  // ---- Ölçümler ----
  const late = (a, b) => (a > 0 && b > a ? +(b - a).toFixed(3) : null);
  const read = (t5, t10, t20) => ({ t05: num(t5), t10: num(t10), t1020: late(num(t10), num(t20)), t20: num(t20) });
  // Gün başına bir kayıt. Süreler geçerli denemelerin en iyisi, video ölçümleri denemelerin ortalaması.
  // Eski kayıtlar tek deneme sayılır, protokolleri boştur.
  function sessions(ath, until) {
    const days = {};
    const day = (date) => (days[date] ||= { date, v: {}, n: {}, all: {}, trials: [], runs: [], lab: null });
    const ok = (x) => x && x.date && (!until || x.date <= until);
    for (const t of (ath?.tests || []).filter(ok)) {
      const lab = t.sprintLab,
        list = (lab?.trials || []).filter((x) => x && x.valid !== false).map((x) => read(x.t5, x.t10, x.t20));
      const rest = read(t.sprintSplits?.t5, t.sprintSplits?.t10, t.sprint20m?.time);
      // Test ekranındaki değer, yalnızca denemelerde karşılığı yoksa okunur.
      for (const k of ['t05', 't10', 't20']) if (list.some((x) => x[k] > 0)) rest[k] = null;
      rest.t1020 = late(rest.t10, rest.t20);
      if (rest.t05 > 0 || rest.t10 > 0 || rest.t20 > 0) list.push(rest);
      if (!list.length && !lab) continue;
      const d = day(t.date);
      d.trials.push(...list);
      if (lab) d.lab = { ...lab.protocol, retest: !!lab.retest };
    }
    for (const r of (ath?.sprintRuns || []).filter(ok)) day(r.date).runs.push(r);
    for (const d of Object.values(days)) {
      for (const m of ALL.filter((x) => x.kind === 'time')) put(d, m.id, d.trials.map((x) => x[m.id]), Math.min);
      if (d.runs.length) video(d);
    }
    return Object.values(days)
      .filter((d) => d.trials.length || d.runs.length)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  function put(d, id, list, pick) {
    const all = list.filter((x) => x > 0 || (has(x) && metric(id).lean));
    if (!all.length) return;
    d.all[id] = all;
    d.n[id] = all.length;
    d.v[id] = pick ? pick(...all) : mean(all);
  }
  function video(d) {
    for (const m of METRICS.filter((x) => x.kind === 'video')) {
      const timed = m.id === 'contact' || m.id === 'hz';
      put(d, m.id, d.runs.filter((r) => !timed || num(r.fps) >= C.fps.min).map((r) => num(r.v?.[m.id])));
    }
    d.square = d.runs.every((r) => r.square);
    // Denemeler birbirinden farklıysa NaN olur, hiçbir testle eşleşmez.
    const one = (f) => {
      const set = [...new Set(d.runs.map(f))];
      return set.length === 1 ? set[0] : NaN;
    };
    d.video = {
      start: one((r) => num(r.start) ?? num(d.lab?.start)),
      surface: one((r) => norm(r.surface) || norm(d.lab?.surface) || null),
      fps: one((r) => (num(r.fps) ? Math.round(num(r.fps)) : null)),
      stance: one((r) => norm(r.protocol)),
    };
  }
  // ---- Aynı protokol mü? Boş dönerse kıyaslanabilir ----
  const TERMS = { start: 'başlangıç mesafesi', gates: 'fotosel düzeni', surface: 'zemin', fps: 'çekim fps', stance: 'başlangıç duruşu' };
  const terms = (s, m) =>
    m.kind === 'video'
      ? s.video || {}
      : { start: num(s.lab?.start), gates: norm(s.lab?.gates) || null, surface: norm(s.lab?.surface) || null };
  function clash(a, b, m) {
    const p = terms(a, m),
      q = terms(b, m),
      keys = Object.keys(p),
      list = (f) => keys.filter(f).map((k) => TERMS[k]).join(', ');
    const other = list((k) => p[k] != null && q[k] != null && p[k] !== q[k]);
    if (other) return 'Farklı: ' + other;
    const missing = list((k) => p[k] == null || q[k] == null);
    return missing ? 'Protokol eksik: ' + missing : '';
  }
  // Değer neden yorumlanamaz. Boş dönerse kullanılabilir.
  function doubt(m, s) {
    if (m.kind !== 'video') return '';
    if (m.lean && !s.square) return 'Kamera koşu yönüne dik değil ya da doğrulanmadı';
    return s.n[m.id] < C.videoTrials ? 'Yetersiz deneme (' + s.n[m.id] + '/' + C.videoTrials + ')' : '';
  }
  const shake = (s, m) => Object.values(terms(s, m)).some(Number.isNaN);

  // ---- Olgunlaşma: Moore ve ark. 2015, test günündeki yaş ve en yakın boy ölçümü ----
  function moore(sex, age, height) {
    const f = C.maturity[sex];
    return f && age > 0 && height > 0 ? f.base + f.k * age * height : null;
  }
  function maturity(ath, date) {
    const age = phvAgeAt(ath?.dateOfBirth, date);
    if (age > PHV_AGE_MAX || (age == null && ath?.ageCategory === 'Senior')) return { id: 'adult', text: 'Yetişkin', age };
    if (age == null) return { id: null, text: 'Olgunlaşma: doğum tarihi eksik', age };
    if (ath.sex !== 'M' && ath.sex !== 'F') return { id: null, text: 'Olgunlaşma: cinsiyet eksik', age };
    const gap = (r) => Math.abs(diffD(r.date, date)),
      height = phvRecords(ath).filter((r) => r.height != null).sort((a, b) => gap(a) - gap(b))[0]?.height,
      off = moore(ath.sex, age, height);
    if (off == null) return { id: null, text: 'Olgunlaşma: boy ölçümü eksik', age };
    const lim = C.maturity.limit;
    const [id, text] =
      off < -lim ? ['pre', 'Büyüme atağı öncesi'] : off <= lim ? ['circa', 'Büyüme atağı dönemi'] : ['post', 'Büyüme atağı sonrası'];
    return { id, text, age, offset: +off.toFixed(1) };
  }

  // ---- Takım: tipik hata ve seviye ----
  function team(athletes, ref) {
    const rows = (athletes || []).map((ath) => {
      const list = sessions(ath, ref);
      return { ath, list, group: maturity(ath, list.at(-1)?.date || ref) };
    });
    const te = {};
    for (const m of ALL) {
      te[m.id] = retestError(rows, m) || dayError(rows, m);
    }
    return { rows, te, ref };
  }
  // Tekrar test antrenörün işaretidir, tarihten tahmin edilmez. Sporcu başına en yeni çift.
  function retestError(rows, m) {
    const diffs = [];
    for (const { list } of rows) {
      const s = list.filter((x) => has(x.v[m.id]) && !doubt(m, x));
      for (let i = s.length - 1; i > 0; i--) {
        const before = s[i].lab?.retest && s.slice(0, i).reverse().find((x) => !clash(s[i], x, m));
        if (!before) continue;
        diffs.push(s[i].v[m.id] - before.v[m.id]);
        break;
      }
    }
    const v = diffs.length >= C.te.retest.athletes ? sd(diffs) / Math.SQRT2 : 0;
    return v > 0 ? { v, n: diffs.length, from: 'retest' } : null;
  }
  // Havuzlanmış sporcu içi SD.
  function dayError(rows, m) {
    let squares = 0,
      free = 0,
      n = 0;
    for (const { list } of rows) {
      const s = list.filter((x) => x.all[m.id]?.length >= C.te.sameDay.trials && !doubt(m, x) && !shake(x, m));
      if (s.length) n++;
      for (const { all } of s) {
        const c = mean(all[m.id]);
        for (const x of all[m.id]) squares += (x - c) ** 2;
        free += all[m.id].length - 1;
      }
    }
    const v = n >= C.te.sameDay.athletes ? Math.sqrt(squares / free) : 0;
    return v > 0 ? { v, n, from: 'sameDay' } : null;
  }
  // Takım arkadaşlarının aynı protokolle yapılmış en yeni değeri.
  function peers(ctx, m, cur) {
    if (doubt(m, cur)) return [];
    return ctx.rows
      .map((r) => r.list.filter((s) => has(s.v[m.id]) && !doubt(m, s) && !clash(cur, s, m)).at(-1))
      .filter((s) => s && Math.abs(diffD(s.date, cur.date)) <= C.team.days)
      .map((s) => s.v[m.id]);
  }
  function threshold(m, base, cur, ctx) {
    const own = ctx.te[m.id],
      cv = C.te.literature.cv[m.id];
    if (!own && !cv) return m.lean ? { v: C.angle.limit, ...C.angle, note: '' } : null;
    const src = own ? C.te[own.from] : C.te.literature,
      te = own ? own.v : cv * Math.abs(base),
      list = peers(ctx, m, cur),
      swc = list.length >= C.team.min ? C.swc * sd(list) : null;
    return {
      v: limit(te, swc), te, swc, text: src.text, provisional: src.provisional,
      note: (own ? own.n + ' sporcu' : '%' + show(100 * cv, 1)) + (swc == null ? ', SWC için takım verisi yok' : ''),
    };
  }
  // Süre: weak, mid, good. Video: low, normal, high (takımın iki ucu).
  function rank(m, v, list) {
    if (list.length < C.team.min) return null;
    const mid = quantile(list, C.team.good),
      lo = quantile(list, C.team.weak),
      hi = quantile(list, 1 - C.team.weak);
    if (m.kind === 'time') return v >= hi && v > mid ? 'weak' : v < mid ? 'good' : 'mid';
    return v >= hi && v > mid ? 'high' : v <= lo && v < mid ? 'low' : 'normal';
  }

  // ---- Test günü: hazırlık, ağrı, önceki 7 günün yükü ----
  function context(ath, date) {
    const w = wvDay(ath, date),
      ready = num(w?.readiness),
      pain = w?.pain?.list || [];
    const load = athLoadSum(ath, fmt(addD(parseD(date), -7)), fmt(addD(parseD(date), -1)));
    return { ready, pain, load, off: (ready != null && ready < C.readiness) || pain.length > 0 || !!w?.note };
  }
  // En yeni sıçrama değeri ve takımdaki yeri.
  function jumps(ath, ctx, date) {
    const last = (a, get) =>
      num(get((a.tests || [])
        .filter((t) => t?.date && num(get(t)) > 0 && Math.abs(diffD(t.date, date)) <= C.team.days)
        .sort((x, y) => (x.date < y.date ? -1 : 1)).at(-1) || {}));
    return Object.fromEntries(Object.entries(TESTS).map(([id, x]) => {
      const v = last(ath, x.get),
        list = ctx.rows.map((r) => last(r.ath, x.get)).filter((y) => y > 0);
      const good = v != null && list.length >= C.team.min ? v > quantile(list, C.team.good) : null;
      return [id, { id, name: x.name, v, text: v == null ? '' : x.name + ' ' + String(v).replace('.', ',') + x.unit, good }];
    }));
  }

  // ---- Tek ölçümün sonucu ----
  function row(ath, m, all, ctx) {
    const list = all.filter((s) => has(s.v[m.id])),
      cur = list.at(-1);
    if (!cur) return { m, id: m.id, label: null, history: [] };
    const earlier = list.slice(0, -1).reverse(),
      prev = earlier.find((s) => !clash(cur, s, m)),
      weak = doubt(m, cur);
    const out = {
      m, id: m.id, date: cur.date, cur: cur.v[m.id], n: cur.n[m.id],
      prev: (prev || earlier[0])?.v[m.id] ?? null, prevDate: (prev || earlier[0])?.date,
      history: list.map((s) => ({ date: s.date, v: s.v[m.id], same: s === cur || !clash(cur, s, m) })),
    };
    out.thr = threshold(m, prev ? prev.v[m.id] : cur.v[m.id], cur, ctx);
    if (m.lean && !cur.square) Object.assign(out, { label: 'unsure', why: weak });
    else if (!earlier.length) Object.assign(out, { label: 'first', why: weak });
    else if (!prev) Object.assign(out, { label: 'clash', why: clash(cur, earlier[0], m) });
    else {
      out.d = +(cur.v[m.id] - prev.v[m.id]).toFixed(6);
      const why = weak || (doubt(m, prev) && 'Önceki test: ' + doubt(m, prev).toLocaleLowerCase('tr')) || (!out.thr && 'Eşik yok');
      out.label = why ? 'unsure' : verdict(m, out.d, out.thr.v);
      out.why = why || '';
    }
    if (out.label === 'down' && context(ath, cur.date).off) out.note = 'Yorgunluk/ağrı etkisi olabilir';
    // Önce kendi geçmişi: yalnızca aynı protokolle yapılan testler.
    const mine = out.history.filter((h) => h.same).map((h) => h.v);
    if (m.better && mine.length > 1 && !weak) {
      const best = (m.better < 0 ? Math.min : Math.max)(...mine),
        off = +(out.cur - best).toFixed(6);
      out.own = Math.abs(off) < 1e-9 ? 'Kendi en iyisi' : 'En iyisinden ' + change(m, off);
    }
    const list2 = peers(ctx, m, cur);
    out.peers = list2.length;
    // Kendi protokolü eksik ya da değeri belirsizse takımla kıyaslanamaz.
    out.bare = !!(weak || clash(cur, cur, m));
    out.level = rank(m, out.cur, list2);
    if (out.level) out.median = quantile(list2, 0.5);
    return out;
  }

  // ---- Sporcunun tam sonucu ----
  function evaluate(ath, ctx) {
    const mine = ctx.rows.find((r) => r.ath === ath) || ctx.rows.find((r) => r.ath.id === ath.id);
    const list = mine ? mine.list : sessions(ath, ctx.ref),
      last = list.at(-1),
      group = mine ? mine.group : maturity(ath, last?.date || ctx.ref);
    const every = ALL.map((m) => row(ath, m, list, ctx)),
      by = Object.fromEntries(every.map((r) => [r.id, r])),
      rows = every.filter((r) => r.m !== T20);
    const tests = last ? jumps(ath, ctx, last.date) : null;
    const { top, watch } = last ? spot(rows, by, group, tests) : { top: [], watch: [] };
    const due = last ? fmt(addD(parseD(last.date), 7 * C.retestWeeks)) : null;
    for (const p of top) p.due = due;
    for (const r of rows)
      r.status = top.some((p) => p.rows.includes(r))
        ? 'first'
        : watch.some((w) => w.rows.includes(r))
          ? 'watch'
          : r.label === 'up' || r.level === 'good'
            ? 'ok'
            : null;
    const lead = [by.t10, by.t05, by.t1020, by.contact, by.hz, ...rows].find((r) => r.label) || null;
    const result = {
      list, rows, by, group, last, top, watch, tests, lead, due,
      count: list.length,
      around: last ? context(ath, last.date) : null,
      weeks: [C.retestWeeks],
      status: top.length ? 'first' : watch.length ? 'watch' : rows.some((r) => r.status === 'ok') ? 'ok' : null,
    };
    result.text = sentence(result);
    result.parent = parentText(result);
    return result;
  }
  const names = (rows) => rows.map((r) => r.m.name).join(' ve ');
  function spot(rows, by, group, tests) {
    const out = [],
      watch = [];
    const at = (id, level) => by[id].level === level,
      pick = (ids, level) => ids.filter((id) => at(id, level)).map((id) => by[id]);
    const slowPart = 'takımın en yavaş %' + 100 * C.team.weak + "'inde";
    const add = (code, used, text) => {
      const a = ACTIONS[code],
        fell = used.filter((r) => r.label === 'down');
      const item = {
        code, action: a, rows: used, row: used[0], id: used[0].id, status: 'first', cause: a.cause,
        text: text + (fell.length && code !== 'regress' ? '; ' + names(fell) + ' son testten beri geriledi' : ''),
        have: a.checks.filter((k) => tests[k].v != null).map((k) => tests[k].text),
        missing: a.checks.filter((k) => tests[k].v == null).map((k) => tests[k].name),
        notes: fell.some((r) => r.note) ? [fell.find((r) => r.note).note] : [],
        fell: fell.length > 0,
      };
      // Büyüme atağı öncesinde yavaşlık teknik sorun diye yazılmaz.
      if (group.id === 'pre' && used[0].m.kind === 'time') {
        if (code === 'technique') item.cause = 'İtiş kuvveti veya olgunlaşma';
        item.notes.push('Büyüme atağı öncesi (tahmin): yavaşlık olgunlaşmayla ilgili olabilir');
      }
      out.push(item);
    };
    const slow = pick(['t05', 't10'], 'weak'),
      upright = pick(['trunk1', 'trunk3'], 'low'),
      shin = pick(['shin1', 'shin2'], 'high'),
      video = rows.filter((r) => r.m.kind === 'video');
    if (slow.length && at('contact', 'high')) add('push', [...slow, by.contact], names(slow) + ' ' + slowPart + ', ilk 3 adımın teması uzun');
    if (at('t10', 'weak') && upright.length && shin.length)
      add('technique', [by.t10, ...upright, ...shin], '0–10 m ' + slowPart + ', gövde ve tibia dik');
    if (at('t10', 'good') && at('t1020', 'weak')) add('late', [by.t1020], '0–10 m iyi, 10–20 m ' + slowPart);
    if (at('t10', 'weak') && video.every((r) => r.level === 'normal')) add('strength', [by.t10], '0–10 m ' + slowPart + ', video ölçümleri normal');
    // Yavaş ama hiçbir kural açıklamıyor: neden uydurulmaz.
    const loose = slow.length ? slow : at('t1020', 'weak') && !at('t10', 'good') ? [by.t1020] : [];
    if (loose.length && !out.length) {
      add('unknown', loose, names(loose) + ' ' + slowPart);
      if (video.every((r) => r.level)) out[0].cause = 'Kurallardan hiçbiri uymuyor, nedeni testlerle ara';
    }
    const used = () => out.flatMap((p) => p.rows);
    const fell = (kind) => rows.filter((r) => r.m.kind === kind && r.label === 'down' && !used().includes(r));
    const drop = fell('time');
    if (drop.length) add('regress', drop, names(drop) + ' geriledi (' + drop.map((r) => change(r.m, r.d)).join(', ') + ')');
    if (at('contact', 'high') && at('hz', 'low')) {
      if (tests.cmj.good) add('reactive', [by.contact, by.hz], 'Temas uzun, frekans düşük, CMJ iyi');
      else if (tests.cmj.good == null)
        watch.push({
          rows: [by.contact, by.hz],
          text: 'Temas uzun, frekans düşük. Reaktif kuvvet kuralı çalışmadı: ' + (tests.cmj.v == null ? 'CMJ testi eksik' : 'CMJ için takım verisi yetersiz'),
        });
    }
    const worse = fell('video');
    if (worse.length) add('regress', worse, names(worse) + ' geriledi (' + worse.map((r) => change(r.m, r.d)).join(', ') + ')');
    // Süre bulguları önce, aralarında gerileyenler önde.
    const order = (p) => (p.row.m.kind === 'time' ? 0 : 2) + (p.fell ? 0 : 1);
    out.sort((a, b) => order(a) - order(b));
    for (const p of out.slice(3)) watch.push({ rows: p.rows, text: p.text });
    const top = out.slice(0, 3),
      shown = top.flatMap((p) => p.rows);
    // Tek başına açı öncelik olmaz.
    for (const r of rows.filter((x) => x.m.lean && !shown.includes(x))) {
      const moved = r.label === 'lean' || r.label === 'upright',
        end = r.level === 'low' ? r.m.ends[0] : r.level === 'high' ? r.m.ends[1] : '';
      if (moved || end)
        watch.push({
          rows: [r],
          text: r.m.name + ': ' + [
            moved && LABELS[r.label].text.toLocaleLowerCase('tr') + ' (' + change(r.m, r.d) + ')',
            end && 'takımın ' + end + ' ucunda',
          ].filter(Boolean).join(', '),
        });
    }
    return { top, watch };
  }

  // ---- Metinler. Yapay zekâ kapalıyken ve yanıtı reddedilince bunlar kullanılır ----
  function sentence(r) {
    const x = r.lead;
    if (!x) return 'Henüz sprint ölçümü yok.';
    const place =
      x.m.kind === 'time' && x.level
        ? { weak: ', takımın yavaş ucunda', mid: ', takımın ortasında', good: ', takımın hızlı yarısında' }[x.level]
        : '';
    const diff = has(x.d) ? ' (' + change(x.m, x.d) + ')' : '';
    const moved = {
      first: 'bu bir başlangıç değeri, değişim için aynı koşullarda ikinci test gerekiyor',
      up: 'son testten beri gelişti' + diff,
      down: 'son testten beri geriledi' + diff,
      same: 'son testten beri net değişim yok' + diff,
      lean: 'son testten beri daha öne eğik' + diff,
      upright: 'son testten beri daha dik' + diff,
      clash: 'önceki testle kıyaslanamaz',
      unsure: 'değişim belirsiz (' + (x.why || '').toLocaleLowerCase('tr').replace(/ \(.*\)/, '') + ')',
    }[x.label];
    const first = r.top[0];
    return (
      x.m.name + ' ' + value(x.m, x.cur) + place + '; ' + moved +
      (first ? '. Öncelik: ' + (first.code === 'regress' || first.code === 'unknown' ? 'nedeni bul' : (first.action.short || first.cause.toLocaleLowerCase('tr')) + ' (olası neden)') : '') + '.'
    );
  }
  // Az sayı, yalnız kendi gidişi. Kıyas, ağrı ve sakatlık sözü içermez.
  function parentText(r) {
    const x = r.by.t10.label ? r.by.t10 : r.by.t05.label ? r.by.t05 : null;
    if (!x) return '';
    const dist = x.id === 't10' ? '10 metreyi' : '5 metreyi';
    const lines = ['Son sprint testinde ' + dist + ' ' + show(x.cur) + ' saniyede koştu.'];
    lines.push({
      first: 'Bu ilk ölçümü, bundan sonraki gelişimini bu sonuca göre izleyeceğiz.',
      up: 'Önceki testine göre belirgin biçimde hızlandı.',
      same: 'Sonucu önceki testiyle aynı düzeyde.',
      down: 'Bu kez önceki testinin gerisinde kaldı. Nedenine birlikte bakıyoruz.',
      clash: 'Test koşulları öncekinden farklı olduğu için iki sonucu kıyaslamıyoruz.',
      unsure: 'Değişimi söyleyebilmek için biraz daha ölçüm gerekiyor.',
    }[x.label]);
    const focus = {
      push: 'ilk adımlarda daha güçlü itmeye',
      reactive: 'yerden daha çabuk ayrılmaya',
      technique: 'çıkışta yeri geriye doğru itmeye',
      late: '10 metreden sonra hızlanmayı sürdürmeye',
    }[r.top[0]?.code];
    if (focus) lines.push('Önümüzdeki dönemde ' + focus + ' odaklanıyoruz.');
    lines.push('Bir sonraki test ' + r.weeks[0] + ' hafta sonra.');
    return lines.join(' ');
  }

  // ---- Fotosel girişi: denemeler ve protokol o günün test kaydına yazılır ----
  const FIELDS = [
    ['t5', (t) => t.sprintSplits?.t5],
    ['t10', (t) => t.sprintSplits?.t10],
    ['t20', (t) => t.sprint20m?.time],
  ];
  const best = (trials, k) => {
    const v = (trials || []).filter((x) => x.valid !== false).map((x) => num(x[k])).filter((x) => x > 0);
    return v.length ? Math.min(...v) : null;
  };
  function testOn(tests, date) {
    const on = (tests || []).filter((t) => t?.date === date);
    return on.find((t) => t.sprintLab) || on.find((t) => FIELDS.some(([, get]) => num(get(t)) > 0)) || on[0] || null;
  }
  // Kaydetmek Test ekranındaki hangi elle girilmiş değerleri değiştirir?
  function overwrites(test, trials) {
    if (!test) return [];
    return FIELDS.filter(([k, get]) => {
      const now = num(get(test)),
        next = best(trials, k);
      return now > 0 && next != null && now !== next && now !== best(test.sprintLab?.trials, k);
    }).map(([k, get]) => ({ k, old: num(get(test)), next: best(trials, k) }));
  }
  function saveTimes(tests, entry, blank) {
    const { date, protocol, retest, trials } = entry,
      old = testOn(tests, date),
      t = old || { ...blank, date, battery: [] };
    const v = Object.fromEntries(
      FIELDS.map(([k, get]) => {
        const next = best(trials, k),
          was = best(t.sprintLab?.trials, k);
        // Denemesi silinen süre, yalnızca bu ekrandan yazıldıysa temizlenir.
        return [k, next != null ? String(next) : was != null && num(get(t)) === was ? '' : (get(t) ?? '')];
      }),
    );
    const done = {
      ...t,
      sprintLab: { v: 1, protocol, retest: !!retest, trials },
      sprintSplits: { ...t.sprintSplits, t5: v.t5, t10: v.t10 },
      sprint20m: { ...t.sprint20m, time: v.t20 },
      ...(Array.isArray(t.battery) && !t.battery.includes('sprint') && { battery: [...t.battery, 'sprint'] }),
    };
    return old ? tests.map((x) => (x === old ? done : x)) : [...(tests || []), done];
  }
  // Protokol bir kez seçilir, sonraki kayıt sonuncusuyla başlar.
  function lastProtocol(ath) {
    const labs = (ath?.tests || []).filter((t) => t?.sprintLab?.protocol).map((t) => ({ date: t.date, ...t.sprintLab.protocol }));
    const runs = (ath?.sprintRuns || []).filter((r) => r?.surface).map((r) => ({ date: r.date, start: r.start, surface: r.surface }));
    return [...runs, ...labs].sort((a, b) => (a.date < b.date ? -1 : 1)).reduce((all, x) => ({ ...all, ...x }), {});
  }

  // ---- Yapay zekâ sözleşmesi: adsız sayılar gider, dönen metin burada denetlenir ----
  function findings(r) {
    const cut = (v, m) => (has(v) ? +v.toFixed(m.digits) : null);
    return {
      yas: has(r.group.age) ? Math.floor(r.group.age) : null,
      test_sayisi: r.count,
      metrikler: r.rows
        .filter((x) => x.label)
        .map((x) => ({
          metrik_id: x.id,
          ad: x.m.name,
          birim: x.m.unit,
          bugun: cut(x.cur, x.m),
          onceki: cut(x.prev, x.m),
          degisim: cut(x.d, x.m),
          esik: cut(x.thr?.v, x.m),
          etiket: LABELS[x.label].text,
          durum: STATUS[x.status] || null,
        })),
      oncelikler: r.top.map((p) => ({ metrik_id: p.id, etiket: STATUS[p.status], olasi_neden: p.cause, oneri_kodu: p.code, oneri: p.action.title })),
      yeniden_test_hafta: r.weeks,
    };
  }
  const SYSTEM =
    'Sprint testi sonuçlarını Türkçe, sade ve kısa cümlelere dökersin. Kararı kurallar verdi, sen değiştirmezsin. ' +
    'Yalnızca verilen JSON içindeki sayıları kullan, yeni sayı üretme, yuvarlama. Nedeni yalnızca "olası neden" diye yaz, tahmin yürütme. ' +
    'Sakatlık, risk, kesinlik, başka sporcularla kıyas ve sıralama yazma. ' +
    'Yalnızca şu JSON ile yanıt ver: {"tek_cumle": antrenöre tek cümle sonuç, ' +
    '"oncelikler": [{"metrik_id","etiket","oneri_kodu"}] girdidekiyle birebir aynı, ' +
    '"veli_metni": sporcu ve aileye olumlu, dürüst, en fazla dört cümle, en fazla iki sayı}.';
  const BANNED = /sakat|kesin|risk|garanti|tehlike|sıralama|en yavaş|en kötü|kötü|zayıf|takım arkadaş/;
  function check(text, r) {
    let out;
    try {
      out = JSON.parse(String(text).replace(/^\s*```(?:json)?|```\s*$/g, ''));
    } catch {
      return { ok: false, why: 'Yanıt okunamadı' };
    }
    const { tek_cumle: one, veli_metni: parent, oncelikler: list } = out || {};
    if (typeof one !== 'string' || typeof parent !== 'string' || !one.trim() || !parent.trim() || !Array.isArray(list))
      return { ok: false, why: 'Yanıt eksik' };
    if (one.length > 300 || parent.length > 700) return { ok: false, why: 'Metin çok uzun' };
    const facts = findings(r),
      allowed = new Set();
    const add = (x) => {
      if (has(x)) allowed.add(Math.abs(x));
      else if (typeof x === 'string') for (const n of x.match(/\d+(?:[.,]\d+)?/g) || []) allowed.add(num(n));
      else if (x && typeof x === 'object') Object.values(x).forEach(add);
    };
    add(facts);
    for (const n of (one + ' ' + parent).match(/\d+(?:[.,]\d+)?/g) || [])
      if (!allowed.has(num(n))) return { ok: false, why: 'Veride olmayan sayı: ' + n };
    const known = (p) =>
      facts.oncelikler.some((q) => q.metrik_id === p?.metrik_id && q.etiket === p.etiket && q.oneri_kodu === p.oneri_kodu);
    if (list.length !== facts.oncelikler.length || !list.every(known)) return { ok: false, why: 'Öncelikler değiştirilmiş' };
    const low = (one + ' ' + parent).toLocaleLowerCase('tr'),
      word = low.match(BANNED);
    if (word) return { ok: false, why: 'Kullanılamayan ifade: ' + word[0] };
    const labels = new Set(r.rows.map((x) => x.label));
    if (/gelişti|hızlandı|iyileşti/.test(low) && !labels.has('up')) return { ok: false, why: 'Sonuçta gelişme yok' };
    if (/geriledi|yavaşladı|kötüleşti/.test(low) && !labels.has('down')) return { ok: false, why: 'Sonuçta gerileme yok' };
    return { ok: true, one: one.trim(), parent: parent.trim() };
  }
  // Metin onayı bu sonuca bağlıdır, ölçüm değişince onay düşer.
  const stamp = (r) =>
    r.rows.map((x) => [x.id, x.date, x.label, x.status, has(x.cur) ? x.cur.toFixed(3) : ''].join(':')).join('|') +
    '|' + r.top.map((p) => p.id + p.code).join(',');

  return {
    METRICS, ALL, LABELS, STATUS, LEVELS, ACTIONS, SYSTEM, timeMDC: C.reportNoise,
    metric, sessions, moore, maturity, team, limit, verdict, threshold, clash, rank, evaluate,
    testOn, overwrites, saveTimes, lastProtocol, findings, check, stamp, show, value, change, num,
  };
})();
