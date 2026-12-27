const sprintNum = (v, n = 1) => (Number.isFinite(v) ? v.toFixed(n).replace('.', ',') : '—');
const sprintSize = (b) => sprintNum(b / 1048576, 2) + ' MiB';
const sprintSide = (k) => (k === 'side' ? 'Yandan' : 'Önden');
const sprintFoot = (k) => (k ? 'Sağ' : 'Sol');
const sprintEvent = { initial: 'Başlangıç desteği', on: 'İlk temas', off: 'Ayrılma' };
const sprintNearest = (frames, t) =>
  frames.reduce((best, f, i) => (Math.abs(f.t - t) < Math.abs(frames[best].t - t) ? i : best), 0);
function SprintStats({ report: r }) {
  return (
    <div className="sp-stats">
      {[
        ['İncelenen adım', r.count],
        ['Geçerli temas', r.valid],
        ['Ort. temas · ms', sprintNum(r.mean)],
        ['Ort. adım/sn', sprintNum(r.freq, 2)],
      ].map(
        ([title, value]) =>
          value !== '—' && (
            <div key={title}>
              {title}
              <strong>{value}</strong>
            </div>
          ),
      )}
    </div>
  );
}
const sprintAngleCols = [
  ['trunk', 'Gövde °', 'Kalçadan omuza, ileri zemine göre', 11],
  ['shin', 'Kaval °', 'Bilekten dize, ileri zemine göre', 27],
  ['diff', 'Fark °', 'Gövde − kaval', 23],
  ['knee', 'Diz °', 'Kalça–diz–bilek iç açısı', 25],
  ['hip', 'Kalça °', 'Omuz–kalça–diz iç açısı', 23],
];
const sprintDegrees = (x) => Number.isFinite(x) ? sprintNum(x) + '°' : '—';
const sprintStepCols = [
  ['contact', 'Temas ms', 'Aynı ayağın ayrılması − teması', 0],
  ['flight', 'Uçuş ms', 'Karşı temas − ayrılma', 0],
  ['hz', 'Adım/sn', '1 / adım aralığı (sn)', 2],
  ['length', 'Adım m', 'Ardışık ön ayak basışları arası', 2],
  ['placement', 'Basış m', 'Ön ayak − kalça izdüşümü', 2],
];
// Closed by default. Columns without a single value are left out.
function SprintTable({ report, seek }) {
  if (!report.count) return <p>Görünür ilk temas bulunamadı. Olayları elle işaretleyebilirsin.</p>;
  const cols = sprintStepCols.filter(([key]) => report.rows.some((r) => r[key] != null));
  // Without a time scale every step carries the same reason, the scale field already says so.
  const note = (r) => (r.reason === 'Zaman doğrulanmadı' ? '' : r.reason);
  const notes = report.rows.some(note);
  return (
    <details className="sp-more">
      <summary>Adım tablosu · {report.count} adım</summary>
      <div className="sp-scroll">
        <table>
          <thead>
            <tr>
              <th>Adım</th>
              <th>Ayak</th>
              <th title="Kaynak video zamanı">Temas sn</th>
              {cols.map(([key, label, help]) => (
                <th key={key} title={help}>
                  {label}
                </th>
              ))}
              {notes && <th>Kontrol</th>}
            </tr>
          </thead>
          <tbody>
            {report.rows.map((r, j) => (
              <tr key={j} onClick={() => seek(r.t)}>
                <td>
                  <button>{j + 1}</button>
                </td>
                <td>{sprintFoot(r.foot)}</td>
                <td>{sprintNum(r.t, 3)}</td>
                {cols.map(([key, , , digits]) => (
                  <td key={key}>{sprintNum(r[key], digits)}</td>
                ))}
                {notes && <td>{note(r)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
// Kinematic table. `weak` is the direction that needs work, `note` the source of the reference,
// `unevenText` reads (weaker side, other side). References and exercises come from the coach's own template.
const sprintKinGroups = [
  {
    phase: 'start',
    title: 'İvmelenme · 1. ve 2. adım',
    rows: [
      {
        key: 'trunk',
        title: 'Gövde açısı',
        at: 'Temas',
        help: 'Kalçadan omuza, dikeyden',
        ref: [56, 56],
        note: '¹',
        weak: -1,
        farText: 'Erken dikleşiyor',
        unevenText: (a) => a + 'da belirgin daha dik',
        fix: 'Kızak itiş, duvar drill',
      },
      {
        key: 'shin',
        title: 'Tibia açısı',
        at: 'Temas',
        help: 'Bilekten dize, dikeyden',
        ref: [41, 41],
        note: '¹',
        weak: -1,
        farText: 'Tibia dik kalıyor',
        unevenText: (a) => a + 'da belirgin daha dik',
        fix: 'Ayak bileği mobilitesi, tek bacak kuvvet testi',
        fixSide: (a) => a + ' ayak bileği mobilitesi, tek bacak kuvvet testi',
      },
      {
        key: 'split',
        title: 'Uyluklar arası açı',
        at: 'Ayrılma',
        help: 'İki uyluk arasındaki açı, taraf iten bacaktır',
        weak: -1,
        unevenText: (a, b) => a + ' itişte ' + b.toLowerCase() + ' uyluk geç',
        fix: 'A-march, dirençli diz sürme',
      },
    ],
  },
  {
    phase: 'max',
    title: 'Maksimum hız',
    rows: [
      {
        key: 'reach',
        title: 'KM–ayak açısı',
        at: 'Temas',
        help: 'Kütle merkezinden basan ayağın ortasına, dikeyden',
        ref: [16, 18],
        note: '²',
        weak: 1,
        farText: 'Overstride eğilimi',
        unevenText: (a) => a + ' ayak daha önde basıyor',
        fix: 'Wicket koşuları',
      },
      {
        key: 'swing',
        title: 'Serbest diz açısı',
        at: 'Karşı temas',
        help: 'Kalça–diz–bilek iç açısı, taraf havadaki bacaktır',
        ref: [62, 68],
        note: '²',
        weak: 1,
        farText: 'Toparlanma geç',
        unevenText: (a) => a + ' bacakta toparlanma geç',
        fix: 'Dribble, wicket',
      },
      {
        key: 'drive',
        title: 'Maks. uyluk fleksiyonu',
        at: 'Salınım',
        help: 'Uyluğun dikeyden öne en büyük açısı',
        ref: [63, 65],
        note: '²',
        weak: -1,
        farText: 'Ön mekanik sınırlı',
        unevenText: (a) => a + ' uyluk daha az yükseliyor',
        fix: 'Kalça fleksör kuvveti, A-skip',
      },
    ],
  },
];
const sprintLevels = [
  ['ok', 'Uygun'],
  ['watch', 'İzle'],
  ['first', 'Öncelik'],
];
// Top speed is not reached in short sprints, so its references only apply from 20 m unless the coach says so.
const sprintPhases = (meta) => ({ start: true, max: meta.distance >= 20, ...meta.phases });
function SprintKinematics({ report, scale, seek, who = [], phases, setPhases }) {
  const kin = report.kin;
  const groups = sprintKinGroups.map((g) => ({
    ...g,
    on: !!phases?.[g.phase],
    rows: g.rows.map((r) => ({ ...r, ...SprintMath.judge(kin?.[r.key], r.ref, r.weak) })),
  }));
  if (!groups.some((g) => g.rows.some((r) => r.v.some((x) => x != null)))) return null;
  const first = groups.flatMap((g) => (g.on ? g.rows : [])).filter((r) => r.level === 2).length;
  const [name, team] = who;
  return (
    <section className="sp-kin" aria-label="Kinematik Tablo">
      <div className="sp-kin-top">
        <h4>Kinematik Tablo</h4>
        {[
          ['Sporcu', name],
          ['Takım', team],
          ['Kayıt', kin.fps ? Math.round(kin.fps * (scale || 1)) + ' fps · 2D' : '2D'],
          ['Öncelik', first ? first + ' parametre' : 'Yok'],
        ].map(
          ([k, x]) =>
            x && (
              <div key={k}>
                {k}
                <b>{x}</b>
              </div>
            ),
        )}
      </div>
      <table>
        <thead>
          <tr>
            {['Parametre', 'Sağ', 'Sol', 'Fark', 'Referans', 'Durum', 'Yorum', 'Müdahale'].map((x) => (
              <th key={x} scope="col">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((g) => (
          <tbody key={g.phase}>
            <tr className="sp-kin-g">
              <th colSpan="8" scope="colgroup">
                <span>{g.title}</span>
                {!g.on && <em>Bu kayıtta yok, kıyaslanmadı</em>}
                {setPhases && (
                  <button
                    type="button"
                    aria-pressed={g.on}
                    aria-label={g.title + ' bu videoda var'}
                    onClick={() => setPhases({ [g.phase]: !g.on })}
                  >
                    Videoda {g.on ? 'var' : 'yok'}
                  </button>
                )}
              </th>
            </tr>
            {g.on &&
              g.rows.map((r) => {
                const [weak, other] = [r.side, 1 - r.side].map(sprintFoot);
                const [tone, label] = sprintLevels[r.level] || ['none', '—'];
                const text = r.uneven
                  ? r.unevenText(weak, other)
                  : r.far
                    ? r.farText
                    : r.v.every((x) => x == null)
                      ? 'Nokta veya olay eksik'
                      : r.diff == null
                        ? 'Tek taraf ölçüldü'
                        : 'Belirgin sapma yok';
                return (
                  <tr key={r.key}>
                    <th scope="row" title={r.help}>
                      {r.title}
                      <small>{r.at}</small>
                    </th>
                    {[1, 0].map((k) => (
                      <td key={k} data-l={sprintFoot(k)} className="n">
                        {r.v[k] == null ? (
                          '—'
                        ) : (
                          <button type="button" title="Videoda göster" onClick={() => seek(kin[r.key][k].t)}>
                            {r.v[k]}°
                          </button>
                        )}
                      </td>
                    ))}
                    <td data-l="Fark" className={'d' + (r.level === 2 ? ' first' : '')}>
                      {r.diff == null ? '—' : r.diff + '°'}
                    </td>
                    <td data-l="Referans" className="d">
                      {r.ref ? [...new Set(r.ref)].join('–') + '° ' + r.note : '—'}
                    </td>
                    <td className="s">
                      <i className={tone}>{label}</i>
                    </td>
                    <td className="c">{text}</td>
                    <td className="f">
                      {r.level ? (r.uneven && r.fixSide ? r.fixSide(weak) : r.fix) : '—'}
                    </td>
                  </tr>
                );
              })}
          </tbody>
        ))}
      </table>
      <details className="sp-more">
        <summary>Kaynak ve ölçüm notları</summary>
        <small>
        ¹ 5 elit sprinter, atalet sensörü, dikeyden ölçüm. ² Erkek üniversite takım sporcuları, 2D video.
        Referanslar norm değil, karşılaştırma noktasıdır.
        </small>
        <small>
        Gövde ve tibia dikeye göredir: 90° eksi videodaki gövde / kaval açısı. Sağ / sol: ölçülen, temas eden
        veya itiş yapan bacak. Maksimum hız değerleri her tarafın son 3 ölçümünün ortancasıdır. Sağ–sol farkı ya da referanstan sapma {SprintMath.margin}°'yi aşarsa İzle,
        ikisi birden aşarsa Öncelik. Yorum ve müdahale otomatik öneridir, karar antrenörün.
        </small>
      </details>
    </section>
  );
}
function SprintReview({ v, side, update, archived = false, jump, align, who, phases, setPhases, shared }) {
  const video = useRef(),
    canvas = useRef(),
    drag = useRef(),
    floorStart = useRef();
  const [time, setTime] = useState(0),
    [mode, setMode] = useState(''),
    [zoom, setZoom] = useState(1),
    [bones, setBones] = useState(true),
    [showAngles, setAngles] = useState(true),
    [fix, setFix] = useState(false),
    [metric, setMetric] = useState('trunk');
  const frames = v.frames || [],
    offset = archived ? v.offset : 0;
  const idx = frames.length ? sprintNearest(frames, time) : 0,
    f = frames[idx];
  const report = useMemo(
    () => (side && v.frames ? (archived ? v.report : SprintMath.report(v)) : null),
    [v, side, archived],
  );
  const seek = (t, linked = true) => {
    const el = video.current;
    if (!el || !Number.isFinite(t)) return;
    if (linked && align) align(t);
    el.pause();
    el.currentTime = Math.max(0, t - offset + 0.00001);
    setTime(t);
  };
  useEffect(() => {
    if (jump != null) seek(jump.t ?? jump, false);
  }, [jump, v.url]);
  useEffect(() => {
    const el = video.current;
    if (!el?.requestVideoFrameCallback) return;
    let handle;
    function sync(_, info) {
      setTime(info.mediaTime + offset);
      handle = el.requestVideoFrameCallback(sync);
    }
    handle = el.requestVideoFrameCallback(sync);
    return () => el.cancelVideoFrameCallback(handle);
  }, [v.url, offset]);
  function mark(foot, type) {
    if (!v.manual) return change([...v.events, { foot, type, i: idx }]);
    const t = video.current.currentTime;
    const next = frames.some((x) => x.t === t) ? frames : [...frames, { t, p: [] }].sort((a, b) => a.t - b.t);
    const events = v.events.map((e) => ({ ...e, i: next.indexOf(frames[e.i]) }));
    edit({
      frames: next,
      events: [...events, { foot, type, i: next.findIndex((x) => x.t === t) }].sort((a, b) => a.i - b.i),
    });
  }
  // Without a pose the marking tools are the whole job, so they start open.
  useEffect(() => {
    if (v.manual) setFix(true);
  }, [v.manual]);
  const near = f && Math.abs(time - f.t) < (archived ? 0.04 : 0.08);
  const currentAngles = useMemo(() => {
    if (!side || !showAngles || !near || f.multi || f.swap) return null;
    return [0, 1].map(k => SprintMath.angles(f, k, v.dir, v.ground[1]));
  }, [side, showAngles, near, f, v.dir, v.ground]);
  const selected = sprintAngleCols.find(([key]) => key === metric);
  const edit = (patch) => {
    const { events, ground, frames, threshold } = v;
    update({
      ...patch,
      undo: [...(v.undo || []).slice(-14), { events, ground, frames, threshold }],
      edits: [...(v.edits || []), { time, fields: Object.keys(patch) }],
    });
  };
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.lineWidth = Math.max(2, c.width / 350);
    function line(a, b, color) {
      if (!a || !b) return;
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(...a.slice(0, 2));
      ctx.lineTo(...b.slice(0, 2));
      ctx.stroke();
    }
    if (side && v.ground) line([0, v.ground[0]], [c.width, v.ground[0] + v.ground[1] * c.width], '#f9b955');
    if (!near) return;
    if (bones) {
      for (const [a, b] of [
        [11, 12],
        [23, 24],
        [11, 23],
        [12, 24],
        [11, 13],
        [13, 15],
        [12, 14],
        [14, 16],
        [23, 25],
        [25, 27],
        [24, 26],
        [26, 28],
        [27, 29],
        [28, 30],
        [29, 31],
        [30, 32],
      ]) {
        const visible = (i) => (f.p[i]?.[2] >= 0.55 ? f.p[i] : null);
        line(visible(a), visible(b), a % 2 ? '#d4ff1a' : '#58daff');
      }
    }
    if (currentAngles) {
      const size = Math.max(10, Math.min(c.width / 28, c.height / 16));
      ctx.font = 'bold ' + size + 'px sans-serif';
      ctx.textBaseline = 'middle';
      for (const k of [0, 1]) {
        const value = currentAngles[k][metric];
        if (!Number.isFinite(value)) continue;
        const anchor = f.p[selected[3] + k];
        const label = sprintFoot(k) + ' ' + selected[1].slice(0, -2) + ' ' + sprintDegrees(value);
        const width = ctx.measureText(label).width + size;
        const x = k ? c.width - width - size / 3 : size / 3;
        const y = size * 1.2;
        const color = k ? '#58daff' : '#d4ff1a';
        line([x + width / 2, y], anchor, color);
        ctx.fillStyle = '#111318eb';
        ctx.fillRect(x, y - size * .8, width, size * 1.6);
        ctx.fillStyle = color;
        ctx.fillText(label, x + size / 2, y);
      }
    }
  }, [v, f, bones, currentAngles, metric, selected, near, side]);
  function position(e) {
    const box = canvas.current.getBoundingClientRect();
    return [((e.clientX - box.left) * v.w) / box.width, ((e.clientY - box.top) * v.h) / box.height];
  }
  function start(e) {
    if (!mode || !f || !near) return;
    video.current.pause();
    const [x, y] = position(e);
    if (mode === 'floor') {
      if (!floorStart.current) {
        floorStart.current = [x, y];
        return;
      }
      const [a, b] = floorStart.current;
      if (Math.abs(x - a) < v.w * 0.1) return;
      const slope = (y - b) / (x - a),
        ground = [b - a * slope, slope];
      edit({ ground, events: SprintMath.detect(frames, ground, v.threshold) });
      floorStart.current = null;
      setMode('');
      return;
    }
    const n = f.p
      .map((p, i) => [i, Math.hypot(p[0] - x, p[1] - y)])
      .filter(([i]) => i >= 11)
      .sort((a, b) => a[1] - b[1])[0];
    if (n && n[1] < v.w * 0.08) {
      drag.current = n[0];
      canvas.current.setPointerCapture(e.pointerId);
    }
  }
  function finish(e) {
    if (drag.current == null) return;
    const p = f.p.slice();
    p[drag.current] = [...position(e), 1];
    drag.current = null;
    const changed = frames.slice();
    changed[idx] = { ...f, p };
    edit({ frames: changed });
  }
  function change(events) {
    edit({ events: events.sort((a, b) => a.i - b.i) });
  }
  const angles = !side && v.aligned && near && v.url ? SprintMath.front(f) : {};
  return (
    <div className="sp-view">
      {report && <SprintStats report={report} />}
      {v.url && (
        <>
          <div className="sp-scroll">
            <div style={{ position: 'relative', width: zoom * 100 + '%' }}>
              <video
                ref={video}
                src={v.url}
                controls
                playsInline
                muted
                preload="metadata"
                onLoadedMetadata={(e) => {
                  if (jump != null) seek(jump.t ?? jump, false);
                  else if (!archived && !v.duration)
                    update({
                      duration: e.target.duration,
                      end: Math.min(10, e.target.duration),
                      w: e.target.videoWidth,
                      h: e.target.videoHeight,
                    });
                }}
                onError={() => !archived && update({ error: 'Video açılamadı. H.264 MP4 deneyin.' })}
                onTimeUpdate={(e) => setTime(e.target.currentTime + offset)}
                onSeeked={(e) => setTime(e.target.currentTime + offset)}
              />
              {f && (
                <canvas
                  width={v.w}
                  height={v.h}
                  ref={canvas}
                  style={{ pointerEvents: mode ? 'auto' : 'none' }}
                  onPointerDown={start}
                  onPointerUp={finish}
                  onPointerCancel={() => (drag.current = null)}
                />
              )}
            </div>
          </div>
          {side && showAngles && frames.length > 0 && (
            <div className="sp-angle-readout">
              <div className="sp-angle-grid">
                <div><span>Taraf</span><b>Sol</b><b>Sağ</b></div>
                {sprintAngleCols.map(([key, title, help]) => (
                  <button key={key} type="button" title={help} aria-pressed={metric === key}
                    aria-label={title.slice(0, -2)} onClick={() => setMetric(key)}>
                    <span>{title.slice(0, -2)}</span>
                    {[0, 1].map(k => <b key={k}>{sprintDegrees(currentAngles?.[k][key])}</b>)}
                  </button>
                ))}
              </div>
              <small>{selected[2]}</small>
              {(!currentAngles || currentAngles.some(row => sprintAngleCols.some(([key]) => !Number.isFinite(row[key])))) &&
                <small>{!near ? 'Bu anda kayıtlı ölçüm yok.' : f.multi || f.swap
                  ? 'Kişi veya taraf belirsiz. Bu kareyi kontrol edin.'
                  : '— Gerekli noktalar bu karede yeterince görünmüyor.'}</small>}
            </div>
          )}
          <div className="sp-line">
            {frames.length > 0 &&
              [-1, 1].map((d) => (
                <button
                  key={d}
                  onClick={() => seek(frames[Math.max(0, Math.min(frames.length - 1, idx + d))].t)}
                >
                  {d < 0 ? 'Önceki' : 'Sonraki'} {archived ? 'işaret' : 'kare'}
                </button>
              ))}
            {[0.25, 0.5, 1].map((x) => (
              <button key={x} onClick={() => (video.current.playbackRate = x)}>
                {x}×
              </button>
            ))}
            <button onClick={() => setZoom(zoom === 1 ? 2 : 1)}>
              Yakınlaştır {zoom === 1 ? '2×' : '1×'}
            </button>
            <button aria-pressed={bones} onClick={() => setBones(!bones)}>
              İskelet
            </button>
            {side && (
              <button aria-pressed={showAngles} onClick={() => setAngles(!showAngles)}>
                {showAngles ? 'Açıları gizle' : 'Açıları göster'}
              </button>
            )}
            <b>{sprintNum(time, 3)} sn</b>
          </div>
          {archived && (
            <small>
              İskelet yalnızca kayıtlı işaretlerin yakınında gösterilir. İzleme kopyasında kare eşleşmesi
              yaklaşık olabilir.
            </small>
          )}
          {shared && v.frames && (
            <button disabled={!near} onClick={() => update({ anchor: f.t })}>
              Ortak olay · {sprintNum(v.anchor, 3)} sn
            </button>
          )}
          {!archived && v.frames && (
            <details
              className="sp-more"
              open={fix}
              onToggle={(e) => {
                setFix(e.currentTarget.open);
                if (!e.currentTarget.open) setMode('');
              }}
            >
              <summary>Elle düzelt</summary>
              <div className="sp-line">
                <button aria-pressed={mode === 'drag'} onClick={() => setMode(mode === 'drag' ? '' : 'drag')}>
                  Nokta sürükle
                </button>
                {side && (
                  <button
                    aria-pressed={mode === 'floor'}
                    onClick={() => {
                      floorStart.current = null;
                      setMode(mode === 'floor' ? '' : 'floor');
                    }}
                  >
                    Zemin için iki noktaya dokun
                  </button>
                )}
                <button
                  disabled={!v.undo?.length}
                  onClick={() =>
                    update({ ...v.undo.at(-1), undo: v.undo.slice(0, -1), edits: v.edits.slice(0, -1) })
                  }
                >
                  Geri al
                </button>
                {v.auto && (
                  <button disabled={!v.edits?.length} onClick={() => edit(v.auto)}>
                    Otomatik tahmine dön
                  </button>
                )}
              </div>
              {side && (
                <>
                  <label>
                    Temas eşiği · değişince olaylar yeniden bulunur
                    <input
                      type="range"
                      min=".015"
                      max=".15"
                      step=".005"
                      value={v.threshold}
                      onChange={(e) =>
                        edit({
                          threshold: +e.target.value,
                          events: SprintMath.detect(frames, v.ground, +e.target.value),
                        })
                      }
                    />
                  </label>
                  <div className="sp-line">
                    {[0, 1].flatMap((foot) =>
                      ['on', 'off'].map((type) => (
                        <button key={foot + type} disabled={!near && !v.manual} onClick={() => mark(foot, type)}>
                          {sprintFoot(foot)} · {sprintEvent[type]} ekle
                        </button>
                      )),
                    )}
                  </div>
                  <div className="sp-events">
                    {v.events.map((e, i) => (
                      <div className="sp-line" key={i}>
                        <button onClick={() => seek(frames[e.i].t)}>
                          {sprintEvent[e.type]} · {sprintNum(frames[e.i].t, 3)} sn
                        </button>
                        <button
                          title="Taraf değiştir"
                          onClick={() => change(v.events.map((x) => (x === e ? { ...x, foot: 1 - x.foot } : x)))}
                        >
                          {sprintFoot(e.foot)}
                        </button>
                        <button
                          disabled={!near}
                          onClick={() => change(v.events.map((x) => (x === e ? { ...x, i: idx } : x)))}
                        >
                          Bu kareye taşı
                        </button>
                        <button onClick={() => change(v.events.filter((x) => x !== e))}>Sil</button>
                      </div>
                    ))}
                  </div>
                  <label>
                    Adım uzunluğu için zemin ölçeği · metre/piksel, sabit kamera (isteğe bağlı)
                    <input
                      type="number"
                      step="any"
                      min="0"
                      defaultValue={v.metresPerPixel || ''}
                      onChange={(e) => update({ metresPerPixel: Math.max(0, +e.target.value) })}
                    />
                  </label>
                </>
              )}
            </details>
          )}
        </>
      )}
      {report && (
        <SprintKinematics
          report={report}
          scale={v.scale}
          seek={seek}
          who={who}
          phases={phases}
          setPhases={setPhases}
        />
      )}
      {report && <SprintTable report={report} seek={seek} />}
      {!side && v.frames && (
        <>
          <h4>Önden Görünüm · bağımsız 2B</h4>
          {!archived && (
            <label>
              <input
                type="checkbox"
                checked={!!v.aligned}
                onChange={(e) => update({ aligned: e.target.checked })}
              />{' '}
              Kamera hizasını doğruladım
            </label>
          )}
          <p>
            Gövde eğimi {sprintNum(angles.lean)}° · Omuz {sprintNum(angles.shoulders)}° · Kalça{' '}
            {sprintNum(angles.pelvis)}°
          </p>
          <small>
            Yalnızca hizalı ve görünür görüntüde ölçülür. Diz hattı, ayağın orta hattı geçişi, kol salınımı ve
            sağ-sol farklarını gözlemleyin.
          </small>
          <div className="sp-grid">
            {['Diz hattı', 'Orta hat geçişi', 'Kol salınımı', 'Sağ-sol farkı'].map((title, i) => (
              <label key={title}>
                {title}
                <select
                  disabled={archived}
                  value={v.observations?.[i] || ''}
                  onChange={(e) => update({ observations: { ...v.observations, [i]: e.target.value } })}
                >
                  <option value="">İncelenmedi</option>
                  {(i === 0 ? ['İçe', 'Hizada', 'Dışa'] : i === 1 ? ['Var', 'Yok'] : ['Benzer', 'Farklı'])
                    .concat('Belirsiz')
                    .map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                </select>
              </label>
            ))}
          </div>
          <textarea
            placeholder="Önden görünüm notları"
            readOnly={archived}
            value={v.notes || ''}
            onChange={(e) => update({ notes: e.target.value })}
          />
        </>
      )}
    </div>
  );
}
function sprintPack(v, side) {
  const {
    dir,
    scale,
    exact,
    ground,
    threshold,
    metresPerPixel,
    w,
    h,
    anchor,
    aligned,
    notes,
    edits,
    offset,
    start,
    end,
    observations,
  } = v;
  const events = v.events.map(({ i, ...e }) => ({ ...e, t: v.frames[i].t }));
  const report = side ? SprintMath.report(v) : undefined;
  const wanted = new Set(events.map((e) => e.t));
  // Frames behind the kinematic table keep their skeleton in the archive.
  for (const pair of Object.values(report?.kin || {}))
    if (Array.isArray(pair)) pair.forEach((x) => x && wanted.add(x.t));
  for (const change of edits || []) {
    if (change.fields.includes('frames') && v.frames.length)
      wanted.add(v.frames[sprintNearest(v.frames, change.time)].t);
  }
  if (anchor != null && v.frames.length) wanted.add(v.frames[sprintNearest(v.frames, anchor)].t);
  if (!side)
    for (let i = 0; i < v.frames.length; i += Math.ceil(v.frames.length / 24)) wanted.add(v.frames[i].t);
  const frames = v.frames
    .filter((f) => wanted.has(f.t))
    .map((f) => ({ ...f, p: f.p.map((p) => p.map((x) => +x.toFixed(3))) }));
  const quality = {
    irregularTime: !exact,
    multiplePeople: v.frames.some((f) => f.multi),
    overlap: v.frames.some((f) => f.overlap),
    sideUncertain: v.frames.some((f) => f.swap),
    repeated: v.frames.some((f) => f.duplicate),
  };
  const frontSamples = !side && aligned ? frames.map((f) => ({ t: f.t, ...SprintMath.front(f) })) : undefined;
  return {
    dir,
    scale,
    exact,
    ground,
    threshold,
    metresPerPixel,
    w,
    h,
    anchor,
    aligned,
    notes,
    edits,
    offset,
    start,
    end,
    frames,
    events,
    observations,
    quality,
    frontSamples,
    mirrored: !!v.mirrored,
    externalCopy: !!v.externalCopy,
    sourceDuration: v.duration,
    model: v.manual ? null : v.model,
    source: v.manual ? 'manual' : edits?.length ? 'edited' : 'automatic',
    report,
  };
}
function SprintDraft({ api, rights, done, cancel, who, owner, draft }) {
  const worker = useRef(),
    urls = useRef({}),
    lock = useRef(false),
    record = useRef(),
    sent = useRef({}),
    alive = useRef(true);
  const [views, setViews] = useState(() => {
      const open = {};
      for (const [k, v] of Object.entries(draft?.state.views || {})) {
        const file = draft.clips[k + '.file'];
        open[k] = { ...v, file, copy: draft.clips[k + '.copy'], url: URL.createObjectURL(file) };
        urls.current[k] = open[k].url;
      }
      return open;
    }),
    [meta, setMeta] = useState(
      draft?.state.meta || {
        date: fmt(new Date()),
        trial: 1,
        distance: 5,
        protocol: 'Ayakta',
        same: false,
        notes: '',
      },
    );
  const [busy, setBusy] = useState(''),
    [message, msg] = useState(''),
    [approved, approve] = useState(!!draft?.state.approved);
  const [jump, setJump] = useState({});
  const stop = () => {
    worker.current?.();
    worker.current = null;
  };
  // Everything on screen is saved to this browser as it changes, see SprintDrafts.
  const id = useRef(draft?.id || crypto.randomUUID()),
    latest = useRef(),
    stored = useRef(draft?.clips || {}),
    dirty = useRef(false),
    saving = useRef(Promise.resolve()),
    [disk, setDisk] = useState(draft ? 'ok' : '');
  latest.current = { views, meta, approved };
  const keep = () => (saving.current = saving.current.then(store));
  async function store() {
    const { views, meta, approved } = latest.current,
      open = Object.entries(views).filter(([, v]) => v);
    if (!dirty.current || !open.length) return;
    dirty.current = false;
    const state = { meta, approved, views: {} },
      now = {};
    for (const [k, { file, copy, url, ...v }] of open) {
      state.views[k] = v;
      now[k + '.file'] = file;
      if (copy) now[k + '.copy'] = copy;
    }
    // Clips are large, only those that changed are written.
    const clips = {};
    for (const slot of new Set([...Object.keys(now), ...Object.keys(stored.current)]))
      if (now[slot] !== stored.current[slot]) clips[slot] = now[slot] || null;
    const before = stored.current;
    stored.current = now;
    try {
      await SprintDrafts.save(
        {
          ...owner,
          id: id.current,
          updated: Date.now(),
          date: meta.date,
          distance: meta.distance,
          trial: meta.trial,
          ready: open.every(([, v]) => v.frames),
          size: Object.values(now).reduce((sum, clip) => sum + clip.size, 0),
        },
        state,
        clips,
      );
      setDisk('ok');
    } catch {
      stored.current = before;
      dirty.current = true;
      setDisk('fail');
    }
  }
  const fresh = useRef(true);
  useEffect(() => {
    if (fresh.current) {
      fresh.current = false;
      return;
    }
    dirty.current = true;
    const wait = setTimeout(keep, 500);
    return () => clearTimeout(wait);
  }, [views, meta, approved]);
  useEffect(() => {
    alive.current = true;
    const leave = () => document.visibilityState === 'hidden' && keep();
    document.addEventListener('visibilitychange', leave);
    return () => {
      alive.current = false;
      document.removeEventListener('visibilitychange', leave);
      keep();
      stop();
      Object.values(urls.current).forEach(URL.revokeObjectURL.bind(URL));
    };
  }, []);
  async function close() {
    await keep();
    if (
      dirty.current &&
      ['side', 'front'].some((k) => latest.current.views[k]) &&
      !confirm('Taslak bu cihaza kaydedilemedi. Kapatırsan video ve analiz silinir. Kapatılsın mı?')
    )
      return;
    cancel();
  }
  const patch = (key, p) => {
    approve(false);
    setViews((old) => ({ ...old, [key]: { ...old[key], ...p } }));
  };
  const resetUpload = () => {
    record.current = null;
    sent.current = {};
  };
  function choose(k, file) {
    if (
      file &&
      (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type) || file.size > 512 * 1048576)
    ) {
      msg('MP4, MOV veya WebM seçin. Üst sınır 512 MiB.');
      return;
    }
    resetUpload();
    setJump({});
    approve(false);
    msg('');
    if (urls.current[k]) URL.revokeObjectURL(urls.current[k]);
    const url = (urls.current[k] = file ? URL.createObjectURL(file) : '');
    setViews((old) => ({
      ...old,
      [k]: file ? { file, url, start: 0, dir: 1, threshold: 0.055, scale: 0 } : null,
    }));
    setMeta((m) => ({ ...m, same: false, checked: false }));
    // Ask the browser not to evict the clip, best effort.
    if (file) lmPersist().catch(() => {});
  }
  // Back to the range and direction fields with the same clip.
  function redo(k) {
    const v = views[k];
    if (v.edits?.length && !confirm('Elle yapılan düzeltmeler silinecek. Devam edilsin mi?')) return;
    resetUpload();
    approve(false);
    const { file, url, start, end, duration, w, h, dir, dirChosen, scale, mirrored } = v;
    const again = { file, url, start, end, duration, w, h, dir, dirChosen, scale, mirrored, threshold: 0.055 };
    setViews((old) => ({ ...old, [k]: again }));
    setMeta((m) => ({ ...m, same: false, checked: false }));
  }
  const keys = ['side', 'front'].filter((k) => views[k]);
  function run(k, v) {
    return new Promise((resolve) => {
      const w = new Worker('sprint-worker.js?v=tasks-1.5.0');
      function end(data) {
        w.terminate();
        worker.current = null;
        resolve(data);
      }
      worker.current = () => end({ cancelled: true });
      w.onerror = () => end({ error: 'Video işleyicisi başlatılamadı.' });
      w.onmessage = ({ data }) => {
        if (data.progress != null) setBusy(sprintSide(k) + ' · %' + Math.round(100 * data.progress));
        else end(data);
      };
      w.postMessage({ file: v.file, start: v.start, end: v.end });
    });
  }
  async function analyze() {
    if (lock.current) return;
    if (!views.side) {
      msg('Yandan video seçin.');
      return;
    }
    lock.current = true;
    msg('');
    try {
      for (const k of keys) {
        const v = views[k];
        if (v.frames && !v.manual) continue;
        if (v.manual) resetUpload();
        if (!(
          v.duration > 0 &&
          v.start >= 0 &&
          v.end <= v.duration &&
          v.end > v.start &&
          v.end - v.start <= 15
        )) {
          msg('Her video için en fazla 15 saniyelik geçerli aralık belirleyin.');
          return;
        }
        setBusy(sprintSide(k) + ' · Hazırlanıyor');
        const data = await run(k, v);
        if (data.cancelled) return;
        if (data.error) {
          patch(k, { error: data.error + ' · Tekrar deneyin veya görsel incelemeye geçin.' });
          continue;
        }
        const { frames, h } = data,
          ground = SprintMath.floor(frames, h);
        if (v.mirrored) {
          for (const { p } of frames) {
            for (let i = 11; i + 1 < p.length; i += 2) [p[i], p[i + 1]] = [p[i + 1], p[i]];
          }
        }
        const auto = {
          frames,
          ground,
          events: k === 'side' ? SprintMath.detect(frames, ground) : [],
          threshold: 0.055,
        };
        patch(k, {
          ...data,
          ...auto,
          original: false,
          externalCopy: false,
          dir: v.dirChosen ? v.dir : SprintMath.direction(frames, data.w) || v.dir,
          auto,
          exact: SprintMath.quality(frames),
          error: '',
          manual: false,
          edits: [],
          undo: [],
        });
      }
    } catch {
      msg('İşlem kesildi. Yeniden deneyin.');
    } finally {
      lock.current = false;
      setBusy('');
    }
  }
  const ready = views.side && keys.every((k) => views[k].frames);
  const files = {};
  if (ready)
    for (const k of keys) {
      const v = views[k];
      if (v.copy) files[k] = v.copy;
      else if (v.original) files[k] = v.file;
      if (v.copy && v.original) files[k + 'Original'] = v.file;
    }
  async function save() {
    if (lock.current) return;
    if (!rights.allowed) {
      msg('Video arşivleme izni doğrulanamadı.');
      return;
    }
    if (
      !meta.date ||
      meta.trial < 1 ||
      !Number.isInteger(meta.trial) ||
      !(meta.distance > 0) ||
      !meta.protocol.trim()
    ) {
      msg('Tarih, deneme, mesafe ve duruşu kontrol edin.');
      return;
    }
    if (meta.same && (!meta.checked || keys.some((k) => views[k].anchor == null))) {
      msg('Her iki ortak olayı işaretleyip eşleşmeyi doğrulayın.');
      return;
    }
    if (keys.some((k) => !files[k]) || Object.values(files).some((f) => f.size > 28 * 1048576)) {
      msg('Her açı için 28 MiB altında izleme kopyası veya izinli orijinal gerekli.');
      return;
    }
    const data = {
      ...meta,
      phases: sprintPhases(meta),
      approved,
      model: views.side.model || views.front?.model || null,
      algorithm: 'sprint-2d/1',
      views: Object.fromEntries(keys.map((k) => [k, sprintPack(views[k], k === 'side')])),
    };
    if (new Blob([JSON.stringify(data)]).size >= 300000) {
      msg('Rapor çok büyük. Daha kısa bir aralık seçin.');
      return;
    }
    lock.current = true;
    msg('');
    const upload = (record.current ||= crypto.randomUUID());
    try {
      for (const [slot, file] of Object.entries(files)) {
        if (sent.current[slot]) continue;
        const k = slot.startsWith('side') ? 'side' : 'front',
          name = sprintSide(k) + ' · ';
        setBusy(name + 'Yükleniyor');
        await api('put', { record: upload, slot, original: file === views[k].file }, file, () =>
          setBusy(name + 'Doğrulanıyor'),
        );
        sent.current[slot] = true;
      }
      setBusy('Doğrulanıyor');
      await api('finish', { record: upload }, data);
      // Archived, so the copy on this device has done its job.
      dirty.current = false;
      await SprintDrafts.remove(id.current).catch(() => {});
      if (alive.current) done(upload);
    } catch (e) {
      msg('Arşiv tamamlanmadı. ' + e.message);
    } finally {
      lock.current = false;
      setBusy('');
    }
  }
  function field(key, label, type = 'text') {
    return (
      <label>
        {label}
        <input
          type={type}
          value={meta[key]}
          onChange={(e) => {
            approve(false);
            setMeta({ ...meta, [key]: type === 'number' ? +e.target.value : e.target.value });
          }}
        />
      </label>
    );
  }
  return (
    <div>
      {!ready && (
        <>
          <p>
            Analiz cihazında yapılır, video ve ölçümler bu cihazda taslak olarak saklanır. Video yalnızca arşive
            kaydedersen ekibine açılır.
          </p>
          <small>MediaPipe Heavy · İlk kullanımda yaklaşık 31 MB indirilir. İşlem süresi cihaza göre değişir.</small>
          <details>
            <summary>Çekim rehberi</summary>Telefonu sabitleyin. Yandan koşu hattına dik, önden güvenli mesafede
            hatla hizalı çekin. Tek sporcu, tüm vücut ve ayakkabılar görünmeli. İyi ışık ve sabit yakınlaştırma
            kullanın. Tercihen 120–240 FPS orijinal kayıt seçin. Kare hızı doğruluğu garanti etmez.
          </details>
        </>
      )}
      <fieldset disabled={!!busy}>
        <div className="sp-grid">
          {field('date', 'Tarih', 'date')}
          {field('trial', 'Deneme', 'number')}
          {field('distance', 'Mesafe · m (5, 10 veya özel)', 'number')}
          {field('protocol', 'Başlangıç duruşu')}
        </div>
        {views.front && (
          <div className="sp-line">
            {[false, true].map((same) => (
              <button
                key={String(same)}
                aria-pressed={same === meta.same}
                onClick={() => {
                  approve(false);
                  setMeta({ ...meta, same, checked: false });
                }}
              >
                {same ? 'Aynı sprint, iki kamera' : 'Farklı sprintler'}
              </button>
            ))}
          </div>
        )}
        <div className="sp-line">
          {['side', 'front'].map((k) => (
            <label key={k} className="sp-file">
              {sprintSide(k)} video{' '}
              {views[k] ? 'değiştir' : k === 'side' ? 'seç · zorunlu' : 'seç · isteğe bağlı'}
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => {
                  if (e.target.files[0]) choose(k, e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
          ))}
          {views.front && <button onClick={() => choose('front', null)}>Ön videoyu kaldır</button>}
        </div>
        <div className="sp-pair">
          {keys.map((k) => {
            const v = views[k],
              side = k === 'side',
              analysed = v.frames && !v.manual,
              update = (p) => {
                patch(k, p);
                if ('anchor' in p || 'scale' in p) setMeta((m) => ({ ...m, checked: false }));
              };
            return (
              <div key={k}>
                {views.front && <h4>{sprintSide(k)}</h4>}
                {analysed && <button onClick={() => redo(k)}>Yeniden analiz et</button>}
                {!analysed && (
                  <>
                    <small>
                      {sprintSize(v.file.size)} · {v.w} × {v.h} · {sprintNum(v.duration, 2)} sn
                    </small>
                    <label>
                      <input
                        type="checkbox"
                        checked={!!v.mirrored}
                        disabled={!!v.frames}
                        onChange={(e) => update({ mirrored: e.target.checked })}
                      />{' '}
                      Aynalanmış görüntü · anatomik sağı ve solu değiştir
                    </label>
                  </>
                )}
                <div className="sp-grid">
                  {!analysed &&
                    ['start', 'end'].map((x, i) => (
                      <label key={x}>
                        {i ? 'Bitiş' : 'Başlangıç'} · sn
                        <input
                          type="number"
                          min="0"
                          step=".01"
                          value={v[x] ?? ''}
                          disabled={!!v.frames}
                          onChange={(e) => update({ [x]: +e.target.value })}
                        />
                      </label>
                    ))}
                  {side && (
                    <label>
                      Koşu yönünü kontrol edin
                      <select
                        value={v.dir}
                        onChange={(e) => update({ dir: +e.target.value, dirChosen: true })}
                      >
                        <option value="1">Sağa</option>
                        <option value="-1">Sola</option>
                      </select>
                    </label>
                  )}
                  <label>
                    Videonun yavaşlatma oranı
                    <select value={v.scale} onChange={(e) => update({ scale: +e.target.value })}>
                      {[0, 1, 2, 4, 8].map((x) => (
                        <option key={x} value={x}>
                          {x ? x + '×' + (x === 1 ? ' · normal hız' : '') : 'Bilinmiyor'}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                {!v.scale ? (
                  <small>
                    Temas süresi ve adım/sn için oranı seçin. Normal hız 1×, 240 FPS çekilip 30 FPS saklanan
                    ağır çekim 8×.
                  </small>
                ) : (
                  analysed && !v.exact && <small>Kareler eksik veya tekrarlı, süreler hesaplanmadı.</small>
                )}
                {v.error && (
                  <p role="alert">
                    {v.error}{' '}
                    {v.duration && !v.frames && (
                      <button
                        onClick={() =>
                          update({
                            frames: [],
                            events: [],
                            manual: true,
                            exact: false,
                            ground: [v.h, 0],
                            offset: 0,
                          })
                        }
                      >
                        Elle incele
                      </button>
                    )}
                  </p>
                )}
                {v.frames && (
                  <>
                    {v.frames.length > 0 && !v.frames.some((f) => f.p.length) && (
                      <p role="alert">
                        Sporcu algılanamadı. Anatomik ölçüm yok. Olayları elle işaretleyin veya kaydı
                        değiştirin.
                      </p>
                    )}
                    {v.frames.some((f) => f.multi || f.overlap || f.swap) && (
                      <p>
                        Kontrol gerekli · Kişi sayısını, ayak örtüşmesini ve sağ-sol eşleşmesini kontrol
                        edin.
                      </p>
                    )}
                  </>
                )}
                <SprintReview
                  key={v.url}
                  v={v}
                  side={side}
                  update={update}
                  jump={jump[k]}
                  who={who}
                  phases={sprintPhases(meta)}
                  shared={meta.same}
                  setPhases={(p) => {
                    approve(false);
                    setMeta((m) => ({ ...m, phases: { ...m.phases, ...p } }));
                  }}
                  align={
                    meta.same && meta.checked && v.anchor != null
                      ? (t) => {
                          const other = side ? 'front' : 'side',
                            target = views[other];
                          if (
                            target.anchor == null ||
                            !target.exact ||
                            !v.exact ||
                            !target.scale ||
                            !v.scale
                          )
                            return;
                          const synced = target.anchor + ((t - v.anchor) * target.scale) / v.scale;
                          if (synced >= target.start && synced <= target.end)
                            setJump({ [other]: { t: synced } });
                        }
                      : null
                  }
                />
                {v.frames && rights.allowed && (
                  <>
                    {(!v.copy || v.externalCopy) && (
                      <label>
                        {v.copy ? '' : 'İzleme kopyası üretilemedi. '}Aynı kaydın kesilmemiş, aynı hızda, sessiz
                        H.264 MP4 kopyası · en fazla 720p
                        <input
                          type="file"
                          accept="video/mp4"
                          onChange={(e) => {
                            const copy = e.target.files[0];
                            if (!copy) return;
                            if (copy.type !== 'video/mp4' || copy.size > 28 * 1048576) {
                              msg('En fazla 28 MiB MP4 seçin.');
                              return;
                            }
                            if (
                              !confirm(
                                'Kopyanın başlangıcı ve oynatma hızı kaynakla aynı mı? Zaman eşleşmesi buna bağlıdır.',
                              )
                            )
                              return;
                            resetUpload();
                            update({ copy, offset: 0, externalCopy: true, original: false });
                          }}
                        />
                      </label>
                    )}
                    {rights.original && (
                      <label>
                        <input
                          type="checkbox"
                          checked={!!v.original}
                          onChange={(e) => {
                            resetUpload();
                            update({ original: e.target.checked });
                          }}
                        />
                        {v.copy ? 'Orijinali de arşivle' : 'Orijinali arşivle'} (+{sprintSize(v.file.size)}, ses
                        ve üstveri içerebilir)
                      </label>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
        {(!ready || keys.some((k) => views[k].manual)) && (
          <button className="sp-main" onClick={analyze}>
            Analiz Et
          </button>
        )}
        {ready && (
          <>
            {meta.same && (
              <div className="sp-line">
                <button
                  disabled={views.side.anchor == null || views.front.anchor == null}
                  onClick={() =>
                    setJump({ side: { t: views.side.anchor }, front: { t: views.front.anchor } })
                  }
                >
                  Ortak olaya git
                </button>
                <label>
                  <input
                    type="checkbox"
                    disabled={views.side.anchor == null || views.front.anchor == null}
                    checked={!!meta.checked}
                    onChange={(e) => setMeta({ ...meta, checked: e.target.checked })}
                  />{' '}
                  Eşleşmeyi doğruladım
                </label>
              </div>
            )}
            <label>
              Antrenör Notları
              <textarea
                maxLength="2000"
                value={meta.notes}
                onChange={(e) => setMeta({ ...meta, notes: e.target.value })}
              />
            </label>
            {rights.allowed && (
              <>
                <label>
                  <input type="checkbox" checked={approved} onChange={(e) => approve(e.target.checked)} />{' '}
                  İşaretleri ve ölçümleri inceledim, onaylıyorum
                </label>
                <button className="sp-main" onClick={save}>
                  Videoları ve Analizi Kaydet
                </button>
              </>
            )}
          </>
        )}
      </fieldset>
      <div className="sp-line" aria-live="polite">
        {busy || message}
        {busy && worker.current && <button onClick={stop}>İptal</button>}
        <button disabled={!!busy} onClick={close}>
          Taslağı kapat
        </button>
        {disk === 'ok' && <small>Taslak bu cihazda kayıtlı</small>}
      </div>
      {disk === 'fail' && (
        <p role="alert">
          Taslak bu cihaza kaydedilemedi. Boş alan yetersiz olabilir veya tarayıcı gizli penceredir. Sayfadan
          çıkarsan video yeniden gerekir.
        </p>
      )}
    </div>
  );
}
function SprintArchive({ api, items, refresh, saved, loaded, who }) {
  const [pair, setPair] = useState([]),
    [open, setOpen] = useState([]),
    [error, setError] = useState(''),
    [busy, busySet] = useState(false);
  const urls = useRef([]),
    version = useRef(0);
  const release = () => {
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current = [];
  };
  useEffect(
    () => () => {
      version.current++;
      release();
    },
    [],
  );
  useEffect(() => {
    if (saved) inspect([saved], 'side');
  }, [saved]);
  async function inspect(ids, angle) {
    const rev = ++version.current;
    setError('');
    busySet(true);
    release();
    setOpen([]);
    try {
      const list = [];
      for (const record of ids) {
        const { summary, data } = await api('read', { record });
        const v = data.views[angle || 'side'];
        if (!v) throw Error('Bu açı iki kayıtta da bulunmalı.');
        if (angle) {
          if (!summary.files[angle]) throw Error('Video arşivde yok.');
          const blob = await api('watch', { record, slot: angle });
          if (rev !== version.current) return;
          v.url = URL.createObjectURL(blob);
          urls.current.push(v.url);
        }
        list.push({ record, summary, data, v });
      }
      if (rev === version.current) setOpen(list);
    } catch (e) {
      setError(e.message);
    } finally {
      busySet(false);
    }
  }
  async function remove(record, all) {
    if (
      !confirm(
        all
          ? 'Tüm videolar ve ölçümler kalıcı olarak silinsin mi?'
          : 'Orijinal dahil tüm video kopyaları silinsin mi? Ölçümler korunacak.',
      )
    )
      return;
    busySet(true);
    try {
      await api(all ? 'remove' : 'strip', { record });
      release();
      setOpen([]);
      setPair([]);
      refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      busySet(false);
    }
  }
  const [a, b] = open;
  const compatible =
    b &&
    a.data.protocol === b.data.protocol &&
    a.data.distance === b.data.distance &&
    a.data.algorithm === b.data.algorithm;
  const first = a?.v.report?.rows.find(
    (r) => r.valid && (!b || b.v.report?.rows.some((x) => x.valid && x.foot === r.foot)),
  );
  return (
    <>
      <div className="sp-line">
        <button disabled={busy || pair.length !== 2} onClick={() => inspect(pair, 'side')}>
          Karşılaştır
        </button>
        {pair.length === 2 && (
          <button disabled={busy} onClick={() => inspect(pair, 'front')}>
            Önden karşılaştır
          </button>
        )}
        {busy ? 'Açılıyor…' : error}
      </div>
      {items.length === 0 ? (
        loaded && <p>Bu sporcu için henüz sprint analizi yok.</p>
      ) : (
        <div className="sp-scroll">
          <table>
            <thead>
              <tr>
                {['Tarih', 'Mesafe', 'Deneme', 'Yandan izle', 'Önden izle', 'Durum', 'İncele'].map((x) => (
                  <th key={x}>{x}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {items.map((r) => (
                <tr key={r.id}>
                  <td>
                    <label>
                      <input
                        type="checkbox"
                        checked={pair.includes(r.id)}
                        disabled={!pair.includes(r.id) && pair.length >= 2}
                        onChange={(e) =>
                          setPair(
                            e.target.checked
                              ? [r.id, ...pair].sort(
                                  (x, y) =>
                                    items.findIndex((i) => i.id === y) - items.findIndex((i) => i.id === x),
                                )
                              : pair.filter((x) => x !== r.id),
                          )
                        }
                      />
                      {r.date}
                    </label>
                  </td>
                  <td>{r.distance} m</td>
                  <td>{r.trial}</td>
                  {['side', 'front'].map((k) => (
                    <td key={k}>
                      {r.files[k] ? (
                        <button disabled={busy} onClick={() => inspect([r.id], k)}>
                          İzle
                        </button>
                      ) : (
                        '—'
                      )}
                    </td>
                  ))}
                  <td>
                    {r.deleting ? 'Silme tamamlanmadı' : r.deleted ? 'Yalnız ölçümler' : 'Hazır'} ·{' '}
                    {r.approvedBy ? 'Onaylı' : 'Kontrol gerekli'}
                  </td>
                  <td>
                    <button disabled={busy} onClick={() => inspect([r.id])}>
                      İncele
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {b &&
        (!compatible ? (
          <p>Protokol, başlangıç duruşu, mesafe veya ölçüm tanımı farklı. Sayısal karşılaştırma kapalı.</p>
        ) : !first ? (
          <p>Ortak geçerli temas yok. Yalnızca görsel inceleme.</p>
        ) : (
          <div className="sp-scroll">
            <table>
              <thead>
                <tr>
                  <th>Ölçüm</th>
                  <th>Önceki</th>
                  <th>Güncel</th>
                  <th>Mutlak fark</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ['mean', 'Ort. temas ms'],
                  ['freq', 'Adım/sn'],
                  ['trunk', 'Gövde °'],
                  ['shin', 'Kaval °'],
                ].map(([key, title]) => {
                  const [x, y] = open.map(
                    ({ v }) =>
                      v.report[key] ?? v.report.rows.find((r) => r.foot === first.foot && r.valid)?.[key],
                  );
                  return (
                    <tr key={key}>
                      <td>{title}</td>
                      <td>{sprintNum(x, 2)}</td>
                      <td>{sprintNum(y, 2)}</td>
                      <td>{x != null && y != null ? sprintNum(Math.abs(x - y), 2) : '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ))}
      <div className="sp-pair">
        {open.map(({ record, v, data, summary }) => (
          <div key={record}>
            <h4>
              {data.date} · {data.distance} m · {data.protocol} · {v.report ? 'Yandan' : 'Önden'}
            </h4>
            <SprintReview
              archived
              v={v}
              side={!!v.report}
              who={who}
              phases={sprintPhases(data)}
              jump={first ? v.report.rows.find((r) => r.foot === first.foot && r.valid)?.t : v.anchor}
            />
            <small>
              {v.source !== 'manual' && (v.model || data.model) && <span>{v.model || data.model} · </span>}
              {v.source === 'automatic'
                ? 'Otomatik'
                : v.source === 'manual'
                  ? 'Elle işaretlendi'
                  : 'Elle düzeltilmiş'}{' '}
              · {summary.approvedBy ? 'Onaylı' : 'Kontrol gerekli'} ·{' '}
              {data.same ? 'Aynı sprint, iki kamera' : 'Bağımsız deneme'}
            </small>
            {data.views.front && v.report && (
              <details>
                <summary>Önden Görünüm · bağımsız ölçümler</summary>
                <SprintReview archived v={data.views.front} side={false} />
                <div className="sp-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Kaynak sn</th>
                        <th>Gövde °</th>
                        <th>Omuz °</th>
                        <th>Kalça °</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.views.front.frontSamples?.map((r) => (
                        <tr key={r.t}>
                          <td>{sprintNum(r.t, 3)}</td>
                          <td>{sprintNum(r.lean)}</td>
                          <td>{sprintNum(r.shoulders)}</td>
                          <td>{sprintNum(r.pelvis)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
            <p>Antrenör Notları · {data.notes || '—'}</p>
            {!b && (
              <div className="sp-line">
                {!summary.deleted && (
                  <button disabled={busy} onClick={() => remove(record, false)}>
                    Videoyu sil, ölçümleri koru
                  </button>
                )}
                <button disabled={busy} onClick={() => remove(record, true)}>
                  Tüm analizi sil
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
function SprintPanel({ ws, team, athlete, who }) {
  const [draft, setDraft] = useState(null),
    [drafts, setDrafts] = useState([]),
    [note, setNote] = useState(''),
    [items, setItems] = useState([]),
    [rights, setRights] = useState({}),
    [error, setError] = useState(''),
    [more, setMore] = useState(false),
    [saved, setSaved] = useState('');
  const abort = useRef(),
    rev = useRef(0);
  async function api(action, params = {}, body, verify) {
    const user = FB()?.auth()?.currentUser;
    if (!ws || team == null || athlete == null || !user || user.isAnonymous)
      throw Error('Arşiv için takım hesabıyla oturum açın.');
    const signal = abort.current.signal;
    const headers = {
      Authorization: 'Bearer ' + (await user.getIdToken()),
      'X-Sprint': JSON.stringify({
        ws: String(ws),
        team: String(team),
        athlete: String(athlete),
        action,
        ...params,
      }),
      'Content-Type': body instanceof Blob ? body.type : 'application/json',
    };
    const endpoint = 'https://europe-west1-periodization-planner.cloudfunctions.net/sprintArchive';
    if (verify)
      return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', endpoint);
        for (const [k, x] of Object.entries(headers)) xhr.setRequestHeader(k, x);
        xhr.upload.onload = verify;
        xhr.responseType = 'json';
        xhr.onload = () =>
          xhr.status === 200 && xhr.response?.ok
            ? resolve()
            : reject(Error(xhr.response?.error || 'Yükleme başarısız.'));
        xhr.onerror = xhr.onabort = xhr.ontimeout = () => reject(Error('Aktarım kesildi. Tekrar deneyin.'));
        xhr.timeout = 135000;
        const cancel = () => xhr.abort();
        if (signal.aborted) return reject(Error('İptal'));
        signal.addEventListener('abort', cancel, { once: true });
        xhr.onloadend = () => signal.removeEventListener('abort', cancel);
        xhr.send(body);
      });
    const res = await fetch(endpoint, {
      method: 'POST',
      signal,
      cache: 'no-store',
      headers,
      body: JSON.stringify(body || {}),
    });
    if (!res.ok) throw Error((await res.json().catch(() => ({}))).error || 'Arşive erişilemedi.');
    return action === 'watch' ? res.blob() : res.json();
  }
  async function refresh(cursor) {
    const id = ++rev.current;
    try {
      const r = await api('list', { cursor });
      if (id !== rev.current) return;
      setError('');
      setRights(r);
      setMore(r.items.length === 12);
      setItems((old) => (cursor ? [...old, ...r.items] : r.items));
    } catch {
      if (id !== rev.current) return;
      setError('Arşiv bağlantısı veya takım yetkisi doğrulanamadı. Cihazda inceleme yapabilirsiniz.');
      setRights({});
    }
  }
  const uid = FB()?.auth()?.currentUser?.uid || '',
    owner = { uid, scope: JSON.stringify([uid, ws, team, athlete].map(String)) };
  const listDrafts = () =>
    SprintDrafts.list(owner.scope).then(
      (l) => abort.current.signal.aborted || setDrafts(l),
      () => {},
    );
  async function resume(id) {
    setNote('Taslak açılıyor…');
    try {
      const found = await SprintDrafts.load(id);
      if (abort.current.signal.aborted) return;
      setSaved('');
      setDraft(found);
      setNote('');
    } catch (e) {
      setNote(e.message || 'Taslak açılamadı.');
    }
  }
  async function discard(id) {
    if (!confirm('Taslak, videosu ve ölçümleriyle bu cihazdan silinsin mi?')) return;
    await SprintDrafts.remove(id).catch(() => setNote('Taslak silinemedi.'));
    listDrafts();
  }
  useEffect(() => {
    abort.current = new AbortController();
    refresh();
    listDrafts();
    return () => {
      rev.current++;
      abort.current.abort();
    };
  }, []);
  return (
    <section className="sprint-panel">
      <div className="sp-line">
        <h3>Sprint Analizi</h3>
        {!draft && (
          <button
            className="sp-main"
            onClick={() => {
              setSaved('');
              setNote('');
              setDraft({});
            }}
          >
            Yeni Analiz
          </button>
        )}
      </div>
      {error ? (
        <p>
          {error} <button onClick={() => refresh()}>Tekrar dene</button>
        </p>
      ) : (
        rights.allowed === false && <p>Takım arşivi bu sporcu için kapalı. Analizler bu cihazda taslak olarak saklanır.</p>
      )}
      {draft ? (
        <SprintDraft
          api={api}
          rights={rights}
          who={who}
          owner={owner}
          draft={draft.id ? draft : null}
          cancel={() => {
            setDraft(null);
            listDrafts();
          }}
          done={(id) => {
            setDraft(null);
            setSaved(id);
            refresh();
            listDrafts();
          }}
        />
      ) : (
        <>
          {drafts.length > 0 && (
            <div className="sp-drafts">
              <h4>Bu cihazdaki taslaklar</h4>
              {drafts.map((d) => (
                <div key={d.id}>
                  <button onClick={() => resume(d.id)}>
                    <b>
                      {d.date} · {d.distance} m · Deneme {d.trial}
                    </b>
                    <small>
                      {d.ready ? 'Analiz hazır' : 'Analiz bekliyor'} · {sprintSize(d.size)}
                    </small>
                    <span>Devam et</span>
                  </button>
                  <button aria-label={d.date + ' taslağını sil'} onClick={() => discard(d.id)}>
                    Sil
                  </button>
                </div>
              ))}
            </div>
          )}
          {note && <p role="status">{note}</p>}
          {saved && <p>Analiz kaydedildi · Arşiv hazır</p>}
          <SprintArchive
            api={api}
            items={items}
            refresh={refresh}
            saved={saved}
            loaded={!!rights.items}
            who={who}
          />
          {more && <button onClick={() => refresh(items.at(-1).sort)}>Daha eski kayıtlar</button>}
        </>
      )}
    </section>
  );
}
