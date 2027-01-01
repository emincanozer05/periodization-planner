const sprintNum = (v, n = 1) => (Number.isFinite(v) ? v.toFixed(n).replace('.', ',') : '—');
const sprintSize = (b) => sprintNum(b / 1048576, 2) + ' MiB';
const sprintSide = (k) => (k === 'side' ? 'Yandan' : 'Önden');
const sprintDistances = [5, 10, 20, 30];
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
  ['trunk', 'Gövde °', 'Omuz–kalça doğrusu ile dikey arası, öne eğim artı', 11],
  ['shin', 'Tibia °', 'Diz–ayak bileği doğrusu ile dikey arası, öne eğim artı', 27],
  ['diff', 'Fark °', 'Gövde − tibia', 23],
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
// Detail layer: angles as measured, no reference and no left–right verdict. A single camera sees one side
// better than the other, so a difference between the sides is not a finding.
const sprintKinGroups = [
  {
    phase: 'start',
    title: 'İvmelenme · 1. ve 2. adım',
    rows: [
      ['trunk', 'Gövde açısı', 'Temas · eski yöntem', 'Kalçadan omuza, dikeyden. Sonuç tablosunda kopuş anı kullanılır'],
      ['shin', 'Kaval açısı', 'Temas · eski yöntem', 'Bilekten dize, dikeyden. Sonuç tablosunda yataydan ölçülür'],
      ['split', 'Uyluklar arası açı', 'Ayrılma', 'İki uyluk arasındaki açı, taraf iten bacaktır'],
    ],
  },
  {
    phase: 'max',
    title: 'Uçan bölge · en az 30 m koridor',
    rows: [
      ['reach', 'KM–ayak açısı', 'Temas', 'Kütle merkezinden basan ayağın ortasına, dikeyden'],
      ['swing', 'Serbest diz açısı', 'Karşı temas', 'Kalça–diz–bilek iç açısı, taraf havadaki bacaktır'],
      ['drive', 'En büyük uyluk fleksiyonu', 'Salınım', 'Uyluğun dikeyden öne en büyük açısı'],
    ],
  },
];
// Top speed is not reached in a short hall, so its rows stay off below 30 m unless the coach says otherwise.
const sprintPhases = (meta) => ({ start: true, max: meta.distance >= 30, ...meta.phases });
function SprintKinematics({ report, seek, phases, setPhases }) {
  const kin = report.kin;
  if (!kin || !sprintKinGroups.some((g) => g.rows.some(([key]) => kin[key]?.some(Boolean)))) return null;
  return (
    <details className="sp-more sp-kin">
      <summary>Ayrıntılı açılar</summary>
      <table>
        <thead>
          <tr>
            {['Açı', 'Sağ', 'Sol', 'Nasıl ölçüldü'].map((x) => (
              <th key={x} scope="col">
                {x}
              </th>
            ))}
          </tr>
        </thead>
        {sprintKinGroups.map((g) => {
          const on = !!phases?.[g.phase];
          return (
            <tbody key={g.phase}>
              <tr className="sp-kin-g">
                <th colSpan="4" scope="colgroup">
                  <span>{g.title}</span>
                  {setPhases && (
                    <label>
                      <input
                        type="checkbox"
                        aria-label={g.title + ' bu videoda var'}
                        checked={on}
                        onChange={() => setPhases({ [g.phase]: !on })}
                      />
                      Videoda var
                    </label>
                  )}
                </th>
              </tr>
              {on &&
                g.rows.map(([key, title, at, help]) => (
                  <tr key={key}>
                    <th scope="row">
                      {title}
                      <small>{at}</small>
                    </th>
                    {[1, 0].map((k) => {
                      const x = kin[key]?.[k];
                      return (
                        <td key={k} data-l={sprintFoot(k)} className="n">
                          {x ? (
                            <button type="button" title="Videoda göster" onClick={() => seek(x.t)}>
                              {Math.round(x.v)}°
                            </button>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    })}
                    <td className="f">{help}</td>
                  </tr>
                ))}
            </tbody>
          );
        })}
      </table>
      <small>
        Bilgi amaçlıdır, sonuç tablosuna girmez. 2B açılarda ±3–5° altındaki farklar belirsizdir. Uçan bölge
        değerleri her tarafın son 3 ölçümünün ortancasıdır.
      </small>
    </details>
  );
}
function SprintReview({ v, side, update, archived = false, jump, now, align, phases, setPhases, shared, distance }) {
  const video = useRef(),
    frame = useRef(),
    canvas = useRef(),
    drag = useRef(),
    floorStart = useRef();
  const [time, setTime] = useState(0),
    [mode, setMode] = useState(''),
    [zoom, setZoom] = useState(1),
    [bones, setBones] = useState(true),
    [showAngles, setAngles] = useState(true),
    [fix, setFix] = useState(false),
    [metric, setMetric] = useState('trunk'),
    [step, setStep] = useState(0),
    [picked, setPicked] = useState(null),
    [speed, setSpeed] = useState(1),
    [pts, setPts] = useState([]),
    [span, setSpan] = useState(null),
    [foot, setFoot] = useState(0);
  const frames = v.frames || [],
    offset = archived ? v.offset : 0;
  const idx = frames.length ? sprintNearest(frames, time) : 0,
    f = frames[idx];
  if (now) now.current = idx;
  const report = useMemo(
    () => (side && v.frames ? (archived ? v.report : SprintMath.report(v)) : null),
    [v, side, archived],
  );
  // Records archived before the step tables existed keep the summary they were saved with.
  const steps = useMemo(
    () => (side && v.frames ? (archived ? v.report?.steps : SprintMath.steps(v)) : null),
    [v, side, archived],
  );
  const pose = !!mode && !sprintTools[mode];
  const arm = (next) => {
    floorStart.current = null;
    setPts([]);
    setSpan(null);
    setMode(mode === next ? '' : next);
  };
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
    const added = { foot, type };
    if (!v.manual) change([...v.events, Object.assign(added, { i: idx })]);
    else {
      const { events, i, ...rest } = here();
      edit({ ...rest, events: [...events, Object.assign(added, { i })].sort((a, b) => a.i - b.i) });
    }
    setPicked(added);
  }
  // A landing alternates with the one before it, a toe-off belongs to the landing before it.
  function markHere(type) {
    const before = v.events.filter((e) => e.type !== 'off' && frames[e.i].t <= time + 1e-6).at(-1),
      last = before?.foot ?? 1;
    mark(type === 'on' ? 1 - last : last, type);
  }
  // The frame on screen. A clip that could not be decoded has no frames of its own, they are added when marked.
  function here(events = v.events) {
    if (!v.manual) return { events, i: idx };
    const t = video.current.currentTime,
      next = frames.some((x) => x.t === t) ? frames : [...frames, { t, p: [] }].sort((a, b) => a.t - b.t),
      to = (i) => next.indexOf(frames[i]);
    return {
      frames: next,
      events: events.map((e) => ({ ...e, i: to(e.i), ...(e.ms != null && { ms: to(e.ms) }) })),
      i: next.findIndex((x) => x.t === t),
    };
  }
  // Step n of the tables: its landing, the toe-off that belongs to it and the events around the two.
  function around(n) {
    const all = SprintMath.marked(v),
      on = all.filter((e) => e.type === 'on')[n],
      at = all.indexOf(on),
      after = all[at + 1],
      off = after?.type === 'off' && after.foot === on?.foot ? after : null;
    return { all, on, off, before: all[at - 1], next: all[at + (off ? 2 : 1)] };
  }
  function canAssign(n, c) {
    const { on, off, before, next } = around(n);
    if (!on || (!near && !v.manual)) return false;
    const t = v.manual ? time : f.t,
      T = (e, none) => (e ? frames[e.i].t : none);
    if (c === 0) return t > T(before, -Infinity) && t < T(off || next, Infinity);
    if (c === 1) return !!off && t > T(on) && t < T(off);
    return t > T(on) && t <= T(next, Infinity);
  }
  // Initial contact and toe-off move the event itself, mid-stance is kept on the landing.
  function assign(n, c) {
    const { all, on, off } = around(n),
      { events, i, ...rest } = here(all),
      own = events[all.indexOf(on)];
    if (c === 0) own.i = i;
    else if (c === 1) own.ms = i;
    else if (off) events[all.indexOf(off)].i = i;
    else events.push({ foot: own.foot, type: 'off', i });
    edit({
      ...rest,
      events: events.sort((a, b) => a.i - b.i),
      ...(v.marks && c !== 1 && { marks: v.marks.map((m, k) => (k === 2 * n + c / 2 ? null : m)) }),
    });
  }
  // The player is small, so zooming goes straight to the runner.
  useEffect(() => {
    const el = frame.current,
      hip = f?.p[23];
    if (!el || zoom === 1) return;
    const [x, y] = hip ? [hip[0] / v.w, hip[1] / v.h] : [0.5, 0.5];
    el.scrollLeft = x * el.scrollWidth - el.clientWidth / 2;
    el.scrollTop = y * el.scrollHeight - el.clientHeight / 2;
  }, [zoom]);
  // Without a pose the marking tools are the whole job, so they start open.
  useEffect(() => {
    if (v.manual) setFix(true);
  }, [v.manual]);
  const near = f && Math.abs(time - f.t) < (archived ? 0.04 : 0.08);
  const currentAngles = useMemo(() => {
    if (!side || !showAngles || !near || f.multi || f.swap) return null;
    return [0, 1].map(k => {
      const a = SprintMath.angles(f, k, v.dir, v.ground[1]),
        [trunk, shin] = [a.trunk, a.shin].map(SprintMath.fromVertical);
      return { ...a, trunk, shin, diff: trunk != null && shin != null ? trunk - shin : null };
    });
  }, [side, showAngles, near, f, v.dir, v.ground]);
  const selected = sprintAngleCols.find(([key]) => key === metric);
  const edit = (patch) => {
    const { events, ground, frames, threshold, marks } = v;
    update({
      ...patch,
      undo: [...(v.undo || []).slice(-14), { events, ground, frames, threshold, ...('marks' in patch && { marks }) }],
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
    const at = near ? f.t : time;
    for (const d of v.draw || [])
      if (d.t == null || (near ? d.t === at : Math.abs(d.t - at) < 0.02))
        sprintDrawing(ctx, d, c.width, c.height, v.metresPerPixel);
    if (mode === 'calib' && v.calib) sprintDrawing(ctx, v.calib, c.width, c.height);
    if (span) sprintDrawing(ctx, { k: 'calib', pts: span }, c.width, c.height);
    if (pts.length) sprintDrawing(ctx, { k: mode, pts }, c.width, c.height);
    ctx.lineWidth = Math.max(2, c.width / 350);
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
        line(visible(a), visible(b), a % 2 ? '#ffc24b' : '#58daff');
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
        const color = k ? '#58daff' : '#ffc24b';
        line([x + width / 2, y], anchor, color);
        ctx.fillStyle = '#111318eb';
        ctx.fillRect(x, y - size * .8, width, size * 1.6);
        ctx.fillStyle = color;
        ctx.fillText(label, x + size / 2, y);
      }
    }
  }, [v, f, bones, currentAngles, metric, selected, near, side, mode, pts, span, near ? 0 : time]);
  function position(e) {
    const box = canvas.current.getBoundingClientRect();
    return [((e.clientX - box.left) * v.w) / box.width, ((e.clientY - box.top) * v.h) / box.height];
  }
  function start(e) {
    if (!mode) return;
    video.current.pause();
    const [x, y] = position(e),
      tool = sprintTools[mode];
    if (tool) {
      const all = [...pts, [+x.toFixed(1), +y.toFixed(1)]];
      if (all.length < tool.taps.length) return setPts(all);
      setPts([]);
      setMode('');
      if (mode === 'calib') return setSpan(all);
      const d = { k: mode, pts: all };
      return update({ draw: [...(v.draw || []), tool.all ? d : { ...d, t: near ? f.t : time }] });
    }
    if (mode === 'place') {
      if (!near && !v.manual) return;
      const { frames: list = frames, events, i } = here(),
        p = list[i].p.length ? list[i].p.slice() : Array.from({ length: 33 }, () => [0, 0, 0]);
      p[sprintJoints[pts.length][0] + foot] = [x, y, 1];
      const changed = list.slice();
      changed[i] = { ...list[i], p };
      edit({ frames: changed, events });
      if (pts.length + 1 < sprintJoints.length) return setPts([...pts, [x, y]]);
      setPts([]);
      return setMode('');
    }
    if (!f || !near) return;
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
  // Edits rebuild the list, so the selection counts only while its event is still in it.
  const chosen = v.events?.includes(picked) ? picked : null;
  const joint = mode === 'place' ? sprintJoints[pts.length][1] : '',
    drawn = (v.draw || []).filter((d) => d.t != null).map((d) => d.t),
    shots = [...new Set([...(v.shots || []), ...drawn])].sort((a, b) => a - b),
    kept = near ? f.t : time;
  function calibrate(m) {
    const [a, b] = span,
      px = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (px > 0) update({ metresPerPixel: m / px, calib: { k: 'calib', pts: span, m } });
    setSpan(null);
  }
  // Picture of the frame on screen with everything drawn on it, saved to this device.
  function grab() {
    const c = document.createElement('canvas');
    [c.width, c.height] = [v.w, v.h];
    const ctx = c.getContext('2d');
    ctx.drawImage(video.current, 0, 0, v.w, v.h);
    if (canvas.current) ctx.drawImage(canvas.current, 0, 0);
    c.toBlob(
      (blob) => {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'sprint-kare-' + time.toFixed(3) + '.jpg';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      },
      'image/jpeg',
      0.92,
    );
  }
  const angles = !side && v.aligned && near && v.url ? SprintMath.front(f) : {};
  return (
    <div className="sp-view">
      {report && !steps && <SprintStats report={report} />}
      <div className={'sp-work' + (steps && v.url ? ' two' : '')}>
      {v.url && (
        <div className="sp-watch">
          <div className="sp-scroll sp-player" ref={frame} style={{ '--ratio': v.w && v.h ? v.w / v.h : 16 / 9 }}>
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
              {v.frames && v.w > 0 && (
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
          <div className="sp-line sp-play">
            {frames.length > 0 && (
              <div className="sp-arrows">
                {[-1, 1].map((d) => (
                  <button
                    key={d}
                    aria-label={(d < 0 ? 'Önceki ' : 'Sonraki ') + (archived ? 'işaret' : 'kare')}
                    onClick={() => seek(frames[Math.max(0, Math.min(frames.length - 1, idx + d))].t)}
                  >
                    {d < 0 ? '←' : '→'}
                  </button>
                ))}
              </div>
            )}
            <b>{sprintNum(time, 3)} sn</b>
            <select
              aria-label="Oynatma hızı"
              value={speed}
              onChange={(e) => {
                setSpeed(+e.target.value);
                video.current.playbackRate = +e.target.value;
              }}
            >
              {[1, 0.5, 0.25].map((x) => (
                <option key={x} value={x}>
                  {String(x).replace('.', ',')}× hız
                </option>
              ))}
            </select>
            <select aria-label="Yakınlaştırma" value={zoom} onChange={(e) => setZoom(+e.target.value)}>
              {[1, 2, 4].map((x) => (
                <option key={x} value={x}>
                  {x}× zoom
                </option>
              ))}
            </select>
          </div>
          {v.frames && (
            <details className="sp-more sp-tools">
              <summary>Ölçüm ve görünüm</summary>
              {!archived && (
                <div className="sp-line">
                  {Object.entries(sprintTools).map(
                    ([k, tool]) =>
                      // Until the first calibration the button sits next to the missing distances.
                      (k !== 'calib' || (side && v.metresPerPixel > 0)) && (
                        <button key={k} aria-pressed={mode === k} onClick={() => arm(k)}>
                          {k === 'calib' ? 'Yeniden kalibre et' : tool.name}
                        </button>
                      ),
                  )}
                  {v.draw?.length > 0 && (
                    <button onClick={() => update({ draw: v.draw.slice(0, -1) })}>Son çizimi sil</button>
                  )}
                </div>
              )}
              <div className="sp-line sp-checks">
                <label>
                  <input type="checkbox" checked={bones} onChange={() => setBones(!bones)} />
                  İskelet
                </label>
                {side && (
                  <label>
                    <input type="checkbox" checked={showAngles} onChange={() => setAngles(!showAngles)} />
                    Açılar
                  </label>
                )}
                {!archived && (
                  <label>
                    <input
                      type="checkbox"
                      checked={!!v.shots?.includes(kept)}
                      onChange={() =>
                        update({
                          shots: v.shots?.includes(kept)
                            ? v.shots.filter((t) => t !== kept)
                            : [...(v.shots || []), kept],
                        })
                      }
                    />
                    Bu kareyi sakla
                  </label>
                )}
                <button onClick={grab}>Kareyi indir</button>
              </div>
            </details>
          )}
          {mode && (sprintTools[mode] || mode === 'place') && (
            <p className="sp-hint" role="status">
              {mode === 'place'
                ? sprintFoot(foot) + ' ' + joint + ' noktasına dokun'
                : sprintTools[mode].taps[pts.length]}{' '}
              ({pts.length + 1}/{mode === 'place' ? sprintJoints.length : sprintTools[mode].taps.length})
              <button onClick={() => arm('')}>Vazgeç</button>
            </p>
          )}
          {span && <SprintCalibration distance={distance} save={calibrate} cancel={() => setSpan(null)} />}
          {side && !archived && (v.metresPerPixel > 0 || mode === 'calib' || span) && (
            <small>
              {v.metresPerPixel > 0 && v.calib && 'Kalibrasyon: ' + sprintNum(v.calib.m, 2) + ' m. '}
              Kamera sabit durmalı, yakınlaştırma olmamalı ve mesafe sporcunun koştuğu hatta alınmalı.
            </small>
          )}
          {shots.length > 0 && (
            <div className="sp-line sp-shots">
              Kayıtlı kareler
              {shots.map((t) => (
                <button key={t} onClick={() => seek(t)}>
                  {sprintNum(t, 3)} sn
                </button>
              ))}
            </div>
          )}
          {archived && (
            <small>
              İskelet yalnızca kayıtlı işaretlerin yakınında gösterilir. İzleme kopyasında kare eşleşmesi
              yaklaşık olabilir.
            </small>
          )}
          {shared && v.frames && (
            <button disabled={!near} onClick={() => update({ anchor: f.t })}>
              Ortak olay bu kare{v.anchor != null && ' · şu an ' + sprintNum(v.anchor, 3) + ' sn'}
            </button>
          )}
          {!archived && v.frames && (
            <details
              className="sp-more"
              open={fix}
              onToggle={(e) => {
                setFix(e.currentTarget.open);
                if (!e.currentTarget.open && pose) arm('');
              }}
            >
              <summary>Elle düzelt</summary>
              <div className="sp-line">
                <button aria-pressed={mode === 'drag'} onClick={() => arm('drag')}>
                  Noktayı sürükle
                </button>
                {[0, 1].map((k) => (
                  <button
                    key={k}
                    aria-pressed={mode === 'place' && foot === k}
                    disabled={!near && !v.manual}
                    onClick={() => {
                      arm('');
                      setFoot(k);
                      setMode(mode === 'place' && foot === k ? '' : 'place');
                    }}
                  >
                    {sprintFoot(k)} tarafı yerleştir
                  </button>
                ))}
                {side && (
                  <button
                    aria-pressed={mode === 'floor'}
                    onClick={() => arm('floor')}
                  >
                    Zemini çiz
                  </button>
                )}
                {v.undo?.length > 0 && (
                  <button
                    onClick={() => {
                      setPicked(null);
                      update({ ...v.undo.at(-1), undo: v.undo.slice(0, -1), edits: v.edits.slice(0, -1) });
                    }}
                  >
                    Geri al
                  </button>
                )}
                {v.auto && v.edits?.length > 0 && (
                  <button
                    onClick={() => {
                      setPicked(null);
                      edit(v.auto);
                    }}
                  >
                    Otomatik tahmine dön
                  </button>
                )}
              </div>
              {mode === 'floor' && <small role="status">Görüntüde zemin çizgisinin iki ucuna dokun.</small>}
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
                  <b>Temas ve ayrılma anları</b>
                  <div className="sp-events">
                    {v.events.map((e, i) => (
                      <button
                        key={i}
                        aria-pressed={e === chosen}
                        onClick={() => {
                          setPicked(e);
                          seek(frames[e.i].t);
                        }}
                      >
                        {sprintEvent[e.type]} · {sprintFoot(e.foot)}
                        <small>{sprintNum(frames[e.i].t, 3)} sn</small>
                      </button>
                    ))}
                  </div>
                  <div className="sp-line">
                    {['on', 'off'].map((type) => (
                      <button key={type} disabled={!near && !v.manual} onClick={() => markHere(type)}>
                        {type === 'on' ? '+ Temas' : '+ Ayrılma'}
                      </button>
                    ))}
                    {chosen && (
                      <>
                        <button
                          disabled={!near}
                          onClick={() => {
                            const moved = { ...chosen, i: idx };
                            change(v.events.map((x) => (x === chosen ? moved : x)));
                            setPicked(moved);
                          }}
                        >
                          Bu kareye taşı
                        </button>
                        <button
                          onClick={() => {
                            const turned = { ...chosen, foot: 1 - chosen.foot };
                            change(v.events.map((x) => (x === chosen ? turned : x)));
                            setPicked(turned);
                          }}
                        >
                          {sprintFoot(1 - chosen.foot)} ayak yap
                        </button>
                        <button onClick={() => change(v.events.filter((x) => x !== chosen))}>Sil</button>
                      </>
                    )}
                  </div>
                </>
              )}
            </details>
          )}
        </div>
      )}
      {steps && (
        <SprintResults
          steps={steps}
          step={step}
          at={near ? f.t : null}
          pick={(n) => {
            setStep(n);
            if (v.url) seek(steps.list[n].t[0]);
          }}
          seek={v.url ? seek : null}
          maxFrom={v.maxFrom}
          {...(fix && {
            mark: assign,
            canMark: canAssign,
            // Top speed is not reached in a short sprint.
            ...((distance >= 20 || v.maxFrom != null) && { setMax: (n) => update({ maxFrom: n }) }),
          })}
          {...(!archived && {
            add: (k) => mark(k, 'on'),
            calibrate: () => mode !== 'calib' && arm('calib'),
          })}
        />
      )}
      </div>
      {report && (
        <SprintKinematics report={report} seek={seek} phases={phases} setPhases={setPhases} />
      )}
      {report && !steps && <SprintTable report={report} seek={seek} />}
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
    calib,
    draw,
    shots,
    maxFrom,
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
  const events = v.events.map(({ i, ms, ...e }) => ({ ...e, t: v.frames[i].t }));
  const wanted = new Set(events.map((e) => e.t));
  let report;
  if (side) {
    const steps = SprintMath.steps(v);
    // Frame numbers mean nothing in the archive, only a few frames are kept there.
    report = { ...SprintMath.report(v), steps: { ...steps, list: steps.list.map(({ i, ...x }) => x) } };
    for (const x of steps.list) for (const t of x.t) if (t != null) wanted.add(t);
  }
  for (const t of [...(v.shots || []), ...(v.draw || []).map((d) => d.t)]) if (t != null) wanted.add(t);
  const steps = side ? SprintMath.start(v) : null,
    marks = steps?.complete ? steps.list.map((m) => ({ i: m.i, t: v.frames[m.i].t, ok: !!m.ok })) : undefined;
  for (const m of marks || []) wanted.add(m.t);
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
    calib,
    draw,
    shots,
    maxFrom,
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
    marks,
    front: steps?.front,
    fps: steps?.fps ? Math.round(steps.fps) : v.fps || null,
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
// Playback seconds per real second. Null while the file or the camera rate is unknown, 0 when they contradict.
function sprintScale(fps, frames) {
  const file = frames?.length ? SprintMath.rate(frames) : null;
  if (!(fps > 0) || !file) return null;
  return fps < file * 0.9 ? 0 : fps / file;
}
function SprintDraft({ api, rights, done, cancel, owner, draft, runs, addRun, proto }) {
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
        trial: 1 + (runs || []).filter((r) => r.date === fmt(new Date())).length,
        distance: 5,
        protocol: runs?.at(-1)?.protocol || 'Ayakta',
        start: proto?.start ?? '',
        surface: proto?.surface || '',
        same: false,
        notes: '',
      },
    );
  const [busy, setBusy] = useState(''),
    [message, msg] = useState(''),
    [approved, approve] = useState(!!draft?.state.approved);
  const [jump, setJump] = useState({}),
    now = useRef(0);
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
    const { file, url, start, end, duration, w, h, dir, dirChosen, scale, fps, mirrored } = v;
    const again = { file, url, start, end, duration, w, h, dir, dirChosen, scale, fps, mirrored, threshold: 0.055 };
    setViews((old) => ({ ...old, [k]: again }));
    setMeta((m) => ({ ...m, same: false, checked: false }));
  }
  const keys = ['side', 'front'].filter((k) => views[k]);
  function run(k, v) {
    return new Promise((resolve) => {
      const w = new Worker('sprint-worker.js?v=people-2');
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
  // Everything that follows from who the runner is.
  function read(k, v, raw, pick) {
    const { frames, people } = SprintMath.track(raw, v.w, v.h, pick),
      ground = SprintMath.floor(frames, v.h);
    const auto = {
      frames,
      ground,
      events: k === 'side' ? SprintMath.detect(frames, ground) : [],
      threshold: 0.055,
    };
    return {
      marks: null,
      front: null,
      maxFrom: null,
      scale: sprintScale(v.fps, frames) ?? v.scale,
      ...auto,
      auto,
      raw,
      pick,
      people,
      dir: v.dirChosen ? v.dir : SprintMath.direction(frames, v.w) || v.dir,
      exact: SprintMath.quality(frames),
      edits: [],
      undo: [],
    };
  }
  function nextPerson(k) {
    const v = views[k];
    if (v.edits?.length && !confirm('Elle yapılan düzeltmeler silinecek. Devam edilsin mi?')) return;
    resetUpload();
    patch(k, read(k, v, v.raw, (v.pick + 1) % v.people));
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
        const { frames: raw, ...info } = data;
        if (v.mirrored) {
          for (const p of raw.flatMap((f) => f.people)) {
            for (let i = 11; i + 1 < p.length; i += 2) [p[i], p[i + 1]] = [p[i + 1], p[i]];
          }
        }
        patch(k, {
          ...info,
          ...read(k, { ...v, ...info }, raw, 0),
          original: false,
          externalCopy: false,
          error: '',
          manual: false,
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
  const needsRun = views.side && (!ready || keys.some((k) => views[k].manual));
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
          value={meta[key] ?? ''}
          onChange={(e) => {
            approve(false);
            setMeta({ ...meta, [key]: type === 'number' ? +e.target.value : e.target.value });
          }}
        />
      </label>
    );
  }
  const pickFile = (k, children, className) => (
    <label className={className}>
      {children}
      <input
        type="file"
        aria-label={sprintSide(k) + ' video'}
        accept="video/mp4,video/webm,video/quicktime"
        onChange={(e) => {
          if (e.target.files[0]) choose(k, e.target.files[0]);
          e.target.value = '';
        }}
      />
    </label>
  );
  return (
    <div>
      <SprintBack title="Yeni video analizi" back={close} disabled={!!busy} />
      {!views.side && (
        <>
          {pickFile(
            'side',
            <>
              <b>Yandan video seç</b>
              <span>MP4, MOV veya WebM · Video bu cihazda kalır, yalnız arşive kaydedersen ekibine açılır</span>
            </>,
            'sp-drop',
          )}
          <small>İlk analizde yaklaşık 31 MB model indirilir.</small>
          <SprintGuide />
        </>
      )}
      <fieldset disabled={!!busy} hidden={!views.side}>
        <div className="sp-line sp-dist">
          Mesafe
          <div className="spd-switch" role="group" aria-label="Mesafe">
            {[...new Set([...sprintDistances, meta.distance])].filter((m) => m > 0).map((m) => (
              <button
                key={m}
                aria-pressed={meta.distance === m}
                onClick={() => {
                  approve(false);
                  setMeta({ ...meta, distance: m });
                }}
              >
                {String(m).replace('.', ',')} m
              </button>
            ))}
          </div>
        </div>
        <details className="sp-more">
          <summary>
            Test bilgileri
            <small>
              {[spdDay(meta.date), meta.trial + '. deneme', meta.protocol, meta.surface].filter(Boolean).join(' · ')}
            </small>
          </summary>
          <div className="sp-grid">
            {field('date', 'Tarih', 'date')}
            {field('trial', 'Deneme', 'number')}
            {field('protocol', 'Başlangıç duruşu')}
            {field('start', 'Çizginin ilk kapıya uzaklığı · m')}
            {field('surface', 'Zemin')}
          </div>
          <div className="sp-line">
            {pickFile('side', 'Yandan videoyu değiştir', 'sp-file')}
            {pickFile('front', views.front ? 'Önden videoyu değiştir' : 'Önden video ekle', 'sp-file')}
            {views.front && <button onClick={() => choose('front', null)}>Önden videoyu kaldır</button>}
          </div>
          {views.front && (
            <label>
              <input
                type="checkbox"
                checked={!!meta.same}
                onChange={(e) => {
                  approve(false);
                  setMeta({ ...meta, same: e.target.checked, checked: false });
                }}
              />
              İki video aynı sprintin iki kamerası
            </label>
          )}
        </details>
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
                <div className="sp-clip">
                  <label>
                    Çekim hızı (fps)
                    <input
                      type="number"
                      min="1"
                      inputMode="numeric"
                      placeholder="240"
                      value={v.fps ?? (v.scale && v.frames?.length ? Math.round(v.scale * SprintMath.rate(v.frames)) : '')}
                      onChange={(e) => {
                        const fps = +e.target.value || 0;
                        update({ fps, scale: sprintScale(fps, v.frames) ?? 0 });
                      }}
                    />
                  </label>
                  <details className="sp-more">
                    <summary>
                      Video ayarları
                      <small>
                        {!analysed && v.duration > 0 && sprintNum(v.start, 1) + '–' + sprintNum(v.end, 1) + ' sn'}
                        {analysed && side && (v.dir > 0 ? 'Sağa koşuyor' : 'Sola koşuyor')}
                        {analysed && v.people > 1 && ' · Kadrajda ' + v.people + ' kişi'}
                      </small>
                    </summary>
                    {!analysed && (
                      <>
                        <small>
                          {sprintSize(v.file.size)} · {v.w} × {v.h} · {sprintNum(v.duration, 2)} sn · En fazla 15
                          saniyelik bölüm analiz edilir.
                        </small>
                        <div className="sp-grid">
                          {['start', 'end'].map((x, i) => (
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
                        </div>
                      </>
                    )}
                    {side && (
                      <label>
                        Koşu yönü
                        <select
                          value={v.dir}
                          onChange={(e) => update({ dir: +e.target.value, dirChosen: true })}
                        >
                          <option value="1">Sağa</option>
                          <option value="-1">Sola</option>
                        </select>
                      </label>
                    )}
                    {!analysed ? (
                      <label>
                        <input
                          type="checkbox"
                          checked={!!v.mirrored}
                          disabled={!!v.frames}
                          onChange={(e) => update({ mirrored: e.target.checked })}
                        />
                        Görüntü aynalanmış, sağ ve solu değiştir
                      </label>
                    ) : (
                      <div className="sp-line">
                        {v.raw && v.people > 1 && (
                          <button onClick={() => nextPerson(k)}>
                            İskelet yanlış kişide, değiştir ({v.pick + 1}/{v.people})
                          </button>
                        )}
                        <button onClick={() => redo(k)}>Yeniden analiz et</button>
                      </div>
                    )}
                  </details>
                </div>
                {!v.fps && !v.scale ? (
                  <small>
                    Kameranın kayıt ayarındaki değeri gir. Ağır çekim dosyası 30 fps oynasa da 240 fps çekildiyse 240
                    yaz. Girilmezse temas süresi ve frekans hesaplanmaz.
                  </small>
                ) : v.fps > 0 && v.fps < SPRINT_CFG.fps.good ? (
                  <p role="alert">
                    {v.fps < SPRINT_CFG.fps.min
                      ? SPRINT_CFG.fps.min + ' fps altında temas süresi ve frekans hesaplanmaz.'
                      : 'Temas süresi için ' + SPRINT_CFG.fps.good + ' fps önerilir, sonuç daha kaba olur.'}
                  </p>
                ) : (
                  analysed && !v.exact && <small>Videonun bir bölümünde kareler eksik veya tekrarlı.</small>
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
                        Sporcu algılanamadı ya da poz modeli yüklenemedi. Açı ölçülmez, temas ve kopuş kareleri aşağıdan
                        elle işaretlenebilir.
                      </p>
                    )}
                    {v.frames.some((f) => f.multi || f.overlap || f.swap) && (
                      <p>
                        Kontrol gerekli · Üst üste gelen kişileri, ayak örtüşmesini ve sağ-sol eşleşmesini kontrol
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
                  now={side ? now : null}
                  distance={meta.distance}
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
                {side && v.frames && addRun && sprintPhases(meta).start && (
                  <SprintConfirm
                    v={v}
                    meta={meta}
                    setMeta={(p) => setMeta((m) => ({ ...m, ...p }))}
                    update={update}
                    show={(t) => setJump({ side: { t } })}
                    now={now}
                    runs={runs}
                    id={id.current}
                    add={addRun}
                  />
                )}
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
        {needsRun && (
          <div className="sp-end">
            <button className="sp-main" onClick={analyze}>
              Analiz et
            </button>
          </div>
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
                <div className="sp-end">
                  <label>
                    <input type="checkbox" checked={approved} onChange={(e) => approve(e.target.checked)} />
                    İşaretleri ve ölçümleri inceledim, onaylıyorum
                  </label>
                  <button className="sp-main" onClick={save}>
                    Arşive kaydet
                  </button>
                </div>
              </>
            )}
          </>
        )}
      </fieldset>
      <div className="sp-line" aria-live="polite">
        {busy || message}
        {busy && worker.current && <button onClick={stop}>İptal</button>}
        {!busy && !message && disk === 'ok' && <small>Taslak bu cihazda kayıtlı</small>}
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
function SprintArchive({ api, items, refresh, saved, loaded }) {
  // null while reading, a list of ids while the coach picks two records to compare.
  const [pair, setPair] = useState(null),
    [angle, setAngle] = useState('side'),
    [open, setOpen] = useState([]),
    [error, setError] = useState(''),
    [busy, busySet] = useState(false),
    [step, setStep] = useState(0);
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
  // Without an angle only the measurements are read, for records whose video is gone.
  async function inspect(ids, angle) {
    const rev = ++version.current;
    setAngle(angle || 'side');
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
      setPair(null);
      refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      busySet(false);
    }
  }
  const [a, b] = open;
  const current = (r) => open.some((x) => x.record === r.id);
  function tap(r) {
    if (!pair) {
      if (!current(r)) return inspect([r.id], r.files.side ? 'side' : undefined);
      version.current++;
      release();
      return setOpen([]);
    }
    const next = pair.includes(r.id) ? pair.filter((x) => x !== r.id) : [...pair, r.id];
    if (next.length < 2) return setPair(next);
    setPair(null);
    // Older record first, the list runs from new to old.
    const at = (id) => items.findIndex((i) => i.id === id);
    inspect(next.sort((x, y) => at(y) - at(x)), 'side');
  }
  const bothAngles = open.length > 0 && open.every((x) => x.summary.files.side && x.summary.files.front);
  const compatible =
    b &&
    a.data.protocol === b.data.protocol &&
    a.data.distance === b.data.distance &&
    a.data.algorithm === b.data.algorithm;
  const both = !!b && open.every(({ v }) => v.report?.steps?.list.length),
    shared = both ? Math.min(...open.map(({ v }) => v.report.steps.list.length)) : 0,
    n = Math.min(step, shared - 1);
  const first = a?.v.report?.rows.find(
    (r) => r.valid && (!b || b.v.report?.rows.some((x) => x.valid && x.foot === r.foot)),
  );
  return (
    <>
      <div className="sp-line sp-arch-h">
        <h4>Video arşivi</h4>
        {items.length > 1 && (
          <button
            className={pair ? '' : 'sa-quiet'}
            disabled={busy}
            onClick={() => {
              setError('');
              setPair(pair ? null : []);
            }}
          >
            {pair ? 'Vazgeç' : 'İki kaydı karşılaştır'}
          </button>
        )}
      </div>
      {(busy || error || pair) && (
        <p role="status">{busy ? 'Açılıyor…' : error || (pair.length ? 'İkinci kaydı seç.' : 'İlk kaydı seç.')}</p>
      )}
      {items.length === 0 ? (
        loaded && <p>Bu sporcu için henüz sprint analizi yok.</p>
      ) : (
        <div className="sp-arch">
          {items.map((r) => (
            <button
              key={r.id}
              disabled={busy}
              aria-pressed={pair ? pair.includes(r.id) : current(r)}
              onClick={() => tap(r)}
            >
              <b>{spdDay(r.date)}</b>
              <span>
                {r.distance} m · {r.trial}. deneme
              </span>
              <small>
                {[
                  r.deleting ? 'Silme tamamlanmadı' : r.deleted && 'Yalnız ölçümler',
                  !r.deleted && r.files.front && 'İki açı',
                  r.approvedBy ? 'Onaylı' : 'Kontrol gerekli',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            </button>
          ))}
        </div>
      )}
      {bothAngles && (
        <div className="spd-switch sp-angle" role="group" aria-label="Kamera açısı">
          {['side', 'front'].map((k) => (
            <button
              key={k}
              disabled={busy}
              aria-pressed={angle === k}
              onClick={() => angle !== k && inspect(open.map((x) => x.record), k)}
            >
              {sprintSide(k)}
            </button>
          ))}
        </div>
      )}
      {b &&
        (!compatible ? (
          <p>Protokol, başlangıç duruşu, mesafe veya ölçüm tanımı farklı. Sayısal karşılaştırma kapalı.</p>
        ) : both ? (
          <SprintCompare open={open} n={n} count={shared} pick={setStep} />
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
              {spdDay(data.date)} · {data.distance} m · {data.protocol} · {v.report ? 'Yandan' : 'Önden'}
            </h4>
            <SprintReview
              archived
              v={v}
              side={!!v.report}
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
              <details className="sp-more">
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
            {data.notes && <p>Antrenör Notları · {data.notes}</p>}
            {!b && (
              <details className="sp-more">
                <summary>Kaydı sil</summary>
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
              </details>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
function SprintPanel({ ws, team, athlete, ath, athletes, updAth, back }) {
  const day = fmt(new Date()),
    roster = athletes?.some((a) => a.id === ath?.id) ? athletes : ath ? [ath] : [];
  const ctx = useMemo(() => (ath ? SprintRules.team(roster, day) : null), [ath, athletes, day]),
    res = useMemo(() => (ctx ? SprintRules.evaluate(ath, ctx) : null), [ctx]);
  const [view, setView] = useState('ath');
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
  const refused = ath?.videoConsent === 'no';
  const begin = () => {
    setSaved('');
    setNote('');
    setView('ath');
    setDraft({});
  };
  return (
    <section className="sprint-panel">
      {!draft && (
        <SprintBack title="Fotosel, takım ve video" back={back}>
          {res && roster.length > 1 && (
            <div className="spd-switch" role="group" aria-label="Görünüm">
              {[
                ['ath', 'Sporcu'],
                ['team', 'Takım'],
              ].map(([k, x]) => (
                <button key={k} aria-pressed={view === k} onClick={() => setView(k)}>
                  {x}
                </button>
              ))}
            </div>
          )}
          {view === 'ath' && (
            <button className="sp-main" disabled={refused} onClick={begin}>
              Yeni video
            </button>
          )}
        </SprintBack>
      )}
      {res && !draft && view === 'ath' && (
        <SprintDecision ath={ath} res={res} updAth={updAth} />
      )}
      {res && !draft && view === 'team' ? (
        <SprintTeam ctx={ctx} />
      ) : (
        <>
          {ath && ath.videoConsent !== 'yes' && (
            <small>
              {refused
                ? 'Sprint videosunun analizi için izin verilmemiş, video analizi kapalı.'
                : 'Sprint videosunun analizi için izin kayıtlı değil. Çekimden önce izni al ve Profili Düzenle › Sağlık ve İzinler bölümüne işle.'}
            </small>
          )}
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
              owner={owner}
              draft={draft.id ? draft : null}
              runs={ath?.sprintRuns || []}
              proto={SprintRules.lastProtocol(ath)}
              addRun={
                ath &&
                ((run) =>
                  updAth(ath.id, (a) => ({
                    sprintRuns: [...(a.sprintRuns || []).filter((r) => r.id !== run.id), { ...run, by: uid || null }],
                  })))
              }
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
                          {spdDay(d.date)} · {d.distance} m · {d.trial}. deneme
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
              />
              {more && <button onClick={() => refresh(items.at(-1).sort)}>Daha eski kayıtlar</button>}
            </>
          )}
        </>
      )}
    </section>
  );
}
