// Sprint kararları: hangi değişim gerçek, neye öncelik verilmeli. Etiketi bu dosyadaki kurallar koyar,
// yapay zekâ yalnızca hazır sonucu cümleye döker (SprintRules.check). Kaynaklar docs/sprint.md içinde.
const SprintRules = (() => {
  // Test–tekrar test çalışması yapılana kadar geçerli eşikler. MDC95 = 1,96 · √2 · TE.
  const MDC = 1.96 * Math.SQRT2;
  // 15+ sporcu 2–3 gün arayla iki kez ölçülünce eşikler takımın kendi hatasından hesaplanır.
  const OWN = { pairs: 15, from: 2, to: 3 };
  const PEERS = 5,
    PEER_DAYS = 365;
  // better: iyi yön. weight: kanıt ağırlığı. mod: değiştirilebilirlik. mdc sabit, cv ise değerin oranı (tek deneme).
  const METRICS = [
    { id: 't05', kind: 'time', name: '0–5 m', unit: 'sn', digits: 2, better: -1, weight: 3, mod: 1, mdc: 0.094 },
    { id: 't10', kind: 'time', name: '0–10 m', unit: 'sn', digits: 2, better: -1, weight: 3, mod: 1, mdc: 0.094 },
    { id: 't1020', kind: 'time', name: '10–20 m', unit: 'sn', digits: 2, better: -1, weight: 3, mod: 1, mdc: 0.094, sub: 'geç ivmelenme' },
    { id: 'contact', kind: 'video', name: 'Temas süresi', unit: 'ms', digits: 0, better: -1, weight: 2, mod: 1.5, cv: 0.1, sub: 'ilk 3 adım' },
    { id: 'hz', kind: 'video', name: 'Adım frekansı', unit: 'Hz', digits: 2, better: 1, weight: 2, mod: 1.5, cv: 0.1, weak: true, sub: 'ilk 3 adım' },
    { id: 'trunk', kind: 'video', name: 'Gövde açısı', unit: '°', digits: 0, better: 1, weight: 2, mod: 1.5, mdc: 5, parts: ['trunk1', 'trunk3'], sub: 'ayrılmada, dikeyden · 1. ve 3. adım' },
    { id: 'shin', kind: 'video', name: 'Kaval açısı', unit: '°', digits: 0, better: -1, weight: 2, mod: 1.5, mdc: 5, parts: ['shin1', 'shin2'], sub: 'temasta, yataydan · 1. ve 2. adım' },
  ];
  const metric = (id) => METRICS.find((m) => m.id === id);
  const LABELS = {
    up: { sym: '▲', text: 'GELİŞTİ' },
    same: { sym: '●', text: 'DEĞİŞİM YOK' },
    down: { sym: '▼', text: 'GERİLEDİ' },
    unsure: { sym: '◇', text: 'BELİRSİZ' },
    first: { sym: '○', text: 'İLK ÖLÇÜM' },
  };
  const STATUS = { first: 'ÖNCELİK', watch: 'İZLE', ok: 'İYİ' };
  const TRUST = ['düşük', 'orta', 'yüksek'];
  // Kodlu müdahaleler. Her biri bir hipotezdir: önce "doğrula" satırı, sonra uygulama.
  const ACTIONS = {
    sled: {
      title: 'Ağır kızak çekişi veya itişi',
      cause: 'Yatay kuvvet yetersiz olabilir, olgunlaşma da etkiler',
      verify: 'SJ, CMJ, durarak uzun atlama, olgunlaşma',
      weeks: '6 hafta',
      evidence: 'Etki orta (ES 0,61). Aynı hacimde düz sprinte göre fark küçük (ES 0,11).',
      young: '13–15 yaşta kızak yükünü olgunlaşma grubuna göre temkinli seç.',
    },
    plyo: {
      title: 'Kısa temaslı pliometri',
      cause: 'Reaktif kuvvet sınırlıyor olabilir',
      verify: 'Drop jump RSI',
      weeks: '6–8 hafta',
      evidence: 'CMJ iyiyken temas uzun ve frekans düşükse seçilir.',
    },
    lean: {
      title: 'Duvar drilleri ve hafif–orta kızak, ipucu: "yeri arkaya it"',
      cause: 'Kuvvet yönü fazla dikey olabilir',
      verify: 'Videoyu yeniden izle, SJ',
      weeks: '4 hafta',
      evidence: 'Açı bulguları kesitseldir, neden–sonuç göstermez.',
    },
    volume: {
      title: 'Maksimal sprint hacmi ve wicket koşuları',
      cause: 'Geç ivmelenme sınırlı, ilk 10 m iyi',
      verify: 'Uçan 10 m',
      weeks: '6–8 hafta',
      evidence: 'Hızın kendisi çalışılır, dinlenmeler tam verilir.',
    },
    unilateral: {
      title: 'Tek taraflı kuvvet ve mobilite',
      cause: 'Tutarlı sağ–sol farkı',
      verify: 'Önce ağrı ve sakatlık geçmişi, sonra tek bacak CMJ, ayak bileği dorsifleksiyon',
      weeks: '6 hafta',
      evidence: 'Fark üç koşulu birden sağladığı için önerildi.',
    },
    find: {
      title: 'Önce nedeni bul',
      cause: 'Süre tek başına nedeni göstermez',
      verify: '240 fps yandan video, SJ, CMJ',
      weeks: 'Bir sonraki antrenmanda',
      evidence: 'Neden bilinmeden program değiştirme.',
    },
  };
  const RETEST = { first: [4, 6], watch: [6, 8], ok: [6, 8] };

  const has = Number.isFinite;
  const num = (v) => {
    const n = typeof v === 'string' ? Number(v.replace(',', '.')) : v;
    return v === '' || v == null || !has(n) ? null : n;
  };
  const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);
  const sd = (a) => {
    if (a.length < 2) return null;
    const m = mean(a);
    return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1));
  };
  const mid = (a) => {
    const s = a.slice().sort((x, y) => x - y),
      h = s.length >> 1;
    return !s.length ? null : s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
  };
  const show = (v, digits = 2) => (has(v) ? v.toFixed(digits).replace('.', ',') : '—');
  const unit = (m, text) => text + (m.unit === '°' ? '°' : ' ' + m.unit);
  const value = (m, v) => (has(v) ? unit(m, show(v, m.digits)) : '—');
  const change = (m, v) => {
    if (!has(v)) return '—';
    const text = show(Math.abs(v), m.digits);
    return unit(m, (/^[0,]+$/.test(text) ? '' : v > 0 ? '+' : '−') + text);
  };

  // ---- Ölçümler ----
  // Süreler test kaydından (günün en iyisi), video ölçümleri onaylı denemelerden (en iyi ikinin ortalaması).
  function sessions(ath, until) {
    const days = {};
    const day = (date) => (days[date] ||= { date, v: {}, n: {}, runs: [] });
    const ok = (x) => x && x.date && (!until || x.date <= until);
    for (const t of (ath?.tests || []).filter(ok)) {
      const [a, b, c] = [t.sprintSplits?.t5, t.sprintSplits?.t10, t.sprint20m?.time].map(num);
      const found = { t05: a, t10: b, t20: c, t1020: b != null && c > b ? +(c - b).toFixed(3) : null };
      for (const [k, x] of Object.entries(found)) {
        if (!(x > 0)) continue;
        const d = day(t.date);
        d.v[k] = d.v[k] == null ? x : Math.min(d.v[k], x);
      }
    }
    for (const r of (ath?.sprintRuns || []).filter(ok)) day(r.date).runs.push(r);
    for (const d of Object.values(days)) if (d.runs.length) video(d);
    return Object.values(days).sort((a, b) => (a.date < b.date ? -1 : 1));
  }
  function video(d) {
    const timed = d.runs.every((r) => num(r.t10) > 0);
    const best = timed ? d.runs.slice().sort((a, b) => num(a.t10) - num(b.t10)).slice(0, 2) : d.runs;
    const read = (key) => best.map((r) => num(r.v?.[key])).filter((x) => x != null);
    d.parts = {};
    for (const m of METRICS.filter((x) => x.kind === 'video')) {
      const lists = (m.parts || [m.id]).map(read),
        means = lists.map(mean);
      if (m.parts && means.some((x) => x != null)) d.parts[m.id] = means;
      if (means.some((x) => x == null)) continue;
      d.v[m.id] = mean(means);
      d.n[m.id] = Math.min(...lists.map((l) => l.length));
    }
    d.square = best.every((r) => r.square);
    d.fps = Math.min(...best.map((r) => num(r.fps) || 0));
    d.protocol = [...new Set(best.map((r) => (r.protocol || '').trim().toLocaleLowerCase('tr')))].join('|');
    d.front = new Set(best.map((r) => r.front)).size === 1 ? best[0].front : null;
    d.used = best;
  }
  // Video değeri neden yorumlanamaz. Boş dönerse kullanılabilir.
  function doubt(m, s) {
    if (m.kind !== 'video') return '';
    if (!s.square) return 'Kamera diklik kontrolü yok, tekrar çek';
    if (s.n[m.id] < 2) return 'Tek deneme, tekrar çek';
    if ((m.id === 'contact' || m.id === 'hz') && s.fps < 120) return 'Kare hızı düşük, 240 fps çek';
    return '';
  }

  // ---- Olgunlaşma ----
  // Oturma boyu varsa Mirwald (PHV kartı), yoksa Moore ve ark. 2015. Yaş ya da cinsiyet eksikse tahmin edilmez.
  function moore(sex, age, height) {
    if (!(age > 0) || !(height > 0)) return null;
    if (sex === 'M') return -7.999994 + 0.0036124 * age * height;
    return sex === 'F' ? -7.709133 + 0.0042232 * age * height : null;
  }
  function maturity(ath, date) {
    const age = phvAgeAt(ath?.dateOfBirth, date);
    if (age > PHV_AGE_MAX || (age == null && ath?.ageCategory === 'Senior')) return { id: 'adult', text: 'Yetişkin', age };
    if (age == null) return { id: null, text: 'Doğum tarihi eksik', age };
    if (ath.sex !== 'M' && ath.sex !== 'F') return { id: null, text: 'Cinsiyet eksik', age };
    const own = phvLabel(ath);
    const height = phvRecords(ath).filter((r) => r.height != null && r.date <= date).at(-1)?.height;
    const off = own ? own.offset : moore(ath.sex, age, height);
    if (off == null) return { id: null, text: 'Boy ölçümü eksik', age };
    const s = phvStatus(off);
    return { id: s.id, text: s.tr, age, offset: +off.toFixed(1) };
  }

  // ---- Takım bağlamı: eşikler ve grup değerleri bir kez hesaplanır ----
  function team(athletes, ref) {
    const rows = (athletes || []).map((ath) => ({ ath, list: sessions(ath, ref), group: maturity(ath, ref) }));
    const te = {};
    for (const m of METRICS) {
      const diffs = rows
        .map(({ list }) => {
          const s = list.filter((x) => has(x.v[m.id]) && !doubt(m, x));
          for (let i = s.length - 1; i > 0; i--) {
            const gap = diffD(s[i - 1].date, s[i].date);
            if (gap >= OWN.from && gap <= OWN.to) return s[i].v[m.id] - s[i - 1].v[m.id];
          }
          return null;
        })
        .filter(has);
      if (diffs.length >= OWN.pairs) te[m.id] = sd(diffs) / Math.SQRT2;
    }
    return { rows, te, ref };
  }
  // Aynı olgunlaşma grubunun son bir yıldaki son değerleri. Gruba girilemiyorsa boş liste.
  function peers(ctx, group, m) {
    if (!group?.id) return [];
    return ctx.rows
      .filter((r) => r.group.id === group.id)
      .map((r) => r.list.filter((s) => has(s.v[m.id]) && !doubt(m, s)).at(-1))
      .filter((s) => s && diffD(s.date, ctx.ref) <= PEER_DAYS)
      .map((s) => s.v[m.id]);
  }
  function threshold(m, base, ctx, group) {
    const own = ctx.te[m.id];
    const mdc = own ? MDC * own : m.mdc || (MDC * m.cv * Math.abs(base)) / Math.SQRT2;
    const list = peers(ctx, group, m),
      swc = list.length >= PEERS ? 0.2 * sd(list) : 0;
    return { v: Math.max(mdc, swc), own: !!own, swc: swc > mdc };
  }

  // ---- Bağlam: hazırlık, ağrı, son 7 günün yükü ----
  const LEGS = ['knee', 'ankle', 'hip', 'hamstring', 'back'];
  function context(ath, date) {
    const r = athReadiness(ath, date),
      fresh = r && r.src === 'wellness' && r.age <= 1 ? r.score : null;
    const pain = athPainReports(ath, date).filter((p) => LEGS.includes(p.tag)),
      worst = pain.reduce((s, p) => Math.max(s, p.sev || 0), 0);
    const load = athLoadSum(ath, fmt(addD(parseD(date), -7)), fmt(addD(parseD(date), -1)));
    return { ready: fresh, tired: fresh != null && fresh < 2.5, pain, sore: worst >= 2, load };
  }

  // ---- Sağ–sol: yalnızca temas süresi. 1. ve 3. adım aynı ayaktır, ortalaması 2. adımla kıyaslanır ----
  function sideGap(r) {
    const c = (r.c || []).map(num);
    if (c.length < 3 || c.slice(0, 3).some((x) => !(x > 0)) || (r.front !== 0 && r.front !== 1)) return null;
    const d = c[1] - (c[0] + c[2]) / 2;
    // side: teması uzun olan ayak. front ilk basan ayaktır, 2. adım diğeridir.
    return { pct: (100 * Math.abs(d)) / mean(c.slice(0, 3)), side: d > 0 ? 1 - r.front : r.front, signed: r.front ? -d : d };
  }
  function asymmetry(ath, list, drop, pain) {
    const read = (s) => {
      const g = (s.runs || []).map(sideGap).filter(Boolean);
      if (!g.length) return null;
      const right = g.filter((x) => x.side === 1).length,
        side = right * 2 >= g.length ? 1 : 0,
        same = side ? right : g.length - right;
      const signed = mean(g.map((x) => (x.side ? x.pct : -x.pct)));
      return { side, pct: Math.abs(signed), steady: same >= 2 && same / g.length >= 2 / 3 };
    };
    const found = list.map(read).filter(Boolean),
      now = found.at(-1),
      before = found.at(-2);
    if (!now) return null;
    const jump = (ath.tests || [])
      .filter((t) => num(t.lateralCmj?.right) > 0 && num(t.lateralCmj?.left) > 0 && t.date <= list.at(-1).date)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .at(-1)?.lateralCmj;
    const [r, l] = jump ? [num(jump.right), num(jump.left)] : [];
    const weak = jump && Math.abs(r - l) / Math.max(r, l) > 0.05 ? (r < l ? 1 : 0) : null;
    const big = now.pct > 10,
      steady = now.steady && !!before?.steady && before.side === now.side,
      backed = drop || pain.length > 0 || weak === now.side;
    return { ...now, big, steady, backed, met: big + steady + !!backed };
  }

  // ---- Tek ölçümün kararı ----
  function judge(m, list, at, ctx, group, bad) {
    const cur = list[at],
      prev = list[at - 1];
    const why = doubt(m, cur);
    if (why) return { label: 'unsure', why, trust: 0 };
    if (!prev) return { label: 'first', trust: null };
    const d = cur.v[m.id] - prev.v[m.id],
      t = threshold(m, prev.v[m.id], ctx, group),
      out = { d, thr: t.v, own: t.own, ratio: Math.abs(d) / t.v };
    if (doubt(m, prev)) return { ...out, label: 'unsure', why: 'Önceki ölçüm güvenilir değil', trust: 0 };
    if (m.kind === 'video' && cur.protocol !== prev.protocol)
      return { ...out, label: 'unsure', why: 'Başlangıç duruşu öncekiyle aynı değil', trust: 0 };
    let trust = t.own ? 2 : 1;
    if (!t.own && m.weak) trust = 0;
    // Eşiğin hemen iki yanındaki sonuç bir basamak daha az güvenilir.
    if (out.ratio > 0.8 && out.ratio < 1.2) trust = Math.max(0, trust - 1);
    if (m.kind === 'video' && (cur.front == null || cur.front !== prev.front)) trust = Math.max(0, trust - 1);
    if (out.ratio <= 1 + 1e-9) return { ...out, label: 'same', trust };
    if (Math.sign(d) === m.better) return { ...out, label: 'up', trust };
    if (bad && (bad.tired || bad.sore))
      return { ...out, label: 'unsure', context: true, why: 'Bağlam: ' + (bad.sore ? 'ağrı' : 'yorgunluk'), trust: 0 };
    return { ...out, label: 'down', trust };
  }
  function row(ath, m, all, ctx, group) {
    const list = all.filter((s) => has(s.v[m.id])),
      n = list.length - 1;
    if (n < 0) return { m, id: m.id, label: null, status: null, history: [] };
    const cur = list[n],
      prev = list[n - 1],
      now = judge(m, list, n, ctx, group, context(ath, cur.date)),
      last = n > 0 ? judge(m, list, n - 1, ctx, group, context(ath, prev.date)) : null;
    const worse = (a, b) => (a - b) * m.better < 0;
    const out = {
      ...now,
      m,
      id: m.id,
      date: cur.date,
      cur: cur.v[m.id],
      prev: prev ? prev.v[m.id] : null,
      prevDate: prev?.date,
      parts: cur.parts?.[m.id],
      prevParts: prev?.parts?.[m.id],
      history: list.map((s) => ({ date: s.date, v: s.v[m.id] })),
    };
    const usable = now.label !== 'unsure';
    // Tek tek eşiği aşmayan ama iki testte birikip aşan düşüş.
    if (usable && now.label === 'same' && n > 1) {
      const old = list[n - 2],
        t = threshold(m, old.v[m.id], ctx, group).v;
      out.trend =
        !doubt(m, old) && worse(cur.v[m.id], prev.v[m.id]) && worse(prev.v[m.id], old.v[m.id]) &&
        Math.abs(cur.v[m.id] - old.v[m.id]) > t;
    }
    // Kişisel aralık: önceki en az iki değerin ortalaması ± eşik.
    const earlier = list.slice(0, n).filter((s) => !doubt(m, s)).map((s) => s.v[m.id]);
    if (usable && earlier.length > 1) {
      const base = mean(earlier),
        t = threshold(m, base, ctx, group).v;
      out.range = [base - t, base + t];
      out.outside = worse(cur.v[m.id], base) && Math.abs(cur.v[m.id] - base) > t ? Math.abs(cur.v[m.id] - base) / t : 0;
    }
    const group_ = usable ? peers(ctx, group, m) : [];
    if (group_.length >= PEERS) {
      out.median = mid(group_);
      out.peers = group_.length;
      const slower = group_.filter((x) => worse(x, cur.v[m.id])).length;
      out.low = m.kind === 'time' && slower / group_.length < 0.2 && worse(cur.v[m.id], out.median);
    }
    out.twice = now.label === 'down' && last?.label === 'down';
    return out;
  }

  // ---- Sporcunun tam sonucu ----
  function evaluate(ath, ctx) {
    const mine = ctx.rows.find((r) => r.ath === ath) || ctx.rows.find((r) => r.ath.id === ath.id);
    const list = mine ? mine.list : sessions(ath, ctx.ref),
      group = mine ? mine.group : maturity(ath, ctx.ref),
      last = list.at(-1);
    const rows = METRICS.map((m) => row(ath, m, list, ctx, group)),
      by = Object.fromEntries(rows.map((r) => [r.id, r]));
    const around = last ? context(ath, last.date) : null;
    const causes = rows.filter((r) => r.m.kind === 'video' && r.outside > 0),
      drop = rows.some((r) => r.m.kind === 'time' && r.label === 'down');
    const gap = last ? asymmetry(ath, list, drop, around.pain) : null;
    if (gap) by.contact.asym = gap;
    for (const r of rows) {
      r.status = null;
      const slow = (r.id === 't05' || r.id === 't10') && r.low && causes.length > 0;
      if (r.twice || slow) r.status = 'first';
      else if (r.label === 'down' || r.trend || (r.asym?.met >= 2 && r.label !== null)) r.status = 'watch';
      else if (r.label === 'up' || (r.label === 'same' && r.median != null && (r.cur - r.median) * r.m.better >= 0))
        r.status = 'ok';
      const size = Math.max(
        r.label === 'down' || r.trend ? r.ratio || 0 : 0,
        r.trend ? 1 : 0,
        slow ? Math.max(...causes.map((c) => c.outside)) : 0,
        r.status === 'watch' && r.asym?.met >= 2 ? r.asym.pct / 10 : 0,
      );
      r.score = size * r.m.weight * r.m.mod;
      r.reason = r.twice
        ? 'İki test üst üste geriledi'
        : slow
          ? 'Grubunun yavaş ucunda ve ' + causes[0].m.name.toLocaleLowerCase('tr') + ' kendi aralığının dışında'
          : r.label === 'down'
            ? 'Son testte eşiği aşan gerileme'
            : r.trend
              ? 'İki testte biriken düşüş eşiği aştı'
              : r.asym?.met >= 2
                ? 'Sağ–sol farkı izlenmeli'
                : '';
    }
    const top = priorities(ath, rows, by, group, last);
    const best = top[0]?.status || (rows.some((r) => r.status === 'ok') ? 'ok' : null);
    const lead = top[0]?.row || pick(rows);
    const result = {
      list, rows, by, group, last, top, lead,
      status: best,
      count: list.length,
      around,
      trust: lead?.trust ?? null,
      retest: last ? RETEST[best || 'ok'].map((w) => fmt(addD(parseD(last.date), 7 * w))) : null,
      weeks: RETEST[best || 'ok'],
    };
    result.text = sentence(result);
    result.parent = parentText(result);
    return result;
  }
  // Öncelik yoksa cümlenin konusu: gelişen ölçüm, yoksa 0–10 m, yoksa eldeki ilk sonuç.
  function pick(rows) {
    const seen = rows.filter((r) => r.label);
    return (
      seen.filter((r) => r.label === 'up').sort((a, b) => b.ratio * b.m.weight - a.ratio * a.m.weight)[0] ||
      seen.find((r) => r.context) ||
      seen.find((r) => r.id === 't10') ||
      seen[0] ||
      null
    );
  }
  function priorities(ath, rows, by, group, last) {
    const off = (r) => !!r && (r.label === 'down' || !!r.trend || r.outside > 0);
    const jumps = (ath.tests || [])
      .filter((t) => num(t.cmj) > 0 && last && t.date <= last.date)
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .map((t) => num(t.cmj));
    const best = jumps.length > 1 && jumps.at(-1) >= Math.max(...jumps.slice(0, -1)) - 3.66;
    const push = () => (off(by.hz) && best ? 'plyo' : 'sled');
    const code = (r) => {
      if (r.label !== 'down' && !r.trend && !r.outside && r.asym?.met >= 2) return r.asym.met > 2 ? 'unilateral' : 'find';
      if (r.id === 'contact') return push();
      if (r.id === 'trunk' || r.id === 'shin') return 'lean';
      if (r.id === 'hz') return off(by.contact) ? push() : 'find';
      if (r.id === 't1020' && by.t10.label && !off(by.t10) && !by.t10.low) return 'volume';
      if (off(by.contact)) return push();
      return off(by.trunk) || off(by.shin) ? 'lean' : 'find';
    };
    const rank = { first: 0, watch: 1 };
    const sorted = rows
      .filter((r) => r.status in rank)
      .sort(
        (a, b) =>
          rank[a.status] - rank[b.status] ||
          b.score - a.score ||
          (a.m.kind === 'time' ? 0 : 1) - (b.m.kind === 'time' ? 0 : 1),
      );
    const out = [];
    for (const r of sorted) {
      const c = code(r),
        same = out.find((x) => x.code === c);
      if (same) same.also.push(r.m.name);
      else out.push({ row: r, id: r.id, code: c, status: r.status, action: ACTIONS[c], also: [] });
    }
    for (const p of out) p.young = !!(p.action.young && group.age < 16);
    return out.slice(0, 3);
  }

  // ---- Metinler. Yapay zekâ kapalıyken ve yanıtı reddedilince bunlar kullanılır ----
  function sentence(r) {
    const x = r.lead;
    if (!x) return 'Henüz sprint ölçümü yok.';
    const now = x.m.name + ' ' + value(x.m, x.cur);
    if (x.label === 'first')
      return 'İlk ölçüm: ' + now + '. Değişimi görmek için aynı koşullarda ikinci bir test gerekiyor.';
    const size = change(x.m, x.d) + ', eşik ' + value(x.m, x.thr);
    if (x.status === 'first' && x.label !== 'down') return x.m.name + ' öncelikli: ' + x.reason.toLocaleLowerCase('tr') + '.';
    if (x.twice) return x.m.name + ' iki test üst üste geriledi (son değişim ' + size + ').';
    if (x.label === 'down') return x.m.name + ' gerçekten geriledi (' + size + '). Bir sonraki testte doğrula.';
    if (x.label === 'up') return x.m.name + ' gerçekten gelişti (' + size + ').';
    if (x.context)
      return x.m.name + ' geriledi görünüyor (' + change(x.m, x.d) + ') ama test günü ' +
        x.why.replace('Bağlam: ', '') + ' vardı. Karar vermeden tekrar test et.';
    if (x.label === 'unsure') return x.m.name + ' yorumlanamadı: ' + x.why.toLocaleLowerCase('tr') + '.';
    if (x.trend) return x.m.name + ' iki testtir azar azar geriliyor. Tek tek değişimler eşiğin altında, izle.';
    if (x.asym?.met >= 2) return 'Temas süresinde sağ–sol farkı izlenmeli. Tek başına karar verdirmez.';
    return x.m.name + ' değişimi (' + change(x.m, x.d) + ') ölçüm gürültüsü içinde. Gerçek bir gelişme ya da gerileme yok.';
  }
  // Az sayı, yalnız kendi gidişi. Kıyas, ağrı ve sakatlık sözü içermez.
  function parentText(r) {
    const x = r.by.t10.label ? r.by.t10 : r.by.t05.label ? r.by.t05 : null;
    if (!x) return '';
    const dist = x.id === 't10' ? '10 metreyi' : '5 metreyi';
    const lines = ['Son sprint testinde ' + dist + ' ' + show(x.cur) + ' saniyede koştu.'];
    if (x.label === 'first') lines.push('Bu ilk ölçümü, bundan sonraki gelişimini bu sonuca göre izleyeceğiz.');
    else if (x.label === 'up') lines.push('Önceki testine göre belirgin biçimde hızlandı.');
    else if (x.label === 'same') lines.push('Sonucu önceki testiyle aynı düzeyde.');
    else if (x.label === 'down') lines.push('Bu kez önceki testinin gerisinde kaldı. Nedenine birlikte bakıyoruz.');
    else lines.push('Bu testi daha uygun bir günde tekrarlayacağız.');
    const focus = {
      sled: 'ilk adımlarda daha güçlü itmeye',
      plyo: 'yerden daha çabuk ayrılmaya',
      lean: 'çıkışta yeri geriye doğru itmeye',
      volume: '10 metreden sonra hızlanmayı sürdürmeye',
      unilateral: 'iki bacağın dengeli çalışmasına',
    }[r.top[0]?.code];
    if (focus) lines.push('Önümüzdeki dönemde ' + focus + ' odaklanıyoruz.');
    lines.push('Bir sonraki test ' + r.weeks.join('–') + ' hafta sonra.');
    return lines.join(' ');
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
          esik: cut(x.thr, x.m),
          etiket: LABELS[x.label].text,
          durum: STATUS[x.status] || null,
        })),
      oncelikler: r.top.map((p) => ({ metrik_id: p.id, etiket: STATUS[p.status], oneri_kodu: p.code, oneri: p.action.title })),
      yeniden_test_hafta: r.weeks,
    };
  }
  const SYSTEM =
    'Sprint testi sonuçlarını Türkçe, sade ve kısa cümlelere dökersin. Kararı kurallar verdi, sen değiştirmezsin. ' +
    'Yalnızca verilen JSON içindeki sayıları kullan, yeni sayı üretme, yuvarlama. Nedensellik kurma, tahmin yürütme. ' +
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
    METRICS, LABELS, STATUS, TRUST, ACTIONS, SYSTEM, timeMDC: 0.094,
    metric, sessions, moore, maturity, team, threshold, peers, evaluate, sideGap, findings, check, stamp, show, value, change,
  };
})();
