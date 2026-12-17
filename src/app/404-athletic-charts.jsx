const apFmt = (x) => (Number.isFinite(x) ? Number(x.toFixed(2)).toLocaleString('tr-TR') : '—');
const apRaw = (r) => (r?.cur ? apFmt(r.v) + ' ' + r.u : '—');
const apPct = (p) => (p == null ? '—' : 'P' + apFmt(p));
const apDelta = (r) =>
  r?.change == null
    ? '—'
    : (r.change > 0 ? '+' : '') +
      apFmt(r.change) +
      (apSign(r.direction) ? '%' : r.u === '%' ? ' puan' : ' ' + r.u);
const apTone = (p) => (p == null ? '' : p >= 75 ? 'positive' : p < 25 ? 'negative' : '');
const AP_SCOPES = {
  team: 'Mevcut takım',
  age: 'Yaş kategorisi',
  position: 'Pozisyon grubu',
  club: 'Kulüp içi',
  past: 'Geçmiş sezon',
  custom: 'Özel grup',
};
const AP_BASES = {
  prev: 'Önceki test',
  first: 'İlk test',
  season: 'Sezon başlangıcı',
  day: 'Belirli tarih',
  mean: 'Dönem ortalaması',
  best: 'Kişisel en iyi',
};
const AP_LEVELS = { high: 'Birincil', medium: 'İkincil', low: 'Koruma' };
function ApSelect({ label, options, value, onChange }) {
  return (
    <label>
      {label}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        {Object.entries(options).map(([k, v]) => (
          <option value={k} key={k}>
            {v}
          </option>
        ))}
      </select>
    </label>
  );
}
function ApForm({ fields, initial = {}, submit = 'Kaydet', save, validate }) {
  const [error, setError] = useState('');
  return (
    <form
      className="apd-fields"
      onSubmit={(e) => {
        e.preventDefault();
        const d = Object.fromEntries(new FormData(e.currentTarget));
        const err = validate?.(d);
        setError(err || '');
        if (!err) save(d, e.currentTarget);
      }}
    >
      {fields.map(([k, label, type = 'text', required = false]) => (
        <label key={k}>
          {label}
          {typeof type === 'object' ? (
            <select name={k} defaultValue={initial[k] ?? Object.keys(type)[0]} required={required}>
              {Object.entries(type).map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </select>
          ) : (
            <input
              name={k}
              defaultValue={initial[k] ?? ''}
              type={type}
              required={required}
              step={type === 'number' ? 'any' : undefined}
            />
          )}
        </label>
      ))}
      <button className="btn sm">{submit}</button>
      {error && (
        <span role="alert" className="negative">
          {error}
        </span>
      )}
    </form>
  );
}
function ApBar({ value, tone }) {
  return value == null ? null : (
    <div className={'apd-track ' + (tone || '')}>
      <i style={{ width: Math.max(0, Math.min(100, value)) + '%' }} />
    </div>
  );
}
function ApBars({ caps, pick }) {
  return caps.map(({ id, name, r }) => (
    <button type="button" key={id} className="apd-line" disabled={!r} onClick={() => pick(r)}>
      <strong>{name}</strong>
      <b className={apTone(r?.p)}>
        {apPct(r?.p)} {r?.p != null && apClass(r.p)}
      </b>
      <ApBar value={r?.p} tone={apTone(r?.p)} />
      <small>
        {r?.cur
          ? r.tr + ' · ' + apRaw(r) + ' · Δ ' + apDelta(r) + ' · ' + r.status
          : r
            ? r.tr + ' · ' + r.status
            : 'Değerlendirme yapılmadı'}
      </small>
    </button>
  ));
}
function ApMap({ caps, pick }) {
  const [prior, setPrior] = useState(false);
  const valid = caps.filter((c) => c.r?.p != null),
    prev = valid.every((c) => c.r.old != null);
  if (valid.length < 3)
    return (
      <>
        <p>Radar için en az üç geçerli eksen gerekir.</p>
        <ApBars caps={caps.filter((c) => c.r?.cur)} pick={pick} />
      </>
    );
  const xy = (i, p) => {
    const angle = (2 * Math.PI * i) / valid.length;
    return [180 + 1.25 * p * Math.sin(angle), 166 - 1.25 * p * Math.cos(angle)];
  };
  const polygon = (get, color, fill = 'none', dash = '') => (
    <polygon
      points={valid.map((c, i) => xy(i, get(c.r)).join(',')).join(' ')}
      stroke={color}
      strokeWidth="1.6"
      strokeDasharray={dash}
      fill={fill}
    />
  );
  return (
    <>
      <svg viewBox="0 0 360 336" aria-label="Yüzdelik sıralama, 0–100">
        {[25, 75, 100].map((p) => (
          <g key={p}>{polygon(() => p, 'var(--border2)')}</g>
        ))}
        {polygon(() => 50, '#9299a5', 'none', '4 4')}
        {prior && prev && polygon((r) => r.old, '#da922f', 'none', '2 3')}
        {polygon((r) => r.p, '#388afa', '#388afa26')}
        {valid.map(({ id, name, r }, i) => {
          const [x, y] = xy(i, 100),
            [a, b] = xy(i, r.p),
            [tx, ty] = xy(i, 115);
          return (
            <g
              key={id}
              role="button"
              tabIndex={0}
              aria-label={name}
              onClick={() => pick(r)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') pick(r);
              }}
            >
              <title>
                {name} · {r.tr} · {apRaw(r)} · {apPct(r.p)} · N={r.sample.length} · {r.cur.date}
              </title>
              <line x1="180" y1="166" x2={x} y2={y} stroke="var(--border2)" />
              <line x1="180" y1="166" x2={x} y2={y} stroke="transparent" strokeWidth="16" />
              <circle cx={a} cy={b} r="4" fill="#388afa" />
              <text x={tx} y={ty + 4} textAnchor="middle" fill="currentColor" fontSize="11">
                {r.st || r.id}
              </text>
            </g>
          );
        })}
      </svg>
      <small>Mavi · güncel P | Kesikli gri · P50 | Ölçek 0–100</small>
      {prev && (
        <label>
          <input type="checkbox" checked={prior} onChange={(e) => setPrior(e.target.checked)} /> Önceki sonuçlar ·
          aynı dağılımda
        </label>
      )}
    </>
  );
}
function ApTrend({ r, goals }) {
  const [opts, set] = useState({ base: true, best: true, goal: true, avg: false, band: false });
  const s = r.s;
  if (!s.length) return <p>Henüz geçerli ölçüm yok.</p>;
  const values = s.map((x) => x.v),
    datasets = [];
  const line = (label, data, borderColor, extra = {}) =>
    datasets.push({
      label,
      data,
      borderColor,
      backgroundColor: borderColor,
      pointRadius: 0,
      borderWidth: 1,
      borderDash: [4, 3],
      ...extra,
    });
  const ref = (k, label, v, color) => {
    if (opts[k] && v != null)
      line(
        label,
        values.map(() => v),
        color
      );
  };
  ref('base', 'Referans', r.base, '#9299a5');
  ref('best', 'En iyi', r.best, '#16b889');
  const g = goals.find((x) => x.metric === r.id && x.status === 'active' && (!x.key || x.key === r.cur.key));
  if (g) {
    ref('goal', 'Hedef', apNumber(g.target), '#448aff');
    if (g.mode !== 'value') ref('goal', 'Üst sınır', apNumber(g.upper), '#448aff');
  }
  if (opts.avg && s.length >= 3)
    line(
      '3 ölçüm',
      values.map((v, i) => (i < 2 ? null : (v + values[i - 1] + values[i - 2]) / 3)),
      '#e89a32'
    );
  if (opts.band && r.rel.mdc != null && r.base != null) {
    line(
      '−MDC',
      values.map(() => r.base - r.rel.mdc),
      '#9996'
    );
    line(
      '+MDC',
      values.map(() => r.base + r.rel.mdc),
      '#9996',
      { fill: '-1', backgroundColor: '#9992' }
    );
  }
  line(r.tr + ' ' + r.u, values, '#388afa', { pointRadius: 3, borderWidth: 2, borderDash: [] });
  return (
    <>
      <div className="apd-chart">
        <ChartC
          type="line"
          chartData={{ labels: s.map((x) => fd(x.date)), datasets }}
          options={{
            maintainAspectRatio: false,
            animation: false,
            plugins: { datalabels: { display: false }, legend: { display: false } },
          }}
        />
      </div>
      <div className="apd-tools">
        {Object.entries({
          base: 'Referans',
          best: 'En iyi',
          goal: 'Hedef',
          avg: '3 ölçüm ort.',
          band: '±MDC',
        }).map(([k, l]) => (
          <label key={k}>
            <input
              type="checkbox"
              checked={opts[k]}
              disabled={
                {
                  base: r.base == null,
                  best: r.best == null,
                  goal: !g,
                  avg: s.length < 3,
                  band: !r.rel.mdc || r.base == null,
                }[k]
              }
              onChange={() => set({ ...opts, [k]: !opts[k] })}
            />
            {l}
          </label>
        ))}
      </div>
      <div className="apd-four">
        {[
          ['Başlangıç', apFmt(s[0].v)],
          ['Güncel', apRaw(r)],
          ['En iyi', apFmt(r.best)],
          ['Toplam Δ', apDelta({ ...r, change: s.length > 1 ? apChange(r.v, s[0].v, r.direction) : null })],
        ].map(([k, v]) => (
          <div key={k}>
            <small>{k}</small>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
    </>
  );
}
const AP_GOAL_STATUS = {
  active: 'Devam ediyor',
  done: 'Tamamlandı',
  pause: 'Askıya alındı',
  review: 'Yeniden değerlendirme gerekli',
  archive: 'Arşivlendi',
};
function ApGoals({ rows, r, data, update, now }) {
  const goals = data.goals || [];
  const editor = (row, g) => (
    <ApForm
      key={g?.id || row.id}
      initial={g || { start: row.v, begin: row.cur?.date || now }}
      fields={[
        ['name', 'Hedef adı', 'text', true],
        [
          'mode',
          'Tür',
          { ...(apSign(row.direction) ? { value: 'Performans' } : {}), range: 'Aralık', hold: 'Koruma' },
        ],
        ['start', 'Başlangıç', 'number', true],
        ['target', 'Hedef / alt sınır', 'number', true],
        ['upper', 'Üst sınır', 'number'],
        ['begin', 'Başlangıç tarihi', 'date', true],
        ['end', 'Bitiş tarihi', 'date', true],
        ['reason', 'Gerekçe'],
        ['coach', 'Sorumlu antrenör'],
        ['status', 'Durum', AP_GOAL_STATUS],
      ]}
      validate={(d) =>
        d.end < d.begin
          ? 'Tarih sırasını kontrol edin.'
          : d.mode === 'value'
            ? (d.target - d.start) * apSign(row.direction) <= 0
              ? 'Hedef yönünü ve başlangıcı kontrol edin.'
              : ''
            : !d.upper || +d.upper < +d.target
              ? 'Geçerli bir üst sınır girin.'
              : ''
      }
      save={(d, form) => {
        const item = {
          ...g,
          ...d,
          id: g?.id || uid(),
          metric: row.id,
          unit: g?.unit || row.u || '',
          key: g?.key || row.cur?.key || '',
        };
        update((a) => ({
          goals: g ? a.goals.map((x) => (x.id === g.id ? item : x)) : [item, ...(a.goals || [])],
        }));
        form.closest('details').open = false;
      }}
    />
  );
  const card = (g) => {
    const row = rows.find((x) => x.id === g.metric);
    if (!row) return <p key={g.id}>{g.name} · Test tanımı yok</p>;
    const progress = apProgress(
      row.usable && (!g.unit || g.unit === row.u) && row.cur.date >= g.begin && (!g.key || row.cur.key === g.key)
        ? row.v
        : null,
      g,
      row.direction
    );
    const { pct, inside, left } = progress,
      days = apDays(now, g.end);
    const label =
      g.status !== 'active'
        ? AP_GOAL_STATUS[g.status]
        : pct > 100
          ? 'Hedef aşıldı'
          : pct === 100
            ? 'Hedefe ulaşıldı'
            : days < 0
              ? 'Süresi doldu'
              : left == null
                ? 'Yeniden değerlendirme gerekli'
                : pct < 0
                  ? 'Başlangıcın gerisinde'
                  : inside != null
                    ? inside
                      ? 'Aralıkta'
                      : 'Aralık dışında'
                    : 'Devam ediyor';
    return (
      <details key={g.id}>
        <summary>
          {g.name} · {row.tr} · {pct != null ? apFmt(pct) + '% · ' : ''}
          {label}
          <ApBar value={pct} />
          <small>
            {g.start} → {apRaw(row)} / {g.target}
            {g.mode !== 'value' ? '–' + g.upper : ''} {row.u} · Kalan {apFmt(left)} {row.u} · {fd(g.end)} ·{' '}
            {Math.max(0, days)} gün
          </small>
        </summary>
        {editor(row, g)}
      </details>
    );
  };
  return (
    <>
      <small>İlerleme yalnızca bireysel hedefe olan mesafeyi gösterir.</small>
      <details open={!goals.length}>
        <summary>
          + Hedef ekle · {r.tr} ({r.u})
        </summary>
        {editor(r)}
      </details>
      {goals.filter((g) => g.status !== 'archive').map(card)}
      {goals.some((g) => g.status === 'archive') && (
        <details>
          <summary>Arşiv</summary>
          {goals.filter((g) => g.status === 'archive').map(card)}
        </details>
      )}
    </>
  );
}
